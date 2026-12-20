# HARMONIA · 和律

当前版本 **1.2.0**（Obsidian Studio 界面全面重构 + FL Studio 风格阻尼平滑滚动），面向 macOS 14+ Apple Silicon，并提供 Windows 10/11 x64 构建。macOS 产物在 `../dist/v1.2.0/Harmonia-darwin-arm64/Harmonia.app`（根目录 `Harmonia.app` 指向最新版本，旧版 `../dist/v1.1.26/` 完整保留）；Windows 见 `../docs/HARMONIA-Windows-使用说明.md` 与 `../docs/HARMONIA-1.2.0-UI重构交付说明.md`。开屏可恢复上次编辑、打开最近工程、打开其他文件、新建工程或进入示例。新工程默认保存为 `.teamo`，旧 `.museline` 工程仍能打开并原位保存，已有 Museline 数据目录继续沿用。

支持钢琴窗、关联 Pattern、线性编排、总览背景音符、调式辅助、力度/弯音/踏板/表情和撤销重做。拖动空白写音符，拖中部移动、边缘改时值，Option 拖动复制，Shift 框选。触控板定位后可单独按 Command 落笔、Delete 删除指针下音符。空格播放，⌘S 保存，⌘Z 撤销；悬停控件查看操作、快捷键和后续建议，Esc 关闭提示。

21 个内置采样乐器，支持用户 SF2 多库、有限 SFZ region、采样文件夹、瞬态/网格切片、鼓垫与种子随机重排。编曲界面：声部行可直接改名、M/S 字母静音独奏、每行「预录」后一次哼唱同步写进多条声部；走带只留一个撤销键（右键重做）；音色链 10 级（包络/降噪/压缩/音箱/合唱/相位/颤音/延迟/均衡/混响），入口在混音台；钢琴窗有剪刀切分与自动和声（预设+半音偏移）。歌声链路支持 UTAU oto.ini，钢琴窗双击音符即可填词（12 种语言的别名推导：日/中/英/法/德/意/西/葡/拉丁/俄/韩/原样），真实 Teto 声库仍需验收。

“合成器工坊”支持振荡器、噪声、滤波、包络、LFO、放大、混合与输出模块，编辑连接、试听、预设、JSON 导入导出。设计随轨道保存，播放与导出共用发声路径；参数修改作用于后续触发音符。

Reface ZIP 和解压参考资料在 `incoming/reface-studio/`。仅支持基础设计近似转换，导入前显示说明；DCO 等未支持模块明确拒绝。包内没有引擎源码/代码复用许可；工坊为独立 Web Audio 实现，不是 Reface 引擎移植，不提供 VST3 导出。

每轨参数 EQ、压缩、声像、发送，共享混响与主限制器；音量/声像/发送自动化。声像、发送、压缩、混响和工坊参数使用旋钮，音量保留推子。旋钮上下拖动、Shift 精细、双击/Home 复位、方向键微调，也可直接输入数值。

后台音频导出支持 WAV/FLAC、44.1/48/96 kHz、适用位深、声道与范围设置和取消；另有 MIDI 与分轨输出。MP3、完整 SFZ、时间拉伸、动态 EQ/侧链/Lookahead、原生 AU/VST 宿主仍未完成。输出设备跟随系统默认；硬件 MIDI 和真实录音待进一步验收。

开发：在 app/ 执行 `npm test`、`npm run build`、`npm run package`。打包从 package.json 读取版本，复用本地 Electron。0.26 的 95 项单元测试通过，隔离 Electron 界面检查及三个采样率音频实测报告在 `../evidence/refinement-0.26.0/`，不等于所有功能和硬件均已重新验收。

继续推进正式版请读 `../docs/下一位AI_v1.0.0正式版接手提示词.md`。依赖及内置音色许可证随资源保留。

## 0.40.0 播放准备与真实声库验证

播放前显示歌声合成进度，准备完自动开始；再次按空格、停止或进度条取消都能撤销等待中的播放。准备期间编辑工程会取消旧快照的播放。分句之间让出事件循环，取消在分句边界生效，单句内部目前仍是同步计算。

缓存增加音高曲线、力度和输出采样率，表情参数顺序不再影响命中；缓存命中仍保留缺失发音警告。播放启动不再清空已经加载的采样、演奏控制和节拍器设置。

真实 UTAU 声库回归（需要可启动 Electron 的桌面环境）：

```sh
KITHARA_VOICEBANK_PATH='/绝对路径/真实声库' KITHARA_VOICEBANK_LANGUAGE=ja KITHARA_VOICEBANK_LYRICS='か さ に' npm run check:real-voicebank
```

