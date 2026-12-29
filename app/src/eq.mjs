// 多段参数均衡器：频段定义、校验与频响曲线计算。
// 曲线用双二阶滤波器的解析幅度响应计算，和实际 DSP（BiquadFilterNode）使用同一组参数，
// 所以画出来的曲线就是听到的响应。

export const EQ_TYPES = Object.freeze({
  bell: { name: '峰值', en: 'Bell', hasGain: true },
  lowcut: { name: '低切', en: 'Low Cut', hasGain: false },
  highcut: { name: '高切', en: 'High Cut', hasGain: false },
  lowshelf: { name: '低架', en: 'Low Shelf', hasGain: true },
  highshelf: { name: '高架', en: 'High Shelf', hasGain: true },
  notch: { name: '陷波', en: 'Notch', hasGain: false }
});

export const EQ_LIMITS = Object.freeze({
  freq: [20, 20000],
  gain: [-24, 24],
  q: [0.1, 18]
});

export const EQ_MAX_BANDS = 8;
export const EQ_MIN_FREQ = 20;
export const EQ_MAX_FREQ = 20000;

const uid = () => globalThis.crypto?.randomUUID?.() ?? `b${Math.random().toString(36).slice(2, 9)}`;

export function clampEqValue(key, value) {
  const limits = EQ_LIMITS[key];
  if (!limits || !Number.isFinite(value)) return null;
  return Math.max(limits[0], Math.min(limits[1], value));
}

export function normalizeBands(bands) {
  if (!Array.isArray(bands)) return [];
  return bands.slice(0, EQ_MAX_BANDS).map((band) => ({
    id: typeof band?.id === 'string' && band.id ? band.id : uid(),
    type: EQ_TYPES[band?.type] ? band.type : 'bell',
    freq: clampEqValue('freq', Number(band?.freq)) ?? 1000,
    gain: clampEqValue('gain', Number(band?.gain)) ?? 0,
    q: clampEqValue('q', Number(band?.q)) ?? 1,
    enabled: band?.enabled !== false
  }));
}

export function makeBand(type = 'bell', freq = 1000, gain = 0, q = 1) {
  return { id: uid(), type: EQ_TYPES[type] ? type : 'bell', freq, gain, q, enabled: true };
}

// 对数频率轴：x 是 0..1 的比例
export function xToFrequency(x) {
  return EQ_MIN_FREQ * (EQ_MAX_FREQ / EQ_MIN_FREQ) ** Math.max(0, Math.min(1, x));
}

export function frequencyToX(freq) {
  const clamped = Math.max(EQ_MIN_FREQ, Math.min(EQ_MAX_FREQ, freq));
  return Math.log(clamped / EQ_MIN_FREQ) / Math.log(EQ_MAX_FREQ / EQ_MIN_FREQ);
}

// —— 双二阶幅度响应（RBJ cookbook 公式） ——

function bellResponse(freq, sampleRate, center, gainDb, q) {
  const A = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * center) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const b0 = 1 + alpha * A, b1 = -2 * Math.cos(w0), b2 = 1 - alpha * A;
  const a0 = 1 + alpha / A, a1 = -2 * Math.cos(w0), a2 = 1 - alpha / A;
  return biquadMagnitude(freq, sampleRate, [b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0]);
}

function shelfResponse(freq, sampleRate, corner, gainDb, _q, low) {
  const A = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * corner) / sampleRate;
  // W3C Web Audio lowshelf/highshelf 固定斜率 S=1（等效 Q = 1/sqrt(2)），曲线公式与实际听感严格一致
  const alpha = Math.sin(w0) * Math.SQRT1_2;
  const cos = Math.cos(w0);
  const sq = 2 * Math.sqrt(A) * alpha;
  let b0, b1, b2, a0, a1, a2;
  if (low) {
    b0 = A * (A + 1 - (A - 1) * cos + sq);
    b1 = 2 * A * (A - 1 - (A + 1) * cos);
    b2 = A * (A + 1 - (A - 1) * cos - sq);
    a0 = A + 1 + (A - 1) * cos + sq;
    a1 = -2 * (A - 1 + (A + 1) * cos);
    a2 = A + 1 + (A - 1) * cos - sq;
  } else {
    b0 = A * (A + 1 + (A - 1) * cos + sq);
    b1 = -2 * A * (A - 1 + (A + 1) * cos);
    b2 = A * (A + 1 + (A - 1) * cos - sq);
    a0 = A + 1 - (A - 1) * cos + sq;
    a1 = 2 * (A - 1 - (A + 1) * cos);
    a2 = A + 1 - (A - 1) * cos - sq;
  }
  return biquadMagnitude(freq, sampleRate, [b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0]);
}

