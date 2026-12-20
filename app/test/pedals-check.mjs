// 踏板链音频验证：降噪真的切断、音箱真的加谐波、预设真的落进轨道。
import { newProject } from '../src/model.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';
import { defaultSynth } from '../src/synth.mjs';
import { normalizePedals, applyPreset, applyPedalsToTrack } from '../src/pedals.mjs';

const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return left;
}

function rms(data) {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, data.length));
}

function bandEnergy(data, center, width) {
  const size = 16384;
  const start = Math.round(RATE * 0.25);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * window;
  }
  const n = size;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const ang = (-2 * Math.PI) / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(ang * k), s = Math.sin(ang * k); const tre = re[i + k + len / 2] * c - im[i + k + len / 2] * s; const tim = re[i + k + len / 2] * s + im[i + k + len / 2] * c; re[i + k + len / 2] = re[i + k] - tre; im[i + k + len / 2] = im[i + k] - tim; re[i + k] += tre; im[i + k] += tim; } }
  let sum = 0;
  for (let i = 1; i < size / 2; i++) {
    const freq = (i * RATE) / size;
    if (Math.abs(freq - center) <= width) sum += re[i] * re[i] + im[i] * im[i];
  }
  return Math.sqrt(sum);
}

function sineDesign() {
  const design = defaultSynth('pluck');
  const osc = design.nodes.find((node) => node.type === 'oscillator');
  const filter = design.nodes.find((node) => node.type === 'filter');
  const env = design.nodes.find((node) => node.type === 'envelope');
  if (osc) osc.wave = 'sine';
  if (filter) { filter.frequency = 16000; filter.q = 0.3; }
  if (env) { env.attack = 0.01; env.decay = 0.2; env.sustain = 0.9; env.release = 0.2; }
  return design;
}

function project(velocity = 0.8, pedals = null) {
  const p = newProject();
  p.bpm = 120; p.bars = 2; p.tracks = [];
  const track = {
    id: 't1', name: '合成器', instrument: 'keys', kind: 'midi', color: '#c9a668',
    gain: 1, pan: 0, mute: false, solo: false, locked: false,
    voice: { instrumentId: null, bank: 0, program: 0, name: '拨弦', libraryId: 'core' },
    synth: sineDesign(),
    mix: { eq: [], bypassEq: true, compThreshold: -18, compRatio: 1, compAttack: 0.008, compRelease: 0.18, compKnee: 6, compMakeup: 0, compMix: 1, send: 0 },
    patterns: [{ id: 'p1', name: 'A', length: 8, notes: [{ id: 'n1', pitch: 57, start: 0, duration: 6, velocity }] }],
    clips: [{ id: 'c1', patternId: 'p1', start: 0, length: 8 }]
  };
  if (pedals) { track.pedals = normalizePedals(pedals); applyPedalsToTrack(track, track.pedals); }
  p.tracks = [track];
  return p;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};
  const plain = decodeWav(await renderWav(project(0.8, null), { bank }));
  const plainRms = rms(plain);

  // 1) 降噪：阈值 -20 dB 时，很轻的音符应被明显压掉
  {
    const quiet = { on: true, threshold: -20, release: 0.05 };
    const gated = decodeWav(await renderWav(project(0.03, { gate: quiet, amp: { on: false } }), { bank }));
    const ungated = decodeWav(await renderWav(project(0.03, { gate: { on: false }, amp: { on: false } }), { bank }));
    out.gate = { ungatedRms: +rms(ungated).toFixed(6), gatedRms: +rms(gated).toFixed(6), ratio: +(rms(gated) / Math.max(1e-9, rms(ungated))).toFixed(3) };
    out.gateOk = out.gate.ratio < 0.7;
  }

  // 2) 音箱：过载应显著增加中高频谐波
  {
    const clean = decodeWav(await renderWav(project(0.6, { amp: { on: false } }), { bank }));
    const driven = decodeWav(await renderWav(project(0.6, { amp: { on: true, drive: 1, level: 0.6, bass: 0, mid: 0, treble: 0, cab: 'direct' } }), { bank }));
    // 三次谐波失真：过载后 660 Hz 相对 220 Hz 基频明显上升
    const cleanThd = bandEnergy(clean, 660, 70) / Math.max(1e-9, bandEnergy(clean, 220, 40));
    const drivenThd = bandEnergy(driven, 660, 70) / Math.max(1e-9, bandEnergy(driven, 220, 40));
    out.amp = { clean3rd: +cleanThd.toFixed(4), driven3rd: +drivenThd.toFixed(4), drivenRms: +rms(driven).toFixed(5), cleanRms: +rms(clean).toFixed(5) };
    out.ampOk = drivenThd > cleanThd * 2;
  }

  // 3) 预设：主音预设应把压缩比与音箱落到轨道上
  {
    const p = project(0.8, null);
    const track = p.tracks[0];
    applyPreset(track, 'lead');
    out.preset = { compRatio: track.mix.compRatio, send: +Number(track.mix.send).toFixed(2), ampOn: track.pedals.amp.on, gateOn: track.pedals.gate.on, drive: track.pedals.amp.drive };
    out.presetOk = track.mix.compRatio === 6 && track.pedals.amp.on === true && track.pedals.gate.on === true && track.mix.send > 0.2;
  }

  // 4) 均衡踏板：低频提升应抬高 120 Hz 能量
  {
    const flat = decodeWav(await renderWav(project(0.6, { eq3: { on: true, low: 0, mid: 0, high: 0 } }), { bank }));
    const boosted = decodeWav(await renderWav(project(0.6, { eq3: { on: true, low: 12, mid: 0, high: 0 } }), { bank }));
    out.eq = { flatLow: +bandEnergy(flat, 120, 60).toFixed(4), boostedLow: +bandEnergy(boosted, 120, 60).toFixed(4) };
    out.eqOk = out.eq.boostedLow > out.eq.flatLow * 1.4;
  }

  out.plainRms = +plainRms.toFixed(5);
  out.ok = Boolean(out.gateOk && out.ampOk && out.presetOk && out.eqOk);
  return out;
}
