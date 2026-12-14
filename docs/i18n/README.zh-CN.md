<div align="center">

# DAW Bus Organizer

**多 DAW 自动 Bus 编组、色彩同步、BPM 测速、节拍网格对齐静音剪辑与分轨工程生成器**

[![Release](https://img.shields.io/badge/Release-v2.0.0-60CDFF?style=for-the-badge)](https://github.com/Sinh2022/DAW-Bus-Organizer/releases)
[![Tauri 2.0](https://img.shields.io/badge/Tauri-2.0-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![WinUI 3](https://img.shields.io/badge/UI-WinUI%203%20Fluent%202-0078D4?style=for-the-badge&logo=windows11&logoColor=white)](https://learn.microsoft.com/windows/apps/winui/winui3/)
[![License: MIT](https://img.shields.io/badge/License-MIT-2E9E6B?style=for-the-badge)](../../LICENSE)

[English](../../README.md) · [Tiếng Việt](README.vi.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **简体中文**

<br />

<img src="../images/app-v2-preview.png" alt="DAW Bus Organizer v2.0 — WinUI 3 Fluent Design + Tauri 2.0 Mica" width="880" />

</div>

---

## 简介

**DAW Bus Organizer** 专为混音师与编曲人打造，彻底省去混音前繁琐的轨道分类、编组路由、上色与静音清理工作。只需拖入**已有 DAW 工程**或**分轨 WAV 文件夹**，即可在交互式 **Bus Preview Board** 中预览并微调每条轨道的归属，几秒内导出整洁规范的工程文件。

### 核心特性

- **交互式 Bus 预览面板（支持单轨改派）**：导出前直观查看各 Bus 分组，支持搜索过滤及一键切换任意轨道所属 Bus（也可开启**一键快跑模式**实现拖放即导出）。
- **6 大标准 Bus + 人声轨**：自动创建文件夹轨道与 Group/Bus 通道、完成路由连接，并同步子轨道及音频片段颜色。
- **自动测速 BPM**：纯 Python DSP 引擎自动识别 WAV 分轨速度，并自动更新仍处于默认速度（`120.0` / `130.0` BPM）的工程。
- **同组对齐 + 节拍网格吸附静音剪辑**：自动切除纯静音片段，使同一 Bus 内的乐器（如鼓组各声部）切点起止对齐，吸附至 `1 Bar` / `1/2 Bar` / `1 Beat` / `1/2 Beat` 网格，并生成 DAW 原生淡入/淡出（Fade In/Out）。
- **分轨 WAV 一键生成 8 种 DAW 工程**：支持自定义**输出目录**、自动创建工程子文件夹，以及复制 WAV 到新工程 `Audio/` 目录。
- **Windows 11 原生桌面体验**：基于 **Tauri 2.0 (Dark Mica)** 与 **WinUI 3 Fluent Design 2** 构建，自动保存偏好设置与最近工程记录。

---

## 支持的 DAW

Nuendo (`.npr`)、Cubase (`.cpr`)、FL Studio 25 (`.flp`)、Studio One / Bitwig (`.dawproject`)、Ableton Live (`.als`)、REAPER (`.rpp`)、Tracktion Waveform (`.tracktionedit`)、Ardour / Mixbus (`.ardour`)，以及 Pro Tools (`.txt` / PTSL 指导)。

## 快速开始与文档

- 前往 [Releases](https://github.com/Sinh2022/DAW-Bus-Organizer/releases) 下载 **`DAWBusOrganizer_2.0.0_x64-setup.exe`** 安装使用。
- 详细文档：[User Guide](../../docs/USER_GUIDE.md) · [Supported DAWs](../../docs/SUPPORTED_DAWS.md) · [Architecture](../../docs/ARCHITECTURE.md) · [Building](../../docs/BUILDING.md)
