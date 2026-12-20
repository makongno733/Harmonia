# HARMONIA · 和律 — Windows x64 使用与安装说明

版本：**1.1.26（Windows x64 移植版）**  
适用系统：Windows 10 / 11 64 位（x64）  
交付文件（`dist/v1.1.26/`）：

| 文件 | 用途 |
| --- | --- |
| `Harmonia-Setup-x64.exe` | 安装程序（按当前用户安装，无需管理员权限） |
| `Harmonia-1.1.26-win-x64-portable.zip` | 便携版，解压后直接运行 |
| `SHA256SUMS-Windows-1.1.26.txt` | 上面两个文件的 SHA-256 校验值 |
| `Windows-使用说明.md` | 本说明 |

> 本次是在 macOS 上交叉构建的 Windows 包，**还没有在 Windows 实机上运行验收**。请先按文末「拿到文件后怎样验证」检查一遍，再用于正式工作。

---

## 一、安装程序

1. 双击 `Harmonia-Setup-x64.exe`。
2. 安装包没有购买代码签名证书，Windows SmartScreen 可能提示「Windows 已保护你的电脑」。点「更多信息 → 仍要运行」继续（请先核对上表的 SHA-256）。
3. 安装向导默认安装到 `%LOCALAPPDATA%\Programs\HARMONIA`，不需要管理员权限，可点「浏览」改目录。
4. 组件页：
   - HARMONIA 主程序（必选）
   - 开始菜单快捷方式（必选）
   - 桌面快捷方式（可选）
   - 关联 `.teamo` 与 `.museline` 工程（可选，建议勾选）
5. 点「安装」，完成后勾选「启动 HARMONIA」。
6. 卸载：Windows「设置 → 应用 → 已安装的应用 → HARMONIA → 卸载」，或运行安装目录里的 `Uninstall.exe`。

安装程序会写入当前用户的注册表和 `%LOCALAPPDATA%`，不会改动系统级注册表。**卸载不会删除你的工程、声库、采样、音色库与设置。**

## 二、便携版 ZIP

1. 右键 ZIP →「全部解压缩」（不要直接在压缩包里双击 exe）。
2. 进入解压出来的 `Harmonia-1.1.26-win-x64` 文件夹，双击 `Harmonia.exe` 启动。
3. 便携版不会注册文件关联，也不会创建快捷方式；`%APPDATA%` 里的用户数据与安装版共用。
4. 删除这个文件夹即可移除程序；用户数据仍在 `%APPDATA%` 下（见下文）。

## 三、工程与数据位置

- 新工程保存为 **`.teamo`**；旧 **`.museline`** 工程可以打开，并原位保存回 `.museline`。
- 「保存」写回当前文件；「另存为」默认生成 `.teamo`。
- 默认保存目录：Windows 的「文档」文件夹。
- 用户数据目录：若机器上已有旧版数据，沿用 `%APPDATA%\Museline`；全新安装则使用 `%APPDATA%\KITHARA`。里面包含自动恢复副本、最近工程、导入的 SF2/SFZ、采样登记、录音与 DiffSinger 缓存。
- 内置 `museline-core.sf2`、21 个内置乐器、示例曲 `Alice Maestra` 的工程数据随程序分发，不需要联网。

## 四、Windows 上已经适配的部分

- 界面：深色自绘标题栏 + 右上角 Windows 原生窗口按钮（最小化/最大化/关闭）；中文与等宽字体使用 `Microsoft YaHei UI` / `Cascadia Mono` / `Consolas` 回退。
- 快捷键：macOS 的 `⌘` 对应 Windows 的 `Ctrl`，`Option` 对应 `Alt`；`Ctrl+S/O/N/Z/Shift+Z/A/+/-/0`、`Ctrl+/`、禅定模式 `Ctrl+1…0`、`单独按 Ctrl 落笔`、`Delete/Backspace`、`Space`、`Tab / Shift+Tab` 填词切换均已按 Ctrl 处理。
- 文件：保存/另存/打开/最近工程/拖入工程/从资源管理器双击联动的路径都按 Windows 分隔符处理；拖入工程会保留原路径，保存时原位写回。
- 音频：播放、离屏渲染、WAV / FLAC / DSF 导出、分轨、节拍器、合成器工坊、采样与内置音色库共用原有 Web Audio 实现；实时引擎采样率可选 44.1 / 48 / 88.2 / 96 / 176.4 / 192 kHz（取决于声卡驱动实际支持）。
- 录音：使用系统默认或所选的录音输入设备；首次录音时 Windows 可能询问麦克风权限。请在「设置 → 隐私和安全性 → 麦克风」允许桌面应用访问麦克风。
- 歌声：UTAU 声库可手动选文件夹或加入声库库；内置「明弦」与本地元音试听不依赖声库。`Alice Maestra` 示范曲使用真实 Teto 歌声，声库仍需你本机另行准备；没有声库时使用本地合成元音。
- 后台导出：在 Windows 上改为等文件真正关闭后再转码/改名，避免文件占用导致导出失败。

## 五、Windows 上的已知限制

