// 循环区间：把「小节标尺上拖出的范围」换算成拍，并处理边界、拖拽缩放、拉没取消与折叠。
export const MIN_LOOP_BEATS = 4; // 至少一小节（4/4）

export function normalizeLoopRange(startBeat, endBeat, totalBeats, minBeats = MIN_LOOP_BEATS) {
  const total = Math.max(minBeats, Number(totalBeats) || 0);
  let a = Math.max(0, Math.min(Number(startBeat) || 0, Number(endBeat) || 0));
  let b = Math.min(total, Math.max(Number(startBeat) || 0, Number(endBeat) || 0));
  if (b - a < minBeats) b = Math.min(total, a + minBeats);
  if (b - a < minBeats) a = Math.max(0, b - minBeats);
  return { start: a, end: b };
}

/**
 * 标尺上拖出新循环区间：
 * - 如果起点与终点差值小于 cancelThreshold（例如拖出去又拖回相同的位置），返回 null 表示取消循环；
 * - 否则按小节对齐并规整到工程范围内。
 */
export function resolveLoopDrag(startBeat, endBeat, totalBeats, { snapBeats = MIN_LOOP_BEATS, cancelThreshold = 1 } = {}) {
  const a0 = Number(startBeat) || 0;
  const b0 = Number(endBeat) || 0;
  if (Math.abs(b0 - a0) < cancelThreshold) return null;
  const from = Math.min(a0, b0);
  const to = Math.max(a0, b0);
  const snappedStart = Math.floor(from / snapBeats) * snapBeats;
  const snappedEnd = Math.ceil(to / snapBeats) * snapBeats;
  return normalizeLoopRange(snappedStart, snappedEnd, totalBeats, snapBeats);
}

/**
 * 拖拽循环区间的左/右边缘手柄：
 * - 向外拖：把循环区间拉长（拉出来）；
 * - 向内拖到与另一侧相同的位置（或跨过另一侧，宽度小于 collapseBeats）：返回 { range: null, collapsed: true }（拉没取消）。
 */
export function resolveLoopEdgeResize(range, edge, pointerBeat, totalBeats, { snapBeats = MIN_LOOP_BEATS, collapseBeats = 2 } = {}) {
  if (!range || !Number.isFinite(range.start) || !Number.isFinite(range.end)) {
    return { range: null, collapsed: true };
  }
  const total = Math.max(snapBeats, Number(totalBeats) || 0);
  const p = Math.max(0, Math.min(total, Number(pointerBeat) || 0));
  if (edge === 'left') {
    if (range.end - p < collapseBeats) return { range: null, collapsed: true };
    const snappedStart = Math.max(0, Math.min(range.end - snapBeats, Math.round(p / snapBeats) * snapBeats));
    if (range.end - snappedStart < snapBeats) return { range: null, collapsed: true };
    return { range: { start: snappedStart, end: range.end }, collapsed: false };
  }
  if (edge === 'right') {
    if (p - range.start < collapseBeats) return { range: null, collapsed: true };
    const snappedEnd = Math.min(total, Math.max(range.start + snapBeats, Math.round(p / snapBeats) * snapBeats));
    if (snappedEnd - range.start < snapBeats) return { range: null, collapsed: true };
    return { range: { start: range.start, end: snappedEnd }, collapsed: false };
  }
  return { range: normalizeLoopRange(range.start, range.end, total, snapBeats), collapsed: false };
}

/** 整体拖动循环区间条，保持区间长度不变并按小节吸附。 */
export function resolveLoopMove(range, deltaBeats, totalBeats, { snapBeats = MIN_LOOP_BEATS } = {}) {
  if (!range || !Number.isFinite(range.start) || !Number.isFinite(range.end)) return null;
  const len = Math.max(snapBeats, range.end - range.start);
  const total = Math.max(len, Number(totalBeats) || 0);
  const rawStart = (Number(range.start) || 0) + (Number(deltaBeats) || 0);
  const snappedStart = Math.max(0, Math.min(total - len, Math.round(rawStart / snapBeats) * snapBeats));
  return { start: snappedStart, end: Math.min(total, snappedStart + len) };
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
