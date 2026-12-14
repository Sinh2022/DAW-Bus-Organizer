<div align="center">

# DAW Bus Organizer

**マルチDAW対応の自動Busフォルダ整理・カラー同期・BPM自動検出・グリッド吸着サイレンス切除・マルチトラックプロジェクト生成ツール**

[![Release](https://img.shields.io/badge/Release-v2.0.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · **日本語** · [한국어](README.ko.md) · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="DAW Bus Organizer v2.0 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 概要

**DAW Bus Organizer** は、ミキシング前の面倒なトラック整理・ルーティング・色分け・無音区間カットを自動化する Windows デスクトップアプリです。既存の DAW プロジェクトファイルまたはマルチトラック WAV フォルダをドラッグ＆ドロップするだけで、**Bus Preview Board** で分類を確認・微調整し、数秒で整理済みプロジェクトを書き出せます。

### 主な機能

- **インタラクティブ Bus Preview Board**: 書き出し前にトラックごとの Bus 割り当てを確認・検索・1クリックで変更可能（ドロップ即実行する **Quick 1-click** モードも搭載）。
- **6つの標準 Bus + Vocal**: `DRUM BUS` / `BASS BUS` / `GUITAR BUS` / `KEY BUS` / `STRINGS BUS` / `FX BUS`（＋オプション `VOCAL BUS`）へ自動フォルダ化、Group チャンネル接続、子トラック・クリップカラー同期を実行。
- **BPM 自動検出**: WAV ステムからテンポを解析し、初期値（`120.0` / `130.0` BPM）のままのプロジェクトを自動更新。
- **グループ揃え＆テンポグリッド吸着無音カット**: 同じ Bus 内の楽器（例: Kick / Snare / Hihat）の開始・終了位置を揃え、`1 Bar` / `1/2 Bar` / `1 Beat` / `1/2 Beat` のグリッドにスナップし、DAW ネイティブの Fade In / Fade Out を適用。
- **マルチトラック WAV から 8種類の DAW プロジェクトを一括生成**: 保存先フォルダ指定、プロジェクト名サブフォルダ作成、`Audio/` への WAV コピーに対応。
- **Windows 11 ネイティブ UI**: **Tauri 2.0 (Dark Mica)** + **WinUI 3 Fluent Design 2** による高速・軽量なデスクトップ体験。

---

## 対応 DAW

Nuendo (`.npr`) / Cubase (`.cpr`) / FL Studio 25 (`.flp`) / Studio One & Bitwig (`.dawproject`) / Ableton Live (`.als`) / REAPER (`.rpp`) / Tracktion Waveform (`.tracktionedit`) / Ardour & Mixbus (`.ardour`) / Pro Tools (`.txt` 解析・PTSL ガイド)

## クイックスタート & ドキュメント

- [Releases](https://github.com/Sinh2022/DAW-Bus-Organizer/releases) から **`DAWBusOrganizer_2.0.0_x64-setup.exe`** をダウンロードして実行してください。
- 詳細ガイド: [User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
