# HARMONIA · 和律

> **An AI-native, pixel-art digital audio workstation.**
>
> **HARMONIA · 和律**（当前版本 `v1.2.6`）是一款兼具专业音乐制作能力、像素艺术硬件美学、ACG/东方专用编曲与 AI 原生自主创作的跨平台桌面音乐工作站（支持 macOS 与 Windows）。它打破了传统 DAW 千篇一律的冰冷面板，将**实体硬件单块效果器质感**、**RPG 角色装备槽般的像素乐器音轨**、**无鼠标极速钢琴卷帘窗与彩色调式级数**、**60 款高质量内置 MIDI 音色（含东方 ZUN 号与全演奏法）**、**13 位高分辨率像素伴舞小人**、**OpenUtau 级 VCV / `prefix.map` 歌声合成**与**内置 AI 音乐创作 Agent（Skills / Full Access / 多轮音乐质量自检 / 语音控制 / MCP Server）**融为一体。

---

## 界面预览

### 1. 主工作台：内置 Title + 左侧音轨槽像素乐器 + RPG 能量槽
![主工作台](evidence/ui-v1.2.4/02-main-1440x930.png)

### 2. 原创像素单块效果器链（IN → 单块串联 → OUT）
![像素单块效果器工作台](evidence/ui-v1.2.4/03b-pedalboard-1440x930.png)

### 3. 内置 AI 音乐创作 Agent：自然语言 / 语音自主生成多轨可编辑工程
![AI 创作 Agent](evidence/ui-v1.2.4/10-ai-agent-composed-1440x930.png)

### 4. AI 服务安全配置（DeepSeek / OpenAI / 本地 Ollama）
![AI 服务配置](evidence/ui-v1.2.4/11-ai-settings-1440x930.png)

---

## 核心特性

### 🎸 像素艺术实体单块效果器工作台
- **Harmonia 原创 BOSS 启发式单块设计**：9 级真实 DSP 效果链——`HG-1 GATE`（降噪门）、`HC-2 COMP`（压缩器）、`HD-3 AMP`（失真音箱与箱体）、`HR-4 CHORUS`（立体合唱）、`HP-5 PHASER`（全通相位）、`HT-6 TREMOLO`（振幅颤音）、`HE-7 DELAY`（磁带延迟）、`HQ-8 EQ`（三段/8段 Pro-Q 曲线均衡）、`HV-9 REVERB`（6 型号×3 尺寸真实卷积混响）。
- **所见即所听**：每个单块拥有独立配色、逐像素绘制的徽标、LED 指示灯、1/4" 像素跳线与可踩下切换旁通状态的橡胶脚踏板；所有旋钮与开关直接驱动实时音频引擎。
- **底部 ADSR 包络坞**：合成器轨道实时同步 ENV1 包络，一键进入模块化合成器工坊。

### 🎹 RPG 角色装备槽式左侧音轨设计
- **音轨槽内置像素乐器插画**：根据 MIDI 乐器类型自动匹配专属像素艺术插画（原声钢琴、电钢琴、风琴、指弹贝斯、木吉他、电吉他、架子鼓、小提琴、小号、萨克斯、长笛、合成器、电容麦、打击垫、磁带机），直接呈现在左侧音轨名称下方。
- **实时动态 RPG 能量槽**：静态基准由轨道真实音量驱动（静音归零），播放时接入 Web Audio `AnalyserNode` 实时电平，呈现动态峰值跳动与微光反馈。

### 🤖 AI 原生音乐创作 Agent v2.1（Skills · Full Access · 质量自检 · MCP 互联 · 语音控制）
- **多模型高兼容接入**：原生支持 **DeepSeek**、**OpenAI** 兼容接口及 **本地 Ollama / LM Studio / llama.cpp**；内置 4 级 HTTP 400 自动兼容降级与 `safeStorage` 密文自愈；API Key 仅通过系统安全凭据存储加密保存，绝不明文写入工程文件或日志。
- **6 套专业编曲 Skill 技能库**：内置 **编曲 SOP**、**东方/ZUN 风**、**日系/ACG**、**爵士/Lo-Fi**、**摇滚/电子**、**混音/效果** 六大专业制作技能，支持自动路由与手动一键挂载。
- **Full Access: ON 与 Cadenza 级多轮质量自检**：解锁全部 16 项 DAW 工具、最高 24 步连续自主执行与自动快照安全兜底；内建 `analyzeMusicalQuality()` 客观评估**调式贴合度、离调音数量、力度动态范围、声场宽度与低中频段打架**，并在每轮自检中自动打回精修（最多 3 轮）。
- **KGStudio 式选区快捷变换**：`edit_notes` 内置 **人性化力度与律动（`humanize`）**、**自动修复离调音（`snapToScale`）**、**叠八度（`layerOctave`）**。
- **内置零依赖 MCP Server（`app/electron/mcp-server.cjs`）**：支持 Claude Desktop、Cursor、Antigravity 等外部 AI Agent 通过标准 MCP stdio 协议直接调用 `harmonia_compose_song`、`harmonia_audit_project`、`harmonia_list_skills`（运行方式：`cd app && npm run mcp`）。
- **OpenUtau 级内置歌声合成引擎**：递归加载 `oto.ini`、`prefix.map` 与 `character.txt`，自动识别 `CV / CVVC / VCV` 连续音声库，启用 `prevVowel` 前接元音匹配、固定辅音段（`consonant`）与 `overlap` 余弦交叉淡化。

