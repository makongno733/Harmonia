// 歌声引擎 2.0 验证：PSOLA 音高、颤音、滑音、共振峰保持、多语言别名。
import { Voicebank } from '../src/vocal/index.mjs';
import { renderPhrase } from '../src/vocal/render.mjs';
import { phonemize } from '../src/vocal/phonemes.mjs';

const RATE = 44100;

/** 自相关估基频（比找 FFT 峰值稳，不容易落到谐波上）。 */
export function estimateF0(data, rate, startSec, windowSeconds = 0.37) {
  const size = 16384; // HPS 需要 2 的幂
  const from = Math.max(0, Math.round(startSec * rate));
  if (data.length - from < size) return 0;
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[from + i] || 0) * w;
  }
  for (let i = 1, j = 0; i < size; i += 1) { let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= size; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < size; i += len) for (let k = 0; k < len / 2; k += 1) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
  const magnitudes = new Float64Array(size / 2);
  for (let i = 1; i < size / 2; i += 1) magnitudes[i] = Math.hypot(re[i], im[i]);
  const binToFreq = rate / size;
  // 谐波乘积谱：把基频的整数倍能量相乘，抗倍频/半频错误
  let bestFreq = 0, bestScore = 0;
  for (let freq = 60; freq <= 1000; freq += 0.5) {
    let score = 0;
    for (let harmonic = 1; harmonic <= 6; harmonic += 1) {
      const bin = Math.round((freq * harmonic) / binToFreq);
      if (bin < 1 || bin >= magnitudes.length - 1) { score = 0; break; }
      const value = magnitudes[bin - 1] + magnitudes[bin] + magnitudes[bin + 1];
      score += Math.log1p(value);
    }
    if (score > bestScore) { bestScore = score; bestFreq = freq; }
  }
  return bestFreq ? +bestFreq.toFixed(1) : 0;
}

/** 短窗自相关：逐帧跟踪音高走向（颤音/滑音用）。 */
export function estimateF0Short(data, rate, startSec, frameSeconds = 0.04) {
  const from = Math.max(0, Math.round(startSec * rate));
  const size = Math.max(512, Math.round(frameSeconds * rate));
  if (data.length - from < size) return 0;
  const frame = new Float32Array(size);
  let mean = 0;
  for (let i = 0; i < size; i += 1) { frame[i] = data[from + i]; mean += frame[i]; }
  mean /= size;
  for (let i = 0; i < size; i += 1) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)); frame[i] = (frame[i] - mean) * w; }
  const minLag = Math.max(2, Math.round(rate / 1100));
  const maxLag = Math.min(Math.floor(size / 2) - 1, Math.round(rate / 60));
  const scores = new Float64Array(maxLag + 2);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let sum = 0, energy = 0;
    for (let i = 0; i + lag < size; i += 1) { sum += frame[i] * frame[i + lag]; energy += frame[i] * frame[i] + frame[i + lag] * frame[i + lag]; }
    const score = energy > 1e-9 ? (2 * sum) / energy : 0;
    scores[lag] = score;
    if (score > best) best = score;
  }
  if (best < 0.25) return 0;
  // 取第一个够强的局部峰（最短周期），再做抛物线插值
  for (let lag = minLag + 1; lag < maxLag; lag += 1) {
    if (scores[lag] >= best * 0.8 && scores[lag] >= scores[lag - 1] && scores[lag] >= scores[lag + 1]) {
      let period = lag;
      // 若两倍周期同样强，说明刚才锁到了半周期，取真实周期
      const twice = period * 2;
      if (scores[lag] < best * 0.97 && twice + 1 <= maxLag && scores[twice] >= best * 0.9) period = twice;
      const a = scores[period - 1], b = scores[period], c = scores[period + 1] ?? b;
      const shift = (0.5 * (a - c)) / (a - 2 * b + c || 1e-9);
      return +(rate / (period + shift)).toFixed(1);
    }
  }
  return 0;
}

/** 频谱重心与 800 Hz 附近能量（判断共振峰有没有跟着音高跑）。 */
function spectral(data, rate, startSec, center, width) {
  const size = 16384;
  const from = Math.max(0, Math.min(data.length - size, Math.round(startSec * rate)));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[from + i] || 0) * w;
  }
  for (let i = 1, j = 0; i < size; i += 1) { let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= size; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < size; i += len) for (let k = 0; k < len / 2; k += 1) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
  let band = 0, total = 0, centroidNum = 0, centroidDen = 0;
  for (let i = 1; i < size / 2; i += 1) {
    const freq = (i * rate) / size;
    const power = re[i] * re[i] + im[i] * im[i];
    total += power;
    if (Math.abs(freq - center) <= width) band += power;
    centroidNum += freq * power;
    centroidDen += power;
  }
  return { band: Math.sqrt(band), centroid: centroidDen > 0 ? centroidNum / centroidDen : 0 };
}

