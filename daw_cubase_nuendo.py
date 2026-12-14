import os
import re
import shutil
import struct
import sys
from collections import Counter
from typing import Optional

from audio_silence import SilenceConfig, compute_group_aligned_segments, is_generic_track_name
from audio_tempo import resolve_project_tempo
from classifier import BUS_BY_NAME, BUS_DEFINITIONS, VOCAL_BUS_DEF, classify_track

# Offsets of the 9 base class tags inside the reference grp_template.bin
_REF_BASE_MAP = {
    0x0001DB: "MDeviceTrackEvent",
    0x0000E7: "MListNode",
    0x000270: "UTextEditorBuffer",
    0x0002CB: "PTrackIconData",
    0x0003C5: "MTrack",
    0x000419: "MAutomationNode",
    0x000463: "MAutomationTrackEvent",
    0x0004A9: "MAutoListNode",
    0x0004E5: "MAutomationTrack",
}


def resource_path(rel_path: str) -> str:
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel_path)


def load_rif2_chunks(path: str):
    with open(path, "rb") as f:
        data = f.read()
    if data[0:4] != b"RIF2" or data[12:16] not in (b"NUND", b"CPRS"):
        raise ValueError("File không đúng định dạng Nuendo/Cubase RIF2 (.npr / .cpr).")
    rif_sz = struct.unpack(">Q", data[4:12])[0]
    if rif_sz != len(data) - 16:
        raise ValueError(f"Header RIF2 size không khớp ({rif_sz} != {len(data) - 16}).")
    pos = 16
    chunks = []
    while pos < len(data):
        tag = data[pos : pos + 4]
        sz = struct.unpack(">Q", data[pos + 4 : pos + 12])[0]
        chunks.append((tag, pos, sz, data[pos + 12 : pos + 12 + sz]))
        pos += 12 + sz
    if pos != len(data):
        raise ValueError("Cấu trúc chunk RIF2 bị lệch EOF.")
    return data, chunks


def parse_arch_tags(arch: bytes):
    base_tags = {}
    i = 0
    while True:
        idx = arch.find(b"\xff\xff\xff\xff\xff\xff\xff\xfe", i)
        if idx == -1:
            break
        if idx + 14 <= len(arch):
            nlen = struct.unpack(">I", arch[idx + 8 : idx + 12])[0]
            if 2 <= nlen <= 100 and idx + 12 + nlen + 2 <= len(arch):
                raw = arch[idx + 12 : idx + 12 + nlen]
                if raw[-1] == 0 and all(33 <= b <= 126 for b in raw[:-1]):
                    name = raw[:-1].decode("ascii")
                    ver = struct.unpack(">H", arch[idx + 12 + nlen : idx + 14 + nlen])[0]
                    base_tags[idx] = ("BASE", name, ver, idx + 14 + nlen)
        i = idx + 1

    base_nexts = {v[3]: k for k, v in base_tags.items()}
    tags = dict(base_tags)

    i = 0
    while True:
        idx = arch.find(b"\xff\xff\xff\xff\xff\xff\xff\xff", i)
        if idx == -1:
            break
        if idx + 14 <= len(arch):
            nlen = struct.unpack(">I", arch[idx + 8 : idx + 12])[0]
            if 2 <= nlen <= 100 and idx + 12 + nlen + 2 <= len(arch):
                raw = arch[idx + 12 : idx + 12 + nlen]
                if raw[-1] == 0 and all(33 <= b <= 126 for b in raw[:-1]):
                    name = raw[:-1].decode("ascii")
                    ver = struct.unpack(">H", arch[idx + 12 + nlen : idx + 14 + nlen])[0]
                    is_fp = (
                        idx not in base_nexts
                        and idx >= 4
                        and arch[idx - 3 : idx] == b"\x00\x00\x01"
                        and 32 <= arch[idx - 4] <= 126
                    )
                    if not is_fp:
                        tags[idx] = ("CONC", name, ver, idx + 14 + nlen)
        i = idx + 1
    return base_nexts, tags


def parse_arch_objects(arch: bytes):
    base_nexts, tags = parse_arch_tags(arch)

    objs = []
    for pos in sorted(tags):
        k, nm, v, np = tags[pos]
        if k == "CONC":
            start = pos
            while start in base_nexts:
                start = base_nexts[start]
            sz = struct.unpack(">Q", arch[np : np + 8])[0]
            if np + 8 + sz <= len(arch):
                objs.append((start, np, np + 8, np + 8 + sz, nm, "DEF", pos))

    i = 0
    while True:
        idx = arch.find(b"\x80\x00\x00\x00\x00", i)
        if idx == -1:
            break
        if idx + 16 <= len(arch):
            val = struct.unpack(">Q", arch[idx : idx + 8])[0]
            target = val & 0x7FFFFFFFFFFFFFFF
            if target != 0 and target in tags:
                sz = struct.unpack(">Q", arch[idx + 8 : idx + 16])[0]
                bend = idx + 16 + sz
                if bend <= len(arch):
                    objs.append((idx, idx + 8, idx + 16, bend, tags[target][1], "REF", target))
        i = idx + 1

    objs.sort(key=lambda x: (x[0], -x[3]))

    stack = []
    crossings = 0
    for o in objs:
        start, sz_off, bstart, bend, nm, kind, tgt = o
        while stack and stack[-1][3] <= start:
            stack.pop()
        if stack:
            p = stack[-1]
            if not (p[2] <= start and bend <= p[3]):
                crossings += 1
        stack.append(o)

    return tags, objs, crossings


def apply_replacements_with_sizes(blob: bytes, objs_rel, replacements):
    reps = sorted(replacements, key=lambda r: r[0])
    for idx in range(len(reps) - 1):
        assert reps[idx][1] <= reps[idx + 1][0], f"Overlapping replacements: {reps[idx]} vs {reps[idx+1]}"

    buf = bytearray(blob)
    for start, sz_off, bstart, bend, nm, kind, tgt in objs_rel:
        delta = 0
        removed = False
        for rs, re_, rb in reps:
            if rs <= start and bend <= re_:
                removed = True
                break
            if bstart <= rs and re_ <= bend:
                delta += len(rb) - (re_ - rs)
            elif rs < bend and re_ > bstart and not (rs <= start and re_ <= bstart):
                assert (re_ <= bstart) or (rs >= bend), (
                    f"Replacement [{rs:#x},{re_:#x}) crosses {nm} [{bstart:#x},{bend:#x})"
                )
        if not removed and delta != 0:
            old_sz = struct.unpack(">Q", buf[sz_off : sz_off + 8])[0]
            assert old_sz == bend - bstart
            buf[sz_off : sz_off + 8] = struct.pack(">Q", old_sz + delta)

    parts = []
    cur = 0
    for rs, re_, rb in reps:
        parts.append(buf[cur:rs])
        parts.append(rb)
        cur = re_
    parts.append(buf[cur:])
    return b"".join(parts)


def get_track_name(arch: bytes, objs, track_obj) -> str:
    bs, be = track_obj[2], track_obj[3]
    mlns = [o for o in objs if bs <= o[0] and o[3] <= be and o[4] == "MListNode"]
    assert mlns, f"No MListNode in {track_obj[4]} @{track_obj[0]:#x}"
    mln = mlns[0]
    slen = struct.unpack(">I", arch[mln[2] : mln[2] + 4])[0]
    raw = arch[mln[2] + 4 : mln[2] + 4 + slen]
    if raw.endswith(b"\x00\xef\xbb\xbf"):
        return raw[:-4].decode("utf-8", errors="replace")
    return raw.rstrip(b"\x00").decode("utf-8", errors="replace")


def collect_u64_attr_values(buf: bytes, key: bytes) -> set[int]:
    pat = struct.pack(">I", len(key) + 1) + key + b"\x00\x00\x01"
    vals = set()
    i = 0
    while True:
        p = buf.find(pat, i)
        if p == -1:
            break
        vals.add(struct.unpack(">Q", buf[p + len(pat) : p + len(pat) + 8])[0])
        i = p + 1
    return vals


def apply_track_color(track_blob: bytes, track_rel_objs, color_idx: int) -> bytes:
    """Set or insert braF color attribute on an MAudioTrackEvent."""
    mln = [o for o in track_rel_objs if o[4] == "MListNode"][0]
    mat_list = [o for o in track_rel_objs if o[4] == "MAudioTrack"]
    search_end = mat_list[0][0] if mat_list else len(track_blob)

    p_braf = track_blob.find(b"braF\x00\x01", mln[3], search_end)
    if p_braf != -1:
        mut = bytearray(track_blob)
        mut[p_braf + 6 : p_braf + 14] = struct.pack(">Q", color_idx)
        return bytes(mut)

    # Insert braF after attr_count (4 bytes at mln[3])
    attr_cnt = struct.unpack(">I", track_blob[mln[3] : mln[3] + 4])[0]
    ins_pos = mln[3] + 4
    ins_bytes = b"braF\x00\x01" + struct.pack(">Q", color_idx)
    reps = [
        (mln[3], mln[3] + 4, struct.pack(">I", attr_cnt + 1)),
        (ins_pos, ins_pos, ins_bytes),
    ]
    return apply_replacements_with_sizes(track_blob, track_rel_objs, reps)


def discover_base_offsets(tags: dict, objs: list) -> dict[str, int]:
    """Locate base class tag offsets in the target project's ARCH1."""
    wanted = {
        "MFolderTrack",
        "MTrackList",
        "MDeviceTrackEvent",
        "MListNode",
        "UTextEditorBuffer",
        "PTrackIconData",
        "MTrack",
        "MAutomationNode",
        "MAutomationTrackEvent",
        "MAutoListNode",
        "MAutomationTrack",
    }
    found: dict[str, int] = {}
    for pos, (kind, name, ver, np) in sorted(tags.items()):
        if name in wanted and name not in found:
            found[name] = pos
    missing = wanted - set(found.keys())
    if missing:
        raise ValueError(f"Thiếu base class trong project Cubase/Nuendo: {sorted(missing)}")
    return found


