# User Guide

## 1. Mode 1 — Organize an Existing DAW Project

1. Open **Porgan** (defaults to **Sắp xếp Project**).
2. Drag and drop a DAW project file (`.npr`, `.cpr`, `.flp`, `.dawproject`, `.als`, `.rpp`, `.tracktionedit`, `.ardour`, or `.txt`) anywhere onto the window — or click **Chọn file Project...**.
3. **Review on the Bus Preview Board**:
   - Tracks are automatically grouped into 13 instrument Buses (`DRUM`, `PERCUSSION`, `BASS`, `GUITAR`, `KEY`, `SYNTH`, `STRINGS`, `BRASS`, `WOODWINDS`, `CHOIR`, `WORLD`, `FX`, `VOCAL`), with empty Buses automatically hidden.
   - Use the **search bar** to find a track, drag-and-drop or use the quick-pick menu to move tracks between Buses, or click **`+ Thêm Bus`** to create custom Buses with custom names and colors.
   - If the project is still at factory default tempo (`120.0` BPM, or `130.0` BPM for FL Studio) and linked `.wav` files are found, Porgan automatically detects the real BPM and Key (Camelot).
   - Enable **Marker cấu trúc** to detect song sections (`INTRO`, `VERSE`, `PRE`, `CHORUS`, `POST`, `BRIDGE`, `FINAL CHORUS`, `OUTRO`) and write native DAW markers.
4. Click **Xuất Project đã sắp xếp** at the bottom right.
   - By default, a safe `<Name>_Organized.<ext>` file is created alongside the original.
   - Enable **Ghi đè file gốc (.bak)** in **`Cấu hình`** (`Ctrl+,`) if you prefer in-place replacement (automatically creates a `.bak` backup first).

> **Tip — Quick 1-Click Mode**: Toggle **Chạy nhanh 1-click** in **`Cấu hình → Bus & Luồng chạy`** if you want dropped files to organize and export immediately without stopping at the Bus Preview Board.

---

## 2. Mode 2 — Create New DAW Projects from Multitrack WAVs

1. Switch to **Tạo từ Multitrack** in the left sidebar (or drop a folder of `.wav` files directly onto the window).
2. Review the detected tracks and BPM on the **Bus Preview Board**.
3. Configure the output target:
   - **Tên Project**: Name used for the generated project files and optional subfolder.
   - **Thư mục lưu Project mới**: Defaults to `Documents\Porgan Projects` so raw audio folders stay untouched.
   - **Tạo thư mục con theo tên Project**: Places outputs inside `<OutputDir>\<ProjectName>\`.
   - **Copy file WAV vào thư mục Audio/ mới**: Copies all stems into `<OutputDir>\<ProjectName>\Audio\` and links every generated DAW project to those copied stems.
   - **DAW đích cần xuất**: Select any combination of the 8 DAW formats (`Nuendo`, `Cubase`, `FL Studio`, `DAWproject`, `REAPER`, `Ableton`, `Waveform`, `Ardour`).
4. Click **Tạo Project & Sắp xếp**.

---

## 3. Silence Cut, Group Alignment & Tempo Grid Snapping

When **Cắt im lặng & Fade** is enabled in **`Cấu hình → Tempo & Cắt im lặng`** (`Ctrl+,`):

- **3 One-Click Presets**:
  - **Tự nhiên** (`-65 dB`, `5.0s` min silence, `20/40 ms` fades, `4.5s` align window, `1 Bar` grid)
  - **Tiêu chuẩn** (`-60 dB`, `4.0s` min silence, `15/30 ms` fades, `4.0s` align window, `1 Bar` grid)
  - **Gọn gàng** (`-54 dB`, `2.0s` min silence, `10/20 ms` fades, `2.5s` align window, `1/2 Bar` grid)
- **Group Alignment**: Instruments inside the same Bus (e.g., `Kick`, `Snare`, `Hihat` in `DRUM BUS`) align their segment IN and OUT timestamps within the align window (`6.5s` effective window for `DRUM BUS`) so layered parts start and end cleanly together.
- **Tempo Grid Snapping**: Segment IN points snap backward (`floor`) and OUT points snap forward (`ceil`) to the chosen musical division (`1 Bar`, `1/2 Bar`, `1 Beat`, `1/2 Beat`) at the resolved BPM and time signature, then native DAW **Fade-In / Fade-Out** curves are applied.
- Click **Thông số nâng cao** to customize exact `dB`, minimum silence duration, fade durations, or align window values.

---

## 4. Section-Aware Auto Gain-Staging (`-18 LUFS` / `-8 dBFS Peak`)

After creating or organizing a project, Porgan can prompt you to run **Auto Gain-Staging** — or you can open the **`Gain-Staging`** tab in the left sidebar at any time to load an existing DAW project:
- Measures ITU-R BS.1770-4 K-weighted Integrated Loudness (`0 VU = -18.0 dBFS`) on tonal/melodic tracks and `-8.0 dBFS` Peak on transient Drum/Percussion tracks inside pattern-aligned 8-bar windows.
- Protects sustained notes and phrases using **Phrase-First** boundary shifting (`±1.5 bar`) and anti-mid-note-slicing guards, writing native DAW Clip Gain directly to the project.

---

## 5. Headless CLI & Sidecar

```powershell
# Legacy GUI/CLI entrypoint
python -m engine.legacy_gui --cli "C:\Path\To\Song.npr" --grid-snap bar
python -m engine.legacy_gui --create-from "C:\Path\To\Audio" --target-daw nuendo,flstudio --out-dir "C:\Projects" --create-subfolder --copy-audio

# JSON-Lines sidecar entrypoint
python -m engine.cli default-paths
python -m engine.cli inspect-project --request req.json
```
