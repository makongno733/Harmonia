// 歌声链路验证：用自制 UTAU 测试声库渲染短句，检查发声、音高、未命中与缓存。
import { Voicebank, VocalCache, buildVocalSegments, renderVocalClip } from '../src/vocal/index.mjs';
import { demoProject } from '../src/model.mjs';

// 用 FFT 找最低的显著峰作为基频：自相关在这类共振峰合成音上容易锁到谐波。
function fft(re, im) {
  const n = re.length;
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
}

function estimatePitch(data, rate, startSec = 0) {
  const size = 16384;
  const start = Math.max(0, Math.min(data.length - size, Math.round(startSec * rate)));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1));
    re[i] = (data[start + i] || 0) * w;
  }
  fft(re, im);
  let peakIndex = 0, peak = 0;
  const magnitudes = [];
  for (let i = 1; i < size / 2; i++) {
    const m = Math.hypot(re[i], im[i]);
    magnitudes.push(m);
    if (m > peak) { peak = m; peakIndex = i; }
  }
  for (let i = 1; i < magnitudes.length - 1; i++) {
    if (magnitudes[i] > peak * 0.15 && magnitudes[i] >= magnitudes[i - 1] && magnitudes[i] >= magnitudes[i + 1]) {
      return +(((i + 1) * rate) / size).toFixed(1);
    }
  }
  return +(((peakIndex + 1) * rate) / size).toFixed(1);
}

function stats(data) {
  let peak = 0, sum = 0;
  for (const value of data) { peak = Math.max(peak, Math.abs(value)); sum += value * value; }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / data.length).toFixed(4) };
}

export async function run(fontBuffer, readVoicebankFile) {
  const entries = [
    { file: 'a.wav', alias: 'あ', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 },
    { file: 'a.wav', alias: 'a', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 },
    { file: 'i.wav', alias: 'い', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 },
    { file: 'u.wav', alias: 'う', offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008 }
  ];
  const files = ['a.wav', 'i.wav', 'u.wav', 'e.wav', 'o.wav'];
  const voicebank = new Voicebank({
    name: 'vowel-demo',
    entries,
    files,
    otoText: 'vowel-demo',
    bankPitch: 57,
    loadSample: async (file) => readVoicebankFile(file)
  });

  const decodeContext = new OfflineAudioContext(1, 1, 44100);
  const notes = [
    { start: 0, duration: 0.8, pitch: 60, lyric: 'あ' },
    { start: 0.9, duration: 0.8, pitch: 62, lyric: 'あ' },
    { start: 1.8, duration: 1.2, pitch: 64, lyric: 'う' },
    { start: 3.1, duration: 0.6, pitch: 65, lyric: 'zzz' }
  ];
  const out = {};

  const rendered = await renderVocalClip({
    voicebank, notes, patternLength: 4, clipStart: 0, clipLength: 4, bpm: 60,
    lengthSeconds: 4, decodeContext
  });
  const data = rendered.buffer.getChannelData(0);
  out.phrase = { ...stats(data), seconds: +(data.length / 44100).toFixed(2), rendered: rendered.rendered, misses: rendered.misses };
  // 第一音 C4 = 261.6 Hz；声库录音 A3，需要按 +3 半音变调
  out.pitch = { detected: estimatePitch(data, 44100, 0.15), expected: 261.6 };
  // 单独测第二音 D4 = 293.7
  out.pitchSecond = { detected: estimatePitch(data, 44100, 1.05), expected: 293.7 };

  // 缓存：同一段落第二次应当命中
  const project = demoProject();
  project.bpm = 60;
  project.tracks.push({
    id: 'vocal-test', name: '歌声', kind: 'vocal', instrument: 'keys', color: '#e0a6b8',
    gain: 0.8, pan: 0, mute: false, solo: false, locked: false, vocal: { bankPitch: 57 },
    patterns: [{ id: 'p1', name: 'V', length: 4, notes: notes.slice(0, 3).map((note, index) => ({ ...note, id: 'n' + index, velocity: 0.8 })) }],
    clips: [{ id: 'c1', patternId: 'p1', start: 0, length: 4 }]
  });
  const cache = new VocalCache();
  const first = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  const secondRun = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.cache = {
    segments: first.segments.length,
    firstCached: first.segments.map((segment) => segment.cached),
    secondCached: secondRun.segments.map((segment) => segment.cached),
    misses: first.misses.length
  };

  // 没有声库时必须报告缺失，而不是放出静音假音频
  const noBank = await buildVocalSegments({ project, voicebank: null, cache, decodeContext });
  out.noVoicebank = { missing: noBank.missing, segments: noBank.segments.length };

  // 导出：歌声必须真的进入 WAV（与播放同一条路径）
  const { parseSoundFont } = await import('../src/sf2/parse.mjs');
  const { SoundFontBank } = await import('../src/sf2/player.mjs');
  const { renderWav } = await import('../src/audio.mjs');
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const exported = await renderWav(project, { bank, vocalSegments: first.segments });
  {
    const view = new DataView(exported.buffer, exported.byteOffset, exported.byteLength);
    const frames = view.getUint32(40, true) / 4;
    let peak = 0, sum = 0, head = 0;
    for (let i = 0; i < frames; i++) {
      const m = (view.getInt16(44 + i * 4, true) / 32768 + view.getInt16(46 + i * 4, true) / 32768) / 2;
      peak = Math.max(peak, Math.abs(m));
      sum += m * m;
      if (i < 44100) head = Math.max(head, Math.abs(m));
    }
    out.exported = { bytes: exported.length, peak: +peak.toFixed(4), rms: +Math.sqrt(sum / frames).toFixed(4), firstSecondPeak: +head.toFixed(4) };
  }

  // 导出 WAV 供试听
  const { encodeWav } = await import('../src/audio.mjs');
  const offline = new OfflineAudioContext(1, data.length, 44100);
  const buffer = offline.createBuffer(1, data.length, 44100);
  buffer.getChannelData(0).set(data);
  out.wavFiles = { 'vocal-phrase.wav': encodeWav(buffer) };
  return out;
}
