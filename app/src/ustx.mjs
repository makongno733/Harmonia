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
    const res = Number(obj.resolution);
    const tpqn = Number.isFinite(res) && res > 0 ? res : TPQN;
    const rawBpm = Number(obj.bpm ?? obj.tempos?.[0]?.bpm ?? 120);
    const bpm = Number.isFinite(rawBpm) ? rawBpm : 120;
    const parts = Array.isArray(obj.voice_parts) ? obj.voice_parts : [];
    const notes = [];
    for (const part of parts) {
      const basePos = Number(part.position || 0);
      for (const n of part.notes || []) {
        notes.push({
          id: uid(),
          start: Math.max(0, Number(((basePos + Number(n.position || 0)) / tpqn).toFixed(4))),
          duration: Math.max(0.0625, Number((Number(n.duration || tpqn / 2) / tpqn).toFixed(4))),
          pitch: Math.round(clamp(Number(n.tone ?? 60), 24, 108)),
          velocity: 0.84,
          lyric: String(n.lyric || 'あ').trim().slice(0, 40)
        });
      }
    }
    return { name: String(obj.name || 'OpenUtau 导入工程'), bpm: clamp(bpm, 30, 300), notes: notes.sort((a, b) => a.start - b.start) };
  }

  // 2. 标准 OpenUtau YAML 解析（支持多 voice_parts、多 tempos、自定义 resolution 与任意键序）
  const lines = raw.split(/\r?\n/);
  let name = 'OpenUtau 导入工程';
  let bpm = null;
  let tpqn = TPQN;
  let section = '';
  let inNotes = false;
  let notesIndent = -1;
  let noteItemIndent = -1;
  let partOffset = 0;
  let cur = null;
  const notes = [];

  const unquote = (s) => {
    const t = String(s || '').trim();
    if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
      try { return JSON.parse(t); } catch { return t.slice(1, -1); }
    }
    if (t.length >= 2 && t.startsWith("'") && t.endsWith("'")) {
      return t.slice(1, -1).replace(/''/g, "'");
    }
    return t;
  };

  const flushNote = () => {
    if (!cur || cur.position == null || cur.tone == null) { cur = null; return; }
    notes.push({
      id: uid(),
      start: Math.max(0, Number(((partOffset + cur.position) / tpqn).toFixed(4))),
      duration: Math.max(0.0625, Number(((cur.duration || tpqn / 2) / tpqn).toFixed(4))),
      pitch: Math.round(clamp(cur.tone, 24, 108)),
      velocity: 0.84,
      lyric: unquote(cur.lyric || 'あ').trim().slice(0, 40)
    });
    cur = null;
  };

  const applyNoteField = (target, text) => {
    let m;
    if ((m = text.match(/^position:\s*(-?\d+)/))) { target.position = Number(m[1]); return true; }
    if ((m = text.match(/^duration:\s*(\d+)/))) { target.duration = Number(m[1]); return true; }
    if ((m = text.match(/^tone:\s*(\d+)/))) { target.tone = Number(m[1]); return true; }
    if ((m = text.match(/^lyric:\s*(.+)$/))) { target.lyric = m[1].trim(); return true; }
    return false;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      flushNote();
      inNotes = false;
      notesIndent = -1;
      noteItemIndent = -1;
      const secMatch = trimmed.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      section = secMatch ? secMatch[1] : '';
      if (section === 'name' && secMatch[2]) name = unquote(secMatch[2]);
      else if (section === 'bpm' && secMatch[2]) {
        const parsed = Number(secMatch[2]);
        if (Number.isFinite(parsed) && bpm === null) bpm = parsed;
      } else if (section === 'resolution' && secMatch[2]) {
        const parsed = Number(secMatch[2]);
        if (Number.isFinite(parsed) && parsed > 0) tpqn = parsed;
      }
      continue;
    }

    // 缩进退回至 notes: 外层，或同级非列表项键（注意 YAML 允许 `notes:` 与其下 `- ` 同级缩进）→ 结束当前 part 的 notes 块
    if (inNotes && (indent < notesIndent || (indent === notesIndent && !trimmed.startsWith('- ')))) {
      flushNote();
      inNotes = false;
      notesIndent = -1;
      noteItemIndent = -1;
    }

    if (section === 'tempos') {
      const tempoMatch = trimmed.match(/^(?:-\s+)?bpm:\s*([\d.]+)/);
      if (tempoMatch && bpm === null) {
        const parsed = Number(tempoMatch[1]);
        if (Number.isFinite(parsed)) bpm = parsed;
      }
      continue;
    }

    if (section !== 'voice_parts') continue;

    if (!inNotes) {
      if (/^-\s+/.test(trimmed)) {
        partOffset = 0;
        const afterDash = trimmed.replace(/^-\s+/, '');
        const pPos = afterDash.match(/^position:\s*(-?\d+)/);
        if (pPos) partOffset = Number(pPos[1]) || 0;
        if (/^notes:\s*$/.test(afterDash)) { inNotes = true; notesIndent = indent + 2; noteItemIndent = -1; }
        continue;
      }
      if (/^notes:\s*(\[\s*\])?$/.test(trimmed)) {
        flushNote();
        if (!trimmed.includes('[]')) {
          inNotes = true;
          notesIndent = indent;
          noteItemIndent = -1;
        }
        continue;
      }
      const partPos = trimmed.match(/^position:\s*(-?\d+)/);
      if (partPos) partOffset = Number(partPos[1]) || 0;
      continue;
    }

    // 在 voice_parts -> notes: 内解析音符条目（支持任意首字段键序，并忽略嵌套 pitch/vibrato 子列表）
    if (trimmed.startsWith('- ')) {
      if (noteItemIndent < 0 || indent <= noteItemIndent) {
        flushNote();
        noteItemIndent = indent;
        cur = {};
        applyNoteField(cur, trimmed.slice(2).trim());
      }
      continue;
    }
    if (cur && (noteItemIndent < 0 || indent === noteItemIndent + 2)) {
      applyNoteField(cur, trimmed);
    }
  }
  flushNote();

  return { name, bpm: clamp(bpm ?? 120, 30, 300), notes: notes.sort((a, b) => a.start - b.start) };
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

