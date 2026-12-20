// HARMONIA v1.2.4 综合视觉与功能验收脚本（像素单块效果器 + 音轨槽内置像素乐器 + Title 内置化 + AI 创作 Agent）
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(root, '..', 'evidence', 'ui-v1.2.4');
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
  ipcMain.handle('ai:settings', () => ({ ok: true, endpoint: 'https://api.deepseek.com/v1', model: '', hasKey: false }));
  ipcMain.handle('ai:save-settings', () => ({ ok: true, hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('app:capabilities', () => ({ ok: true, m4a: { available: true, backend: 'afconvert' }, platform: process.platform }));
  ipcMain.handle('sample:folders', () => ({ ok: true, folders: [] }));
  ipcMain.handle('voicebank:library', () => ({ ok: true, roots: [], voicebanks: [] }));
  ipcMain.handle('voicebank:open', () => ({ ok: false }));
  ipcMain.handle('diffsinger:probe', () => ({ ok: true, available: false }));
  ipcMain.on('project:dirty', () => {});
  app.on('window-all-closed', (e) => e.preventDefault());

  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 930,
    webPreferences: {
      preload: path.join(root, 'electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      offscreen: true
    }
  });
  const errors = [];
  win.webContents.on('console-message', (ev) => {
    if (ev.level === 'error' || ev.level === 3) errors.push(ev.message);
  });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const shot = async (name) => {
    await pause(260);
    const img = await win.webContents.capturePage();
    const file = path.join(outDir, `${name}.png`);
    fs.writeFileSync(file, img.toPNG());
    console.log('SHOT', file);
  };

  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1200);
    await run(`(() => { const w = document.getElementById('welcome'); if (w?.open) w.close(); })()`);
    await pause(450);

    // 1. Main screen: check built-in Title, left track slots pixel art, zero inspector-scene-card
    const mainCheck = await run(`(() => {
      const rows = [...document.querySelectorAll('.track-row')];
      return {
        version: document.querySelector('.version-pill')?.textContent,
        titleBuiltIn: Boolean(document.querySelector('header.titlebar[data-component="Title"] .project-title')),
        inspectorSceneCards: document.querySelectorAll('.inspector-scene-card').length,
        trackArts: rows.slice(0, 4).map(r => ({
          name: r.querySelector('.track-name-edit')?.value,
          inst: r.querySelector('.track-slot-inst')?.textContent,
          art: r.querySelector('.track-slot-art-svg')?.dataset?.art
        }))
      };
    })()`);
    await shot('02-main-1440x930');

    // 2. Pedalboard: open, toggle AMP stompbox footswitch, verify active state & ADSR visible
    await run(`document.getElementById('toggle-mixer')?.click();`);
    await pause(300);
    await run(`document.getElementById('open-pedals')?.click();`);
    await pause(400);
    await run(`document.querySelector('[data-pedal-switch="amp"]')?.click();`);
    await pause(350);
    const pedalCheck = await run(`(() => {
      const dlg = document.querySelector('dialog.pedalboard-dialog[open]');
      const adsr = dlg?.querySelector('.pedal-adsr-dock')?.getBoundingClientRect();
      const body = dlg?.querySelector('.modal-body')?.getBoundingClientRect();
      return {
        stompboxes: dlg?.querySelectorAll('.stomp-box').length || 0,
        cables: dlg?.querySelectorAll('.stomp-cable-svg').length || 0,
        jacks: dlg?.querySelectorAll('.pedal-jack-terminal').length || 0,
        ampOn: dlg?.querySelector('[data-pedal="amp"]')?.classList.contains('on') || false,
        adsrVisibleInBody: Boolean(adsr && body && adsr.bottom <= body.bottom + 8)
      };
    })()`);
    await shot('03b-pedalboard-1440x930');
    await run(`document.querySelector('dialog[open]')?.close(); document.getElementById('toggle-mixer')?.click();`);
    await pause(250);

    // 3. AI Agent Panel: open, switch to Auto-Compose mode, run 3-minute Japanese lyrical instrumental!
    await run(`document.getElementById('toggle-ai')?.click();`);
    await pause(300);
    await run(`document.querySelector('[data-ai-mode="auto"]')?.click();`);
    await pause(200);
    await run(`(() => {
      const ta = document.getElementById('ai-prompt');
      ta.value = '创作一首三分钟的日系抒情纯音乐，以钢琴为主，加入弦乐、贝斯和轻柔鼓组。';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('generate-ai')?.click();
    })()`);
    await pause(700);
    const aiCheck = await run(`(() => {
      const rows = [...document.querySelectorAll('.track-row')];
      return {
        projectName: document.getElementById('project-name')?.value,
        bpm: Number(document.getElementById('tempo')?.value),
        bars: Number(document.getElementById('bars')?.value),
        tracks: rows.map(r => ({
          name: r.querySelector('.track-name-edit')?.value,
          art: r.querySelector('.track-slot-art-svg')?.dataset?.art
        })),
        toolChips: [...document.querySelectorAll('.ai-tool-chip')].map(c => c.textContent),
        hasMic: Boolean(document.getElementById('ai-mic')),
        hasUndo: Boolean(document.getElementById('ai-undo')),
        hasSnap: Boolean(document.getElementById('ai-restore-snap')) && !document.getElementById('ai-restore-snap').disabled
      };
    })()`);
    await shot('10-ai-agent-composed-1440x930');

    // 4. AI Settings dialog (DeepSeek / OpenAI / Ollama + Test Connection)
    await run(`document.getElementById('ai-settings')?.click();`);
    await pause(350);
    const settingsCheck = await run(`(() => ({
      open: Boolean(document.querySelector('dialog[open]')),
      presets: document.querySelectorAll('[data-ai-preset-ep]').length,
      hasTestBtn: Boolean(document.getElementById('settings-test')),
      endpoint: document.getElementById('endpoint')?.value
    }))()`);
    await shot('11-ai-settings-1440x930');

    const ok = mainCheck.inspectorSceneCards === 0
      && mainCheck.titleBuiltIn
      && pedalCheck.stompboxes === 9
      && pedalCheck.cables === 9
      && pedalCheck.jacks === 2
      && pedalCheck.ampOn
      && aiCheck.tracks.length === 4
      && aiCheck.hasMic && aiCheck.hasSnap
      && settingsCheck.open && settingsCheck.presets === 4 && settingsCheck.hasTestBtn
      && errors.length === 0;

    console.log(JSON.stringify({ ok, mainCheck, pedalCheck, aiCheck, settingsCheck, errors }, null, 2));
    app.exit(ok ? 0 : 1);
  } catch (err) {
    console.error(err);
    app.exit(1);
  }
});
