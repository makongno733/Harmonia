// 歌姬交付链验收（真实 Teto 声库）：普通播放的歌声准备、前台（混音）导出、后台导出。
// 用法：npx electron scripts/singer-delivery-check.cjs
// 需要 installers/TETO-tandoku-100619/重音テト音声ライブラリー/重音テト単独音。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol, scanVoicebank, setVoicebankRoot, VOICEBANK_URL } = require('../electron/font-protocol.cjs');
const { decodeOtoBytes, parseOto } = require('../electron/voicebank-parse.cjs');

registerFontScheme();
app.disableHardwareAcceleration();

const BANK = path.resolve(root, '../installers/TETO-tandoku-100619/重音テト音声ライブラリー/重音テト単独音');
const workDir = path.join(os.tmpdir(), 'kithara-singer-delivery');
fs.rmSync(workDir, { recursive: true, force: true });
fs.mkdirSync(workDir, { recursive: true });

/** 读 WAV 的峰值与 RMS（支持 16/24/32f），只用于判断“有没有声音”。 */
function analyseWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const rate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);
  const dataSize = view.getUint32(40, true);
  const frames = dataSize / (bits / 8) / channels;
  let peak = 0, sum = 0;
  const sampleAt = (offset) => {
    if (bits === 16) return view.getInt16(offset, true) / 32768;
    if (bits === 24) { const b0 = view.getUint8(offset), b1 = view.getUint8(offset + 1), b2 = view.getUint8(offset + 2); return ((b0 | (b1 << 8) | (b2 << 16)) << 8 >> 8) / 8388608; }
    if (bits === 32) return view.getFloat32(offset, true);
    return 0;
  };
  const step = Math.max(1, Math.floor(frames / 200000));
  let counted = 0;
  for (let frame = 0; frame < frames; frame += step) {
    for (let channel = 0; channel < channels; channel += 1) {
      const value = sampleAt(44 + (frame * channels + channel) * (bits / 8));
      peak = Math.max(peak, Math.abs(value));
      sum += value * value;
      counted += 1;
    }
  }
  return { rate, channels, bits, seconds: +(frames / rate).toFixed(2), peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, counted)).toFixed(4) };
}

async function buildIndex(bankRoot) {
  const scanned = await scanVoicebank(bankRoot);
  if (!scanned.otoTexts.length) throw new Error('声库目录里没有 oto.ini');
  const entries = [], texts = [];
  for (const oto of scanned.otoTexts) {
    const text = decodeOtoBytes(oto.bytes);
    texts.push(text);
    const dir = oto.relative.includes('/') ? oto.relative.slice(0, oto.relative.lastIndexOf('/')) : '';
    for (const entry of parseOto(text)) entries.push({ ...entry, file: dir ? `${dir}/${entry.file}` : entry.file });
  }
  setVoicebankRoot(bankRoot);
  return { name: path.basename(bankRoot), path: bankRoot, entries: entries.slice(0, 20000), files: scanned.files.slice(0, 20000), otoText: texts.join('\n'), baseUrl: VOICEBANK_URL };
}

