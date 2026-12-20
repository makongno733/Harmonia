// 验收：即时提示只出现在左下角状态行；TAP 的速度读数就在按钮旁，不再弹 toast。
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
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const out = {};
      out.noToastElement = !document.getElementById('toast');
      const message = document.getElementById('status-message');
      const messageText = () => document.getElementById('status-message')?.textContent || '';
      const messageKind = () => document.getElementById('status-message')?.dataset.kind || '';
      out.hasStatusLine = Boolean(message) && message.getAttribute('role') === 'status';
      out.statusInStatusbar = Boolean(message?.closest('.statusbar'));

      // 三下 TAP：读数出现在按钮旁，状态行保持安静
      const tap = document.getElementById('tap-tempo');
      tap.click(); await wait(520); tap.click(); await wait(520); tap.click(); await wait(420);
      const readout = document.querySelector('.tap-readout');
      out.tapReadout = readout?.textContent?.trim() || '';
      out.tapNearButton = (() => {
        if (!readout) return false;
        const a = document.getElementById('tap-tempo').getBoundingClientRect(), b = readout.getBoundingClientRect();
        return b.left >= a.left && b.left - a.right < 60 && Math.abs(b.top - a.top) < 24;
      })();
      out.noMessageOnTap = !messageText().trim();
      out.debug = {
        tapRect: (() => { const el = document.getElementById('tap-tempo'); const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })(),
        exportOnclick: typeof document.getElementById('export-menu').onclick,
        exportWavOnclick: typeof document.getElementById('export-wav').onclick,
        readoutRect: readout ? (() => { const r = readout.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })() : null,
      };

      // 其它即时提示走左下角
      document.getElementById('export-menu').click(); await wait(120);
      out.debug.popHiddenAfterMenu = document.getElementById('export-pop').classList.contains('hidden');
      // 前台音频导出在离屏、无硬件加速的环境里要渲染整首（几十秒），不适合当“即时提示”的触发器；
      // 改用导出 MIDI：它会在开工时立刻写状态行，同样走左下角那条通道。
      document.getElementById('export-midi').click();
      for (let i = 0; i < 24 && !messageText().trim(); i += 1) await wait(250);
      out.debug.midiMessage = messageText();
      out.debug.popHidden = document.getElementById('export-pop')?.classList.contains('hidden');
      out.debug.msg = message.textContent;
      out.messageShown = Boolean(messageText().trim());
      out.messageKind = messageKind();
      const rect = document.getElementById('status-message').getBoundingClientRect();
      out.messageAtBottomLeft = rect.left < innerWidth * 0.55 && rect.bottom > innerHeight - 40 && rect.width > 10;
      return out;
    })()`, true);
    const checks = ['noToastElement', 'hasStatusLine', 'statusInStatusbar', 'tapNearButton', 'noMessageOnTap', 'messageShown', 'messageAtBottomLeft'];
    const report = { ok: checks.every((key) => result[key] === true) && /^\d+(\.\d+)?$/.test(result.tapReadout), result, errors };
    fs.writeFileSync('/tmp/kithara-notice.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-notice.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