def remap_template_class_refs(tmpl: bytes, ref_map: dict[int, str], target_base_offs: dict[str, int]) -> bytes:
    """Remap class REF offsets in a binary template to match the target project's base offsets."""
    mut = bytearray(tmpl)
    for old_off, cname in ref_map.items():
        new_off = target_base_offs[cname]
        if old_off == new_off:
            continue
        old_pat = struct.pack(">Q", 0x8000000000000000 | old_off)
        new_pat = struct.pack(">Q", 0x8000000000000000 | new_off)
        i = 0
        while True:
            p = mut.find(old_pat, i)
            if p == -1:
                break
            mut[p : p + 8] = new_pat
            i = p + 8
    return bytes(mut)


def build_group_channel(
    grp_tmpl_remapped: bytes,
    target_base_offs: dict[str, int],
    folder_name: str,
    id_string: str,
    color_idx: int,
    own_input_bus_uid: int,
    recorder_bus_uid: int,
    stereo_out_uid: int,
    alloc_rtid,
    alloc_cvport,
    alloc_qc,
) -> bytes:
    valid_targets = set(target_base_offs.values())
    grp_objs = []
    i = 0
    while True:
        idx = grp_tmpl_remapped.find(b"\x80\x00\x00\x00\x00", i)
        if idx == -1:
            break
        val = struct.unpack(">Q", grp_tmpl_remapped[idx : idx + 8])[0]
        tgt = val & 0x7FFFFFFFFFFFFFFF
        if tgt in valid_targets and idx + 16 <= len(grp_tmpl_remapped):
            sz = struct.unpack(">Q", grp_tmpl_remapped[idx + 8 : idx + 16])[0]
            if idx + 16 + sz <= len(grp_tmpl_remapped):
                cname = next(k for k, v in target_base_offs.items() if v == tgt)
                grp_objs.append((idx, idx + 8, idx + 16, idx + 16 + sz, cname, "REF", tgt))
        i = idx + 1
    grp_objs.sort(key=lambda x: (x[0], -x[3]))
    assert len(grp_objs) == 9, f"Expected 9 objects in GRP_TEMPLATE, got {len(grp_objs)}"

    replacements = []
    old_str = b"\x00\x00\x00\x0cBASS BUS\x00\xef\xbb\xbf"
    nb = folder_name.encode("utf-8")
    new_str = struct.pack(">I", len(nb) + 4) + nb + b"\x00\xef\xbb\xbf"
    i = 0
    str_cnt = 0
    while True:
        p = grp_tmpl_remapped.find(old_str, i)
        if p == -1:
            break
        replacements.append((p, p + len(old_str), new_str))
        str_cnt += 1
        i = p + 1
    assert str_cnt == 4

    old_id = b"\x00\x00\x00\x0fGroupChannel 8\x00"
    ib = id_string.encode("ascii")
    new_id = struct.pack(">I", len(ib) + 1) + ib + b"\x00"
    p_id = grp_tmpl_remapped.find(old_id)
    assert p_id != -1 and grp_tmpl_remapped.count(old_id) == 1
    replacements.append((p_id, p_id + len(old_id), new_id))

    buf = apply_replacements_with_sizes(grp_tmpl_remapped, grp_objs, replacements)
    mut = bytearray(buf)

    p_braf = mut.find(b"braF\x00\x01")
    assert p_braf != -1
    mut[p_braf + 6 : p_braf + 14] = struct.pack(">Q", color_idx)

    p_own = mut.find(b"OwnInputBus")
    p_own_uid = mut.find(b"Bus UID\x00\x00\x01", p_own, p_own + 120)
    mut[p_own_uid + 10 : p_own_uid + 18] = struct.pack(">Q", own_input_bus_uid)

    p_rec = mut.find(b"RecorderBus")
    p_rec_uid = mut.find(b"Bus UID\x00\x00\x01", p_rec, p_rec + 120)
    mut[p_rec_uid + 10 : p_rec_uid + 18] = struct.pack(">Q", recorder_bus_uid)

    obv_prefix = b"OutputBusValue\x00\x00\x02\x00\x06\x00\x00\x00\x01\x00\x00\x00\x06Value\x00\x00\x01"
    p_obv = mut.find(obv_prefix)
    assert p_obv != -1
    v_off = p_obv + len(obv_prefix)
    mut[v_off : v_off + 8] = struct.pack(">Q", stereo_out_uid)

    rt_pat = b"\x00\x00\x00\nRuntimeID\x00\x00\x01"
    i = 0
    while True:
        p = mut.find(rt_pat, i)
        if p == -1:
            break
        mut[p + len(rt_pat) : p + len(rt_pat) + 8] = struct.pack(">Q", alloc_rtid())
        i = p + len(rt_pat) + 8

    cv_pat = b"\x00\x00\x00\tCVPortID\x00\x00\x01"
    i = 0
    while True:
        p = mut.find(cv_pat, i)
        if p == -1:
            break
        mut[p + len(cv_pat) : p + len(cv_pat) + 8] = struct.pack(">Q", alloc_cvport())
        i = p + len(cv_pat) + 8

    cma_pat = b"\x00\x00\x00\x08CmArray\x00"
    p_cma = mut.find(cma_pat)
    mut[p_cma + len(cma_pat) : p_cma + len(cma_pat) + 8] = struct.pack(">Q", alloc_qc())

    qc_pat = b"\x00\x00\x00\x13QCDestinationValue\x00"
    i = 0
    while True:
        p = mut.find(qc_pat, i)
        if p == -1:
            break
        mut[p + len(qc_pat) : p + len(qc_pat) + 8] = struct.pack(">Q", alloc_qc())
        i = p + len(qc_pat) + 8

    matrk_ref = struct.pack(">Q", 0x8000000000000000 | target_base_offs["MAutomationTrack"])
    p_matrk = mut.find(matrk_ref)
    assert p_matrk != -1
    mut[p_matrk + 17] = 0

    return bytes(mut)


def _find_chunk_indices(chunks):
    arch1_idx = None
    dev_idx = None
    for i in range(0, len(chunks) - 1, 2):
        root_payload = chunks[i][3]
        if b"Arrangement1" in root_payload or b"PArrangement" in root_payload:
            arch1_idx = i + 1
        elif b"Devices" in root_payload:
            dev_idx = i + 1
    if arch1_idx is None or dev_idx is None:
        raise ValueError("Không tìm thấy chunk Arrangement1 hoặc Devices trong file .npr/.cpr.")
    return arch1_idx, dev_idx


def _discover_stereo_out_uid(dev: bytes, arch: bytes, objs: list) -> int:
    p_so = dev.find(b"Stereo Out\x00\xef\xbb\xbf")
    if p_so != -1:
        pu = dev.find(b"Bus UID\x00\x00\x01", p_so, p_so + 80)
        if pu != -1:
            return struct.unpack(">Q", dev[pu + 10 : pu + 18])[0]
    obv_prefix = b"OutputBusValue\x00\x00\x02\x00\x06\x00\x00\x00\x01\x00\x00\x00\x06Value\x00\x00\x01"
    vals = []
    for o in objs:
        if o[4] == "MAudioTrackEvent":
            p = arch.find(obv_prefix, o[2], o[3])
            if p != -1:
                vals.append(struct.unpack(">Q", arch[p + len(obv_prefix) : p + len(obv_prefix) + 8])[0])
    if vals:
        return Counter(vals).most_common(1)[0][0]
    return 6


_PH_FADE_IN = struct.pack(">Q", 0x80000000007777A1)
_PH_FADE_OUT = struct.pack(">Q", 0x80000000007777A2)
_PH_LIN_INTERP = struct.pack(">Q", 0x80000000007777A3)
_PH_PAC_PTR = struct.pack(">Q", 0x80000000007777A4)
_PH_MAE_PTR = struct.pack(">Q", 0x80000000007777A5)
_PH_VCN_PTR = struct.pack(">Q", 0x80000000007777A6)

_TAG_MFADE_BASE = b"\xff\xff\xff\xff\xff\xff\xff\xfe\x00\x00\x00\x06MFade\x00\x00\x03"
_TAG_MFADE_IN = b"\xff\xff\xff\xff\xff\xff\xff\xff\x00\x00\x00\x08MFadeIn\x00\x00\x00"
_TAG_MFADE_OUT = b"\xff\xff\xff\xff\xff\xff\xff\xff\x00\x00\x00\x09MFadeOut\x00\x00\x00"
_TAG_MINTERP_BASE = b"\xff\xff\xff\xff\xff\xff\xff\xfe\x00\x00\x00\x0eMInterpolator\x00\x00\x00"
_TAG_MLIN_INTERP = b"\xff\xff\xff\xff\xff\xff\xff\xff\x00\x00\x00\x14MLinearInterpolator\x00\x00\x00"


def _extract_nuendo_tempo_sig(arch: bytes, objs: list) -> tuple[float, int, int]:
    """Extract (bpm, time_sig_num, time_sig_den) from MTempoTrackEvent and MSignatureTrackEvent."""
    bpm = 120.0
    mt = [o for o in objs if o[4] == "MTempoTrackEvent"]
    if mt:
        b = arch[mt[0][2] : mt[0][3]]
        if len(b) >= 34:
            flag = struct.unpack(">I", b[30:34])[0]
            if flag != 0:
                cand = struct.unpack(">f", b[26:30])[0]
                if 20.0 <= cand <= 300.0:
                    bpm = float(cand)
            else:
                spb = struct.unpack(">f", b[4:8])[0]
                if spb > 0.0:
                    cand = 60.0 / float(spb)
                    if 20.0 <= cand <= 300.0:
                        bpm = cand
    ts_num, ts_den = 4, 4
    ms = [o for o in objs if o[4] == "MSignatureTrackEvent"]
    if ms:
        sb = arch[ms[0][2] : ms[0][3]]
        if len(sb) >= 12:
            n, d = struct.unpack(">HH", sb[8:12])
            if 1 <= n <= 32 and d in (1, 2, 4, 8, 16, 32):
                ts_num, ts_den = n, d
    return bpm, ts_num, ts_den


