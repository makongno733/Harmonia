// 混音闭环验证：EQ 与压缩必须真的改变音频，分轨不得静音漏轨，
// 且分轨相加应接近主混音（允许压缩与发送造成的差异）。
import { demoProject } from '../src/model.mjs';
import { renderStems } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';
import { ensureCompressorWorklet } from '../src/compressor.mjs';

const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const frames = view.getUint32(40, true) / (channels * 2);
  const data = Array.from({ length: channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let channel = 0; channel < channels; channel++) {
      data[channel][i] = view.getInt16(44 + (i * channels + channel) * 2, true) / 32768;
    }
  }
  return { channels: data, sampleRate, frames };
}

function stats(wav) {
  const left = wav.channels[0];
  const right = wav.channels[1] || left;
  let peak = 0, sum = 0, clipped = 0;
  for (let i = 0; i < left.length; i++) {
    const mono = (left[i] + right[i]) / 2;
    peak = Math.max(peak, Math.abs(mono));
    sum += mono * mono;
    if (Math.abs(left[i]) >= 0.999 || Math.abs(right[i]) >= 0.999) clipped++;
  }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / left.length).toFixed(4), clipped };
}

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

function centroid(wav, from = 0.15) {
  const data = wav.channels[0];
  const size = 8192;
  const start = Math.max(0, Math.min(data.length - size, Math.round(data.length * from)));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  fft(re, im);
  let weighted = 0, total = 0;
  for (let i = 1; i < size / 2; i++) {
    const m = Math.hypot(re[i], im[i]);
    weighted += ((i * RATE) / size) * m;
    total += m;
  }
  return total > 0 ? Math.round(weighted / total) : 0;
}

function soloProject(instrument, mix, gain) {
  const project = demoProject();
  const track = project.tracks.find((item) => item.instrument === instrument);
  project.bars = 2;
  project.tracks = [{
    ...track, mute: false, solo: false, locked: false, mix,
    ...(typeof gain === 'number' ? { gain } : {}),
    clips: track.clips.filter((clip) => clip.start < 8)
  }];
  return project;
}

export async function run(fontBuffer) {
  const font = parseSoundFont(fontBuffer);
  const bank = new SoundFontBank(font);
  // EQ 要在有高频内容的音色上测，否则滤波器之外没有可提升的素材。
  const brightBank = new SoundFontBank(font, { toneMode: 'bright' });
  const out = {};
  // 压缩器必须走自研 worklet；退回内置节点会导致“压缩越重越响”的错误行为。
  const probeContext = new OfflineAudioContext(1, 128, 44100);
  out.compressorWorklet = await ensureCompressorWorklet(probeContext);

  // 1) EQ：中频峰值 -12 / +12 dB 应改变钢琴频谱重心
  const dark = await renderStems(soloProject('keys', { midGain: -12 }), { bank: brightBank });
  const bright = await renderStems(soloProject('keys', { midGain: 12 }), { bank: brightBank });
  const darkPiano = decodeWav(dark.find((stem) => stem.trackId).bytes);
  const brightPiano = decodeWav(bright.find((stem) => stem.trackId).bytes);
  out.eq = { darkCentroid: centroid(darkPiano), brightCentroid: centroid(brightPiano), dark: stats(darkPiano), bright: stats(brightPiano) };

  // 2) 推子：0.3 与 1.0 的峰值比例应约为 0.3
  const quiet = await renderStems(soloProject('keys', undefined, 0.3), { bank });
  const loud = await renderStems(soloProject('keys', undefined, 1), { bank });
  const quietPiano = decodeWav(quiet.find((stem) => stem.trackId).bytes);
  const loudPiano = decodeWav(loud.find((stem) => stem.trackId).bytes);
  out.fader = { quietPeak: stats(quietPiano).peak, loudPeak: stats(loudPiano).peak };

  // 3) 压缩：鼓组低阈值高压缩比应降低峰值
  const loose = await renderStems(soloProject('drums', { compThreshold: 0, compRatio: 1 }), { bank });
  const squashed = await renderStems(soloProject('drums', { compThreshold: -40, compRatio: 20 }), { bank });
  const looseDrums = decodeWav(loose.find((stem) => stem.trackId).bytes);
  const squashedDrums = decodeWav(squashed.find((stem) => stem.trackId).bytes);
  out.compression = { loose: stats(looseDrums), squashed: stats(squashedDrums) };

  // 4) 压缩（持续音）：鼓的冲击太短，压缩器来不及响应，用铺底的长音验证
  const padLoose = await renderStems(soloProject('pad', { compThreshold: 0, compRatio: 1 }, 1), { bank });
  const padSquashed = await renderStems(soloProject('pad', { compThreshold: -50, compRatio: 20 }, 1), { bank });
  out.compressionSustained = {
    loose: stats(decodeWav(padLoose.find((stem) => stem.trackId).bytes)),
    squashed: stats(decodeWav(padSquashed.find((stem) => stem.trackId).bytes))
  };

  // 5) 分轨：四轨工程，每轨都应有声音；分轨相加与主混音可比
  const project = demoProject();
  const stems = await renderStems(project, { bank });
  const master = decodeWav(stems[0].bytes);
  const tracks = stems.filter((stem) => stem.trackId).map((stem) => ({ name: stem.name, bytes: stem.bytes }));
  const perTrack = tracks.map((stem) => ({ name: stem.name, ...stats(decodeWav(stem.bytes)) }));
  const sumRms = perTrack.reduce((total, track) => total + track.rms * track.rms, 0) ** 0.5;
  out.stems = {
    master: { ...stats(master), centroid: centroid(master) },
    tracks: perTrack,
    silentTracks: perTrack.filter((track) => track.peak < 1e-4).map((track) => track.name),
    sumRms: +sumRms.toFixed(4),
    ratio: +(sumRms / stats(master).rms).toFixed(3)
  };
  out.wavFiles = {
    'piano-flat.wav': tracks[0].bytes,
    'master.wav': stems[0].bytes
  };
  return out;
}
