// 调式（音阶）定义。主音与调式分开存：project.root = 0..11，project.scale = 下面的 id。
// 旧工程的 major / minor 作为别名保留，读取时等价于 ionian / aeolian。

export const SCALES = Object.freeze({
  ionian: { name: '大调（伊奥尼亚）', short: 'maj', en: 'Ionian / Major', intervals: [0, 2, 4, 5, 7, 9, 11] },
  dorian: { name: '多利亚', short: 'dor', en: 'Dorian', intervals: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: '弗里几亚', short: 'phr', en: 'Phrygian', intervals: [0, 1, 3, 5, 7, 8, 10] },
  lydian: { name: '利底亚', short: 'lyd', en: 'Lydian', intervals: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: '混合利底亚', short: 'mix', en: 'Mixolydian', intervals: [0, 2, 4, 5, 7, 9, 10] },
  aeolian: { name: '自然小调（爱奥尼亚）', short: 'min', en: 'Aeolian / Natural Minor', intervals: [0, 2, 3, 5, 7, 8, 10] },
  locrian: { name: '洛克里亚', short: 'loc', en: 'Locrian', intervals: [0, 1, 3, 5, 6, 8, 10] },
  harmonicMinor: { name: '和声小调', short: 'h.m', en: 'Harmonic Minor', intervals: [0, 2, 3, 5, 7, 8, 11] },
  melodicMinor: { name: '旋律小调', short: 'm.m', en: 'Melodic Minor', intervals: [0, 2, 3, 5, 7, 9, 11] },
  pentatonicMajor: { name: '大调五声', short: 'p.maj', en: 'Major Pentatonic', intervals: [0, 2, 4, 7, 9] },
  pentatonicMinor: { name: '小调五声', short: 'p.min', en: 'Minor Pentatonic', intervals: [0, 3, 5, 7, 10] },
  chromatic: { name: '半音阶', short: 'chr', en: 'Chromatic', intervals: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
});

// 旧值与短横线别名 → 规范 ID（保存时保留原值也可读，这里统一用于显示、换算与兼容 Agent）
export const LEGACY_SCALE = Object.freeze({
  major: 'ionian',
  minor: 'aeolian',
  'harmonic-minor': 'harmonicMinor',
  'melodic-minor': 'melodicMinor',
  pentatonic: 'pentatonicMajor',
  'major-pentatonic': 'pentatonicMajor',
  'minor-pentatonic': 'pentatonicMinor'
});

export function scaleId(value) {
  return LEGACY_SCALE[value] || (SCALES[value] ? value : 'ionian');
}

export function scaleInfo(value) {
  return SCALES[scaleId(value)];
}

export function scaleIntervals(value) {
  return scaleInfo(value).intervals;
}

/** 某个音高是否属于给定主音 + 调式。 */
export function isInScale(pitch, root, scale) {
  const intervals = scaleIntervals(scale);
  if (intervals.length >= 12) return true;
  return intervals.includes((((pitch - root) % 12) + 12) % 12);
}

/** 最接近的音阶内音高；距离相等时向上取。 */
export function nearestScalePitch(pitch, root, scale) {
  if (isInScale(pitch, root, scale)) return pitch;
  for (let delta = 1; delta <= 6; delta++) {
    if (isInScale(pitch + delta, root, scale)) return Math.max(0, Math.min(127, pitch + delta));
    if (isInScale(pitch - delta, root, scale)) return Math.max(0, Math.min(127, pitch - delta));
  }
  return pitch;
}

export function isScaleId(value) {
  return Boolean(SCALES[value] || LEGACY_SCALE[value]);
}

export const SCALE_CHOICES = Object.entries(SCALES).map(([id, info]) => ({ id, ...info }));

export const ROOT_NOTE_NAMES = Object.freeze(['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']);

export const DEGREE_COLORS = Object.freeze([
  '#f0b84b', // 1级 根音 · 琥珀金
  '#eb7c52', // 2级 · 珊瑚橘
  '#4ec98b', // 3级 · 翡翠绿
  '#4cb8d9', // 4级 · 天青蓝
  '#648ef0', // 5级 · 皇家蓝
  '#a478e8', // 6级 · 丁香紫
  '#e36ca3'  // 7级 · 玫粉红
]);

export const ROMAN_DEGREES = Object.freeze(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);

/** 返回指定音高在当前主音+调式下的调内级数（罗马数字 I–VII）与彩色编码。 */
export function scaleDegreeInfo(pitch, root = 0, scale = 'ionian') {
  const intervals = scaleIntervals(scale);
  const semi = (((pitch - root) % 12) + 12) % 12;
  const idx = intervals.indexOf(semi);
  if (idx < 0) {
    return { inScale: false, degree: null, roman: '', semi, color: null, isRoot: false };
  }
  const degree = idx + 1;
  const roman = ROMAN_DEGREES[idx] || String(degree);
  const color = DEGREE_COLORS[idx % DEGREE_COLORS.length];
  return {
    inScale: true,
    degree,
    roman,
    semi,
    isRoot: semi === 0,
    color
  };
}

/** 返回当前调式的完整调内级数图例数组（罗马数字 I–VII + 音名）。 */
export function scaleDegreeLegend(root = 0, scale = 'ionian') {
  const intervals = scaleIntervals(scale);
  const r = ((root % 12) + 12) % 12;
  return intervals.map((semi, idx) => {
    const pc = (r + semi) % 12;
    const degree = idx + 1;
    const roman = ROMAN_DEGREES[idx] || String(degree);
    return {
      degree,
      roman,
      note: ROOT_NOTE_NAMES[pc],
      semi,
      isRoot: semi === 0,
      color: DEGREE_COLORS[idx % DEGREE_COLORS.length]
    };
  });
}