function cutResponse(freq, sampleRate, corner, q, highPass) {
  const w0 = (2 * Math.PI * corner) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  let b0, b1, b2, a0, a1, a2;
  if (highPass) {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
  } else {
    b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
  }
  a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  return biquadMagnitude(freq, sampleRate, [b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0]);
}

function notchResponse(freq, sampleRate, center, q) {
  const w0 = (2 * Math.PI * center) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  return biquadMagnitude(freq, sampleRate, [1 / a0, (-2 * cos) / a0, 1 / a0], [1, (-2 * cos) / a0, (1 - alpha) / a0]);
}

function biquadMagnitude(freq, sampleRate, b, a) {
  const w = (2 * Math.PI * freq) / sampleRate;
  const cos1 = Math.cos(w), cos2 = Math.cos(2 * w);
  const sin1 = Math.sin(w), sin2 = Math.sin(2 * w);
  const numerator = Math.hypot(b[0] + b[1] * cos1 + b[2] * cos2, b[1] * sin1 + b[2] * sin2);
  const denominator = Math.hypot(a[0] + a[1] * cos1 + a[2] * cos2, a[1] * sin1 + a[2] * sin2);
  return numerator / (denominator || 1e-9);
}

/** 单段在给定频率的增益（dB）。 */
export function bandGainAt(band, freq, sampleRate) {
  if (!band.enabled) return 1;
  switch (band.type) {
    case 'bell': return bellResponse(freq, sampleRate, band.freq, band.gain, band.q);
    case 'lowshelf': return shelfResponse(freq, sampleRate, band.freq, band.gain, band.q, true);
    case 'highshelf': return shelfResponse(freq, sampleRate, band.freq, band.gain, band.q, false);
    // lowcut = 高通（衰减低频）；highcut = 低通（衰减高频）
    case 'lowcut': return cutResponse(freq, sampleRate, band.freq, band.q, true);
    case 'highcut': return cutResponse(freq, sampleRate, band.freq, band.q, false);
    case 'notch': return notchResponse(freq, sampleRate, band.freq, band.q);
    default: return 1;
  }
}

/** 整条链在给定频率的合成增益（线性）。 */
export function responseAt(bands, freq, sampleRate) {
  return bands.reduce((total, band) => total * bandGainAt(band, freq, sampleRate), 1);
}

function bandCoeffs(band, sampleRate) {
  if (!band || !band.enabled) return null;
  const w0 = (2 * Math.PI * band.freq) / sampleRate;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.1, band.q));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  switch (band.type) {
    case 'bell': {
      const A = 10 ** (band.gain / 40);
      b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
      break;
    }
    case 'lowshelf':
    case 'highshelf': {
      const A = 10 ** (band.gain / 40);
      const shelfAlpha = sin * Math.SQRT1_2;
      const sq = 2 * Math.sqrt(A) * shelfAlpha;
      if (band.type === 'lowshelf') {
        b0 = A * (A + 1 - (A - 1) * cos + sq);
        b1 = 2 * A * (A - 1 - (A + 1) * cos);
        b2 = A * (A + 1 - (A - 1) * cos - sq);
        a0 = A + 1 + (A - 1) * cos + sq;
        a1 = -2 * (A - 1 + (A + 1) * cos);
        a2 = A + 1 + (A - 1) * cos - sq;
      } else {
        b0 = A * (A + 1 + (A - 1) * cos + sq);
        b1 = -2 * A * (A - 1 + (A + 1) * cos);
        b2 = A * (A + 1 + (A - 1) * cos - sq);
        a0 = A + 1 - (A - 1) * cos + sq;
        a1 = 2 * (A - 1 - (A + 1) * cos);
        a2 = A + 1 - (A - 1) * cos - sq;
      }
      break;
    }
    case 'lowcut':
      b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case 'highcut':
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    case 'notch':
      b0 = 1; b1 = -2 * cos; b2 = 1;
      a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
      break;
    default:
      return null;
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

function fastMag(c, cos1, sin1, cos2, sin2) {
  const num = Math.hypot(c.b0 + c.b1 * cos1 + c.b2 * cos2, c.b1 * sin1 + c.b2 * sin2);
  const den = Math.hypot(1 + c.a1 * cos1 + c.a2 * cos2, c.a1 * sin1 + c.a2 * sin2);
  return num / (den || 1e-9);
}

/** 生成画曲线用的点：{x:0..1, freq, db}。预计算每段系数，拖拽 60fps 无卡顿。 */
export function curvePoints(bands, { sampleRate = 44100, points = 220 } = {}) {
  const coeffs = [];
  for (const band of bands) {
    const c = bandCoeffs(band, sampleRate);
    if (c) coeffs.push(c);
  }
  const output = new Array(points);
  const twoPiOverSr = (2 * Math.PI) / sampleRate;
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    const freq = xToFrequency(x);
    let gain = 1;
    if (coeffs.length) {
      const w = freq * twoPiOverSr;
      const cos1 = Math.cos(w), sin1 = Math.sin(w);
      const cos2 = 2 * cos1 * cos1 - 1, sin2 = 2 * sin1 * cos1;
      for (let j = 0; j < coeffs.length; j++) {
        gain *= fastMag(coeffs[j], cos1, sin1, cos2, sin2);
      }
    }
    output[i] = { x, freq, db: 20 * Math.log10(Math.max(1e-6, gain)) };
  }
  return output;
}

