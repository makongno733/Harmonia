// 采样工作站的核心逻辑（纯函数，便于在 Node 里测试）：
// 切片（网格／瞬态）、切片到音符的映射、鼓垫分配、可复现的随机重排。

export const MIN_SLICE_SECONDS = 0.02;

const uid = () => globalThis.crypto?.randomUUID?.() ?? `s${Math.random().toString(36).slice(2, 10)}`;

/** 把边界点整理成互不重叠、按时间排序的切片。 */
export function normalizeSlices(bounds, duration) {
  const points = [...new Set(bounds.map((value) => Math.max(0, Math.min(duration, value))))].sort((a, b) => a - b);
  if (points.length && points[0] > 0) points.unshift(0);
  if (points[points.length - 1] < duration) points.push(duration);
  const slices = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end - start < MIN_SLICE_SECONDS) continue;
    slices.push({ id: uid(), start: +start.toFixed(6), end: +end.toFixed(6) });
  }
  return slices;
}

/** 等分切片（按节拍网格）。division 以拍为单位，例如 1 = 每拍一片。 */
export function gridSlices(duration, bpm, division = 1) {
  const beats = Math.max(1, duration * bpm / 60);
  const count = Math.max(1, Math.round(beats / division));
  return normalizeSlices(Array.from({ length: count + 1 }, (_, i) => (i * duration) / count), duration);
}

/**
 * 按瞬态／起音自动切片。用短时能量包络的上升沿判断起点；
 * 这是启发式方法，结果必须允许人工修正。
 */
export function autoSlices(samples, sampleRate, { sensitivity = 0.5, minLength = 0.05 } = {}) {
  const duration = samples.length / sampleRate;
  const hop = Math.max(64, Math.round(sampleRate * 0.01));
  const frames = Math.floor(samples.length / hop);
  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * hop;
    for (let i = 0; i < hop; i++) {
      const value = samples[start + i] || 0;
      sum += value * value;
    }
    energy[f] = Math.sqrt(sum / hop);
  }
  const globalMax = energy.reduce((max, value) => Math.max(max, value), 1e-6);
  const floor = globalMax * (0.05 + 0.15 * (1 - sensitivity));
  const rise = 1.25 + 1.5 * (1 - sensitivity);
  const bounds = [0];
  const minFrames = Math.max(1, Math.round(minLength / (hop / sampleRate)));
  let lastOnset = 0;
  for (let f = 1; f < frames; f++) {
    const prev = energy[f - 1];
    const current = energy[f];
    // 起音：能量从低处明显跃升（避免依赖单帧峰值，衰减型素材也能识别）
    const jumped = current > floor && (prev <= 1e-6 || current / prev >= rise);
    if (jumped && f - lastOnset >= minFrames) {
      bounds.push((f * hop) / sampleRate);
      lastOnset = f;
    }
  }
  return normalizeSlices(bounds, duration);
}

/** 切片按顺序映射到连续 MIDI 音符（只决定用哪一片，不改变音高）。 */
export function noteForSlice(index, baseNote = 60) {
  return Math.max(0, Math.min(127, baseNote + index));
}

export function sliceForNote(note, baseNote, slices) {
  const index = note - baseNote;
  if (!Number.isInteger(index) || index < 0 || index >= slices.length) return null;
  return { index, slice: slices[index] };
}

// 常用 GM 鼓键位（用来把文件名识别出的鼓类别放到合理位置）
export const GM_DRUM_NOTES = Object.freeze({
  kick: 36, snare: 38, clap: 39, rim: 37, tomLow: 41, tomMid: 45, tomHigh: 48,
  hatClosed: 42, hatPedal: 44, hatOpen: 46, crash: 49, ride: 51, rideBell: 53, shaker: 70, perc: 60
});

