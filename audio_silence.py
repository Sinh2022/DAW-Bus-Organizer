import array
import math
import os
import re
import struct
from dataclasses import dataclass
from typing import Any, Optional


@dataclass
class SilenceConfig:
    enabled: bool = True
    threshold_db: float = -60.0
    min_silence_sec: float = 4.0
    pad_pre_sec: float = 0.05
    pad_post_sec: float = 0.15
    align_window_sec: float = 4.0
    fade_in_ms: float = 15.0
    fade_out_ms: float = 30.0
    hop_sec: float = 0.025
    grid_snap: str = "bar"  # "bar", "half_bar", "beat", "half_beat", "off"
    auto_tempo: bool = True
    bpm_override: Optional[float] = None


def compute_grid_step_sec(
    grid_snap: str,
    bpm: float,
    time_sig_num: int = 4,
    time_sig_den: int = 4,
) -> float:
    mode = (grid_snap or "off").strip().lower()
    if mode == "off" or bpm <= 0.0:
        return 0.0
    beat_sec = 60.0 / float(bpm)
    num = max(1, int(time_sig_num))
    den = max(1, int(time_sig_den))
    bar_sec = beat_sec * num * (4.0 / den)
    if mode == "bar":
        return bar_sec
    if mode == "half_bar":
        return bar_sec * 0.5
    if mode == "beat":
        return beat_sec
    if mode == "half_beat":
        return beat_sec * 0.5
    return 0.0


_GENERIC_NAME_RE = re.compile(
    r"^(?:"
    r"track(?:\s*\d+)?|"
    r"audio(?:\s*(?:track|clip))?(?:\s*\d+)?|"
    r"\d+\s*[-_]\s*audio(?:\s*\d+)?|"
    r"midi(?:\s*(?:track|clip))?(?:\s*\d+)?|"
    r"sampler(?:\s*\d+)?|"
    r"route(?:\s*\d+)?|"
    r"insert\s*\d+|"
    r"untitled(?:\s*\d+)?"
    r")$",
    re.IGNORECASE,
)


def is_generic_track_name(name: str) -> bool:
    s = (name or "").strip()
    if not s:
        return True
    return bool(_GENERIC_NAME_RE.match(s))


def _parse_wav_header(f) -> Optional[tuple[int, int, int, int, int, int, int]]:
    """Return (afmt, nch, sr, block_align, bps, data_off, data_sz) or None."""
    f.seek(0, 2)
    fsz = f.tell()
    if fsz < 44:
        return None
    f.seek(0)
    riff = f.read(12)
    if riff[0:4] not in (b"RIFF", b"RF64") or riff[8:12] != b"WAVE":
        return None

    is_rf64 = riff[0:4] == b"RF64"
    ds64_data_sz = None
    fmt_tuple = None
    data_off = None
    data_sz = None

    pos = 12
    while pos + 8 <= fsz:
        f.seek(pos)
        hdr = f.read(8)
        if len(hdr) < 8:
            break
        cid, csz = struct.unpack("<4sI", hdr)
        if cid == b"ds64" and csz >= 16:
            ds_raw = f.read(16)
            _, ds64_data_sz = struct.unpack("<QQ", ds_raw)
        elif cid == b"fmt " and csz >= 16:
            fmt_raw = f.read(min(csz, 40))
            afmt, nch, sr, _br, ba, bps = struct.unpack("<HHIIHH", fmt_raw[:16])
            if afmt == 0xFFFE and len(fmt_raw) >= 26:
                afmt = struct.unpack("<H", fmt_raw[24:26])[0]
            fmt_tuple = (afmt, nch, sr, ba, bps)
        elif cid == b"data":
            data_off = pos + 8
            data_sz = ds64_data_sz if (is_rf64 and csz == 0xFFFFFFFF and ds64_data_sz is not None) else csz
            data_sz = min(data_sz, fsz - data_off)
            break
        pos += 8 + csz + (csz & 1)

    if fmt_tuple is None or data_off is None or data_sz is None:
        return None
    afmt, nch, sr, ba, bps = fmt_tuple
    if sr <= 0 or nch <= 0 or ba <= 0 or afmt not in (1, 3):
        return None
    if bps not in (16, 24, 32, 64):
        return None
    return afmt, nch, sr, ba, bps, data_off, data_sz


def read_wav_metadata(path: str) -> Optional[dict]:
    """Fast header-only WAV metadata reader."""
    if not path or not os.path.isfile(path):
        return None
    try:
        with open(path, "rb") as f:
            parsed = _parse_wav_header(f)
            if parsed is None:
                return None
            afmt, nch, sr, ba, bps, _doff, data_sz = parsed
            total_frames = data_sz // ba
            if total_frames <= 0:
                return None
            return {
                "afmt": afmt,
                "channels": nch,
                "sr": sr,
                "block_align": ba,
                "bps": bps,
                "total_frames": total_frames,
                "duration": total_frames / float(sr),
            }
    except OSError:
        return None


