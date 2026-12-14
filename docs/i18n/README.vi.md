<div align="center">

# DAW Bus Organizer

**Tự động gom Bus Folder, đồng bộ màu, đo Tempo BPM, cắt im lặng bám Grid và tạo Project đa DAW**

[![Release](https://img.shields.io/badge/Release-v2.0.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · **Tiếng Việt** · [日本語](README.ja.md) · [한국어](README.ko.md) · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="DAW Bus Organizer v2.0 — Giao diện WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## Tổng quan

**DAW Bus Organizer** giúp kỹ sư âm thanh, producer và arranger bỏ qua khâu dọn dẹp project thủ công trước khi mix. Chỉ cần kéo thả **file project DAW có sẵn** hoặc **thư mục Multitrack WAV**, xem trước và chỉnh sửa nhanh trên **Bus Preview Board**, rồi xuất ra project đã sắp xếp gọn gàng chỉ trong vài giây.

### Tính năng nổi bật

- **Bus Preview Board tương tác**: Xem toàn bộ track được chia vào các thẻ Bus có dải màu DAW ngay trước khi xuất, tìm kiếm nhanh hoặc đổi Bus cho từng track chỉ với 1 click (có công tắc **Chạy nhanh 1-click** nếu muốn kéo thả là xuất ngay).
- **6 Bus tiêu chuẩn + Vocal**: Tự động tạo Folder Track, Group Channel / Bus Insert, routing tín hiệu và tô màu track con + clip đồng bộ theo màu Group.
- **Tự động đo BPM & đồng bộ Tempo**: Thuật toán DSP thuần Python (`audio_tempo.py`) tự đo tempo từ các file WAV và cập nhật lại project nếu đang ở tempo mặc định (`120.0` / `130.0` BPM).
- **Cắt im lặng gom đầu nhóm & bám Grid**: Tự cắt bỏ đoạn hoàn toàn im lặng, gom đầu vào/ra bằng nhau cho các nhạc cụ cùng nhóm (ví dụ Kick, Snare, Hihat đi cùng đoạn sẽ cắt thẳng hàng), bám lưới **1 Bar / 1/2 Bar / 1 Beat / 1/2 Beat** và tự tạo **Fade In / Fade Out** gốc của DAW.
- **Tạo Project mới từ Multitrack WAV (8 DAW)**: Chọn **Thư mục lưu Project mới** tách biệt khỏi thư mục audio gốc, tùy chọn tạo thư mục con theo tên bài và **Copy file WAV vào thư mục `Audio/` mới**.
- **Giao diện Windows 11 bản địa**: Xây dựng bằng **Tauri 2.0** (Rust + Dark Mica) và **WinUI 3 Fluent Design 2**, tự nhớ cài đặt và lịch sử Project gần đây.

---

## Bảng phân loại 6 Bus & Màu sắc

| Nhóm Bus | Mã màu | Từ khóa nhận diện tiêu biểu |
| :--- | :--- | :--- |
| **DRUM BUS** | `#E87A24` (Cam) | `Kick`, `Snare`, `Hihat`, `Toms`, `OH`, `Room`, `Cymbal`, `Perc`, `Drum Reverb` |
| **BASS BUS** | `#2E9E6B` (Xanh lá) | `Bass`, `Sub`, `808`, `Contrabass`, `Upright` |
| **GUITAR BUS** | `#3B82F6` (Xanh dương) | `Guitar`, `AG`, `Clean`, `Crunch`, `Dist G`, `Lead`, `Strum`, `Riff` |
| **KEY BUS** | `#8B5CF6` (Tím) | `Piano`, `EP`, `Rhodes`, `Synth`, `Pad`, `Organ`, `Bell`, `Pluck`, `Arp` |
| **STRINGS BUS** | `#EC4899` (Hồng) | `Strings`, `Violin`, `Viola`, `Cello`, `Brass`, `Horn`, `Choir`, `Orch` |
| **FX BUS** | `#14B8A6` (Ngọc) | `Riser`, `Sweep`, `Impact`, `FX` và các track phụ chưa phân loại |
| **VOCAL** *(Ngoài cùng / Tùy chọn `VOCAL BUS`)* | `#EF4444` (Đỏ) | `Vocal`, `Vox`, `BGV`, `Harmony`, `Adlib`, `Double`, `Rap` |

---

## Các DAW hỗ trợ

Nuendo (`.npr`), Cubase (`.cpr`), FL Studio 25 (`.flp`), Studio One / Bitwig (`.dawproject`), Ableton Live (`.als`), REAPER (`.rpp`), Tracktion Waveform (`.tracktionedit`), Ardour / Mixbus (`.ardour`), cùng công cụ kiểm tra Pro Tools (`.txt` / PTSL).

---

## Cài đặt & Tài liệu chi tiết

- Tải bộ cài đặt **`DAWBusOrganizer_2.0.0_x64-setup.exe`** tại trang [Releases](https://github.com/Sinh2022/DAW-Bus-Organizer/releases).
- Hướng dẫn sử dụng chi tiết: [User Guide](../../docs/USER_GUIDE.md)
- Chi tiết tương thích từng DAW: [Supported DAWs](../../docs/SUPPORTED_DAWS.md)
- Kiến trúc hệ thống & hướng dẫn build từ mã nguồn: [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
