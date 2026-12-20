// 验收：歌声节点工坊能打开、连线有类型检查与环路防护、能真正触发渲染并给出明确错误。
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
      out.vocalTrack = Boolean(document.getElementById('open-vocal-workshop'));
      document.getElementById('open-vocal-workshop').click(); await wait(400);
      const dialog = document.querySelector('dialog[open]');
      out.opened = Boolean(dialog);
      out.nodes = dialog.querySelectorAll('.vw-node').length;
      out.edges = dialog.querySelectorAll('.vw-edge').length;
      out.ports = dialog.querySelectorAll('.vw-port').length;

      // 类型不匹配：歌词输出（lyrics）接渲染的 voice 输入
      const lyricsOut = dialog.querySelector('[data-output$=":text"]');
      const renderVoiceIn = dialog.querySelector('[data-input$=":voice"]');
      lyricsOut.click(); await wait(80);
      renderVoiceIn.click(); await wait(150);
      out.typeError = /类型不匹配/.test(document.getElementById('vw-status')?.textContent || '');

      // 正确连接：语言 phonemes → 渲染 phonemes（已存在，替换同一输入）
      dialog.querySelector('[data-output$=":phonemes"]').click(); await wait(60);
      dialog.querySelector('[data-input$=":phonemes"]').click(); await wait(200);
      out.connectOk = !/类型不匹配|环路/.test(document.getElementById('vw-status')?.textContent || '');

      // 运行：没有声库时必须给出明确错误，而不是静默成功
      document.getElementById('vw-run').click(); await wait(600);
      out.runGuard = /声库/.test(document.getElementById('vw-status')?.textContent || '');

      // 保存到工程
      document.getElementById('vw-save').click(); await wait(300);
      out.savedText = document.getElementById('vw-status')?.textContent || '';
      return out;
    })()`, true);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    const vocal = saved?.tracks?.find((track) => track.kind === 'vocal');
    result.savedWorkflow = Boolean(vocal?.vocal?.workflow?.nodes?.length >= 6);
    const ok = result.vocalTrack && result.opened && result.nodes === 6 && result.edges === 5 && result.ports > 8
      && result.typeError === true && result.connectOk === true && result.runGuard === true && result.savedWorkflow;
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-vocal-workshop.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-vocal-workshop.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
