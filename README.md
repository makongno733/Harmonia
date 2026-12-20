# HARMONIA · 和律

> **兼具专业音乐制作能力、像素艺术硬件美学与 AI 原生自主创作的跨平台桌面音乐工作站（DAW）**

**HARMONIA · 和律**（当前版本 `v1.2.4`）是一款基于 Electron 与 Web Audio DSP 构建的原创音乐工作站，支持 macOS 与 Windows。它打破了传统 DAW 千篇一律的冰冷面板，将**实体硬件单块效果器质感**、**RPG 角色装备槽般的像素乐器音轨**、**专业钢琴卷帘窗/鼓组/混音台**与**内置 AI 音乐创作 Agent（支持自然语言与语音控制）**融为一体。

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

### 🤖 AI 原生音乐创作 Agent 与语音控制
- **多模型安全接入**：原生支持 **DeepSeek**、**OpenAI** 兼容接口及 **本地 Ollama / LM Studio**；内置 API 连接测试；API Key 仅通过系统安全凭据存储（Electron `safeStorage`）加密保存，绝不明文写入工程文件、日志或前端代码。
- **内置可展开 AI 创作助手**：支持多轮对话编辑与**自主创作模式**，能读取当前工程状态、分析音轨与选区，并直接调用 Harmonia 内部 16 项结构化 DAW 工具完成真实工程操作。
- **独立语音控制**：内置麦克风语音输入按钮，语音识别模块与语言模型解耦，支持“语音 → 文字 → Agent 工具调用 → 工程修改 → 试听反馈”闭环，并预留本地 Whisper 扩展接口。
- **本地音乐理论与算法生成引擎**：由大模型负责创意规划与工具编排，由本地乐理引擎（调式、罗马数字和弦、声部进行、旋律轮廓、贝斯线、GM 鼓组与多段落歌曲结构）生成高质量、可编辑的多轨 MIDI 工程，大幅降低 Token 消耗。
- **安全与可控**：支持停止生成、防无限循环、Token 与预估费用透明显示、运行前自动工程快照、破坏性操作二次确认、全部操作纳入 `⌘Z / Ctrl+Z` 撤销重做栈，且严禁执行任意系统命令。

### 🎼 专业 DAW 创作与混音能力
- **线性编排 + 关联 Pattern**：支持自由缩放、阻尼平滑滚动、循环选区、剪刀剪切与歌词带。
- **钢琴卷帘窗 & GM 鼓组编辑器**：自动识别鼓轨并切换 GM 打击乐部件视图（底鼓/军鼓/闭镲/吊镲等）；支持调性音阶吸附、自动和声、吉他扫弦引擎、力度与弯音/CC 控制器通道、禅定键盘编辑模式。
- **紧凑/常规双模式混音台 & 多格式导出**：实时电平表、声像、发送、8 段交互式参数均衡；支持 `.teamo` / `.museline` 工程存取、MIDI、WAV、FLAC、DSF 及分轨 Stems 导出。
- **歌声合成扩展**：内置 UTAU（`oto.ini` + TD-PSOLA + 明弦 ClearLead）与可选 DiffSinger 神经歌声接口，自带示例作品 *Alice Maestra · 爱丽丝的魔法*。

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
npm test                    # 213 项核心单元测试（含乐理引擎、Agent API、音频与工程存取）
npm run check:ui-v120       # 11 项真实 Electron 窗口 UI / 响应式 / Win32 分支验收
npm run check:pedals        # 效果器链真实 DSP 音频渲染验证
npm run qa:roundtrip        # 工程保存/加载/迁移往返验收
```

> 说明：内置 SoundFont 音色库（`museline-core.sf2`，约 200 MB）未直接纳入 Git 仓库，可在本地运行 `npm run soundfont` 生成，或放置于 `app/assets/soundfonts/`。

---

## 目录结构

| 目录 | 说明 |
|---|---|
| `app/src/` | 渲染进程源码：DAW 工作台、像素艺术资产（`pixel-art.mjs`）、单块效果器（`pedalboard.mjs`）、乐理引擎（`music-theory.mjs`）、Agent API（`agent-api.mjs`）、语音控制（`voice-control.mjs`）、DSP 混音与合成引擎 |
| `app/electron/` | Electron 主进程、安全凭据存储（`safeStorage`）、文件/导出/AI IPC 与跨平台标题栏配置 |
| `app/tests/` | 213 项自动化单元测试 |
| `app/scripts/` | 构建、打包（macOS DMG / Windows NSIS）与 Electron 实机验收脚本 |
| `docs/` | 架构路线与版本交付文档 |
| `evidence/ui-v1.2.4/` | 最新版本实机界面验收截图 |
