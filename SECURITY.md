# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `2.0.x` (Tauri 2.0 + WinUI 3 + Python Sidecar) | ✅ Supported |
| `1.0.x` (Legacy Tkinter GUI) | ❌ Unsupported |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them privately using GitHub Private Vulnerability Reporting:
- 👉 **[Report a Vulnerability Privately](https://github.com/Sinh2022/DAW-Bus-Organizer/security/advisories/new)**

### What to Include
- Affected version (`v2.0.0`, commit SHA, or installer filename)
- Component involved (e.g. `.npr`/`.cpr`/`.flp`/`.als`/`.dawproject` parser, `engine_cli.py`, or Tauri IPC)
- Reproduction steps or a minimal proof-of-concept file

### Response Timeline
- **Initial acknowledgement**: within **72 hours**
- **Fix / Security Advisory target**: within **14 days** for confirmed vulnerabilities

## Security Scope Notes
- **Local-only processing**: DAW Bus Organizer runs 100% locally on your machine with no telemetry or cloud uploads.
- **File safety**: By default, organizing existing DAW projects writes a separate `<Name>_Organized.<ext>` file and creates a `.bak` backup when overwrite mode is enabled.
