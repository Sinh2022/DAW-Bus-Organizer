# User Guide

## 1. Mode 1 — Organize an Existing DAW Project

1. Open **DAW Bus Organizer** (defaults to **Sắp xếp Project**).
2. Drag and drop a DAW project file (`.npr`, `.cpr`, `.flp`, `.dawproject`, `.als`, `.rpp`, `.tracktionedit`, `.ardour`, or `.txt`) anywhere onto the window — or click **Chọn file Project...**.
3. **Review on the Bus Preview Board**:
   - Tracks are automatically grouped into `DRUM BUS`, `BASS BUS`, `GUITAR BUS`, `KEY BUS`, `STRINGS BUS`, `FX BUS`, and `VOCAL (Top-Level)` (or `VOCAL BUS` if enabled).
   - Use the **search bar** to find a track, or click the dropdown next to any track to move it to a different Bus before exporting.
   - If the project is still at factory default tempo (`120.0` BPM, or `130.0` BPM for FL Studio) and linked `.wav` files are found, the app automatically detects the real BPM.
4. Click **Xuất Project đã sắp xếp** at the bottom right.
   - By default, a safe `<Name>_Organized.<ext>` file is created alongside the original.
   - Enable **Ghi đè file gốc (.bak)** in the Inspector if you prefer in-place replacement (automatically creates a `.bak` backup first).

> **Tip — Quick 1-Click Mode**: Toggle **Chạy nhanh 1-click** in the top-right Inspector if you want dropped files to organize and export immediately without stopping at the Bus Preview Board.

---

## 2. Mode 2 — Create New DAW Projects from Multitrack WAVs

1. Switch to **Tạo từ Multitrack** in the left sidebar (or drop a folder of `.wav` files directly onto the window).
2. Review the detected tracks and BPM on the **Bus Preview Board**.
3. Configure the output target:
   - **Tên Project**: Name used for the generated project files and optional subfolder.
   - **Thư mục lưu Project mới**: Defaults to `Documents\DAWBusOrganizer Projects` so raw audio folders stay untouched.
   - **Tạo thư mục con theo tên Project**: Places outputs inside `<OutputDir>\<ProjectName>\`.
   - **Copy file WAV vào thư mục Audio/ mới**: Copies all stems into `<OutputDir>\<ProjectName>\Audio\` and links every generated DAW project to those copied stems.
   - **DAW đích cần xuất**: Select any combination of the 8 DAW formats (`Nuendo`, `Cubase`, `FL Studio`, `DAWproject`, `REAPER`, `Ableton`, `Waveform`, `Ardour`).
4. Click **Tạo Project & Sắp xếp**.

---

## 3. Silence Cut, Group Alignment & Tempo Grid Snapping

When **Cắt im lặng & Fade** is enabled in the Inspector:

- **3 One-Click Presets**:
  - **Tự nhiên** (`-65 dB`, `5.0s` min silence, `20/40 ms` fades, `4.5s` align window, `1 Bar` grid)
  - **Tiêu chuẩn** (`-60 dB`, `4.0s` min silence, `15/30 ms` fades, `4.0s` align window, `1 Bar` grid)
  - **Gọn gàng** (`-54 dB`, `2.0s` min silence, `10/20 ms` fades, `2.5s` align window, `1/2 Bar` grid)
- **Group Alignment**: Instruments inside the same Bus (e.g., `Kick`, `Snare`, `Hihat` in `DRUM BUS`) align their segment IN and OUT timestamps within the align window (`6.5s` effective window for `DRUM BUS`) so layered parts start and end cleanly together.
- **Tempo Grid Snapping**: Segment IN points snap backward (`floor`) and OUT points snap forward (`ceil`) to the chosen musical division (`1 Bar`, `1/2 Bar`, `1 Beat`, `1/2 Beat`) at the resolved BPM and time signature, then native DAW **Fade-In / Fade-Out** curves are applied.
- Click **Thông số nâng cao** to customize exact `dB`, minimum silence duration, fade durations, or align window values.

---

## 4. Headless CLI & Sidecar

```powershell
# Legacy GUI/CLI entrypoint
python app.py --cli "C:\Path\To\Song.npr" --grid-snap bar
python app.py --create-from "C:\Path\To\Audio" --target-daw nuendo,flstudio --out-dir "C:\Projects" --create-subfolder --copy-audio

# JSON-Lines sidecar entrypoint
python engine_cli.py default-paths
python engine_cli.py inspect-project --request req.json
```
