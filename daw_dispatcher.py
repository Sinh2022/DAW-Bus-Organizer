import os
import shutil

from typing import Optional

from audio_silence import SilenceConfig
from daw_ableton import organize_ableton
from daw_ardour import organize_ardour
from daw_cubase_nuendo import organize_cubase_nuendo
from daw_dawproject import organize_dawproject
from daw_flstudio import organize_flstudio
from daw_protools_ptsl import analyze_protools_session_text, get_protools_ptx_guidance
from daw_reaper import organize_reaper
from daw_studio_one import analyze_studio_one_song
from daw_waveform import organize_waveform


class UnsupportedDAWError(Exception):
    pass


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
) -> dict:
    if not os.path.isfile(in_path):
        raise FileNotFoundError(f"Không tìm thấy file: {in_path}")

    _, ext = os.path.splitext(in_path)
    ext = ext.lower()

    if ext == ".ptx":
        raise UnsupportedDAWError(get_protools_ptx_guidance())

    if ext == ".song":
        info = analyze_studio_one_song(in_path, group_vocals=group_vocals)
        raise UnsupportedDAWError(info["message"])

    if ext == ".txt":
        return analyze_protools_session_text(in_path, group_vocals=group_vocals)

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
    if overwrite:
        bak_path = in_path + ".bak"
        if not os.path.exists(bak_path):
            shutil.copy2(in_path, bak_path)

    if silence_cfg is None:
        silence_cfg = SilenceConfig(enabled=True)

    if ext in (".npr", ".cpr"):
        return organize_cubase_nuendo(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".dawproject":
        return organize_dawproject(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".als":
        return organize_ableton(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".rpp":
        return organize_reaper(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".tracktionedit":
        return organize_waveform(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".ardour":
        return organize_ardour(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)
    if ext == ".flp":
        return organize_flstudio(in_path, out_path, color_children=color_children, group_vocals=group_vocals, silence_cfg=silence_cfg)

    raise UnsupportedDAWError(f"Định dạng chưa hỗ trợ: {ext}")
