// 点按定速：根据连续点按的时间间隔估算 BPM。
//
// 规则（与用户的直觉一致）：
// - 间隔太短（<180ms，约 333 BPM）视为误触，丢弃；
// - 间隔太长（>2000ms，30 BPM 以下）视为重新开始计数；
// - 长停顿（>2500ms）后重新计数；
// - 取最近若干次的间隔中位数，避免某一次手抖把结果带跑。

export const TAP_MIN_INTERVAL_MS = 180;
export const TAP_MAX_INTERVAL_MS = 2000;
export const TAP_RESET_MS = 2500;
export const TAP_WINDOW = 8;
export const BPM_MIN = 30;
export const BPM_MAX = 300;

export function createTapState() {
  return { taps: [], lastTapAt: 0 };
}

/**
 * 记录一次点按，返回 {bpm, count, reset, ignored}。
 * bpm 为 null 表示还需要更多次数才能确定。
 */
export function tap(state, now = Date.now()) {
  const gap = state.lastTapAt ? now - state.lastTapAt : 0;
  state.lastTapAt = now;

  if (gap > TAP_RESET_MS) {
    state.taps = [now];
    return { bpm: null, count: 1, reset: true, ignored: false };
  }
  if (gap && gap < TAP_MIN_INTERVAL_MS) {
    return { bpm: null, count: state.taps.length, reset: false, ignored: true };
  }
  state.taps.push(now);
  if (state.taps.length > TAP_WINDOW + 1) state.taps.shift();

  const intervals = [];
  for (let i = 1; i < state.taps.length; i++) {
    const interval = state.taps[i] - state.taps[i - 1];
    if (interval >= TAP_MIN_INTERVAL_MS && interval <= TAP_MAX_INTERVAL_MS) intervals.push(interval);
  }
  if (intervals.length < 2) return { bpm: null, count: state.taps.length, reset: false, ignored: false };

  intervals.sort((a, b) => a - b);
  const middle = intervals.length % 2
    ? intervals[(intervals.length - 1) / 2]
    : (intervals[intervals.length / 2 - 1] + intervals[intervals.length / 2]) / 2;
  const bpm = clampBpm(60000 / middle);
  return { bpm, count: state.taps.length, reset: false, ignored: false };
}

export function clampBpm(value) {
  if (!Number.isFinite(value)) return null;
  return Math.round(Math.max(BPM_MIN, Math.min(BPM_MAX, value)) * 10) / 10;
}

/** 给界面显示用：保留一位小数，整数则不显示小数位。 */
export function formatBpm(value) {
  if (!Number.isFinite(value)) return '—';
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
