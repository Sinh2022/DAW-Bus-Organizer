import copy
import os
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from typing import Optional

from audio_silence import SilenceConfig, compute_group_aligned_segments, is_generic_track_name
from audio_tempo import resolve_project_tempo
from classifier import BUS_BY_NAME, BUS_DEFINITIONS, VOCAL_BUS_DEF, classify_track


def _collect_all_ids(root: ET.Element) -> set[str]:
    ids: set[str] = set()
    for el in root.iter():
        val = el.attrib.get("id")
        if val:
            ids.add(val)
    return ids


def _find_master_channel_id(structure: ET.Element) -> str:
    for ch in structure.iter("Channel"):
        if ch.attrib.get("role") == "master" and ch.attrib.get("id"):
            return ch.attrib["id"]
    return ""


def _build_track_clip_lookup(root: ET.Element) -> dict[str, tuple[ET.Element, list[ET.Element]]]:
    """Map track_id -> (clips_container, list_of_Clip_elements) from <Arrangement>."""
    out: dict[str, tuple[ET.Element, list[ET.Element]]] = {}
    arr = root.find("Arrangement")
    if arr is None:
        return out
    for lanes in arr.iter("Lanes"):
        tid = lanes.attrib.get("track")
        if not tid:
            continue
        clips_el = lanes.find("Clips")
        if clips_el is not None:
            clips = [c for c in clips_el if c.tag == "Clip"]
            out[tid] = (clips_el, clips)
    return out


def _get_clip_stem_and_path(clip_el: ET.Element, project_path: str, zip_entries: dict[str, bytes], tmp_dir: str) -> tuple[str, Optional[str]]:
    stem = clip_el.attrib.get("name", "")
    file_el = clip_el.find(".//Audio/File")
    if file_el is None:
        file_el = clip_el.find(".//File")
    fpath = file_el.attrib.get("path", "") if file_el is not None else ""
    if not stem and fpath:
        stem = os.path.splitext(os.path.basename(fpath))[0]
    if not fpath:
        return stem, None

    if os.path.isfile(fpath):
        return stem, fpath
    cand = os.path.join(os.path.dirname(os.path.abspath(project_path)), fpath)
    if os.path.isfile(cand):
        return stem, cand
    norm = fpath.lstrip("./\\").replace("\\", "/")
    if norm in zip_entries:
        out_wav = os.path.join(tmp_dir, os.path.basename(norm))
        with open(out_wav, "wb") as f:
            f.write(zip_entries[norm])
        return stem, out_wav
    return stem, None