def _patch_nuendo_tempo(arch_mut: bytearray, objs: list, new_bpm: float):
    mt = [o for o in objs if o[4] == "MTempoTrackEvent"]
    if not mt:
        return
    bstart = mt[0][2]
    bend = mt[0][3]
    if bend - bstart >= 34:
        arch_mut[bstart + 4 : bstart + 8] = struct.pack(">f", 60.0 / float(new_bpm))
        arch_mut[bstart + 26 : bstart + 30] = struct.pack(">f", float(new_bpm))
        arch_mut[bstart + 30 : bstart + 34] = struct.pack(">I", 65536)


def _extract_clip_info_from_track(arch: bytes, objs: list, track_obj, project_path: str) -> tuple[str, Optional[str]]:
    """Return (stem_name, resolved_wav_path) from the first FNPath inside PAudioClip, if any."""
    pacs = [o for o in objs if track_obj[2] <= o[0] and o[3] <= track_obj[3] and o[4] == "PAudioClip"]
    if not pacs:
        return "", None
    pac = pacs[0]
    fns = [o for o in objs if pac[2] <= o[0] and o[3] <= pac[3] and o[4] == "FNPath"]
    if not fns:
        return "", None
    fb = arch[fns[0][2] : fns[0][3]]
    if len(fb) < 8:
        return "", None
    slen0 = struct.unpack(">I", fb[:4])[0]
    fname = ""
    if 4 <= slen0 < len(fb) and fb[4 + slen0 - 4 : 4 + slen0] == b"\x00\xef\xbb\xbf":
        fname = fb[4 : 4 + slen0 - 4].decode("utf-8", errors="replace")
    if not fname:
        return "", None
    stem = os.path.splitext(os.path.basename(fname))[0]

    proj_dir = os.path.dirname(os.path.abspath(project_path))
    candidates = []
    sep = fb.find(b"\x00\x00\x00\x01\x00\x00")
    if sep != -1 and sep + 10 <= len(fb):
        dlen = struct.unpack(">I", fb[sep + 6 : sep + 10])[0]
        if 4 <= dlen <= len(fb) - (sep + 10):
            raw_d = fb[sep + 10 : sep + 10 + dlen - 4].decode("utf-8", errors="replace")
            candidates.append(os.path.join(raw_d, fname))
    candidates.append(os.path.join(proj_dir, "Audio", fname))
    candidates.append(os.path.join(proj_dir, fname))

    for cand in candidates:
        if cand and os.path.isfile(cand):
            return stem, cand
    return stem, None


def _make_fade_obj(is_fade_in: bool, fade_samples: float, fade_state: dict) -> bytes:
    if fade_samples <= 0.0:
        return b"\x00" * 8
    interp_body = (
        struct.pack(">I8d", 2, 0.0, 0.0, fade_samples, 1.0, 0.0, fade_samples, 0.0, 1.0)
        if is_fade_in
        else struct.pack(">I8d", 2, 0.0, 1.0, fade_samples, 0.0, 0.0, fade_samples, 0.0, 1.0)
    )
    if not fade_state["lin_interp_defined"]:
        fade_state["lin_interp_defined"] = True
        fade_state["emitted_defs"].add("MLinearInterpolator")
        interp_obj = _TAG_MINTERP_BASE + _TAG_MLIN_INTERP + struct.pack(">Q", len(interp_body)) + interp_body
    else:
        interp_obj = _PH_LIN_INTERP + struct.pack(">Q", len(interp_body)) + interp_body

    fade_body = interp_obj + struct.pack(">d", 0.5)
    cname = "MFadeIn" if is_fade_in else "MFadeOut"
    flag_key = "fade_in_defined" if is_fade_in else "fade_out_defined"
    if not fade_state[flag_key]:
        fade_state[flag_key] = True
        fade_state["emitted_defs"].add(cname)
        hdr = b""
        if not fade_state["mfade_base_defined"]:
            fade_state["mfade_base_defined"] = True
            hdr += _TAG_MFADE_BASE
        hdr += _TAG_MFADE_IN if is_fade_in else _TAG_MFADE_OUT
        return hdr + struct.pack(">Q", len(fade_body)) + fade_body
    ph = _PH_FADE_IN if is_fade_in else _PH_FADE_OUT
    return ph + struct.pack(">Q", len(fade_body)) + fade_body


def _split_track_audio_events(
    track_blob: bytes,
    track_rel_objs: list,
    segments: list[tuple[float, float, float, float]],
    sr: int,
    fade_state: dict,
    mae_ref_bytes: bytes,
    vcn_ref_bytes: bytes,
) -> tuple[bytes, bool]:
    maes = [o for o in track_rel_objs if o[4] == "MAudioEvent"]
    if len(maes) != 1:
        return track_blob, False
    mae = maes[0]
    sub = [o for o in track_rel_objs if mae[2] <= o[0] and o[3] <= mae[3]]
    pacs = [o for o in sub if o[4] == "PAudioClip"]
    vcns = [o for o in sub if o[4] == "VolumeCurveDataNode"]
    if len(pacs) != 1 or len(vcns) != 1:
        return track_blob, False

    pac = pacs[0]
    vcn = vcns[0]
    if mae[2] < 4:
        return track_blob, False
    ev_cnt_off = mae[0] - 4
    if struct.unpack(">I", track_blob[ev_cnt_off : mae[0]])[0] != 1:
        return track_blob, False

    orig_start_sec, _orig_len_samp, orig_off_samp = struct.unpack(">ddd", track_blob[mae[2] + 2 : mae[2] + 26])
    # Layout between pac[3] and vcn[0]: 8B seq_num + 24B (fade_in, fade_out, zero) + event_tail_after_nulls
    between_len = vcn[0] - pac[3]
    if between_len < 32:
        return track_blob, False
    seq_bytes = track_blob[pac[3] : pac[3] + 8]
    event_tail_after_nulls = track_blob[pac[3] + 32 : vcn[0]]

    pac_full_bytes = track_blob[pac[0] : pac[3]]
    vcn_body_bytes = track_blob[vcn[2] : vcn[3]]
    vcn_full_bytes = track_blob[vcn[0] : vcn[3]]

    new_maes = bytearray()
    for idx, (seg_s, seg_e, fi_s, fo_s) in enumerate(segments):
        st_sec = orig_start_sec + seg_s
        ln_samp = (seg_e - seg_s) * float(sr)
        off_samp = orig_off_samp + seg_s * float(sr)
        fi_obj = _make_fade_obj(True, fi_s * float(sr), fade_state)
        fo_obj = _make_fade_obj(False, fo_s * float(sr), fade_state)

        if idx == 0:
            vcn_hdr = _PH_VCN_PTR if vcn[5] == "REF" else track_blob[vcn[0] : vcn[1]]
            body = (
                b"\x00\x00"
                + struct.pack(">ddd", st_sec, ln_samp, off_samp)
                + pac_full_bytes
                + seq_bytes
                + fi_obj
                + fo_obj
                + (b"\x00" * 8)
                + event_tail_after_nulls
                + vcn_hdr
                + struct.pack(">Q", len(vcn_body_bytes))
                + vcn_body_bytes
            )
            mae_hdr = track_blob[mae[0] : mae[1]]
            new_maes += mae_hdr + struct.pack(">Q", len(body)) + body
        else:
            body = (
                b"\x00\x00"
                + struct.pack(">ddd", st_sec, ln_samp, off_samp)
                + _PH_PAC_PTR
                + struct.pack(">Q", idx + 1)
                + fi_obj
                + fo_obj
                + (b"\x00" * 8)
                + event_tail_after_nulls
                + vcn_ref_bytes
                + struct.pack(">Q", len(vcn_body_bytes))
                + vcn_body_bytes
            )
            new_maes += mae_ref_bytes + struct.pack(">Q", len(body)) + body

    reps = [
        (ev_cnt_off, mae[0], struct.pack(">I", len(segments))),
        (mae[0], mae[3], bytes(new_maes)),
    ]
    return apply_replacements_with_sizes(track_blob, track_rel_objs, reps), True


