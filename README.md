# HARMONIA · 和律 `v2.1.0`

> **官方下载站**：**https://harmonia.kongnoma279.com** ｜ **GitHub Releases**：[v2.1.0（macOS + Windows）](https://github.com/makongno733/Harmonia/releases/tag/v2.1.0)
>
> **An AI-native, pixel-art digital audio workstation.**
>
> **HARMONIA · 和律 `v2.1.0`** 是一款独立开源、跨平台的桌面数字音乐工作站（支持 macOS Apple Silicon 与 Windows x64），将硬核多轨音频工程能力与原创像素硬件美学融为一体：集成 **全新「歌姬舞台 (Vocal Studio)」（多歌姬画廊 + 4 位内置即唱原创歌姬 + 14 款大师调音风格 + 2D 情绪 XY 调音盘 + 智能分词填词与一键和声）**、**Super Music Agent 2.0（36 项全栈 DAW 工具 + 乐谱读取 + 离线 PCM 混音听诊 + SSE 流式输出 + 双向实时 MCP 桥接）**、**16 步步进音序器（可拖拽排序 / 横拉增益）**、**Pro Sampler & EDM Glitch 采样剪裁切片机**、**Pro Console 6 槽可拖动 Insert FX 调音台（含 Sticky Master LUFS / 立体声相位表）**、**多 Take 分层录音**、**底部停靠式 Pitch Studio 音高精修工作台**、**9 款原创压铸大旋钮实体单块（44–66px 拉丝金属旋钮 + A/B 干湿直通）+ 8 段 60fps 实时 FFT 参量均衡 + SG-1 多段激励器**、**像素名片音源机架（含复古铜管合成内核与 2 八度试听琴键）**、**标准 `.ustx` 开源歌声工程双向互导**，以及 **13 位随节拍律动的像素舞台角色**。

---

## `v2.1.0` 实机界面预览

### 1. Pro Console 专业调音台：6 槽可见 Insert FX 机架 + Sticky Master LUFS / 立体声相位表 + RPG 轨槽
![专业调音台与主工作台](website/public/assets/screens/01-pro-console-workspace.png)

### 2. Pitch Studio 底部停靠式音高精修工作台（有机波形音高气泡 · 6 大修音工具）
![底部停靠音高精修工作台](website/public/assets/screens/02-pitch-vocal-studio.png)

### 3. 16 步步进音序器 + Super Music Agent 2.0（36 工具 · SSE 流式 · 0–100 六维自检）
![步进音序器与 Super Music Agent 2.0](website/public/assets/screens/03-step-rack-and-agent.png)

### 4. 原创压铸像素单块 + 8 段实时 FFT 参量均衡 + SG-1 动态激励器
![像素单块与实时 FFT 均衡](website/public/assets/screens/04-stompbox-fft-eq-rack.png)

### 5. 像素名片音源机架 · 复古铜管合成内核 + 2 八度实时试听琴键
![像素名片音源机架](website/public/assets/screens/05-instrument-rack-keyboard.png)

### 6. `⌘K` / `Ctrl+K` 全局命令面板 + 5 套工程模板 + Web MIDI 硬件键盘支持
![全局命令面板](website/public/assets/screens/06-command-palette.png)

### 7. Pro Sampler & EDM Glitch Slicer 采样剪裁与电音随机切片工作站
![Pro Sampler 与电音切片机](website/public/assets/screens/07-pro-sampler-edm-slicer.png)

### 8. 全新「歌姬舞台 (Vocal Studio)」：多歌姬画廊 · 14 款大师调音风格 · 情绪 XY 调音盘 · 智能免空格分词填词
![歌姬舞台与大师调音风格](website/public/assets/screens/08-vocal-studio-stage.png)

---

### 1. Super Music Agent 2.0
- **36 项结构化 DAW 工具**：完整覆盖轨道、音色、乐理、效果链、混音、母带、8 段参量均衡、像素单块、SG-1 激励器、音高弯音、自动化曲线、段落标记与歌声编排。
- **读谱分析（`read_notes`）+ 离线 PCM 混音听诊（`analyze_mix_audio`）**：可读取任意音轨的紧凑音高记谱（`C4:0:0.5:96`），并通过离线真实 PCM 渲染测算 **LUFS 响度、True Peak 峰值、立体声相位相关性与频段能量平衡**。
- **动机驱动乐理引擎（Music Theory 2.0）**：支持大模型写出核心动机（`write_motif`），由本地乐理引擎按 `A-A'-B-A''` 与声部对位规则展开，内置多套风格和声进行、和弦织体、贝斯走法与鼓组律动模板。
- **SSE 流式输出 + 0–100 六维闭环质检 + 本地实时 MCP 桥接**：兼容任意 OpenAI 格式接口与本地大模型（不配置 API 亦可完整离线使用）；Harmonia 运行时在本地回环建立带 Token 鉴权的 Live Bridge，外部标准 MCP 客户端（`cd app && npm run mcp`）可直接操控正在打开的工程。

