// 渲染验证入口：在 Electron 渲染进程里用 OfflineAudioContext 真正跑一遍音源，
// 产出 WAV 与统计量。用于证明“音源真的发声”，而不是只看数据结构存在。
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank, scheduleNote, velocityGain } from '../src/sf2/player.mjs';
import { playVoice, encodeWav } from '../src/audio.mjs';

const RATE = 44100;

function masterBus(ctx, level = 0.8) {
  const gain = ctx.createGain();
  gain.gain.value = level;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 3;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.15;
  gain.connect(limiter);
  limiter.connect(ctx.destination);
  return gain;
}

// 统计量：峰值、RMS、过零率、频谱重心（用 DFT 在若干频点近似不够，这里用 FFT）
function analyse(buffer) {
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  let peak = 0, sum = 0, zeroCrossings = 0, silentFrames = 0;
  const length = left.length;
  for (let i = 0; i < length; i++) {
    const mono = (left[i] + right[i]) / 2;
    const magnitude = Math.abs(mono);
    if (magnitude > peak) peak = magnitude;
    sum += mono * mono;
    if (i > 0 && (mono >= 0) !== (left[i - 1] + right[i - 1] >= 0)) zeroCrossings++;
    if (magnitude < 1e-4) silentFrames++;
  }
  const rms = Math.sqrt(sum / length);
  return {
    peak: +peak.toFixed(4),
    rms: +rms.toFixed(4),
    zeroCrossings,
    silentRatio: +(silentFrames / length).toFixed(3),
    spectralCentroid: +spectralCentroid(left, RATE).toFixed(1),
    tailRms: +tailRms(left, right, 0.5).toFixed(4)
  };
}

function tailRms(left, right, seconds) {
  const start = Math.max(0, left.length - Math.round(seconds * RATE));
  let sum = 0;
  for (let i = start; i < left.length; i++) {
    const mono = (left[i] + right[i]) / 2;
    sum += mono * mono;
  }
  return Math.sqrt(sum / Math.max(1, left.length - start));
}

// 简单 FFT（radix-2），取一段中线样本算频谱重心
function spectralCentroid(samples, rate) {
  const size = 4096;
  const start = Math.min(samples.length - size, Math.round(samples.length * 0.15));
  if (start < 0) return 0;
  const real = new Float32Array(size);
  const imag = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    real[i] = samples[start + i] * window;
  }
  fft(real, imag);
  let weighted = 0, total = 0;
  for (let i = 1; i < size / 2; i++) {
    const magnitude = Math.hypot(real[i], imag[i]);
    const frequency = (i * rate) / size;
    weighted += frequency * magnitude;
    total += magnitude;
  }
  return total > 1e-9 ? weighted / total : 0;
}

function fft(real, imag) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    for (let i = 0; i < n; i += length) {
      for (let k = 0; k < length / 2; k++) {
        const c = Math.cos(angle * k), s = Math.sin(angle * k);
        const tre = real[i + k + length / 2] * c - imag[i + k + length / 2] * s;
        const tim = real[i + k + length / 2] * s + imag[i + k + length / 2] * c;
        real[i + k + length / 2] = real[i + k] - tre;
        imag[i + k + length / 2] = imag[i + k] - tim;
        real[i + k] += tre;
        imag[i + k] += tim;
      }
    }
  }
}

// 估基频：自相关，用于检查音高是否落在预期
function estimatePitch(samples, rate, from = 0.1, to = 0.6) {
  const start = Math.round(samples.length * from);
  const end = Math.min(samples.length, Math.round(samples.length * to));
  const size = end - start;
  if (size < 2048) return 0;
  let bestLag = 0, best = -1;
  const minLag = Math.floor(rate / 1200);
  const maxLag = Math.floor(rate / 50);
  for (let lag = minLag; lag < maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < size - lag; i += 2) sum += samples[start + i] * samples[start + i + lag];
    if (sum > best) { best = sum; bestLag = lag; }
  }
  return bestLag ? +(rate / bestLag).toFixed(1) : 0;
}

