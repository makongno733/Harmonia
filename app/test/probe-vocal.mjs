import { Voicebank } from '../src/vocal/index.mjs';

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k);
      const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s;
      const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
      re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim;
      re[i + k] += tre; im[i + k] += tim;
    }
  }
}

// 用 FFT 找最低的显著峰，比自相关更适合看基频
function fundamental(data, rate, from = 0.2) {
  const size = 16384;
  const start = Math.max(0, Math.min(data.length - size, Math.round(data.length * from)));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = data[start + i] * w;
  }
  fft(re, im);
  const magnitudes = [];
  for (let i = 1; i < size / 2; i++) magnitudes.push({ f: (i * rate) / size, m: Math.hypot(re[i], im[i]) });
  const max = Math.max(...magnitudes.map((item) => item.m));
  const peaks = magnitudes.filter((item, index, list) => item.m > max * 0.15
    && item.m >= (list[index - 1]?.m ?? 0) && item.m >= (list[index + 1]?.m ?? 0));
  return { first: peaks[0]?.f?.toFixed(1), top3: peaks.slice(0, 3).map((p) => `${p.f.toFixed(0)}Hz/${(p.m / max).toFixed(2)}`) };
}

export async function run(fontBuffer, readVoicebankFile) {
  const decodeContext = new OfflineAudioContext(1, 1, 44100);
  const bytes = await readVoicebankFile('a.wav');
  const decoded = await decodeContext.decodeAudioData(bytes.slice(0));
  const original = decoded.getChannelData(0).slice();

  const out = {
    decodedRate: decoded.sampleRate,
    originalSeconds: +(original.length / decoded.sampleRate).toFixed(3),
    original: fundamental(original, decoded.sampleRate, 0.1)
  };

  const entries = [{ file: 'a.wav', alias: 'あ', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 }];
  const voicebank = new Voicebank({
    name: 'vowel-demo', entries, files: ['a.wav'], otoText: 'vowel-demo', bankPitch: 57,
    loadSample: async (file) => readVoicebankFile(file)
  });

  const { renderVocalClip } = await import('../src/vocal/index.mjs');
  for (const pitch of [57, 60, 62]) {
    const rendered = await renderVocalClip({
      voicebank, notes: [{ start: 0.05, duration: 1.2, pitch, lyric: 'あ' }],
      patternLength: 4, clipStart: 0, clipLength: 4, bpm: 120, lengthSeconds: 1.6, decodeContext
    });
    const data = rendered.buffer.getChannelData(0);
    out[`pitch${pitch}`] = { expectedHz: +(440 * 2 ** ((pitch - 69) / 12)).toFixed(1), ...fundamental(data, 44100, 0.3) };
  }
  return out;
}
