# HARMONIA · 和律 — Desktop App (`app/`)

当前版本：**`v2.3.0`**（MIT 开源旗舰打磨版） · 支持 **macOS 14+ (Apple Silicon)** 与 **Windows 10/11 (x64)**。

完整项目说明、功能预览与下载链接请查看仓库根目录的 [README.md](../README.md)，参与开发与提交 PR 请查看 [CONTRIBUTING.md](../CONTRIBUTING.md)。

---

## 快速开发命令

在 `app/` 目录下执行（需要 Node.js 20+）：

```bash
npm install                 # 安装依赖
npm run build               # esbuild 打包渲染层 (build/renderer.js) + 外置 MCP Server (build/harmonia-mcp-server.cjs)
npm start                   # 构建并启动桌面版 HARMONIA
npm test                    # 运行全部 323 项单元测试与回归测试
npm run foundation:check    # 工程模型基座校验
npm run mcp                 # 启动标准 stdio MCP Server（自动连接运行中的 Live Bridge）
```

### 真实 Electron 音频与导出验收

```bash
npm run check:bg-export     # 后台导出 48kHz / 24-bit WAV 实机渲染验证
npm run check:pedals        # 门限 / 过载 / 均衡真实 DSP 验证
npm run check:reverb        # 房间 / 大厅 / 板式 FDN / 箱体 / 弹簧 / 门限混响验证
npm run check:dynamics      # 压缩器与并行干湿混合验证
npm run check:space-reverb  # 镜像源早期反射空间混响验证
```

### 双平台发行打包

> 打包前请确保内置音色库 `assets/soundfonts/museline-core.sf2` 存在（缺失时可运行 `npm run soundfont` 生成）。

```bash
# macOS Apple Silicon (.app + .dmg + .zip + 统一 SHA256SUMS)
npm run package:dmg

# Windows x64（免安装目录 + 便携 ZIP + NSIS Setup EXE + 统一 SHA256SUMS）
# macOS 交叉编译需先安装 NSIS：brew install makensis
npm run package:win
```

输出产物位于 `../dist/v2.3.0/`：
- `Harmonia-2.3.0-mac-arm64.dmg`
- `Harmonia-2.3.0-macos-arm64.zip`
- `Harmonia-Setup-x64.exe`
- `Harmonia-2.3.0-win-x64-portable.zip`
- `SHA256SUMS-v2.3.0.txt`

---

## 许可与联系

- **开源协议**：[MIT License](../LICENSE)
- **联系邮箱**：[makongno733@gmail.com](mailto:makongno733@gmail.com)