function noteToHz(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

export async function run(fontBuffer) {
  const font = parseSoundFont(fontBuffer);
  const bank = new SoundFontBank(font);
  const presets = {
    piano: bank.presetFor(0, 0),
    bass: bank.presetFor(0, 33),
    pad: bank.presetFor(0, 89),
    strings: bank.presetFor(0, 48),
    drums: bank.presetFor(128, 0)
  };
  const results = { font: { name: font.name, ...font.stats }, presets: Object.fromEntries(Object.entries(presets).map(([key, value]) => [key, value?.name ?? null])), renders: {} };

  // 1) 钢琴单音 A4，检查音高
  {
    const ctx = new OfflineAudioContext(2, Math.ceil(1.6 * RATE), RATE);
    const master = masterBus(ctx);
    scheduleNote(ctx, bank, presets.piano, 69, { when: 0.02, duration: 1.2, velocity: 100, destination: master });
    const buffer = await ctx.startRendering();
    const stats = analyse(buffer);
    stats.pitch = estimatePitch(buffer.getChannelData(0), RATE);
    stats.expectedPitch = noteToHz(69);
    results.renders.pianoA4 = { ...stats, wav: 'piano-a4.wav', bytes: encodeWav(buffer) };
  }

  // 2) 钢琴和弦按住 3 秒，检查循环与持续发声
  {
    const ctx = new OfflineAudioContext(2, Math.ceil(3.6 * RATE), RATE);
    const master = masterBus(ctx);
    for (const key of [60, 64, 67]) scheduleNote(ctx, bank, presets.piano, key, { when: 0.02, duration: 3.0, velocity: 90, destination: master });
    const buffer = await ctx.startRendering();
    const stats = analyse(buffer);
    results.renders.pianoChordHold = { ...stats, wav: 'piano-chord.wav', bytes: encodeWav(buffer) };
  }

  // 3) 力度分层：同音高 v30 与 v120 的响度 / 采样层差异
  {
    const ctx = new OfflineAudioContext(2, Math.ceil(1.4 * RATE), RATE);
    const master = masterBus(ctx);
    scheduleNote(ctx, bank, presets.piano, 60, { when: 0.02, duration: 1.0, velocity: 30, destination: master });
    const soft = analyse(await ctx.startRendering());
    const ctx2 = new OfflineAudioContext(2, Math.ceil(1.4 * RATE), RATE);
    const master2 = masterBus(ctx2);
    scheduleNote(ctx2, bank, presets.piano, 60, { when: 0.02, duration: 1.0, velocity: 120, destination: master2 });
    const loud = analyse(await ctx2.startRendering());
    results.renders.velocityLayers = { softRms: soft.rms, loudRms: loud.rms, softCentroid: soft.spectralCentroid, loudCentroid: loud.spectralCentroid, softPeak: soft.peak, loudPeak: loud.peak };
  }

  // 4) 四件套合奏：钢琴 + 贝斯 + 铺底 + 鼓
  {
    const ctx = new OfflineAudioContext(2, Math.ceil(4.2 * RATE), RATE);
    const master = masterBus(ctx);
    const chord = [[48, 0, 1.8], [55, 0, 1.8], [64, 0, 1.8], [67, 0, 1.8]];
    for (const [key, start, duration] of chord) scheduleNote(ctx, bank, presets.piano, key, { when: 0.02 + start, duration, velocity: 88, destination: master });
    for (const [key, start] of [[36, 0], [43, 1.9], [41, 3.0]]) scheduleNote(ctx, bank, presets.bass, key, { when: 0.02 + start, duration: 0.9, velocity: 100, destination: master });
    scheduleNote(ctx, bank, presets.pad, 60, { when: 0.02, duration: 3.8, velocity: 70, destination: master });
    for (const [key, start] of [[36, 0], [42, 0.5], [38, 1.0], [42, 1.5], [36, 1.9], [42, 2.4], [38, 2.9], [42, 3.4]]) {
      scheduleNote(ctx, bank, presets.drums, key, { when: 0.02 + start, duration: 0.25, velocity: 110, destination: master });
    }
    const buffer = await ctx.startRendering();
    results.renders.ensemble = { ...analyse(buffer), wav: 'ensemble.wav', bytes: encodeWav(buffer) };
  }

  // 5) 同一个乐句用旧振荡器回退音源，作为对照
  {
    const ctx = new OfflineAudioContext(2, Math.ceil(1.8 * RATE), RATE);
    const master = masterBus(ctx);
    for (const event of [
      { pitch: 48, start: 0, duration: 1.6, velocity: 0.7, instrument: 'keys' },
      { pitch: 55, start: 0, duration: 1.6, velocity: 0.7, instrument: 'keys' },
      { pitch: 64, start: 0, duration: 1.6, velocity: 0.7, instrument: 'keys' }
    ]) playVoice(ctx, event, 0.02 + event.start, event.duration, master);
    const buffer = await ctx.startRendering();
    results.renders.legacyOscillator = { ...analyse(buffer), wav: 'legacy-oscillator.wav', bytes: encodeWav(buffer) };
  }

  return results;
}
