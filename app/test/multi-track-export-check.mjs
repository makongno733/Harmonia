// 端到端全轨离线导出完整性验收：
// 验证跨越多个 8 秒离线窗口（24 秒）的多轨工程（MIDI + Amp 过载吉他 + 金属鼓组 + 歌声 + 音频 + 采样器）
// 绝不会出现中途断连静音（-60 dB 以下掉轨），且每一条轨在分轨独奏下均有清晰能量输出。
import { renderProjectBuffer } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

function rmsDb(buf, fromSec, toSec) {
  const sr = buf.sampleRate;
  const a = Math.max(0, Math.floor(fromSec * sr));
  const b = Math.min(buf.length, Math.floor(toSec * sr));
  let sum = 0, count = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const data = buf.getChannelData(c);
    for (let i = a; i < b; i++) { sum += data[i] * data[i]; count++; }
  }
  return +(20 * Math.log10(Math.max(1e-7, Math.sqrt(sum / Math.max(1, count))))).toFixed(2);
}

function makeSineBuf(ctx, hz, sec = 2.0) {
  const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * sec), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.sin(2 * Math.PI * hz * i / ctx.sampleRate) * 0.45;
  return buf;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const bars = 12; // 12 bars @ 120 BPM = 24 seconds (spans 3x 8s chunks!)
  const beats = bars * 4;

  const pianoNotes = [];
  const guitarNotes = [];
  const drumNotes = [];
  const samplerNotes = [];
  for (let b = 0; b < beats; b += 1) {
    pianoNotes.push({ id: `pn${b}`, pitch: 60 + (b % 4) * 2, start: b, duration: 0.9, velocity: 0.85 });
    guitarNotes.push({ id: `gn${b}`, pitch: 48 + (b % 3) * 2, start: b, duration: 0.85, velocity: 0.9 });
    drumNotes.push({ id: `dk${b}`, pitch: b % 2 === 0 ? 36 : 38, start: b, duration: 0.4, velocity: 0.92 });
    if (b % 2 === 0) samplerNotes.push({ id: `sn${b}`, pitch: 60, start: b, duration: 0.8, velocity: 0.9 });
  }

  const project = {
    format: 'museline', version: 1, id: 'multi-export-qa', name: 'MultiTrackQA',
    bpm: 120, bars, root: 0, scale: 'aeolian', masterGain: 0.85, soundfont: true,
    reverb: { model: 'plate', seconds: 1.6, decay: 3.0, damping: 0.3, predelay: 0.01, width: 1, level: 0.4 },
    tracks: [
      {
        id: 'tr-piano', name: 'Piano', kind: 'midi', instrument: 'keys', gain: 0.85, pan: -0.2, mute: false, solo: false,
        voice: { instrumentId: 'grand-piano', bank: 0, program: 0, name: 'Grand Piano', libraryId: 'core' },
        patterns: [{ id: 'p-piano', name: 'A', length: beats, notes: pianoNotes }],
        clips: [{ id: 'c-piano', patternId: 'p-piano', start: 0, length: beats }]
      },
      {
        id: 'tr-amp-gtr', name: 'AmpGuitar', kind: 'midi', instrument: 'keys', gain: 0.85, pan: 0.3, mute: false, solo: false,
        voice: { instrumentId: 'distortion-guitar', bank: 0, program: 30, name: 'Distortion Guitar', libraryId: 'core' },
        pedals: { amp: { on: true, drive: 0.48, level: 0.82, bass: 1, mid: 1, treble: 1, cab: 'open' } },
        patterns: [{ id: 'p-gtr', name: 'A', length: beats, notes: guitarNotes }],
        clips: [{ id: 'c-gtr', patternId: 'p-gtr', start: 0, length: beats }]
      },
      {
        id: 'tr-drums', name: 'MetalDrums', kind: 'midi', instrument: 'drums', gain: 0.95, pan: 0, mute: false, solo: false,
        voice: { instrumentId: 'metal-kit', bank: 128, program: 16, name: 'Metal Kit', libraryId: 'core' },
        patterns: [{ id: 'p-drm', name: 'A', length: beats, notes: drumNotes }],
        clips: [{ id: 'c-drm', patternId: 'p-drm', start: 0, length: beats }]
      },
      {
        id: 'tr-sampler', name: 'Sampler', kind: 'sampler', instrument: 'keys', gain: 0.85, pan: -0.1, mute: false, solo: false,
        sampler: { mode: 'slice', sampleId: 'inline-qa-1', baseNote: 60, rootKey: 60, tune: 0, fadeIn: 0.004, fadeOut: 0.008, slices: [{ id: 'sl1', start: 0, end: 0.6 }], pads: [] },
        patterns: [{ id: 'p-smp', name: 'A', length: beats, notes: samplerNotes }],
        clips: [{ id: 'c-smp', patternId: 'p-smp', start: 0, length: beats }]
      },
      {
        id: 'tr-vocal', name: 'Vocal', kind: 'vocal', instrument: 'keys', gain: 0.9, pan: 0, mute: false, solo: false,
        patterns: [{ id: 'p-voc', name: 'A', length: beats, notes: [] }],
        clips: []
      }
    ]
  };

  const helperCtx = new OfflineAudioContext(1, 44100, 44100);
  const samplerAssets = new Map([['inline-qa-1', { buffer: makeSineBuf(helperCtx, 440, 1.0), duration: 1.0 }]]);
  const vocalSegments = [
    { trackId: 'tr-vocal', startBeat: 2, lengthBeats: 6, buffer: makeSineBuf(helperCtx, 523.25, 3.0) },
    { trackId: 'tr-vocal', startBeat: 20, lengthBeats: 6, buffer: makeSineBuf(helperCtx, 587.33, 3.0) },
    { trackId: 'tr-vocal', startBeat: 38, lengthBeats: 6, buffer: makeSineBuf(helperCtx, 659.25, 3.0) }
  ];

  const full = await renderProjectBuffer(project, { bank, samplerAssets, vocalSegments, sampleRate: 44100, channels: 2 });
  const perSecondDb = [];
  for (let s = 0; s < 24; s++) perSecondDb.push(rmsDb(full, s, s + 1));
  const deadSeconds = perSecondDb.filter((db) => db < -45).length;

  const perTrackDb = {};
  for (const t of project.tracks) {
    const soloBuf = await renderProjectBuffer(project, { bank, samplerAssets, vocalSegments, onlyTrackId: t.id, sampleRate: 44100, channels: 2 });
    perTrackDb[t.id] = { early: rmsDb(soloBuf, 1, 4), mid: rmsDb(soloBuf, 10, 13), late: rmsDb(soloBuf, 19, 22) };
  }

  const allTracksAudibleAcrossAllChunks = Object.values(perTrackDb).every(
    (m) => m.early > -40 && m.mid > -40 && m.late > -40
  );

  return {
    ok: deadSeconds === 0 && allTracksAudibleAcrossAllChunks,
    deadSeconds,
    minSecondDb: Math.min(...perSecondDb),
    maxSecondDb: Math.max(...perSecondDb),
    perTrackDb
  };
}
