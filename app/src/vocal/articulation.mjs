export const EXPRESSION_CURVES = Object.freeze({
  pitCurve: { min: -2, max: 2, neutral: 0 },
  vibCurve: { min: 0, max: 2, neutral: 1 }
});

export function normalizeCurve(points, key) {
  const { min, max } = EXPRESSION_CURVES[key];
  if (!Array.isArray(points)) return [];
  const values = new Map();
  for (const point of points.slice(0, 65)) {
    if (!Number.isFinite(point?.at) || !Number.isFinite(point.value)) continue;
    const at = Math.min(1, Math.max(0, point.at));
    values.set(at, { at, value: Math.min(max, Math.max(min, point.value)) });
  }
  return [...values.values()].sort((a, b) => a.at - b.at);
}

export function curveAt(points, at, fallback) {
  if (!points?.length) return fallback;
  for (let i = 0; i < points.length; i++) {
    const end = points[i];
    if (at > end.at) continue;
    if (!i) return end.value;
    const start = points[i - 1];
    return start.value + (end.value - start.value) * (at - start.at) / (end.at - start.at);
  }
  return points.at(-1).value;
}

export function normalizePhonemes(items) {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 32).flatMap(item => {
    const symbol = typeof item?.symbol === 'string' ? item.symbol.trim() : '';
    const weight = item?.weight;
    return symbol && symbol.length <= 64 && Number.isFinite(weight) && weight > 0 && weight <= 10000
      ? [{ symbol, weight }] : [];
  });
}

export function phonemeSpans(phonemes) {
  const total = phonemes.reduce((sum, item) => sum + item.weight, 0);
  let accumulated = 0;
  return phonemes.map((item, index) => {
    const from = accumulated / total;
    accumulated += item.weight;
    const to = index === phonemes.length - 1 ? 1 : accumulated / total;
    return { ...item, from, to };
  });
}

export function movePhonemeBoundary(spans, index, position) {
  const left = spans[index];
  const right = spans[index + 1];
  if (!left || !right || !Number.isFinite(position) || position === left.to) return null;
  const width = right.to - left.from;
  if (!(width > 0)) return null;
  const minimum = Math.min(0.005, width / 4);
  const boundary = Math.max(left.from + minimum, Math.min(right.to - minimum, position));
  if (boundary === left.to) return null;
  // Scaling every weight equally keeps unrelated boundaries in place.
  const combined = left.weight + right.weight;
  const scale = Math.min(1, 10000 / combined);
  const pairWeight = combined * scale;
  const leftWeight = pairWeight * (boundary - left.from) / width;
  const rightWeight = pairWeight - leftWeight;
  if (!(leftWeight > 0 && rightWeight > 0)) return null;
  return spans.map(({ symbol, weight }, i) => ({
    symbol,
    weight: i === index ? leftWeight : i === index + 1 ? rightWeight : Math.max(Number.MIN_VALUE, weight * scale)
  }));
}

// DiffSinger 的声学帧：44.1 kHz / hop 512 = 86.13 帧/秒（与 tools/diffsinger_render.py 一致）。
// 时长权重在合成时会被换成整数帧，所以界面不能只按比例显示，要显示“实际会分到多少帧”。
export const DIFFSINGER_SAMPLE_RATE = 44100;
export const DIFFSINGER_HOP = 512;
export const DIFFSINGER_FPS = DIFFSINGER_SAMPLE_RATE / DIFFSINGER_HOP;

/**
 * 与 tools/diffsinger_render.py 的 build() 完全一致的整数帧分配：
 * 每个音素先保底 1 帧，其余按权重分，余数按小数部分从大到小补给（稳定排序）。
 * 返回 null 表示音符太短（帧数少于音素数），渲染会明确报错。
 */
export function diffSingerAllocation(phonemes, noteSeconds) {
  const count = phonemes.length;
  if (!count) return null;
  const frames = Math.max(1, Math.round(noteSeconds * DIFFSINGER_FPS));
  if (frames < count) return null;
  const total = phonemes.reduce((sum, item) => sum + item.weight, 0);
  if (!(total > 0)) return null;
  const quotas = phonemes.map((item) => (item.weight / total) * (frames - count));
  const allocation = quotas.map((quota) => Math.floor(quota) + 1);
  let left = frames - allocation.reduce((sum, value) => sum + value, 0);
  if (left > 0) {
    const order = quotas
      .map((quota, index) => ({ index, fraction: quota - Math.floor(quota) }))
      .sort((a, b) => (b.fraction - a.fraction) || (a.index - b.index));
    for (let i = 0; i < left && i < order.length; i += 1) allocation[order[i].index] += 1;
  }
  return { frames, allocation, total: allocation.reduce((sum, value) => sum + value, 0) };
}

/**
 * 把音素时长换算成界面要显示的数字。
 * - UTAU：每个音素就是一段独立渲染窗口，按权重精确切分（与渲染一致）。
 * - DiffSinger：按声学帧取整，返回实际帧数与毫秒，并给出与“按比例”的偏差。
 */
export function phonemeTiming(phonemes, note, bpm, engine) {
  const seconds = (Number(note?.duration) || 0) * 60 / (Number(bpm) || 120);
  const spans = phonemeSpans(phonemes);
  if (engine === 'diffsinger') {
    const plan = diffSingerAllocation(phonemes, seconds);
    if (!plan) {
      return {
        engine: 'diffsinger', seconds, frames: null,
        spans: spans.map((span) => ({ ...span, ms: null, frames: null, exactMs: span.to === span.from ? 0 : (span.to - span.from) * seconds * 1000 }))
      };
    }
    let frameCursor = 0;
    const out = spans.map((span, index) => {
      const frames = plan.allocation[index];
      const from = frameCursor;
      frameCursor += frames;
      return {
        ...span,
        frames,
        ms: (frames / DIFFSINGER_FPS) * 1000,
        exactMs: (span.to - span.from) * seconds * 1000,
        fromMs: (from / DIFFSINGER_FPS) * 1000
      };
    });
    return { engine: 'diffsinger', seconds, frames: plan.frames, spans: out };
  }
  return {
    engine: 'utau', seconds, frames: null,
    spans: spans.map((span) => ({
      ...span,
      ms: (span.to - span.from) * seconds * 1000,
      exactMs: (span.to - span.from) * seconds * 1000,
      fromMs: span.from * seconds * 1000
    }))
  };
}

export function diffSingerNote(note, duration) {
  return {
    lyric: note.lyric || 'a', pitch: note.pitch, duration,
    open: note.open ?? 1, breath: note.breath ?? 0, velocity: note.velocity ?? 0.8,
    pit: note.pit ?? 0, vib: note.vib ?? 1,
    phonemes: normalizePhonemes(note.phonemes),
    pitCurve: normalizeCurve(note.pitCurve, 'pitCurve'),
    vibCurve: normalizeCurve(note.vibCurve, 'vibCurve')
  };
}
