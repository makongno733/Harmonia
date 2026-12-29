// HARMONIA Pro Sampler & EDM Slicer 核心引擎（纯函数 + DSP 缓冲工具）
// 支持：下载采样精准裁切（Trim IN/OUT + 淡入淡出 + 零交叉吸附 + 倒放 + 归一化）、
// 多段切片分割（瞬态检测 / 等分切片 / 网格切片 / 自由刀片切分）、
// 16 打击垫切片重排、以及 6 大电音随机切片/Glitch 故障重排生成器。

export const MIN_SLICE_SECONDS = 0.02;

export const EDM_CHOP_STYLES = Object.freeze([
  { id: 'future-bass', name: 'Future Bass 切分', desc: '跳跃三连/附点切分与升八度人声切片律动' },
  { id: 'breakbeat', name: 'Breakbeat 碎拍', desc: 'DnB / Jungle 经典鼓碎拍切片重组与军鼓滚击' },
  { id: 'glitch-stutter', name: 'Glitch 故障卡顿', desc: '1/32 极速卡顿重复、随机切片跳跃与倒放感' },
  { id: 'vocal-chop', name: 'Vocal Chop 旋律', desc: 'EDM 电音人声钩子切分与半音/五度错位' },
  { id: 'trap-roll', name: 'Trap 1/32 滚奏', desc: '低频重击配 1/16 与 1/32 疾速颗粒滚奏' },
  { id: 'chaos-random', name: '电音混沌随机', desc: '全随机切片打散、不规则密度与高能电音变奏' }
]);

const uid = () => globalThis.crypto?.randomUUID?.() ?? `s${Math.random().toString(36).slice(2, 10)}`;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 零交叉吸附：在 ±windowSec 内找最接近 0 电平的过零点，彻底消除切片爆音 Click */
export function snapZeroCrossing(samples, sampleRate, seconds, windowSec = 0.008) {
  if (!samples?.length || !sampleRate) return seconds;
  const center = Math.round(clamp(seconds, 0, samples.length / sampleRate) * sampleRate);
  const rad = Math.max(8, Math.round(windowSec * sampleRate));
  const lo = Math.max(1, center - rad);
  const hi = Math.min(samples.length - 1, center + rad);
  let bestIdx = center;
  let bestDist = Infinity;
  for (let i = lo; i <= hi; i++) {
    const a = samples[i - 1], b = samples[i];
    if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) {
      const d = Math.abs(i - center);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    }
  }
  return +(bestIdx / sampleRate).toFixed(6);
}

/** 把边界点整理成互不重叠、按时间排序的切片（支持保留已有切片的参数元数据）。 */
export function normalizeSlices(bounds, duration, { minStart = 0, maxEnd = duration, existing = [] } = {}) {
  const lo = clamp(minStart, 0, duration);
  const hi = clamp(maxEnd ?? duration, lo, duration);
  if (hi - lo < MIN_SLICE_SECONDS) return [];
  const points = [...new Set(bounds.map((value) => clamp(value, lo, hi)))].sort((a, b) => a - b);
  if (!points.length || points[0] > lo + 1e-6) points.unshift(lo);
  if (points[points.length - 1] < hi - 1e-6) points.push(hi);
  const slices = [];
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i];
    const end = points[i + 1];
    if (end - start < MIN_SLICE_SECONDS) continue;
    const prev = existing.find((s) => Math.abs(s.start - start) < 0.025);
    slices.push({
      id: prev?.id || uid(),
      start: +start.toFixed(6),
      end: +end.toFixed(6),
      gain: prev?.gain ?? 1,
      pitch: prev?.pitch ?? 0,
      pan: prev?.pan ?? 0,
      reverse: Boolean(prev?.reverse),
      choke: prev?.choke ?? 'cut'
    });
  }
  return slices;
}

