import gzip
import os
import re
import struct
import xml.etree.ElementTree as ET
import zipfile
from typing import Optional

from engine.dsp.silence import is_generic_track_name
from engine.dsp.tempo import is_default_daw_tempo
from engine.core.classifier import (
    classify_track,
    get_active_bus_map,
    get_all_known_bus_names,
    list_bus_definitions,
)
from engine.daws.cubase_nuendo import (
    _extract_clip_info_from_track,
    _extract_nuendo_tempo_sig,
    _find_chunk_indices,
    get_track_name,
    load_rif2_chunks,
    parse_arch_objects,
)
from engine.daws.flstudio import (
    _EV_BPM,
    _EV_CHANNEL_SAMPLE_PATH,
    _EV_TIME_SIG_NUM,
    _EV_TIME_SIG_STEP,
    _EV_TRACK_DATA,
    _EV_TRACK_NAME,
    _decode_fl_str,
    _extract_channels,
    _parse_flp_events,
)
from engine.daws.protools_ptsl import analyze_protools_session_text, get_protools_ptx_guidance
from engine.daws.studio_one import analyze_studio_one_song
from engine.core.multitrack import TARGET_DAWS, collect_multitrack_wavs, get_default_projects_dir

def _bus_color_hex(bus: Optional[str]) -> str:
    active_map = get_active_bus_map()
    if bus and bus in active_map:
        return active_map[bus].hex_color
    return "#F59E0B"


def _make_track_entry(idx: int, name: str, wav_path: Optional[str], group_vocals: bool) -> dict:
    bus = classify_track(name, group_vocals=group_vocals)
    return {
        "id": f"trk_{idx}",
        "name": name,
        "auto_bus": bus,
        "bus": bus,
        "hex_color": _bus_color_hex(bus),
        "wav_path": wav_path if (wav_path and os.path.isfile(wav_path)) else None,
    }