def _resolve_structural_pointers(assembled: bytearray, objs_final: list, tags_final: dict, ep_sz_off: Optional[int]):
    by_name = {}
    for o in objs_final:
        by_name.setdefault(o[4], []).append(o)

    sp_marker = b"StretchPreset\x00\x00\x12"
    for m in by_name.get("MAudioTrackEvent", []):
        sub = [o for o in objs_final if m[2] <= o[0] and o[3] <= m[3]]
        pacs = [o for o in sub if o[4] == "PAudioClip"]
        acs = [o for o in sub if o[4] == "AudioCluster"]
        afs = [o for o in sub if o[4] == "AudioFile"]
        acss = [o for o in sub if o[4] == "AClusterSegment"]
        if pacs and acs and afs and acss:
            pac = pacs[0]
            fn_clips = [o for o in sub if o[4] == "FNPath" and pac[2] <= o[0] and o[3] <= pac[3]]
            if fn_clips:
                fn_clip = fn_clips[0]
                assembled[acs[0][2] : acs[0][2] + 8] = struct.pack(">Q", fn_clip[1])
                assembled[afs[0][2] + 18 : afs[0][2] + 26] = struct.pack(">Q", fn_clip[1])
                assembled[acss[0][2] : acss[0][2] + 8] = struct.pack(">Q", afs[0][1])
            if pac[5] == "REF" and ep_sz_off is not None:
                p_sp = assembled.find(sp_marker, pac[2], pac[3])
                if p_sp != -1:
                    assembled[p_sp + len(sp_marker) : p_sp + len(sp_marker) + 8] = struct.pack(">Q", ep_sz_off)
            # Patch secondary MAudioEvents on this track to point to pacs[0][1]
            maes = [o for o in sub if o[4] == "MAudioEvent"]
            for mae in maes[1:]:
                assembled[mae[2] + 26 : mae[2] + 34] = struct.pack(">Q", pac[1])

    matrk_list = by_name.get("MAutomationTrack", [])
    for man in by_name.get("MAutomationNode", []):
        enc = [t for t in matrk_list if man[2] <= t[0] and t[3] <= man[3]]
        if len(enc) == 1:
            assembled[man[3] - 10 : man[3] - 2] = struct.pack(">Q", enc[0][1])

    mdte_list = by_name.get("MDeviceTrackEvent", [])
    for mft in by_name.get("MFolderTrack", []):
        child_mdtes = [d for d in mdte_list if mft[2] <= d[0] and d[3] <= mft[3]]
        p_tggf = assembled.find(b"tGgF\x00\x12", mft[2], mft[3])
        if p_tggf != -1 and len(child_mdtes) == 1:
            assembled[p_tggf + 6 : p_tggf + 14] = struct.pack(">Q", child_mdtes[0][1])

    clip_sz_by_name = {}
    for pac in by_name.get("PAudioClip", []):
        slen = struct.unpack(">I", assembled[pac[2] : pac[2] + 4])[0]
        if 4 < slen < 512:
            cname = assembled[pac[2] + 4 : pac[2] + 4 + slen - 4].decode("utf-8", errors="replace")
            clip_sz_by_name[cname] = pac[1]

    for gte in by_name.get("GTreeEntry", []):
        cur_ptr = struct.unpack(">Q", assembled[gte[2] : gte[2] + 8])[0]
        if cur_ptr != 0:
            slen = struct.unpack(">I", assembled[gte[2] + 14 : gte[2] + 18])[0]
            if 4 < slen < 512:
                nm = assembled[gte[2] + 18 : gte[2] + 18 + slen - 4].decode("utf-8", errors="replace")
                if nm in clip_sz_by_name:
                    assembled[gte[2] : gte[2] + 8] = struct.pack(">Q", clip_sz_by_name[nm])

    track_objs = [o for o in objs_final if o[4] in ("MFolderTrack", "MDeviceTrackEvent", "MAudioTrackEvent")]
    p_ml = assembled.find(b"MLoudnessTrackEvent") - 12
    tbl_cnt = len(track_objs)
    tbl_s = p_ml - tbl_cnt * 10
    assert struct.unpack(">H", assembled[tbl_s - 2 : tbl_s])[0] == tbl_cnt, "MRoot track table count mismatch"
    for k, to in enumerate(track_objs):
        eo = tbl_s + k * 10
        assembled[eo : eo + 10] = struct.pack(">HQ", k + 1, to[1])


def _reparse_track_rel_objs(blob: bytes, external_targets: dict[int, str]) -> list:
    """Parse all DEF and REF objects inside a track blob, including REFs to external prefix/placeholder targets."""
    _, objs_local, _ = parse_arch_objects(blob)
    seen_starts = {o[0] for o in objs_local}
    extra = []
    i = 0
    while True:
        idx = blob.find(b"\x80\x00\x00\x00\x00", i)
        if idx == -1:
            break
        if idx not in seen_starts and idx + 16 <= len(blob):
            val = struct.unpack(">Q", blob[idx : idx + 8])[0]
            tgt = val & 0x7FFFFFFFFFFFFFFF
            if tgt in external_targets:
                sz = struct.unpack(">Q", blob[idx + 8 : idx + 16])[0]
                bend = idx + 16 + sz
                if bend <= len(blob):
                    extra.append((idx, idx + 8, idx + 16, bend, external_targets[tgt], "REF", tgt))
                    seen_starts.add(idx)
        i = idx + 1
    combined = objs_local + extra
    combined.sort(key=lambda x: (x[0], -x[3]))
    return combined


def _patch_fade_placeholders(assembled: bytearray, objs_now: list):
    def_conc = {}
    for o in objs_now:
        if o[5] == "DEF" and o[4] not in def_conc:
            def_conc[o[4]] = o[6]
    ph_map = {
        _PH_FADE_IN: "MFadeIn",
        _PH_FADE_OUT: "MFadeOut",
        _PH_LIN_INTERP: "MLinearInterpolator",
        _PH_MAE_PTR: "MAudioEvent",
        _PH_VCN_PTR: "VolumeCurveDataNode",
    }
    for ph, cname in ph_map.items():
        if cname not in def_conc:
            continue
        rep = struct.pack(">Q", 0x8000000000000000 | def_conc[cname])
        pos = 0
        while True:
            hit = assembled.find(ph, pos)
            if hit == -1:
                break
            assembled[hit : hit + 8] = rep
            pos = hit + 8


