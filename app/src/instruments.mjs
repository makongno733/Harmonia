// 乐器注册表：把“轨道类型”“乐器类别”“实际音源 preset”分开。
//
// 轨道类型 = midi / vocal / audio；乐器类别用于浏览与筛选；
// 实际发声由 bank + program 决定（当前都指向内置 SF2 音色库）。
// 旧工程只有 instrument 字段（keys/pad/bass/drums），用 LEGACY 映射迁移。

export const CATEGORIES = Object.freeze([
  { id: 'keys', name: '键盘', en: 'Keys' },
  { id: 'guitar', name: '吉他', en: 'Guitar' },
  { id: 'bass', name: '贝斯', en: 'Bass' },
  { id: 'strings', name: '弦乐', en: 'Strings' },
  { id: 'winds', name: '管乐', en: 'Winds' },
  { id: 'synth', name: '合成', en: 'Synth' },
  { id: 'drums', name: '鼓组', en: 'Drums' }
]);

// trim：相对响度补偿。数值是实测单音峰值（力度 100）后归一到同一水平的系数，
// 由 scripts/render-check.cjs test/probe-gain.mjs 测得；换音色库必须重测。
export const INSTRUMENTS = Object.freeze([
  { id: 'grand-piano', name: '原声钢琴', en: 'Grand Piano', category: 'keys', bank: 0, program: 0, color: '#c1d9a3', trim: 4.6, tags: ['钢琴', 'piano', 'acoustic'] },
  { id: 'electric-piano', name: '电钢琴', en: 'Electric Piano', category: 'keys', bank: 0, program: 4, color: '#cbd6a0', trim: 2.34, tags: ['ep', 'rhodes', '电钢'] },
  { id: 'drawbar-organ', name: '拉杆风琴', en: 'Drawbar Organ', category: 'keys', bank: 0, program: 16, color: '#bfc9a8', trim: 0.96, tags: ['organ', '哈蒙德'] },
  { id: 'church-organ', name: '教堂风琴', en: 'Church Organ', category: 'keys', bank: 0, program: 19, color: '#b9c2b0', trim: 1.4, tags: ['organ', '管风琴'] },

  { id: 'nylon-guitar', name: '尼龙弦吉他', en: 'Nylon Guitar', category: 'guitar', bank: 0, program: 24, color: '#d9c39b', trim: 1.34, tags: ['古典', 'classical'] },
  { id: 'steel-guitar', name: '钢弦吉他', en: 'Steel Guitar', category: 'guitar', bank: 0, program: 25, color: '#d6bd93', trim: 2.34, tags: ['民谣', 'acoustic'] },
  { id: 'clean-guitar', name: '清音电吉他', en: 'Clean Guitar', category: 'guitar', bank: 0, program: 27, color: '#d2b68c', trim: 0.41, tags: ['电吉他', 'clean'] },
  { id: 'distortion-guitar', name: '失真吉他', en: 'Distortion Guitar', category: 'guitar', bank: 0, program: 30, color: '#c9a887', trim: 3.59, tags: ['电吉他', 'distortion'] },

  { id: 'fingered-bass', name: '指弹贝斯', en: 'Fingered Bass', category: 'bass', bank: 0, program: 33, color: '#d9b69b', trim: 0.42, tags: ['bass', '电贝斯'] },
  { id: 'synth-bass', name: '合成贝斯', en: 'Synth Bass', category: 'bass', bank: 0, program: 38, color: '#d0ab90', trim: 3.7, tags: ['bass', '808'] },

  { id: 'violin', name: '小提琴', en: 'Violin', category: 'strings', bank: 0, program: 40, color: '#b3abd8', trim: 1.18, tags: ['弦乐', 'solo'] },
  { id: 'strings', name: '弦乐合奏', en: 'String Ensemble', category: 'strings', bank: 0, program: 48, color: '#b3abd8', trim: 2.17, tags: ['弦乐', 'ensemble'] },

  { id: 'trumpet', name: '小号', en: 'Trumpet', category: 'winds', bank: 0, program: 56, color: '#c9b0a0', trim: 0.41, tags: ['管乐', 'brass'] },
  { id: 'brass-section', name: '铜管组', en: 'Brass Section', category: 'winds', bank: 0, program: 61, color: '#c4ab9b', trim: 0.49, tags: ['管乐', 'brass'] },
  { id: 'alto-sax', name: '中音萨克斯', en: 'Alto Sax', category: 'winds', bank: 0, program: 65, color: '#c0a89a', trim: 0.7, tags: ['sax', '爵士'] },
  { id: 'flute', name: '长笛', en: 'Flute', category: 'winds', bank: 0, program: 73, color: '#b9ada4', trim: 1.45, tags: ['flute', '木管'] },

  { id: 'square-lead', name: '方波主音', en: 'Square Lead', category: 'synth', bank: 0, program: 80, color: '#9fc0d3', trim: 2.22, tags: ['lead', 'chiptune'] },
  { id: 'saw-lead', name: '锯齿主音', en: 'Saw Lead', category: 'synth', bank: 0, program: 81, color: '#9bb9cf', trim: 1.47, tags: ['lead', '电子'] },
  { id: 'warm-pad', name: '温暖铺底', en: 'Warm Pad', category: 'synth', bank: 0, program: 89, color: '#b3abd8', trim: 1.57, tags: ['pad', '铺底'] },
  { id: 'polysynth', name: '复音合成', en: 'Polysynth', category: 'synth', bank: 0, program: 90, color: '#a8a5cf', trim: 0.76, tags: ['synth'] },

  { id: 'standard-kit', name: '标准鼓组', en: 'Standard Kit', category: 'drums', bank: 128, program: 0, color: '#99c3d1', trim: 0.42, tags: ['drums', '架子鼓'] }
]);

const BY_ID = new Map(INSTRUMENTS.map((instrument) => [instrument.id, instrument]));

// 旧工程的四种逻辑音色 → 新的乐器标识
export const LEGACY_INSTRUMENT = Object.freeze({
  keys: 'grand-piano',
  pad: 'warm-pad',
  bass: 'fingered-bass',
  drums: 'standard-kit'
});

export function getInstrument(id) {
  return BY_ID.get(id) || null;
}

export function findInstrumentByPreset(bank, program) {
  return INSTRUMENTS.find((instrument) => instrument.bank === bank && instrument.program === program) || null;
}

export function categoryOf(instrument) {
  return CATEGORIES.find((category) => category.id === instrument?.category) || CATEGORIES[0];
}

export function instrumentsInCategory(categoryId) {
  return INSTRUMENTS.filter((instrument) => instrument.category === categoryId);
}

/** 搜索：匹配中文名、英文名、id 与标签。 */
export function searchInstruments(query) {
  const text = String(query || '').trim().toLowerCase();
  if (!text) return [...INSTRUMENTS];
  return INSTRUMENTS.filter((instrument) => [
    instrument.name, instrument.en, instrument.id, ...(instrument.tags || [])
  ].some((field) => String(field).toLowerCase().includes(text)));
}

/** 从旧工程的 instrument 字段推导默认乐器。 */
export function instrumentForLegacy(instrument) {
  return getInstrument(LEGACY_INSTRUMENT[instrument] || 'grand-piano');
}

/** 把乐器写成工程里的 voice 字段。 */
export function voiceFor(instrument, libraryId = 'core') {
  return { instrumentId: instrument.id, bank: instrument.bank, program: instrument.program, name: instrument.name, libraryId };
}
