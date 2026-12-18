<div align="center">

# Porgan

**Tự động gom Bus Folder, đồng bộ màu, đo Tempo & Key, tạo Marker cấu trúc, Auto Gain-Staging, cắt im lặng bám Grid và tạo Project đa DAW**

[![Release](https://img.shields.io/badge/Release-v2.2.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/Porgan/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · **Tiếng Việt** · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="Porgan v2.2 — Giao diện WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## Tổng quan

**Porgan** giúp kỹ sư âm thanh, producer và arranger bỏ qua khâu dọn dẹp project thủ công trước khi mix. Chỉ cần kéo thả **file project DAW có sẵn** hoặc **thư mục Multitrack WAV**, xem trước và chỉnh sửa nhanh trên **Bus Preview Board**, rồi xuất ra project đã sắp xếp gọn gàng chỉ trong vài giây.

### Tính năng nổi bật

- **Bus Preview Board tương tác & Quản lý Custom Bus**: Xem toàn bộ track được chia vào các thẻ Bus trước khi xuất, tự ẩn Bus trống (`Hiện tất cả`), tạo thêm Bus tùy chỉnh (`+ Thêm Bus`), đổi tên/màu trực tiếp hoặc trong **`Cấu hình → Bus & Luồng chạy`**, kéo thả hoặc chọn nhanh để chuyển Bus trên **cả 8 định dạng DAW**.
- **13 nhóm Bus nhạc cụ (tự ẩn khi trống)**: Tự động phân loại track vào `DRUM`, `PERCUSSION`, `BASS`, `GUITAR`, `KEY`, `SYNTH`, `STRINGS`, `BRASS`, `WOODWINDS`, `CHOIR`, `WORLD`, `FX`, và `VOCAL`, tạo Folder/Group Channel, routing và đồng bộ màu track + clip.
- **Tự động đo BPM & Giọng (Key + Camelot)**: Thuật toán DSP thuần Python (`engine/dsp/tempo.py`, `engine/dsp/key_detect.py`) tự đo tempo và key từ các file WAV, đồng thời cập nhật tempo nếu project đang ở mặc định (`120.0` / `130.0` BPM).
- **Nhận diện cấu trúc bài & Ghi Marker gốc DAW**: Phân tích đa stem (`engine/dsp/structure.py`) để đánh dấu `INTRO`, `VERSE`, `PRE`, `CHORUS`, `POST`, `BRIDGE`, `FINAL CHORUS`, `OUTRO` bám lưới nhịp và ghi trực tiếp thành Marker Track / Locator trong DAW.
- **Auto Gain-Staging theo đoạn 8-bar (`-18 LUFS` / `-8 dBFS Peak`)**: Hỗ trợ đo chuẩn ITU-R BS.1770-4 và Peak cho nhạc cụ transient mạnh (`engine/dsp/gainstage.py`) kèm bảo vệ **Phrase-Safe** chống cắt giữa nốt ngân.
- **Cắt im lặng gom đầu nhóm & bám Grid**: Tự cắt bỏ đoạn im lặng (`engine/dsp/silence.py`), gom đầu vào/ra bằng nhau cho nhạc cụ cùng nhóm, bám lưới **1 Bar / 1/2 Bar / 1 Beat / 1/2 Beat** và tạo **Fade In / Fade Out** gốc của DAW.
- **Tạo Project mới từ Multitrack WAV (8 DAW)**: Chọn **Thư mục lưu Project mới** tách biệt khỏi thư mục audio gốc, tùy chọn tạo thư mục con theo tên bài và **Copy WAV vào `Audio/`**.
- **Giao diện Windows 11 bản địa**: Xây dựng bằng **Tauri 2.0** (Rust + Dark Mica) và **WinUI 3 Fluent Design 2**, tự nhớ cài đặt và lịch sử Project gần đây.

---

## Cấu trúc thư mục dự án

| Thư mục | Mô tả chức năng |
| :--- | :--- |
| [`.github/`](../../.github/) | Cấu hình GitHub, quy tắc Dependabot (`dependabot.yml`), mẫu issue và workflow CI |
| [`.github/ISSUE_TEMPLATE/`](../../.github/ISSUE_TEMPLATE/) | Mẫu báo lỗi (`bug_report.md`) và đề xuất tính năng (`feature_request.md`) |
| [`.github/workflows/`](../../.github/workflows/) | GitHub Actions tự động quét bảo mật CodeQL (`codeql.yml`) |
| [`apps/`](../../apps/) | Thư mục chứa các ứng dụng giao diện người dùng |
| [`apps/desktop/`](../../apps/desktop/) | Workspace ứng dụng Windows Tauri 2.0 + WinUI 3 Fluent Design 2 (`package.json`, Vite, TypeScript) |
| [`apps/desktop/src/`](../../apps/desktop/src/) | Mã nguồn giao diện React 19 + TypeScript (`App.tsx`, `busCatalog.ts`, `types.ts`, `main.tsx`) |
| [`apps/desktop/src/components/`](../../apps/desktop/src/components/) | Các thành phần UI (`BusPreviewBoard`, `ConfigModal`, `GainStageView`, `GainStagePromptModal`, `Sidebar`, `TitleBar`, `LogDrawer`, `Icons`) |
| [`apps/desktop/src/styles/`](../../apps/desktop/src/styles/) | Bảng style Dark Mica & WinUI 3 Fluent Design 2 (`winui3.css`) |
| [`apps/desktop/src-tauri/`](../../apps/desktop/src-tauri/) | Crate Rust / Tauri 2.0 (`Cargo.toml`, `tauri.conf.json`, `build.rs`) |
| [`apps/desktop/src-tauri/src/`](../../apps/desktop/src-tauri/src/) | Backend Rust (`lib.rs`, `main.rs`): hiệu ứng Mica, gọi sidecar `porgan-engine`, lưu cài đặt và mở DAW |
| [`apps/desktop/src-tauri/capabilities/`](../../apps/desktop/src-tauri/capabilities/) | Khai báo quyền và capability bảo mật của Tauri 2.0 (`default.json`) |
| [`apps/desktop/src-tauri/icons/`](../../apps/desktop/src-tauri/icons/) | Bộ icon ứng dụng đa độ phân giải cho EXE, taskbar và bộ cài NSIS |
| [`assets/`](../../assets/) | Các file template nhị phân/project gốc cho Nuendo/Cubase, FL Studio và icon ứng dụng |
| [`docs/`](../../docs/) | Tài liệu kiến trúc, hướng dẫn build, hướng dẫn sử dụng, ma trận DAW và bản dịch |
| [`docs/i18n/`](../../docs/i18n/) | Các bản dịch README đa ngôn ngữ (Tiếng Việt, 日本語, 한국어, 简体中文) |
| [`docs/images/`](../../docs/images/) | Ảnh chụp giao diện minh họa dùng trong tài liệu |
| [`engine/`](../../engine/) | Engine xử lý DAW & DSP âm thanh viết bằng Python (`cli.py` JSON-Lines sidecar và `legacy_gui.py`) |
| [`engine/core/`](../../engine/core/) | Tầng điều phối: phân loại 13 nhóm Bus (`classifier.py`), điều phối DAW (`dispatcher.py`), đọc thông số project/WAV (`inspector.py`), tạo project multitrack (`multitrack.py`) và nạp tài nguyên (`resources.py`) |
| [`engine/daws/`](../../engine/daws/) | Bộ đọc/ghi định dạng gốc cho Nuendo/Cubase, FL Studio 25, Ableton Live, REAPER, DAWproject, Waveform, Ardour, Studio One và Pro Tools |
| [`engine/dsp/`](../../engine/dsp/) | Thư viện DSP thuần Python: đo BPM (`tempo.py`), đo Key/Camelot (`key_detect.py`), cắt im lặng gom nhóm (`silence.py`), nhận diện cấu trúc bài (`structure.py`) và Auto Gain-Staging (`gainstage.py`) |
| [`installer/`](../../installer/) | Mã nguồn bộ cài WinForms cũ (`SetupApp.cs`), script tạo icon (`make_icon.py`) và tạo template DAW (`build_templates.py`) |
| [`scripts/`](../../scripts/) | Script PowerShell tự động build sidecar và bộ cài NSIS (`build-engine.ps1`, `build-desktop.ps1`) |
| [`tests/`](../../tests/) | Bộ kiểm thử tự động đầu-cuối (`test_all.py` — 18 nhóm test cho DSP, 9 định dạng DAW, Marker và Gain-Staging) |

---

## Các DAW hỗ trợ

Nuendo (`.npr`), Cubase (`.cpr`), FL Studio 25 (`.flp`), Studio One / Bitwig (`.dawproject`), Ableton Live (`.als`), REAPER (`.rpp`), Tracktion Waveform (`.tracktionedit`), Ardour / Mixbus (`.ardour`), cùng công cụ kiểm tra Pro Tools (`.txt` / PTSL).

## Cài đặt & Tài liệu chi tiết

- Tải bộ cài đặt **`Porgan_2.2.0_x64-setup.exe`** tại trang [Releases](https://github.com/Sinh2022/Porgan/releases).
- Hướng dẫn sử dụng chi tiết: [User Guide](../../docs/USER_GUIDE.md)
- Chi tiết tương thích từng DAW: [Supported DAWs](../../docs/SUPPORTED_DAWS.md)
- Kiến trúc hệ thống & hướng dẫn build từ mã nguồn: [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