def _sync_colors_already_grouped(
    d_tgt: bytes,
    chunks: list,
    arch1_idx: int,
    a_tgt: bytes,
    tags: list,
    objs: list,
    color_children: bool,
    out_path: str,
    in_path: str = "",
    silence_cfg: Optional[SilenceConfig] = None,
):
    """Sync child MAudioTrackEvent colors and optionally apply group-aligned silence splitting."""
    mtl_top = [o for o in objs if o[4] == "MTrackList"][0]
    old_mtl_end = mtl_top[3]

    top_children = [
        o for o in objs
        if o[4] in ("MFolderTrack", "MAudioTrackEvent", "MDeviceTrackEvent")
        and mtl_top[2] + 22 <= o[0] < old_mtl_end
    ]
    direct_children = []
    cur_end = mtl_top[2] + 22
    for o in top_children:
        if o[0] >= cur_end:
            direct_children.append(o)
            cur_end = o[3]

    # Collect tracks & clip info for optional silence splitting
    all_mates = [o for o in objs if o[4] == "MAudioTrackEvent" and mtl_top[2] + 22 <= o[0] < old_mtl_end]
    track_bus_map: dict[int, str] = {}
    report_groups: dict[str, list[str]] = {}
    reps: list[tuple[int, int, bytes]] = []

    for folder in direct_children:
        if folder[4] != "MFolderTrack":
            tname = get_track_name(a_tgt, objs, folder)
            report_groups.setdefault("Top-Level", []).append(tname)
            track_bus_map[folder[0]] = "VOCAL"
            continue
        fname = get_track_name(a_tgt, objs, folder)
        p_f_braf = a_tgt.rfind(b"braF\x00\x01", folder[2], folder[3])
        if p_f_braf == -1:
            continue
        f_color = struct.unpack(">Q", a_tgt[p_f_braf + 6 : p_f_braf + 14])[0]
        child_mates = [o for o in objs if folder[2] <= o[0] and o[3] <= folder[3] and o[4] == "MAudioTrackEvent"]
        for m in child_mates:
            m_name = get_track_name(a_tgt, objs, m)
            report_groups.setdefault(fname, []).append(m_name)
            track_bus_map[m[0]] = fname
            if color_children:
                mln = [o for o in objs if m[2] <= o[0] and o[3] <= m[3] and o[4] == "MListNode"][0]
                mat_list = [o for o in objs if m[2] <= o[0] and o[3] <= m[3] and o[4] == "MAudioTrack"]
                search_end = mat_list[0][0] if mat_list else m[3]
                p_cb = a_tgt.find(b"braF\x00\x01", mln[3], search_end)
                if p_cb != -1:
                    if struct.unpack(">Q", a_tgt[p_cb + 6 : p_cb + 14])[0] != f_color:
                        reps.append((p_cb + 6, p_cb + 14, struct.pack(">Q", f_color)))
                else:
                    attr_cnt = struct.unpack(">I", a_tgt[mln[3] : mln[3] + 4])[0]
                    reps.append((mln[3], mln[3] + 4, struct.pack(">I", attr_cnt + 1)))
                    reps.append((mln[3] + 4, mln[3] + 4, b"braF\x00\x01" + struct.pack(">Q", f_color)))

    split_results: dict = {}
    bpm_old, ts_num, ts_den = _extract_nuendo_tempo_sig(a_tgt, objs)
    all_wavs = []
    for m in all_mates:
        _, wp = _extract_clip_info_from_track(a_tgt, objs, m, in_path)
        if wp:
            all_wavs.append(wp)
    bpm, tempo_updated = resolve_project_tempo(
        bpm_old,
        ".npr",
        all_wavs,
        auto_tempo=(silence_cfg.auto_tempo if silence_cfg else True),
        bpm_override=(silence_cfg.bpm_override if silence_cfg else None),
    )
    silence_stats = {
        "tracks_split": 0,
        "total_segments": 0,
        "silence_removed_sec": 0.0,
        "tempo_updated": tempo_updated,
        "bpm_old": round(bpm_old, 2),
        "bpm": round(bpm, 2),
        "time_sig": f"{ts_num}/{ts_den}",
    }
    if silence_cfg and silence_cfg.enabled and in_path:
        sc_items = []
        for m in all_mates:
            maes = [o for o in objs if m[2] <= o[0] and o[3] <= m[3] and o[4] == "MAudioEvent"]
            if len(maes) != 1:
                continue
            _, wav_path = _extract_clip_info_from_track(a_tgt, objs, m, in_path)
            if not wav_path:
                continue
            st_sec, _, _ = struct.unpack(">ddd", a_tgt[maes[0][2] + 2 : maes[0][2] + 26])
            sc_items.append(
                {
                    "key": m[0],
                    "bus": track_bus_map.get(m[0], "FX BUS"),
                    "wav_path": wav_path,
                    "clip_start_sec": st_sec,
                    "clip_offset_sec": 0.0,
                    "clip_dur_sec": None,
                }
            )
        split_results, silence_stats = compute_group_aligned_segments(
            sc_items, silence_cfg, bpm=bpm, time_sig_num=ts_num, time_sig_den=ts_den
        )
        silence_stats["tempo_updated"] = tempo_updated
        silence_stats["bpm_old"] = round(bpm_old, 2)

    if not reps and not split_results and not tempo_updated:
        with open(out_path, "wb") as f:
            f.write(d_tgt)
        return {
            "daw": "Nuendo / Cubase",
            "output_path": out_path,
            "groups": report_groups,
            "silence_stats": silence_stats,
            "note": "Project đã được phân nhóm và tô màu sẵn.",
        }

    # Apply color + split per track cleanly
    prefix_defs = {o[4]: o[6] for o in objs if o[0] < mtl_top[2] and o[5] == "DEF"}
    fade_state = {
        "mfade_base_defined": ("MFadeIn" in prefix_defs or "MFadeOut" in prefix_defs),
        "fade_in_defined": "MFadeIn" in prefix_defs,
        "fade_out_defined": "MFadeOut" in prefix_defs,
        "lin_interp_defined": "MLinearInterpolator" in prefix_defs,
        "emitted_defs": set(),
    }
    mae_def = [o for o in objs if o[4] == "MAudioEvent" and o[5] == "DEF"]
    vcn_def = [o for o in objs if o[4] == "VolumeCurveDataNode" and o[5] == "DEF"]
    mae_ref_bytes = _PH_MAE_PTR if mae_def else b""
    vcn_ref_bytes = _PH_VCN_PTR if vcn_def else b""
    vcn_old_conc = vcn_def[0][6] if vcn_def else None

    mate_def_conc_to_name = {
        o[6]: o[4]
        for o in objs
        if o[5] == "DEF" and any(m[0] <= o[0] and o[3] <= m[3] for m in all_mates)
    }
    mate_ph_by_conc = {
        conc: struct.pack(">Q", 0x8000000000777800 + idx)
        for idx, conc in enumerate(sorted(mate_def_conc_to_name))
    }
    mate_ph_to_name = {ph: mate_def_conc_to_name[conc] for conc, ph in mate_ph_by_conc.items()}

    if split_results:
        ext_targets = {pos: info[1] for pos, info in tags.items() if pos < old_mtl_end}
        ext_targets.update(mate_def_conc_to_name)
        ext_targets[0x7777A4] = "PAudioClip"
        ext_targets[0x7777A5] = "MAudioEvent"
        ext_targets[0x7777A6] = "VolumeCurveDataNode"
        for idx, cname in enumerate(mate_def_conc_to_name.values()):
            ext_targets[0x777800 + idx] = cname
        for m in all_mates:
            if m[0] not in split_results:
                continue
            m_blob = a_tgt[m[0] : m[3]]
            rel_objs = [
                (o[0] - m[0], o[1] - m[0], o[2] - m[0], o[3] - m[0], o[4], o[5], o[6])
                for o in objs
                if m[0] <= o[0] and o[3] <= m[3]
            ]
            track_reps = [(rs - m[0], re_ - m[0], rb) for rs, re_, rb in reps if m[0] <= rs and re_ <= m[3]]
            reps = [r for r in reps if not (m[0] <= r[0] and r[1] <= m[3])]
            if track_reps:
                m_blob = apply_replacements_with_sizes(m_blob, rel_objs, track_reps)
                rel_objs = _reparse_track_rel_objs(m_blob, ext_targets)
            sr = split_results[m[0]]["sr"]
            segs = split_results[m[0]]["segments"]
            new_m_blob, ok_split = _split_track_audio_events(
                m_blob, rel_objs, segs, sr, fade_state, mae_ref_bytes, vcn_ref_bytes
            )
            if ok_split:
                rel_split = _reparse_track_rel_objs(new_m_blob, ext_targets)
                mut_m = bytearray(new_m_blob)
                for ro in rel_split:
                    if ro[5] == "REF" and ro[6] in mate_ph_by_conc:
                        mut_m[ro[0] : ro[0] + 8] = mate_ph_by_conc[ro[6]]
                reps.append((m[0], m[3], bytes(mut_m)))

    # Demote any old DEF in tail that was newly defined inside MTrackList
    tail_old_defs = {}
    for cname in fade_state["emitted_defs"]:
        for o in objs:
            if o[0] >= old_mtl_end and o[5] == "DEF" and o[4] == cname:
                tail_old_defs[o[6]] = cname
                ph = _PH_LIN_INTERP if cname == "MLinearInterpolator" else (_PH_FADE_IN if cname == "MFadeIn" else _PH_FADE_OUT)
                reps.append((o[0], o[1], ph))

    sorted_reps = sorted(reps, key=lambda r: r[0])

    def shift_off(x: int) -> int:
        s = x
        for rs, re_, rb in sorted_reps:
            if x >= re_:
                s += len(rb) - (re_ - rs)
        return s

    new_arch = bytearray(apply_replacements_with_sizes(a_tgt, objs, sorted_reps))

    # Shift existing REFs
    for o in objs:
        if o[5] == "REF":
            # Skip REFs inside replaced track blobs (their internal REFs were already handled or patched below)
            if any(rs <= o[0] and o[3] <= re_ for rs, re_, _ in sorted_reps):
                continue
            new_ref_pos = shift_off(o[0])
            if o[6] in tail_old_defs:
                cname = tail_old_defs[o[6]]
                ph = _PH_LIN_INTERP if cname == "MLinearInterpolator" else (_PH_FADE_IN if cname == "MFadeIn" else _PH_FADE_OUT)
                new_arch[new_ref_pos : new_ref_pos + 8] = ph
            elif o[6] in mate_ph_by_conc:
                new_arch[new_ref_pos : new_ref_pos + 8] = mate_ph_by_conc[o[6]]
            elif vcn_old_conc is not None and o[6] == vcn_old_conc:
                new_arch[new_ref_pos : new_ref_pos + 8] = _PH_VCN_PTR
            else:
                new_tgt = shift_off(o[6])
                new_arch[new_ref_pos : new_ref_pos + 8] = struct.pack(">Q", 0x8000000000000000 | new_tgt)

    _, objs_mid, _ = parse_arch_objects(bytes(new_arch))
    _patch_fade_placeholders(new_arch, objs_mid)
    mid_def_conc = {}
    for o in objs_mid:
        if o[5] == "DEF" and o[4] not in mid_def_conc:
            mid_def_conc[o[4]] = o[6]
    for ph, cname in mate_ph_to_name.items():
        if cname not in mid_def_conc:
            continue
        rep = struct.pack(">Q", 0x8000000000000000 | mid_def_conc[cname])
        pos_s = 0
        while True:
            hit = new_arch.find(ph, pos_s)
            if hit == -1:
                break
            new_arch[hit : hit + 8] = rep
            pos_s = hit + 8

    tags_final, objs_final, cross_final = parse_arch_objects(bytes(new_arch))
    assert cross_final == 0, f"Crossings after color/silence sync: {cross_final}"
    ep_objs = [o for o in objs_final if o[4] == "ElastiquePreset"]
    ep_sz = ep_objs[0][1] if ep_objs else None
    _resolve_structural_pointers(new_arch, objs_final, tags_final, ep_sz)
    if tempo_updated:
        _patch_nuendo_tempo(new_arch, objs_final, bpm)

    arch1_pos = chunks[arch1_idx][1]
    out = bytearray()
    out += b"RIF2"
    out += struct.pack(">Q", len(d_tgt) - len(a_tgt) + len(new_arch) - 16)
    out += d_tgt[12:16]
    out += d_tgt[16 : arch1_pos + 4]
    out += struct.pack(">Q", len(new_arch))
    out += bytes(new_arch)
    out += d_tgt[arch1_pos + 12 + len(a_tgt) :]
    with open(out_path, "wb") as f:
        f.write(out)

    note = "Đã đồng bộ màu track con theo màu Group Track."
    if silence_stats["tracks_split"] > 0:
        grid_info = f", Grid {silence_stats['grid_snap']} @ {silence_stats['bpm']} BPM" if silence_stats.get("grid_sec", 0) > 0 else ""
        note += f" Đã cắt im lặng {silence_stats['tracks_split']} track ({silence_stats['total_segments']} đoạn, bỏ {silence_stats['silence_removed_sec']}s{grid_info}) + Fade In/Out."
    return {
        "daw": "Nuendo / Cubase",
        "output_path": out_path,
        "groups": report_groups,
        "silence_stats": silence_stats,
        "note": note,
    }


