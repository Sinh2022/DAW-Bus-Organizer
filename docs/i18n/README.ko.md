<div align="center">

# Porgan

**멀티 DAW 자동 Bus 폴더 정리 · 컬러 동기화 · BPM/Key 감지 · 곡 구조 마커 · Auto Gain-Staging · 그리드 스냅 무음 컷 · 멀티트랙 프로젝트 생성기**

[![Release](https://img.shields.io/badge/Release-v2.2.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/Porgan/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · [日本語](README.ja.md) · **한국어** · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="Porgan v2.2 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 소개

**Porgan**은 믹싱 전 반복적인 트랙 정리, 그룹 라우팅, 색상 통일, 무음 구간 편집 및 게인 스테이징 작업을 자동화하는 Windows 데스크톱 앱입니다. 기존 DAW 프로젝트 파일이나 멀티트랙 WAV 폴더를 끌어다 놓으면 **Bus Preview Board**에서 분류 결과를 바로 확인·수정한 뒤 몇 초 만에 정리된 프로젝트를 내보낼 수 있습니다.

### 주요 기능

- **인터랙티브 Bus Preview Board & 커스텀 Bus 관리**: 내보내기 전 트랙별 Bus 배치를 미리 확인하고 드래그 앤 드롭으로 변경할 수 있으며, 빈 Bus 자동 숨김, 커스텀 Bus 추가(`+ Thêm Bus`), 이름·색상 실시간 편집을 지원합니다.
- **13개 표준 악기 Bus (빈 그룹 자동 제외)**: `DRUM`, `PERCUSSION`, `BASS`, `GUITAR`, `KEY`, `SYNTH`, `STRINGS`, `BRASS`, `WOODWINDS`, `CHOIR`, `WORLD`, `FX`, `VOCAL` 폴더 생성, 그룹 채널 라우팅 및 트랙·클립 색상 동기화.
- **자동 BPM & 키(Camelot) 측정**: 순수 Python DSP(`engine/dsp/tempo.py`, `key_detect.py`)로 WAV 스템의 템포와 키를 분석하고 기본 템포(`120.0` / `130.0` BPM) 프로젝트를 자동 업데이트합니다.
- **멀티스템 곡 구조 감지 & DAW 네이티브 마커**: `INTRO`, `VERSE`, `PRE`, `CHORUS`, `POST`, `BRIDGE`, `FINAL CHORUS`, `OUTRO` 섹션을 마디 그리드에 맞춰 감지하고 각 DAW의 마커 트랙에 기록합니다.
- **8마디 단위 Auto Gain-Staging (`-18 LUFS` / `-8 dBFS Peak`)**: ITU-R BS.1770-4 라우드니스 계측과 **Phrase-Safe** 지속음 보호 기능으로 안전한 클립 게인을 자동 설정합니다.
- **그룹 정렬 & 템포 그리드 스냅 무음 컷**: 같은 Bus 내 악기들의 컷 시작/끝 지점을 맞추고 그리드(`1 Bar`, `1/2 Bar`, `1 Beat`, `1/2 Beat`)에 스냅하며 DAW 네이티브 Fade In/Out을 생성합니다.
- **멀티트랙 WAV → 8개 DAW 프로젝트 생성**: 저장 폴더 지정, 프로젝트 하위 폴더 자동 생성, `Audio/` 폴더로 WAV 복사 옵션을 제공합니다.

---

## 프로젝트 구조

| 디렉터리 | 설명 및 주요 파일 |
| :--- | :--- |
| [`.github/`](../../.github/) | GitHub 저장소 설정, Dependabot 규칙, 이슈 템플릿 및 CI 워크플로 |
| [`.github/ISSUE_TEMPLATE/`](../../.github/ISSUE_TEMPLATE/) | 버그 리포트(`bug_report.md`) 및 기능 제안(`feature_request.md`) 템플릿 |
| [`.github/workflows/`](../../.github/workflows/) | CodeQL 보안 분석 등 GitHub Actions 워크플로 |
| [`apps/`](../../apps/) | 사용자 데스크톱 애플리케이션 루트 디렉터리 |
| [`apps/desktop/`](../../apps/desktop/) | Tauri 2.0 + WinUI 3 Fluent Design 2 Windows 데스크톱 워크스페이스 |
| [`apps/desktop/src/`](../../apps/desktop/src/) | React 19 + TypeScript 프런트엔드 진입점(`App.tsx`, `busCatalog.ts`, `types.ts`, `main.tsx`) |
| [`apps/desktop/src/components/`](../../apps/desktop/src/components/) | UI 컴포넌트 모듈(`BusPreviewBoard`, `ConfigModal`, `GainStageView`, `Sidebar` 등) |
| [`apps/desktop/src/styles/`](../../apps/desktop/src/styles/) | Windows 11 Dark Mica & Fluent Design 2 스타일시트(`winui3.css`) |
| [`apps/desktop/src-tauri/`](../../apps/desktop/src-tauri/) | Rust / Tauri 2.0 네이티브 셸 크레이트(`Cargo.toml`, `tauri.conf.json`) |
| [`apps/desktop/src-tauri/src/`](../../apps/desktop/src-tauri/src/) | Rust 백엔드(`lib.rs`, `main.rs`): Mica 효과, 사이드카 실행, 설정 저장 및 DAW 실행 IPC |
| [`apps/desktop/src-tauri/capabilities/`](../../apps/desktop/src-tauri/capabilities/) | Tauri 2.0 보안 권한 정의(`default.json`) |
| [`apps/desktop/src-tauri/icons/`](../../apps/desktop/src-tauri/icons/) | Windows EXE, 작업 표시줄 및 NSIS 설치 프로그램용 다중 해상도 아이콘 |
| [`assets/`](../../assets/) | Nuendo/Cubase 및 FL Studio 기본 템플릿과 앱 아이콘 |
| [`docs/`](../../docs/) | 아키텍처, 빌드 가이드, 사용자 매뉴얼, DAW 지원 매트릭스 및 번역 문서 |
| [`docs/i18n/`](../../docs/i18n/) | 다국어 README(Tiếng Việt, 日本語, 한국어, 简体中文) |
| [`docs/images/`](../../docs/images/) | 문서에 포함된 UI 미리보기 스크린샷 |
| [`engine/`](../../engine/) | Python DAW & 오디오 DSP 엔진(`cli.py` JSON-Lines 사이드카, `legacy_gui.py`) |
| [`engine/core/`](../../engine/core/) | 13개 Bus 분류기(`classifier.py`), 디스패처, 프로젝트 인스펙터, 멀티트랙 생성기 |
| [`engine/daws/`](../../engine/daws/) | 9개 DAW 포맷 네이티브 파서/라이터 모듈 |
| [`engine/dsp/`](../../engine/dsp/) | 순수 Python DSP(BPM, Key, 무음 컷, 곡 구조 마커, Auto Gain-Staging) |
| [`installer/`](../../installer/) | 레거시 WinForms 설치 프로그램, 아이콘 생성기 및 템플릿 빌더 |
| [`scripts/`](../../scripts/) | 사이드카 및 NSIS 설치 파일 빌드용 PowerShell 스크립트 |
| [`tests/`](../../tests/) | E2E 자동화 테스트 스위트(`test_all.py` — 18개 테스트 그룹) |

---

## 지원 DAW

Nuendo (`.npr`), Cubase (`.cpr`), FL Studio 25 (`.flp`), Studio One / Bitwig (`.dawproject`), Ableton Live (`.als`), REAPER (`.rpp`), Tracktion Waveform (`.tracktionedit`), Ardour / Mixbus (`.ardour`), Pro Tools (`.txt` 세션 분석 / PTSL 안내).

## 빠른 시작 & 문서

- [Releases](https://github.com/Sinh2022/Porgan/releases)에서 **`Porgan_2.2.0_x64-setup.exe`**를 다운로드해 설치하세요.
- 상세 문서: [User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
