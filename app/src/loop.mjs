// 循环区间：把「小节标尺上拖出的范围」换算成拍，并处理边界与折叠。
export const MIN_LOOP_BEATS = 4; // 至少一小节（4/4）

export function normalizeLoopRange(startBeat, endBeat, totalBeats, minBeats = MIN_LOOP_BEATS) {
  const total = Math.max(minBeats, Number(totalBeats) || 0);
  let a = Math.max(0, Math.min(Number(startBeat) || 0, Number(endBeat) || 0));
  let b = Math.min(total, Math.max(Number(startBeat) || 0, Number(endBeat) || 0));
  if (b - a < minBeats) b = Math.min(total, a + minBeats);
  if (b - a < minBeats) a = Math.max(0, b - minBeats);
  return { start: a, end: b };
}

export function loopSpan(range, totalBeats, minBeats = MIN_LOOP_BEATS) {
  if (!range) return { start: 0, end: Math.max(minBeats, Number(totalBeats) || 0) };
  return normalizeLoopRange(range.start, range.end, totalBeats, minBeats);
}

export function spanLength(span) {
  return Math.max(0.25, span.end - span.start);
}

/** 播放头位置折叠进循环区间（未循环时停在区间末尾）。 */
export function foldBeat(beat, span, looping = true) {
  const length = spanLength(span);
  if (!looping) return Math.min(Math.max(beat, span.start), span.end);
  const offset = ((beat - span.start) % length + length) % length;
  return span.start + offset;
}

/** 区间内的音符落在第几个循环、第几拍。 */
export function cycleOf(beat, span) {
  const length = spanLength(span);
  const cycle = Math.floor((beat - span.start) / length);
  return { cycle, offset: beat - span.start - cycle * length };
}
