// 验收：菜单「打开示例曲」能把 Alice Maestra 装进界面。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:reset-path', () => ({ok: true}));
  ipcMain.handle('project:recent', () => ({ok: true, items: []}));
  ipcMain.handle('voicebank:library', () => ({ok: true, banks: []}));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  const errors = [];
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    win.webContents.send('command', 'demo');
    await new Promise((resolve) => setTimeout(resolve, 1800));
    const result = await win.webContents.executeJavaScript(`(() => ({
      title: document.getElementById('project-name')?.value || '',
      tracks: document.querySelectorAll('#track-rows .track-row[data-track]').length,
      bars: document.querySelector('.region') ? 0 : Number(document.getElementById('bars')?.value || 0),
      tempo: Number(document.getElementById('tempo')?.value || 0),
      names: [...document.querySelectorAll('#track-rows .track-name-edit')].map((el) => el.value.trim()).slice(0, 9),
      // 音符层只挂载视口内的节点；总数从工程模型读，挂载数单独记录
      notes: window.__kithara.project.tracks.reduce((sum, track) => sum + track.patterns.reduce((n, pattern) => n + pattern.notes.length, 0), 0),
      mounted: document.querySelectorAll('[data-note]').length,
      vocal: document.querySelector('.track-row.active .track-name-edit')?.value
    }))()`, true);
    const ok = /Alice Maestra/.test(result.title) && result.tracks === 10 && result.bars === 141 && Math.round(result.tempo) === 147 && result.notes > 500 && result.vocal?.includes('月の窓');
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-demo-open.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-demo-open.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
