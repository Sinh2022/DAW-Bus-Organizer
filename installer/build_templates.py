import gzip
import os
import pickle
import shutil
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import engine.daws.cubase_nuendo as cn
import engine.daws.flstudio as fl

ASSETS_DIR = os.path.join(ROOT, "assets")


def build_fl_templates():
    empty_src = r"C:\Program Files\Image-Line\FL Studio 2025\Data\Templates\Minimal\Empty\Empty.flp"
    empty_dst = os.path.join(ASSETS_DIR, "fl_empty_template.flp")
    shutil.copy2(empty_src, empty_dst)
    print(f"Wrote {empty_dst} ({os.path.getsize(empty_dst)} B)")

    test_flp = r"C:\Users\Admin\Documents\Image-Line\FL Studio\Projects\Test Daw Bus\Test Daw Bus.flp"
    _, evs = fl._parse_flp_events(open(test_flp, "rb").read())
    ch_starts = [i for i, (eid, _) in enumerate(evs) if eid == 64]
    s5, e5 = ch_starts[5], ch_starts[6]
    ch_block = [(eid, pl) for eid, pl in evs[s5:e5]]
    pl233 = next(pl for eid, pl in evs if eid == 233)
    rec0 = bytearray(pl233[:80])
    # Neutralize track/item/id on template record
    struct.pack_into("<I", rec0, 0, 0)
    struct.pack_into("<H", rec0, 6, 0)
    struct.pack_into("<I", rec0, 8, 384)
    struct.pack_into("<H", rec0, 12, 499)
    struct.pack_into("<ff", rec0, 24, -1.0, -1.0)
    struct.pack_into("<I", rec0, 32, 1)
    struct.pack_into("<5f", rec0, 36, 0.0, 0.0, 0.0, 0.0, 1.0)

    bin_dst = os.path.join(ASSETS_DIR, "fl_audioclip_template.bin")
    with open(bin_dst, "wb") as f:
        pickle.dump({"channel_events": ch_block, "pl_record_80": bytes(rec0)}, f, protocol=4)
    print(f"Wrote {bin_dst} ({os.path.getsize(bin_dst)} B)")


