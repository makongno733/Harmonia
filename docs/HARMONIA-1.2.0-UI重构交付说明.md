# HARMONIA · 和律 1.2.0 UI 全面重构交付说明

## 一、设计方向：Obsidian Studio（石墨工作室）

将 HARMONIA 从 1.1.26 的「深紫黑 + 古金 + 像素里拉琴 + 像素化边框」全面重构为**现代、专业、克制、耐看的石墨色音频工作站（Obsidian Studio）**：

- **色彩语义与层级**：彻底移除紫黑底、古金重描边、玻璃卡片与像素装饰，建立五层中性石墨表面体系（`#111315` → `#16181c` → `#1c1f24` → `#242830` → `#2d323c`），用 1px 细分割线与亮度梯度区隔区域，仅以克制的硬件琥珀色（`#e5a952`）标识激活、选中与主操作，语义色（绿/红/蓝）严格专用于电平、录制/静音与音频片段。
- **排版与图标**：回归清晰的系统无衬线界面字体与 `tabular-nums` 等宽数字读数（取消像素时钟字体与全站强制等宽）；重绘整套 `24×24`、统一 `1.6px` 线宽的现代几何图标集（`app/src/icons.mjs`），提炼极简矢量里拉琴徽标（`HARMONIA_LOGO_SVG`）保留品牌识别但不再游戏化。
- **单层统一设计系统**：清理 `app/src/style.css` 与 `app/src/theme.css` 中累计的多代覆盖补丁与 `!important` 堆叠，重写为统一 token 驱动的单层样式系统，消除弹窗嵌套双边框、空 TAP 占位黑框、窄窗截断等问题。

## 二、核心改动清单

| 文件 / 模块 | 主要改动 |
|---|---|
| `app/src/style.css` | 建立完整设计 token（表面层级、边框、文字对比度、琥珀主色、语义色、间距、圆角、动效时长/缓动）、基础按钮/表单/开关组件、高精度滑槽与纵向推子样式、自定义叠层滚动条与细窄原生滚动条样式。 |
| `app/src/theme.css` | 统一重写全部工作区与弹窗样式：标题栏（含 macOS 红绿灯与 Windows `data-platform="win32"` 右侧 152px 避让区）、走带、编排区与无框现代红滑入删轨按钮、钢琴窗与力度/CC 通道、检查器（含单行折叠自动化）、混音台与窄窗紧凑模式、旋钮进度弧、歌姬面板、踏板链、混响/EQ/压缩/鼓件混音、合成器/歌声工坊、AI 面板、设备/导出弹窗、现代欢迎页、禅定模式、`prefers-reduced-motion` 适配。 |
| `app/src/smooth-scroll.mjs` | 新增 FL Studio 风格阻尼平滑滚动与自定义叠层滚动条引擎：`stepDamped`（帧率无关指数阻尼 `λ=14.5`，约 300–500ms 收敛）、`normalizeWheelDelta`（兼容像素/行/页 `deltaMode` 与 `Shift+滚轮` 横向滚动）、指针锚定 `Ctrl/⌘+滚轮` 缩放透传、拖拽滚动条与键盘翻页即时打断、`OverlayScrollbar`（零布局抖动、实时随帧更新、空闲淡出）、`localStorage` 持久化开关与 `prefers-reduced-motion` 自动暂停。 |
| `app/src/icons.mjs` | 全面替换为统一 `24×24`、`1.6px` 现代几何工作室图标集，新增矢量里拉琴 `HARMONIA_LOGO_SVG`。 |
| `app/src/parameter-controls.mjs` | 旋钮新增实时动态进度弧（`.knob-arc-fill`）与拖动状态反馈（`.is-dragging`），保持音频参数 1:1 即时更新。 |
| `app/src/main.mjs` | 接入 `smoothScroll` 与 `HARMONIA_LOGO_SVG`；设备与运行状态弹窗新增「平滑滚动」开关；保留经典开屏插画并升级流畅入场/星芒动效（支持 `prefers-reduced-motion`）；扩展 `window.__kithara.smoothScroll` 诊断钩子。 |
| `app/scripts/package-dmg.mjs` | 新增 macOS UDZO 压缩 DMG 打包脚本（含已签名 `Harmonia.app` + `/Applications` 快捷方式 + SHA-256 校验）。 |
| `app/electron/main.cjs` | 更新窗口底色（`#111315`）与 Windows `titleBarOverlay` 配色（`#181b20` / `#e4e7ec` / 高度 48px）。 |
| `app/tests/smooth-scroll.test.mjs` | 新增平滑滚动阻尼收敛、防过冲、收敛窗口与 `deltaMode`/Shift 横滚单元测试。 |
| `app/scripts/ui-v120-check.cjs` | 新增 11 项真实 Electron 窗口 UI 与平滑滚动量化验收脚本。 |
| `app/scripts/ui-capture.cjs` | 新增多尺寸（1440×930、1100×740、1024×700）、多视图与 Windows 分支自动截图脚本。 |

