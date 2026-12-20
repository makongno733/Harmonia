// 后台导出验证台：
//   npx electron scripts/export-bg-check.cjs export  → 完整导出（含音频轨与采样轨）
//   npx electron scripts/export-bg-check.cjs cancel  → 中途销毁窗口，断言无残留文件
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { registerFontScheme, installFontProtocol, setAudioResolver, setSampleResolver } = require('../electron/font-protocol.cjs');

const appRoot = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'export';
const target = path.resolve(os.tmpdir(), `museline-bg-${mode}.wav`);
const temp = target + '.part';
registerFontScheme();
app.disableHardwareAcceleration();
// 销毁导出窗口后不要让 App 自己退出，否则来不及断言
app.on('window-all-closed', () => {});

const log = (...args) => { console.log(...args); };
const finish = (payload) => {
  log('===RESULT===');
  log(JSON.stringify(payload, null, 1));
  setTimeout(() => { app.exit(payload.ok ? 0 : 1); }, 100);
};
process.on('uncaughtException', (error) => finish({ ok: false, error: 'uncaught: ' + error.message }));

function pianoTrack() {
  return {
    id: 't1', name: '钢琴', instrument: 'keys', kind: 'midi', color: '#c1d9a3', gain: 0.8, pan: 0, mute: false, solo: false, locked: false,
    voice: { instrumentId: 'grand-piano', bank: 0, program: 0, name: '原声钢琴', libraryId: 'core' },
    patterns: [{ id: 'p1', name: 'A', length: 4, notes: [{ id: 'n1', pitch: 60, start: 0, duration: 2, velocity: 0.9 }] }],
    clips: [{ id: 'c1', patternId: 'p1', start: 0, length: 4 }]
  };
}

async function makeSynthDesign() {
  // 直接使用应用里的 defaultSynth，避免手写字段与真实结构不一致
  const { pathToFileURL } = require('node:url');
  const mod = await import(pathToFileURL(path.resolve(appRoot, 'src/synth.mjs')).href);
  return mod.defaultSynth('pluck');
}

function synthTrack(design) {
  return {
    id: 'tsynth', name: '合成器', instrument: 'keys', kind: 'midi', color: '#c9a668', gain: 0.8, pan: 0, mute: false, solo: false, locked: false,
    voice: { instrumentId: null, bank: 0, program: 0, name: '内置合成器', libraryId: 'core' },
    synth: design,
    patterns: [{ id: 'psyn', name: 'A', length: 4, notes: [{ id: 'sn1', pitch: 69, start: 0, duration: 2, velocity: 0.9 }, { id: 'sn2', pitch: 72, start: 2, duration: 2, velocity: 0.8 }] }],
    clips: [{ id: 'csyn', patternId: 'psyn', start: 0, length: 4 }]
  };
}

function userLibraryTrack() {
  const track = pianoTrack();
  track.id = 'tuser';
  track.name = '用户音色';
  track.voice = { instrumentId: null, bank: 0, program: 48, name: 'Strings (用户库)', libraryId: 'abc12345' };
  track.patterns[0].notes = [{ id: 'un1', pitch: 60, start: 0, duration: 2, velocity: 0.9 }];
  return track;
}

function project({ withAudio = false, withSampler = false, bars = 2 } = {}) {
  const tracks = [pianoTrack()];
  if (withAudio) tracks.push({
    id: 'ta', name: '音频', instrument: 'keys', kind: 'audio', color: '#8fb9c9', gain: 0.9, pan: 0, mute: false, solo: false, locked: false,
    patterns: [{ id: 'pa', name: 'A', length: 4, notes: [] }],
    clips: [{ id: 'ca', assetId: 'cafebabe', start: 0, length: 4, sourceOffset: 0.5, fadeIn: 0.05, fadeOut: 0.1 }]
  });
  if (withSampler) tracks.push({
    id: 'ts', name: '采样', instrument: 'keys', kind: 'sampler', color: '#c8b26a', gain: 0.9, pan: 0, mute: false, solo: false, locked: false,
    sampler: { mode: 'slice', sampleId: 'feedbeef', baseNote: 60, rootKey: 60, tune: 0, fadeIn: 0.002, fadeOut: 0.004,
      slices: [{ id: 's1', start: 0, end: 0.4 }], pads: [] },
    patterns: [{ id: 'ps', name: 'A', length: 4, notes: [{ id: 'sn1', pitch: 60, start: 1, duration: 1, velocity: 0.9 }] }],
    clips: [{ id: 'cs', patternId: 'ps', start: 0, length: 4 }]
  });
  return { format: 'museline', version: 1, id: 'p', name: '验证', bpm: 120, bars, root: 0, scale: 'aeolian', masterGain: 0.8, soundfont: true, tracks };
}