def _inspect_nuendo_cubase(in_path: str, ext: str, group_vocals: bool) -> dict:
    _, chunks = load_rif2_chunks(in_path)
    arch_idx, _ = _find_chunk_indices(chunks)
    arch = chunks[arch_idx][3]
    _, objs, _ = parse_arch_objects(arch)
    bpm, ts_num, ts_den = _extract_nuendo_tempo_sig(arch, objs)

    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen_wavs: set[str] = set()

    known_bus_names = get_all_known_bus_names()
    for idx, m in enumerate([o for o in objs if o[4] == "MAudioTrackEvent"]):
        raw_name = get_track_name(arch, objs, m)
        clip_name, wav_path = _extract_clip_info_from_track(arch, objs, m, in_path)
        name = clip_name if (is_generic_track_name(raw_name) and clip_name) else raw_name
        if not name or name in known_bus_names:
            continue
        if wav_path and os.path.isfile(wav_path) and wav_path not in seen_wavs:
            seen_wavs.add(wav_path)
            wav_paths.append(wav_path)
        tracks_out.append(_make_track_entry(idx, name, wav_path, group_vocals))

    daw_label = "Nuendo (.npr)" if ext == ".npr" else "Cubase (.cpr)"
    return {
        "daw": daw_label,
        "bpm": round(bpm, 2) if bpm > 0 else 120.0,
        "bpm_is_default": is_default_daw_tempo(bpm, ext),
        "time_sig": f"{ts_num}/{ts_den}",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_flp(in_path: str, group_vocals: bool) -> dict:
    with open(in_path, "rb") as f:
        data = f.read()
    _, events = _parse_flp_events(data)
    bpm = 130.0
    ts_num = 4
    ts_den = 4
    for eid, pl in events:
        if eid == _EV_BPM and len(pl) == 4:
            bpm = struct.unpack("<I", pl)[0] / 1000.0
        elif eid == _EV_TIME_SIG_NUM and len(pl) >= 1:
            ts_num = pl[0] or 4
        elif eid == _EV_TIME_SIG_STEP and len(pl) >= 1:
            ts_den = pl[0] or 4

    channels = _extract_channels(events)
    proj_dir = os.path.dirname(os.path.abspath(in_path))
    wav_paths: list[str] = []
    seen_wavs: set[str] = set()
    chan_wavs: list[tuple[str, Optional[str]]] = []
    for ch in channels:
        sp = ch.get("sample_path") or ""
        resolved = None
        if sp:
            if os.path.isfile(sp):
                resolved = sp
            else:
                cand = os.path.join(proj_dir, os.path.basename(sp))
                if os.path.isfile(cand):
                    resolved = cand
        if resolved and resolved not in seen_wavs:
            seen_wavs.add(resolved)
            wav_paths.append(resolved)
        chan_wavs.append((ch.get("name") or "", resolved))

    # Collect named playlist tracks if present; otherwise fall back to channels
    pl_names: list[str] = []
    known_bus_names = get_all_known_bus_names()
    for i, (eid, pl) in enumerate(events):
        if eid == _EV_TRACK_DATA and i + 1 < len(events) and events[i + 1][0] == _EV_TRACK_NAME:
            tname = _decode_fl_str(events[i + 1][1]).strip()
            if tname and tname not in known_bus_names and not tname.startswith("Track "):
                pl_names.append(tname)

    tracks_out: list[dict] = []
    if pl_names:
        wav_by_stem = {os.path.splitext(os.path.basename(w))[0].lower(): w for w in wav_paths}
        for idx, tname in enumerate(pl_names):
            wp = wav_by_stem.get(tname.lower())
            tracks_out.append(_make_track_entry(idx, tname, wp, group_vocals))
    else:
        for idx, (cname, wp) in enumerate(chan_wavs):
            if not cname and wp:
                cname = os.path.splitext(os.path.basename(wp))[0]
            if not cname or cname in known_bus_names:
                continue
            tracks_out.append(_make_track_entry(idx, cname, wp, group_vocals))

    return {
        "daw": "FL Studio (.flp)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".flp"),
        "time_sig": f"{ts_num}/{ts_den}",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_ableton(in_path: str, group_vocals: bool) -> dict:
    with gzip.open(in_path, "rb") as f:
        root = ET.fromstring(f.read())
    bpm = 120.0
    tempo_el = root.find(".//Tempo/Manual")
    if tempo_el is not None and tempo_el.get("Value"):
        try:
            bpm = float(tempo_el.get("Value", "120"))
        except ValueError:
            pass

    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen: set[str] = set()
    idx = 0
    known_bus_names = get_all_known_bus_names()
    for tag in ("AudioTrack", "MidiTrack", "ReturnTrack"):
        for tr in root.findall(f".//Tracks/{tag}"):
            en = tr.find("./Name/EffectiveName")
            un = tr.find("./Name/UserName")
            name = (en.get("Value") if en is not None else "") or (un.get("Value") if un is not None else "")
            if not name or name in known_bus_names:
                continue
            wp = None
            fref = tr.find(".//SampleRef/FileRef/Path")
            if fref is not None and fref.get("Value") and os.path.isfile(fref.get("Value", "")):
                wp = fref.get("Value")
                if wp not in seen:
                    seen.add(wp)
                    wav_paths.append(wp)
            tracks_out.append(_make_track_entry(idx, name, wp, group_vocals))
            idx += 1

    return {
        "daw": "Ableton Live (.als)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".als"),
        "time_sig": "4/4",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_reaper(in_path: str, group_vocals: bool) -> dict:
    with open(in_path, "r", encoding="utf-8", errors="replace") as f:
        txt = f.read()
    bpm = 120.0
    ts = "4/4"
    m_tempo = re.search(r"(?m)^\s*TEMPO\s+([0-9.]+)\s+(\d+)\s+(\d+)", txt)
    if m_tempo:
        bpm = float(m_tempo.group(1))
        ts = f"{m_tempo.group(2)}/{m_tempo.group(3)}"

    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen: set[str] = set()
    lines = txt.splitlines()
    depth = 0
    in_track = False
    track_name = ""
    track_wav: Optional[str] = None
    idx = 0
    known_bus_names = get_all_known_bus_names()
    for line in lines:
        s = line.strip()
        if s.startswith("<TRACK"):
            in_track = True
            depth = 1
            track_name = ""
            track_wav = None
            continue
        if in_track:
            if s.startswith("<"):
                depth += 1
            elif s == ">":
                depth -= 1
                if depth == 0:
                    in_track = False
                    if not track_name and track_wav:
                        track_name = os.path.splitext(os.path.basename(track_wav))[0]
                    if track_name and track_name not in known_bus_names:
                        tracks_out.append(_make_track_entry(idx, track_name, track_wav, group_vocals))
                        idx += 1
                    continue
            if depth == 1 and s.startswith("NAME "):
                m = re.match(r'^NAME\s+"?(.*?)"?$', s)
                if m:
                    track_name = m.group(1).strip()
            elif s.startswith("FILE "):
                m = re.match(r'^FILE\s+"?(.*?)"?$', s)
                if m and os.path.isfile(m.group(1)):
                    track_wav = m.group(1)
                    if track_wav not in seen:
                        seen.add(track_wav)
                        wav_paths.append(track_wav)

    return {
        "daw": "REAPER (.rpp)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".rpp"),
        "time_sig": ts,
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_dawproject(in_path: str, group_vocals: bool) -> dict:
    with zipfile.ZipFile(in_path, "r") as zf:
        root = ET.fromstring(zf.read("project.xml"))
    bpm = 120.0
    t_el = root.find(".//Transport/Tempo")
    if t_el is not None and t_el.get("value"):
        try:
            bpm = float(t_el.get("value", "120"))
        except ValueError:
            pass
    proj_dir = os.path.dirname(os.path.abspath(in_path))
    wav_by_tid: dict[str, Optional[str]] = {}
    for container in root.findall(".//Arrangement//Lanes") + root.findall(".//Arrangement//Clips"):
        tid = container.get("track") or ""
        if not tid or tid in wav_by_tid:
            continue
        f_el = container.find(".//File")
        if f_el is not None and f_el.get("path"):
            raw_p = f_el.get("path", "")
            cand = raw_p if os.path.isfile(raw_p) else os.path.join(proj_dir, raw_p)
            if os.path.isfile(cand):
                wav_by_tid[tid] = cand

    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen_w: set[str] = set()
    idx = 0
    known_bus_names = get_all_known_bus_names()
    for tr in root.findall(".//Structure//Track"):
        if tr.get("contentType") == "tracks":
            continue
        name = (tr.get("name") or "").strip()
        if not name or name in known_bus_names:
            continue
        wp = wav_by_tid.get(tr.get("id") or "")
        if wp and wp not in seen_w:
            seen_w.add(wp)
            wav_paths.append(wp)
        tracks_out.append(_make_track_entry(idx, name, wp, group_vocals))
        idx += 1

    return {
        "daw": "DAWproject (.dawproject)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".dawproject"),
        "time_sig": "4/4",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_waveform(in_path: str, group_vocals: bool) -> dict:
    root = ET.parse(in_path).getroot()
    bpm = 120.0
    t_el = root.find(".//TEMPOSEQUENCE/TEMPO")
    if t_el is not None and t_el.get("bpm"):
        try:
            bpm = float(t_el.get("bpm", "120"))
        except ValueError:
            pass
    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen: set[str] = set()
    known_bus_names = get_all_known_bus_names()
    for idx, tr in enumerate(root.findall(".//TRACK")):
        name = (tr.get("name") or "").strip()
        wp = None
        clip = tr.find("./AUDIOCLIP")
        if clip is not None and clip.get("source") and os.path.isfile(clip.get("source", "")):
            wp = clip.get("source")
            if wp not in seen:
                seen.add(wp)
                wav_paths.append(wp)
            if not name:
                name = os.path.splitext(os.path.basename(wp))[0]
        if not name or name in known_bus_names:
            continue
        tracks_out.append(_make_track_entry(idx, name, wp, group_vocals))

    return {
        "daw": "Tracktion Waveform (.tracktionedit)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".tracktionedit"),
        "time_sig": "4/4",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def _inspect_ardour(in_path: str, group_vocals: bool) -> dict:
    root = ET.parse(in_path).getroot()
    bpm = 120.0
    t_el = root.find(".//TempoMap/Tempo")
    if t_el is not None and t_el.get("beats-per-minute"):
        try:
            bpm = float(t_el.get("beats-per-minute", "120"))
        except ValueError:
            pass
    sources_map = {s.get("id", ""): s.get("name", "") for s in root.findall("./Sources/Source")}
    pl_by_id = {pl.get("id", ""): pl for pl in root.findall("./Playlists/Playlist")}
    pl_by_name = {pl.get("name", ""): pl for pl in root.findall("./Playlists/Playlist")}
    proj_dir = os.path.dirname(os.path.abspath(in_path))
    tracks_out: list[dict] = []
    wav_paths: list[str] = []
    seen_w: set[str] = set()
    known_bus_names = get_all_known_bus_names()
    for idx, rt in enumerate(root.findall(".//Routes/Route")):
        name = (rt.get("name") or "").strip()
        if not name or name == "Master" or name in known_bus_names:
            continue
        wp = None
        pid = rt.get("playlist-id") or ""
        pl_el = pl_by_id.get(pid) or pl_by_name.get(name)
        if pl_el is not None:
            reg = pl_el.find("./Region")
            if reg is not None:
                sid = reg.get("source-0") or reg.get("master-source-0") or ""
                raw_s = sources_map.get(sid, "")
                if raw_s:
                    cand = raw_s if os.path.isfile(raw_s) else os.path.join(proj_dir, raw_s)
                    if os.path.isfile(cand):
                        wp = cand
                        if wp not in seen_w:
                            seen_w.add(wp)
                            wav_paths.append(wp)
        tracks_out.append(_make_track_entry(idx, name, wp, group_vocals))

    return {
        "daw": "Ardour / Mixbus (.ardour)",
        "bpm": round(bpm, 2),
        "bpm_is_default": is_default_daw_tempo(bpm, ".ardour"),
        "time_sig": "4/4",
        "wav_paths": wav_paths,
        "tracks": tracks_out,
    }


def inspect_daw_project(in_path: str, group_vocals: bool = False) -> dict:
    if not os.path.isfile(in_path):
        raise FileNotFoundError(f"Không tìm thấy file: {in_path}")

    _, ext = os.path.splitext(in_path)
    ext = ext.lower()
    proj_name = os.path.splitext(os.path.basename(in_path))[0]

    if ext == ".ptx":
        raise ValueError(get_protools_ptx_guidance())
    if ext == ".song":
        info = analyze_studio_one_song(in_path, group_vocals=group_vocals)
        raise ValueError(info["message"])

    if ext == ".txt":
        res = analyze_protools_session_text(in_path, group_vocals=group_vocals)
        tracks_out = []
        idx = 0
        for bname, trks in res["groups"].items():
            for t in trks:
                tracks_out.append(
                    {
                        "id": f"trk_{idx}",
                        "name": t,
                        "auto_bus": None if bname == "VOCAL" else bname,
                        "bus": None if bname == "VOCAL" else bname,
                        "hex_color": _bus_color_hex(None if bname == "VOCAL" else bname),
                        "wav_path": None,
                    }
                )
                idx += 1
        data = {
            "daw": res["daw"],
            "bpm": None,
            "bpm_is_default": False,
            "time_sig": "4/4",
            "wav_paths": [],
            "tracks": tracks_out,
        }
    elif ext in (".npr", ".cpr"):
        data = _inspect_nuendo_cubase(in_path, ext, group_vocals)
    elif ext == ".flp":
        data = _inspect_flp(in_path, group_vocals)
    elif ext == ".als":
        data = _inspect_ableton(in_path, group_vocals)
    elif ext == ".rpp":
        data = _inspect_reaper(in_path, group_vocals)
    elif ext == ".dawproject":
        data = _inspect_dawproject(in_path, group_vocals)
    elif ext == ".tracktionedit":
        data = _inspect_waveform(in_path, group_vocals)
    elif ext == ".ardour":
        data = _inspect_ardour(in_path, group_vocals)
    else:
        raise ValueError(f"Định dạng chưa hỗ trợ: {ext}")

    data["ext"] = ext
    data["path"] = os.path.abspath(in_path)
    data["project_name"] = proj_name
    data["buses"] = list_bus_definitions()
    return data


def inspect_multitrack_inputs(inputs: list[str], group_vocals: bool = False) -> dict:
    wav_infos, def_out_dir, def_proj_name = collect_multitrack_wavs(inputs)
    tracks_out = []
    for idx, info in enumerate(wav_infos):
        entry = _make_track_entry(idx, info["stem"], info["path"], group_vocals)
        entry["filename"] = info["filename"]
        entry["duration_sec"] = round(float(info.get("duration", 0.0)), 2)
        entry["sr"] = int(info.get("sr", 44100))
        tracks_out.append(entry)

    return {
        "wav_count": len(wav_infos),
        "source_dir": os.path.dirname(wav_infos[0]["path"]),
        "fallback_out_dir": def_out_dir,
        "default_out_dir": get_default_projects_dir(),
        "default_project_name": def_proj_name,
        "wav_paths": [w["path"] for w in wav_infos],
        "tracks": tracks_out,
        "buses": list_bus_definitions(),
        "target_daws": TARGET_DAWS,
    }