const DRUM_RULES = [
  ['kick', /(^|[^a-z])(kick|bd|bass ?drum|大鼓|底鼓)/i],
  ['snare', /(snare|sd|小鼓|军鼓)/i],
  ['clap', /(clap|拍手)/i],
  ['rim', /(rim|边击)/i],
  ['hatClosed', /(hat|hh|hhc|踩镲|闭镲).*(closed|cl|闭)?/i],
  ['hatOpen', /(open ?hat|ohh|开镲)/i],
  ['hatPedal', /(pedal ?hat|踏板)/i],
  ['crash', /(crash|吊镲|cr)/i],
  ['ride', /(ride|叮叮)/i],
  ['tomLow', /(tom|通通).*(low|低)|low ?tom/i],
  ['tomMid', /(tom|通通).*(mid|中)|mid ?tom/i],
  ['tomHigh', /(tom|通通).*(high|高)|high ?tom/i],
  ['shaker', /(shaker|沙锤|沙蛋)/i],
  ['perc', /(perc|conga|bongo|clave|木鱼|铃)/i]
];

/** 根据文件名猜鼓类别；识别不出时返回 null，由调用方按稳定顺序排列。 */
export function classifyDrumName(name) {
  const text = String(name || '');
  // 先判断开闭踩镲，避免 "open hat" 被 hat 规则先命中
  if (/(hat|镲)[ _-]*(open)|(open)[ _-]*(hat|镲)|ohh/i.test(text)) return 'hatOpen';
  for (const [kind, rule] of DRUM_RULES) {
    if (kind === 'hatClosed' && /open|开/i.test(text)) continue;
    if (rule.test(text)) return kind;
  }
  return null;
}

/**
 * 把一组采样文件分配到鼓垫。
 * 识别得出的按 GM 键位放置；识别不出的按稳定顺序填入空闲键位。
 */
export function assignPads(files, { startNote = 36 } = {}) {
  const used = new Set();
  const pads = [];
  const leftovers = [];
  for (const file of files) {
    const kind = classifyDrumName(file.name || file.relative || '');
    const note = kind ? GM_DRUM_NOTES[kind] : null;
    if (note && !used.has(note)) {
      used.add(note);
      pads.push({ id: uid(), sampleId: file.id, name: file.name, note, kind, tune: 0, volume: 0.9, pan: 0, start: 0, end: 0, fadeIn: 0.003, fadeOut: 0.01, choke: kind === 'hatClosed' || kind === 'hatOpen' ? 'hat' : null });
    } else {
      leftovers.push(file);
    }
  }
  let note = startNote;
  for (const file of leftovers) {
    while (used.has(note) && note < 127) note++;
    if (note > 127) break;
    used.add(note);
    pads.push({ id: uid(), sampleId: file.id, name: file.name, note, kind: null, tune: 0, volume: 0.9, pan: 0, start: 0, end: 0, fadeIn: 0.003, fadeOut: 0.01, choke: null });
    note++;
  }
  return pads.sort((a, b) => a.note - b.note);
}

