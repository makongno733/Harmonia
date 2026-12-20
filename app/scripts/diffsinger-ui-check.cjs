// 验收：真实渲染器里 DiffSinger 入口存在、能读到就绪徽标，渲染失败时给出明确提示。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
const diffsinger = require('../electron/diffsinger.cjs');
registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-dsui-'));
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  ipcMain.handle('diffsinger:probe', () => diffsinger.probe(userData));
  ipcMain.handle('diffsinger:render', async () => {
    const result = await diffsinger.render({ userData, spec: { language: 'ja', notes: [{ lyric: 'あ', pitch: 60, duration: 0.5 }] } });
    return { ok: true, bytes: result.bytes };
  });
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  const errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      document.getElementById('track-add').click(); await wait(200);
      document.querySelector('[data-add="vocal"]').click(); await wait(500);
      out.hasButton = Boolean(document.getElementById('diff-preview'));
      out.badge = document.getElementById('diff-badge')?.textContent || '';
      // 给音符加歌词，再点试听
      const note = document.querySelector('[data-note]');
      if (note) { note.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 0, clientY: 0 })); }
      document.getElementById('diff-preview')?.click();
      await wait(2500);
      out.message = document.getElementById('status-message')?.textContent || '';
      return out;
    })()`, true);
    const ok = result.hasButton === true && /DiffSinger/.test(result.badge) && /DiffSinger/.test(result.message);
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-ds-ui.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-ds-ui.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