/** 等分切片（指定片数 4/8/16/32，在选定裁切区间内等分） */
export function equalSlices(duration, count = 8, { trimStart = 0, trimEnd = duration, samples = null, sampleRate = 44100, zeroCross = false } = {}) {
  const lo = clamp(trimStart || 0, 0, duration);
  const hi = clamp((trimEnd > lo ? trimEnd : duration), lo, duration);
  const n = clamp(Math.round(count) || 8, 1, 64);
  const bounds = Array.from({ length: n + 1 }, (_, i) => {
    const raw = lo + ((hi - lo) * i) / n;
    return zeroCross && samples && i > 0 && i < n ? snapZeroCrossing(samples, sampleRate, raw) : raw;
  });
  return normalizeSlices(bounds, duration, { minStart: lo, maxEnd: hi });
}

/** 在指定时间点将所在切片一分为二 */
export function splitSliceAt(slices, seconds, duration, { samples = null, sampleRate = 44100, zeroCross = false } = {}) {
  const pt = zeroCross && samples ? snapZeroCrossing(samples, sampleRate, seconds) : seconds;
  const bounds = [];
  for (const s of slices || []) { bounds.push(s.start, s.end); }
  bounds.push(pt);
  const minStart = slices?.length ? Math.min(...slices.map((s) => s.start)) : 0;
  const maxEnd = slices?.length ? Math.max(...slices.map((s) => s.end)) : duration;
  return normalizeSlices(bounds, duration, { minStart, maxEnd, existing: slices || [] });
}

/** 将所有切片收缩裁剪至 [trimStart, trimEnd] 范围 */
export function trimSlicesToRange(slices, trimStart, trimEnd, duration) {
  const lo = clamp(trimStart || 0, 0, duration);
  const hi = clamp((trimEnd > lo ? trimEnd : duration), lo, duration);
  const bounds = [lo, hi];
  for (const s of slices || []) {
    if (s.start > lo + MIN_SLICE_SECONDS && s.start < hi - MIN_SLICE_SECONDS) bounds.push(s.start);
    if (s.end > lo + MIN_SLICE_SECONDS && s.end < hi - MIN_SLICE_SECONDS) bounds.push(s.end);
  }
  return normalizeSlices(bounds, duration, { minStart: lo, maxEnd: hi, existing: slices || [] });
}

/** 等分切片（按节拍网格）。division 以拍为单位，例如 1 = 每拍一片。 */
export function gridSlices(duration, bpm, division = 1, { trimStart = 0, trimEnd = duration } = {}) {
  const lo = clamp(trimStart || 0, 0, duration);
  const hi = clamp((trimEnd > lo ? trimEnd : duration), lo, duration);
  const span = Math.max(MIN_SLICE_SECONDS, hi - lo);
  const beats = Math.max(1, (span * bpm) / 60);
  const count = Math.max(1, Math.round(beats / division));
  return normalizeSlices(Array.from({ length: count + 1 }, (_, i) => lo + (i * span) / count), duration, { minStart: lo, maxEnd: hi });
}

/**
 * 按瞬态／起音自动切片。用短时能量包络的上升沿判断起点；
 * 支持只在 [trimStart, trimEnd] 选区内检测，并可选零交叉吸附。
 */
export function autoSlices(samples, sampleRate, { sensitivity = 0.5, minLength = 0.05, trimStart = 0, trimEnd = null, zeroCross = false } = {}) {
  const duration = samples.length / sampleRate;
  const lo = clamp(trimStart || 0, 0, duration);
  const hi = clamp((trimEnd && trimEnd > lo ? trimEnd : duration), lo, duration);
  const hop = Math.max(64, Math.round(sampleRate * 0.01));
  const startFrame = Math.floor((lo * sampleRate) / hop);
  const endFrame = Math.min(Math.floor(samples.length / hop), Math.ceil((hi * sampleRate) / hop));
  const frames = Math.max(0, endFrame - startFrame);
  if (frames < 2) return normalizeSlices([lo, hi], duration, { minStart: lo, maxEnd: hi });

  const energy = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = (startFrame + f) * hop;
    for (let i = 0; i < hop; i++) {
      const value = samples[start + i] || 0;
      sum += value * value;
    }
    energy[f] = Math.sqrt(sum / hop);
  }
  const globalMax = energy.reduce((max, value) => Math.max(max, value), 1e-6);
  const floor = globalMax * (0.05 + 0.15 * (1 - sensitivity));
  const rise = 1.25 + 1.5 * (1 - sensitivity);
  const bounds = [lo];
  const minFrames = Math.max(1, Math.round(minLength / (hop / sampleRate)));
  let lastOnset = 0;
  for (let f = 1; f < frames; f++) {
    const prev = energy[f - 1];
    const current = energy[f];
    const jumped = current > floor && (prev <= 1e-6 || current / prev >= rise);
    if (jumped && f - lastOnset >= minFrames) {
      let sec = ((startFrame + f) * hop) / sampleRate;
      if (zeroCross) sec = snapZeroCrossing(samples, sampleRate, sec);
      bounds.push(sec);
      lastOnset = f;
    }
  }
  bounds.push(hi);
  return normalizeSlices(bounds, duration, { minStart: lo, maxEnd: hi });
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

