import xml.etree.ElementTree as ET
import zipfile

from classifier import BUS_BY_NAME, BUS_DEFINITIONS, VOCAL_BUS_DEF, classify_track


def analyze_studio_one_song(in_path: str, group_vocals: bool = False) -> dict:
    """
    Inspect a PreSonus Studio One .song archive (ZIP) and classify its tracks.
    Does not mutate undocumented audiomixer.xml UUIDs; guides users to export .dawproject.
    """
    if not zipfile.is_zipfile(in_path):
        raise ValueError("File .song không phải archive ZIP hợp lệ của Studio One.")

    track_names: list[str] = []
    with zipfile.ZipFile(in_path, "r") as zf:
        xml_candidates = [nm for nm in zf.namelist() if nm.lower().endswith(".xml")]
        for nm in xml_candidates:
            if "song" not in nm.lower() and "track" not in nm.lower():
                continue
            try:
                root = ET.fromstring(zf.read(nm))
            except Exception:
                continue
            for el in root.iter():
                if el.tag in ("MediaTrack", "AudioTrack", "Track", "InstrumentTrack"):
                    tname = el.attrib.get("name") or el.attrib.get("label")
                    if tname and tname not in track_names:
                        track_names.append(tname)

    bus_order = list(BUS_DEFINITIONS) + ([VOCAL_BUS_DEF] if group_vocals else [])
    groups_report: dict[str, list[str]] = {b.name: [] for b in bus_order}
    ungrouped: list[str] = []

    for tname in track_names:
        bname = classify_track(tname, group_vocals=group_vocals)
        if bname is None:
            ungrouped.append(tname)
        else:
            groups_report[bname].append(tname)

    lines = [
        f"Studio One (.song) — Đã đọc được {len(track_names)} track từ archive .song.",
        "Lưu ý: Định dạng .song nội bộ thay đổi schema audiomixer.xml theo từng phiên bản Studio One (5/6/7).",
        "Để tool xuất file hoàn chỉnh có sẵn Folder + Bus Routing + Màu sắc:",
        "  -> Trong Studio One (6.5+ / 7), chọn File > Export > DAWproject (.dawproject), sau đó kéo file .dawproject vào đây.",
    ]
    if track_names:
        lines.append("\nDự kiến phân loại track trong .song này:")
        for bdef in bus_order:
            items = groups_report[bdef.name]
            if items:
                lines.append(f"  [{bdef.name}] ({bdef.hex_color}): {', '.join(items)}")
        if ungrouped:
            lines.append(f"  [Top-Level (Main Out)]: {', '.join(ungrouped)}")

    return {
        "message": "\n".join(lines),
        "tracks": track_names,
        "groups": {k: v for k, v in groups_report.items() if v},
    }
