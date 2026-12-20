// 高频编辑工具（纯函数）：连奏、断奏、音长缩放、带强度的量化、移调、
// 音阶限制、和弦生成、琶音、重复。全部返回新数组，由界面在 mutate() 里替换，
// 因此天然走撤销/重做。

export const CHORD_QUALITIES = Object.freeze({
  major: { name: '大三和弦', en: 'Major', intervals: [0, 4, 7] },
  minor: { name: '小三和弦', en: 'Minor', intervals: [0, 3, 7] },
  power5: { name: '强力和弦 5', en: 'Power 5', intervals: [0, 7, 12] },
  sus2: { name: '挂二和弦', en: 'Sus2', intervals: [0, 2, 7] },
  sus4: { name: '挂四和弦', en: 'Sus4', intervals: [0, 5, 7] },
  add9: { name: '加九和弦', en: 'Add9', intervals: [0, 4, 7, 14] },
  diminished: { name: '减三和弦', en: 'Diminished', intervals: [0, 3, 6] },
  maj7: { name: '大七和弦', en: 'Major 7', intervals: [0, 4, 7, 11] },
  min7: { name: '小七和弦', en: 'Minor 7', intervals: [0, 3, 7, 10] },
  dom7: { name: '属七和弦', en: 'Dominant 7', intervals: [0, 4, 7, 10] }
});

const MIN_DURATION = 1 / 64;

const clampPitch = (value) => Math.max(0, Math.min(127, value));

/** 连奏：把每个音符延长到下一个音符的起点（没有下一个则延到 Pattern 结尾）。 */
export function legato(notes, patternLength) {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const allStarts = sorted.map((note) => note.start);
  return sorted.map((note, index) => {
    const next = allStarts.find((start) => start > note.start + 1e-6);
    const end = next !== undefined ? next : patternLength;
    return { ...note, duration: Math.max(MIN_DURATION, Math.min(patternLength - note.start, end - note.start)) };
  });
}

/** 断奏／音长缩放：按比例缩短（保留最小可编辑长度）。 */
export function scaleLength(notes, ratio) {
  return notes.map((note) => ({ ...note, duration: Math.max(MIN_DURATION, note.duration * ratio) }));
}

/** 量化：strength 0..1 决定拉向网格的程度，1 等于完全量化。 */
export function quantizeNotes(notes, grid, strength = 1) {
  if (!(grid > 0)) return notes.map((note) => ({ ...note }));
  const amount = Math.max(0, Math.min(1, strength));
  return notes.map((note) => {
    const snapped = Math.round(note.start / grid) * grid;
    return { ...note, start: Math.max(0, note.start + (snapped - note.start) * amount) };
  });
}

export function transpose(notes, semitones) {
  return notes.map((note) => ({ ...note, pitch: clampPitch(note.pitch + semitones) }));
}

/** 音阶限制：不改变节奏，只把音高移到最近的音阶音。 */
export function limitToScale(notes, root, scale, toNearest) {
  return notes.map((note) => ({ ...note, pitch: clampPitch(toNearest(note.pitch, root, scale)) }));
}

/** 和弦：以给定音高为根音生成和弦音（与根音同起点、同时值）。 */
export function chordNotes(rootPitch, quality, template) {
  const intervals = CHORD_QUALITIES[quality]?.intervals || CHORD_QUALITIES.major.intervals;
  return intervals.map((interval, index) => ({
    ...template,
    id: `${template.id}-c${index}`,
    pitch: clampPitch(rootPitch + interval)
  }));
}

/** 琶音：把同时发声的音符按时间依次铺开。 */
export function arpeggiate(notes, { grid = 0.25, direction = 'up', noteDuration = null } = {}) {
  const sorted = [...notes].sort((a, b) => direction === 'down' ? b.pitch - a.pitch : a.pitch - b.pitch);
  const start = Math.min(...sorted.map((note) => note.start));
  return sorted.map((note, index) => ({
    ...note,
    start: start + index * grid,
    duration: noteDuration ?? Math.max(MIN_DURATION, grid * 0.95)
  }));
}

/** 重复：把选区整体向后复制若干次，超出 Pattern 的部分丢弃。 */
export function duplicate(notes, { offset = 4, times = 1, patternLength = 16 } = {}) {
  const copies = [];
  for (let round = 1; round <= times; round++) {
    for (const note of notes) {
      const start = note.start + offset * round;
      if (start + note.duration > patternLength + 1e-6) continue;
      copies.push({ ...note, id: `${note.id}-d${round}`, start });
    }
  }
  return copies;
}

/** 吉他扫弦：将同时发声的和弦音按拨弦方向错开微小时值，并自然衰减尾弦力度。 */
export function strumNotes(notes, { direction = 'down', spread = 0.045, velocityDecay = 0.08, patternLength = 16 } = {}) {
  if (!notes.length) return [];
  // 按起点相近（<= 1/16 拍）聚合成和弦组，每组内部按音高排序做扫弦
  const groups = [];
  const sortedByStart = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  for (const note of sortedByStart) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(note.start - last[0].start) <= 0.0625) last.push(note);
    else groups.push([note]);
  }
  const output = [];
  for (const group of groups) {
    if (group.length <= 1) { output.push({ ...group[0] }); continue; }
    const ordered = [...group].sort((a, b) => direction === 'up' ? b.pitch - a.pitch : a.pitch - b.pitch);
    const baseStart = Math.min(...ordered.map((n) => n.start));
    const step = spread / Math.max(1, ordered.length - 1);
    ordered.forEach((note, idx) => {
      const shift = idx * step;
      const start = Math.min(patternLength - MIN_DURATION, baseStart + shift);
      const duration = Math.max(MIN_DURATION, note.duration - shift * 0.5);
      const velocity = Math.max(0.05, Math.min(1, note.velocity * (1 - idx * velocityDecay)));
      output.push({ ...note, start, duration, velocity });
    });
  }
  return output;
}

/** 音量／力度缩放与人性化（固定随机种子，结果可复现）。 */
export function scaleVelocity(notes, ratio) {
  return notes.map((note) => ({ ...note, velocity: Math.max(0.01, Math.min(1, note.velocity * ratio)) }));
}

export function humanize(notes, { seed = 1, timing = 0.02, velocity = 0.04 } = {}) {
  let state = seed | 0 || 1;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296 - 0.5;
  };
  return notes.map((note) => ({
    ...note,
    start: Math.max(0, note.start + random() * 2 * timing),
    velocity: Math.max(0.01, Math.min(1, note.velocity + random() * 2 * velocity))
  }));
}
