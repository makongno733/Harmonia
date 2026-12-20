// 自动化验证：音量斜坡、声像扫描必须真的作用在导出的音频上。
import { demoProject } from '../src/model.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const frames = view.getUint32(40, true) / (channels * 2);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = view.getInt16(44 + i * channels * 2, true) / 32768;
    right[i] = view.getInt16(44 + (i * channels + 1) * 2, true) / 32768;
  }
  return { left, right, frames };
}

function rms(data, fromSec, seconds) {
  const start = Math.round(fromSec * RATE);
  const end = Math.min(data.length, start + Math.round(seconds * RATE));
  let sum = 0;
  for (let i = start; i < end; i++) sum += data[i] * data[i];
  return +Math.sqrt(sum / Math.max(1, end - start)).toFixed(4);
}

function pianoProject(automation) {
  const project = demoProject();
  project.bpm = 120;
  project.bars = 2;
  const track = project.tracks.find((item) => item.instrument === 'keys');
  track.mute = false; track.solo = false; track.locked = false; track.gain = 1; track.pan = 0;
  track.clips = track.clips.filter((clip) => clip.start < 8);
  project.tracks = [track];
  if (automation) track.automation = automation;
  return project;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};

  // 1) 音量斜坡 0.1 → 1.0（0..8 拍 = 0..4 秒）
  {
    const project = pianoProject({ volume: [{ beat: 0, value: 0.1 }, { beat: 8, value: 1 }] });
    const wav = decodeWav(await renderWav(project, { bank }));
    out.volumeRamp = {
      start: rms(wav.left, 0.2, 0.6),
      middle: rms(wav.left, 1.8, 0.6),
      end: rms(wav.left, 3.2, 0.6)
    };
  }

  // 2) 对照：没有自动化且音量为 1
  {
    const project = pianoProject(null);
    const wav = decodeWav(await renderWav(project, { bank }));
    out.volumeFlat = { start: rms(wav.left, 0.2, 0.6), end: rms(wav.left, 3.2, 0.6) };
  }

  // 3) 声像扫描 -1 → +1
  {
    const project = pianoProject({ pan: [{ beat: 0, value: -1 }, { beat: 8, value: 1 }] });
    const wav = decodeWav(await renderWav(project, { bank }));
    const early = { left: rms(wav.left, 0.2, 0.5), right: rms(wav.right, 0.2, 0.5) };
    const late = { left: rms(wav.left, 3.2, 0.5), right: rms(wav.right, 3.2, 0.5) };
    out.panSweep = {
      early: { ...early, ratio: +(early.left / Math.max(1e-6, early.right)).toFixed(2) },
      late: { ...late, ratio: +(late.left / Math.max(1e-6, late.right)).toFixed(2) }
    };
  }

  // 4) 发送量：发送 0 与发送 1 的混响尾音应当明显不同
  {
    const dry = decodeWav(await renderWav(pianoProject({ send: [{ beat: 0, value: 0 }, { beat: 8, value: 0 }] }), { bank }));
    const wet = decodeWav(await renderWav(pianoProject({ send: [{ beat: 0, value: 1 }, { beat: 8, value: 1 }] }), { bank }));
    out.sendBus = {
      dryTail: rms(dry.left, 4.2, 0.8),
      wetTail: rms(wet.left, 4.2, 0.8)
    };
  }

  return out;
}
