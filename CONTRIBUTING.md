# 参与贡献 · Contributing to HARMONIA · 和律

感谢你关注 **HARMONIA · 和律**！

HARMONIA 核心功能已全面开发完成，并以 **MIT 协议完全开源**。我们非常欢迎所有音乐人、音频 DSP 工程师、前端/Electron 开发者、像素美术创作者与 AI 爱好者一起 Fork、修改、扩展与提交 Pull Request，共同把这款跨平台数字音乐工作站打磨得更好。

- **项目主页 / 官方下载站**：https://harmonia.kongnoma279.com
- **GitHub 仓库**：https://github.com/makongno733/Harmonia
- **联系邮箱**：[makongno733@gmail.com](mailto:makongno733@gmail.com)

---

## 1. 本地开发环境搭建

需要 **Node.js 20+**（macOS Apple Silicon 或 Windows 10/11 x64）：

```bash
git clone https://github.com/makongno733/Harmonia.git
cd Harmonia/app
npm install
npm run build
npm start
```

> 可选：如需生成本地内置 SoundFont 音色库（`app/assets/soundfonts/museline-core.sf2`），可执行 `npm run soundfont`；如需编译 Windows NSIS 安装包，在 macOS 上可 `brew install makensis`，Windows 上安装 NSIS 3 并加入 `PATH`。

---

## 2. 项目目录结构速览

```text
Harmonia/
├── app/
│   ├── src/                   # 纯 ESM 渲染层与核心音频/乐理/UI 引擎
│   │   ├── audio.mjs          # 实时播放、循环自动化、分段离线渲染管线
│   │   ├── mix.mjs            # 混音图（EQ、压缩、单块重排、Post-FX、立体声宽度、主总线）
│   │   ├── compressor.mjs     # 自研 AudioWorklet 压缩器与噪音门
│   │   ├── reverb.mjs         # 6 种空间混响（含 FDN 板式、镜像源房间/大厅、色散弹簧）
│   │   ├── post-fx.mjs        # 声音后期实验室（智能降噪、12 种场景声学、FFT 频谱减法）
│   │   ├── sf2/               # 纯 JS SoundFont 2.04 解析与调度引擎
│   │   ├── vocal/             # 歌声引擎（UTAU / DiffSinger / 内置 4 位歌姬 / VOCALOID .vpr）
│   │   ├── melodyne.mjs       # 底部停靠式音高精修工作台
│   │   ├── sampler-studio.mjs # Pro Sampler & EDM Glitch Slicer
│   │   ├── step-sequencer.mjs # 16 步步进音序器
│   │   ├── agent-api.mjs      # Super Music Agent 2.0（36 项 DAW 工具 + 频谱听诊 + 六维质检）
│   │   ├── music-theory.mjs   # 乐理引擎 2.0（罗马数字和弦、动机展开、风格鼓组/贝斯）
│   │   └── main.mjs           # 主应用与工作台编排
│   ├── electron/              # Electron 主进程、IPC、MCP Server、原生宿主
│   │   ├── main.cjs           # 窗口、后台导出、SSE 流式 AI、Live MCP Bridge、权限控制
│   │   ├── mcp-server.cjs     # 独立标准 stdio MCP Server（JSON-RPC 2.0）
│   │   ├── au-host-macos.m    # macOS 原生 Audio Unit (AUv2/AUv3) 宿主
│   │   ├── speech-macos.swift # macOS 原生语音识别组件
│   │   └── plugin-host.cjs    # AU / VST3 / VOCALOID 桥接层
│   ├── scripts/               # 构建（esbuild）与 macOS / Windows 打包脚本
│   └── tests/                 # 303+ 项自动化单元测试与回归测试
├── tools/                     # DiffSinger Python ONNX 渲染辅助脚本
└── website/                   # 官方下载站（Cloudflare Workers + 静态资产）
```

---

## 3. 提交 PR 前的检查清单

在发起 Pull Request 之前，请在 `app/` 目录运行以下验证命令并确保全部通过：

```bash
cd app
npm run build            # 打包渲染层与独立 MCP Server
npm test                 # 运行全部 303+ 项单元测试
npm run foundation:check # 校验工程模型基座
```

如改动涉及音频 DSP、混响、压缩器或后台导出，建议一并运行真实 Electron 渲染验收：

```bash
npm run check:bg-export
npm run check:pedals
npm run check:reverb
npm run check:dynamics
npm run check:space-reverb
```

---

## 4. 非常欢迎社区一起完善的方向

- **音频与插件生态**：Windows/Linux 原生 VST3/CLAP 宿主、实时侧链压缩、时间拉伸（Time-Stretch）、更多物理建模乐器与合成器模块。
- **歌声合成与格式互通**：更多开源 DiffSinger / UTAU 语种词典、`.vsqx` / `.svp` 导入导出、实时自动和声增强。
- **跨平台体验**：Linux AppImage / Flatpak 打包支持、Windows 实机低延迟 WASAPI / ASIO 调优、高 DPI 皮肤主题。
- **AI & MCP 协作**：更多开源音乐编曲 Skill 配方、本地模型调优与外部 MCP 客户端集成案例。
- **文档与翻译**：多语言界面（i18n）、新手作曲教程与开源示例曲工程。

---

## 5. 交流与联系

- 提交 Bug 或功能建议：请直接在 [GitHub Issues](https://github.com/makongno733/Harmonia/issues) 开单。
- 提交代码改进：直接 Fork 并提交 [Pull Request](https://github.com/makongno733/Harmonia/pulls)。
- 开源合作 / 交流反馈：发邮件至 **[makongno733@gmail.com](mailto:makongno733@gmail.com)**。

> 本项目遵循 **MIT License**，你提交的贡献将默认以同样 MIT 协议向社区开放。
