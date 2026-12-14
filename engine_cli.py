import argparse
import json
import sys
from typing import Optional

from audio_silence import SilenceConfig
from audio_tempo import detect_bpm_from_wavs
from classifier import bus_override_scope, list_bus_definitions
from daw_dispatcher import UnsupportedDAWError, organize_project
from daw_protools_ptsl import get_protools_ptx_guidance
from multitrack_creator import (
    TARGET_DAWS,
    create_projects_from_multitrack,
    get_default_projects_dir,
)
from project_inspector import inspect_daw_project, inspect_multitrack_inputs


def _emit(payload: dict):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def _emit_progress(step: str, pct: int, msg: str):
    _emit({"type": "progress", "step": step, "pct": pct, "msg": msg})


def _parse_silence_cfg(raw: Optional[dict]) -> SilenceConfig:
    d = raw or {}
    bpm_ov = d.get("bpm_override")
    if bpm_ov is not None:
        try:
            bpm_ov = float(bpm_ov)
            if not (20.0 <= bpm_ov <= 300.0):
                bpm_ov = None
        except (TypeError, ValueError):
            bpm_ov = None
    return SilenceConfig(
        enabled=bool(d.get("enabled", True)),
        threshold_db=float(d.get("threshold_db", -60.0)),
        min_silence_sec=max(0.2, float(d.get("min_silence_sec", 4.0))),
        fade_in_ms=max(0.0, float(d.get("fade_in_ms", 15.0))),
        fade_out_ms=max(0.0, float(d.get("fade_out_ms", 30.0))),
        align_window_sec=max(0.0, float(d.get("align_window_sec", 4.0))),
        grid_snap=str(d.get("grid_snap", "bar")),
        auto_tempo=bool(d.get("auto_tempo", True)),
        bpm_override=bpm_ov,
    )


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")

    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument(
        "command",
        choices=[
            "default-paths",
            "ptsl-status",
            "inspect-project",
            "inspect-multitrack",
            "detect-bpm",
            "organize",
            "create-multitrack",
        ],
    )
    parser.add_argument("--request", default=None)
    args = parser.parse_args()

    req: dict = {}
    if args.request:
        with open(args.request, "r", encoding="utf-8-sig") as f:
            req = json.load(f)

    try:
        if args.command == "default-paths":
            _emit(
                {
                    "type": "result",
                    "ok": True,
                    "data": {
                        "default_projects_dir": get_default_projects_dir(),
                        "buses": list_bus_definitions(),
                        "target_daws": TARGET_DAWS,
                    },
                }
            )
            return

        if args.command == "ptsl-status":
            _emit(
                {
                    "type": "result",
                    "ok": True,
                    "data": {"guidance": get_protools_ptx_guidance()},
                }
            )
            return

        if args.command == "inspect-project":
            data = inspect_daw_project(
                req["path"],
                group_vocals=bool(req.get("group_vocals", False)),
            )
            _emit({"type": "result", "ok": True, "data": data})
            return

        if args.command == "inspect-multitrack":
            data = inspect_multitrack_inputs(
                req["inputs"],
                group_vocals=bool(req.get("group_vocals", False)),
            )
            _emit({"type": "result", "ok": True, "data": data})
            return

        if args.command == "detect-bpm":
            wav_paths = [p for p in req.get("wav_paths", []) if p]
            bpm, score = detect_bpm_from_wavs(wav_paths) if wav_paths else (120.0, 0.0)
            _emit(
                {
                    "type": "result",
                    "ok": True,
                    "data": {"bpm": round(float(bpm), 2), "score": round(float(score), 4)},
                }
            )
            return

        if args.command == "organize":
            overrides = req.get("bus_overrides") or {}
            eff_group_vocals = bool(req.get("group_vocals", False)) or ("VOCAL BUS" in overrides.values())
            scfg = _parse_silence_cfg(req.get("silence_cfg"))
            _emit_progress("load", 15, "Đang đọc cấu trúc project DAW...")
            _emit_progress("process", 45, "Đang gom Bus, đo Tempo & cắt im lặng bám Grid...")
            with bus_override_scope(overrides):
                res = organize_project(
                    req["path"],
                    color_children=bool(req.get("color_children", True)),
                    group_vocals=eff_group_vocals,
                    overwrite=bool(req.get("overwrite", False)),
                    silence_cfg=scfg,
                )
            _emit_progress("write", 90, "Đang hoàn thiện file đầu ra...")
            _emit_progress("done", 100, "Hoàn tất!")
            _emit({"type": "result", "ok": True, "data": res})
            return

        if args.command == "create-multitrack":
            overrides = req.get("bus_overrides") or {}
            eff_group_vocals = bool(req.get("group_vocals", False)) or ("VOCAL BUS" in overrides.values())
            scfg = _parse_silence_cfg(req.get("silence_cfg"))
            _emit_progress("scan", 15, "Đang quét danh sách file WAV multitrack...")
            _emit_progress("tempo", 35, "Đang đo Tempo & phân tích khoảng im lặng...")
            _emit_progress("build", 65, "Đang tạo project cho các DAW đã chọn...")
            with bus_override_scope(overrides):
                res = create_projects_from_multitrack(
                    req["inputs"],
                    req["target_daws"],
                    out_dir=req.get("out_dir"),
                    project_name=req.get("project_name"),
                    color_children=bool(req.get("color_children", True)),
                    group_vocals=eff_group_vocals,
                    silence_cfg=scfg,
                    bpm_override=scfg.bpm_override,
                    create_subfolder=bool(req.get("create_subfolder", True)),
                    copy_audio=bool(req.get("copy_audio", False)),
                )
            _emit_progress("done", 100, "Tạo Project hoàn tất!")
            _emit({"type": "result", "ok": True, "data": res})
            return

    except UnsupportedDAWError as exc:
        _emit({"type": "result", "ok": False, "unsupported": True, "error": str(exc)})
    except Exception as exc:
        _emit({"type": "result", "ok": False, "unsupported": False, "error": str(exc)})


if __name__ == "__main__":
    main()
