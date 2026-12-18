import re
import socket

from engine.core.classifier import classify_track, get_active_bus_definitions, get_active_bus_map


def check_ptsl_connection(host: str = "127.0.0.1", port: int = 31416, timeout: float = 0.5) -> bool:
    """Check if Avid Pro Tools PTSL gRPC server is listening on localhost:31416."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def get_protools_ptx_guidance() -> str:
    ptsl_up = check_ptsl_connection()
    status = "ĐANG CHẠY (localhost:31416 sẵn sàng)" if ptsl_up else "CHƯA PHÁT HIỆN (cổng 31416 chưa mở)"
    return (
        f"Avid Pro Tools (.ptx) — Trạng thái PTSL: {status}\n\n"
        "File .ptx dùng định dạng nhị phân mã hóa độc quyền, không thể sửa offline an toàn.\n"
        "Để tự động hóa Pro Tools trực tiếp:\n"
        "  1. Mở Pro Tools 2022.12+ (bật PTSL gRPC trên cổng 31416).\n"
        "  2. Tải Avid Pro Tools Scripting SDK (PTSL.proto) từ https://developer.avid.com/scripting.\n"
        "  3. Hoặc trong Pro Tools chọn File > Export > Session Info as Text (.txt) rồi kéo file .txt vào đây để xem bảng phân loại & routing chi tiết."
    )


def analyze_protools_session_text(txt_path: str, group_vocals: bool = False) -> dict:
    """Parse Pro Tools 'Session Info as Text' (.txt) and classify TRACK NAME entries."""
    with open(txt_path, "r", encoding="utf-8", errors="replace") as f:
        content = f.read()

    if "TRACK NAME:" not in content and "SESSION NAME:" not in content:
        raise ValueError("File .txt không phải file Session Info export từ Pro Tools.")

    track_names = []
    for m in re.finditer(r"^TRACK NAME:\s*(.+)$", content, re.MULTILINE):
        raw = m.group(1).strip()
        # Strip trailing (Stereo)/(Mono) if present
        cleaned = re.sub(r"\s*\((?:Stereo|Mono|Inactive)\)\s*$", "", raw, flags=re.IGNORECASE).strip()
        if cleaned and cleaned not in track_names:
            track_names.append(cleaned)

    bus_order = get_active_bus_definitions(group_vocals=group_vocals)
    active_bus_map = get_active_bus_map()
    groups_report: dict[str, list[str]] = {b.name: [] for b in bus_order}
    ungrouped: list[str] = []

    for tname in track_names:
        bname = classify_track(tname, group_vocals=group_vocals)
        if bname is None:
            ungrouped.append(tname)
        else:
            if bname not in groups_report:
                groups_report[bname] = []
                if bname in active_bus_map:
                    bus_order.append(active_bus_map[bname])
            groups_report[bname].append(tname)

    if ungrouped:
        groups_report["Top-Level (Main Out)"] = ungrouped

    return {
        "daw": "Pro Tools (Session Info .txt)",
        "output_path": txt_path,
        "groups": {k: v for k, v in groups_report.items() if v},
        "note": "Đã phân tích danh sách track từ Pro Tools Session Info Text (chỉ đọc, tạo Routing Folder theo danh sách trên trong Pro Tools).",
    }
