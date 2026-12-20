// 验收：导出页能把 DiffSinger 歌声轨渲染进 WAV（真实模型 + 真实导出页）。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const diffsinger = require('../electron/diffsinger.cjs');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-dsx-'));
const target = path.join(os.tmpdir(), 'kithara-diff-vocal.wav');
const temp = target + '.part';

app.whenReady().then(async () => {
  installFontProtocol();
  const stages = [];
  const stream = fs.createWriteStream(temp);
  ipcMain.handle('diffsinger:render', (_event, payload) => diffsinger.render({ userData, spec: payload.spec }).then((result) => ({ ok: true, bytes: result.bytes })));
  ipcMain.on('export:chunk', (_event, payload) => stream.write(Buffer.from(payload.data)));
  ipcMain.on('export:progress', (_event, payload) => stages.push(payload.stage));
  const done = new Promise((resolve, reject) => {
    ipcMain.on('export:done', (_event, payload) => stream.end(() => {
      fs.renameSync(temp, target);
      const bytes = fs.readFileSync(target);
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      let peak = 0;
      for (let i = 44; i + 2 < Math.min(bytes.length, 44 + 44100 * 8); i += 3) {
        let raw = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16);
        if (raw & 0x800000) raw -= 0x1000000;
        peak = Math.max(peak, Math.abs(raw / 8388608));
      }
      resolve({ bytes: bytes.length, peak: +peak.toFixed(3), sampleRate: view.getUint32(24, true), missing: payload?.missingLibraries || [] });
    }));
    ipcMain.on('export:failed', (_event, message) => reject(new Error(String(message))));
  });

  const worker = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, 'electron/export-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  await worker.loadFile(path.join(root, 'electron/export.html'));
  const project = {
    format: 'museline', version: 1, id: 'dsx', name: 'DiffSinger 导出', bpm: 120, bars: 2, root: 0, scale: 'minor', masterGain: 0.8, soundfont: true,
    tracks: [{
      id: 'v1', name: 'Chiaki', kind: 'vocal', instrument: 'keys', color: '#e0a6b8', gain: 0.9, pan: 0, mute: false, solo: false, locked: false,
      vocal: { bankPitch: 57, language: 'ja', engine: 'diffsinger' },
      patterns: [{ id: 'p1', name: 'A', length: 8, notes: [
        { id: 'n1', pitch: 60, start: 0, duration: 2, velocity: 0.8, lyric: 'あ' },
        { id: 'n2', pitch: 62, start: 2, duration: 2, velocity: 0.8, lyric: 'か' }
      ] }],
      clips: [{ id: 'c1', patternId: 'p1', start: 0, length: 8 }]
    }]
  };
  worker.webContents.send('export:run', { project, options: { format: 'wav', sampleRate: 44100, channels: 2, bitDepth: 24, normalize: true }, soundfont: true });
  const result = await Promise.race([done, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 180000))]);
  const ok = result.peak > 0.02 && result.bytes > 100000 && stages.some((stage) => /DiffSinger/.test(stage));
  const report = { ok, result, stages: stages.slice(0, 8) };
  fs.writeFileSync('/tmp/kithara-ds-export.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  app.exit(ok ? 0 : 1);
}).catch((error) => { console.error(error.stack); app.exit(1); });