1. **M4A / AAC 导出**：Windows 没有 macOS 的 `afconvert`。默认安装包**不带 FFmpeg**，导出对话框会把 M4A 标成「当前平台不可用」。  
   如需 M4A：安装 FFmpeg 并把 `ffmpeg.exe` 加入 `PATH`，或设置环境变量 `KITHARA_FFMPEG` 指向 `ffmpeg.exe` 的完整路径，然后重启 HARMONIA。WAV / FLAC / DSF 不需要任何额外依赖。MP3 仍不可用（与 macOS 版一致）。
2. **DiffSinger 歌声**：程序内置 Python helper（`resources/diffsinger/`），但不含 Python 运行时和 Chiaki 模型。需要一个装有 `numpy`、`onnxruntime` 的 Python 3 环境（虚拟环境在 Windows 下是 `Scripts\python.exe`），并自备 Chiaki 声库。  
   可用环境变量 `KITHARA_DS_PYTHON=C:\path\python.exe` 和 `KITHARA_DS_VOICEBANK=C:\path\Chiaki` 指定，或在应用里选 DiffSinger 声库目录（声库路径会写入设置）。程序会自动探测 `installers\ds-env\Scripts\python.exe`、`python.exe`、`python` 和 `python3`。**该链路未在 Windows 实机验证**，未就绪时不会假装可用。
3. **真实 UTAU 声库与示例曲**：不随安装包分发；需合法取得 Teto 等声库后自行添加。默认「明弦」与元音试听可用，但不等同于真实声库的发声质量。
4. **硬件 MIDI 输入**：与 macOS 版相同，当前运行时不支持 Web MIDI；界面会明确显示「不支持 Web MIDI」。
5. **文件关联**：安装程序会注册 `.teamo` / `.museline`（当前用户，HKCU）。Windows 10/11 若有其它默认程序或系统保护，可能需要右键工程 →「打开方式」→「选择其他应用」→ 找到 HARMONIA 并勾选「始终使用此应用」。
6. **代码签名**：安装程序和主程序均未签名，可能出现 SmartScreen / 杀毒软件提示；请核对 SHA-256。
7. **高缩放 / 小屏**：默认最小窗口 1100×740；小屏或高缩放时会把最小尺寸按工作区收缩，但 125% 缩放以下的小笔记本仍可能显得紧凑。
8. 本版本未做 MSI 部署、自动更新、开机自启、多显示器专项测试或 Windows ARM64 原生包（x64 包可在 ARM64 Windows 的 x64 模拟下运行，但未验证）。

## 六、拿到文件后怎样验证（建议在 Windows 上逐项做）

1. 用 `certutil -hashfile Harmonia-Setup-x64.exe SHA256` 与 `SHA256SUMS-Windows-1.1.26.txt` 核对。
2. 安装程序：双击安装 → 桌面/开始菜单启动 → 确认标题栏、字体、图标正常 → 设置 → 应用里卸载 → 重新安装。
3. 便携版：解压 → 双击 `Harmonia.exe` → 确认能打开示例曲并播放。
4. 工程：新建 → 保存为 `.teamo` → 关闭重开（最近工程与文件对话框各试一次）→ 另存为 `.teamo`；用旧 `.museline` 工程打开、修改、保存，确认仍是原文件。
5. 文件关联：在资源管理器中双击 `.teamo` 和 `.museline`；若没有直接打开，按上文第 5 步设置一次「打开方式」。再测试拖入工程、拖入 MIDI。
6. 音频：打开混音台与设备面板，选择 44.1 kHz 与 96 kHz 各播放一次；用「导出」输出 WAV 44.1 kHz 16-bit 与 96 kHz，确认文件能播放；再试 FLAC / DSF / 分轨；如装了 FFmpeg 再试 M4A。
7. 创作：钢琴窗写音符/移动/改时值/Alt 复制/Ctrl 点击多选/Shift 框选/Ctrl+Z 撤销/Ctrl+Shift+Z 重做/空格播放；双击歌声轨音符填词并用 Shift+Tab 跳转。
8. 录音：Ctrl/点击录音按钮，确认 Windows 麦克风权限提示与录音转写；如无麦克风可跳过。
9. 声库：声库库添加文件夹、加载 UTAU 声库、播放歌声；DiffSinger 若配置了 Python 与 Chiaki，再单独测试；否则以「未就绪」提示为准。

## 七、常见问题

- **双击没反应 / 提示 SmartScreen**：先核对 SHA-256，再「更多信息 → 仍要运行」；如果公司电脑禁止未签名程序，需要管理员策略放行。
- **没有声音**：确认 Windows 默认输出设备可用、系统音量未静音；在 HARMONIA 的「设备」面板点「刷新设备列表」，必要时切回「跟随系统」。
- **导出失败提示文件被占用**：关闭正在播放该文件的播放器/同步盘，再导出。
- **M4A 选项不可用**：安装 FFmpeg 并加入 PATH，或用 `KITHARA_FFMPEG` 指定；否则用 WAV/FLAC。
- **想彻底清除数据**：先卸载，再手动删除 `%APPDATA%\Museline` 与 `%APPDATA%\KITHARA`（先备份工程与声库）。

---

构建说明与验证记录见 `docs/HARMONIA-1.1.26-Windows-x64-交付说明.md`。
