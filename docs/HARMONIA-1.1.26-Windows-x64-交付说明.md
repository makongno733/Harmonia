# HARMONIA · 和律 1.1.26 Windows x64 交付说明

日期：2026-12-20（CST）  
构建机器：macOS arm64（本机没有 Windows 实机或 Wine）  
源码：`/Users/makongno/Documents/ChatGPT/music/app`（基于 1.1.26，未重建工程）  
最终版本号：**1.1.26**（Windows x64 移植构建；未改版本号，避免影响现有 macOS 包路径、验收脚本与工程格式）

## 一、交付文件

目录：`/Users/makongno/Documents/ChatGPT/music/dist/v1.1.26/`

| 文件 | 大小 | SHA-256 |
| --- | ---: | --- |
| `Harmonia-Setup-x64.exe` | 247,803,549 bytes（约 236.3 MiB） | `67265b0d9ab82659a688fc1fa7f3683f04cd3a1d8ca35f4686982d3a7caabab6` |
| `Harmonia-1.1.26-win-x64-portable.zip` | 318,633,516 bytes（约 303.9 MiB） | `6fe6be17c354e5864d789f37c888c12044091b7e1e9c8d78ba5d7502626ea768` |
| `Harmonia-1.1.26-win-x64/` | 解压后的免安装目录（560 MB） | 上面 ZIP 的内容来源，也是安装包的内容来源 |
| `SHA256SUMS-Windows-1.1.26.txt` | 校验清单 | — |
| `Windows-使用说明.md` | 给最终用户的简短安装/使用说明 | — |

另见 `docs/HARMONIA-Windows-使用说明.md`（同一份用户说明），以及
`docs/HARMONIA-1.1.26-Windows-x64-handoff.md`（原交接文档，未删除）。

现有 macOS 产物保持不动：`dist/v1.1.26/Harmonia-darwin-arm64/`、`Harmonia-1.1.26-mac-arm64.zip`、`Alice-Maestra-Full.teamo` 等。

## 二、实际完成了什么

- 用同版本 **Electron 45.5.0 win32-x64** 运行时打包；运行时 ZIP 从官方 release 下载并核对了 `SHASUMS256.txt` 的 SHA-256。
- `Harmonia.exe` 为 **PE32+ x86-64 GUI**（`file` 验证）；`app.asar` 内含 `build/renderer.js`、`electron/*.cjs`、内置 199 MB SF2、示例 MIDI/头像等；`resources/diffsinger/` 含 Python helper 与英文词典。
- 安装程序由 NSIS 3.13 编译：按当前用户安装到 `%LOCALAPPDATA%\Programs\HARMONIA`，无需管理员权限；提供开始菜单、桌面快捷方式（可选）、`.teamo` / `.museline` 当前用户文件关联、卸载入口与卸载逻辑；卸载保留用户数据。
- 便携 ZIP：解压到 `Harmonia-1.1.26-win-x64/`，目录内直接有 `Harmonia.exe`，并附 `WINDOWS-README.md`。
- 版本号显示为 1.1.26；`.teamo` 新工程与 `.museline` 旧工程继续共用 `format: "museline"` JSON、同一用户数据目录与同一项目路径逻辑。

## 三、修改的主要文件与原因