export function classifyDrumName(name) {
  const text = String(name || '');
  if (/(hat|镲)[ _-]*(open)|(open)[ _-]*(hat|镲)|ohh/i.test(text)) return 'hatOpen';
  for (const [kind, rule] of DRUM_RULES) {
    if (kind === 'hatClosed' && /open|开/i.test(text)) continue;
    if (rule.test(text)) return kind;
  }
  return null;
}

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

export function seededRandom(seed) {
  let state = (Number(seed) || 1) | 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

/** DJ 式重排：把切片按顺序铺成一段 Pattern。 */
export function arrangeSlices(slices, { baseNote = 60, bpm = null, mode = 'original', seed = 1, density = 1, repeatChance = 0.15, stepsPerSlice = 1 } = {}) {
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
    const indexes = order.map((item) => item.index);
    for (let i = indexes.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
    }
    order.forEach((item, position) => { item.index = indexes[position]; });
  }

  if (mode === 'original') {
    const base = slices[0].start;
    const beatsPerSec = Number.isFinite(Number(bpm)) && Number(bpm) > 0 ? Number(bpm) / 60 : 1;
    return slices.map((slice, index) => ({
      start: +((slice.start - base) * beatsPerSec).toFixed(6),
      duration: Math.max(0.01, +((slice.end - slice.start) * beatsPerSec).toFixed(6)),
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
 * ⚡ Pro EDM / Glitch / Vocal Chop 随机切片音序生成器
 * 支持 6 种电音切片引擎，可控制小节数、故障卡顿率、随机种子，直接输出可写入 Pattern 的 MIDI 音符。
 */
export function generateEdmChopPattern(slices, {
  baseNote = 60,
  style = 'future-bass',
  bars = 2,
  seed = 1,
  glitchAmount = 0.35
} = {}) {
  if (!slices?.length) return [];
  const rand = seededRandom(seed);
  const totalBeats = clamp(Math.round(bars) || 2, 1, 8) * 4;
  const count = slices.length;
  const pickIdx = (bias = null) => {
    if (bias !== null && rand() < 0.65) return ((bias % count) + count) % count;
    return Math.floor(rand() * count);
  };

  // 为每条电音风格设计真实感节奏网格模板（4 拍循环，偏移 + 时值 + 力度）
  const templates = {
    'future-bass': [
      [0.00, 0.72, 0.94], [0.75, 0.72, 0.84], [1.50, 0.48, 0.88],
      [2.00, 0.48, 0.90], [2.50, 0.72, 0.82], [3.25, 0.48, 0.86], [3.75, 0.24, 0.78]
    ],
    'breakbeat': [
      [0.00, 0.48, 0.96], [0.50, 0.48, 0.76], [1.00, 0.48, 0.92], [1.50, 0.24, 0.74], [1.75, 0.24, 0.82],
      [2.25, 0.48, 0.86], [2.75, 0.24, 0.78], [3.00, 0.48, 0.94], [3.50, 0.24, 0.80], [3.75, 0.24, 0.88]
    ],
    'vocal-chop': [
      [0.00, 0.72, 0.92], [0.75, 0.48, 0.84], [1.25, 0.24, 0.76], [1.50, 0.48, 0.90],
      [2.25, 0.48, 0.86], [2.75, 0.72, 0.92], [3.50, 0.48, 0.82]
    ],
    'glitch-stutter': [
      [0.00, 0.24, 0.94], [0.25, 0.24, 0.82], [0.50, 0.48, 0.88], [1.00, 0.24, 0.90],
      [1.25, 0.12, 0.78], [1.375, 0.12, 0.84], [1.50, 0.48, 0.92],
      [2.00, 0.48, 0.86], [2.50, 0.24, 0.80], [2.75, 0.24, 0.88],
      [3.00, 0.24, 0.94], [3.25, 0.12, 0.80], [3.375, 0.12, 0.84], [3.50, 0.12, 0.88], [3.625, 0.35, 0.92]
    ],
    'trap-roll': [
      [0.00, 0.95, 0.96], [1.00, 0.48, 0.86], [1.50, 0.24, 0.80], [1.75, 0.24, 0.84],
      [2.00, 0.72, 0.94], [2.75, 0.24, 0.82],
      [3.00, 0.24, 0.86], [3.25, 0.12, 0.78], [3.375, 0.12, 0.82], [3.50, 0.12, 0.86], [3.625, 0.12, 0.90], [3.75, 0.24, 0.96]
    ],
    'chaos-random': null
  };

  // 构建 4-6 个核心锚点切片，让电音切片既有记忆点又有随机变化
  const motif = Array.from({ length: 6 }, () => Math.floor(rand() * count));
  const notes = [];

  for (let bar = 0; bar < totalBeats / 4; bar++) {
    const b0 = bar * 4;
    if (style === 'chaos-random') {
      let t = 0;
      while (t < 3.95) {
        const step = rand() < glitchAmount * 0.65 ? 0.125 : rand() < 0.5 ? 0.25 : 0.5;
        const dur = Math.min(step * 0.95, 4 - t - 0.01);
        if (rand() > 0.16) {
          notes.push({
            start: +(b0 + t).toFixed(4),
            duration: +Math.max(0.06, dur).toFixed(4),
            pitch: baseNote + pickIdx(null),
            velocity: +(0.68 + rand() * 0.30).toFixed(3)
          });
        }
        t += step;
      }
      continue;
    }

    const pat = templates[style] || templates['future-bass'];
    pat.forEach(([off, dur, vel], idx) => {
      const start = b0 + off;
      if (start >= totalBeats - 0.04) return;
      // 前半小节保持主旋律动机，后半小节/末小节增加随机翻转与 Glitch 1/32 鬼畜卡顿！
      const isFillZone = bar === (totalBeats / 4) - 1 && off >= 2.75;
      const sliceIdx = (isFillZone || rand() < glitchAmount * 0.55)
        ? pickIdx(null)
        : motif[idx % motif.length];

      // 故障卡顿触发：把一拍切成 2~4 枚 1/32 极速连击！
      if ((isFillZone || rand() < glitchAmount * 0.45) && dur >= 0.24) {
        const subCount = dur >= 0.48 ? 4 : 2;
        const subDur = dur / subCount;
        for (let k = 0; k < subCount; k++) {
          notes.push({
            start: +(start + k * subDur).toFixed(4),
            duration: +Math.max(0.05, subDur * 0.92).toFixed(4),
            pitch: baseNote + sliceIdx,
            velocity: +clamp(vel * (0.76 + (k / subCount) * 0.26), 0.5, 1).toFixed(3)
          });
        }
      } else {
        notes.push({
          start: +start.toFixed(4),
          duration: +Math.min(dur, totalBeats - start - 0.01).toFixed(4),
          pitch: baseNote + sliceIdx,
          velocity: +clamp(vel + (rand() - 0.5) * 0.08, 0.5, 1).toFixed(3)
        });
      }
    });
  }
  return notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

/** 生成反转后的 AudioBuffer（供采样器倒放模式 / 单片倒放使用） */
export function createReversedBuffer(ctx, buffer) {
  if (!ctx || !buffer) return null;
  const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0, n = src.length; i < n; i++) dst[i] = src[n - 1 - i];
  }
  return out;
}

/** 峰值归一化至 -0.5 dBFS（供下载采样一键提亮响度使用） */
export function normalizeAudioBuffer(ctx, buffer, targetPeak = 0.94) {
  if (!ctx || !buffer) return buffer;
  let peak = 1e-6;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    for (let i = 0; i < src.length; i++) {
      const a = Math.abs(src[i]);
      if (a > peak) peak = a;
    }
  }
  const scale = targetPeak / peak;
  const out = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const src = buffer.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0; i < src.length; i++) dst[i] = clamp(src[i] * scale, -1, 1);
  }
  return out;
}

/** 现场合成高质量内置电音采样素材（无需外部文件即可直接体验剪裁、切片与电音随机） */
export function buildSyntheticEdmSample(ctx, kind = 'breakbeat', bpm = 128) {
  const sr = ctx.sampleRate || 44100;
  const beats = 8; // 2 小节循环
  const dur = (beats * 60) / clamp(bpm || 128, 60, 200);
  const len = Math.ceil(sr * dur);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);
  const spb = 60 / clamp(bpm || 128, 60, 200);

  if (kind === 'breakbeat') {
    const hits = [
      [0.0, 'k', 1.0], [0.5, 'h', 0.45], [1.0, 's', 0.92], [1.5, 'h', 0.55], [1.75, 'k', 0.72],
      [2.0, 'h', 0.45], [2.5, 'k', 0.90], [3.0, 's', 0.96], [3.5, 'h', 0.60], [3.75, 's', 0.52],
      [4.0, 'k', 1.0], [4.5, 'h', 0.48], [5.0, 's', 0.92], [5.5, 'k', 0.78], [5.75, 'h', 0.50],
      [6.25, 'k', 0.85], [6.5, 'h', 0.55], [7.0, 's', 0.98], [7.5, 's', 0.72], [7.75, 's', 0.86]
    ];
    let rng = 1337;
    const noise = () => { rng = (Math.imul(rng, 1664525) + 1013904223) | 0; return (rng >>> 0) / 2147483648 - 1; };
    for (const [b, type, v] of hits) {
      const i0 = Math.floor(b * spb * sr);
      const span = Math.floor((type === 'k' ? 0.28 : type === 's' ? 0.22 : 0.08) * sr);
      for (let i = 0; i < span && i0 + i < len; i++) {
        const t = i / sr;
        let s = 0;
        if (type === 'k') {
          const f = 48 + 135 * Math.exp(-t * 36);
          s = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 14) * v;
        } else if (type === 's') {
          s = (Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 28) * 0.55 + noise() * Math.exp(-t * 18) * 0.65) * v;
        } else {
          s = noise() * Math.exp(-t * 48) * 0.42 * v;
        }
        L[i0 + i] += s;
        R[i0 + i] += s * (type === 'h' ? 0.82 : 1);
      }
    }
  } else {
    // Future Bass Supersaw Chord / Vocal Formant Chop
    const chords = [
      [0, 2, [57, 60, 64, 67, 71]],
      [2, 2, [53, 57, 60, 64, 69]],
      [4, 2, [55, 59, 62, 67, 71]],
      [6, 2, [52, 55, 59, 64, 67]]
    ];
    const isVocal = kind === 'vocal-chop';
    for (const [b, blen, notes] of chords) {
      const i0 = Math.floor(b * spb * sr);
      const span = Math.floor(blen * spb * sr);
      for (let i = 0; i < span && i0 + i < len; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.015) * Math.exp(-t * (isVocal ? 2.4 : 1.7));
        let sl = 0, srVal = 0;
        for (let n = 0; n < notes.length; n++) {
          const f = 440 * 2 ** ((notes[n] - 69) / 12);
          const w1 = isVocal ? Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(4 * Math.PI * f * t) + 0.25 * Math.sin(6 * Math.PI * f * t)
            : ((((t * f) % 1) * 2 - 1) * 0.6 + (((t * f * 1.006) % 1) * 2 - 1) * 0.4);
          const w2 = isVocal ? Math.sin(2 * Math.PI * f * 1.003 * t) + 0.4 * Math.sin(4 * Math.PI * f * t)
            : ((((t * f * 0.994) % 1) * 2 - 1) * 0.6 + (((t * f * 1.004) % 1) * 2 - 1) * 0.4);
          sl += w1; srVal += w2;
        }
        L[i0 + i] += (sl / notes.length) * env * 0.65;
        R[i0 + i] += (srVal / notes.length) * env * 0.65;
      }
    }
  }
  // 软限幅防削波
  for (let i = 0; i < len; i++) {
    L[i] = Math.tanh(L[i] * 1.1);
    R[i] = Math.tanh(R[i] * 1.1);
  }
  return { buffer: buf, duration: dur, name: kind === 'breakbeat' ? '内置电音 Breakbeat' : kind === 'vocal-chop' ? '内置人声和声切片' : '内置 Future Bass 和弦' };
}