/** 将 Harmonia 歌声轨全部 clips / patterns 展开导出为标准 OpenUtau `.ustx` YAML 文本 */
export function exportTrackToUstx(project, track) {
  const bpm = Number(project?.bpm || 120);
  const maxBeats = Math.max(4, (Number(project?.bars) || 16) * 4);
  const expanded = [];
  if (Array.isArray(track?.clips) && track.clips.length) {
    for (const clip of track.clips) {
      const pattern = track.patterns?.find((p) => p.id === clip.patternId);
      if (!pattern?.notes?.length) continue;
      const pLen = Math.max(0.25, Number(pattern.length) || 4);
      const cLen = Math.max(0, Number(clip.length) || pLen);
      for (let offset = 0; offset < cLen - 1e-6; offset += pLen) {
        for (const n of pattern.notes) {
          const start = (clip.start || 0) + offset + (n.start || 0);
          const dur = Math.min(n.duration || 0.5, cLen - offset - (n.start || 0), maxBeats - start);
          if (dur > 0 && start < maxBeats) {
            expanded.push({ ...n, start, duration: dur });
          }
        }
      }
    }
  } else {
    for (const n of track?.patterns?.[0]?.notes || []) expanded.push(n);
  }
  const notes = expanded.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const yamlNotes = notes.map((n) => {
    const pos = Math.round((n.start || 0) * TPQN);
    const dur = Math.max(60, Math.round((n.duration || 0.5) * TPQN));
    const tone = Math.round(clamp(n.pitch ?? 60, 24, 108));
    const lyr = JSON.stringify(String(n.lyric || 'あ'));
    return `      - position: ${pos}\n        duration: ${dur}\n        tone: ${tone}\n        lyric: ${lyr}`;
  }).join('\n');

  const notesBlock = yamlNotes ? `notes:\n${yamlNotes}` : 'notes: []';

  return `name: ${JSON.stringify(String(project?.name || 'Harmonia Vocal'))}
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
  - name: ${JSON.stringify(String(track?.name || 'Vocal'))}
    track_no: 0
    position: 0
    ${notesBlock}
`;
}
