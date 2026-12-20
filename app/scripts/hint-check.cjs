// 悬停提示验收：主窗口每个按钮都必须在左下角给出描述；对话框里则浮在指针旁。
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
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const hint = () => document.getElementById('tool-hint');
      const describe = async (el) => {
        document.body.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: document.body }));
        await wait(30);
        el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
        await wait(60);
        return hint()?.textContent?.trim() || '';
      };
      const buttons = [...document.querySelectorAll('.titlebar button, .transport button, .section-head button, .piano-toolbar button, .inspector button, .statusbar button')].filter((el) => el.getBoundingClientRect().width > 4);
      const missing = [];
      const samples = [];
      for (const el of buttons) {
        const text = await describe(el);
        if (!text) missing.push(el.id || el.className || el.textContent.trim().slice(0, 16));
        else if (samples.length < 6) samples.push(text);
      }
      // 混音台
      document.getElementById('toggle-mixer').click();
      await wait(250);
      const mixerButtons = [...document.querySelectorAll('.mixer button')].filter((el) => el.getBoundingClientRect().width > 4);
      let mixerMissing = 0;
      for (const el of mixerButtons) { if (!(await describe(el))) mixerMissing += 1; }
      document.getElementById('close-mixer').click();
      await wait(150);
      // 对话框里仍用浮层
      document.getElementById('export-menu').click();
      await wait(120);
      document.getElementById('export-dialog').click();
      await wait(300);
      const dialogSelect = document.querySelector('dialog[open] select');
      dialogSelect?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      await wait(700);
      const floating = document.getElementById('context-help');
      const dialogFloat = Boolean(floating && !floating.hidden && floating.textContent.trim());
      document.querySelector('dialog[open]')?.close();
      return { buttonCount: buttons.length, missing, samples, mixerButtons: mixerButtons.length, mixerMissing, dialogFloat };
    })()`, true);
    const report = { ok: result.missing.length === 0 && result.mixerMissing === 0 && result.dialogFloat && result.buttonCount > 10, result };
    fs.writeFileSync('/tmp/kithara-hints.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-hints.json', JSON.stringify({ ok: false, error: error.stack }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
