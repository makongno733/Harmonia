// 示例曲前 8 小节真实渲染：确认导入的音符、音色与鼓轨都能出声。
import { demoSong } from '../src/demo-song.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';
import { validateProject } from '../src/model.mjs';

const BARS = 8;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frames = view.getUint32(40, true) / 4;
  const left = new Float32Array(frames);
  for (let i = 0; i < frames; i++) left[i] = view.getInt16(44 + i * 4, true) / 32768;
  return left;
}

function trimmed() {
  const project = demoSong();
  const beats = BARS * 4;
  project.bars = BARS;
  project.tracks = project.tracks.filter(track=>track.kind!=='vocal').map((track) => {
    const pattern = track.patterns[0];
    pattern.length = beats;
    pattern.notes = pattern.notes.filter((note) => note.start < beats).map((note) => ({ ...note, duration: Math.min(note.duration, beats - note.start) }));
    for (const key of Object.keys(pattern.cc || {})) pattern.cc[key] = pattern.cc[key].filter((point) => point.beat <= beats);
    track.clips = [{ id: track.clips[0].id, patternId: pattern.id, start: 0, length: beats }];
    return track;
  });
  project.tracks = project.tracks.filter((track) => track.patterns[0].notes.length > 0);
  return validateProject(project);
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const project = trimmed();
  const data = decodeWav(await renderWav(project, { bank }));
  let peak = 0, sum = 0;
  for (let i = 0; i < data.length; i++) { const value = Math.abs(data[i]); if (value > peak) peak = value; sum += value * value; }
  const rms = Math.sqrt(sum / data.length);
  // 每个音色轨都应有可听内容：统计每轨独奏时的峰值
  const perTrack = [];
  for (const track of project.tracks) {
    const solo = { ...project, tracks: project.tracks.map((item) => ({ ...item, solo: item.id === track.id })) };
    const soloData = decodeWav(await renderWav(solo, { bank }));
    let soloPeak = 0;
    for (let i = 0; i < soloData.length; i++) soloPeak = Math.max(soloPeak, Math.abs(soloData[i]));
    perTrack.push({ name: track.name, program: track.voice.bank + ':' + track.voice.program, notes: track.patterns[0].notes.length, peak: +soloPeak.toFixed(3) });
  }
  return {
    ok: peak > 0.05 && rms > 0.005 && perTrack.every((track) => track.peak > 0.01),
    tracks: project.tracks.length,
    frames: data.length,
    peak: +peak.toFixed(3),
    rms: +rms.toFixed(4),
    perTrack
  };
}
