// 专业调音台数学引擎：IEC 60268-18 / Cubase / FL Studio 对数推子曲线、-3dB 恒定功率声像法则、中置磁吸与分贝标尺

export const MAX_CHANNEL_GAIN = 2.0; // +6.02 dB 专业推子余量
export const UNITY_GAIN = 1.0;       // 0.0 dB 单位增益

// 校准分段锚点：[归一化推子位置 0..1, 对应 dB]
// 0.0 dB 落在 76% 位置，上半行程精细覆盖 -12 dB .. +6 dB（混音最常用区间）
const TAPER_ANCHORS = [
  [0.00, -96],
  [0.09, -48],
  [0.24, -24],
  [0.42, -12],
  [0.58, -6],
  [0.76, 0],
  [1.00, 6]
];

export function dbToGain(db) {
  if (!Number.isFinite(db) || db <= -90) return 0;
  return Math.min(MAX_CHANNEL_GAIN, 10 ** (db / 20));
}

export function gainToDb(gain) {
  const g = Number(gain);
  if (!Number.isFinite(g) || g <= 0.00015) return -Infinity;
  return 20 * Math.log10(g);
}

export function formatDb(gain, { showPlus = true } = {}) {
  const db = gainToDb(gain);
  if (!Number.isFinite(db) || db <= -72) return '−∞ dB';
  if (Math.abs(db) < 0.05) return '0.0 dB';
  const sign = db > 0 ? (showPlus ? '+' : '') : '−';
  return `${sign}${Math.abs(db).toFixed(1)} dB`;
}

/** 推子归一化位置 (0..1) → 线性增益 (0..2.0)。 */
export function faderNormToGain(norm) {
  const t = Math.max(0, Math.min(1, Number(norm) || 0));
  if (t <= 0.002) return 0;
  // 0.0 dB 磁吸手感（±0.009 范围内自动锁定 1.0）
  if (Math.abs(t - 0.76) < 0.009) return 1.0;
  for (let i = 1; i < TAPER_ANCHORS.length; i++) {
    const [p0, db0] = TAPER_ANCHORS[i - 1];
    const [p1, db1] = TAPER_ANCHORS[i];
    if (t <= p1) {
      const frac = (t - p0) / (p1 - p0);
      return dbToGain(db0 + frac * (db1 - db0));
    }
  }
  return MAX_CHANNEL_GAIN;
}

/** 线性增益 (0..2.0) → 推子归一化位置 (0..1)。 */
export function gainToFaderNorm(gain) {
  const g = Math.max(0, Math.min(MAX_CHANNEL_GAIN, Number(gain) || 0));
  if (g <= 0.00015) return 0;
  const db = Math.max(-96, Math.min(6, 20 * Math.log10(g)));
  for (let i = 1; i < TAPER_ANCHORS.length; i++) {
    const [p0, db0] = TAPER_ANCHORS[i - 1];
    const [p1, db1] = TAPER_ANCHORS[i];
    if (db <= db1) {
      const frac = (db - db0) / (db1 - db0);
      return Math.max(0, Math.min(1, p0 + frac * (p1 - p0)));
    }
  }
  return 1;
}

/** 声像磁吸中置（±3.5% 内吸附至正中 C）。 */
export function snapPan(value, fine = false) {
  const clamped = Math.max(-1, Math.min(1, Number(value) || 0));
  if (!fine && Math.abs(clamped) < 0.035) return 0;
  return Number(clamped.toFixed(3));
}

export function formatPanPro(pan) {
  const v = Math.max(-1, Math.min(1, Number(pan) || 0));
  if (Math.abs(v) < 0.015) return 'C';
  return (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100);
}

/** -3 dB 恒定功率声像法则（正弦/余弦等响度平移）。 */
export function constantPowerPanGains(pan) {
  const p = Math.max(-1, Math.min(1, Number(pan) || 0));
  const angle = ((p + 1) * Math.PI) / 4;
  return { left: Math.cos(angle), right: Math.sin(angle) };
}

/** 调音台推子旁刻度尺（百分比位置与精确 dB 完全一致）。 */
export const FADER_TICKS = Object.freeze([
  { label: '+6', db: 6, pos: 100 },
  { label: '0', db: 0, pos: 76, unity: true },
  { label: '−6', db: -6, pos: 58 },
  { label: '−12', db: -12, pos: 42 },
  { label: '−24', db: -24, pos: 24 },
  { label: '−48', db: -48, pos: 9 },
  { label: '−∞', db: -96, pos: 0 }
]);