app.whenReady().then(async () => {
  installFontProtocol();
  setAudioResolver(async (id) => {
    if (id !== 'cafebabe') throw new Error('not found');
    return fs.readFileSync(path.resolve(appRoot, 'test/assets/alignment.wav'));
  });
  setSampleResolver(async (id) => {
    if (id !== 'feedbeef') throw new Error('not found');
    return fs.readFileSync(path.resolve(appRoot, 'test/assets/sliced-tone.wav'));
  });
  // 把内置音色库当作“用户音色库”提供，用于验证按 libraryId 选择音色库
  const { setUserFontResolver } = require('../electron/font-protocol.cjs');
  setUserFontResolver(async (id) => {
    if (id !== 'abc12345') throw new Error('not found');
    return fs.readFileSync(path.resolve(appRoot, 'assets/soundfonts/museline-core.sf2'));
  });
  fs.rmSync(target, { force: true });
  fs.rmSync(temp, { force: true });
  const stream = fs.createWriteStream(temp);
  let worker;
  let done = false;
  let sawProgress = false;

  const close = (payload) => { if (done) return; done = true; finish(payload); };

  ipcMain.on('export:chunk', (_e, payload) => stream.write(Buffer.from(payload.data)));
  ipcMain.on('export:progress', (_e, payload) => { sawProgress = true; log('[progress]', payload.stage); });
  ipcMain.on('export:done', (_e, payload) => stream.end(() => {
    fs.renameSync(temp, target);
    const bytes = fs.readFileSync(target);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let peak = 0;
    for (let offset = 44; offset + 3 < bytes.length && offset < 44 + 48000 * 6; offset += 3) {
      const value = (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) << 8 >> 8) / 8388608;
      peak = Math.max(peak, Math.abs(value));
    }
    close({ ok: true, mode, path: target, bytes: bytes.length, sampleRate: view.getUint32(24, true), bitDepth: view.getUint16(34, true), channels: view.getUint16(22, true), nonSilent: peak > 0.001, missingLibraries: payload?.missingLibraries || [], missingAudio: payload?.missingAudio || [] });
  }));
  ipcMain.on('export:failed', (_e, message) => close({ ok: false, mode, error: message }));

  worker = new BrowserWindow({ show: false, webPreferences: { preload: path.join(appRoot, 'electron/export-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  const closed = new Promise((resolve) => worker.on('closed', resolve));
  await worker.loadFile(path.join(appRoot, 'electron/export.html'));

  if (mode === 'cancel') {
    // 用 96kHz、更长的工程保证渲染仍在进行中
    const big = project({ bars: 16 });
    worker.webContents.send('export:run', { project: big, options: { format: 'wav', sampleRate: 96000, channels: 2, bitDepth: 24, normalize: true, dither: true }, soundfont: true });
    const started = Date.now();
    while (!sawProgress && Date.now() - started < 20000) await new Promise((r) => setTimeout(r, 50));
    worker.destroy();
    await closed;
    stream.destroy();
    await new Promise((r) => setTimeout(r, 600));
    fs.unlink(temp, () => {});
    await new Promise((r) => setTimeout(r, 300));
    close({ ok: true, mode, sawProgress, workerClosed: true, tempExists: fs.existsSync(temp), targetExists: fs.existsSync(target) });
    return;
  }

  let payloadProject;
  if (mode === 'p0') payloadProject = { ...project({ bars: 2 }), tracks: [synthTrack(await makeSynthDesign()), userLibraryTrack()] };
  else if (mode === 'missing') {
    const broken = userLibraryTrack();
    broken.voice.libraryId = 'missinglib01';
    payloadProject = { ...project({ bars: 2 }), tracks: [pianoTrack(), broken] };
  } else payloadProject = project({ withAudio: true, withSampler: true });
  const options = mode === 'range'
    ? { format: 'wav', sampleRate: 48000, channels: 2, bitDepth: 24, normalize: true, dither: true, truePeak: true, startBar: 1, endBar: 2 }
    : { format: 'wav', sampleRate: 48000, channels: 2, bitDepth: 24, normalize: true, dither: true, truePeak: true };
  worker.webContents.on('console-message', (_event, level, message) => log('[page]', level, String(message).slice(0, 200)));
  worker.webContents.send('export:run', { project: payloadProject, options, soundfont: true });
  setTimeout(() => close({ ok: false, mode, error: 'timeout' }), mode === 'missing' ? 30000 : 120000);
});
