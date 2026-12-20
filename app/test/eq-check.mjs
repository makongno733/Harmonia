// 参数均衡器音频验证：曲线画出来的增益必须和实际渲染一致。
import { demoProject } from '../src/model.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';
import { normalizeBands } from '../src/eq.mjs';

const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return left;
}

function bandEnergy(data, center, width = 120) {
  const size = 16384;
  const start = Math.round(RATE * 0.2);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  const n = size;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
  let sum = 0;
  for (let i = 1; i < size / 2; i++) {
    const freq = (i * RATE) / size;
    if (Math.abs(freq - center) <= width) sum += re[i] * re[i] + im[i] * im[i];
  }
  return +Math.sqrt(sum).toFixed(5);
}

function project(bands, bypass = false) {
  const p = demoProject();
  p.bpm = 120; p.bars = 2;
  const track = p.tracks.find((item) => item.instrument === 'keys');
  track.gain = 1; track.pan = 0; track.mute = false; track.solo = false; track.locked = false;
  track.patterns[0].notes = [{ id: 'n1', start: 0, duration: 4, pitch: 72, velocity: 0.9 }];
  track.patterns[0].length = 8;
  track.clips = [{ id: 'c1', patternId: track.patterns[0].id, start: 0, length: 8 }];
  if (bands) track.mix = { eq: normalizeBands(bands), bypassEq: bypass };
  p.tracks = [track];
  return p;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};
  const flat = decodeWav(await renderWav(project(null), { bank }));

  // 1) 1kHz 附近 +12dB 峰值：该频段能量明显上升
  {
    const boosted = decodeWav(await renderWav(project([{ type: 'bell', freq: 1000, gain: 12, q: 1.2 }]), { bank }));
    out.bell = {
      flat1k: bandEnergy(flat, 1000),
      boosted1k: bandEnergy(boosted, 1000)
    };
  }

  // 2) 低切 800Hz：低频能量下降
  {
    const cut = decodeWav(await renderWav(project([{ type: 'lowcut', freq: 800, q: 0.7 }]), { bank }));
    out.lowcut = { flatLow: bandEnergy(flat, 150, 100), cutLow: bandEnergy(cut, 150, 100) };
  }

  // 3) 旁路：应与平直几乎一致
  {
    const bypassed = decodeWav(await renderWav(project([{ type: 'bell', freq: 1000, gain: 12, q: 1.2 }], true), { bank }));
    out.bypass = { flat1k: bandEnergy(flat, 1000), bypassed1k: bandEnergy(bypassed, 1000) };
  }

  return out;
}
