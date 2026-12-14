<div align="center">

# DAW Bus Organizer

**멀티 DAW 자동 Bus 폴더 정리 · 트랙/클립 컬러 동기화 · BPM 자동 감지 · 그리드 스냅 무음 컷 · 멀티트랙 프로젝트 생성기**

[![Release](https://img.shields.io/badge/Release-v2.0.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · [日本語](README.ja.md) · **한국어** · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="DAW Bus Organizer v2.0 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 소개

**DAW Bus Organizer**는 믹싱 전 반복적인 트랙 정리, 그룹 라우팅, 색상 통일, 무음 구간 편집 작업을 자동화하는 Windows 데스크톱 앱입니다. 기존 DAW 프로젝트 파일이나 멀티트랙 WAV 폴더를 끌어다 놓으면 **Bus Preview Board**에서 분류 결과를 바로 확인·수정한 뒤 몇 초 만에 정리된 프로젝트를 내보낼 수 있습니다.

### 주요 기능

- **인터랙티브 Bus Preview Board**: 내보내기 전 트랙별 Bus 배치를 미리 확인하고, 검색하거나 한 번의 클릭으로 다른 Bus로 이동할 수 있습니다(**Quick 1-click** 즉시 실행 모드 지원).
- **6개 표준 Bus + Vocal**: `DRUM BUS`, `BASS BUS`, `GUITAR BUS`, `KEY BUS`, `STRINGS BUS`, `FX BUS`(선택 `VOCAL BUS`) 폴더 생성, 그룹 채널 라우팅 및 하위 트랙·클립 색상 동기화.
- **자동 BPM 측정**: WAV 스템에서 템포를 분석해 기본 템포(`120.0` / `130.0` BPM) 상태인 프로젝트를 자동으로 업데이트합니다.
- **그룹 정렬 & 템포 그리드 스냅 무음 컷**: 같은 Bus 내 악기들의 컷 시작/끝 지점을 맞추고 마디/박자 그리드(`1 Bar`, `1/2 Bar`, `1 Beat`, `1/2 Beat`)에 스냅하며 DAW 네이티브 Fade In/Out을 생성합니다.
- **멀티트랙 WAV → 8개 DAW 프로젝트 생성**: 저장 폴더 지정, 프로젝트 하위 폴더 자동 생성, `Audio/` 폴더로 WAV 복사 옵션을 제공합니다.
- **Windows 11 네이티브 UI**: **Tauri 2.0 (Dark Mica)** + **WinUI 3 Fluent Design 2** 기반으로 설정과 최근 프로젝트 기록을 자동 저장합니다.

---

## 지원 DAW

Nuendo (`.npr`), Cubase (`.cpr`), FL Studio 25 (`.flp`), Studio One / Bitwig (`.dawproject`), Ableton Live (`.als`), REAPER (`.rpp`), Tracktion Waveform (`.tracktionedit`), Ardour / Mixbus (`.ardour`), Pro Tools (`.txt` 세션 분석 / PTSL 안내).

## 빠른 시작 & 문서

- [Releases](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)에서 **`DAWBusOrganizer_2.0.0_x64-setup.exe`**를 다운로드해 설치하세요.
- 상세 문서: [User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
