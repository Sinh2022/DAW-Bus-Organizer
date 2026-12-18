# Building from Source

## Prerequisites (Windows 10/11 x64)

- **Python** `3.11+` (tested on `3.15.2`) with `pip install pyinstaller`
- **Node.js** `20+` (with `npm`)
- **Rust** (`stable-x86_64-pc-windows-msvc` via `rustup`)
- **Microsoft Visual Studio Build Tools** (MSVC x64 C++ linker)
- **Microsoft Edge WebView2 Runtime** (pre-installed on Windows 11)

---

## 1. Run Automated Tests

```powershell
python tests/test_all.py
```

All 19 test groups (BPM & Key detection, Nuendo/Cubase, DAWproject, Ableton, REAPER, Waveform, Ardour, FL Studio 25 + Edlan demo, 8-DAW multitrack creation + `copy_audio`, Studio One `.song`, GitHub Reporter, Bus Overrides, 13-family Taxonomy & Custom Buses, Song Structure, Auto Gain-Staging, Nuendo binary clip-gain/markers, Multi-DAW markers/gain-staging, and Phrase-First cymbal/overhang safety) should pass with `ALL 19 TESTS PASSED!`.

---

## 2. Build the Python Sidecar (`porgan-engine`)

Use the helper script from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-engine.ps1
```

This compiles `engine/cli.py` into `apps/desktop/src-tauri/binaries/porgan-engine-x86_64-pc-windows-msvc.exe` and smoke-tests `default-paths`.

---

## 3. Build the Tauri 2.0 App & NSIS Installer

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-desktop.ps1
```

Or manually inside `apps/desktop/`:

```powershell
cd apps/desktop
npm install
npm run build
npx tauri build
```

> **Note**: If `cargo` cannot find `link.exe`, `scripts/build-desktop.ps1` automatically initializes Visual Studio Build Tools (`vcvars64.bat`) if installed.

Outputs:
- **Release Binary**: `apps/desktop/src-tauri/target/release/Porgan.exe` (alongside `porgan-engine.exe`)
- **NSIS Windows Setup**: `apps/desktop/src-tauri/target/release/bundle/nsis/Porgan_2.2.0_x64-setup.exe`