## 三、前后对比截图

- 改动前（v1.1.26）：`evidence/ui-v1.2.0/before/`
- 改动后（v1.2.0）：`evidence/ui-v1.2.0/after/`
- 覆盖视图：欢迎页、主工作区（1440×930 / 1100×740 / 1024×700）、混音台（常规 + 窄窗紧凑）、设备与平滑滚动设置、导出对话框、Windows `win32` 平台分支。

## 四、版本、产物与验证状态

### 版本与产物（`dist/v1.2.0/`，旧版 `dist/v1.1.26/` 完整保留未覆盖）

- **版本号**：`1.2.0`（已同步 `app/package.json`、macOS `.app`、Windows 安装包与便携 ZIP、根目录 `Harmonia.app` 软链）
- **macOS Apple Silicon DMG**：`dist/v1.2.0/Harmonia-1.2.0-mac-arm64.dmg` · `269.1 MiB` · SHA-256 `1f596daed27cdc6b42cc82c60eb4a3e942128f1b19dbed0ebcd9d6b26d861004`（`hdiutil verify` 校验 VALID；内含已签名 `Harmonia.app` 与 `/Applications` 快捷方式）
- **macOS 免安装 `.app`**：`dist/v1.2.0/Harmonia-darwin-arm64/Harmonia.app`（根目录 `Harmonia.app` 软链指向此包）
- **Windows x64 安装程序**：`dist/v1.2.0/Harmonia-Setup-x64.exe` · `236.4 MiB` · SHA-256 `a7bb087728a66b817ecec180b556ab22c564b14bb088a840513fa83a9c3fa51a`
- **Windows x64 便携包**：`dist/v1.2.0/Harmonia-1.2.0-win-x64-portable.zip` · `303.9 MiB` · SHA-256 `ec709fc1df2751261360a81e32bce0946463a21c01076e4b4be6b36b87c9d5c5`
- **校验清单**：`dist/v1.2.0/SHA256SUMS-Windows-1.2.0.txt`

### 验证结果

- **实际测试通过**：
  - `npm test`：**199 / 199** 通过（含新增 `tests/smooth-scroll.test.mjs` 3 项）。
  - `npm run build`：esbuild 与 CSS 合并零报错。
  - `npm run check:ui-v120`：**11 / 11** 真实 Electron 窗口验收通过（叠层滚动条零布局偏移 `1224===1224`；平滑滚轮 21 帧/447ms 平滑收敛；键盘翻页立即取消动画；设置开关持久化；`Ctrl/⌘+滚轮` 指针锚定缩放漂移 `0.006` 拍；混音推子即时更新增益；1440×930 / 1100×740 / 1024×700 零横向溢出且窄窗紧凑混音台 `mixerOverflow=0`；Windows `win32` 分支 `data-platform="win32"` + `Ctrl+S` 文案 + 152px 标题栏避让；0 控制台报错）。
  - `hint-check.cjs`（25/25 按钮 + 48/48 混音台按钮提示通过）、`loop-check.cjs`（循环选区与交互通过）。
  - `npm run check:desktop`（打包后 `.app` 真实窗口 CDP 验收）：全部核心交互与排版断言通过（版本 1.2.0、歌姬面板与混音台互斥、12 语种与双击填词/撤销、BPM 节拍闪烁、G/⇧G 网格吸附、声像拖动与撤销、1100×740 紧凑混音台零横向滚动、删轨悬停无描边方框）；另有 6 项旧版视觉断言因主动移除 v1.1.26 像素插画/像素波纹/像素头像背景而未再匹配，属预期视觉变更。
- **仅构建/模拟检查**：
  - Windows `win32` 渲染分支已通过强制 `platform: 'win32'` 完成真实窗口渲染与截图验证；Windows NSIS 安装包与便携 ZIP 已完成交叉打包与 SHA-256 生成。
- **未验证**：
  - Windows 实机安装、运行、卸载、音频设备、DiffSinger、M4A（本机仅 macOS 环境，需在 Windows 实机按 `docs/HARMONIA-Windows-使用说明.md` 复核）。
