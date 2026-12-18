# System Architecture

**Porgan v2.2** uses a decoupled three-layer desktop architecture: a **Tauri 2.0 (Rust)** native Windows 11 shell, a **WinUI 3 Fluent Design 2 (React + TypeScript)** UI, and a **Python DAW & Audio DSP Engine** packaged as a headless sidecar (`porgan-engine`).

```mermaid
flowchart LR
    UI["WinUI 3 Fluent UI<br/>(React 19 + TypeScript + Vite)"]
    TAURI["Tauri 2.0 Core (Rust)<br/>Dark Mica • Dialogs • Settings • Drag&Drop"]
    ENGINE["Python Sidecar (porgan-engine)<br/>engine/cli.py JSON-Lines IPC"]
    INSPECT["engine/core/inspector.py<br/>Read-Only Preview & Overrides"]
    DSP["Pure-Python Audio DSP<br/>tempo • key_detect • silence • structure • gainstage"]
    DAWS["9 DAW Format Handlers<br/>engine/daws/*"]

    UI <-->|"Tauri Commands &<br/>engine-progress events"| TAURI
    TAURI <-->|"UTF-8 JSON Request File +<br/>Stdout JSONL (CREATE_NO_WINDOW)"| ENGINE
    ENGINE --> INSPECT
    ENGINE --> DSP
    ENGINE --> DAWS
```

## Layer Breakdown

### 1. Frontend (`apps/desktop/src/`)
- **`styles/winui3.css`**: Implements Windows 11 Dark Fluent Design 2 tokens over a translucent Mica backdrop (`rgba(24, 26, 32, 0.78)`), `Segoe UI Variable` typography, `NavigationView` active pills, `ToggleSwitch`, `Expander`, and slim scrollbars.
- **`components/BusPreviewBoard.tsx`**: Renders the 3-stage workspace (`Import → Bus Preview Board → Export`) with drag-and-drop track reassignment, live search, auto-hiding empty Buses, custom Bus creation (`+ Thêm Bus`), inline Bus renaming/recoloring, and the Song Structure Marker Strip.
- **`settings/` & `i18n/`**: Canonical Settings store (`useSettingsStore.ts`, schema v7 migration, validation, shared `dawCapabilities.ts`) and 36-language localization (`en-US` default, RTL support for `ar-SA`, `he-IL`, `fa-IR`).
- **`components/settings/`**: 11-category Centralized Settings Center with live search, visible save state machine, `SafeNumberInput`, `AdvancedExpander`, Bus keyword editor, DAW compatibility matrix, and sanitized diagnostics export.
- **`components/ConfigModal.tsx`**: Compact Quick Settings shortcut (`Ctrl+,`) reading the canonical Settings state with direct jumps to full Settings categories.
- **`components/GainStageView.tsx` & `GainStagePromptModal.tsx`**: Standalone section-aware Auto Gain-Staging workspace and post-export prompt modal with editable Song Structure Marker timeline and per-segment LUFS/Peak preview table.
- **`components/LogDrawer.tsx`**: Slide-up diagnostic console hidden by default to keep the workspace clean.

### 2. Native Shell (`apps/desktop/src-tauri/src/lib.rs`)
- Enables Windows 11 Dark theme and `Effect::Mica` on startup (`decorations: false`, `transparent: true`).
- Spawns `porgan-engine.exe` asynchronously with `CREATE_NO_WINDOW` (`0x08000000`), passing UTF-8 JSON via a unique temporary request file and streaming `progress` events to the UI.
- Persists user preferences atomically (`settings.json.tmp` → `settings.json` with `settings.json.prev` rollback) in `%APPDATA%\Porgan\settings.json`, plus `check_dir_writable` and `get_app_diagnostics` commands.
- Supports Windows Explorer right-click launch via `get_initial_arg` and one-click DAW launching.

### 3. Python DAW & DSP Engine (`engine/`)
- **`engine/core/classifier.py`**: Regex-based 13-family + custom Bus classifier with `contextvars`-backed `bus_override_scope(...)` and `bus_session_scope(...)` so user overrides and custom Buses apply cleanly across all DAW handlers.
- **`engine/core/inspector.py`**: Fast read-only inspector extracting tracks, tempo, key, time signature, song structure markers, and linked `.wav` paths across all supported DAWs and multitrack folders.
- **`engine/dsp/tempo.py` & `key_detect.py`**: Pure-Python stdlib WAV onset-strength & autocorrelation BPM estimator (`detect_bpm_from_wavs`) and 4096-pt HPCP Key + Camelot detector (`detect_key_from_wavs`).
- **`engine/dsp/silence.py`**: Streaming `RIFF`/`RF64` WAV reader (PCM 16/24/32-bit, Float 32/64-bit, `WAVE_FORMAT_EXTENSIBLE`) + group-aligned, tempo-grid quantized segment solver (`compute_group_aligned_segments`) with anti-gap-bridging and decay-tail protection.
- **`engine/dsp/structure.py`**: Multi-stem bar-synchronous Song Structure detector (`INTRO`, `VERSE`, `PRE`, `CHORUS`, `POST`, `BRIDGE`, `FINAL CHORUS`, `OUTRO`) writing native DAW markers.
- **`engine/dsp/gainstage.py`**: Pure-Python ITU-R BS.1770-4 K-weighted Integrated Loudness (`-18 LUFS`) & Transient Peak (`-8 dBFS`) Auto Gain-Staging with Phrase-First anti-mid-note-slicing protection.
- **`engine/core/multitrack.py`**: Synthesizes clean base projects from bundled templates (`assets/`) and routes them through `engine/daws/*`, with `create_subfolder` and `copy_audio` support.
