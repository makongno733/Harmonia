# HARMONIA · 和律 `v2.0.0` Flagship

> **官网下载与在线试听**：**https://harmonia.kongnoma279.com** ｜ **GitHub Releases**：[v2.0.0（macOS + Windows）](https://github.com/makongno733/Harmonia/releases/tag/v2.0.0)
>
> **An AI-native, pixel-art pro digital audio workstation.**
>
> **HARMONIA · 和律 `v2.0.0` 旗舰版**是一款将专业音乐制作工作流与原创像素硬件美学融为一体的跨平台桌面 DAW（支持 macOS Apple Silicon 与 Windows x64）：深度融合 **Super Music Agent 2.0（36 项全栈 DAW 工具 + 眼睛读乐谱 + 耳朵听混音 + 12 套大师 Skill + 真 SSE 流式 + 双向实时 MCP 桥接）**、**FL Studio 极速编曲交互与可拖拽/横拉增益 16 步步进音序器**、**Pro Sampler & EDM Glitch 采样剪裁切片机**、**Cubase 紧凑高密度通道条与 6 槽可拖动 Insert FX 调音台（含 Sticky Master LUFS / 立体声相位表）**、**Cakewalk 专业录音与多 Take 分层**、**底部无缝对接 Celemony Melodyne 歌声修音工作台**、**真 BOSS 可拖动串联压铸单块 + FabFilter Pro-Q 60fps 实时 FFT 曲线 EQ + FL Soundgoodizer 居中巨型金旋钮**、**Kontakt 音源机架（含东方 ZUN 号与 2 八度试听琴键）**、**OpenUtau `.ustx` 双向互导 & DiffSinger 常驻 AI 歌声引擎**，以及 **13 位可自由排位随节拍律动的像素伴舞小人**。

---

## `v2.0.0` 旗舰实机界面预览

### 1. Pro Console 专业调音台：6 槽可见 Insert FX 机架 + Sticky Master LUFS / 立体声相位表 + RPG 轨槽
![专业调音台与主工作台](evidence/ui-v2.0.0/01-pro-console-workspace.png)

### 2. 底部无缝对接 Celemony Melodyne 歌声修音工作台（有机波形音高泡泡 · 6 大修音工具 · 零原生表单控件）
![底部对接 Melodyne 修音工作台](evidence/ui-v2.0.0/02-melodyne-vocal-studio.png)

### 3. FL Studio Channel Rack 16 步步进音序器 + Super Music Agent 2.0（36 工具 · 12 大师 Skill · SSE 流式 · 0–100 六维自检）
![FL 步进音序器与 Super Music Agent 2.0](evidence/ui-v2.0.0/03-fl-rack-and-agent2.png)

### 4. 真 BOSS 压铸单块（CHECK 灯 / 拇指螺钉 / 橡胶脚踏）+ FabFilter Pro-Q 实时 FFT + FL Soundgoodizer 巨旋钮
![BOSS 单块 + Pro-Q + Soundgoodizer](evidence/ui-v2.0.0/04-boss-fabfilter-soundgoodizer.png)

### 5. Kontakt 风格旗舰音源机架 · 东方 ZUN 号（SC-88 铜管内核）+ 2 八度实时试听琴键
![Kontakt 音源机架与东方 ZUN 号](evidence/ui-v2.0.0/05-kontakt-zunpet-keyboard.png)

### 6. `⌘K` / `Ctrl+K` 全局命令面板 + 5 套专业工程模板 + Web MIDI 硬件键盘支持
![全局命令面板](evidence/ui-v2.0.0/06-command-palette.png)

### 7. Pro Sampler & EDM Glitch Slicer 采样剪裁与电音随机切片工作站
![Pro Sampler 与电音切片机](evidence/ui-v2.0.0/07-pro-sampler-edm-slicer.png)

---

## `v2.0.0` 旗舰核心特性

### 🤖 Super Music Agent 2.0（真正会听、会看、会写动机、会混音的 AI 制作人）
- **36 项全栈 DAW 工具**：不再只是写几轨音符——完整覆盖轨道/音色/乐理/效果链/混音/母带/Pro-Q 8 段参量均衡/BOSS 单块/Soundgoodizer/Melodyne 颤音弯音/自动化曲线/段落 Marker 标记/歌声填词与调音。
- **「眼睛」读乐谱（`read_notes`）+「耳朵」听混音（`analyze_mix_audio`）**：Agent 可实时读取任意音轨的紧凑音高记谱（`C4:0:0.5:96`），并通过离线真实 PCM 渲染测算 **LUFS 响度、True Peak 峰值、立体声相位相关性、频段能量平衡与掩蔽问题**。
- **灵魂动机驱动作曲（Music Theory 2.0）**：支持大模型写出核心 2–4 小节音乐动机（`write_motif`），再由本地乐理引擎按 `A-A'-B-A''` 与声部对位规则进行和声展开，并支持 **16 套风格和声进行**（东方 ZUN、术力口疾走摇滚、CityPop、泽野史诗、吉卜力、EDM/Trap 等）、**10 种和弦织体**、**8 种贝斯走法**与 **12+ 套鼓组风格**。
- **12 套大师 Skill + 自定义 Skill + 创作偏好记忆**：内置 `东方/ZUN`、`术力口`、`日系/ACG`、`CityPop`、`爵士/LoFi`、`史诗配乐`、`吉卜力`、`摇滚/电音`、`人声调校`、`混音母带`、`严苛质检`、`编曲 SOP`，支持在面板内一键新建自定义 Skill。
- **真 SSE 流式输出 + DeepSeek R1 思考链 + 严苛 0–100 六维闭环**：支持实时逐字流式吐字与可折叠 `🧠 深度思考过程`；开启多轮闭环后自动进行 **和声 / 旋律动机 / 织体 / 混音动态 / 编曲结构 / 人声对齐** 六维评分（未达 85 分自动修复），彻底移除低配本地模板劫持（默认直连用户配置的云端 / 本地模型）。
- **双向实时 MCP Server v2.1.0**：Harmonia 运行时在本地回环建立带 Token 鉴权的 Live Bridge，外部 Claude / Cursor / Antigravity 等 MCP 客户端（`cd app && npm run mcp`）可直接操控正在打开的 Harmonia 工程、实时试听与编辑。

