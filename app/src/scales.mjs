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

// 旧值 → 新值（保存时保留原值也可读，这里只用于显示与换算）
export const LEGACY_SCALE = Object.freeze({ major: 'ionian', minor: 'aeolian' });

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
