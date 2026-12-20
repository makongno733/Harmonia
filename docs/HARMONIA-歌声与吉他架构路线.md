# HARMONIA · 和律 歌声与吉他工程架构与演进路线（v1.2.1）

本文档基于对 `app/src/vocal/`、`app/electron/diffsinger.cjs`、`tools/diffsinger_render.py`、`app/src/pedals.mjs`、`app/src/mix.mjs`、`app/src/tools.mjs` 及本地依赖许可的实际代码核验，明确当前能力、真实边界与可执行演进框架。

---

## 一、歌声系统（UTAU + DiffSinger → Vocaloid 6 体验方向）

### 1. 术语核实与当前集成状态
用户口述的「五踏五」经代码核实为 **UTAU**（开源/免费拼接歌声标准）。当前项目实际集成三层歌声能力：

1. **UTAU 引擎（内置 JS TD-PSOLA，`app/src/vocal/render.mjs`、`oto.mjs`、`phonemes.mjs`）**
   - 支持本地扫描与加载用户自备 `oto.ini` + WAV 声库（UTF-8 / Shift-JIS / GBK 解码）。
   - 支持 12 语种别名推导（日/中/英/法/德/意/西/葡/拉丁/俄/韩/原样）、手动音素比例拖动、手绘 `PIT`/`VIB` 曲线、`OPE`/`BRE`/`DYN` 表情。
2. **明弦 ClearLead（`app/src/vocal/lead.mjs`、`pitch.mjs`）**
   - 并非独立 AI 模型，而是项目自研的流行主唱渲染预设与声学整形管线（相关对齐 TD-PSOLA + 辅音瞬态保留 + 70Hz 低切 / 4.3kHz 临场感 / 软饱和），默认应用于 UTAU，也可对 DiffSinger 输出做后处理。
3. **DiffSinger 神经歌声引擎（`app/electron/diffsinger.cjs`、`tools/diffsinger_render.py`、`tools/g2p.py`）**
   - 通过本机 Python（`onnxruntime` + `numpy`）运行 ONNX 声学模型与 NSF-HiFiGAN 声码器（本地测试声库为未随包分发的 OpenVPI 格式 **Chiaki**）。
   - **许可核查**：`onnxruntime`（MIT）、`numpy`（BSD-3）、CMUdict（BSD-2）、Chiaki 声码器（Apache-2.0）；Chiaki 声库本体允许商业音乐使用（需署名 `Vocal: Chiaki`）但**禁止再分发权重**，因此不打包进安装包，由用户本机配置。

### 2. 对标 Vocaloid 6 的真实差距
| 维度 | 当前实现 | Vocaloid 6 标杆能力 | 核心差距 |
|---|---|---|---|
| 音高与滑音 | 仅邻接音符余弦滑音 + 单音符 ±2 半音线性 `pitCurve` | 跨音符连续自由手绘音高轨 + AI 音高预测（Pitch Render） | 未启用 Chiaki 已有 `dspitch/` ONNX 模型；缺少跨音符连续音高画笔 |
| 颤音 | 单一正弦波 + 固定 120ms 淡入 | 多种颤音模板（Normal/Fast/Slight）+ 频率/深度包络曲线 | 缺少颤音风格模板与速度包络 |
| 力度与张力 | 每音符固定标量 `DYN`；DiffSinger `tension`/`velocity` 张量硬编码为 0 | 连续动态（DYN）、气声（BRE）、张力（Tension）、咆哮（Growl）自动化轨 | DiffSinger 推理未传入连续参数帧，DYN 仅在后处理做分段增益 |
| 时长与过渡 | DiffSinger 音素等分帧；UTAU 未做 VCV/CVVC 真正双音素交叉淡化 | AI 音素时长预测 + 自然连音过渡 | 未接入 Chiaki `dsdur/` 与 `dsvariance/` 模型 |
| 音色与共振峰 | DiffSinger `gender` 硬编码为 0；`OPE` 仅一阶低通 | 性别/声道长度（GEN）、Voice Color 混合 | 未暴露 `gender` 张量与多声色混合 |
| 多语言与混唱 | DiffSinger 仅暴露 4 语种，中文需无调拼音，日语 romaji 映射不全 | 同一轨内中/日/英无缝混唱、汉字自动注音 | 缺少汉字转拼音词典与句内多语种标注 |

### 3. 分阶段可执行开发框架
- **Phase V1（近期高性价比 · 1–2 周）**：
  1. **打通 DiffSinger 真实表现力张量**：在 `tools/diffsinger_render.py` 中将 `gender`（声道/性别）、`tension`（张力）、`breathiness`（逐帧气声）与 `velocity`（力度曲线）真正传入 ONNX 声学模型，取代硬编码 `0.0`；统一日语 G2P 走 `tools/g2p.py` 修复遗漏假名/罗马音。
  2. **跨音符连续音高轨（Pitch Lane）**：在钢琴窗控制器通道新增连续 `PIT` 曲线层，直接采样到 `pitchOffsetAt()` 与 DiffSinger `f0` 序列。