可选 `KITHARA_VOICEBANK_PITCH` 指定参考录音音高，默认 57。脚本仅使用当前自研 UTAU 渲染器，不支持 DiffSinger 模型；请填与声库匹配的歌词。结果与试听 WAV 写入终端报告的临时输出目录，不复制或分发声库。非静音检查通过仍需人工验收发音。

本轮 139 项 Node 测试通过并已打包。Electron 验证进程在 macOS 应用注册/初始化阶段 SIGABRT，未进入离线音频测试；没有宣称本版真实窗口或浏览器音频验收通过。尚未安装真实 Teto/Chiaki 或接入上游 AI 引擎。

## 1.1.12 桌面验收脚本（`npm run check:desktop`）

把「打包后在真实窗口点一遍」固化成可重复执行的命令，而不是每次都靠人眼：

```sh
npm run check:desktop                      # 验收 dist/<package.json 版本>/
npm run check:desktop -- --app <某个 .app>  # 换一个包
npm run check:desktop -- --out /tmp/qa     # 截图与 report.json 输出目录
npm run check:desktop -- --keep            # 保留临时 userData（排障）
```

它会用**独立 `KITHARA_USER_DATA`** 启动打包后的二进制（不碰用户真实数据目录），通过 CDP 驱动真实窗口，37 条断言覆盖：版本号、窗口可见/有焦点、歌姬头像显隐与 CC0 像素图、歌姬面板、面板与混音台互斥、混音台声像拖动与撤销、窄窗紧凑模式（推子收窄、整排放进视口、无横向滚动）、宽窗不切紧凑、1100×740 无横向溢出、双击音符填词（含中文/韩文/俄文与语言下拉覆盖）、声部行删除按钮悬停无方框（像素级）。截图与 `report.json` 落在输出目录，失败以非 0 退出。

一条命令跑完整条发布链路（构建 → 单测 → 打包 → 验签 → 桌面验收 → 归档证据），任何一步失败以非 0 退出：

```sh
npm run verify:release                    # 全流程
npm run verify:release -- --skip-build    # 复用已有 build
npm run verify:release -- --no-package    # 只验已有 dist 包
```

两条踩过的坑写在脚本注释里：

1. **必须带 `--no-sandbox`**：自动化 harness 自身跑在 seatbelt 沙箱里，Chromium 的嵌套沙箱初始化会失败（`sandbox initialization failed` → GPU 进程崩 → `FATAL` → SIGABRT）。这解释了此前「Electron 验证进程在 macOS 应用注册/初始化阶段 SIGABRT」的现象——是启动环境限制，不是包的问题。
2. **不要用 `Page.captureScreenshot` 的 `clip`**：它会返回过期子区域（同一状态两次截图逐像素相同），像素断言必须整页截图后再自行裁切。


## Windows x64 打包（1.1.26）

Windows 版由 `npm run package:win` 交叉构建：下载并校验同版本 Electron win32-x64 运行时，用 `@electron/packager` 生成免安装目录，`zip` 生成便携包，NSIS 生成安装程序。macOS 上需要 `brew install makensis`；Windows 上需要 NSIS 3 的 `makensis` 在 PATH 中。产物在 `../dist/v<版本>/`：

- `Harmonia-Setup-x64.exe`（当前用户安装到 `%LOCALAPPDATA%\Programs\HARMONIA`，无需管理员权限）
- `Harmonia-1.1.26-win-x64-portable.zip`
- `Harmonia-1.1.26-win-x64/`（免安装目录，安装包与 ZIP 的来源）
- `SHA256SUMS-Windows-1.1.26.txt`

Windows 适配要点：preload 暴露真实 `process.platform`；菜单使用 `CmdOrCtrl`，渲染层把 `⌘` 显示为 `Ctrl`、`Option` 为 `Alt`，支持单独按 `Ctrl` 落笔、`Ctrl` 点击多选、`Ctrl+数字` 禅定；窗口使用自绘标题栏 + `titleBarOverlay` 原生按钮；`second-instance` 把双击/关联打开的文件传给已有窗口；路径展示按 `/` 与 `\` 兼容；后台导出等到文件句柄关闭后再转码/改名；M4A 在 Windows 需要可选 FFmpeg（没有时界面禁用并说明）；DiffSinger 探测 `Scripts\python.exe` 与 PATH 上的 python。用户数据、`.teamo` / `.museline` 格式与 macOS 共用。本轮 196 项 Node 测试通过；Windows 产物尚未在 Windows 实机验收，详见交付说明。
