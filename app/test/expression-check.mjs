// 表情验证：踏板延音、弯音曲线、CC11 表情必须真的作用在导出的音频上。
import { demoProject } from '../src/model.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

const RATE = 44100;
const pick = (notes, n = 1) => notes.slice(0, n);

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return left;
}

function rms(data, fromSec, seconds) {
  const start = Math.round(fromSec * RATE);
  const end = Math.min(data.length, start + Math.round(seconds * RATE));
  let sum = 0;
  for (let i = start; i < end; i++) sum += data[i] * data[i];
  return +Math.sqrt(sum / Math.max(1, end - start)).toFixed(4);
}

function fundamental(data, fromSec, seconds = 0.12) {
  const size = 8192;
  const start = Math.round(fromSec * RATE);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  const n = size;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
  let best = 0, index = 0;
  for (let i = 1; i < size / 2; i++) { const m = Math.hypot(re[i], im[i]); if (m > best) { best = m; index = i; } }
  let second = 0, secondIndex = 0;
  for (let i = 1; i < size / 2; i++) { if (Math.abs(i - index) < 3) continue; const m = Math.hypot(re[i], im[i]); if (m > second) { second = m; secondIndex = i; } }
  return { first: +((index * RATE) / size).toFixed(1), second: +((secondIndex * RATE) / size).toFixed(1) };
}

function singleNote({ cc = null, bend = null, cc11 = null, beats = 2 } = {}) {
  const project = demoProject();
  project.bpm = 120;
  project.bars = 2;
  const track = project.tracks.find((item) => item.instrument === 'keys');
  track.mute = false; track.solo = false; track.locked = false; track.gain = 1; track.pan = 0;
  track.clips = [{ id: 'c1', patternId: track.patterns[0].id, start: 0, length: 8 }];
  track.patterns[0].notes = [{ id: 'n1', pitch: 60, start: 0, duration: beats, velocity: 0.9 }];
  track.patterns[0].length = 8;
  if (cc) track.patterns[0].cc = cc;
  if (cc11) track.patterns[0].cc = { ...(track.patterns[0].cc || {}), ...cc11 };
  if (bend) track.patterns[0].pitchBend = bend;
  project.tracks = [track];
  return project;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};

  // 1) 踏板：1 拍的音符 + 踏板到第 3 拍，尾音应明显存在
  const dry = decodeWav(await renderWav(singleNote({ beats: 1 }), { bank }));
  const sustained = decodeWav(await renderWav(singleNote({ beats: 1, cc: { '64': [{ beat: 0, value: 127 }, { beat: 3, value: 0 }] } }), { bank }));
  out.sustain = {
    dryTail: rms(dry, 1.15, 0.4),
    pedalTail: rms(sustained, 1.15, 0.4)
  };

  // 2) 弯音：0 → +1（+2 半音）在第 2 拍
  const bend = decodeWav(await renderWav(singleNote({ beats: 4, bend: [{ beat: 0, value: 0 }, { beat: 2, value: 1 }] }), { bank }));
  const flat = decodeWav(await renderWav(singleNote({ beats: 4 }), { bank }));
  out.bend = {
    before: fundamental(flat, 0.2).first,
    early: fundamental(bend, 0.2).first,
    late: fundamental(bend, 1.3).first
  };

  // 3) CC11 表情：第 1 拍从 127 掉到 20，音量应明显下降
  const expression = decodeWav(await renderWav(singleNote({ beats: 4, cc11: { '11': [{ beat: 0, value: 127 }, { beat: 1, value: 20 }] } }), { bank }));
  out.expression = { early: rms(expression, 0.1, 0.3), late: rms(expression, 1.2, 0.5) };

  return out;
}
