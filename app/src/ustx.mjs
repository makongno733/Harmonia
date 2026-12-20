// HARMONIA · OpenUtau (.ustx) 歌声工程双向导入导出模块（零依赖纯 JS 实现）
// 支持解析 OpenUtau 480 TPQN 标准音符（position / duration / tone / lyric）与曲速，
// 实现与 OpenUtau 的无缝歌声工程互通。

import { createVocalTrack, uid, clamp } from './model.mjs';
import { presetStyleFor, normalizeVocalStyle } from './vocal/pitch.mjs';

const TPQN = 480;

/**
 * 解析 OpenUtau `.ustx`（YAML/JSON 超集）中的曲速与歌声轨音符。
 */
export function parseUstx(text = '') {
  const raw = String(text || '').trim();
  if (!raw) throw new Error('USTX 文件为空。');

  // 1. 尝试 JSON 格式（OpenUtau 也支持 JSON 风格 ustx）
  if (raw.startsWith('{')) {
    const obj = JSON.parse(raw);
    const bpm = Number(obj.bpm || obj.tempos?.[0]?.bpm || 120);
    const parts = Array.isArray(obj.voice_parts) ? obj.voice_parts : [];
    const notes = [];
    for (const part of parts) {
      const basePos = Number(part.position || 0);
      for (const n of part.notes || []) {
        notes.push({
          id: uid(),
          start: Math.max(0, Number(((basePos + Number(n.position || 0)) / TPQN).toFixed(4))),
          duration: Math.max(0.0625, Number((Number(n.duration || 240) / TPQN).toFixed(4))),
          pitch: Math.round(clamp(Number(n.tone ?? 60), 24, 108)),
          velocity: 0.84,
          lyric: String(n.lyric || 'あ').trim().slice(0, 40)
        });
      }
    }
    return { name: String(obj.name || 'OpenUtau 导入工程'), bpm: clamp(bpm, 30, 300), notes };
  }

  // 2. 标准 OpenUtau YAML 解析（轻量精准状态机，覆盖 name / bpm / tempos / voice_parts / notes）
  const lines = raw.split(/\r?\n/);
  let name = 'OpenUtau 导入工程';
  let bpm = 120;
  let partOffset = 0;
  let inNotes = false;
  let cur = null;
  const notes = [];

  const flushNote = () => {
    if (!cur || cur.position == null || cur.tone == null) return;
    notes.push({
      id: uid(),
      start: Math.max(0, Number(((partOffset + cur.position) / TPQN).toFixed(4))),
      duration: Math.max(0.0625, Number(((cur.duration || 240) / TPQN).toFixed(4))),
      pitch: Math.round(clamp(cur.tone, 24, 108)),
      velocity: 0.84,
      lyric: String(cur.lyric || 'あ').replace(/^["']|["']$/g, '').trim().slice(0, 40)
    });
    cur = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      flushNote();
      inNotes = false;
      const nm = trimmed.match(/^name:\s*(.+)$/);
      if (nm) name = nm[1].replace(/^["']|["']$/g, '').trim();
      const bm = trimmed.match(/^bpm:\s*([\d.]+)/);
      if (bm) bpm = Number(bm[1]) || bpm;
      continue;
    }
    const tempoMatch = trimmed.match(/^-?\s*bpm:\s*([\d.]+)/);
    if (tempoMatch && !inNotes) { bpm = Number(tempoMatch[1]) || bpm; continue; }

    if (/^notes:\s*$/.test(trimmed)) {
      flushNote();
      inNotes = true;
      continue;
    }
    if (!inNotes) {
      const partPos = trimmed.match(/^position:\s*(-?\d+)/);
      if (partPos) partOffset = Number(partPos[1]) || 0;
      continue;
    }
    if (/^-\s+position:\s*(-?\d+)/.test(trimmed)) {
      flushNote();
      cur = { position: Number(trimmed.match(/^-\s+position:\s*(-?\d+)/)[1]) };
      continue;
    }
    if (cur) {
      const d = trimmed.match(/^duration:\s*(\d+)/);
      if (d) { cur.duration = Number(d[1]); continue; }
      const t = trimmed.match(/^tone:\s*(\d+)/);
      if (t) { cur.tone = Number(t[1]); continue; }
      const l = trimmed.match(/^lyric:\s*(.+)$/);
      if (l) { cur.lyric = l[1].trim(); continue; }
    }
  }
  flushNote();

  return { name, bpm: clamp(bpm, 30, 300), notes: notes.sort((a, b) => a.start - b.start) };
}

/** 将解析后的 USTX 数据转为 Harmonia 标准歌声轨 */
export function ustxToVocalTrack(parsed) {
  const notes = parsed.notes || [];
  const maxEnd = notes.reduce((m, n) => Math.max(m, n.start + n.duration), 16);
  const length = Math.max(16, Math.ceil(maxEnd / 4) * 4);
  const track = createVocalTrack(parsed.name || 'OpenUtau 主唱', length, notes);
  track.vocal = {
    ...(track.vocal || {}),
    engine: 'diffsinger',
    language: 'ja',
    style: normalizeVocalStyle(presetStyleFor('synthv-ai'))
  };
  return track;
}

/** 将 Harmonia 歌声轨导出为标准 OpenUtau `.ustx` YAML 文本 */
export function exportTrackToUstx(project, track) {
  const bpm = Number(project?.bpm || 120);
  const notes = (track?.patterns?.[0]?.notes || []).slice().sort((a, b) => a.start - b.start);
  const yamlNotes = notes.map((n) => {
    const pos = Math.round((n.start || 0) * TPQN);
    const dur = Math.max(60, Math.round((n.duration || 0.5) * TPQN));
    const tone = Math.round(clamp(n.pitch ?? 60, 24, 108));
    const lyr = String(n.lyric || 'あ').replace(/"/g, '\\"');
    return `    - position: ${pos}\n      duration: ${dur}\n      tone: ${tone}\n      lyric: "${lyr}"`;
  }).join('\n');

  return `name: "${String(project?.name || 'Harmonia Vocal').replace(/"/g, '\\"')}"
comment: "Exported from HARMONIA"
ustx_version: "0.6"
resolution: ${TPQN}
bpm: ${bpm}
beat_per_bar: 4
beat_unit: 4
tempos:
  - position: 0
    bpm: ${bpm}
tracks:
  - phonemizer: OpenUtau.Core.DefaultPhonemizer
    renderer_settings: {}
    mute: false
    solo: false
    volume: 0
voice_parts:
  - name: "${String(track?.name || 'Vocal').replace(/"/g, '\\"')}"
    track_no: 0
    position: 0
    notes:
${yamlNotes || '    []'}
`;
}
