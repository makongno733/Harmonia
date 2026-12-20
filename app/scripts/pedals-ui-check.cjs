// 验收：音色链面板能在真实界面里打开、切换预设、开关踏板，并写进自动恢复工程。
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
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const out = {};
      document.getElementById('toggle-mixer')?.click();
      await wait(200);
      document.getElementById('open-pedals').click();
      await wait(300);
      const dialog = document.querySelector('dialog[open]');
      out.opened = Boolean(dialog);
      out.pedals = dialog ? dialog.querySelectorAll('.pedal').length : 0;
      out.presets = dialog ? dialog.querySelectorAll('[data-pedal-preset]').length : 0;
      out.knobs = dialog ? dialog.querySelectorAll('.pedal-knobs .knob').length : 0;
      out.switches = dialog ? dialog.querySelectorAll('[data-pedal-switch]').length : 0;

      // 选「高增益主音」预设
      dialog.querySelector('[data-pedal-preset="lead"]')?.click();
      await wait(400);
      const dialog2 = document.querySelector('dialog[open]');
      out.presetActive = dialog2?.querySelector('[data-pedal-preset="lead"]')?.classList.contains('active') || false;
      out.ampSwitchedOn = dialog2?.querySelector('[data-pedal="amp"]')?.classList.contains('on') || false;
      out.gateSwitchedOn = dialog2?.querySelector('[data-pedal="gate"]')?.classList.contains('on') || false;

      // 关掉降噪
      dialog2.querySelector('[data-pedal-switch="gate"]')?.click();
      await wait(400);
      const dialog3 = document.querySelector('dialog[open]');
      out.gateToggledOff = !(dialog3?.querySelector('[data-pedal="gate"]')?.classList.contains('on'));
      out.dialogStayedOpen = Boolean(dialog3);

      // 改一个旋钮值（写入输入框并触发 change）
      const input = dialog3?.querySelector('[data-pedal-path="amp.drive"]');
      if (input) { input.value = '0.33'; input.dispatchEvent(new Event('change', { bubbles: true })); }
      await wait(1200);
      return out;
    })()`, true);
    const checks = ['opened', 'presetActive', 'ampSwitchedOn', 'gateSwitchedOn', 'gateToggledOff', 'dialogStayedOpen'];
    const track = saved?.tracks?.find((item) => item.pedals || item.mix);
    const pedalTrack = saved?.tracks?.find((item) => item.pedals?.amp?.on === true);
    result.savedComp = pedalTrack?.mix?.compRatio ?? null;
    result.savedDrive = pedalTrack?.pedals?.amp?.drive ?? null;
    result.savedGate = pedalTrack?.pedals?.gate?.on ?? null;
    const ok = checks.every((key) => result[key] === true) && result.pedals === 10 && result.presets === 9 && result.knobs >= 24 && result.switches === 10
      && result.savedComp === 6 && result.savedDrive === 0.33 && result.savedGate === false;
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-pedals-ui.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-pedals-ui.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
