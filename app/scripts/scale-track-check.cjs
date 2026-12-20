// 验收：编排里的“05 新声部”入口 + 调式 chip 的英文缩略与展开菜单。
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
      const rows = () => document.querySelectorAll('#track-rows .track-row').length;
      const addButton = document.getElementById('track-add');
      out.addRowExists = Boolean(addButton);
      out.addRowIndex = document.querySelector('.tracks-label span')?.textContent.trim();
      out.rowsBefore = rows();
      out.expectedIndex = String(out.rowsBefore).padStart(2, '0');
      addButton.click();
      await wait(150);
      out.menuOpened = Boolean(document.querySelector('.track-add-pop'));
      document.querySelector('[data-add="synth"]')?.click();
      await wait(250);
      out.rowsAfter = rows();
      out.added = out.rowsAfter === out.rowsBefore + 1;
      out.addRowIndexAfter = document.querySelector('.tracks-label span')?.textContent.trim();

      // 调式 chip
      const chip = document.getElementById('scale-toggle');
      const text = () => document.getElementById('scale-toggle').textContent.replace(/\\s+/g, ' ').trim();
      out.chipBefore = text();
      out.chipHasEnglish = /^[A-G][#♯♭]?\\s*[a-z.]+$/.test(out.chipBefore);
      chip.click();
      await wait(700);
      const menu = document.querySelector('.scale-menu');
      out.scaleMenu = Boolean(menu);
      out.roots = menu?.querySelectorAll('[data-scale-root]').length || 0;
      out.modes = menu?.querySelectorAll('[data-scale-mode]').length || 0;
      out.modeLabels = [...(menu?.querySelectorAll('[data-scale-mode] b') || [])].map((el) => el.textContent).slice(0, 4);
      const modeButton=document.querySelector('[data-scale-mode="dorian"]');
      out.modeOnclick=typeof modeButton?.onclick;
      out.modeCovered=(()=>{if(!modeButton)return null;const r=modeButton.getBoundingClientRect();const el=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return el?el.className:null;})();
      modeButton?.click();
      await wait(450);
      out.toast=document.getElementById('toast')?.textContent;
      out.afterMode = text();
      out.modeApplied = out.afterMode.includes('dor');
      document.querySelector('[data-scale-root="5"]')?.click();
      await wait(450);
      out.afterRoot = text();
      out.rootApplied = out.afterRoot.startsWith('F');
      out.menuStillOpen = Boolean(document.querySelector('.scale-menu'));
      document.body.click();
      await wait(160);
      out.menuClosed = !document.querySelector('.scale-menu');
      return out;
    })()`, true);
    const checks = ['addRowExists', 'added', 'chipHasEnglish', 'scaleMenu', 'modeApplied', 'rootApplied', 'menuClosed'];
    const report = { ok: checks.every((key) => result[key] === true) && result.roots === 12 && result.modes >= 8 && result.addRowIndexAfter === String(result.rowsBefore + 1).padStart(2, '0'), result, errors };
    fs.writeFileSync('/tmp/kithara-scale-track.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-scale-track.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