/** 可复现的伪随机：同一个种子永远产生同一结果。 */
export function seededRandom(seed) {
  let state = (Number(seed) || 1) | 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * DJ 式重排：把切片按顺序铺成一段 Pattern。
 * mode: 'original' | 'shuffle' | 'rhythm'（保留节奏型只换切片）
 * 返回 [{start, duration, note}]，拍为单位。
 */
export function arrangeSlices(slices, { baseNote = 60, bpm = 120, mode = 'original', seed = 1, density = 1, repeatChance = 0.15, stepsPerSlice = 1 } = {}) {
  if (!slices.length) return [];
  const random = seededRandom(seed);
  const stepBeats = 1 / Math.max(0.25, stepsPerSlice);
  const slots = Math.max(1, Math.round((slices.length * stepBeats) / stepBeats * density));
  const order = slices.map((slice, index) => ({ slice, index }));

  if (mode === 'shuffle') {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } else if (mode === 'rhythm') {
    // 保留时间位置，只把切片内容打乱：索引必须跟着新切片走，否则输出完全相同
    const indexes = order.map((item) => item.index);
    for (let i = indexes.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
    }
    order.forEach((item, position) => { item.index = indexes[position]; });
  }

  // 原顺序：保留不等长切片的真实起点，避免所有切片被压成等间距
  if (mode === 'original') {
    const base = slices[0].start;
    return slices.map((slice, index) => ({
      start: +(slice.start - base).toFixed(6),
      duration: Math.max(0.01, slice.end - slice.start),
      note: baseNote + index
    }));
  }

  const notes = [];
  let beat = 0;
  for (let i = 0; i < Math.max(order.length, slots); i++) {
    const item = order[i % order.length];
    const repeats = mode !== 'original' && random() < repeatChance ? 2 : 1;
    for (let r = 0; r < repeats; r++) {
      notes.push({ start: beat, duration: stepBeats * 0.98, note: baseNote + item.index });
      beat += stepBeats;
    }
  }
  return notes;
}

/**
 * 把一次 MIDI 音符解析成可播放的采样片段。
 * 注意：音符只决定“触发哪一片／哪个鼓垫”，音高由片段的 tune 与模式决定。
 */
export function resolveSamplerHit(track, note, samples, { bpm = 120 } = {}) {
  const sampler = track?.sampler;
  if (!sampler) return null;
  const sampleFor = (key) => samples?.get(key) || null;

  if (sampler.mode === 'melodic') {
    const sample = sampleFor(sampler.sampleId);
    if (!sample) return null;
    const rootKey = Number.isInteger(sampler.rootKey) ? sampler.rootKey : 60;
    const keyRange = sampler.keyRange || { low: 0, high: 127 };
    if (note < keyRange.low || note > keyRange.high) return null;
    return {
      buffer: sample.buffer,
      offset: 0,
      end: sample.duration,
      rate: 2 ** ((note - rootKey + (sampler.tune || 0)) / 12),
      gain: 1,
      fadeIn: 0.003,
      fadeOut: 0.01,
      choke: null
    };
  }

  if (sampler.mode === 'drum') {
    // 支持音区：pad 可以有 keyHigh（SFZ 的 lokey..hikey），否则就是固定触发音
    const pad = (sampler.pads || []).find((item) => note >= item.note && note <= (item.keyHigh ?? item.note));
    if (!pad) return null;
    const sample = sampleFor(pad.sampleId);
    if (!sample) return null;
    const end = pad.end > pad.start ? pad.end : sample.duration;
    // 有根音时按音区移调（C4 与 C5 必须不同），tune 仍是额外半音
    const transpose = Number.isInteger(pad.rootKey) ? note - pad.rootKey : 0;
    return {
      buffer: sample.buffer,
      offset: pad.start,
      end: Math.min(end, sample.duration),
      rate: 2 ** ((transpose + (pad.tune || 0)) / 12),
      gain: pad.volume ?? 0.9,
      pan: pad.pan || 0,
      fadeIn: pad.fadeIn || 0,
      fadeOut: pad.fadeOut || 0,
      choke: pad.choke || null
    };
  }

  // slice 模式：音符只选择切片，音高由 tune 决定（默认不变调）
  const hit = sliceForNote(note, sampler.baseNote ?? 60, sampler.slices || []);
  if (!hit) return null;
  const sample = sampleFor(sampler.sampleId);
  if (!sample) return null;
  const { slice } = hit;
  return {
    buffer: sample.buffer,
    offset: slice.start,
    end: Math.min(slice.end, sample.duration),
    rate: 2 ** ((sampler.tune || 0) / 12),
    gain: 1,
    fadeIn: sampler.fadeIn ?? 0.002,
    fadeOut: sampler.fadeOut ?? 0.004,
    choke: null,
    sliceId: slice.id
  };
}

/** 统计工程里用到的采样 id（收集素材、缺失检查共用）。 */
export function samplerSampleIds(project) {
  const ids = new Set();
  for (const track of project.tracks || []) {
    if (track.kind !== 'sampler' || !track.sampler) continue;
    if (track.sampler.sampleId) ids.add(track.sampler.sampleId);
    for (const pad of track.sampler.pads || []) if (pad.sampleId) ids.add(pad.sampleId);
  }
  return [...ids];
}
