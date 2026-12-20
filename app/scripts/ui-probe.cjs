// 通用界面探针：离屏渲染真实界面，把指定选择器的 DOM/尺寸/空留白量出来。
// 用法：npx electron scripts/ui-probe.cjs <expr-file>
// 只读界面，不碰用户工程。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

const exprFile = process.argv[2];
const width = Number(process.argv[3]) || 1440;
const height = Number(process.argv[4]) || 900;
const probeFile = process.argv[5];

registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '2');

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1500);
    if (exprFile) await run(fs.readFileSync(exprFile, 'utf8'));
    if (probeFile) {
      const out = await run(fs.readFileSync(probeFile, 'utf8'));
      console.log(JSON.stringify(out, null, 2));
    }
  } catch (error) {
    console.error(String((error && error.stack) || error));
    app.exit(1);
    return;
  }
  app.exit(0);
});
