// 视觉快照：离屏渲染真实界面并截图，用于人工/AI 复核排版。
// 用法：npx electron scripts/ui-shot.cjs [width] [height]
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const width = Number(process.argv[2]) || 1440;
const height = Number(process.argv[3]) || 900;
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '2');

const tag = `${width}x${height}`;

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
  const errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  const shot = async (name) => {
    const image = await win.webContents.capturePage();
    const file = `/tmp/kithara-ui-${tag}-${name}.png`;
    fs.writeFileSync(file, image.toPNG());
    console.log(file, image.getSize());
  };
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1400);
    await shot('01-main');
    await run(`(() => { const el = document.querySelector('#note-grid'); const r = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: r.left + 140, clientY: r.top + 90 })); })()`);
    await pause(900);
    await shot('02-tooltip');
    await run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.getElementById('toggle-mixer')?.click();`);
    await pause(500);
    await shot('03-mixer');
    await run(`document.getElementById('toggle-mixer')?.click(); document.getElementById('export-menu')?.click();`);
    await pause(250);
    await run(`document.getElementById('export-dialog')?.click();`);
    await pause(500);
    await shot('04-export');
    await run(`document.querySelector('dialog[open]')?.close(); document.getElementById('track-add')?.click();`);
    await pause(250);
    await run(`document.querySelector('[data-add="synth"]')?.click();`);
    await pause(450);
    await run(`document.getElementById('open-synth')?.click();`);
    await pause(600);
    await shot('05-workshop');
    console.log(JSON.stringify({ ok: true, errors }));
    app.exit(0);
  } catch (error) {
    console.error(error.stack);
    app.exit(1);
  }
});
