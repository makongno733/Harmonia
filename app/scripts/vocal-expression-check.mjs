// 歌姬表情验收：OPE（张口度）与 BRE（气声）必须真的改变渲染结果，不是只写进工程。
// 纯 Node，不依赖浏览器或声库：用合成的谐波采样当“录音”。
import { renderPhrase } from '../src/vocal/render.mjs';
import { estimateF0, estimateF0Short } from '../test/vocal2-check.mjs';

const RATE = 44100;

/** 合成一段带 10 次谐波的“元音”采样（220 Hz）。 */
function makeSample(seconds = 1.2, f0 = 220) {
  const length = Math.round(RATE * seconds);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    let value = 0;
    for (let harmonic = 1; harmonic <= 10; harmonic += 1) value += Math.sin((2 * Math.PI * f0 * harmonic * i) / RATE) / harmonic;
    data[i] = value * 0.18;
  }
  return { data, rate: RATE };
}

const SAMPLE = makeSample();
const ENTRIES = [{ file: 'a.wav', alias: 'a', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 }];

function render(extra = {}, style = { vibratoDepth: 0, portamento: 0 }) {
  return renderPhrase({
    notes: [{ start: 0.15, duration: 0.8, pitch: 60, lyric: 'a', velocity: 0.8, ...extra }],
    entries: ENTRIES,
    getSample: () => SAMPLE,
    sampleRate: RATE,
    bankPitch: 57,
    lengthSeconds: 1.2,
    style
  }).samples;
}

/** 高频能量占比：用一阶差分近似高通，比较“闷”与“亮”。 */
function brightness(data, fromSec = 0.35, seconds = 0.5) {
  const from = Math.round(fromSec * RATE);
  const to = Math.min(data.length, from + Math.round(seconds * RATE));
  let energy = 0;
  let slope = 0;
  for (let i = Math.max(1, from); i < to; i += 1) {
    energy += data[i] * data[i];
    const delta = data[i] - data[i - 1];
    slope += delta * delta;
  }
  return energy > 1e-9 ? slope / energy : 0;
}

function rms(data, fromSec = 0.35, seconds = 0.5) {
  const from = Math.round(fromSec * RATE);
  const to = Math.min(data.length, from + Math.round(seconds * RATE));
  let sum = 0;
  for (let i = Math.max(0, from); i < to; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

// 逐音符 VIB：短窗音高的摆动幅度（用与 vocal2-check 相同的 HPS 估计，保证口径一致）
function f0Spread(data, fromSec = 0.4, seconds = 0.5, step = 0.045) {
  const values = [];
  for (let t = fromSec; t + 0.05 < fromSec + seconds; t += step) {
    const value = estimateF0Short(data, RATE, t, 0.045);
    if (value > 0) values.push(value);
  }
  if (values.length < 3) return 0;
  return +(Math.max(...values) - Math.min(...values)).toFixed(1);
}

const flat = render({ open: 1, breath: 0 });
const dark = render({ open: 0.15, breath: 0 });
const breathy = render({ open: 1, breath: 0.9 });
const bent = render({ open: 1, breath: 0, pit: 0.6 });
// 颤音是“倍率”，底噪要有一档基础颤音才看得出差别
const wetStyle = { vibratoDepth: 0.3, vibratoRate: 5.4, vibratoDelay: 0, portamento: 0 };
const wobbleDry = render({ open: 1, breath: 0, vib: 0 }, wetStyle);
const wobbleWet = render({ open: 1, breath: 0, vib: 2 }, wetStyle);

const result = {
  pit: { tailFlat: estimateF0(flat, RATE, 0.72, 0.2), tailBent: estimateF0(bent, RATE, 0.72, 0.2), spreadDry: f0Spread(wobbleDry), spreadWet: f0Spread(wobbleWet) },
  open: { bright: +brightness(flat).toFixed(4), dark: +brightness(dark).toFixed(4), rmsBright: +rms(flat).toFixed(4), rmsDark: +rms(dark).toFixed(4) },
  breath: { dry: +rms(flat).toFixed(4), wet: +rms(breathy).toFixed(4), f0: estimateF0(breathy, RATE, 0.5, 0.3), f0Dry: estimateF0(flat, RATE, 0.5, 0.3) }
};

// OPE：张口度降低 → 高频明显变少，但电平不至于消失
result.openOk = result.open.dark < result.open.bright * 0.62 && result.open.rmsDark > result.open.rmsBright * 0.35;
// BRE：气声 → 电平/噪声变多，同时音高不变
result.breathOk = result.breath.wet > result.breath.dry * 1.02
  && Math.abs(result.breath.f0 - result.breath.f0Dry) < 6;
// 两者都要真的改变输出，而不只是写进对象
result.differs = Math.abs(result.open.dark - result.open.bright) > 1e-3;
// PIT：音尾要比音头高约 0.6 个半音（+3.5%）
result.pitOk = result.pit.tailBent > result.pit.tailFlat * 1.02 && result.pit.tailBent < result.pit.tailFlat * 1.08;
// VIB：颤音倍率 2 时短窗音高的摆动明显变大
result.vibOk = result.pit.spreadWet > result.pit.spreadDry + 2 && result.pit.spreadDry > 0;
result.ok = Boolean(result.openOk && result.breathOk && result.differs && result.pitOk && result.vibOk);

console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