### 🎚️ Pro Console 专业调音台与丝滑零重建交互
- **6 槽可见 Insert FX 机架**：每条通道直接呈现 `Pro-Q / HC-3 / HD-1 / HCE-2 / HDM-2 / SG-1` 六枚硬件风格插入槽，点 LED 指示灯即时旁通（**0 次整页 DOM 重建**），点槽名直达对应效果器。
- **Sticky 右侧主控总线（Master Strip）**：右侧固定主总线集成实时 **LUFS / True Peak 读数**、**-1..+1 立体声相位相关性表** 与主总线 **Soundgoodizer `A/B/C/D`**。
- **IEC 对数 dB 推子（+6 dB 余量）+ −3 dB 恒定功率双极声像 + 立体声宽度 + 极性反相 `Ø`**，配备 `智能混音`、`清独奏`、`清峰值` 工具栏与顶栏实时迷你电平 + 复音 LCD。
- **零整页重建性能架构**：轨道静音/独奏、Insert 旁通、底部 `钢琴窗 | Melodyne | 步进机` 切换、推子释放与步进机点击均原地局部更新 DOM，彻底消除闪烁与事件监听器泄漏。

### 🎤 底部无缝对接 Celemony Melodyne + FL Channel Rack + 专业工作流
- **无缝多标签下区停靠坞（Lower Zone Dock）**：底部一键切换 `钢琴窗 | Melodyne | 步进机 | 采样器`，无需弹窗即可原位编辑。
- **Pro Sampler & EDM Glitch Slicer 采样工作站**：拖拽导入下载的 `WAV/MP3/FLAC/M4A/OGG` 或一键抓取工程音频轨，提供可视 `IN/OUT` 裁切幕帘、淡入淡出斜线、零交叉吸附、峰值归一化、全/单片倒放、瞬态/等分/节拍/双击刀片切分、16 枚可拖拽互换打击垫、单片横拉增益/音高/声像/滤波条，以及 **6 大电音随机切片/Glitch 故障重排引擎**（Future Bass / Breakbeat / Glitch / Vocal Chop / Trap 1/32 / 电音混沌）。
- **FL Studio 2024 风格 16 步步进音序器**：支持 8 部件鼓组 / 调式旋律拖刷步进录入、**乐器行槽上下拖拽排序**、**每个乐器正下方发光色条直接左右拖拽调节实时增益**、`M1–M8` 快速切小节与 7 套一键律动模板（东方疾走、疾走摇滚、EDM 四拍、CityPop、Lo-Fi、Trap 808、Jazz Swing）。
- **全软件「可移动槽位」与直觉交互**：左侧 RPG 音轨槽上下拖动排序 + 底部 RPG 能量条左右拖动调音量、混音台通道槽左右拖动排序 + 6 槽 Insert FX 上下拖动排序、BOSS 单块跨行拖动调整串联顺序、采样 16 垫互换、像素伴舞小人自由排位、顶部 BPM 垂直拖动调速。
- **OpenUtau `.ustx` 双向互导 & DiffSinger 后台预测渲染**：直接导入/导出标准 OpenUtau `.ustx` 工程；编辑歌声后 380ms 自动防抖后台预渲染，按下空格即刻响起清澈人声；内置 **SynthV AI / 疾走电音 / 摇滚张力 / 抒情气声** 全自动调音预设与跨语种字形路由。
- **随安装包内置示范曲**：安装包 `demos/` 目录内置商业级 13 轨重制示范曲《Alice Maestra · 紅蓮の魔導交響曲（ZUN号力量金属 × 重音Teto）》完整 `.teamo` 工程与 192kbps 母带 `.mp3` 试听。
- **专业效率全家桶**：`⌘K / Ctrl+K` 全局命令面板、5 套一键开箱专业工程模板、Web MIDI 硬件键盘即插即用、Cakewalk 专业预备拍 / 穿插录音 / 多 Take 分层，以及 Kontakt 机架内置 **2 八度可演奏试听琴键**（搭配东方 ZUN 号与爵士 The Lick 试听）。