| 文件 | 修改 |
| --- | --- |
| `app/electron/preload.cjs` | `platform` 从写死 `darwin` 改为 `process.platform`；新增 `capabilities()` 与 `getPathForFile()`（拖入工程保留路径）。 |
| `app/electron/main.cjs` | 菜单按平台生成，macOS 保留原结构，Windows 使用独立中文菜单；加速键改用 `CmdOrCtrl`；Windows 使用自绘标题栏 + `titleBarOverlay` 原生窗口按钮并设置窗口图标、`autoHideMenuBar`；小屏工作区下收缩最小窗口；`second-instance` 传递双击/关联打开的文件；`app.setAppUserModelId`；最近工程名称改用 `path.basename`；导出默认文件名清洗 Windows 非法字符；打开工程上限统一为 32 MB；**后台导出等待文件描述符关闭后再转码/改名**（Windows 不能重命名仍打开的文件）；M4A 增加 Windows/Linux 的 FFmpeg 路径（缺失时明确报错，界面禁用该选项）；新增 `app:capabilities` 报告真实 M4A 能力。 |
| `app/electron/diffsinger.cjs` | 探测 Windows 的 `installers\ds-env\Scripts\python.exe`，并回退到 PATH 的 `python` / `python3`；探针实际验证 `numpy`、`onnxruntime` 可导入；子进程加 `windowsHide`、`PYTHONUTF8=1`、`PYTHONIOENCODING=utf-8`，避免中文路径/输出编码问题。 |
| `app/src/main.mjs` | 读取真实平台；`⌘`→`Ctrl`、`⇧`→`Shift`、`Option`→`Alt` 的提示文案转换（仅在非 macOS）；单独按 `Ctrl` 落笔（macOS 仍为 `⌘`）、`Ctrl+点击` 多选、`Ctrl` 点击/滚轮/框选后不误落笔；路径 basename/shortPath 兼容 `\`；拖入工程走主进程打开以保留路径；导出对话框按 `capabilities` 禁用 M4A；Windows 麦克风权限提示与设备面板文案；`Mac 应用` 等文案改为跨平台表述。 |
| `app/src/context-help.mjs` | 悬停提示支持按键文案格式化（Windows 显示 `Ctrl`/`Alt`）。 |
| `app/src/project-file.mjs` | `projectFilename` 额外清除 `* ? " < > |` 与控制字符，去掉结尾点和空格，适配 Windows 另存为。 |
| `app/src/style.css`、`app/src/theme.css` | 字体栈加入 `Cascadia Mono` / `Consolas`；Windows 中文字体回退；Windows 标题栏为右上角原生按钮预留 `padding-right`。 |
| `app/package.json` | 新增 `package:win` 脚本；依赖未新增（仍只有现有 `@tonejs/midi`、Electron、esbuild、@electron/packager）。 |
| `app/scripts/package-win.mjs`（新增） | Windows 打包入口：下载并校验 Electron win32-x64、打包、复制 DiffSinger helper、生成便携 ZIP、调用 NSIS、写 SHA256 清单。 |
| `app/scripts/windows/installer.nsi`（新增） | NSIS 安装/卸载脚本（Unicode、按用户安装、快捷方式、文件关联、卸载清理注册表并保留用户数据）。 |
| `app/assets/brand/Harmonia.ico`、`Harmonia-512.png`（新增） | 由现有 `harmonia-icon.svg` 生成 Windows 多尺寸图标；`.icns` 未改动。 |
| `app/README.md`、根 `README.md` | 补充 Windows 打包与使用入口说明。 |
| `app/tests/windows-compat.test.mjs`（新增） | 3 条 Node 测试：工程后缀/反斜杠路径识别、Windows 非法文件名字符、`format: "museline"` 往返。 |
| `docs/HARMONIA-Windows-使用说明.md`（新增） | 安装、便携版、数据位置、限制与 Windows 手工验证清单。 |

未新增 npm 依赖；未改 `app/scripts/package.mjs`、未改 macOS 打包分支、未改工程 JSON 结构或字段、未删除/覆盖任何现有工程与用户数据。

## 四、验证结果

### 实际测试通过（在本机 macOS 上）

1. `cd app && npm test`：**196 / 196 通过**（原 193 条 + 新增 3 条 Windows 兼容测试）。
2. `cd app && npm run build`：通过。
3. 源码 Electron 真窗口冒烟（macOS，独立 `KITHARA_USER_DATA`、`--no-sandbox`、CDP）：启动正常；开屏 4 个按钮正常；`bridge.platform` 返回 `darwin`；`capabilities` 与 `getPathForFile` 存在；无渲染异常。确认改动未破坏 macOS 启动路径。
4. Windows 渲染层分支测试（在 macOS 上用临时副本把 preload 的 `platform` 强制为 `win32`，仅用于测 UI 逻辑）：标题与帮助显示 `Ctrl+S` / `Ctrl+Z` / `Ctrl+数字键` / `Alt + 拖动`，全界面无 `⌘` 残留；标题栏左右内边距与 Windows 字体栈生效；无渲染异常。
5. 同一 Windows 分支测试：模拟「没有 AAC 编码器」的 capabilities 时，导出格式中 M4A 选项被禁用并显示 FFmpeg 说明。
6. 同一 Windows 分支测试：用 CDP 发送鼠标移动到钢琴窗 + 单独 `Control` 键按下/抬起，音符数 902 → 903，确认独立 Ctrl 落笔路径工作（Windows 键位逻辑，但仍不是 Windows 运行时）。
7. DiffSinger 探针在本机 mac 上运行：找到 `installers/ds-env/bin/python`、Chiaki 声库与 helper，`available: true`，无异常。
8. Windows 打包全流程：`npm run package:win` 成功；Electron 运行时 SHA-256 校验通过；NSIS 编译成功。
9. 产物结构：
   - `Harmonia.exe`：PE32+ x86-64 GUI。
   - 便携 ZIP：`unzip -t` 无错误；包含 `Harmonia-1.1.26-win-x64/Harmonia.exe`、`app.asar`、`resources/diffsinger/*`、`WINDOWS-README.md`。
   - 安装程序：`7z l` 识别为 NSIS-3 Unicode；逐项比对，安装包包含免安装目录全部 78 个文件，无缺漏。
   - asar 内确认存在真实平台、Windows 菜单/标题栏/能力探测/FFmpeg 回退/文件关闭后再改名/DiffSinger `Scripts` 探测等改动；版本为 1.1.26。
   - `shasum -a 256` 与 `SHA256SUMS-Windows-1.1.26.txt` 一致。
