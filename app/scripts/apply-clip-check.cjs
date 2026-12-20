// 验收：工坊「应用到片段」把歌词/语言/引擎/表情写进工程，且一次撤销可还原。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  let saved = null;
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', (_event, project) => { saved = project; return { ok: true }; });
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('diffsinger:probe', () => ({ ok: true, available: true, problems: [] }));
  ipcMain.on('project:dirty', () => {});
  const errors = [];
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      document.getElementById('track-add').click(); await wait(200);
      document.querySelector('[data-add="vocal"]').click(); await wait(400);
      document.getElementById('open-vocal-workshop').click(); await wait(400);
      const dialog = document.querySelector('dialog[open]');
      out.hasApply = Boolean(dialog.querySelector('#vw-apply'));
      // 歌词节点填写 hello world，语言节点改英语，声库节点选 DiffSinger
      const lyricsInput = dialog.querySelector('.vw-text');
      lyricsInput.value = 'hello world again';
      lyricsInput.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(200);
      const dialog2 = document.querySelector('dialog[open]');
      const langSelect = dialog2.querySelector('.vw-select[data-param$=":language"]');
      if (langSelect) { langSelect.value = 'en'; langSelect.dispatchEvent(new Event('change', { bubbles: true })); }
      await wait(200);
      const dialog3 = document.querySelector('dialog[open]');
      const engineSelect = dialog3.querySelector('.vw-select[data-param$=":engine"]');
      if (engineSelect) { engineSelect.value = 'diffsinger'; engineSelect.dispatchEvent(new Event('change', { bubbles: true })); }
      await wait(200);
      const dialog4 = document.querySelector('dialog[open]');
      const pitchInputs = dialog4.querySelectorAll('[data-param$=":portamento"], [data-param$=":vibrato"]');
      for (const input of pitchInputs) { if (input.dataset.param.endsWith(':portamento')) { input.value = '0.12'; input.dispatchEvent(new Event('change', { bubbles: true })); } }
      await wait(200);
      const dialog5 = document.querySelector('dialog[open]');
      dialog5.querySelector('#vw-apply').click();
      await wait(400);
      out.status = document.querySelector('#vw-status')?.textContent || '';
      out.dialogStillOpen = Boolean(document.querySelector('dialog[open]'));
      return out;
    })()`, true);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const vocal = saved?.tracks?.find((track) => track.kind === 'vocal');
    const notes = vocal?.patterns?.[0]?.notes || [];
    result.savedLyrics = notes.map((note) => note.lyric);
    result.savedLanguage = vocal?.vocal?.language || null;
    result.savedEngine = vocal?.vocal?.engine || null;
    result.savedStyle = vocal?.vocal?.style || null;
    result.savedWorkflow = Boolean(vocal?.vocal?.workflow?.nodes?.length);
    // 撤销：Cmd+Z
    win.webContents.send('command', 'undo');
    await new Promise((resolve) => setTimeout(resolve, 1400));
    const afterUndo = saved?.tracks?.find((track) => track.kind === 'vocal');
    result.afterUndoLyrics = (afterUndo?.patterns?.[0]?.notes || []).map((note) => note.lyric);
    result.afterUndoLanguage = afterUndo?.vocal?.language || null;
    const ok = result.hasApply && result.dialogStillOpen
      && result.savedLyrics.join(' ') === 'hello world again'
      && result.savedLanguage === 'en' && result.savedEngine === 'diffsinger'
      && result.savedStyle?.portamento === 0.12 && result.savedWorkflow
      && result.afterUndoLyrics.join(' ') !== 'hello world again';
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-apply-clip.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-apply-clip.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
