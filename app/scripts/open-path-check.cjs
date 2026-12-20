// 验收：主进程把 .museline 路径交给渲染进程后，界面真的换成这个工程。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  const { demoSong } = await import(require('node:url').pathToFileURL(path.join(root, 'src/demo-song.mjs')).href);
  const project = demoSong();
  project.name = '打开测试 · Open Path';
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('project:open-path', () => ({ ok: true, project, path: '/tmp/open-test.museline' }));
  ipcMain.on('project:dirty', () => {});
  const errors = [];
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const api = await win.webContents.executeJavaScript(`({ openPath: typeof window.museline.openPath, onOpenPath: typeof window.museline.onOpenPath })`, true);
    win.webContents.send('open-path', '/tmp/open-test.museline');
    await new Promise((resolve) => setTimeout(resolve, 1600));
    const result = await win.webContents.executeJavaScript(`(() => ({
      title: document.getElementById('project-name')?.value || '',
      tracks: document.querySelectorAll('#track-rows .track-row[data-track]').length,
      bars: Number(document.getElementById('bars')?.value || 0),
      status: document.getElementById('save-status')?.textContent || '',
      // 音符层只挂载视口内的节点，工程里的音符总数要从模型读
      notes: window.__kithara.project.tracks.reduce((sum, track) => sum + track.patterns.reduce((n, pattern) => n + pattern.notes.length, 0), 0),
      mounted: document.querySelectorAll('[data-note]').length
    }))()`, true);
    const ok = api.openPath === 'function' && api.onOpenPath === 'function'
      && /打开测试/.test(result.title) && result.tracks === 10 && result.bars === 141
      && /已打开/.test(result.status) && result.notes > 500;
    const report = { ok, api, result, errors };
    fs.writeFileSync('/tmp/kithara-open-path.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-open-path.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
