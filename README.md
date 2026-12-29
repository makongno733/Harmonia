<div align="center">

# HARMONIA · 和律 `v2.3.0`

**An AI-Native, Pixel-Art Digital Audio Workstation — Now Feature-Complete & 100% Open Source (MIT)**

融合原生多轨音频引擎、像素压铸硬件美学、多歌姬歌声工作站与 36 工具自主编曲 Agent 的跨平台开源音乐工作站

[![Release](https://img.shields.io/github/v/release/makongno733/Harmonia?style=flat-square&color=c8a96e&label=Release)](https://github.com/makongno733/Harmonia/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-4ea8ff?style=flat-square)](LICENSE)
[![Platforms](https://img.shields.io/badge/Platform-macOS%20ARM64%20%7C%20Windows%20x64-6de09f?style=flat-square)](https://harmonia.kongnoma279.com)
[![Tests](https://img.shields.io/badge/Tests-323%20Passed-58e2c2?style=flat-square)](#测试与双平台打包)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-ff6f9c?style=flat-square)](CONTRIBUTING.md)

**[官方下载站](https://harmonia.kongnoma279.com)** · **[GitHub Releases (macOS + Windows)](https://github.com/makongno733/Harmonia/releases/tag/v2.3.0)** · **[参与贡献指南](CONTRIBUTING.md)** · **[联系作者](mailto:makongno733@gmail.com)**

</div>

---

> ### 开源宣言 · Open-Source Milestone
> **HARMONIA · 和律核心版本已全部开发完成，现以 [MIT 协议](LICENSE) 正式完全开源！**
>
> 无论你是音乐制作人、音频 DSP 工程师、Electron/前端开发者、歌声合成爱好者还是像素艺术创作者，都非常欢迎 **Star、Fork、修改源码、二次创作并提交 Pull Request**，一起把 HARMONIA 打磨成更好的自由开源 DAW。
>
> 交流建议与社区合作请联系：**[makongno733@gmail.com](mailto:makongno733@gmail.com)**，或直接在 [GitHub Issues](https://github.com/makongno733/Harmonia/issues) / [Pull Requests](https://github.com/makongno733/Harmonia/pulls) 中参与共建。

---

## `v2.3.0` 旗舰打磨开源版亮点（13 项深度升级）

- **零 Python 原生 ONNX DiffSinger 神经歌声引擎**：直接集成 C++ `onnxruntime-node` 本地推理内核，无需安装 Python / PyTorch / conda 环境，拖入任意 DiffSinger 声库目录即可毫秒级出声（实测冷启 ~1.1s、热唱 ~0.6s），仍完整保留自定义 Python 环境兜底与一键选择器。
- **跨平台原生 C++ CLAP 1.2 宿主 + AU 实时试听**：自研零外部 SDK 的原生 CLAP 1.2 宿主（`harmonia-clap-host`，macOS Cocoa / Windows Win32 窗口界面 + 离线 FX/乐器渲染），同步为 macOS Audio Unit 宿主补齐**实时 FX / 乐器和弦试听**；支持 FabFilter、Surge XT 等专业插件即插即用。
- **多拍号（Meter Map）与曲中变速曲线（Tempo Map）**：全面支持 `4/4、3/4、6/8、2/4、5/4、7/8、12/8` 曲中任意小节变拍与阶梯/线性变速曲线（精确解析积分时间换算），实时播放、多拍号节拍器、离线渲染导出与标准 MIDI 双向无损互通。
- **音频 Warp 变速不变调、真实录音 Melodyne 修音 & 多 Take 划选 Comping**：新增 WSOLA 变速不变调引擎、自动重叠加权交叉淡化、真实音频 YIN 基频分析 + 音阶自动修音重合成，以及多 Take 划选拼接合成。
- **真音频总线侧链压缩器（Sidechain）& 硬件 MIDI Learn**：2 输入立体声 AudioWorklet 压缩器支持任意轨道作为侧链触发源（实时与离线导出完全一致，内置环路防护），同时支持外接 MIDI 键盘/控制器 CC 旋钮一键学习绑定混音与工程参数。
- **零 FFmpeg 原生 MP3 + 真压缩 RFC 9639 FLAC + `.harmonia` 便携工程包**：内置零依赖 320 kbps MP3 编码器与 FIXED 线性预测 + Rice 熵编码真压缩 FLAC（体积仅为 WAV 的 15%–32%，位精确解码校验通过）；新增单文件自包含 `.harmonia` 工程包（工程 + 录音素材一键打包跨机秒开）；音频导入/录音上限提升至 200 MB。
- **增量差分撤销栈 & High-DPI Canvas 2D 虚拟视口**：将历史栈升级为结构化增量补丁（7,182 音符大工程 50 步撤销内存压缩 **2,135×**），编排区剪辑预览与钢琴窗幽灵音符 / 多拍号网格全部卸载至单一 High-DPI Canvas 2D 视口管线，示范曲按需懒加载使核心包瘦身 **34%**。
- **静默版本更新检测 + GitHub Actions CI & 双平台代码签名钩子**：新增零遥测 GitHub Releases 更新检查、`ci.yml` / `release.yml` 三平台自动化流水线与可选 Apple 公证 / Windows Authenticode 签名钩子；全栈单元测试扩充至 **323 / 323 全部通过**。
- **完整传承 `v2.2.1` 全栈能力**：含双内置商业级示范曲（《千灯破晓录 · 九重幻夜》与《Alice Maestra》）、14 款大师歌姬调音 + 情绪 XY 盘、声音后期实验室、Pro Sampler、36 工具 Super Music Agent 2.0 与标准 Live MCP Server。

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

前往 **[官方下载站 https://harmonia.kongnoma279.com](https://harmonia.kongnoma279.com)** 或 **[GitHub Releases v2.3.0](https://github.com/makongno733/Harmonia/releases/tag/v2.3.0)**：

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| **macOS Apple Silicon (M1–M4)** | `Harmonia-2.3.0-mac-arm64.dmg` | 图形化拖放安装镜像（macOS 14+） |
| **macOS Apple Silicon (ZIP)** | `Harmonia-2.3.0-macos-arm64.zip` | 适用于终端一行免弹窗安装 |
| **Windows 10/11 x64 安装版** | `Harmonia-Setup-x64.exe` | 当前用户安装向导（无需管理员权限） |
| **Windows 10/11 x64 便携版** | `Harmonia-2.3.0-win-x64-portable.zip` | 免安装绿色压缩包，解压即运行 |
| **完整性校验** | `SHA256SUMS-v2.3.0.txt` | 全平台统一 SHA-256 摘要清单 |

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
npm test                    # 323 项单元测试与全栈回归测试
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