def organize_cubase_nuendo(
    in_path: str,
    out_path: str,
    color_children: bool = True,
    group_vocals: bool = False,
    silence_cfg: Optional[SilenceConfig] = None,
) -> dict:
    d_tgt, chunks = load_rif2_chunks(in_path)
    arch1_idx, dev_idx = _find_chunk_indices(chunks)
    a_tgt = chunks[arch1_idx][3]
    dev_tgt = chunks[dev_idx][3]

    tags, objs, crossings = parse_arch_objects(a_tgt)
    if crossings != 0:
        raise ValueError(f"Cấu trúc ARCH1 có lỗi lồng nhau ({crossings}).")

    mtl_top = [o for o in objs if o[4] == "MTrackList"][0]
    old_mtl_end = mtl_top[3]

    # Inspect direct children of top-level MTrackList
    direct_children = []
    cur_pos = mtl_top[2] + 22
    for o in objs:
        if o[4] in ("MFolderTrack", "MAudioTrackEvent", "MDeviceTrackEvent") and o[0] >= cur_pos and o[3] <= old_mtl_end:
            direct_children.append(o)
            cur_pos = o[3]

    top_mates = [o for o in direct_children if o[4] == "MAudioTrackEvent"]
    other_folders = [o for o in direct_children if o[4] == "MFolderTrack" and get_track_name(a_tgt, objs, o) != "Stereo Out"]

    # If already grouped into BUS folders with no ungrouped non-vocal audio tracks -> sync colors / silence
    has_non_vocal_top = any(classify_track(get_track_name(a_tgt, objs, m), group_vocals=False) is not None for m in top_mates)
    if other_folders and (not top_mates or not has_non_vocal_top):
        return _sync_colors_already_grouped(
            d_tgt, chunks, arch1_idx, a_tgt, tags, objs, color_children, out_path, in_path=in_path, silence_cfg=silence_cfg
        )

    if not top_mates:
        raise ValueError("Không tìm thấy Audio Track nào ở cấp top-level để sắp xếp.")

    # Load templates and remap base class REFs dynamically
    with open(resource_path(os.path.join("assets", "grp_template.bin")), "rb") as f:
        grp_tmpl_raw = f.read()
    with open(resource_path(os.path.join("assets", "folder_tail.bin")), "rb") as f:
        folder_tail_raw = f.read()

    target_base_offs = discover_base_offsets(tags, objs)
    grp_tmpl = remap_template_class_refs(grp_tmpl_raw, _REF_BASE_MAP, target_base_offs)
    folder_tail_tmpl = remap_template_class_refs(folder_tail_raw, {0x0003C5: "MTrack"}, target_base_offs)

    stereo_out_uid = _discover_stereo_out_uid(dev_tgt, a_tgt, objs)

    # Non-audio top-level tracks (e.g. Input/Output MFolderTrack) stay in prefix
    first_mate_start = top_mates[0][0]
    prefix = a_tgt[:first_mate_start]
    last_top_end = direct_children[-1][3]
    mtl_after_tracks = a_tgt[last_top_end:old_mtl_end]
    tail = a_tgt[old_mtl_end:]

    # Classify all top-level MAudioTrackEvents by unique index (supports duplicate track names!)
    bus_order = list(BUS_DEFINITIONS) + ([VOCAL_BUS_DEF] if group_vocals else [])
    buckets: dict[str, list[tuple[int, str, tuple, bytes, Optional[str]]]] = {b.name: [] for b in bus_order}
    ungrouped_vocals: list[tuple[int, str, tuple, bytes, Optional[str]]] = []

    for tidx, m in enumerate(top_mates):
        tname = get_track_name(a_tgt, objs, m)
        stem_name, wav_path = _extract_clip_info_from_track(a_tgt, objs, m, in_path)
        cls_name = stem_name if (is_generic_track_name(tname) and stem_name) else tname
        bname = classify_track(cls_name, group_vocals=group_vocals)
        blob = a_tgt[m[0] : m[3]]
        item = (tidx, tname, m, blob, wav_path)
        if bname is None:
            ungrouped_vocals.append(item)
        else:
            buckets[bname].append(item)

    non_empty_buses = [b for b in bus_order if buckets[b.name]]
    if not non_empty_buses:
        raise ValueError("Không có track nào được phân vào Bus Folder.")

    # Compute group-aligned silence segments if enabled + auto-tempo
    bpm_old, ts_num, ts_den = _extract_nuendo_tempo_sig(a_tgt, objs)
    all_wavs_ng = [
        wp
        for b in non_empty_buses
        for _, _, _, _, wp in buckets[b.name]
        if wp
    ] + [wp for _, _, _, _, wp in ungrouped_vocals if wp]
    bpm, tempo_updated = resolve_project_tempo(
        bpm_old,
        ".npr",
        all_wavs_ng,
        auto_tempo=(silence_cfg.auto_tempo if silence_cfg else True),
        bpm_override=(silence_cfg.bpm_override if silence_cfg else None),
    )

    split_results: dict = {}
    silence_stats = {
        "tracks_split": 0,
        "total_segments": 0,
        "silence_removed_sec": 0.0,
        "tempo_updated": tempo_updated,
        "bpm_old": round(bpm_old, 2),
        "bpm": round(bpm, 2),
        "time_sig": f"{ts_num}/{ts_den}",
    }
    if silence_cfg and silence_cfg.enabled:
        sc_items = []
        for b in non_empty_buses:
            for tidx, tname, m, _, wav_path in buckets[b.name]:
                if not wav_path:
                    continue
                maes = [o for o in objs if m[2] <= o[0] and o[3] <= m[3] and o[4] == "MAudioEvent"]
                if len(maes) == 1:
                    st_sec, _, _ = struct.unpack(">ddd", a_tgt[maes[0][2] + 2 : maes[0][2] + 26])
                    sc_items.append({"key": tidx, "bus": b.name, "wav_path": wav_path, "clip_start_sec": st_sec, "clip_offset_sec": 0.0, "clip_dur_sec": None})
        for tidx, tname, m, _, wav_path in ungrouped_vocals:
            if not wav_path:
                continue
            maes = [o for o in objs if m[2] <= o[0] and o[3] <= m[3] and o[4] == "MAudioEvent"]
            if len(maes) == 1:
                st_sec, _, _ = struct.unpack(">ddd", a_tgt[maes[0][2] + 2 : maes[0][2] + 26])
                sc_items.append({"key": tidx, "bus": "VOCAL", "wav_path": wav_path, "clip_start_sec": st_sec, "clip_offset_sec": 0.0, "clip_dur_sec": None})
        split_results, silence_stats = compute_group_aligned_segments(
            sc_items, silence_cfg, bpm=bpm, time_sig_num=ts_num, time_sig_den=ts_den
        )
        silence_stats["tempo_updated"] = tempo_updated
        silence_stats["bpm_old"] = round(bpm_old, 2)

    # Determine which MAudioTrackEvent will sit FIRST in the assembled ARCH1
    new_first_idx = buckets[non_empty_buses[0].name][0][0]
    old_first_idx = 0
    old_first_obj = top_mates[0]
    old_first_blob = a_tgt[old_first_obj[0] : old_first_obj[3]]

    # Find all DEFs defined inside old_first_obj
    old_first_rel_objs = [
        (o[0] - old_first_obj[0], o[1] - old_first_obj[0], o[2] - old_first_obj[0], o[3] - old_first_obj[0], o[4], o[5], o[6])
        for o in objs
        if old_first_obj[0] <= o[0] and o[3] <= old_first_obj[3]
    ]
    old_first_def_pos_to_name = {
        o[6]: o[4] for o in objs if o[5] == "DEF" and old_first_obj[0] <= o[0] < old_first_obj[3]
    }
    def_headers = {}
    for o in old_first_rel_objs:
        if o[5] == "DEF" and o[4] != "ElastiquePreset":
            def_headers[o[4]] = old_first_blob[o[0] : o[1]]
    ep_objs_old = [o for o in old_first_rel_objs if o[4] == "ElastiquePreset"]
    ep_full_bytes = old_first_blob[ep_objs_old[0][0] : ep_objs_old[0][3]] if ep_objs_old else None

    # Create unique placeholder REFs for all classes first defined in old_first_obj
    old_first_def_order = [o[4] for o in old_first_rel_objs if o[5] == "DEF" and o[4] != "ElastiquePreset"]
    ph_by_name = {cname: struct.pack(">Q", 0x8000000000000000 | (0x777700 + idx)) for idx, cname in enumerate(old_first_def_order)}
    ep_ph_bytes = struct.pack(">Q", 0x8888888888888888)
    sp_marker = b"StretchPreset\x00\x00\x12"

    # Build color & output bus lookup per unique track index
    color_by_track: dict[int, int] = {}
    bus_uid_by_track: dict[int, int] = {tidx: stereo_out_uid for tidx, _, _, _, _ in ungrouped_vocals}

    existing_buids = collect_u64_attr_values(a_tgt, b"Bus UID") | collect_u64_attr_values(dev_tgt, b"Bus UID")
    next_buid = max(100, (max(existing_buids) + 10) if existing_buids else 100)
    if next_buid % 2 == 1:
        next_buid += 1

    bus_allocations = []  # (BusDef, id_string, own_uid, rec_uid, children)
    existing_gc_ids = set(re.findall(rb"GroupChannel(?: \d+)?\x00", a_tgt))
    gc_num = 1

    for bdef in non_empty_buses:
        while True:
            id_str = "GroupChannel" if gc_num == 1 else f"GroupChannel {gc_num}"
            gc_num += 1
            if (id_str.encode("ascii") + b"\x00") not in existing_gc_ids:
                break
        rec_uid = next_buid
        own_uid = next_buid + 1
        next_buid += 2
        bus_allocations.append((bdef, id_str, own_uid, rec_uid, buckets[bdef.name]))
        for tidx, _, _, _, _ in buckets[bdef.name]:
            color_by_track[tidx] = bdef.nuendo_color
            bus_uid_by_track[tidx] = own_uid

    # Process every MAudioTrackEvent (promote/demote, colorize, OutputBusValue, silence split)
    obv_prefix = b"OutputBusValue\x00\x00\x02\x00\x06\x00\x00\x00\x01\x00\x00\x00\x06Value\x00\x00\x01"
    processed_tracks: dict[int, bytes] = {}
    need_swap_first = (new_first_idx != old_first_idx) and bool(def_headers)

    prefix_defs = {o[4]: o[6] for o in objs if o[0] < first_mate_start and o[5] == "DEF"}
    fade_state = {
        "mfade_base_defined": ("MFadeIn" in prefix_defs or "MFadeOut" in prefix_defs),
        "fade_in_defined": "MFadeIn" in prefix_defs,
        "fade_out_defined": "MFadeOut" in prefix_defs,
        "lin_interp_defined": "MLinearInterpolator" in prefix_defs,
        "emitted_defs": set(),
    }
    mae_ref_bytes = ph_by_name.get("MAudioEvent", struct.pack(">Q", 0x8000000000000000 | old_first_obj[6]))
    # Note: MAudioEvent DEF is inside old_first_obj; if not swapped, use its DEF conc_pos; if swapped, use ph_by_name["MAudioEvent"]
    mae_def_orig = [o for o in objs if old_first_obj[0] <= o[0] < old_first_obj[3] and o[4] == "MAudioEvent" and o[5] == "DEF"]
    vcn_def_orig = [o for o in objs if old_first_obj[0] <= o[0] < old_first_obj[3] and o[4] == "VolumeCurveDataNode" and o[5] == "DEF"]
    if need_swap_first:
        mae_ref_for_split = ph_by_name.get("MAudioEvent", _PH_MAE_PTR)
        vcn_ref_for_split = ph_by_name.get("VolumeCurveDataNode", _PH_VCN_PTR)
    else:
        mae_ref_for_split = struct.pack(">Q", 0x8000000000000000 | mae_def_orig[0][6]) if mae_def_orig else _PH_MAE_PTR
        vcn_ref_for_split = struct.pack(">Q", 0x8000000000000000 | vcn_def_orig[0][6]) if vcn_def_orig else _PH_VCN_PTR

    ext_targets_ng = {pos: info[1] for pos, info in tags.items() if pos < first_mate_start}
    for pos, cname in old_first_def_pos_to_name.items():
        ext_targets_ng[pos] = cname
    for idx, cname in enumerate(old_first_def_order):
        ext_targets_ng[0x777700 + idx] = cname
    if mae_def_orig:
        ext_targets_ng[mae_def_orig[0][6]] = "MAudioEvent"
    if vcn_def_orig:
        ext_targets_ng[vcn_def_orig[0][6]] = "VolumeCurveDataNode"
    ext_targets_ng[0x7777A4] = "PAudioClip"
    ext_targets_ng[0x7777A5] = "MAudioEvent"
    ext_targets_ng[0x7777A6] = "VolumeCurveDataNode"

    for tidx, nm, track_o, blob, _ in [item for b in non_empty_buses for item in buckets[b.name]] + ungrouped_vocals:
        rel_objs = [
            (o[0] - track_o[0], o[1] - track_o[0], o[2] - track_o[0], o[3] - track_o[0], o[4], o[5], o[6])
            for o in objs
            if track_o[0] <= o[0] and o[3] <= track_o[3]
        ]

        # 1. Colorize if in a bus and color_children is enabled
        cur_blob = blob
        if color_children and tidx in color_by_track:
            cur_blob = apply_track_color(cur_blob, rel_objs, color_by_track[tidx])
            if len(cur_blob) != len(blob):
                delta_c = len(cur_blob) - len(blob)
                mln0 = [o for o in rel_objs if o[4] == "MListNode"][0]
                ins_p = mln0[3] + 4
                new_rel = []
                for ro in rel_objs:
                    s0, szo, bs0, be0, rnm, rk, rt = ro
                    ns0 = s0 + (delta_c if s0 >= ins_p else 0)
                    nszo = szo + (delta_c if szo >= ins_p else 0)
                    nbs0 = bs0 + (delta_c if bs0 >= ins_p else 0)
                    nbe0 = be0 + (delta_c if be0 >= ins_p else 0)
                    new_rel.append((ns0, nszo, nbs0, nbe0, rnm, rk, rt))
                rel_objs = new_rel

        # 2. Update OutputBusValue -> Value
        mut = bytearray(cur_blob)
        p_obv = mut.find(obv_prefix)
        if p_obv != -1:
            v_off = p_obv + len(obv_prefix)
            mut[v_off : v_off + 8] = struct.pack(">Q", bus_uid_by_track[tidx])
        cur_blob = bytes(mut)

        # 3. Handle DEF/REF promotion/demotion if first track changed (or old_first split shifted its DEFs)
        if need_swap_first:
            if tidx == new_first_idx:
                reps = []
                seen_p = set()
                for ro in rel_objs:
                    if ro[4] in def_headers:
                        if ro[4] not in seen_p:
                            reps.append((ro[0], ro[0] + 8, def_headers[ro[4]]))
                            seen_p.add(ro[4])
                        else:
                            reps.append((ro[0], ro[0] + 8, ph_by_name[ro[4]]))
                if need_swap_first and ep_full_bytes is not None:
                    psp = cur_blob.find(sp_marker)
                    if psp != -1:
                        reps.append((psp + len(sp_marker), psp + len(sp_marker) + 8, ep_full_bytes))
                cur_blob = apply_replacements_with_sizes(cur_blob, rel_objs, reps)
            elif tidx == old_first_idx:
                reps = []
                for ro in rel_objs:
                    if ro[5] == "DEF" and ro[4] != "ElastiquePreset":
                        reps.append((ro[0], ro[1], ph_by_name[ro[4]]))
                if ep_objs_old:
                    ep_ro = [ro for ro in rel_objs if ro[4] == "ElastiquePreset"][0]
                    reps.append((ep_ro[0], ep_ro[3], ep_ph_bytes))
                cur_blob = apply_replacements_with_sizes(cur_blob, rel_objs, reps)
            else:
                mut2 = bytearray(cur_blob)
                for ro in rel_objs:
                    if ro[5] == "REF" and ro[6] in old_first_def_pos_to_name:
                        mut2[ro[0] : ro[0] + 8] = ph_by_name[old_first_def_pos_to_name[ro[6]]]
                cur_blob = bytes(mut2)
        elif tidx != old_first_idx:
            mut2 = bytearray(cur_blob)
            for ro in rel_objs:
                if ro[5] == "REF" and ro[6] in old_first_def_pos_to_name:
                    mut2[ro[0] : ro[0] + 8] = ph_by_name[old_first_def_pos_to_name[ro[6]]]
            cur_blob = bytes(mut2)

        # 4. Split silent regions + add MFadeIn / MFadeOut if applicable
        if tidx in split_results:
            rel_now = _reparse_track_rel_objs(cur_blob, ext_targets_ng)
            sr = split_results[tidx]["sr"]
            segs = split_results[tidx]["segments"]
            cur_blob, _ = _split_track_audio_events(
                cur_blob, rel_now, segs, sr, fade_state, mae_ref_for_split, vcn_ref_for_split
            )

        processed_tracks[tidx] = cur_blob

    # Allocators for RuntimeID, CVPortID, QC handles
    existing_rtids = collect_u64_attr_values(a_tgt, b"RuntimeID") | collect_u64_attr_values(dev_tgt, b"RuntimeID")
    rtid_cursor = max(4000, (max(existing_rtids) + 100) if existing_rtids else 4000)

    def alloc_rtid():
        nonlocal rtid_cursor
        v = rtid_cursor
        rtid_cursor += 1
        return v

    existing_cv = collect_u64_attr_values(a_tgt, b"CVPortID")
    cv_cursor = 0x7000000000000001

    def alloc_cvport():
        nonlocal cv_cursor
        while cv_cursor in existing_cv:
            cv_cursor += 1
        v = cv_cursor
        cv_cursor += 1
        return v

    qc_cursor = 0x7100000000000001

    def alloc_qc():
        nonlocal qc_cursor
        v = qc_cursor
        qc_cursor += 1
        return v

    # Constant headers from template structure
    folder_header_const = b"\x00" * 10 + b"\x40\x92\xc0" + b"\x00" * 13
    inner_mtl_const = b"\x00\x00\x00\x01\x3f\xf0" + b"\x00" * 8

    folder_blobs = []
    for bdef, id_str, own_uid, rec_uid, children in bus_allocations:
        grp_bytes = build_group_channel(
            grp_tmpl,
            target_base_offs,
            bdef.name,
            id_str,
            bdef.nuendo_color,
            own_uid,
            rec_uid,
            stereo_out_uid,
            alloc_rtid,
            alloc_cvport,
            alloc_qc,
        )
        children_bytes = grp_bytes + b"".join(processed_tracks[tidx] for tidx, _, _, _, _ in children)
        nb = bdef.name.encode("utf-8")
        inner_mtl_name = struct.pack(">I", len(nb) + 4) + nb + b"\x00\xef\xbb\xbf"
        inner_mtl_body = inner_mtl_name + inner_mtl_const + struct.pack(">I", 1 + len(children)) + children_bytes
        inner_mtl = struct.pack(">QQ", 0x8000000000000000 | target_base_offs["MTrackList"], len(inner_mtl_body)) + inner_mtl_body

        ftail = bytearray(folder_tail_tmpl)
        pb = ftail.find(b"braF\x00\x01")
        ftail[pb + 6 : pb + 14] = struct.pack(">Q", bdef.nuendo_color)
        pd = ftail.find(b"dpxE\x00\x01")
        ftail[pd + 6 : pd + 14] = struct.pack(">Q", 0)
        pt = ftail.find(b"tGgF\x00\x12")
        ftail[pt + 6 : pt + 14] = struct.pack(">Q", 0x9999999999999999)

        folder_body = folder_header_const + inner_mtl + bytes(ftail)
        folder_obj = struct.pack(">QQ", 0x8000000000000000 | target_base_offs["MFolderTrack"], len(folder_body)) + folder_body
        folder_blobs.append(folder_obj)

    # Assemble ARCH1
    new_mtl_children = b"".join(folder_blobs) + b"".join(processed_tracks[tidx] for tidx, _, _, _, _ in ungrouped_vocals)
    new_mtl_end = first_mate_start + len(new_mtl_children) + len(mtl_after_tracks)
    delta_mtl = new_mtl_end - old_mtl_end

    non_mate_top_count = len([o for o in direct_children if o[4] != "MAudioTrackEvent"])
    new_top_child_count = non_mate_top_count + len(folder_blobs) + len(ungrouped_vocals)

    prefix_mut = bytearray(prefix)
    prefix_mut[mtl_top[2] + 18 : mtl_top[2] + 22] = struct.pack(">I", new_top_child_count)
    prefix_mut[mtl_top[1] : mtl_top[1] + 8] = struct.pack(">Q", new_mtl_end - mtl_top[2])

    # Demote any old DEF in tail that was newly defined inside MTrackList (e.g. MLinearInterpolator in MAutoFadeSetting)
    tail_work = tail
    tail_old_defs = {}
    if fade_state["emitted_defs"]:
        tail_rel_objs = [
            (o[0] - old_mtl_end, o[1] - old_mtl_end, o[2] - old_mtl_end, o[3] - old_mtl_end, o[4], o[5], o[6])
            for o in objs
            if o[0] >= old_mtl_end
        ]
        tail_reps = []
        for ro in tail_rel_objs:
            if ro[5] == "DEF" and ro[4] in fade_state["emitted_defs"]:
                tail_old_defs[ro[6]] = ro[4]
                ph = _PH_LIN_INTERP if ro[4] == "MLinearInterpolator" else (_PH_FADE_IN if ro[4] == "MFadeIn" else _PH_FADE_OUT)
                tail_reps.append((ro[0], ro[1], ph))
        if tail_reps:
            tail_work = apply_replacements_with_sizes(tail_work, tail_rel_objs, tail_reps)

    # Expand MRoot track table
    p_ml_in_tail = tail_work.find(b"MLoudnessTrackEvent") - 12
    old_tbl_cnt = None
    for cand in range(1, 2000):
        ts = p_ml_in_tail - cand * 10
        if ts >= 2 and struct.unpack(">H", tail_work[ts - 2 : ts])[0] == cand:
            if struct.unpack(">H", tail_work[ts : ts + 2])[0] == 1 and struct.unpack(">H", tail_work[p_ml_in_tail - 10 : p_ml_in_tail - 8])[0] == cand:
                old_tbl_cnt = cand
                old_table_start = ts
                break
    assert old_tbl_cnt is not None, "Không tìm thấy bảng track MRoot trước MLoudnessTrackEvent"

    new_tbl_cnt = old_tbl_cnt + 2 * len(bus_allocations)
    tail_delta = len(tail_work) - len(tail) + (new_tbl_cnt - old_tbl_cnt) * 10
    tail_mut = bytearray(
        tail_work[: old_table_start - 2]
        + struct.pack(">H", new_tbl_cnt)
        + (b"\x00" * (new_tbl_cnt * 10))
        + tail_work[p_ml_in_tail:]
    )

    mroot_obj = [o for o in objs if o[4] == "MRoot"][0]
    parr_obj = [o for o in objs if o[4] == "PArrangement"][0]
    total_arch_delta = delta_mtl + tail_delta
    prefix_mut[mroot_obj[1] : mroot_obj[1] + 8] = struct.pack(">Q", (mroot_obj[3] - mroot_obj[2]) + total_arch_delta)
    prefix_mut[parr_obj[1] : parr_obj[1] + 8] = struct.pack(">Q", (parr_obj[3] - parr_obj[2]) + total_arch_delta)

    assembled = bytearray(bytes(prefix_mut) + new_mtl_children + mtl_after_tracks + bytes(tail_mut))

    # Resolve class REFs
    tags_now, objs_now, cross_now = parse_arch_objects(bytes(assembled))
    assert cross_now == 0, f"Crossings before ptr fix: {cross_now}"

    # Shift REFs in tail (accounting for any tail_old_defs demotion before p_ml_in_tail)
    tail_demote_delta = len(tail_work) - len(tail)
    old_p_ml_in_tail = tail.find(b"MLoudnessTrackEvent") - 12

    if need_swap_first or old_first_idx in split_results or bus_allocations:
        new_first_conc = {}
        new_ep_sz_off = None
        for o in objs_now:
            if o[5] == "DEF" and o[4] in old_first_def_pos_to_name.values():
                new_first_conc[o[4]] = o[6]
                if o[4] == "ElastiquePreset":
                    new_ep_sz_off = o[1]
        assert len(new_first_conc) == len(old_first_def_pos_to_name), "Missing promoted DEFs"

        for o in objs:
            if o[0] >= old_mtl_end and o[5] == "REF":
                rel_tail = o[0] - old_mtl_end
                shift_t = tail_demote_delta if rel_tail >= old_p_ml_in_tail else 0
                # Note: if tail_old_defs demoted an object before this REF, find it via tail_work shift:
                new_pos = new_mtl_end + rel_tail + (tail_delta if rel_tail >= old_p_ml_in_tail else 0)
                if rel_tail < old_p_ml_in_tail and tail_old_defs:
                    # Recompute exact shift inside tail_work
                    for od_conc in tail_old_defs:
                        od_obj = next(x for x in objs if x[6] == od_conc)
                        if o[0] >= od_obj[3]:
                            new_pos -= (od_obj[1] - od_obj[0] - 8)
                if o[6] in tail_old_defs:
                    cname = tail_old_defs[o[6]]
                    ph = _PH_LIN_INTERP if cname == "MLinearInterpolator" else (_PH_FADE_IN if cname == "MFadeIn" else _PH_FADE_OUT)
                    assembled[new_pos : new_pos + 8] = ph
                elif o[6] in old_first_def_pos_to_name:
                    cname = old_first_def_pos_to_name[o[6]]
                    assembled[new_pos : new_pos + 8] = struct.pack(">Q", 0x8000000000000000 | new_first_conc[cname])
                elif o[6] >= old_mtl_end:
                    assert o[6] < old_mtl_end + old_table_start
                    assembled[new_pos : new_pos + 8] = struct.pack(">Q", 0x8000000000000000 | (o[6] + delta_mtl))

        for cname, ph_pat in ph_by_name.items():
            rep_pat = struct.pack(">Q", 0x8000000000000000 | new_first_conc[cname])
            pos_s = 0
            while True:
                hit = assembled.find(ph_pat, pos_s)
                if hit == -1:
                    break
                assembled[hit : hit + 8] = rep_pat
                pos_s = hit + 8

        if need_swap_first and ep_full_bytes is not None:
            p_ep_ph = assembled.find(ep_ph_bytes)
            assert p_ep_ph != -1
            assembled[p_ep_ph : p_ep_ph + 8] = struct.pack(">Q", new_ep_sz_off)
    else:
        for o in objs:
            if o[0] >= old_mtl_end and o[5] == "REF" and (o[6] >= old_mtl_end or o[6] in tail_old_defs):
                rel_tail = o[0] - old_mtl_end
                new_pos = new_mtl_end + rel_tail + (tail_delta if rel_tail >= old_p_ml_in_tail else 0)
                if rel_tail < old_p_ml_in_tail and tail_old_defs:
                    for od_conc in tail_old_defs:
                        od_obj = next(x for x in objs if x[6] == od_conc)
                        if o[0] >= od_obj[3]:
                            new_pos -= (od_obj[1] - od_obj[0] - 8)
                if o[6] in tail_old_defs:
                    cname = tail_old_defs[o[6]]
                    ph = _PH_LIN_INTERP if cname == "MLinearInterpolator" else (_PH_FADE_IN if cname == "MFadeIn" else _PH_FADE_OUT)
                    assembled[new_pos : new_pos + 8] = ph
                else:
                    assembled[new_pos : new_pos + 8] = struct.pack(">Q", 0x8000000000000000 | (o[6] + delta_mtl))

    _patch_fade_placeholders(assembled, objs_now)

    tags_final, objs_final, cross_final = parse_arch_objects(bytes(assembled))
    assert cross_final == 0, f"Final crossings: {cross_final}"
    for o in objs_final:
        if o[5] == "REF":
            assert o[6] < o[0], f"Forward REF {o[4]} @{o[0]:#x} -> {o[6]:#x}"

    ep_finals = [o for o in objs_final if o[4] == "ElastiquePreset"]
    ep_sz_final = ep_finals[0][1] if ep_finals else None
    _resolve_structural_pointers(assembled, objs_final, tags_final, ep_sz_final)
    if tempo_updated:
        _patch_nuendo_tempo(assembled, objs_final, bpm)

    # Reassemble full RIF2
    new_arch = bytes(assembled)
    arch1_pos = chunks[arch1_idx][1]
    out = bytearray()
    out += b"RIF2"
    out += struct.pack(">Q", len(d_tgt) - len(a_tgt) + len(new_arch) - 16)
    out += d_tgt[12:16]
    out += d_tgt[16 : arch1_pos + 4]
    out += struct.pack(">Q", len(new_arch))
    out += new_arch
    out += d_tgt[arch1_pos + 12 + len(a_tgt) :]

    with open(out_path, "wb") as f:
        f.write(out)

    groups_report = {bdef.name: [nm for _, nm, _, _, _ in ch] for bdef, _, _, _, ch in bus_allocations}
    if ungrouped_vocals:
        groups_report["Top-Level (Stereo Out)"] = [nm for _, nm, _, _, _ in ungrouped_vocals]

    note = "Đã gom Folder, tạo Group Channel, route Bus và tô màu đồng bộ."
    if silence_stats["tracks_split"] > 0:
        grid_info = f", Grid {silence_stats['grid_snap']} @ {silence_stats['bpm']} BPM" if silence_stats.get("grid_sec", 0) > 0 else ""
        note += f" Đã cắt im lặng {silence_stats['tracks_split']} track ({silence_stats['total_segments']} đoạn, bỏ {silence_stats['silence_removed_sec']}s{grid_info}) + Fade In/Out."

    return {
        "daw": "Nuendo / Cubase",
        "output_path": out_path,
        "groups": groups_report,
        "silence_stats": silence_stats,
        "note": note,
    }
