// 采样工作站音频验证：切片触发、触发键与音高解耦、鼓垫调音、随机种子可复现。
import { createSamplerTrack } from '../src/model.mjs';
import { normalizeSlices } from '../src/sampler.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

const SAMPLE_ID = 'feedbeef';
const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return { data: left, frames };
}

function peakOf(data) {
  let peak = 0;
  for (const value of data) peak = Math.max(peak, Math.abs(value));
  return +peak.toFixed(4);
}

// 用 10ms 窗口的 RMS 判断起音，避免把每个音频周期都算成一次起音
function onsets(data, threshold = 0.02) {
  const hop = Math.round(RATE * 0.01);
  const found = [];
  let quiet = true;
  for (let start = 0; start < data.length; start += hop) {
    let sum = 0;
    for (let i = 0; i < hop && start + i < data.length; i++) sum += data[start + i] ** 2;
    const rms = Math.sqrt(sum / hop);
    const loud = rms > threshold;
    if (loud && quiet) found.push(+(start / RATE).toFixed(2));
    quiet = !loud;
  }
  return found;
}

function fundamental(data, fromSec = 0.05, seconds = 0.15) {
  const size = 8192;
  const start = Math.round(fromSec * RATE);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  const n = size;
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
  let best = 0, bestIndex = 0;
  for (let i = 1; i < size / 2; i++) {
    const m = Math.hypot(re[i], im[i]);
    if (m > best) { best = m; bestIndex = i; }
  }
  return +((bestIndex * RATE) / size).toFixed(1);
}

function project(notes, { tune = 0, mode = 'slice', pads = [] } = {}) {
  const track = createSamplerTrack('采样', {
    mode, sampleId: SAMPLE_ID, tune, baseNote: 60, pads,
    slices: normalizeSlices([0, 0.25, 0.5, 0.75, 1], 1)
  });
  track.patterns[0].notes = notes.map((note, index) => ({
    id: `n${index}`, pitch: note.pitch, start: note.start, duration: note.duration ?? 0.4, velocity: 0.9
  }));
  track.patterns[0].length = 8;
  track.clips = [{ id: 'c1', patternId: track.patterns[0].id, start: 0, length: 8 }];
  const p = { format: 'museline', version: 1, id: 'p', name: '采样验证', bpm: 60, bars: 2, root: 0, scale: 'minor', masterGain: 0.8, soundfont: false, tracks: [track] };
  return p;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const assets = new Map();
  const response = await fetch(`museline://sample/${SAMPLE_ID}`);
  const decodeContext = new OfflineAudioContext(1, 1, RATE);
  const decoded = await decodeContext.decodeAudioData(await response.arrayBuffer());
  assets.set(SAMPLE_ID, { buffer: decoded, duration: decoded.duration });

  const out = { sampleSeconds: +decoded.duration.toFixed(3) };

  // 1) 切片顺序触发：4 个音符 → 4 个起音，间隔 1 秒
  {
    const wav = decodeWav(await renderWav(project([
      { pitch: 60, start: 0 }, { pitch: 61, start: 2 }, { pitch: 62, start: 4 }, { pitch: 63, start: 6 }
    ]), { bank, samplerAssets: assets }));
    out.sliceSequence = { onsets: onsets(wav.data), peak: peakOf(wav.data) };
  }

  // 2) 触发键不改音高：同一片用 60 与 63 触发，基频都应约 220Hz
  {
    const a = decodeWav(await renderWav(project([{ pitch: 60, start: 0 }]), { bank, samplerAssets: assets }));
    const b = decodeWav(await renderWav(project([{ pitch: 63, start: 0 }]), { bank, samplerAssets: assets }));
    out.triggerKeyNeutral = { a: fundamental(a.data), b: fundamental(b.data) };
  }

  // 3) 调音 +12 半音：基频翻倍
  {
    const tuned = decodeWav(await renderWav(project([{ pitch: 60, start: 0 }], { tune: 12 }), { bank, samplerAssets: assets }));
    out.tuneOctave = { fundamental: fundamental(tuned.data) };
  }

  // 4) 鼓垫：调音改变音高，但不改变触发键
  {
    const pads = [{ id: 'p1', sampleId: SAMPLE_ID, name: 'pad', note: 36, tune: 0, volume: 0.9, pan: 0, start: 0, end: 1, fadeIn: 0, fadeOut: 0.01, choke: null }];
    const base = decodeWav(await renderWav(project([{ pitch: 36, start: 0 }], { mode: 'drum', pads }), { bank, samplerAssets: assets }));
    const padsTuned = [{ ...pads[0], tune: 12 }];
    const tuned = decodeWav(await renderWav(project([{ pitch: 36, start: 0 }], { mode: 'drum', pads: padsTuned }), { bank, samplerAssets: assets }));
    const wrongKey = decodeWav(await renderWav(project([{ pitch: 40, start: 0 }], { mode: 'drum', pads }), { bank, samplerAssets: assets }));
    out.padTune = { base: fundamental(base.data), tuned: fundamental(tuned.data),
      wrongKeyPeak: peakOf(wrongKey.data) };
  }

  // 5) 缺失采样：没有声音，且能被报告
  {
    const missing = decodeWav(await renderWav(project([{ pitch: 60, start: 0 }]), { bank, samplerAssets: new Map() }));
    out.missingSample = { peak: peakOf(missing.data) };
  }

  return out;
}
