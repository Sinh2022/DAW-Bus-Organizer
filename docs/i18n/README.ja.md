<div align="center">

# Porgan

**マルチDAW対応の自動Busフォルダ整理・カラー同期・BPM/Key自動検出・楽曲構造マーカー・Auto Gain-Staging・グリッド吸着サイレンス切除・マルチトラックプロジェクト生成ツール**

[![Release](https://img.shields.io/badge/Release-v2.2.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/Porgan/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · **日本語** · [한국어](README.ko.md) · [简体中文](README.zh-CN.md)

<br />

<img src="../images/app-v2-preview.png" alt="Porgan v2.2 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 概要

**Porgan** は、ミキシング前の面倒なトラック整理・ルーティング・色分け・無音区間カット・ゲインステージングを自動化する Windows デスクトップアプリです。既存の DAW プロジェクトファイルまたはマルチトラック WAV フォルダをドラッグ＆ドロップするだけで、**Bus Preview Board** で分類を確認・微調整し、数秒で整理済みプロジェクトを書き出せます。

### 主な機能

- **インタラクティブ Bus Preview Board & カスタム Bus 管理**: 書き出し前にトラックごとの Bus 割り当てを確認・検索・ドラッグ＆ドロップで変更でき、空の Bus 自動非表示、カスタム Bus 追加（`+ Thêm Bus`）、名称・カラーの自由な編集に対応。
- **13種類の楽器 Bus（空グループは自動除外）**: `DRUM`, `PERCUSSION`, `BASS`, `GUITAR`, `KEY`, `SYNTH`, `STRINGS`, `BRASS`, `WOODWINDS`, `CHOIR`, `WORLD`, `FX`, `VOCAL` へ自動フォルダ化・Group チャンネル接続・カラー同期を実行。
- **BPM & 楽曲キー（Camelot）自動検出**: 純粋な Python DSP（`engine/dsp/tempo.py`, `key_detect.py`）で WAV ステムからテンポとキーを解析し、初期テンポ（`120.0` / `130.0` BPM）のプロジェクトを自動更新。
- **マルチステム楽曲構造検出 & DAW ネイティブマーカー**: `INTRO`, `VERSE`, `PRE`, `CHORUS`, `POST`, `BRIDGE`, `FINAL CHORUS`, `OUTRO` を小節グリッドに沿って検出し、各 DAW の Marker Track / Locator へ書き出し。
- **8小節単位 Auto Gain-Staging（`-18 LUFS` / `-8 dBFS Peak`）**: ITU-R BS.1770-4 準拠のラウドネス計測とトランジェント保護、さらに持続音の途中切断を防ぐ **Phrase-Safe** 処理を搭載。
- **グループ揃え＆テンポグリッド吸着無音カット**: 同じ Bus 内の楽器の開始・終了位置を揃え、`1 Bar` / `1/2 Bar` / `1 Beat` / `1/2 Beat` グリッドにスナップし、DAW ネイティブの Fade In / Fade Out を適用。
- **マルチトラック WAV から 8種類の DAW プロジェクトを一括生成**: 保存先フォルダ指定、サブフォルダ作成、`Audio/` への WAV コピーに対応。

---

## プロジェクト構造

| ディレクトリ | 役割・内容 |
| :--- | :--- |
| [`.github/`](../../.github/) | GitHub 設定、Dependabot 更新ルール、Issue テンプレートおよび CI ワークフロー |
| [`.github/ISSUE_TEMPLATE/`](../../.github/ISSUE_TEMPLATE/) | バグ報告（`bug_report.md`）および機能要望（`feature_request.md`）テンプレート |
| [`.github/workflows/`](../../.github/workflows/) | CodeQL セキュリティ解析などの GitHub Actions ワークフロー |
| [`apps/`](../../apps/) | デスクトップアプリケーション群のルートディレクトリ |
| [`apps/desktop/`](../../apps/desktop/) | Tauri 2.0 + WinUI 3 Fluent Design 2 Windows アプリケーションワークスペース |
| [`apps/desktop/src/`](../../apps/desktop/src/) | React 19 + TypeScript フロントエンド（`App.tsx`, `busCatalog.ts`, `types.ts`, `main.tsx`） |
| [`apps/desktop/src/components/`](../../apps/desktop/src/components/) | モジュール化された UI コンポーネント群（`BusPreviewBoard`, `ConfigModal`, `GainStageView` 等） |
| [`apps/desktop/src/styles/`](../../apps/desktop/src/styles/) | Windows 11 Dark Mica & Fluent Design 2 スタイルシート（`winui3.css`） |
| [`apps/desktop/src-tauri/`](../../apps/desktop/src-tauri/) | Rust / Tauri 2.0 ネイティブシェルクレート（`Cargo.toml`, `tauri.conf.json`） |
| [`apps/desktop/src-tauri/src/`](../../apps/desktop/src-tauri/src/) | Rust バックエンド（Mica 適用、サイドカー起動、設定永続化、DAW 起動 IPC） |
| [`apps/desktop/src-tauri/capabilities/`](../../apps/desktop/src-tauri/capabilities/) | Tauri 2.0 セキュリティ権限設定（`default.json`） |
| [`apps/desktop/src-tauri/icons/`](../../apps/desktop/src-tauri/icons/) | Windows EXE・タスクバー・NSIS インストーラ用マルチ解像度アイコン |
| [`assets/`](../../assets/) | Nuendo/Cubase・FL Studio 用テンプレートおよびアプリアイコン |
| [`docs/`](../../docs/) | システム設計、ビルド手順、ユーザーガイド、対応 DAW 一覧および翻訳ドキュメント |
| [`docs/i18n/`](../../docs/i18n/) | 多言語 README（Tiếng Việt, 日本語, 한국어, 简体中文） |
| [`docs/images/`](../../docs/images/) | ドキュメント用 UI スクリーンショット画像 |
| [`engine/`](../../engine/) | Python 製 DAW & オーディオ DSP エンジン（`cli.py` JSON-Lines サイドカー、`legacy_gui.py`） |
| [`engine/core/`](../../engine/core/) | Bus 分類器（`classifier.py`）、ディスパッチャ、プロジェクト解析、マルチトラック生成 |
| [`engine/daws/`](../../engine/daws/) | 9 種類の DAW フォーマット専用パーサー＆ライター群 |
| [`engine/dsp/`](../../engine/dsp/) | 純 Python DSP（BPM 検出、Key 検出、無音カット、楽曲構造検出、Auto Gain-Staging） |
| [`installer/`](../../installer/) | レガシー WinForms インストーラ、アイコン生成、テンプレート生成ツール |
| [`scripts/`](../../scripts/) | サイドカーおよび NSIS インストーラの PowerShell ビルドスクリプト |
| [`tests/`](../../tests/) | E2E 自動テストスイート（`test_all.py` — 全 18 テストグループ） |

---

## 対応 DAW

Nuendo (`.npr`) / Cubase (`.cpr`) / FL Studio 25 (`.flp`) / Studio One & Bitwig (`.dawproject`) / Ableton Live (`.als`) / REAPER (`.rpp`) / Tracktion Waveform (`.tracktionedit`) / Ardour & Mixbus (`.ardour`) / Pro Tools (`.txt` 解析・PTSL ガイド)

## クイックスタート & ドキュメント

- [Releases](https://github.com/Sinh2022/Porgan/releases) から **`Porgan_2.2.0_x64-setup.exe`** をダウンロードして実行してください。
- 詳細ガイド: [User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