10. 现有 macOS 包与工程文件仍在原处（未重打包、未覆盖）。

### 仅完成构建、尚未在 Windows 实机验证

- 安装程序在 Windows 上的实际安装、启动、升级与卸载（NSIS 在 macOS 上编译，但未运行生成的 exe）。
- 便携 ZIP 在 Windows 解压后启动、首次 SmartScreen、资源管理器拖入、文件关联双击与「打开方式」行为。
- Windows 主界面实际字体渲染、高分屏、窗口按钮与 `titleBarOverlay` 视觉、任务栏图标。
- Windows 上新建/打开/保存/最近工程/自动恢复；`.teamo` 与旧 `.museline` 的实际打开与原位保存。
- Windows 上音频播放、输出设备切换、44.1/96 kHz、WAV/FLAC/DSF 导出与后台导出改名；录音权限与转写。
- Windows 上 UTAU 声库浏览/加载/试听；示例曲真实 Teto 歌声（取决于用户本地声库）。
- Windows 上 DiffSinger（需自备 Python + numpy/onnxruntime + Chiaki 声库）；Windows 上 FFmpeg M4A 转码。
- Windows 上麦克风权限提示、`Ctrl` 独立落笔/多选/禅定、Alt 拖动复制等真实键盘/鼠标交互（只在 macOS 上验证了同一段渲染层逻辑）。

> 原因：当前环境只有 macOS，没有 Windows 机器，也没有 Wine / 虚拟化运行时。以上项目必须按 `docs/HARMONIA-Windows-使用说明.md` 第六节在 Windows 上逐项确认。

## 五、已知问题与限制（截至本次交付）

1. **未签名**：安装包和主程序没有代码签名证书，可能出现 SmartScreen「已保护你的电脑」或企业 EDR 拦截；请核对 SHA-256 后选择「仍要运行」。
2. **M4A**：Windows 默认不带 FFmpeg，导出对话框会把 M4A 标为「当前平台不可用」；装 FFmpeg 并加入 PATH（或 `KITHARA_FFMPEG`）后可用。WAV/FLAC/DSF/MIDI 不受影响。MP3 仍不支持（与 macOS 一致）。
3. **DiffSinger**：不随包分发 Python 运行时与模型；仅 `resources/diffsinger` 带 helper/词典。需自备可用 Python 环境与 Chiaki 模型；未在 Windows 上实测。探针会检查 `numpy`/`onnxruntime`，缺失时报告不可用而不是假成功。
4. **真实 UTAU 声库 / 示例曲**：声库需用户合法自备；没有声库时示例曲用本地合成元音，不是真实 Teto 质量。内置「明弦」与 ah 试听可用。
5. **硬件 MIDI**：与 macOS 相同，当前不支持 Web MIDI（界面明确显示）。
6. **文件关联**：HKCU 注册；Windows 10/11 可能仍需要用户在「打开方式」中确认一次。卸载时只移除仍指向 HARMONIA 的关联。
7. **高 DPI / 小屏**：已把最小尺寸按工作区收缩并设 `ManifestDPIAware`，但未在 125%/150% 缩放的小笔记本实机确认；最小设计宽度仍以 1100×740 为基准。
8. **ARM64 Windows**：提供的是 x64 包，未做原生 ARM64 包；ARM64 Windows 可通过 x64 模拟运行，未验证。
9. 未做 MSI、自动更新、开机自启、系统托盘、多显示器专项、长路径（>260 字符）专项测试。
10. 其他原有平台限制（MP3、完整 SFZ、时间拉伸、动态 EQ/侧链/Lookahead、原生 AU/VST 宿主、硬件 MIDI）保持不变。

## 六、拿到文件后的安装与启动步骤

1. 打开 `/Users/makongno/Documents/ChatGPT/music/dist/v1.1.26/`，确认文件与 SHA-256（Windows 下可用 `certutil -hashfile Harmonia-Setup-x64.exe SHA256`）。
2. 安装版：双击 `Harmonia-Setup-x64.exe` → SmartScreen 若出现点「更多信息 → 仍要运行」→ 按向导安装（默认 `%LOCALAPPDATA%\Programs\HARMONIA`）→ 完成后勾选启动。之后可从开始菜单/桌面 `HARMONIA` 启动。
3. 便携版：右键 `Harmonia-1.1.26-win-x64-portable.zip` →「全部解压缩」→ 打开 `Harmonia-1.1.26-win-x64` 文件夹 → 双击 `Harmonia.exe`。
4. 卸载：设置 → 应用 → 已安装的应用 → HARMONIA → 卸载；或运行安装目录中的 `Uninstall.exe`。用户工程与 `%APPDATA%` 数据不会被卸载删除。
5. 先按使用说明第六节完成 Windows 实机验证（安装/启动/开机屏/新建-保存-打开/旧 `.museline`/文件关联/音频播放与 44.1、96 kHz 导出/录音/声库），确认后再投入正式创作。
