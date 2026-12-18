<div align="center">

# Porgan

**多 DAW 自动 Bus 编组、色彩同步、BPM/调性检测、曲式标记、自动 Gain-Staging、节拍网格静音剪辑与分轨工程生成器**

[![Release](https://img.shields.io/badge/Release-v2.2.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/Porgan/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **简体中文**

<br />

<img src="../images/app-v2-preview.png" alt="Porgan v2.2 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 简介

**Porgan** 专为混音师与编曲人打造，彻底省去混音前繁琐的轨道分类、编组路由、上色、曲式标记、Gain-Staging 与静音清理工作。只需拖入**已有 DAW 工程**或**分轨 WAV 文件夹**，即可在交互式 **Bus Preview Board** 中预览并微调每条轨道的归属，几秒内导出整洁规范的工程文件。

### 核心特性

- **交互式 Bus 预览面板与自定义 Bus 管理**：导出前直观查看各 Bus 分组，支持搜索过滤、拖拽改派、自动隐藏空 Bus、新建自定义 Bus（`+ Thêm Bus`）以及实时重命名和自定义配色。
- **13 大乐器 Bus（空组自动清理）**：自动识别并归类至 `DRUM`、`PERCUSSION`、`BASS`、`GUITAR`、`KEY`、`SYNTH`、`STRINGS`、`BRASS`、`WOODWINDS`、`CHOIR`、`WORLD`、`FX` 和 `VOCAL`，自动创建文件夹与编组通道并同步颜色。
- **自动测速 BPM 与调性（Key + Camelot）**：纯 Python DSP 引擎自动识别 WAV 分轨速度与调性，并更新处于默认速度（`120.0` / `130.0` BPM）的工程。
- **多轨曲式结构检测与 DAW 原生标记**：自动识别 `INTRO`、`VERSE`、`PRE`、`CHORUS`、`POST`、`BRIDGE`、`FINAL CHORUS`、`OUTRO` 并写入各 DAW 原生 Marker 轨道。
- **8 小节分段自动 Gain-Staging（`-18 LUFS` / `-8 dBFS Peak`）**：基于 ITU-R BS.1770-4 响度测量与 **Phrase-Safe** 防断音保护，一键完成混音前电平校准。
- **同组对齐 + 节拍网格吸附静音剪辑**：自动切除静音片段，对齐同组乐器切点，吸附至网格并生成 DAW 原生 Fade In/Out。
- **分轨 WAV 一键生成 8 种 DAW 工程**：支持自定义输出目录、工程子文件夹及复制 WAV 到 `Audio/`。

---

## 项目目录结构

| 目录 | 说明与主要内容 |
| :--- | :--- |
| [`.github/`](../../.github/) | GitHub 仓库配置、Dependabot 依赖更新规则、Issue 模板与 CI 工作流 |
| [`.github/ISSUE_TEMPLATE/`](../../.github/ISSUE_TEMPLATE/) | 标准化 Bug 反馈（`bug_report.md`）与功能建议（`feature_request.md`）模板 |
| [`.github/workflows/`](../../.github/workflows/) | GitHub Actions 自动化工作流（含 CodeQL 安全扫描 `codeql.yml`） |
| [`apps/`](../../apps/) | 桌面端应用程序根目录 |
| [`apps/desktop/`](../../apps/desktop/) | Tauri 2.0 + WinUI 3 Fluent Design 2 Windows 桌面应用工作区 |
| [`apps/desktop/src/`](../../apps/desktop/src/) | React 19 + TypeScript 前端入口（`App.tsx`、`busCatalog.ts`、`types.ts`、`main.tsx`） |
| [`apps/desktop/src/components/`](../../apps/desktop/src/components/) | 模块化 UI 组件（`BusPreviewBoard`、`ConfigModal`、`GainStageView`、`Sidebar` 等） |
| [`apps/desktop/src/styles/`](../../apps/desktop/src/styles/) | Windows 11 Dark Mica 与 WinUI 3 Fluent Design 2 样式表（`winui3.css`） |
| [`apps/desktop/src-tauri/`](../../apps/desktop/src-tauri/) | Rust / Tauri 2.0 原生外壳工程（`Cargo.toml`、`tauri.conf.json`） |
| [`apps/desktop/src-tauri/src/`](../../apps/desktop/src-tauri/src/) | Rust 后端（`lib.rs`、`main.rs`）：Mica 背景、Sidecar 进程管理、设置持久化与 DAW 启动 |
| [`apps/desktop/src-tauri/capabilities/`](../../apps/desktop/src-tauri/capabilities/) | Tauri 2.0 安全权限声明（`default.json`） |
| [`apps/desktop/src-tauri/icons/`](../../apps/desktop/src-tauri/icons/) | Windows EXE、任务栏及 NSIS 安装包多分辨率图标 |
| [`assets/`](../../assets/) | 内置 Nuendo/Cubase、FL Studio 工程模板及应用图标 |
| [`docs/`](../../docs/) | 系统架构、编译指南、用户手册、DAW 兼容矩阵及多语言文档 |
| [`docs/i18n/`](../../docs/i18n/) | 多语言 README 翻译（Tiếng Việt、日本語、한국어、简体中文） |
| [`docs/images/`](../../docs/images/) | 文档引用的界面预览截图 |
| [`engine/`](../../engine/) | Python 核心 DAW 与音频 DSP 引擎（`cli.py` JSON-Lines Sidecar 入口与 `legacy_gui.py`） |
| [`engine/core/`](../../engine/core/) | 核心调度层：13 类 Bus 分类器（`classifier.py`）、DAW 分发器、工程解析器与分轨工程生成器 |
| [`engine/daws/`](../../engine/daws/) | 9 种 DAW 格式原生读写处理器 |
| [`engine/dsp/`](../../engine/dsp/) | 纯 Python 音频 DSP（BPM 检测、调性检测、静音剪辑、曲式标记与 Auto Gain-Staging） |
| [`installer/`](../../installer/) | 传统 WinForms 安装程序源码、图标生成与模板构建脚本 |
| [`scripts/`](../../scripts/) | 可复现的 PowerShell 构建脚本（`build-engine.ps1`、`build-desktop.ps1`） |
| [`tests/`](../../tests/) | 端到端自动化测试套件（`test_all.py` — 涵盖 DSP、全部 DAW、标记与 Gain-Staging 的 18 组测试） |

---

## 支持的 DAW

Nuendo (`.npr`)、Cubase (`.cpr`)、FL Studio 25 (`.flp`)、Studio One / Bitwig (`.dawproject`)、Ableton Live (`.als`)、REAPER (`.rpp`)、Tracktion Waveform (`.tracktionedit`)、Ardour / Mixbus (`.ardour`)，以及 Pro Tools (`.txt` / PTSL 指导)。

## 快速开始与文档

- 前往 [Releases](https://github.com/Sinh2022/Porgan/releases) 下载 **`Porgan_2.2.0_x64-setup.exe`** 安装使用。
- 详细文档：[User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