- **Phase V2（中期 · 3–4 周）**：
  1. **接入 DiffSinger `dsdur` / `dspitch` 预测模型**：当声库目录存在 `dsdur/` 或 `dspitch/` 时，自动生成自然的音素时长与人声演唱音高曲线，并在钢琴窗上以半透明参考线可视化，允许用户二次手绘覆盖。
  2. **中文汉字转拼音 + 句内混唱**：集成轻量 MIT 许可的汉字拼音表，支持直接输入中文歌词与单轨中/日/英混排。
- **Phase V3（长期）**：
  1. **多轨和声 / AI 叠轨（Doubling）与人声转歌声（Audio-to-Vocal）**：复用现有 `pitch.mjs` 哼唱转写提取 F0/包络，迁移到 DiffSinger 歌声轨实现类 Vocalo Changer 体验。

---

## 二、吉他系统（当前能力、v1.2.1 落地与演进路线）

### 1. 当前实现与 v1.2.1 新增落地
- **内置音源**：4 个吉他音色（尼龙弦 `nylon-guitar`、钢弦 `steel-guitar`、清音电吉他 `clean-guitar`、失真电吉他 `distortion-guitar`，基于 MIT 许可 `museline-core.sf2`）。
- **真实 9 级综合效果器链（`app/src/mix.mjs`、`pedals.mjs`、`pedalboard.mjs`）**：
  `GATE（降噪）→ COMP（压缩）→ AMP/CAB（过载 + 三段音色 + 箱体滤波）→ CHORUS → PHASER → TREMOLO → DELAY → 8 段参数均衡（Pro-Q 风格）→ 6 型号真实混响（房间/大厅/板式/箱体/弹簧/门限 + 小/中/大尺寸）`
- **v1.2.1 本轮已落地**：
  1. 混音台统一到顶部单一「音色链」入口并明确显示当前选中轨道；
  2. 重做吉他综合效果器工作台（含实时信号流向指示、统一 Pro-Q 60fps 零卡顿均衡器、6 型号×3 尺寸真实混响实时切换、底部 ADSR 包络坞）；
  3. **吉他扫弦引擎（`strumNotes` in `app/src/tools.mjs`）与吉他常用和弦（强力和弦 `Power 5`、`Sus2`、`Add9`）**：钢琴窗工具栏新增「吉他扫弦：下扫 ↓ / 上扫 ↑」，自动按和弦组错开微小时值并自然衰减尾弦力度，支持撤销。

### 2. 分阶段可执行开发框架
- **Phase G1（近期）**：
  1. **真实箱体冲激响应（Cabinet IR）**：将 `mix.mjs` 中简单的二阶 HPF/LPF 升级为轻量内置合成或 CC0 真实 1×12 / 2×12 / 4×12 箱体 IR `ConvolverNode`；为 `AMP` 新增 3 种不同失真拓扑（Clean Fender / Crunch Marshall / High-Gain 非对称电子管削波）。
  2. **吉他把位和弦库（6 弦 Voicing）**：扩展 `chordNotes` 支持标准调弦（E-A-D-G-B-E）下的开放和弦、大横按（CAGED）与强力和弦把位，避免钢琴式密集排列导致的失真浑浊。
- **Phase G2（中期）**：
  1. **制音与演奏技法（Articulations）**：通过速度分层或低音区键位开关实现手掌制音（Palm Mute，快速低通 + 缩短释放）、泛音、滑弦（Slide）与同弦互斥（单弦只能同时响一个音）。
  2. **扫弦节奏型编辑器**：在钢琴窗工具里提供常见民谣/摇滚扫弦型（如 `D - D U - U D U`），一键生成带强弱拍与切音的扫弦 MIDI。
- **Phase G3（长期）**：
  1. **交互式指板 / 六线谱视图（Fretboard & Tab View）**：与钢琴窗共享同一套 `note` 数据结构，支持变调夹（Capo）与降全音/Drop D 调弦显示。

---

## 三、两个后续 AI 工作者的分工与整合记录

本轮已实际调度两位研究型子代理完成独立排查，并将其成果全部核验并整合进 v1.2.1 实现：

- **工作者 1（FX & Mixer Auditor）**：排查全部混音台重复入口引用、定位参数均衡器拖拽卡顿的 5 项根因、核查全部效果器/混响/ADSR 的真实 DSP 状态（发现了 `reverb` 修改不触发实时图重建、`applyPedalsToTrack` 覆盖 8 段 EQ、混音台条无点击选中事件等关键缺陷）。上述问题已由主开发者在本轮全部修复并验证。
- **工作者 2（Vocal & Guitar Auditor）**：盘点 `app/src/vocal/`、`tools/diffsinger_render.py`、`tools/g2p.py` 与吉他音源/效果器/工具链，核实全部第三方许可证与对标 Vocaloid 6 / 真实吉他制作的差距。成果已整合进本文档与 v1.2.1 吉他扫弦/和弦落地实现。
