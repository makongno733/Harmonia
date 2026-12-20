// UI 视觉快照捕获：用于重构前后对比与多尺寸/跨平台复核
// 用法：npx electron --no-sandbox scripts/ui-capture.cjs [outDir]
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outIdx = process.argv.indexOf('--out');
const outDir = path.resolve(outIdx >= 0 && process.argv[outIdx + 1] ? process.argv[outIdx + 1] : path.join(root, '..', 'evidence', 'ui-v1.2.0', 'before'));
fs.mkdirSync(outDir, { recursive: true });

const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '2');

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:recent', () => ({ ok: true, items: [] }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: 'claude-3-7-sonnet', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('app:capabilities', () => ({ ok: true, m4a: { available: true, backend: 'afconvert' }, platform: process.platform }));
  ipcMain.handle('sample:folders', () => ({ ok: true, folders: [] }));
  ipcMain.handle('voicebank:library', () => ({ ok: true, roots: [], voicebanks: [] }));
  ipcMain.handle('voicebank:open', () => ({ ok: false }));
  ipcMain.handle('diffsinger:probe', () => ({ ok: true, available: false }));
  ipcMain.on('project:dirty', () => {});
  app.on('window-all-closed', (e) => e.preventDefault());

  const runWindow = async (width, height, preloadPath, fn) => {
    const win = new BrowserWindow({
      show: false,
      width,
      height,
      webPreferences: {
        preload: preloadPath || path.join(root, 'electron/preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        offscreen: true
      }
    });
    const errors = [];
    win.webContents.on('console-message', (ev) => {
      if (ev.level === 'error' || ev.level === 3) errors.push(ev.message);
    });
    const shot = async (name) => {
      await pause(220);
      const img = await win.webContents.capturePage();
      const file = path.join(outDir, `${name}.png`);
      fs.writeFileSync(file, img.toPNG());
      console.log('SHOT', file, img.getSize());
    };
    const run = (code) => win.webContents.executeJavaScript(code, true);
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1200);
    await fn({ win, shot, run, errors });
    return { win, errors };
  };

  try {
    const allErrors = [];
    const wins = [];

    // 1. 1440x930 -> 1100x740 -> 1024x700 in one window
    const r1 = await runWindow(1440, 930, null, async ({ win, shot, run }) => {
      await shot('01-welcome-1440x930');
      await run(`(() => {
        const w = document.getElementById('welcome');
        const demoBtn = w?.querySelector('[data-welcome="demo"]') || w?.querySelector('[data-welcome="new"]');
        if (demoBtn) demoBtn.click();
        else if (w?.open) w.close();
      })()`);
      await pause(800);
      await shot('02-main-1440x930');

      // Select Piano A track to inspect acoustic piano pixel-art backdrop
      await run(`(() => {
        const pianoRow = [...document.querySelectorAll('.track-row')].find(r => r.querySelector('.track-name-edit')?.value?.includes('钢琴'));
        if (pianoRow) pianoRow.click();
      })()`);
      await pause(350);
      await shot('02c-piano-backdrop-1440x930');

      // Select main Drums track ("鼓组") to verify GM drum kit piano roll
      await run(`(() => {
        const rows = [...document.querySelectorAll('.track-row')].filter(r => r.dataset.family === 'drums');
        const drumRow = rows.find(r => r.querySelector('.track-name-edit')?.value === '鼓组') || rows[0];
        if (drumRow) drumRow.click();
      })()`);
      await pause(450);
      await shot('02b-drums-roll-1440x930');

      // Return to Bass track for mixer & pedalboard
      await run(`document.querySelector('.track-row')?.click();`);
      await pause(300);

      await run(`document.getElementById('toggle-mixer')?.click();`);
      await pause(400);
      await shot('03-mixer-1440x930');

      await run(`document.getElementById('open-pedals')?.click();`);
      await pause(450);
      await shot('03b-pedalboard-1440x930');

      await run(`document.querySelector('[data-pedal-detail="eq"]')?.click();`);
      await pause(450);
      await shot('03c-eq-proq-1440x930');

      await run(`document.querySelector('dialog#modal[open]')?.close(); document.getElementById('open-devices')?.click();`);
      await pause(400);
      await shot('04-devices-1440x930');

      await run(`document.querySelector('dialog#modal[open]')?.close(); document.getElementById('toggle-mixer')?.click();`);
      await pause(250);
      await run(`document.getElementById('export-menu')?.click();`);
      await pause(200);
      await run(`document.getElementById('export-dialog')?.click();`);
      await pause(400);
      await shot('05-export-1440x930');

      await run(`document.querySelector('dialog#modal[open]')?.close();`);
      await pause(200);

      // Resize to 1100x740
      win.setContentSize(1100, 740);
      await pause(450);
      await shot('06-main-1100x740');

      // Resize to 1024x700 narrow compact mode
      win.setContentSize(1024, 700);
      await pause(450);
      await shot('07-narrow-1024x700');
      await run(`document.getElementById('toggle-mixer')?.click();`);
      await pause(400);
      await shot('08-narrow-mixer-1024x700');
    });
    wins.push(r1.win);
    allErrors.push(...r1.errors);

    // 2. Windows win32 branch (forced platform preload)
    const winPreload = path.join(outDir, '_win32-preload.cjs');
    const origPreload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8');
    fs.writeFileSync(winPreload, origPreload.replace(/platform:\s*process\.platform/, "platform: 'win32'"));
    const r2 = await runWindow(1440, 930, winPreload, async ({ shot, run }) => {
      await run(`(() => { const w = document.getElementById('welcome'); const b = w?.querySelector('[data-welcome="demo"]') || w?.querySelector('[data-welcome="new"]'); if (b) b.click(); else if (w?.open) w.close(); })()`);
      await pause(800);
      await shot('09-win32-1440x930');
    });
    wins.push(r2.win);
    allErrors.push(...r2.errors);
    try { fs.unlinkSync(winPreload); } catch {}
    for (const w of wins) try { w.destroy(); } catch {}

    console.log(JSON.stringify({ ok: true, outDir, errors: allErrors }));
    app.exit(0);
  } catch (err) {
    console.error(err.stack || err);
    app.exit(1);
  }
});
