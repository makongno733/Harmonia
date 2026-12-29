<div align="center">

# HARMONIA · 和律 `v2.2.1`

**An AI-Native, Pixel-Art Digital Audio Workstation — Now Feature-Complete & 100% Open Source (MIT)**

融合原生多轨音频引擎、像素压铸硬件美学、多歌姬歌声工作站与 36 工具自主编曲 Agent 的跨平台开源音乐工作站

[![Release](https://img.shields.io/github/v/release/makongno733/Harmonia?style=flat-square&color=c8a96e&label=Release)](https://github.com/makongno733/Harmonia/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-4ea8ff?style=flat-square)](LICENSE)
[![Platforms](https://img.shields.io/badge/Platform-macOS%20ARM64%20%7C%20Windows%20x64-6de09f?style=flat-square)](https://harmonia.kongnoma279.com)
[![Tests](https://img.shields.io/badge/Tests-303%20Passed-58e2c2?style=flat-square)](#测试与双平台打包)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-ff6f9c?style=flat-square)](CONTRIBUTING.md)

**[官方下载站](https://harmonia.kongnoma279.com)** · **[GitHub Releases (macOS + Windows)](https://github.com/makongno733/Harmonia/releases/tag/v2.2.1)** · **[参与贡献指南](CONTRIBUTING.md)** · **[联系作者](mailto:makongno733@gmail.com)**

</div>

---

> ### 开源宣言 · Open-Source Milestone
> **HARMONIA · 和律核心版本已全部开发完成，现以 [MIT 协议](LICENSE) 正式完全开源！**
>
> 无论你是音乐制作人、音频 DSP 工程师、Electron/前端开发者、歌声合成爱好者还是像素艺术创作者，都非常欢迎 **Star、Fork、修改源码、二次创作并提交 Pull Request**，一起把 HARMONIA 打磨成更好的自由开源 DAW。
>
> 交流建议与社区合作请联系：**[makongno733@gmail.com](mailto:makongno733@gmail.com)**，或直接在 [GitHub Issues](https://github.com/makongno733/Harmonia/issues) / [Pull Requests](https://github.com/makongno733/Harmonia/pulls) 中参与共建。

---

## `v2.2.1` 完结开源版亮点

- **全栈质量加固（58 项 P0–P3 深度审计修复）**：全面修复单声道仅左声道、后台导出 DiffSinger / VOCALOID 补齐、SF2 音色 Preset 偏置与短音包络、混响阻尼校准、Pro-Q 曲线与 Web Audio 实效对齐、单块拖拽重排 DSP 联动、压缩器 Worklet 清理、小调降号和弦解析、UTF-8 MIDI/USTX/SFZ/VPR 互导、独立外置 MCP Server 打包与 Windows NSIS 安全卸载，单元测试提升至 **303 / 303 全部通过**。
- **双平台完整发行包**：同步提供 **macOS Apple Silicon（`.dmg` + `.zip` 一行零拦截安装）** 与 **Windows x64（NSIS 安装版 `.exe` + 绿色便携版 `.zip`）**，并附统一 `SHA256SUMS-v2.2.1.txt`。
- **双内置商业级示范曲**：新增 **《千灯破晓录 · 九重幻夜》**（黄金年代中文术力口 × 东方 ZUN 号 · 重音 Teto 中文跨语种 + 澄空 Sora 和声，108 小节 162 BPM），与经典示范曲 **《Alice Maestra》** 一键开箱即听。
- **FL 风格集中导出渲染中心（`⌘R` / `Ctrl+R`）+ 原生 MP3 导出**：一站式导出 **WAV（16/24/32-bit float + TPDF 抖动）、MP3（128–320 kbps）、FLAC、M4A/AAC、DSD64、MIDI 与全轨 Stems**，支持区间裁切、保留/截断尾音与实时进度渲染动效。
- **声音后期实验室 & 第三方插件桥接**：内置智能降噪（去喷麦/50·60Hz 电流声/去齿音/去嘶声 + 离线 FFT 频谱减法新建 Take）、12 种声学场景模拟（电话亭/老式收音机/对讲机/扩音器/车站广播/复古磁带/水下等），以及 macOS 原生 **Audio Unit (AUv2/AUv3)**、**VST3** 与 **VOCALOID5/6 `.vpr`** 宿主桥接。

---

## 实机界面预览

### 1. 全新「歌姬舞台 (Vocal Studio)」：多歌姬画廊 · 14 款大师调音风格 · 2D 情绪 XY 盘 · 智能免空格填词
![歌姬舞台与大师调音风格](website/public/assets/screens/08-vocal-studio-stage.png)

### 2. Pro Console 专业调音台：6 槽可见 Insert FX 机架 + Sticky Master LUFS / 立体声相位表 + RPG 轨槽
![专业调音台与主工作台](website/public/assets/screens/01-pro-console-workspace.png)

### 3. Pitch Studio 底部停靠式音高精修工作台（有机波形音高气泡 · 6 大修音工具）
![底部停靠音高精修工作台](website/public/assets/screens/02-pitch-vocal-studio.png)

### 4. 16 步步进音序器 + Super Music Agent 2.0（36 工具 · SSE 流式 · 0–100 六维自检）
![步进音序器与 Super Music Agent 2.0](website/public/assets/screens/03-step-rack-and-agent.png)

### 5. 原创压铸像素单块 + 8 段实时 FFT 参量均衡 + SG-1 动态激励器 + 声音后期实验室
![像素单块与实时 FFT 均衡](website/public/assets/screens/04-stompbox-fft-eq-rack.png)

### 6. 像素名片音源机架 · 61+ 内置乐器（含东方 ZUN 号）+ 2 八度实时试听琴键
![像素名片音源机架](website/public/assets/screens/05-instrument-rack-keyboard.png)

### 7. `⌘K` / `Ctrl+K` 全局命令面板 + 5 套旗舰工程模板 + Web MIDI 硬件键盘支持
![全局命令面板](website/public/assets/screens/06-command-palette.png)

### 8. Pro Sampler & EDM Glitch Slicer 采样剪裁与电音随机切片工作站
![Pro Sampler 与电音切片机](website/public/assets/screens/07-pro-sampler-edm-slicer.png)

---

## 核心功能一览

### 1. Super Music Agent 2.0 & 标准 Live MCP 协议
- **36 项全栈 DAW 工具**：覆盖音轨管理、61+ 内置乐器检索、乐理动机编曲、歌声与 Melodyne 宏修音、单块/Pro-Q/Soundgoodizer 效果链、自动化曲线、段落标记、工程混音与导出。
- **读谱感知（`read_notes`）+ 离线 PCM 混音听诊（`analyze_mix_audio`）**：支持精确区间真实 PCM 渲染分析 **LUFS 响度、True Peak、相位相关性与 5 频段能量平衡**，驱动 0–100 六维闭环质检。
- **标准 Live MCP Server**：运行 Harmonia 时自动在本地回环建立带权限隔离的 Live Bridge，可直接接入 Claude Desktop、Cursor、Antigravity 等外部 MCP 客户端（`cd app && npm run mcp` 或直接调用打包后的外置 `harmonia-mcp-server.cjs`）。不配置任何 API Key 亦可离线使用全部编曲、混音、采样与本地乐理引擎。

### 2. 歌姬舞台（Vocal Studio）、Pitch Studio 与多引擎歌声合成
- **四引擎统一架构**：原生兼容 **内置 4 位即唱虚拟歌姬**（澄空 Sora / 琉璃 Lumi / 苍岚 Ren / 暮星 Vesper）、**UTAU 声库**（含重音 Teto 等多语种）、**DiffSinger ONNX 神经声库**（支持自动发现任意声库模型与声码器）以及 **VOCALOID5/6 `.vpr` 桥接**。
- **14 款大师调音风格 + 2D 情绪 XY 盘 + 人声自动增益**：覆盖 AI 拟真、疾走术力口、夜游疾走、国风戏韵、Hard-Tune、R&B 转音等，并支持一键智能和声与多语种免空格自动分词填词。
- **开放格式互操作**：支持 OpenUtau `.ustx`、标准 UTF-8 `.mid`、`.sfz`、`.sf2`、`.vpr` 双向读写。

### 3. Pro Console 专业调音台、原创单块链与声音后期实验室
- **6 槽 Insert FX 拖拽机架 + Sticky Master 总线**：实时 LUFS / True Peak / 相位相关表、IEC 对数推子（+6 dB 余量）、−3 dB 恒定功率声像、M/S 立体声展宽与极性反相 `Ø`。
- **9 款压铸像素实体单块 + 8 段 60fps FFT Pro-Q + SG-1 激励器**：支持串联顺序实时拖拽重路由、一键 A/B 干湿直通对比，与实时/离线导出共享同一条 DSP 混音图。
- **声音后期实验室（Post-FX Lab）**：智能降噪、12 种声学场景（电话亭 / 收音机 / 对讲机 / 扩音器 / 车站广播 / 复古磁带 / 水下 / 教堂等）与离线 FFT 频谱减法降噪新建 Take。

### 4. Pro Sampler、16 步步进音序器、多 Take 录音与无鼠标编曲流
- **Pro Sampler & EDM Glitch Slicer**：本地拖入音频、抓取工程音频轨或使用内置电音采样（自动持久化至工程音频库），支持起止精剪、零交叉吸附、自动/网格/刀片切片、16 打击垫与 6 套电音故障切片生成器。
- **Cakewalk 风格专业录音**：预备拍 Count-In、循环穿插录（Punch-In/Out）、多 Take 分层切换与双向延迟补偿（-200 ~ +200 ms）。
- **无鼠标键盘编曲**：`Q/W/E` 长按写入/删除/裁剪、彩色罗马数字调式键盘（`I–VII`）与全界面可拖拽槽位。

---

## 直接下载（推荐）

前往 **[官方下载站 https://harmonia.kongnoma279.com](https://harmonia.kongnoma279.com)** 或 **[GitHub Releases v2.2.1](https://github.com/makongno733/Harmonia/releases/tag/v2.2.1)**：

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| **macOS Apple Silicon (M1–M4)** | `Harmonia-2.2.1-mac-arm64.dmg` | 图形化拖放安装镜像（macOS 14+） |
| **macOS Apple Silicon (ZIP)** | `Harmonia-2.2.1-macos-arm64.zip` | 适用于终端一行免弹窗安装 |
| **Windows 10/11 x64 安装版** | `Harmonia-Setup-x64.exe` | 当前用户安装向导（无需管理员权限） |
| **Windows 10/11 x64 便携版** | `Harmonia-2.2.1-win-x64-portable.zip` | 免安装绿色压缩包，解压即运行 |
| **完整性校验** | `SHA256SUMS-v2.2.1.txt` | 全平台统一 SHA-256 摘要清单 |

macOS 终端一行安装（跳过浏览器隔离拦截）：

```bash
curl -fSL https://harmonia.kongnoma279.com/download/macos-zip -o /tmp/Harmonia.zip && rm -rf /Applications/Harmonia.app && ditto -xk /tmp/Harmonia.zip /Applications && rm -f /tmp/Harmonia.zip && open /Applications/Harmonia.app
```

---

## 从源码运行与二次开发

需要 **Node.js 20+**：

```bash
git clone https://github.com/makongno733/Harmonia.git
cd Harmonia/app
npm install
npm run build
npm start
```

### 测试与双平台打包

```bash
cd app
npm test                    # 303 项单元测试与全栈回归测试
npm run foundation:check    # 工程数据模型基座校验
npm run mcp                 # 启动内置标准 MCP Server（自动对接运行中的 Harmonia）
npm run check:bg-export     # 真实 Electron 后台离线渲染与编码验收
npm run check:pedals        # 效果器链真实 DSP 音频渲染验证
npm run check:reverb        # 6 种空间混响引擎实机验证
npm run check:dynamics      # 压缩器与干湿混合实机验证
npm run package:dmg         # 打包 macOS Apple Silicon（.app + .dmg + .zip + SHA256）
npm run package:win         # 打包 Windows x64（免安装目录 + 便携 ZIP + NSIS 安装程序 + SHA256）
```

> 说明：内置 SoundFont 音色库（`museline-core.sf2`）与第三方受限声库未纳入 Git 仓库，可在本地运行 `npm run soundfont` 生成，或放置于 `app/assets/soundfonts/`。

---

## 社区共建与联系

- **贡献指南**：请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解架构目录、PR 流程与开放方向。
- **Bug 反馈 / 新功能建议**：欢迎前往 [GitHub Issues](https://github.com/makongno733/Harmonia/issues)。
- **联系作者**：**[makongno733@gmail.com](mailto:makongno733@gmail.com)**

---

## 开源协议与声明

本项目基于 **[MIT License](LICENSE)** 完全开源。软件内所有音频引擎、效果器算法、音色合成器与界面视觉素材均为原创独立实现，与任何第三方音频软硬件厂商或商业品牌无隶属、合作或背书关系。