### 2. Pro Console 专业调音台与全槽位拖拽
- **6 槽可见 Insert FX 机架**：每条通道直接呈现 6 枚硬件风格插入槽，点 LED 指示灯即时旁通（零整页 DOM 重建），支持上下拖拽调序。
- **Sticky 右侧主控总线（Master Strip）**：集成实时 **LUFS / True Peak 读数**、**-1..+1 立体声相位相关性表**、主总线 **SG-1 激励器** 与母带限幅。
- **IEC 对数 dB 推子（+6 dB 余量）+ −3 dB 恒定功率双极声像 + M/S 立体声宽度 + 极性反相 `Ø`**。
- **高一致离线导出管线**：实时播放、前台/后台导出与分轨导出共享同一套混音图与鼓件分总线，支持 WAV（16/24/32-bit float + TPDF 抖动）、FLAC、M4A/AAC 与 DSD64，无中途断连掉轨问题。

### 3. Pro Sampler、16 步步进机与 Pitch Studio
- **Pro Sampler & EDM Glitch Slicer**：拖入本地 `WAV/MP3/FLAC/M4A/OGG` 或抓取工程音轨，提供可视 `IN/OUT` 裁切、零交叉吸附、峰值归一化、倒放、瞬态/等分/节拍/刀片切分、16 枚可互换打击垫与 6 套电音随机切片重排引擎。
- **16 步步进音序器**：支持鼓组与调式旋律拖刷步进、乐器行槽上下拖拽排序、每行底部发光增益条左右直拉调节与多套一键律动模板。
- **全新「歌姬舞台 (Vocal Studio)」**：极简高自动化虚拟歌姬工作站——统一整合本机重音 Teto、DiffSinger AI 歌姬、中/英/日多语开源声库及 **4 位开箱即唱原创歌姬**（澄空 Sora / 琉璃 Lumi / 苍岚 Ren / 暮星 Vesper）；内置 **14 款带实时音高轮廓图的大师调音风格**（AI 拟真、疾走术力口、夜游疾走、明弦流行、治愈抒情、国风戏韵、空灵仙音、耳语轻唱、燃系摇滚、交响美声、R&B 转音、CityPop 爵士、未来电音 Hard-Tune、原声直出）；创新 **2D 声线情绪 XY 调音盘**、**一键大师调校**、**一键智能和声叠唱**与**智能多语种免空格分词填词**。
- **Pitch Studio & `.ustx` 互导**：底部停靠式有机音高气泡精修，支持自动滑音与换气，开放兼容标准 `.ustx` 开源歌声工程格式与本地歌声合成后台预测渲染。
- **全界面可移动槽位 + 无鼠标编曲**：`Q/W/E` 长按延音写入/删除/裁剪、彩色罗马数字调式级数键盘（`I–VII`）、左侧 RPG 装备槽音轨与实时节拍像素舞台。

### 4. 原创像素单块 × 8 段实时 FFT 均衡 × SG-1 激励器
- **9 款原创压铸实体单块**（`HN-2`、`HC-3`、`HD-1`、`HCE-2`、`HPH-3`、`HTR-2`、`HDM-2`、`HGE-7`、`HRV-6`）：大尺寸拉丝金属实体旋钮（44–66px 自适应配比 + 11 刻度环 + 发光 LED 弧）、压铸锤纹机身与四角固定螺丝、真实信号连线、脚踏旁通开关、一键 **A/B 干湿直通对比**、0 闪烁实时切换与串联顺序拖拽。
- **8 段 60fps 实时对数 FFT 参量均衡器**：实时频谱叠加峰值包络，悬停/拖拽频点动态显示 `FREQ · GAIN · Q`。
- **SG-1 四档多段谐波激励器**：对称四档并联激励预设，支持通道级与主总线级启用。

---

## 快速开始

需要 Node.js 20+：

```bash
cd app
npm install
npm run build
npm start
```

### 测试与双平台打包

```bash
cd app
npm test                    # 264 项核心单元测试（含歌姬舞台 14 风格/内置歌姬、离线导出完整性、Pro Sampler、Agent 2.0、乐理 2.0、音高精修、USTX、Master LUFS）
npm run mcp                 # 启动内置零依赖 MCP Server v2.1.0（自动对接正在运行的 Harmonia 实时桥接）
npm run check:bg-export     # 真实 Electron 后台离线渲染与编码验收
npm run check:pedals        # 效果器链真实 DSP 音频渲染验证
npm run package             # 打包 macOS Apple Silicon (.app)
npm run package:win         # 打包 Windows x64（免安装目录 + 便携 ZIP + NSIS 安装程序）
```

> 说明：内置 SoundFont 音色库（`museline-core.sf2`）与第三方受限声库未纳入 Git 仓库，可在本地运行 `npm run soundfont` 生成，或放置于 `app/assets/soundfonts/`。

---

## 声明

HARMONIA · 和律为独立开源软件项目。软件内所有音频引擎、效果器算法、音色合成器与界面视觉素材均为原创独立实现，与任何第三方音频软硬件厂商或商业品牌无隶属、合作或背书关系。