function stats(data) {
  let peak = 0, sum = 0, maxDelta = 0;
  for (let i = 0; i < data.length; i += 1) {
    const value = Math.abs(data[i]);
    if (value > peak) peak = value;
    sum += data[i] * data[i];
    if (i > 0) maxDelta = Math.max(maxDelta, Math.abs(data[i] - data[i - 1]));
  }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / data.length).toFixed(4), maxDelta: +maxDelta.toFixed(4) };
}

function bank(readFile) {
  const entries = [];
  for (const [alias, file] of [['a', 'a.wav'], ['i', 'i.wav'], ['u', 'u.wav'], ['e', 'e.wav'], ['o', 'o.wav'], ['ka', 'a.wav'], ['を', 'o.wav'], ['に', 'i.wav'], ['こ', 'o.wav']]) {
    entries.push({ file, alias, offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 });
  }
  return new Voicebank({ name: 'vowel-demo', entries, files: ['a.wav', 'i.wav', 'u.wav', 'e.wav', 'o.wav'], otoText: 'demo', bankPitch: 57, loadSample: async (file) => readFile(file) });
}

export async function run(fontBuffer, readVoicebankFile) {
  const voicebank = bank(readVoicebankFile);
  const cache = new Map();
  for (const entry of voicebank.entries) {
    if (!cache.has(entry.file)) cache.set(entry.file, await voicebank.sample(entry, new OfflineAudioContext(1, 1, RATE)));
  }
  const getSample = (entry) => cache.get(entry.file) || null;
  const out = {};

  const render = (notes, options = {}) => renderPhrase({
    notes, entries: voicebank.entries, getSample, sampleRate: RATE,
    bankPitch: 57, lengthSeconds: options.lengthSeconds || 2.2,
    style: options.style || { vibratoDepth: 0, portamento: 0 }
  });

  // 1) 音高：C4 / D4 / A4
  {
    const cases = [[60, 261.6], [62, 293.7], [69, 440.0]];
    out.pitch = cases.map(([pitch, expected]) => {
      const result = render([{ start: 0.2, duration: 1.2, pitch, lyric: 'a', velocity: 0.8 }]);
      const detected = estimateF0(result.samples, RATE, 0.6, 0.37);
      return { pitch, expected, detected, ok: Math.abs(detected - expected) / expected < 0.03 };
    });
    out.pitchOk = out.pitch.every((item) => item.ok);
  }

  // 2) 颤音：同一长音在高音区来回摆动
  {
    const flat = render([{ start: 0.2, duration: 1.4, pitch: 64, lyric: 'a' }], { style: { vibratoDepth: 0, portamento: 0 } });
    const vibrato = render([{ start: 0.2, duration: 1.4, pitch: 64, lyric: 'a' }], { style: { vibratoDepth: 0.6, vibratoRate: 5.5, vibratoDelay: 0.1, portamento: 0 } });
    const track = [];
    for (let t = 0.4; t <= 1.1; t += 0.02) track.push(estimateF0Short(vibrato.samples, RATE, t, 0.04));
    const reference = estimateF0(vibrato.samples, RATE, 0.9) || 330;
    const raw = track.filter((value) => value > reference * 0.6 && value < reference * 1.6);
    const median = raw.length ? raw.slice().sort((a, b) => a - b)[Math.floor(raw.length / 2)] : 0;
    const valid = raw.filter((value) => Math.abs(value - median) < reference * 0.25);
    const spread = valid.length ? Math.max(...valid) - Math.min(...valid) : 0;
    const flatTrack = [];
    for (let t = 0.4; t <= 1.1; t += 0.02) flatTrack.push(estimateF0Short(flat.samples, RATE, t, 0.04));
    const flatReference = estimateF0(flat.samples, RATE, 0.9) || 330;
    const flatRaw = flatTrack.filter((value) => value > flatReference * 0.6 && value < flatReference * 1.6);
    const flatMedian = flatRaw.length ? flatRaw.slice().sort((a, b) => a - b)[Math.floor(flatRaw.length / 2)] : 0;
    const flatValid = flatRaw.filter((value) => Math.abs(value - flatMedian) < flatReference * 0.25);
    const flatSpread = flatValid.length ? Math.max(...flatValid) - Math.min(...flatValid) : 0;
    const samples = [median, valid.length ? Math.max(...valid) : 0, valid.length ? Math.min(...valid) : 0];
    out.vibrato = { samples, spread: +spread.toFixed(1), flatSpread: +flatSpread.toFixed(1), frames: valid.length };
    out.vibratoOk = spread > 6 && out.vibrato.flatSpread < 6;
  }

  // 3) 滑音：两个紧邻音符，第二个音开头先低后高
  {
    const result = render([
      { start: 0.1, duration: 0.5, pitch: 57, lyric: 'a' },
      { start: 0.6, duration: 0.8, pitch: 69, lyric: 'a' }
    ], { style: { portamento: 0.12, vibratoDepth: 0 } });
    const early = estimateF0Short(result.samples, RATE, 0.61, 0.03);
    const mid = estimateF0Short(result.samples, RATE, 0.66, 0.03);
    const late = estimateF0Short(result.samples, RATE, 1.0, 0.05);
    out.glide = { early, mid, late, ok: early > 0 && late > early + 20 && Math.abs(late - 440) < 20 };
    out.glideOk = out.glide.ok;
  }

  // 4) 共振峰：升 7 个半音后，第一共振峰应留在原处；直接变速会把它推高
  {
    const result = render([{ start: 0.2, duration: 1.2, pitch: 64, lyric: 'a' }], { style: { vibratoDepth: 0, portamento: 0 } });
    const source = getSample(voicebank.entries.find((entry) => entry.alias === 'a'));
    const peakAt = (data, rate, startSec) => {
      const size = 8192;
      const from = Math.max(0, Math.min(data.length - size, Math.round(startSec * rate)));
      const re = new Float64Array(size), im = new Float64Array(size);
      for (let i = 0; i < size; i += 1) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)); re[i] = (data[from + i] || 0) * w; }
      for (let i = 1, j = 0; i < size; i += 1) { let bit = size >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
      for (let len = 2; len <= size; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < size; i += len) for (let k = 0; k < len / 2; k += 1) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
      let bestFreq = 0, bestPower = 0;
      for (let i = 1; i < size / 2; i += 1) {
        const freq = (i * rate) / size;
        if (freq < 400 || freq > 1500) continue;
        const power = re[i] * re[i] + im[i] * im[i];
        if (power > bestPower) { bestPower = power; bestFreq = freq; }
      }
      return +bestFreq.toFixed(0);
    };
    // 直接变速（旧做法）作为对照
    const ratio = 2 ** ((64 - 57) / 12);
    const naive = new Float32Array(Math.round(source.data.length / ratio));
    for (let i = 0; i < naive.length; i += 1) {
      const pos = i * ratio;
      const index = Math.floor(pos);
      const frac = pos - index;
      naive[i] = (source.data[index] || 0) * (1 - frac) + (source.data[index + 1] || 0) * frac;
    }
    out.formant = {
      sourcePeak: peakAt(source.data, source.rate, 0.1),
      psolaPeak: peakAt(result.samples, RATE, 0.6),
      naivePeak: peakAt(naive, RATE, 0.1)
    };
    const sourcePeak = out.formant.sourcePeak;
    out.formantOk = Math.abs(out.formant.psolaPeak - sourcePeak) < Math.abs(out.formant.naivePeak - sourcePeak);
    out.stats = stats(result.samples);
    out.noClick = out.stats.maxDelta < 0.35;
  }

  // 5) 多语言别名解析：用一个带 CV 别名的声库，验证拆分结果能真正命中
  {
    const cvEntries = [
      ['か', 'a.wav'], ['こ', 'o.wav'], ['ん', 'i.wav'], ['に', 'i.wav'], ['は', 'a.wav'],
      ['ka', 'a.wav'], ['sa', 'a.wav'], ['ni', 'i.wav'], ['hao', 'a.wav'], ['he', 'e.wav'],
      ['e', 'e.wav'], ['o', 'o.wav'], ['bon', 'o.wav'], ['on', 'o.wav'], ['jou', 'u.wav'], ['ou', 'o.wav']
    ].map(([alias, file]) => ({ file, alias, offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 }));
    const cvBank = new Voicebank({ name: 'cv-demo', entries: cvEntries, files: ['a.wav', 'i.wav', 'u.wav', 'e.wav', 'o.wav'], otoText: 'cv', bankPitch: 57, loadSample: async (file) => readVoicebankFile(file) });
    const resolve = (text, language) => {
      const result = renderPhrase({
        notes: [{ start: 0.1, duration: 0.5, pitch: 60, lyric: text }],
        entries: cvBank.entries, getSample, sampleRate: RATE, bankPitch: 57,
        lengthSeconds: 1, language, style: { vibratoDepth: 0, portamento: 0 }
      });
      return { text, language, rendered: result.rendered, misses: result.misses.length };
    };
    out.languages = [
      resolve('か', 'ja'), resolve('kasa', 'ja'), resolve('に', 'ja'), resolve('ni hao', 'zh'),
      resolve('hello', 'en'), resolve('bonjour', 'fr')
    ];
    out.languageOk = out.languages.filter((item) => item.rendered === 1).length >= 4;
    out.candidates = { ja: phonemize('こんにちは', 'ja').slice(0, 6), zh: phonemize('nǐ hǎo', 'zh').slice(0, 6) };
  }

  out.ok = Boolean(out.pitchOk && out.vibratoOk && out.glideOk && out.formantOk && out.noClick && out.languageOk);
  return out;
}