def build_nuendo_template():
    npr_src = r"C:\MIX\180 Degree Vitagen Remake\180 Degree Vitagen Remake.npr"
    d, cs = cn.load_rif2_chunks(npr_src)
    arch1_idx, dev_idx = cn._find_chunk_indices(cs)
    a_tgt = cs[arch1_idx][3]
    tags, objs, cr = cn.parse_arch_objects(a_tgt)
    assert cr == 0

    mtl_top = [o for o in objs if o[4] == "MTrackList"][0]
    old_mtl_end = mtl_top[3]
    top_children = [
        o for o in objs
        if o[4] in ("MFolderTrack", "MAudioTrackEvent", "MDeviceTrackEvent")
        and mtl_top[2] + 22 <= o[0] < old_mtl_end
    ]
    direct_children = []
    cur = mtl_top[2] + 22
    for o in top_children:
        if o[0] >= cur:
            direct_children.append(o)
            cur = o[3]

    # Stereo Out is first direct child; m0 (KICK, holds all 14 concrete DEFs) is first MAudioTrackEvent
    stereo_out = [o for o in direct_children if o[4] == "MFolderTrack" and cn.get_track_name(a_tgt, objs, o) == "Stereo Out"][0]
    m0 = [o for o in objs if o[4] == "MAudioTrackEvent" and mtl_top[2] <= o[0] < old_mtl_end][0]
    assert cn.get_track_name(a_tgt, objs, m0) == "KICK"

    # Patch m0 OutputBusValue -> Stereo Out (6), clear braF -> 0
    m0_blob = bytearray(a_tgt[m0[0] : m0[3]])
    obv_prefix = b"OutputBusValue\x00\x00\x02\x00\x06\x00\x00\x00\x01\x00\x00\x00\x06Value\x00\x00\x01"
    p_obv = m0_blob.find(obv_prefix)
    assert p_obv != -1
    m0_blob[p_obv + len(obv_prefix) : p_obv + len(obv_prefix) + 8] = struct.pack(">Q", 6)
    p_braf = m0_blob.find(b"braF\x00\x01")
    if p_braf != -1:
        m0_blob[p_braf + 6 : p_braf + 14] = struct.pack(">Q", 0)

    prefix = a_tgt[: stereo_out[3]]
    last_top_end = direct_children[-1][3]
    mtl_after_tracks = a_tgt[last_top_end:old_mtl_end]
    tail = a_tgt[old_mtl_end:]

    new_mtl_end = len(prefix) + len(m0_blob) + len(mtl_after_tracks)
    delta_mtl = new_mtl_end - old_mtl_end

    prefix_mut = bytearray(prefix)
    prefix_mut[mtl_top[2] + 18 : mtl_top[2] + 22] = struct.pack(">I", 2)  # Stereo Out + m0
    prefix_mut[mtl_top[1] : mtl_top[1] + 8] = struct.pack(">Q", new_mtl_end - mtl_top[2])

    # Strip PPool Audio GTreeEntry (gte[1]) to 1 entry (KICK)
    ppool = [o for o in objs if o[4] == "PPool"][0]
    gtes = [o for o in objs if ppool[2] <= o[0] and o[3] <= ppool[3] and o[4] == "GTreeEntry"]
    gte_audio = gtes[1]
    leaf_gtes = [g for g in gtes[2:] if gte_audio[2] <= g[0] and g[3] <= gte_audio[3]]
    kick_gte = [g for g in leaf_gtes if b"\x00\x00\x00\x08KICK\x00\xef\xbb\xbf" in a_tgt[g[2] : g[3]]][0]

    tail_rel_objs = [
        (o[0] - old_mtl_end, o[1] - old_mtl_end, o[2] - old_mtl_end, o[3] - old_mtl_end, o[4], o[5], o[6])
        for o in objs
        if o[0] >= old_mtl_end
    ]
    # Replace count in gte_audio and replace all leaf_gtes with single kick_gte
    ga_rel = (gte_audio[2] - old_mtl_end, gte_audio[3] - old_mtl_end)
    leaves_start_rel = leaf_gtes[0][0] - old_mtl_end
    leaves_end_rel = leaf_gtes[-1][3] - old_mtl_end
    tail_reps = [
        (ga_rel[0] + 10, ga_rel[0] + 14, struct.pack(">I", 1)),
        (leaves_start_rel, leaves_end_rel, a_tgt[kick_gte[0] : kick_gte[3]]),
    ]
    tail_work = cn.apply_replacements_with_sizes(tail, tail_rel_objs, tail_reps)

    # Rebuild MRoot track table to 2 entries (Stereo Out + m0)
    p_ml_in_tail = tail_work.find(b"MLoudnessTrackEvent") - 12
    old_tbl_cnt = None
    for cand in range(1, 2000):
        ts = p_ml_in_tail - cand * 10
        if ts >= 2 and struct.unpack(">H", tail_work[ts - 2 : ts])[0] == cand:
            if struct.unpack(">H", tail_work[ts : ts + 2])[0] == 1 and struct.unpack(">H", tail_work[p_ml_in_tail - 10 : p_ml_in_tail - 8])[0] == cand:
                old_tbl_cnt = cand
                old_table_start = ts
                break
    assert old_tbl_cnt is not None
    new_tbl_cnt = 3  # Stereo Out MFolderTrack + Stereo Out MDeviceTrackEvent + m0 MAudioTrackEvent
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

    assembled = bytearray(bytes(prefix_mut) + bytes(m0_blob) + mtl_after_tracks + bytes(tail_mut))

    # Shift m0 internal DEFs/REFs by (len(prefix) - m0[0])
    m0_shift = len(prefix) - m0[0]
    tags_now, objs_now, cross_now = cn.parse_arch_objects(bytes(assembled))
    assert cross_now == 0, f"Crossings: {cross_now}"

    m0_def_concs = {o[6]: o[4] for o in objs if m0[0] <= o[0] and o[3] <= m0[3] and o[5] == "DEF"}
    # Any REF inside m0 pointing to m0's own DEF needs m0_shift
    for o in objs_now:
        if len(prefix) <= o[0] < len(prefix) + len(m0_blob) and o[5] == "REF":
            if o[6] in m0_def_concs:
                assembled[o[0] : o[0] + 8] = struct.pack(">Q", 0x8000000000000000 | (o[6] + m0_shift))

    # Shift tail REFs using original `objs` positions
    old_p_ml = tail.find(b"MLoudnessTrackEvent") - 12
    pool_delta = len(tail_work) - len(tail)
    for o in objs:
        if o[0] >= old_mtl_end and o[5] == "REF":
            rel_t = o[0] - old_mtl_end
            if leaves_start_rel <= rel_t < leaves_end_rel:
                # Only keep kick_gte (which was copied intact to leaves_start_rel)
                if not (kick_gte[0] <= o[0] < kick_gte[3]):
                    continue
                new_pos = new_mtl_end + leaves_start_rel + (o[0] - kick_gte[0])
            elif rel_t >= old_p_ml:
                new_pos = new_mtl_end + rel_t + tail_delta
            elif rel_t >= leaves_end_rel:
                new_pos = new_mtl_end + rel_t + pool_delta
            else:
                new_pos = new_mtl_end + rel_t
            tgt = o[6]
            if tgt >= old_mtl_end:
                if tgt >= old_mtl_end + old_p_ml:
                    new_tgt = tgt + delta_mtl + tail_delta
                elif tgt >= old_mtl_end + leaves_end_rel:
                    new_tgt = tgt + delta_mtl + pool_delta
                else:
                    new_tgt = tgt + delta_mtl
                assembled[new_pos : new_pos + 8] = struct.pack(">Q", 0x8000000000000000 | new_tgt)

    tags_f, objs_f, cr_f = cn.parse_arch_objects(bytes(assembled))
    assert cr_f == 0, f"Final crossings: {cr_f}"
    for o in objs_f:
        if o[5] == "REF":
            assert o[6] < o[0], f"Forward REF {o[4]} @{o[0]:#x} -> {o[6]:#x}"

    ep_finals = [o for o in objs_f if o[4] == "ElastiquePreset"]
    cn._resolve_structural_pointers(assembled, objs_f, tags_f, ep_finals[0][1] if ep_finals else None)

    new_arch = bytes(assembled)
    arch1_pos = cs[arch1_idx][1]
    out = bytearray()
    out += b"RIF2"
    out += struct.pack(">Q", len(d) - len(a_tgt) + len(new_arch) - 16)
    out += d[12:16]
    out += d[16 : arch1_pos + 4]
    out += struct.pack(">Q", len(new_arch))
    out += new_arch
    out += d[arch1_pos + 12 + len(a_tgt) :]

    npr_dst = os.path.join(ASSETS_DIR, "nuendo_base_template.npr.gz")
    with gzip.open(npr_dst, "wb") as f:
        f.write(bytes(out))
    print(f"Wrote {npr_dst} ({os.path.getsize(npr_dst)} B, raw {len(out)} B)")


if __name__ == "__main__":
    build_fl_templates()
    build_nuendo_template()
