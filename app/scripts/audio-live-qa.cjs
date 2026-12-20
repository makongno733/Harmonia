// 实时播放音频 QA 探针：真实窗口中点播放 & 试听，直接测量 Master/轨道 Analyser 信号电平与 AudioContext 状态
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:recent', () => ({ ok: true, items: [] }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('app:capabilities', () => ({ ok: true, m4a: { available: true, backend: 'afconvert' }, platform: process.platform }));
  ipcMain.handle('sample:folders', () => ({ ok: true, folders: [] }));
  ipcMain.handle('voicebank:library', () => ({ ok: true, roots: [], voicebanks: [] }));
  ipcMain.handle('voicebank:open', () => ({ ok: false }));
  ipcMain.handle('diffsinger:probe', () => ({ ok: true, available: false }));
  ipcMain.on('project:dirty', () => {});

  const win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(root, 'electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      offscreen: true
    }
  });
  const logs = [];
  win.webContents.on('console-message', (ev) => logs.push({ level: ev.level, msg: ev.message }));
  const run = (code) => win.webContents.executeJavaScript(code, true);

  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1200);
    await run(`document.getElementById('welcome')?.close();`);
    await pause(300);

    // Click Play button
    await run(`document.getElementById('play')?.click();`);
    await pause(1200);

    const probe = await run(`(async () => {
      const k = window.__kithara;
      const a = k.audio;
      const g = k.graph;
      const ctx = a.context;
      let maxMasterPeak = 0;
      let maxTrackPeak = 0;
      const posStart = a.currentPosition ? a.currentPosition() : a.position;
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 60));
        if (g?.masterAnalyser) {
          const buf = new Float32Array(g.masterAnalyser.fftSize);
          g.masterAnalyser.getFloatTimeDomainData(buf);
          for (let j = 0; j < buf.length; j++) {
            const v = Math.abs(buf[j]);
            if (v > maxMasterPeak) maxMasterPeak = v;
          }
        }
        if (g?.channels) {
          for (const ch of g.channels.values()) {
            if (!ch.analyser) continue;
            const buf = new Float32Array(ch.analyser.fftSize);
            ch.analyser.getFloatTimeDomainData(buf);
            for (let j = 0; j < buf.length; j++) {
              const v = Math.abs(buf[j]);
              if (v > maxTrackPeak) maxTrackPeak = v;
            }
          }
        }
      }
      const posEnd = a.currentPosition ? a.currentPosition() : a.position;
      return {
        running: a.running,
        ctxState: ctx?.state || 'none',
        sampleRate: ctx?.sampleRate || 0,
        sf2Status: k.state.sf2Status,
        sf2Error: k.state.sf2Error,
        hasBank: Boolean(a.bank),
        hasGraph: Boolean(g),
        channelCount: g?.channels?.size || 0,
        eventsCount: a.events?.length || 0,
        posStart: +posStart.toFixed(2),
        posEnd: +posEnd.toFixed(2),
        maxMasterPeak: +maxMasterPeak.toFixed(5),
        maxTrackPeak: +maxTrackPeak.toFixed(5),
        masterGain: k.project.masterGain
      };
    })()`);

    await run(`document.getElementById('play')?.click();`);
    console.log('AUDIO_QA_RESULT:', JSON.stringify({ probe, logs }, null, 2));
    const ok = probe.running && probe.ctxState === 'running' && probe.posEnd > probe.posStart && probe.maxMasterPeak > 0.001;
    app.exit(ok ? 0 : 1);
  } catch (err) {
    console.error(err.stack || err);
    app.exit(1);
  }
});
