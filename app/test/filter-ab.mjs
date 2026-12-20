// 音色亮度 A/B：同一段钢琴分别按音色库原厂滤波渲染、与旁路滤波器渲染，
// 比较频谱重心与高频能量占比，用于判断是否需要“更亮”的选项。
import { parseSoundFont, resolveVoices } from '../src/sf2/parse.mjs';
import { SoundFontBank, scheduleVoice } from '../src/sf2/player.mjs';
import { encodeWav } from '../src/audio.mjs';

const RATE = 44100;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k), s = Math.sin(ang * k);
        const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s;
        const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
        re[i + k + len / 2] = re[i + k] - tre;
        im[i + k + len / 2] = im[i + k] - tim;
        re[i + k] += tre;
        im[i + k] += tim;
      }
    }
  }
}

function spectrum(data) {
  const size = 8192;
  const start = Math.max(0, Math.min(data.length - size, Math.round(data.length * 0.12)));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  fft(re, im);
  let weighted = 0, total = 0, high = 0;
  for (let i = 1; i < size / 2; i++) {
    const m = Math.hypot(re[i], im[i]);
    const f = (i * RATE) / size;
    weighted += f * m;
    total += m;
    if (f > 1000) high += m;
  }
  return {
    centroid: +(weighted / total).toFixed(0),
    highRatio: +(high / total).toFixed(3)
  };
}

export async function run(fontBuffer) {
  const font = parseSoundFont(fontBuffer);
  const bank = new SoundFontBank(font);
  const preset = bank.presetFor(0, 0);
  const results = {};

  for (const variant of ['faithful', 'bypassed']) {
    const voices = resolveVoices(font, preset, 69, 100).map((voice) => (
      variant === 'bypassed' ? { ...voice, filterCents: 13500 } : voice
    ));
    const ctx = new OfflineAudioContext(2, Math.ceil(2.2 * RATE), RATE);
    const master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    for (const voice of voices) {
      scheduleVoice(ctx, bank, voice, { when: 0.02, duration: 1.8, velocity: 100, destination: master, key: 69 });
    }
    const buffer = await ctx.startRendering();
    const left = buffer.getChannelData(0);
    let peak = 0, sum = 0;
    for (let i = 0; i < left.length; i++) { peak = Math.max(peak, Math.abs(left[i])); sum += left[i] * left[i]; }
    results[variant] = {
      ...spectrum(left),
      peak: +peak.toFixed(4),
      rms: +Math.sqrt(sum / left.length).toFixed(4),
      wav: encodeWav(buffer)
    };
  }
  return {
    voices: resolveVoices(font, preset, 69, 100).length,
    faithfulFilterCents: resolveVoices(font, preset, 69, 100)[0].filterCents,
    results
  };
}
