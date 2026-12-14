<div align="center">

# DAW Bus Organizer

**Automated Multi-DAW Bus Folder Organizer, Color Sync, BPM Detector, Grid-Snapped Silence Cutter & Multitrack Project Creator**

[![Release](https://img.shields.io/badge/Release-v2.0.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![Python](https://img.shields.io/badge/Engine-Python%203-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](LICENSE)

**English** · [Tiếng Việt](docs/i18n/README.vi.md) · [日本語](docs/i18n/README.ja.md) · [한국어](docs/i18n/README.ko.md) · [简体中文](docs/i18n/README.zh-CN.md)

<br />

<img src="docs/images/app-v2-preview.png" alt="DAW Bus Organizer v2.0 — WinUI 3 Fluent Design + Tauri 2.0 Mica UI" width="880" />

</div>

---

## Overview

**DAW Bus Organizer** eliminates repetitive mixing prep across major DAWs. Drop an existing DAW project file **or** a folder of raw multitrack `.wav` stems, preview and fine-tune track assignments on the interactive **Bus Preview Board**, and export a cleanly organized, color-synced, tempo-detected, silence-trimmed session in seconds.

### Key Highlights

- **Interactive Bus Preview Board & Per-Track Overrides** — Inspect every track grouped by Bus before exporting, filter by name, or reassign any misclassified track in one click (or enable **Quick 1-Click Mode** for instant drag-and-drop processing).
- **6 Standardized Mixing Buses + Vocal** — Automatically groups tracks into Folder Tracks, creates Group/Bus Channels, routes outputs, and syncs child track & clip colors.
- **Auto-BPM Detection & Tempo Sync** — Pure-Python DSP (`audio_tempo.py`) detects song tempo from WAV stems and updates DAW projects still at factory default tempo (`120.0` / `130.0` BPM).
- **Group-Aligned, Tempo-Grid Snapped Silence Cutter** — Trims silent regions (`audio_silence.py`), aligns cut IN/OUT boundaries across instruments in the same Bus (so drum kit elements or layered guitars stay visually aligned), snaps cuts to musical grid (`1 Bar`, `1/2 Bar`, `1 Beat`, `1/2 Beat`), and writes **native DAW Fade-In / Fade-Out** curves.
- **Multitrack → New DAW Project Creator** — Build brand-new organized projects from raw `.wav` stems across **8 DAW formats** simultaneously, with a dedicated **Output Folder picker**, optional **Project Subfolder**, and **Copy WAVs to `Audio/`** self-contained export.
- **Native Windows 11 Desktop Experience** — Built on **Tauri 2.0** (Rust + WebView2 + native Dark Mica) and **WinUI 3 Fluent Design 2** with persistent settings and Recent Projects history.

---

## Standardized Bus Architecture & Colors

| Bus Group | Color | Example Track Keywords |
| :--- | :--- | :--- |
| **DRUM BUS** | `#E87A24` (Orange) | `Kick`, `Snare`, `Hihat`, `Toms`, `OH`, `Room`, `Cymbal`, `Perc`, `Drum Reverb` |
| **BASS BUS** | `#2E9E6B` (Green) | `Bass`, `Sub`, `808`, `Contrabass`, `Upright` |
| **GUITAR BUS** | `#3B82F6` (Blue) | `Guitar`, `AG`, `Clean`, `Crunch`, `Dist G`, `Lead`, `Strum`, `Riff` |
| **KEY BUS** | `#8B5CF6` (Purple) | `Piano`, `EP`, `Rhodes`, `Synth`, `Pad`, `Organ`, `Bell`, `Pluck`, `Arp` |
| **STRINGS BUS** | `#EC4899` (Pink) | `Strings`, `Violin`, `Viola`, `Cello`, `Brass`, `Horn`, `Choir`, `Orch` |
| **FX BUS** | `#14B8A6` (Teal) | `Riser`, `Sweep`, `Impact`, `FX`, and unmatched auxiliary tracks |
| **VOCAL** *(Top-Level / Optional `VOCAL BUS`)* | `#EF4444` (Red) | `Vocal`, `Vox`, `BGV`, `Harmony`, `Adlib`, `Double`, `Rap` |

---

## Supported DAWs

| DAW / Format | Organize Existing | Create from WAV | Group Routing | Color Sync | Auto BPM | Native Silence + Fades |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Nuendo** (`.npr`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Cubase** (`.cpr`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **FL Studio 25** (`.flp`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Studio One / Bitwig** (`.dawproject`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Ableton Live** (`.als`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **REAPER** (`.rpp`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Tracktion Waveform** (`.tracktionedit`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Ardour / Mixbus** (`.ardour`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Pro Tools** (`.txt` / PTSL) | Analyze + PTSL | — | Report | — | — | — |

> See [docs/SUPPORTED_DAWS.md](docs/SUPPORTED_DAWS.md) for format-specific details and Studio One `.song` / Pro Tools `.ptx` guidance.

---

## Quick Start

### Option 1 — Windows Installer (Recommended)
1. Download **`DAWBusOrganizer_2.0.0_x64-setup.exe`** from the [Releases](https://github.com/Sinh2022/DAW-Bus-Organizer/releases) page.
2. Run the installer (Windows 10/11 x64, no admin rights required).
3. Launch **DAW Bus Organizer** and drag-and-drop any DAW project file or multitrack `.wav` folder.

### Option 2 — Build from Source
See [docs/BUILDING.md](docs/BUILDING.md) for full instructions (Python 3.11+, Node.js, Rust, Tauri CLI).

### Option 3 — Headless CLI
```powershell
# Organize an existing DAW project
python app.py --cli "C:\Path\To\Project.npr" --grid-snap bar

# Create organized Nuendo + FL Studio projects from multitrack WAVs
python app.py --create-from "C:\Path\To\Audio" --target-daw nuendo,flstudio --out-dir "C:\Projects" --create-subfolder --copy-audio
```

---

## Documentation

- [User Guide](docs/USER_GUIDE.md) — Mode 1, Mode 2, Bus Preview Board, Silence Presets & CLI
- [Supported DAWs Matrix](docs/SUPPORTED_DAWS.md) — Capabilities & notes per DAW format
- [System Architecture](docs/ARCHITECTURE.md) — Tauri 2.0, WinUI 3 UI, JSONL Sidecar & DSP Engine
- [Building from Source](docs/BUILDING.md) — Toolchain setup, PyInstaller sidecar & NSIS bundle
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [License (MIT)](LICENSE)