### 🎸 BOSS 实体压铸单块 + FabFilter Pro-Q 实时 FFT + FL Soundgoodizer
- **BOSS 压铸工业比例单块**：9 款压铸单块（`HN-2`、`HC-3`、`HD-1`、`HCE-2`、`HPH-3`、`HTR-2`、`HDM-2`、`HGE-7`、`HRV-6`）配备居中 `CHECK` 红灯、两侧 1/4" 铬色插口、银色大拇指螺钉、滚花旋钮与居中防滑橡胶脚踏开关。
- **FabFilter Pro-Q 实时 60fps 对数 FFT 频谱均衡**：播放时叠加平滑实时频谱与峰值保持包络，悬停/拖拽频点显示动态 `FREQ · GAIN · Q` 浮窗。
- **FL Soundgoodizer 居中巨型金旋钮**：92px 居中拉丝金盘，左右对称排布 `A / B / C / D` 四档并联多段谐波激励预设。

### 🎮 原创像素美学 · 无鼠标编曲 · 13 位像素伴舞
- **RPG 角色装备槽式音轨头**（内置像素乐器插画 + 实时电平能量槽）、**无鼠标钢琴窗快捷键**（`Q/W/E/A/R/D/Z/X/C/V` + 长按 `Q` 自然延音）、**彩色纯罗马数字调式级数键盘（`I–VII`）**、哥特体 `Harmonia` 标志与像素时间码。
- **13 位高分辨率像素伴舞小人**：东方 Project 5 位（八云紫 / 八云蓝 / 铃仙 / 琪露诺 / 十六夜咲夜）+ 虚拟歌姬（洛天依 / 言和 / IA）+ 神椿 V.W.P 五人组，停靠在快捷键栏旁随节拍律动。

---

## 快速开始

需要 Node.js 20+：

```bash
cd app
npm install
npm run build
npm start
```

### 测试、实机视觉验收与双平台打包

```bash
cd app
npm test                    # 252 项核心单元测试（含 Pro Sampler/EDM Slicer、Agent 2.0 36 工具、乐理 2.0、Melodyne、USTX、Master LUFS）
npm run mcp                 # 启动内置零依赖 MCP Server v2.1.0（自动对接正在运行的 Harmonia 实时桥接）
npm run check:ui-v120       # 11 项真实 Electron 窗口 UI / 专业推子 / 响应式 / Win32 分支验收
npm run check:pedals        # 效果器链真实 DSP 音频渲染验证
npm run check:pedals-ui     # 10 效果器 / 27 旋钮 / BOSS + Pro-Q + Soundgoodizer 界面验收
npx electron --no-sandbox scripts/flagship-qa-capture.cjs  # 硬门禁零整页重建 + 6 视图实机截图验收
npm run check:diffsinger    # DiffSinger 常驻守护进程与多语种推理验收
npm run package             # 打包 macOS Apple Silicon (.app)
npm run package:win         # 打包 Windows x64（免安装目录 + 便携 ZIP + NSIS 安装程序）
```

> 说明：内置 SoundFont 音色库（`museline-core.sf2`，约 200 MB）与第三方受限声库未纳入 Git 仓库，可在本地运行 `npm run soundfont` 生成，或放置于 `app/assets/soundfonts/`。

---

## 目录结构

| 目录 | 说明 |
|---|---|
| `app/src/` | 渲染进程源码：DAW 主工作台、`agent-api.mjs`（36 项 Agent 工具 + 音频听觉分析）、`ai-skills.mjs`（12 大师 Skill + 自定义技能）、`music-theory.mjs`（乐理 2.0 动机展开）、`melodyne.mjs`（Docked Melodyne 修音台）、`step-sequencer.mjs`（FL 16 步步进音序器）、`ustx.mjs`（OpenUtau `.ustx` 双向解析）、`pro-studio.mjs`（`⌘K` 命令面板 + 5 模板 + Web MIDI）、`console-math.mjs`、`pedalboard.mjs`、`pixel-art.mjs`、`dancers.mjs`、`mix.mjs`、`audio.mjs`、`vocal/` |
| `app/electron/` | Electron 主进程（SSE 流式 `ai:chat` + Live MCP Loopback Bridge）、`diffsinger.cjs` 常驻守护桥接、`mcp-server.cjs`（v2.1.0 实时/离线 MCP）、`safeStorage` 安全凭据、语音转写与跨平台标题栏 |
| `tools/` | `diffsinger_render.py`（OpenVPI 4 模型 DiffSinger 常驻推理 + 跨语种 G2P） |
| `app/tests/` | 250 项自动化单元测试 |
| `app/scripts/` | 构建、macOS / Windows 打包与 Electron 实机硬门禁验收脚本 |
| `docs/` | 需求总纲与设计文档（含 [全量提示词汇总与旗舰重构总纲](docs/HARMONIA-全量提示词汇总与旗舰重构总纲.md)） |
| `evidence/ui-v2.0.0/` | `v2.0.0` 旗舰版 6 张实机验收截图 |