def organize_dawproject(
    in_path: str,
    out_path: str,
    color_children: bool = True,
    group_vocals: bool = False,
    silence_cfg: Optional[SilenceConfig] = None,
) -> dict:
    with zipfile.ZipFile(in_path, "r") as zin:
        names = zin.namelist()
        if "project.xml" not in names:
            raise ValueError("File .dawproject không hợp lệ: thiếu project.xml.")
        project_xml_bytes = zin.read("project.xml")
        other_entries = [(nm, zin.read(nm)) for nm in names if nm != "project.xml"]

    zip_map = {nm: payload for nm, payload in other_entries}
    root = ET.fromstring(project_xml_bytes)
    structure = root.find("Structure")
    if structure is None:
        raise ValueError("File .dawproject không hợp lệ: thiếu <Structure>.")

    master_id = _find_master_channel_id(structure)
    used_ids = _collect_all_ids(root)
    id_counter = 1

    def alloc_id(prefix: str = "bus_id") -> str:
        nonlocal id_counter
        while True:
            cand = f"{prefix}_{id_counter}"
            id_counter += 1
            if cand not in used_ids:
                used_ids.add(cand)
                return cand

    clip_lookup = _build_track_clip_lookup(root)
    top_children = list(structure)
    bus_order = list(BUS_DEFINITIONS) + ([VOCAL_BUS_DEF] if group_vocals else [])
    buckets: dict[str, list[tuple[str, ET.Element]]] = {b.name: [] for b in bus_order}
    ungrouped_vocals: list[tuple[str, ET.Element]] = []
    preserved_nodes: list[ET.Element] = []

    def _collect_track(node: ET.Element):
        ch = node.find("Channel")
        if ch is not None and ch.attrib.get("role") == "master":
            preserved_nodes.append(node)
            return
        if node.attrib.get("contentType") == "tracks":
            fname = node.attrib.get("name", "")
            if fname in BUS_BY_NAME:
                # Flatten existing BUS folder on re-run for idempotency
                for sub in list(node):
                    if sub.tag == "Track":
                        _collect_track(sub)
                return
            preserved_nodes.append(node)
            return
        tname = node.attrib.get("name") or (ch.attrib.get("name") if ch is not None else "")
        tid = node.attrib.get("id", "")
        if is_generic_track_name(tname) and tid in clip_lookup and clip_lookup[tid][1]:
            c0 = clip_lookup[tid][1][0]
            fpath_el = c0.find(".//File")
            stem = c0.attrib.get("name") or (os.path.splitext(os.path.basename(fpath_el.attrib.get("path", "")))[0] if fpath_el is not None else "")
            if stem:
                tname = stem
                node.set("name", tname)
                if ch is not None:
                    ch.set("name", tname)
        if not tname:
            tname = "Track"
        bname = classify_track(tname, group_vocals=group_vocals)
        if bname is None:
            ungrouped_vocals.append((tname, node))
        else:
            buckets[bname].append((tname, node))

    for node in top_children:
        if node.tag == "Track":
            _collect_track(node)
        else:
            preserved_nodes.append(node)

    # Optional group-aligned silence splitting for <Clip>s in <Arrangement> + auto-tempo
    tempo_el = root.find("Transport/Tempo")
    bpm_old = float(tempo_el.attrib.get("value", "120")) if tempo_el is not None else 120.0
    sig_el = root.find("Transport/TimeSignature")
    ts_num = int(sig_el.attrib.get("numerator", "4")) if sig_el is not None else 4
    ts_den = int(sig_el.attrib.get("denominator", "4")) if sig_el is not None else 4
    silence_stats = {"tracks_split": 0, "total_segments": 0, "silence_removed_sec": 0.0, "tempo_updated": False, "bpm_old": round(bpm_old, 2), "bpm": round(bpm_old, 2)}
    if clip_lookup:
        arr_el = root.find("Arrangement")
        time_unit = (arr_el.attrib.get("timeUnit") or "seconds").lower() if arr_el is not None else "seconds"

        with tempfile.TemporaryDirectory() as tmp_wav_dir:
            all_grouped = [(b.name, it) for b in bus_order for it in buckets[b.name]] + [("VOCAL", it) for it in ungrouped_vocals]
            all_wavs = []
            resolved_clips: list[tuple[str, str, ET.Element, ET.Element, str]] = []
            for bname, (_, tr_node) in all_grouped:
                tid = tr_node.attrib.get("id", "")
                if tid not in clip_lookup:
                    continue
                clips_el, clips = clip_lookup[tid]
                if len(clips) != 1:
                    continue
                c0 = clips[0]
                _, wav_path = _get_clip_stem_and_path(c0, in_path, zip_map, tmp_wav_dir)
                if wav_path:
                    all_wavs.append(wav_path)
                    resolved_clips.append((bname, tid, clips_el, c0, wav_path))

            bpm, tempo_updated = resolve_project_tempo(
                bpm_old,
                ".dawproject",
                all_wavs,
                auto_tempo=(silence_cfg.auto_tempo if silence_cfg else True),
                bpm_override=(silence_cfg.bpm_override if silence_cfg else None),
            )
            if tempo_updated:
                tr_el = root.find("Transport")
                if tr_el is None:
                    tr_el = ET.SubElement(root, "Transport")
                if tempo_el is None:
                    tempo_el = ET.SubElement(tr_el, "Tempo", {"unit": "bpm"})
                tempo_el.set("value", f"{bpm:.3f}")
            silence_stats["tempo_updated"] = tempo_updated
            silence_stats["bpm"] = round(bpm, 2)

            if silence_cfg and silence_cfg.enabled and resolved_clips:
                sec_to_unit_old = (bpm_old / 60.0) if time_unit == "beats" else 1.0
                sec_to_unit = (bpm / 60.0) if time_unit == "beats" else 1.0
                sc_items = []
                clip_ctx: dict[str, tuple[ET.Element, ET.Element, float, float]] = {}
                for bname, tid, clips_el, c0, wav_path in resolved_clips:
                    c_time = float(c0.attrib.get("time", "0") or "0") / sec_to_unit_old
                    c_pstart = float(c0.attrib.get("playStart", "0") or "0") / sec_to_unit_old
                    sc_items.append(
                        {
                            "key": tid,
                            "bus": bname,
                            "wav_path": wav_path,
                            "clip_start_sec": c_time,
                            "clip_offset_sec": c_pstart,
                            "clip_dur_sec": None,
                        }
                    )
                    clip_ctx[tid] = (clips_el, c0, c_time, c_pstart)

                split_res, silence_stats = compute_group_aligned_segments(
                    sc_items, silence_cfg, bpm=bpm, time_sig_num=ts_num, time_sig_den=ts_den
                )
                silence_stats["tempo_updated"] = tempo_updated
                silence_stats["bpm_old"] = round(bpm_old, 2)
                for tid, sinfo in split_res.items():
                    clips_el, c0, base_time_s, base_pstart_s = clip_ctx[tid]
                    clips_el.remove(c0)
                    new_list = []
                    for seg_s, seg_e, fi_s, fo_s in sinfo["segments"]:
                        nc = copy.deepcopy(c0)
                        nc.set("id", alloc_id("clip"))
                        nc.set("time", f"{(base_time_s + seg_s) * sec_to_unit:.6f}")
                        nc.set("duration", f"{(seg_e - seg_s) * sec_to_unit:.6f}")
                        nc.set("playStart", f"{(base_pstart_s + seg_s) * sec_to_unit:.6f}")
                        nc.set("fadeInTime", f"{fi_s * sec_to_unit:.6f}")
                        nc.set("fadeOutTime", f"{fo_s * sec_to_unit:.6f}")
                        clips_el.append(nc)
                        new_list.append(nc)
                    clip_lookup[tid] = (clips_el, new_list)

    # Clear and rebuild <Structure>
    for node in top_children:
        structure.remove(node)

    for node in preserved_nodes:
        structure.append(node)

    groups_report: dict[str, list[str]] = {}
    for bdef in bus_order:
        items = buckets[bdef.name]
        if not items:
            continue
        tid = alloc_id("bus_track")
        cid = alloc_id("bus_chan")
        bus_track = ET.Element(
            "Track",
            {
                "contentType": "tracks",
                "loaded": "true",
                "id": tid,
                "name": bdef.name,
                "color": bdef.hex_color,
            },
        )
        ch_attrib = {
            "audioChannels": "2",
            "role": "submix",
            "solo": "false",
            "id": cid,
            "name": bdef.name,
            "color": bdef.hex_color,
        }
        if master_id:
            ch_attrib["destination"] = master_id
        bus_ch = ET.SubElement(bus_track, "Channel", ch_attrib)
        ET.SubElement(bus_ch, "Volume", {"value": "0.0", "unit": "decibel", "id": alloc_id("vol")})
        ET.SubElement(bus_ch, "Pan", {"value": "0.0", "unit": "normalized", "id": alloc_id("pan")})

        groups_report[bdef.name] = []
        for tname, child_tr in items:
            c_ch = child_tr.find("Channel")
            if c_ch is not None:
                c_ch.set("destination", cid)
                if color_children:
                    c_ch.set("color", bdef.hex_color)
            if color_children:
                child_tr.set("color", bdef.hex_color)
                ctid = child_tr.attrib.get("id", "")
                if ctid in clip_lookup:
                    for cl in clip_lookup[ctid][1]:
                        cl.set("color", bdef.hex_color)
            bus_track.append(child_tr)
            groups_report[bdef.name].append(tname)

        structure.append(bus_track)

    if ungrouped_vocals:
        groups_report["Top-Level (Master)"] = []
        for tname, v_tr in ungrouped_vocals:
            v_ch = v_tr.find("Channel")
            if v_ch is not None and master_id:
                v_ch.set("destination", master_id)
            structure.append(v_tr)
            groups_report["Top-Level (Master)"].append(tname)

    new_xml = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        zout.writestr("project.xml", new_xml)
        for nm, payload in other_entries:
            zout.writestr(nm, payload)

    with zipfile.ZipFile(out_path, "r") as zchk:
        ET.fromstring(zchk.read("project.xml"))

    note = "Đã tạo Folder Track (submix), route vào Group Channel và tô màu đồng bộ."
    if silence_stats["tracks_split"] > 0:
        note += f" Đã cắt im lặng {silence_stats['tracks_split']} track ({silence_stats['total_segments']} đoạn, bỏ {silence_stats['silence_removed_sec']}s) + Fade In/Out."

    return {
        "daw": "DAWproject (Studio One / Bitwig / Cubase / Nuendo)",
        "output_path": out_path,
        "groups": groups_report,
        "silence_stats": silence_stats,
        "note": note,
    }