app.whenReady().then(async () => {
  installFontProtocol();
  const index = await buildIndex(BANK);
  const exportedFiles = [];
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('project:reset-path', () => ({ ok: true }));
  ipcMain.on('project:dirty', () => {});
  ipcMain.handle('voicebank:open', async (_event, payload) => {
    if (!payload?.path) return { ok: false, error: 'no path' };
    return { ok: true, ...index };
  });
  ipcMain.handle('file:export', async (_event, payload) => {
    const file = path.join(workDir, `export-${exportedFiles.length}.wav`);
    fs.writeFileSync(file, Buffer.from(payload.bytes));
    exportedFiles.push(file);
    return { ok: true, path: file };
  });

  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });

  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(900);
    // 让 restoreVoicebank() 在启动时自动载入真实声库
    await run(`localStorage.setItem('museline-voicebank-path', ${JSON.stringify(BANK)}); true`);
    await win.webContents.reload();
    await pause(2600);

    const stage1 = await run(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = window.__kithara;
      const out = { bank: api.state.voicebank?.name || null, status: api.state.voicebankStatus, entries: api.state.voicebank?.entries?.length || 0 };
      // 把第一条声部改成歌声轨，用声库里确实存在的歌词
      const track = api.project.tracks[0];
      track.kind = 'vocal';
      track.name = '歌声验收';
      track.instrument = 'keys';
      track.vocal = { engine: 'utau', language: 'ja', bankPitch: 57, style: { portamento: 0.06, vibratoDepth: 0.22 } };
      const pattern = track.patterns[0];
      pattern.length = 4;
      pattern.notes = [
        { id: 'v1', start: 0, duration: 1, pitch: 60, velocity: .8, lyric: 'あ' },
        { id: 'v2', start: 1, duration: 1, pitch: 62, velocity: .8, lyric: 'か' },
        { id: 'v3', start: 2, duration: 1, pitch: 64, velocity: .8, lyric: 'さ' }
      ];
      delete pattern.cc;
      delete pattern.pitchBend;
      track.clips = [{ id: 'vc', patternId: pattern.id, start: 0, length: 4 }];
      api.project.bars = 4;
      api.state.trackId = track.id;
      api.state.clipId = 'vc';
      api.state.patternId = pattern.id;
      api.render();
      await wait(300);

      // ① 普通播放用的歌声准备（真实渲染）
      const info = await api.audioPrepareVocals(api.project);
      const segments = api.vocalSegments();
      let peak = 0, energy = 0, count = 0;
      for (const segment of segments) {
        const data = segment.buffer.getChannelData(0);
        for (let i = 0; i < data.length; i += 7) { const v = Math.abs(data[i]); if (v > peak) peak = v; energy += data[i] * data[i]; count += 1; }
      }
      out.prepare = { state: info?.state, segments: segments.length, peak: +peak.toFixed(4), rms: +Math.sqrt(energy / Math.max(1, count)).toFixed(4), misses: info?.misses ?? null };
      return out;
    })()`);

    // 前台（混音）导出：走真实按钮路径，文件由 stub 落盘
    await run(`document.getElementById('export-menu').click(); true`);
    await pause(250);
    await run(`document.getElementById('export-wav').click(); true`);
    await pause(6000);

    // 静音歌声轨后再导一次，用于证明歌声确实进了混音
    await run(`(() => { const api = window.__kithara; api.project.tracks[0].mute = true; api.render(); return true; })()`);
    await pause(400);
    await run(`document.getElementById('export-menu').click(); true`);
    await pause(250);
    await run(`document.getElementById('export-wav').click(); true`);
    await pause(6000);

    const withVocal = exportedFiles[0] ? analyseWav(fs.readFileSync(exportedFiles[0])) : null;
    const muted = exportedFiles[1] ? analyseWav(fs.readFileSync(exportedFiles[1])) : null;

    // 后台导出：与生产同一套 worker（export.html + export-page.mjs）
    const background = await new Promise((resolve) => {
      const chunks = [];
      const worker = new BrowserWindow({ show: false, webPreferences: { preload: path.join(root, 'electron/export-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
      const done = (payload) => { try { worker.destroy(); } catch {} resolve({ payload, bytes: Buffer.concat(chunks) }); };
      ipcMain.on('export:chunk', (_event, payload) => chunks.push(Buffer.from(payload.data)));
      ipcMain.on('export:progress', () => {});
      ipcMain.on('export:done', (_event, payload) => done({ ok: true, payload }));
      ipcMain.on('export:failed', (_event, message) => resolve({ failed: String(message) }));
      worker.loadFile(path.join(root, 'electron/export.html')).then(async () => {
        const project = await run(`(() => { const api = window.__kithara; api.project.tracks[0].mute = false; api.render(); return JSON.parse(JSON.stringify(api.project)); })()`);
        worker.webContents.send('export:run', { project, options: { format: 'wav', sampleRate: 44100, channels: 2, bitDepth: 16 }, voicebank: index, soundfont: true });
      }).catch((error) => resolve({ failed: String(error) }));
      setTimeout(() => resolve({ failed: 'timeout' }), 60000);
    });
    let backgroundInfo = null;
    if (background.bytes?.length) {
      const file = path.join(workDir, 'export-background.wav');
      fs.writeFileSync(file, background.bytes);
      backgroundInfo = { ...analyseWav(background.bytes), bytes: background.bytes.length, path: file };
    }

    const checks = [
      ['真实声库已载入', stage1.status === 'ready' && stage1.entries > 300],
      ['普通播放的歌声段落渲染成功', stage1.prepare?.segments > 0 && stage1.prepare?.peak > 0.01],
      ['前台导出非静音', Boolean(withVocal && withVocal.peak > 0.01)],
      ['歌声确实进了混音（静音后能量下降）', Boolean(withVocal && muted && withVocal.rms > muted.rms * 1.05)],
      ['后台导出非静音', Boolean(backgroundInfo && backgroundInfo.peak > 0.01)],
      ['后台导出时长与前台一致', Boolean(backgroundInfo && withVocal && Math.abs(backgroundInfo.seconds - withVocal.seconds) < 0.5)]
    ];
    const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
    console.log(JSON.stringify({
      ok: failed.length === 0 && errors.length === 0,
      failed,
      bank: index.name,
      entries: index.entries.length,
      prepare: stage1.prepare,
      foreground: { withVocal, mutedVocals: muted },
      background: backgroundInfo,
      failedNote: background.failed || null,
      workDir,
      errors
    }, null, 2));
    app.exit(failed.length === 0 && errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: String((error && error.stack) || error), errors }));
    app.exit(1);
  }
});
