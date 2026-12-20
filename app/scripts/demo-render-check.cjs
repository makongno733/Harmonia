// 验收：内置示例曲能通过真实的导出页渲染出声音（只渲染前 8 小节，避免整首 4 分钟）。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

const target = path.join(os.tmpdir(), 'kithara-demo-preview.wav');
const temp = target + '.part';
const log = (...args) => console.log(...args);
const finish = (payload) => { log(JSON.stringify(payload, null, 1)); setTimeout(() => app.exit(payload.ok ? 0 : 1), 80); };
process.on('uncaughtException', (error) => finish({ ok: false, error: error.message }));

app.whenReady().then(async () => {
  installFontProtocol();
  fs.rmSync(target, { force: true });
  fs.rmSync(temp, { force: true });
  const stream = fs.createWriteStream(temp);
  let done = false;
  const close = (payload) => { if (!done) { done = true; finish(payload); } };
  const file = path.join(root, 'src/demo-song.mjs');
  const { pathToFileURL } = require('node:url');
  const { demoSong } = await import(pathToFileURL(file).href);
  const project = demoSong();

  ipcMain.on('export:chunk', (_event, payload) => stream.write(Buffer.from(payload.data)));
  ipcMain.on('export:done', (_event, payload) => stream.end(() => {
    fs.renameSync(temp, target);
    const bytes = fs.readFileSync(target);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let peak = 0;
    for (let offset = 44; offset + 3 < bytes.length && offset < 44 + 44100 * 12; offset += 3) {
      const raw = (bytes[offset] << 8) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 24);
      peak = Math.max(peak, Math.abs(raw / 8388608));
    }
    close({ ok: true, bytes: bytes.length, sampleRate: view.getUint32(24, true), channels: view.getUint16(22, true), nonSilent: peak > 0.01, peak: +peak.toFixed(3), missingLibraries: payload?.missingLibraries || [], missingAudio: payload?.missingAudio || [] });
  }));
  ipcMain.on('export:failed', (_event, message) => close({ ok: false, error: String(message) }));

  const worker = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, 'electron/export-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  worker.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) log('[page]', String(event.message).slice(0, 200)); });
  await worker.loadFile(path.join(root, 'electron/export.html'));
  log('# demo', JSON.stringify({ bars: project.bars, bpm: project.bpm, tracks: project.tracks.length, notes: project.tracks.reduce((s, t) => s + t.patterns[0].notes.length, 0) }));
  worker.webContents.send('export:run', { project, options: { format: 'wav', sampleRate: 44100, channels: 2, bitDepth: 24, normalize: true, startBar: 0, endBar: 8 }, soundfont: true });
  setTimeout(() => close({ ok: false, error: 'timeout' }), 180000);
});