### 🎼 无鼠标极速编曲、54 款高质 MIDI 音色与像素伴舞舞台
- **零延迟无鼠标钢琴卷帘窗**：支持 `Q` 写入/长按自然延长、`W` 擦除、`E` 可视化剪刀裁剪、`A` 全选、`R` 扫选、`D` 复制、`Z/X` 时值、`C/V` 力度、`[/]` 换轨、`M/S` 静/独，全覆盖 `1/2`–`1/64` 与自由网格。
- **彩色调式级数键盘**：切换任意主音与调式（如 E 弗里吉亚）时，左侧琴键与顶部图例自动高亮根音（`根 I`）及纯罗马数字调内级数（`I`–`VII`）。
- **54 款内置 MIDI 音色与东方 ZUN 号**：8 大分类方块像素名片式乐器选择器、爵士「The Lick」试听、专属东方 Project **ZUN号（`zun-trumpet`）**高能铜管合成引擎与母线/力度音色质感升级。
- **高分辨率像素伴舞小人**：13 位原创高分辨率 `32×44` 像素角色（东方 Project 5 位 + 洛天依/言和/IA + 神椿 V.W.P 五人组），直接停靠在操作快捷键栏右侧，随 BPM 与真实音频电平同步律动。
- **哥特体品牌与自动保存**：哥特体 `Harmonia` 标题、像素 LED 走带时间码与状态栏一键**自动保存**开关；支持 `.teamo` / `.museline`、MIDI、WAV、FLAC、DSF 及分轨 Stems 导出与 UTAU / DiffSinger 歌声合成扩展。

---

## 快速开始

需要 Node.js 20+：

```bash
cd app
npm install
npm run build
npm start
```

### 运行测试与验收套件

```bash
cd app
npm test                    # 235+ 项核心单元测试（含乐理引擎、Agent API、AI Skills、质量分析、OpenUtau 歌声引擎）
npm run mcp                 # 启动内置零依赖 MCP Server（stdio JSON-RPC 2.0）
npm run check:ui-v120       # 11 项真实 Electron 窗口 UI / 响应式 / Win32 分支验收
npm run check:pedals        # 效果器链真实 DSP 音频渲染验证
npm run package             # 打包 macOS Apple Silicon (.app)
npm run package:win         # 打包 Windows x64（免安装目录 + 便携 ZIP + NSIS 安装程序）
```

> 说明：内置 SoundFont 音色库（`museline-core.sf2`，约 200 MB）未直接纳入 Git 仓库，可在本地运行 `npm run soundfont` 生成，或放置于 `app/assets/soundfonts/`。

---

## 目录结构

| 目录 | 说明 |
|---|---|
| `app/src/` | 渲染进程源码：DAW 工作台、像素艺术资产（`pixel-art.mjs`）、像素伴舞（`dancers.mjs`）、单块效果器（`pedalboard.mjs`）、乐理引擎（`music-theory.mjs`）、Agent API（`agent-api.mjs`）、AI 技能库（`ai-skills.mjs`）、语音控制（`voice-control.mjs`）、DSP 混音与合成引擎 |
| `app/electron/` | Electron 主进程、安全凭据存储（`safeStorage`）、macOS/Windows 原生语音转写、文件/导出/AI IPC 与跨平台标题栏配置 |
| `app/tests/` | 214 项自动化单元测试 |
| `app/scripts/` | 构建、打包（macOS DMG / Windows NSIS）与 Electron 实机验收脚本 |
| `docs/` | 架构路线与版本交付文档 |
| `evidence/ui-v1.2.4/` | 最新版本实机界面验收截图 |