def read_wav_peaks(
    path: str,
    hop_sec: float = 0.025,
    offset_sec: float = 0.0,
    max_dur_sec: Optional[float] = None,
) -> Optional[dict]:
    if not path or not os.path.isfile(path):
        return None
    try:
        with open(path, "rb") as f:
            parsed = _parse_wav_header(f)
            if parsed is None:
                return None
            afmt, nch, sr, ba, bps, data_off, data_sz = parsed
            total_frames = data_sz // ba
            if total_frames <= 0:
                return None
            file_dur = total_frames / float(sr)

            start_frame = max(0, int(round(max(0.0, offset_sec) * sr)))
            if start_frame >= total_frames:
                return None
            rem_frames = total_frames - start_frame
            if max_dur_sec is not None and max_dur_sec > 0:
                rem_frames = min(rem_frames, int(round(max_dur_sec * sr)))
            if rem_frames <= 0:
                return None

            actual_dur = rem_frames / float(sr)
            hop_frames = max(1, int(round(sr * hop_sec)))
            hop_bytes = hop_frames * ba
            # Subsample high sample rates (~16 kHz effective scan) for speed
            frame_stride = max(1, sr // 16000)
            elem_stride = frame_stride * nch

            f.seek(data_off + start_frame * ba)
            rem_bytes = rem_frames * ba
            peaks: list[float] = []

            while rem_bytes > 0:
                chunk = f.read(min(rem_bytes, hop_bytes))
                if not chunk:
                    break
                rem_bytes -= len(chunk)
                usable = len(chunk) - (len(chunk) % ba)
                if usable <= 0:
                    break
                if len(chunk) != usable:
                    chunk = chunk[:usable]

                pk = 0.0
                if afmt == 3 and bps == 32:
                    a = array.array("f")
                    a.frombytes(chunk)
                    s = a[::elem_stride]
                    if s:
                        pk = max(abs(min(s)), abs(max(s)))
                elif afmt == 3 and bps == 64:
                    a = array.array("d")
                    a.frombytes(chunk)
                    s = a[::elem_stride]
                    if s:
                        pk = max(abs(min(s)), abs(max(s)))
                elif afmt == 1 and bps == 16:
                    a = array.array("h")
                    a.frombytes(chunk)
                    s = a[::elem_stride]
                    if s:
                        pk = max(abs(min(s)), abs(max(s))) / 32768.0
                elif afmt == 1 and bps == 32:
                    a = array.array("i")
                    a.frombytes(chunk)
                    s = a[::elem_stride]
                    if s:
                        pk = max(abs(min(s)), abs(max(s))) / 2147483648.0
                elif afmt == 1 and bps == 24:
                    step = 3 * elem_stride
                    mx = 0
                    for idx in range(0, usable - 2, step):
                        val = int.from_bytes(chunk[idx : idx + 3], "little", signed=True)
                        av = -val if val < 0 else val
                        if av > mx:
                            mx = av
                    pk = mx / 8388608.0
                peaks.append(pk)

            return {
                "sr": sr,
                "channels": nch,
                "duration": actual_dur,
                "total_duration": file_dur,
                "peaks": peaks,
                "hop_sec": hop_sec,
            }
    except OSError:
        return None


def detect_active_intervals(
    peaks: list[float],
    hop_sec: float,
    duration: float,
    cfg: SilenceConfig,
) -> list[tuple[float, float]]:
    if not peaks or duration <= 0.0:
        return []
    thresh = 10.0 ** (cfg.threshold_db / 20.0)
    raw: list[list[float]] = []
    i = 0
    n = len(peaks)
    while i < n:
        if peaks[i] >= thresh:
            s = i
            while i < n and peaks[i] >= thresh:
                i += 1
            raw.append([s * hop_sec, min(duration, i * hop_sec)])
        else:
            i += 1

    if not raw:
        return []

    merged: list[list[float]] = []
    for s, e in raw:
        if merged and (s - merged[-1][1]) < cfg.min_silence_sec:
            merged[-1][1] = e
        else:
            merged.append([s, e])

    padded: list[list[float]] = []
    for s, e in merged:
        ps = max(0.0, s - cfg.pad_pre_sec)
        pe = min(duration, e + cfg.pad_post_sec)
        if padded and ps <= padded[-1][1]:
            padded[-1][1] = max(padded[-1][1], pe)
        else:
            padded.append([ps, pe])

    return [(s, e) for s, e in padded if (e - s) >= 0.05]


def _cluster_edges(vals: list[float], window: float, pick_min: bool) -> dict[float, float]:
    if not vals:
        return {}
    svals = sorted(vals)
    clusters: list[list[float]] = [[svals[0]]]
    for v in svals[1:]:
        if v - clusters[-1][0] <= window:
            clusters[-1].append(v)
        else:
            clusters.append([v])
    mapping: dict[float, float] = {}
    for cl in clusters:
        target = cl[0] if pick_min else cl[-1]
        for v in cl:
            mapping[v] = target
    return mapping


def compute_group_aligned_segments(
    track_items: list[dict[str, Any]],
    cfg: SilenceConfig,
    bpm: float = 0.0,
    time_sig_num: int = 4,
    time_sig_den: int = 4,
) -> tuple[dict[Any, dict], dict[str, Any]]:
    """
    Scan WAVs for `track_items`, align segment start/end boundaries within each Bus,
    snap IN/OUT to the project's tempo grid (if enabled), and compute fade-in / fade-out durations.

    Each item in `track_items`:
      {
        "key": unique key,
        "bus": bus name (e.g. "DRUM BUS" or "VOCAL"),
        "wav_path": path to .wav,
        "clip_start_sec": float,
        "clip_offset_sec": float,
        "clip_dur_sec": Optional[float],
      }
    """
    grid_sec = compute_grid_step_sec(cfg.grid_snap, bpm, time_sig_num, time_sig_den)
    empty_stats = {
        "tracks_split": 0,
        "total_segments": 0,
        "silence_removed_sec": 0.0,
        "grid_snap": cfg.grid_snap,
        "grid_sec": round(grid_sec, 4),
        "bpm": round(bpm, 2),
        "time_sig": f"{time_sig_num}/{time_sig_den}",
    }
    if not cfg or not cfg.enabled or not track_items:
        return {}, empty_stats

    scanned: list[dict[str, Any]] = []
    for item in track_items:
        off = max(0.0, float(item.get("clip_offset_sec", 0.0) or 0.0))
        cdur = item.get("clip_dur_sec")
        info = read_wav_peaks(item["wav_path"], hop_sec=cfg.hop_sec, offset_sec=off, max_dur_sec=cdur)
        if info is None:
            continue
        dur = float(cdur) if (cdur is not None and cdur > 0) else info["duration"]
        dur = min(dur, info["duration"])
        segs = detect_active_intervals(info["peaks"], cfg.hop_sec, dur, cfg)
        if not segs:
            # Never erase a track that appears completely silent; leave untouched
            continue
        scanned.append(
            {
                "key": item["key"],
                "bus": item.get("bus") or "FX BUS",
                "sr": info["sr"],
                "clip_start_sec": float(item.get("clip_start_sec", 0.0) or 0.0),
                "clip_dur_sec": dur,
                "segs": segs,
            }
        )

    by_bus: dict[str, list[dict[str, Any]]] = {}
    for sc in scanned:
        by_bus.setdefault(sc["bus"], []).append(sc)

    results: dict[Any, dict] = {}
    tracks_split = 0
    total_segments = 0
    silence_removed = 0.0

    for bus, items in by_bus.items():
        win = max(cfg.align_window_sec, 6.5) if bus == "DRUM BUS" else cfg.align_window_sec
        all_starts: list[float] = []
        all_ends: list[float] = []
        for it in items:
            cstart = it["clip_start_sec"]
            for s, e in it["segs"]:
                all_starts.append(cstart + s)
                all_ends.append(cstart + e)

        smap = _cluster_edges(all_starts, win, pick_min=True)
        emap = _cluster_edges(all_ends, win, pick_min=False)

        for it in items:
            cstart = it["clip_start_sec"]
            cdur = it["clip_dur_sec"]
            cend = cstart + cdur

            snapped: list[list[float]] = []
            for s, e in it["segs"]:
                ns = max(cstart, smap[cstart + s])
                ne = min(cend, emap[cstart + e])
                if grid_sec > 0.0:
                    ns = max(cstart, math.floor((ns + 1e-6) / grid_sec) * grid_sec)
                    ne = min(cend, math.ceil((ne - 1e-6) / grid_sec) * grid_sec)
                if ne - ns < 0.05:
                    continue
                merge_tol = 1e-4 if grid_sec > 0.0 else 0.1
                if snapped and ns <= snapped[-1][1] + merge_tol:
                    snapped[-1][1] = max(snapped[-1][1], ne)
                else:
                    snapped.append([ns, ne])

            if not snapped:
                continue

            rel_segs = [(max(0.0, ns - cstart), min(cdur, ne - cstart)) for ns, ne in snapped]
            if len(rel_segs) == 1 and rel_segs[0][0] <= 0.05 and rel_segs[0][1] >= (cdur - 0.05):
                continue

            out_segs: list[tuple[float, float, float, float]] = []
            active_sum = 0.0
            for rs, re_ in rel_segs:
                slen = re_ - rs
                if slen < 0.05:
                    continue
                fi = min(cfg.fade_in_ms / 1000.0, slen * 0.25)
                fo = min(cfg.fade_out_ms / 1000.0, slen * 0.25)
                out_segs.append((rs, re_, fi, fo))
                active_sum += slen

            if not out_segs:
                continue

            results[it["key"]] = {
                "sr": it["sr"],
                "dur": cdur,
                "segments": out_segs,
            }
            tracks_split += 1
            total_segments += len(out_segs)
            silence_removed += max(0.0, cdur - active_sum)

    stats = {
        "tracks_split": tracks_split,
        "total_segments": total_segments,
        "silence_removed_sec": round(silence_removed, 2),
        "grid_snap": cfg.grid_snap,
        "grid_sec": round(grid_sec, 4),
        "bpm": round(bpm, 2),
        "time_sig": f"{time_sig_num}/{time_sig_den}",
    }
    return results, stats
