// 使用 Harmonia 真实 Electron 离线导出管线 + 真·重音 Teto UTAU 声库 + 内置 SF2 + 东方 ZUN号
// 完整渲染示例曲 2《千灯破晓录 · 九重幻夜》（全部 108 小节），并输出客观声学/混音体检报告与 MP3 成品。

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const {
  registerFontScheme,
  installFontProtocol,
  setVoicebankRoot,
  scanVoicebank
} = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

const useKumi = process.argv.includes('--kumi');
const wavOut = path.join(os.tmpdir(), useKumi ? 'harmonia-demo2-qiandeng-kumi.wav' : 'harmonia-demo2-qiandeng.wav');
const wavPart = wavOut + '.part';
const mp3Out = useKumi
  ? path.join(os.homedir(), 'Desktop', '千灯破晓录-九重幻夜-笔墨久美Kumi原生中文-东方ZUN号.mp3')
  : path.join(root, 'assets', 'demos', 'QianDengPoXiaoLu-Teto-ZUN-CN.mp3');

const log = (...args) => console.log(...args);
const finish = (payload) => {
  log(JSON.stringify(payload, null, 2));
  setTimeout(() => app.exit(payload.ok ? 0 : 1), 100);
};
process.on('uncaughtException', (err) => finish({ ok: false, error: err.stack || err.message }));

function decode24BitStereoWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sampleRate = view.getUint32(24, true);
  const channels = view.getUint16(22, true);
  const bitDepth = view.getUint16(34, true);
  // Find 'data' chunk
  let off = 12;
  let dataStart = 44;
  let dataSize = bytes.length - 44;
  while (off + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
    const size = view.getUint32(off + 4, true);
    if (id === 'data') { dataStart = off + 8; dataSize = size; break; }
    off += 8 + size;
  }
  const bytesPerSample = bitDepth / 8;
  const frames = Math.floor(dataSize / (bytesPerSample * channels));
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  let pos = dataStart;
  for (let i = 0; i < frames; i++) {
    for (let ch = 0; ch < channels; ch++) {
      let v = 0;
      if (bitDepth === 24) {
        let s = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
        if (s & 0x800000) s |= ~0xffffff;
        v = s / 8388608;
      } else if (bitDepth === 16) {
        v = view.getInt16(pos, true) / 32768;
      }
      pos += bytesPerSample;
      if (ch === 0) left[i] = v;
      else if (ch === 1) right[i] = v;
    }
  }
  return { sampleRate, channels, bitDepth, frames, left, right };
}

function auditStereoPcm(pcm, bpm, markers) {
  const { sampleRate, frames, left, right } = pcm;
  const secPerBar = (4 * 60) / bpm;
  let peak = 0;
  let clipped = 0;
  let sumSq = 0;
  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;
  let sumDiffSq = 0;
  let sumMonoSq = 0;

  // Simple 1-pole crossover filters for Low (<250Hz) / Mid (250-3500Hz) / High (>3500Hz)
  const aLow = Math.exp((-2 * Math.PI * 250) / sampleRate);
  const aHigh = Math.exp((-2 * Math.PI * 3500) / sampleRate);
  let lpLow = 0, lpHigh = 0;
  let eLow = 0, eMid = 0, eHigh = 0;

  for (let i = 0; i < frames; i++) {
    const l = left[i], r = right[i];
    const al = Math.abs(l), ar = Math.abs(r);
    if (al > peak) peak = al;
    if (ar > peak) peak = ar;
    if (al >= 0.999 || ar >= 0.999) clipped++;
    sumSq += (l * l + r * r) * 0.5;
    sumLR += l * r;
    sumLL += l * l;
    sumRR += r * r;
    const mono = (l + r) * 0.5;
    const side = (l - r) * 0.5;
    sumMonoSq += mono * mono;
    sumDiffSq += side * side;

    lpLow = (1 - aLow) * mono + aLow * lpLow;
    lpHigh = (1 - aHigh) * mono + aHigh * lpHigh;
    const low = lpLow;
    const mid = lpHigh - lpLow;
    const high = mono - lpHigh;
    eLow += low * low;
    eMid += mid * mid;
    eHigh += high * high;
  }

  const rms = Math.sqrt(sumSq / Math.max(1, frames));
  const peakDb = 20 * Math.log10(Math.max(1e-7, peak));
  const rmsDb = 20 * Math.log10(Math.max(1e-7, rms));
  const approxLufs = rmsDb - 0.6;
  const corr = sumLR / Math.max(1e-9, Math.sqrt(sumLL * sumRR));
  const stereoWidth = Math.sqrt(sumDiffSq / Math.max(1e-9, sumMonoSq));
  const eTot = Math.max(1e-9, eLow + eMid + eHigh);

  const sections = [];
  for (let idx = 0; idx < markers.length; idx++) {
    const mk = markers[idx];
    const nextBar = idx + 1 < markers.length ? markers[idx + 1].bar : 108;
    const i0 = Math.min(frames, Math.floor(mk.bar * secPerBar * sampleRate));
    const i1 = Math.min(frames, Math.floor(nextBar * secPerBar * sampleRate));
    let sSq = 0, sPk = 0;
    for (let i = i0; i < i1; i++) {
      const m = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (m > sPk) sPk = m;
      sSq += (left[i] * left[i] + right[i] * right[i]) * 0.5;
    }
    const sRms = Math.sqrt(sSq / Math.max(1, i1 - i0));
    sections.push({
      name: mk.name,
      bars: `${mk.bar + 1}-${nextBar}`,
      rmsDb: +(20 * Math.log10(Math.max(1e-7, sRms))).toFixed(1),
      peakDb: +(20 * Math.log10(Math.max(1e-7, sPk))).toFixed(1)
    });
  }

  return {
    durationSec: +(frames / sampleRate).toFixed(2),
    peakDb: +peakDb.toFixed(2),
    rmsDb: +rmsDb.toFixed(2),
    approxLufs: +approxLufs.toFixed(1),
    clippedSamples: clipped,
    stereoCorrelation: +corr.toFixed(3),
    stereoWidth: +stereoWidth.toFixed(3),
    spectrumPct: {
      lowUnder250Hz: +((eLow / eTot) * 100).toFixed(1),
      mid250To3500Hz: +((eMid / eTot) * 100).toFixed(1),
      highOver3500Hz: +((eHigh / eTot) * 100).toFixed(1)
    },
    sections
  };
}

