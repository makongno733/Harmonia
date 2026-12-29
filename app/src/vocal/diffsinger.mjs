import { diffSingerNote } from './articulation.mjs';
import { clipNotesToSeconds } from './render.mjs';
import { shapeClearLead } from './lead.mjs';
import { normalizeVocalStyle } from './pitch.mjs';

export async function buildDiffSingerSegments(project, render, context, { shouldCancel, onProgress, skipMuted = false } = {}) {
  const segments = [];
  const misses = [];
  const secondsPerBeat = 60 / project.bpm;
  const jobs = [];
  const anySolo = skipMuted && project.tracks.some((t) => t.solo);
  for (const track of project.tracks) {
    if (track.kind !== 'vocal' || track.vocal?.engine !== 'diffsinger') continue;
    if (skipMuted && (track.mute || (anySolo && !track.solo))) continue;
    const style = normalizeVocalStyle(track.vocal.style);
    const expression = {
      portamento: style?.portamento ?? 0.06,
      vibrato: style?.vibratoDepth ?? 0.22,
      vibratoRate: style?.vibratoRate ?? 5.4,
      autoScoop: Boolean(style?.autoScoop),
      scoopSemis: style?.scoopSemis ?? 0,
      scoopSec: style?.scoopSec ?? 0,
      overshoot: style?.overshoot ?? 0,
      fallSemis: style?.fallSemis ?? 0,
      tensionBoost: style?.tensionBoost ?? 0
    };
    for (const clip of track.clips) {
      const pattern = track.patterns.find(item => item.id === clip.patternId);
      if (!pattern?.notes.length) continue;
      const notes = clipNotesToSeconds({
        notes: pattern.notes, patternLength: pattern.length, clipStart: clip.start, clipLength: clip.length, bpm: project.bpm
      }).sort((a, b) => a.start - b.start);
      const phrases = [];
      for (const note of notes) {
        let phrase = phrases.find(item => note.start - item.end >= -1e-4 && note.start - item.end <= 0.45 && item.notes.length < 280 && item.end - item.start < 28);
        if (!phrase) {
          phrase = { start: note.start, end: note.start, notes: [] };
          phrases.push(phrase);
        } else {
          const gap = note.start - phrase.end;
          if (gap > 0.015) {
            // OpenUtau 连贯分句：短气口（<= 0.45s）内插入 SP 休止音符，避免每个音符孤立推理产生断层
            phrase.notes.push({ lyric: 'SP', rest: true, pitch: note.pitch, duration: gap });
          } else if (gap > 1e-4 && phrase.notes.length > 0) {
            // <= 15ms 微小间隙并入前一音符时长，防止连续量化/人性化短间隙累积造成整句抢拍漂移
            phrase.notes[phrase.notes.length - 1].duration += gap;
          }
        }
        phrase.end = note.start + note.duration;
        phrase.notes.push(diffSingerNote(note, note.duration));
      }
      for (const phrase of phrases) jobs.push({ track, clip, expression, phrase, preset: style.preset });
    }
  }

  for (const [index, { track, clip, expression, phrase, preset }] of jobs.entries()) {
    if (shouldCancel?.()) return { segments, misses, cancelled: true };
    onProgress?.({ done: index, total: jobs.length, trackId: track.id, clipId: clip.id });
    try {
      if (!render) throw new Error('DiffSinger 只在桌面版可用');
      const response = await render({ spec: { language: track.vocal.language || 'ja', notes: phrase.notes, expression } });
      if (shouldCancel?.()) return { segments, misses, cancelled: true };
      if (!response?.ok) throw new Error(response?.error || 'DiffSinger 渲染失败');
      const raw = response.bytes;
      const bytes = raw instanceof ArrayBuffer ? raw : raw.buffer.slice(raw.byteOffset,raw.byteOffset + raw.byteLength);
      const buffer = await context.decodeAudioData(bytes);
      if (preset === 'clear-lead') {
        for (let i = 0; i < buffer.numberOfChannels; i++) shapeClearLead(buffer.getChannelData(i), buffer.sampleRate);
      }
      segments.push({
        trackId: track.id, startBeat: clip.start + phrase.start / secondsPerBeat,
        lengthBeats: (phrase.end - phrase.start) / secondsPerBeat, buffer
      });
    } catch (error) {
      misses.push({ trackId: track.id, reason: error.message });
    }
  }

  if (jobs.length) onProgress?.({ done: jobs.length, total: jobs.length });
  return { segments, misses, cancelled: Boolean(shouldCancel?.()) };
}
