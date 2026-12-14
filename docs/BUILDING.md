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

All 11 test groups (BPM detection, Nuendo/Cubase, DAWproject, Ableton, REAPER, Waveform, Ardour, FL Studio 25 + Edlan demo, 8-DAW multitrack creation + `copy_audio`, Studio One/Pro Tools, and Bus Overrides + Project Inspector) should pass with `ALL EXPANDED TESTS PASSED!`.

---

## 2. Build the Python Sidecar (`daw-engine`)

```powershell
New-Item -ItemType Directory -Force -Path "ui-tauri\src-tauri\binaries" | Out-Null
python -m PyInstaller --noconfirm --onefile --console `
  --name daw-engine-x86_64-pc-windows-msvc `
  --add-data "assets;assets" `
  --distpath "ui-tauri\src-tauri\binaries" `
  engine_cli.py
```

Verify the sidecar works:

```powershell
.\ui-tauri\src-tauri\binaries\daw-engine-x86_64-pc-windows-msvc.exe default-paths
```

---

## 3. Build the Tauri 2.0 App & NSIS Installer

```powershell
cd ui-tauri
npm install
npm run build
npx tauri build
```

> **Note**: If `cargo` cannot find `link.exe`, run `npx tauri build` inside a Visual Studio Developer Command Prompt (`vcvars64.bat`) with `%USERPROFILE%\.cargo\bin` on `PATH`.

Outputs:
- **Release Binary**: `ui-tauri\src-tauri\target\release\daw-bus-organizer.exe` (alongside `daw-engine.exe`)
- **NSIS Windows Setup**: `ui-tauri\src-tauri\target\release\bundle\nsis\DAW Bus Organizer_2.0.0_x64-setup.exe`