app.whenReady().then(async () => {
  installFontProtocol();
  fs.rmSync(wavOut, { force: true });
  fs.rmSync(wavPart, { force: true });

  const { demoSongCn } = await import(pathToFileURL(path.join(root, 'src/demo-song-cn.mjs')).href);
  const { parseOto, decodeOtoBytes } = await import(pathToFileURL(path.join(root, 'src/vocal/oto.mjs')).href);
  const project = demoSongCn();

  // 挂载真实本机歌姬声库（默认重音 Teto，传 --kumi 时切换为原生中文笔墨久美 Kumi）
  const vbDir = useKumi
    ? path.resolve(root, '../installers/opensource-voicebanks/hitsuboku-kumi-chn')
    : path.resolve(root, '../installers/TETO-tandoku-100619/重音テト音声ライブラリー/重音テト単独音');
  let voicebankPayload = null;
  if (fs.existsSync(vbDir)) {
    setVoicebankRoot(vbDir);
    const scanned = await scanVoicebank(vbDir);
    const entries = [];
    const otoChunks = [];
    for (const o of scanned.otoTexts) {
      const text = decodeOtoBytes(o.bytes);
      const dirPrefix = path.posix.dirname(o.relative.replace(/\\/g, '/'));
      const folder = dirPrefix === '.' ? '' : dirPrefix;
      entries.push(...parseOto(text).map((e) => ({ ...e, file: folder ? `${folder}/${e.file}` : e.file })));
      otoChunks.push(text);
    }
    const prefixMapText = scanned.prefixMapBytes ? decodeOtoBytes(scanned.prefixMapBytes) : '';
    const characterText = scanned.characterBytes ? decodeOtoBytes(scanned.characterBytes) : '';
    voicebankPayload = {
      name: useKumi ? '笔墨久美 Kumi（中文）' : '重音テト単独音',
      path: vbDir,
      files: scanned.files,
      entries,
      otoText: otoChunks.join('\n'),
      prefixMapText,
      characterText
    };
    log('# Voicebank mounted:', voicebankPayload.name, vbDir, 'wav files:', scanned.files.length, 'parsed oto entries:', entries.length, 'prefixMap:', prefixMapText.length);
  } else {
    log('# WARNING: Voicebank directory not found at', vbDir);
  }

  const stream = fs.createWriteStream(wavPart);
  let done = false;
  const close = (payload) => { if (!done) { done = true; finish(payload); } };

  ipcMain.on('export:progress', (_e, p) => {
    if (p?.stage) log('[progress]', p.stage);
  });
  ipcMain.on('export:chunk', (_e, payload) => stream.write(Buffer.from(payload.data)));
  ipcMain.on('export:done', (_e, payload) => stream.end(() => {
    fs.renameSync(wavPart, wavOut);
    const bytes = fs.readFileSync(wavOut);
    const pcm = decode24BitStereoWav(bytes);
    const audit = auditStereoPcm(pcm, project.bpm, project.markers || []);

    let mp3Bytes = 0;
    let mp3Error = null;
    try {
      execFileSync('ffmpeg', [
        '-y', '-i', wavOut,
        '-codec:a', 'libmp3lame', '-b:a', '256k',
        '-metadata', `title=${project.name}`,
        '-metadata', 'artist=HARMONIA · 重音 Teto × 澄空 Sora',
        '-metadata', 'album=HARMONIA Built-in Demos',
        mp3Out
      ], { stdio: 'pipe' });
      mp3Bytes = fs.statSync(mp3Out).size;
    } catch (e) {
      mp3Error = e.message;
    }

    close({
      ok: true,
      wavBytes: bytes.length,
      mp3Path: path.relative(root, mp3Out),
      mp3Bytes,
      mp3Error,
      missingLibraries: payload?.missingLibraries || [],
      missingAudio: payload?.missingAudio || [],
      audit
    });
  }));
  ipcMain.on('export:failed', (_e, msg) => close({ ok: false, error: String(msg) }));

  const worker = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(root, 'electron/export-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  worker.webContents.on('console-message', (ev) => {
    if (ev.level === 'error' || ev.level === 3) log('[page error]', String(ev.message).slice(0, 300));
  });
  await worker.loadFile(path.join(root, 'electron/export.html'));
  worker.webContents.send('export:run', {
    project,
    voicebank: voicebankPayload,
    options: {
      format: 'wav',
      sampleRate: 44100,
      channels: 2,
      bitDepth: 24,
      normalize: true,
      truePeak: true
    },
    soundfont: true
  });
  setTimeout(() => close({ ok: false, error: 'timeout (300s)' }), 300000);
});
