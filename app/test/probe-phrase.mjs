import { Voicebank, renderVocalClip } from '../src/vocal/index.mjs';

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s;
      const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
      re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim;
      re[i + k] += tre; im[i + k] += tim; } }
}

function peaks(data, rate, startSec) {
  const size = 8192;
  const start = Math.round(startSec * rate);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)); re[i] = (data[start + i] || 0) * w; }
  fft(re, im);
  const list = [];
  let max = 0;
  for (let i = 1; i < size / 2; i++) { const m = Math.hypot(re[i], im[i]); list.push({ f: (i * rate) / size, m }); max = Math.max(max, m); }
  return list.filter((p, i, a) => p.m > max * 0.2 && p.m >= (a[i - 1]?.m ?? 0) && p.m >= (a[i + 1]?.m ?? 0)).slice(0, 5).map(p => `${p.f.toFixed(0)}`);
}

export async function run(fontBuffer, readVoicebankFile) {
  const decodeContext = new OfflineAudioContext(1, 1, 44100);
  const entries = ['あ', 'い', 'う'].map((alias, index) => ({ file: ['a.wav', 'i.wav', 'u.wav'][index], alias, offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 }));
  const voicebank = new Voicebank({ name: 'v', entries, files: ['a.wav', 'i.wav', 'u.wav'], otoText: 'v', bankPitch: 57, loadSample: async (file) => readVoicebankFile(file) });
  const notes = [
    { start: 0, duration: 0.8, pitch: 60, lyric: 'あ' },
    { start: 0.9, duration: 0.8, pitch: 62, lyric: 'あ' },
    { start: 1.8, duration: 1.2, pitch: 64, lyric: 'う' }
  ];
  const rendered = await renderVocalClip({ voicebank, notes, patternLength: 4, clipStart: 0, clipLength: 4, bpm: 120, lengthSeconds: 4, decodeContext });
  const data = rendered.buffer.getChannelData(0);
  const out = { windows: {} };
  for (const t of [0.15, 0.4, 0.7, 0.95, 1.05, 1.2, 1.5, 1.9, 2.4]) out.windows[t] = peaks(data, 44100, t);
  return out;
}
