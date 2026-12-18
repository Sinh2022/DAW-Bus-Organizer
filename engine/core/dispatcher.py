import os
import shutil

from typing import Optional

from engine.dsp.gainstage import GainStageConfig, analyze_project_gain_staging
from engine.dsp.silence import SilenceConfig
from engine.daws.ableton import apply_gain_staging_ableton, organize_ableton
from engine.daws.ardour import apply_gain_staging_ardour, organize_ardour
from engine.daws.cubase_nuendo import apply_gain_staging_nuendo, organize_cubase_nuendo
from engine.daws.dawproject import apply_gain_staging_dawproject, organize_dawproject
from engine.daws.flstudio import apply_gain_staging_flstudio, organize_flstudio
from engine.daws.reaper import apply_gain_staging_reaper, organize_reaper
from engine.daws.studio_one import analyze_studio_one_song
from engine.daws.waveform import apply_gain_staging_waveform, organize_waveform


class UnsupportedDAWError(Exception):
    pass


def _create_verified_backup(in_path: str) -> str:
    """Create (if absent/empty) and verify a readable .bak backup before overwriting in_path."""
    bak_path = in_path + ".bak"
    try:
        src_size = os.path.getsize(in_path)
        if not os.path.exists(bak_path) or os.path.getsize(bak_path) == 0:
            shutil.copy2(in_path, bak_path)
            if os.path.getsize(bak_path) != src_size:
                raise RuntimeError("Backup size mismatch")
        if not os.path.isfile(bak_path) or os.path.getsize(bak_path) <= 0:
            raise RuntimeError("Backup file missing or empty")
        with open(bak_path, "rb") as bf:
            bf.read(16)
    except Exception as exc:
        raise RuntimeError(
            f"Backup verification failed ({bak_path}): {exc}. Aborting overwrite to protect original project."
        ) from exc
    return bak_path


def compute_output_path(in_path: str, overwrite: bool) -> str:
    if overwrite:
        return in_path
    root, ext = os.path.splitext(in_path)
    if root.endswith("_Organized"):
        return in_path
    return f"{root}_Organized{ext}"


def organize_project(
    in_path: str,
    color_children: bool = True,
    group_vocals: bool = False,
    overwrite: bool = False,
    silence_cfg: Optional[SilenceConfig] = None,
    detect_markers: bool = True,
    markers_override: Optional[list[dict]] = None,
) -> dict:
    if not os.path.isfile(in_path):
        raise FileNotFoundError(f"Không tìm thấy file: {in_path}")

    _, ext = os.path.splitext(in_path)
    ext = ext.lower()

    if ext == ".song":
        info = analyze_studio_one_song(in_path, group_vocals=group_vocals)
        raise UnsupportedDAWError(info["message"])

    supported_write = (".npr", ".cpr", ".dawproject", ".als", ".rpp", ".tracktionedit", ".ardour", ".flp")
    if ext not in supported_write:
        raise UnsupportedDAWError(
            f"Định dạng chưa được hỗ trợ: {ext}\n"
            "Các định dạng hỗ trợ xuất tự động:\n"
            "  • Nuendo (.npr) / Cubase (.cpr)\n"
            "  • DAWproject (.dawproject — Studio One 6.5+/7, Bitwig, Cubase/Nuendo)\n"
            "  • Ableton Live (.als)\n"
            "  • REAPER (.rpp)\n"
            "  • Tracktion Waveform (.tracktionedit)\n"
            "  • Ardour / Harrison Mixbus (.ardour)\n"
            "  • FL Studio (.flp)"
        )

    out_path = compute_output_path(in_path, overwrite)
    bak_path: Optional[str] = None
    if overwrite:
        bak_path = _create_verified_backup(in_path)

    if silence_cfg is None:
        silence_cfg = SilenceConfig(enabled=True)

    if ext in (".npr", ".cpr"):
        res = organize_cubase_nuendo(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".dawproject":
        res = organize_dawproject(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".als":
        res = organize_ableton(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".rpp":
        res = organize_reaper(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".tracktionedit":
        res = organize_waveform(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".ardour":
        res = organize_ardour(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    elif ext == ".flp":
        res = organize_flstudio(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg, detect_markers=detect_markers, markers_override=markers_override)
    else:
        raise UnsupportedDAWError(f"Định dạng chưa hỗ trợ: {ext}")

    if bak_path:
        res["backup_path"] = bak_path
    return res


def compute_gainstage_output_path(in_path: str, overwrite: bool) -> str:
    if overwrite:
        return in_path
    root, ext = os.path.splitext(in_path)
    if root.endswith("_GainStaged"):
        return in_path
    return f"{root}_GainStaged{ext}"


def apply_gain_staging_project(
    in_path: str,
    gain_cfg: Optional[GainStageConfig] = None,
    sections_override: Optional[list[dict]] = None,
    mode_overrides: Optional[dict[str, str]] = None,
    update_markers: bool = True,
    overwrite: bool = False,
) -> dict:
    if not os.path.isfile(in_path):
        raise FileNotFoundError(f"Không tìm thấy file: {in_path}")
    _, ext = os.path.splitext(in_path)
    ext = ext.lower()
    supported = (".npr", ".cpr", ".dawproject", ".als", ".rpp", ".tracktionedit", ".ardour", ".flp")
    if ext not in supported:
        raise UnsupportedDAWError(f"Gain-Staging chưa hỗ trợ định dạng: {ext}")

    analysis = analyze_project_gain_staging(
        in_path,
        cfg=gain_cfg,
        sections_override=sections_override,
        mode_overrides=mode_overrides,
    )
    out_path = compute_gainstage_output_path(in_path, overwrite)
    bak_path: Optional[str] = None
    if overwrite:
        bak_path = _create_verified_backup(in_path)

    tracks = analysis["tracks"]
    markers = analysis["sections"]
    if ext in (".npr", ".cpr"):
        res = apply_gain_staging_nuendo(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    elif ext == ".rpp":
        res = apply_gain_staging_reaper(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    elif ext == ".als":
        res = apply_gain_staging_ableton(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    elif ext == ".dawproject":
        res = apply_gain_staging_dawproject(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    elif ext == ".tracktionedit":
        res = apply_gain_staging_waveform(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    elif ext == ".ardour":
        res = apply_gain_staging_ardour(in_path, out_path, tracks, markers=markers, update_markers=update_markers)
    else:
        res = apply_gain_staging_flstudio(in_path, out_path, tracks, markers=markers, update_markers=update_markers)

    res["analysis"] = analysis
    if bak_path:
        res["backup_path"] = bak_path
    return res
