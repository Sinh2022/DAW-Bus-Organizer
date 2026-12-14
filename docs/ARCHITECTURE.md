# System Architecture

**DAW Bus Organizer v2.0** uses a decoupled three-layer desktop architecture: a **Tauri 2.0 (Rust)** native Windows 11 shell, a **WinUI 3 Fluent Design 2 (React + TypeScript)** UI, and a **Python DAW & Audio DSP Engine** packaged as a headless sidecar (`daw-engine`).

```mermaid
flowchart LR
    UI["WinUI 3 Fluent UI<br/>(React + TypeScript + Vite)"]
    TAURI["Tauri 2.0 Core (Rust)<br/>Dark Mica • Dialogs • Settings • Drag&Drop"]
    ENGINE["Python Sidecar (daw-engine)<br/>engine_cli.py JSON-Lines IPC"]
    INSPECT["project_inspector.py<br/>Read-Only Preview & Overrides"]
    DSP["Pure-Python Audio DSP<br/>audio_tempo.py • audio_silence.py"]
    DAWS["8 DAW Format Handlers<br/>Nuendo • FL • Ableton • REAPER<br/>DAWproject • Waveform • Ardour"]

    UI <-->|"Tauri Commands &<br/>engine-progress events"| TAURI
    TAURI <-->|"UTF-8 JSON Request File +<br/>Stdout JSONL (CREATE_NO_WINDOW)"| ENGINE
    ENGINE --> INSPECT
    ENGINE --> DSP
    ENGINE --> DAWS
```

## Layer Breakdown

### 1. Frontend (`ui-tauri/src/`)
- **`styles/winui3.css`**: Implements Windows 11 Dark Fluent Design 2 tokens over a translucent Mica backdrop (`rgba(24, 26, 32, 0.78)`), `Segoe UI Variable` typography, `NavigationView` active pills, `ToggleSwitch`, `Expander`, and slim scrollbars.
- **`components/BusPreviewBoard.tsx`**: Renders interactive DAW-colored Bus cards with real-time search and per-track Bus override dropdowns.
- **`components/InspectorPanel.tsx`**: Hosts Quick 1-click mode, Tempo/Grid settings, 3 Silence presets, collapsible Advanced parameters, and Bus/Color switches.
- **`components/LogDrawer.tsx`**: Slide-up diagnostic console hidden by default to keep the workspace clean.

### 2. Native Shell (`ui-tauri/src-tauri/src/lib.rs`)
- Enables Windows 11 Dark theme and `Effect::Mica` on startup (`decorations: false`, `transparent: true`).
- Spawns `daw-engine.exe` asynchronously with `CREATE_NO_WINDOW` (`0x08000000`), passing UTF-8 JSON via a unique temporary request file and streaming `progress` events to the UI.
- Persists user preferences and Recent Projects in `%APPDATA%\DAWBusOrganizer\settings.json`.
- Supports Windows Explorer right-click launch via `get_initial_arg`.

### 3. Python DAW & DSP Engine (Root `*.py`)
- **`classifier.py`**: Regex-based 6-Bus + Vocal classifier with `contextvars`-backed `bus_override_scope(...)` so user overrides from the Bus Preview Board apply cleanly across all DAW handlers.
- **`project_inspector.py`**: Fast read-only inspector extracting tracks, tempo, time signature, and linked `.wav` paths across all supported DAWs and multitrack folders.
- **`audio_tempo.py`**: Pure-Python stdlib WAV onset-strength & autocorrelation BPM estimator (`detect_bpm_from_wavs`).
- **`audio_silence.py`**: Streaming `RIFF`/`RF64` WAV reader (PCM 16/24/32-bit, Float 32/64-bit, `WAVE_FORMAT_EXTENSIBLE`) + group-aligned, tempo-grid quantized segment solver (`compute_group_aligned_segments`).
- **`multitrack_creator.py`**: Synthesizes clean base projects from bundled templates (`assets/`) and routes them through the DAW organizers, with `create_subfolder` and `copy_audio` support.
