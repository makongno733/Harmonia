# HARMONIA · 和律 1.1.26 交接

## 在本项目继续

工作目录是 `/Users/makongno/Documents/ChatGPT/music`，Electron 源码在 `app/`。这是本机既有项目。先核对工作区和 Git 状态，继续使用现有源码与依赖。当前 macOS 入口是根目录的 `Harmonia.app`，旧入口 `Kithara.app` 和 `Museline.app` 转到同一个新版。

本轮完成

- 项目名称改为 **HARMONIA · 和律**，界面用深紫黑与古金、像素里拉琴图标及古希腊洋馆风景。开屏有短动画，可恢复草稿、打开最近项目、新建或打开示例。保存按钮是像素软盘，播放时间码和编排、钢琴窗时间尺使用内置数字字体。
- 新工程默认后缀 **.teamo**，取自 *te amo*。继续兼容 **.museline** 的打开、拖入、启动联动和原位保存。底层 JSON 的 `format: "museline"`、Bundle ID `com.kongnoma.museline` 与用户数据路径继续沿用。
- 钢琴窗、混音台和主要音频工具面板支持占满工作窗口；关闭在左、全屏在右，Esc 恢复。声部删除区为红色像素浪，整行与时间轴片段一起向左抽离，删除可撤销。
- 实时 PCM 可跟随系统，或设 44.1、48、88.2、96、176.4、192 kHz。应用内部自绘采样率选择，显示 AudioContext 实际采样率。WAV / FLAC 支持相同 PCM 档位；DSF 为从 176.4 kHz PCM 编码的 2.8224 MHz、1-bit DSD64。
- 歌声轨默认有「明弦 · 流行主唱」，也可选「原始声库」。新落笔默认是当前语言的 ah 元音，点击琴键或选中现有音符都会按谱面音高试听同一元音。有适用的本机声库时优先用真实采样，空白环境有本地合成元音试听。Tab / Shift+Tab 逐音符填词。
- `Alice Maestra` 完整示范为 141 小节、10 条声部、11 段日文歌声和 172 个填词音符。主旋律取自本机内置 MIDI 的钢琴 A 上声部，音级保留，按歌声音区转位；保留间奏和尾奏，重新调整 EQ、声像、压缩、发送及总线混响。独立工程与修订 MIDI 在 `dist/v1.1.26/`。原始 MIDI 在 `app/assets/demo/alice-maestra.mid`，实际歌声由本机 UTAU 声库提供。示范歌声使用本机可选的重音テト CV。

## 下一轮任务

请生成并验证 **Windows 64 位（x64）** 版本。交付 `Harmonia-Setup-x64.exe` 和可直接运行的 Windows x64 便携 ZIP，并给出完整路径、版本与实际完成的验证。现有 Apple Silicon 和两个工程后缀继续可用。

1. 核对 `app/package.json`、`app/scripts/build.mjs`、`app/scripts/package.mjs`、`app/electron/main.cjs` 和 preload。Darwin 打包已有 `ditto`、`codesign`、`PlistBuddy`、`.icns` 和系统 `afconvert`。为 Windows 增加独立分支或入口、x64 Electron runtime、Windows 资源图标 `.ico`、适合本项目的安装器及卸载设置。
2. 将有效菜单快捷键与 renderer 的 ⌘ 语义映射到 Windows 的 Ctrl。检查右 Alt、Esc、Shift+Tab、撤销／重做、连续落笔和钢琴窗编辑。preload 的 `platform` 当前写死 darwin，改成实际平台。保留项目格式和文件夹数据隔离。
3. 实测 Windows 从 Explorer 双击或拖入 `.teamo` 和 `.museline`、文件关联、保存和恢复、副进程音频导出、默认音频设备和至少 44.1 / 96 kHz、可用的声库浏览、本地 ah 试听、示范曲及重新打开项目。Windows M4A 需要可用的 AAC 路径，检查可分发依赖并按真实能力展示；WAV、FLAC、DSF 共用已有跨平台编码。对 DiffSinger 检查 Python 与 `Scripts/python.exe` 的探测、非 ASCII 安装位置与本地声库路径。
4. 使用独立测试 profile 执行单元、真实窗口和包体验证。macOS work harness 的直接 Electron 子进程曾在嵌套沙箱里退出；本轮用签名包的隔离副本在真实窗口检查了开屏、最近工程、声部删撤、试听、全屏和采样率。Windows 必须实际运行测试包，记录启动、交互与导出结果。
5. 保留用户作品、声库、MIDI 源素材、回滚工程及已生成的 macOS 正式包。结束时更新版本及交付链接。

曲目底稿是 ZUN《东方幻想乡》第四关关卡曲《Alice Maestra》的 SC-88 Pro MIDI。新增日文词为本次示范工程的编配。


## 本轮交付状态（Windows x64）

- 已按上文要求生成 Windows x64 版本，版本号保持 **1.1.26**。产物在 `dist/v1.1.26/`：`Harmonia-Setup-x64.exe`、`Harmonia-1.1.26-win-x64-portable.zip`、`Harmonia-1.1.26-win-x64/`、`SHA256SUMS-Windows-1.1.26.txt`。
- 用户说明见 `docs/HARMONIA-Windows-使用说明.md`；改动清单、实际测试与未完成验证见 `docs/HARMONIA-1.1.26-Windows-x64-交付说明.md`。
- 关键适配：真实平台探测、Windows 菜单与 `CmdOrCtrl`/`Ctrl` 语义、标题栏 overlay 原生按钮、`second-instance` 文件打开、路径与非法文件名处理、后台导出文件关闭后再改名、M4A 的 FFmpeg 回退与能力提示、DiffSinger 的 Windows `Scripts\python.exe` 探测。
- 验证边界：本机只有 macOS。196 项 Node 测试、渲染层 win32 分支（强制平台）与打包/结构校验通过；安装、启动、卸载、音频、声库、DiffSinger、M4A 等 Windows 实机项**尚未验证**，需按使用说明第六节在 Windows 上确认。


## 后续任务：UI 全面重构

下一轮请按 `docs/下一位AI_UI全面重构提示词.md` 执行：保留全部功能与跨平台行为，重新设计整套界面、设计系统与滚动/推子/旋钮等动效，解决“AI 味太重”的问题，重点实现类似 FL Studio Smooth Scrolling 的平滑滚动与高级手感。该提示词是自包含的，可直接交给下一个 AI。
