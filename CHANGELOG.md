# Changelog

All notable changes to **DAW Bus Organizer** are documented in this file.

## [2.0.0] - 2026-12-14

### Added
- **Tauri 2.0 + WinUI 3 Fluent Design 2 Desktop App**:
  - Native Windows 11 Dark Mica backdrop, custom frameless titlebar, and Fluent `NavigationView` sidebar (`Sắp xếp Project`, `Tạo từ Multitrack`, `Gần đây`, `Cài đặt & Pro Tools`).
  - **Interactive Bus Preview Board**: Inspect all tracks grouped by Bus with DAW color stripes, search/filter, and reassign individual tracks to any Bus before exporting (`bus_override_scope`).
  - **Quick 1-Click Toggle**: Choose between reviewing the Bus Preview Board or immediately running organization on drag-and-drop.
  - **Multitrack Output Controls**: Dedicated Output Folder picker (defaulting to `Documents\DAWBusOrganizer Projects`), `Create Project Subfolder`, and `Copy WAVs into Audio/` option with live destination preview.
  - **Silence Cut Presets & Advanced Expander**: 3 one-click presets (*Natural*, *Standard*, *Tight*) plus collapsible advanced numeric controls.
  - **Persistent Settings & Recent Projects**: Automatically saved to `%APPDATA%\DAWBusOrganizer\settings.json`.
  - **Collapsible Log Drawer & Real-Time Step Progress**: Keeps the main workspace clean while preserving full diagnostic output on demand.
- **Headless Sidecar & Inspector**:
  - Added `project_inspector.py` for fast read-only project/WAV inspection across all supported DAWs.
  - Added `engine_cli.py` UTF-8 JSON-Lines sidecar (`daw-engine`) with real-time progress events.
- **Native Windows NSIS Installer**: Bundled via `tauri build` (`DAWBusOrganizer_2.0.0_x64-setup.exe`).

### Fixed
- Fixed Nuendo/Cubase `MRoot` track table pointer synchronization when `SilenceConfig(enabled=False)` and the first audio track remains first (`daw_cubase_nuendo.py`).
- Cross-DAW audit fixes across FL Studio 25, Ableton Live, REAPER, DAWproject, Waveform, and Ardour (unnamed track fallback from audio clip filenames, duplicate-name safety, depth-aware REAPER block parsing).

---

## [1.0.0] - 2026-12-14

### Added
- **Automated 6-Bus + Vocal Organization**: Classifies tracks into `DRUM BUS`, `BASS BUS`, `GUITAR BUS`, `KEY BUS`, `STRINGS BUS`, `FX BUS`, and optional `VOCAL BUS` (top-level `VOCAL` by default), with Group Channel routing and child track/clip color synchronization.
- **Pure-Python Tempo Detection**: Auto-detects BPM from WAV multitrack stems and updates DAW projects still at factory default tempo (`120.0` / `130.0` BPM).
- **Group-Aligned, Tempo-Grid Snapped Silence Cutter**: Splits silent regions, aligns cut IN/OUT points across instruments in the same Bus, snaps boundaries to `bar` / `half_bar` / `beat` / `half_beat`, and writes native DAW Fade-In / Fade-Out curves.
- **8-DAW Multitrack Project Creator**: Generates ready-to-mix projects from raw WAV stems for Nuendo (`.npr`), Cubase (`.cpr`), FL Studio (`.flp`), Studio One / Bitwig (`.dawproject`), REAPER (`.rpp`), Ableton Live (`.als`), Tracktion Waveform (`.tracktionedit`), and Ardour / Mixbus (`.ardour`).
