// 压缩器与混响验证：补偿增益、干湿、压缩增益衰减，以及混响长度对尾音的影响。
import { demoProject } from '../src/model.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

const RATE = 44100;
function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return left;
}
function peakOf(data) { let peak = 0; for (const value of data) peak = Math.max(peak, Math.abs(value)); return +peak.toFixed(4); }
function rms(data, fromSec, seconds) {
  const start = Math.round(fromSec * RATE); const end = Math.min(data.length, start + Math.round(seconds * RATE));
  let sum = 0; for (let i = start; i < end; i++) sum += data[i] * data[i];
  return +Math.sqrt(sum / Math.max(1, end - start)).toFixed(4);
}
function track({ mix = null, send = 0, reverb = null } = {}) {
  const p = demoProject();
  p.bpm = 120; p.bars = 4;
  const t = p.tracks.find((item) => item.instrument === 'pad');
  t.gain = 1; t.pan = 0; t.mute = false; t.solo = false; t.locked = false;
  t.patterns[0].notes = [{ id: 'n', start: 0, duration: 4, pitch: 60, velocity: 0.9 }];
  t.patterns[0].length = 8;
  t.clips = [{ id: 'c', patternId: t.patterns[0].id, start: 0, length: 8 }];
  t.mix = { ...(mix || {}), send };
  p.tracks = [t];
  if (reverb) p.reverb = reverb;
  return p;
}
export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};
  const plain = decodeWav(await renderWav(track(), { bank }));
  // 1) 重压 vs 补偿增益
  const squashed = decodeWav(await renderWav(track({ mix: { compThreshold: -50, compRatio: 20 } }), { bank }));
  const madeup = decodeWav(await renderWav(track({ mix: { compThreshold: -50, compRatio: 20, compMakeup: 12 } }), { bank }));
  out.compressor = { plain: peakOf(plain), squashed: peakOf(squashed), madeup: peakOf(madeup) };
  // 2) 干湿 0 = 旁路
  const dryMix = decodeWav(await renderWav(track({ mix: { compThreshold: -50, compRatio: 20, compMix: 0 } }), { bank }));
  out.dryWet = { plain: peakOf(plain), dryMix: peakOf(dryMix) };
  // 3) 混响长度影响尾音
  const short = decodeWav(await renderWav(track({ send: 1, reverb: { seconds: 0.4, decay: 6, damping: 0.3, predelay: 0.005, width: 1, level: 0.8 } }), { bank }));
  const long = decodeWav(await renderWav(track({ send: 1, reverb: { seconds: 4, decay: 1.6, damping: 0.3, predelay: 0.005, width: 1, level: 0.8 } }), { bank }));
  out.reverb = { shortTail: rms(short, 2.4, 0.8), longTail: rms(long, 2.4, 0.8) };
  return out;
}