/**
 * 把一次 MIDI 音符解析成可播放的采样片段。
 * 支持：Trim IN/OUT、单片独立音高/增益/声像/倒放/切断、以及全局低通滤波器。
 */
export function resolveSamplerHit(track, note, samples, { bpm = 120 } = {}) {
  const sampler = track?.sampler;
  if (!sampler) return null;
  const sampleFor = (key) => samples?.get(key) || null;
  const filterCutoff = Number.isFinite(sampler.filterCutoff) ? sampler.filterCutoff : 18000;
  const filterQ = Number.isFinite(sampler.filterQ) ? sampler.filterQ : 1.0;

  if (sampler.mode === 'melodic') {
    const sample = sampleFor(sampler.sampleId);
    if (!sample) return null;
    const rootKey = Number.isInteger(sampler.rootKey) ? sampler.rootKey : 60;
    const keyRange = sampler.keyRange || { low: 0, high: 127 };
    if (note < keyRange.low || note > keyRange.high) return null;
    const tStart = clamp(sampler.trimStart || 0, 0, sample.duration);
    const tEnd = sampler.trimEnd > tStart ? Math.min(sampler.trimEnd, sample.duration) : sample.duration;
    return {
      buffer: sample.buffer,
      offset: tStart,
      end: tEnd,
      rate: 2 ** ((note - rootKey + (sampler.tune || 0)) / 12),
      gain: 1,
      pan: 0,
      reverse: Boolean(sampler.reverse),
      fadeIn: sampler.fadeIn ?? 0.003,
      fadeOut: sampler.fadeOut ?? 0.01,
      filterCutoff,
      filterQ,
      choke: null
    };
  }

  if (sampler.mode === 'drum') {
    const pad = (sampler.pads || []).find((item) => note >= item.note && note <= (item.keyHigh ?? item.note));
    if (!pad) return null;
    const sample = sampleFor(pad.sampleId);
    if (!sample) return null;
    const end = pad.end > pad.start ? pad.end : sample.duration;
    const transpose = Number.isInteger(pad.rootKey) ? note - pad.rootKey : 0;
    return {
      buffer: sample.buffer,
      offset: pad.start,
      end: Math.min(end, sample.duration),
      rate: 2 ** ((transpose + (pad.tune || 0)) / 12),
      gain: pad.volume ?? 0.9,
      pan: pad.pan || 0,
      reverse: Boolean(pad.reverse),
      fadeIn: pad.fadeIn || 0,
      fadeOut: pad.fadeOut || 0,
      filterCutoff,
      filterQ,
      choke: pad.choke || null
    };
  }

  // slice 模式：音符选择切片，单片独立音高/增益/声像/倒放/切断均生效
  const hit = sliceForNote(note, sampler.baseNote ?? 60, sampler.slices || []);
  if (!hit) return null;
  const sample = sampleFor(sampler.sampleId);
  if (!sample) return null;
  const { slice } = hit;
  return {
    buffer: sample.buffer,
    offset: slice.start,
    end: Math.min(slice.end, sample.duration),
    rate: 2 ** (((sampler.tune || 0) + (slice.pitch || 0)) / 12),
    gain: slice.gain ?? 1,
    pan: slice.pan || 0,
    reverse: Boolean(slice.reverse) !== Boolean(sampler.reverse),
    fadeIn: sampler.fadeIn ?? 0.002,
    fadeOut: sampler.fadeOut ?? 0.004,
    filterCutoff,
    filterQ,
    choke: slice.choke || null,
    sliceId: slice.id
  };
}

export function samplerSampleIds(project) {
  const ids = new Set();
  for (const track of project.tracks || []) {
    if (track.kind !== 'sampler' || !track.sampler) continue;
    if (track.sampler.sampleId) ids.add(track.sampler.sampleId);
    for (const pad of track.sampler.pads || []) if (pad.sampleId) ids.add(pad.sampleId);
  }
  return [...ids];
}