/** 单段曲线点（用于 Pro-Q 风格单频段高亮填充）。 */
export function bandCurvePoints(band, { sampleRate = 44100, points = 160 } = {}) {
  const c = bandCoeffs(band, sampleRate);
  const output = new Array(points);
  const twoPiOverSr = (2 * Math.PI) / sampleRate;
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    const freq = xToFrequency(x);
    let gain = 1;
    if (c) {
      const w = freq * twoPiOverSr;
      const cos1 = Math.cos(w), sin1 = Math.sin(w);
      gain = fastMag(c, cos1, sin1, 2 * cos1 * cos1 - 1, 2 * sin1 * cos1);
    }
    output[i] = { x, freq, db: 20 * Math.log10(Math.max(1e-6, gain)) };
  }
  return output;
}

export const EQ_PRESETS = Object.freeze({
  flat: { name: '平直', bands: [] },
  vocal: { name: '人声', bands: [
    { type: 'lowcut', freq: 90, gain: 0, q: 0.7 },
    { type: 'bell', freq: 320, gain: -2.5, q: 1.1 },
    { type: 'bell', freq: 3200, gain: 2.5, q: 1.2 },
    { type: 'highshelf', freq: 10500, gain: 2.2, q: 0.7 }
  ] },
  warm: { name: '温暖低频', bands: [
    { type: 'lowshelf', freq: 140, gain: 3.2, q: 0.7 },
    { type: 'bell', freq: 420, gain: -1.8, q: 1.2 },
    { type: 'highshelf', freq: 8500, gain: -1.2, q: 0.7 }
  ] },
  air: { name: '空气提亮', bands: [
    { type: 'lowcut', freq: 75, gain: 0, q: 0.7 },
    { type: 'bell', freq: 3800, gain: 2.2, q: 1.0 },
    { type: 'highshelf', freq: 11000, gain: 4.0, q: 0.7 }
  ] },
  deMud: { name: '去闷浑', bands: [
    { type: 'lowcut', freq: 80, gain: 0, q: 0.7 },
    { type: 'bell', freq: 260, gain: -3.8, q: 1.4 },
    { type: 'bell', freq: 2400, gain: 1.8, q: 1.1 }
  ] },
  piano: { name: '钢琴', bands: [
    { type: 'lowshelf', freq: 180, gain: 1.5, q: 0.7 },
    { type: 'bell', freq: 900, gain: -1.5, q: 1 },
    { type: 'highshelf', freq: 7000, gain: 1.5, q: 0.7 }
  ] },
  drums: { name: '鼓组', bands: [
    { type: 'bell', freq: 60, gain: 3, q: 0.9 },
    { type: 'bell', freq: 380, gain: -2, q: 1.2 },
    { type: 'highshelf', freq: 6000, gain: 2, q: 0.7 }
  ] }
});

export function presetBands(id) {
  const preset = EQ_PRESETS[id] || EQ_PRESETS.flat;
  return normalizeBands(preset.bands.map((band) => ({ ...band, id: undefined, enabled: true })));
}
