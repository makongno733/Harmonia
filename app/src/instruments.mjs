// 乐器注册表：把“轨道类型”“乐器类别”“实际音源 preset”分开。
//
// 轨道类型 = midi / vocal / audio；乐器类别用于浏览与筛选；
// 实际发声由 bank + program 决定（标准 General MIDI 0–127，指向内置 SF2 音色库与标准 MIDI 导出）。

export const CATEGORIES = Object.freeze([
  { id: 'keys', name: '键盘', en: 'Keys' },
  { id: 'guitar', name: '吉他', en: 'Guitar' },
  { id: 'bass', name: '贝斯', en: 'Bass' },
  { id: 'strings', name: '弦乐', en: 'Strings' },
  { id: 'winds', name: '管乐', en: 'Winds' },
  { id: 'world', name: '民族', en: 'World' },
  { id: 'synth', name: '合成', en: 'Synth' },
  { id: 'drums', name: '鼓组', en: 'Drums' }
]);

// trim：相对响度补偿。
export const INSTRUMENTS = Object.freeze([
  // 键盘与打击旋律
  { id: 'grand-piano', name: '原声钢琴', en: 'Grand Piano', category: 'keys', bank: 0, program: 0, color: '#c1d9a3', trim: 4.6, tags: ['钢琴', 'piano', 'acoustic'] },
  { id: 'bright-piano', name: '明亮钢琴', en: 'Bright Piano', category: 'keys', bank: 0, program: 1, color: '#d4e6b5', trim: 3.4, tags: ['钢琴', 'piano', 'bright', '流行'] },
  { id: 'electric-piano', name: '电钢琴', en: 'Electric Piano', category: 'keys', bank: 0, program: 4, color: '#cbd6a0', trim: 2.34, tags: ['ep', 'rhodes', '电钢'] },
  { id: 'harpsichord', name: '羽管键琴', en: 'Harpsichord', category: 'keys', bank: 0, program: 6, color: '#d6c294', trim: 2.2, tags: ['巴洛克', '东方', 'touhou', '键琴'] },
  { id: 'celesta', name: '钢片琴', en: 'Celesta', category: 'keys', bank: 0, program: 8, color: '#b5d6eb', trim: 2.4, tags: ['童话', '铃音', '梦幻'] },
  { id: 'music-box', name: '八音盒', en: 'Music Box', category: 'keys', bank: 0, program: 10, color: '#c8c0eb', trim: 2.6, tags: ['八音盒', '治愈', '东方'] },
  { id: 'vibraphone', name: '颤音琴', en: 'Vibraphone', category: 'keys', bank: 0, program: 11, color: '#9ed3d9', trim: 1.9, tags: ['爵士', 'jazz', 'vibes'] },
  { id: 'marimba', name: '马林巴', en: 'Marimba', category: 'keys', bank: 0, program: 12, color: '#d9a97c', trim: 1.9, tags: ['木琴', '打击旋律'] },
  { id: 'drawbar-organ', name: '拉杆风琴', en: 'Drawbar Organ', category: 'keys', bank: 0, program: 16, color: '#bfc9a8', trim: 0.96, tags: ['organ', '哈蒙德'] },
  { id: 'church-organ', name: '教堂风琴', en: 'Church Organ', category: 'keys', bank: 0, program: 19, color: '#b9c2b0', trim: 1.4, tags: ['organ', '管风琴', '哥特'] },
  { id: 'accordion', name: '手风琴', en: 'Accordion', category: 'keys', bank: 0, program: 21, color: '#d99e9e', trim: 1.5, tags: ['手风琴', '欧陆', '民谣'] },

  // 吉他
  { id: 'nylon-guitar', name: '尼龙弦吉他', en: 'Nylon Guitar', category: 'guitar', bank: 0, program: 24, color: '#d9c39b', trim: 1.34, tags: ['古典', 'classical'] },
  { id: 'steel-guitar', name: '钢弦吉他', en: 'Steel Guitar', category: 'guitar', bank: 0, program: 25, color: '#d6bd93', trim: 2.34, tags: ['民谣', 'acoustic'] },
  { id: 'jazz-guitar', name: '爵士吉他', en: 'Jazz Guitar', category: 'guitar', bank: 0, program: 26, color: '#cfa97c', trim: 1.2, tags: ['爵士', 'jazz', '电吉他'] },
  { id: 'clean-guitar', name: '清音电吉他', en: 'Clean Guitar', category: 'guitar', bank: 0, program: 27, color: '#d2b68c', trim: 0.41, tags: ['电吉他', 'clean'] },
  { id: 'overdrive-guitar', name: '过载吉他', en: 'Overdrive Guitar', category: 'guitar', bank: 0, program: 29, color: '#d98a5f', trim: 2.2, tags: ['电吉他', '摇滚', 'overdrive'] },
  { id: 'distortion-guitar', name: '失真吉他', en: 'Distortion Guitar', category: 'guitar', bank: 0, program: 30, color: '#c9786b', trim: 3.59, tags: ['电吉他', 'distortion', '金属'] },

  // 贝斯
  { id: 'acoustic-bass', name: '原声木贝斯', en: 'Acoustic Bass', category: 'bass', bank: 0, program: 32, color: '#c99b7a', trim: 1.6, tags: ['bass', '爵士', '低音提琴'] },
  { id: 'fingered-bass', name: '指弹贝斯', en: 'Fingered Bass', category: 'bass', bank: 0, program: 33, color: '#d9b69b', trim: 0.42, tags: ['bass', '电贝斯'] },
  { id: 'picked-bass', name: '拨片贝斯', en: 'Picked Bass', category: 'bass', bank: 0, program: 34, color: '#cfa68a', trim: 1.1, tags: ['bass', '摇滚', '电贝斯'] },
  { id: 'fretless-bass', name: '无品贝斯', en: 'Fretless Bass', category: 'bass', bank: 0, program: 35, color: '#bfa18e', trim: 1.2, tags: ['bass', '融合', 'fusion'] },
  { id: 'slap-bass', name: '拍弦贝斯', en: 'Slap Bass', category: 'bass', bank: 0, program: 36, color: '#e09d6c', trim: 1.4, tags: ['bass', 'funk', '放克'] },
  { id: 'synth-bass', name: '合成贝斯', en: 'Synth Bass', category: 'bass', bank: 0, program: 38, color: '#d0ab90', trim: 3.7, tags: ['bass', '808', '电子'] },

  // 弦乐与合唱
  { id: 'violin', name: '小提琴', en: 'Violin', category: 'strings', bank: 0, program: 40, color: '#b3abd8', trim: 1.18, tags: ['弦乐', 'solo'] },
  { id: 'viola', name: '中提琴', en: 'Viola', category: 'strings', bank: 0, program: 41, color: '#a89fd1', trim: 1.3, tags: ['弦乐', '室内乐'] },
  { id: 'cello', name: '大提琴', en: 'Cello', category: 'strings', bank: 0, program: 42, color: '#c79579', trim: 1.35, tags: ['弦乐', '低音弦乐'] },
  { id: 'contrabass', name: '低音提琴', en: 'Contrabass', category: 'strings', bank: 0, program: 43, color: '#a6826b', trim: 1.5, tags: ['弦乐', '交响低音'] },
  { id: 'pizzicato', name: '弦乐拨奏', en: 'Pizzicato Strings', category: 'strings', bank: 0, program: 45, color: '#c2b0e0', trim: 1.8, tags: ['弦乐', '拨弦', '俏皮'] },
  { id: 'harp', name: '音乐会竖琴', en: 'Orchestral Harp', category: 'strings', bank: 0, program: 46, color: '#e6cf95', trim: 2.1, tags: ['竖琴', '梦幻', '琶音'] },
  { id: 'strings', name: '弦乐合奏', en: 'String Ensemble', category: 'strings', bank: 0, program: 48, color: '#b3abd8', trim: 2.17, tags: ['弦乐', 'ensemble'] },
  { id: 'choir-aahs', name: '交响合唱', en: 'Choir Aahs', category: 'strings', bank: 0, program: 52, color: '#d4b2d8', trim: 1.7, tags: ['合唱', '史诗', '人声铺底'] },

  // 管乐（含东方 Project 标志性 ZUN号）
  { id: 'zun-trumpet', name: 'ZUN号', en: 'ZUNpet · Touhou Brass', category: 'winds', bank: 0, program: 56, color: '#f2b84b', trim: 0.56, tags: ['zun', 'zunpet', '准号', '准音号', '东方', 'touhou', '幻想乡', '小号', '管乐', 'brass'] },
  { id: 'trumpet', name: '小号', en: 'Trumpet', category: 'winds', bank: 0, program: 56, color: '#c9b0a0', trim: 0.41, tags: ['管乐', 'brass'] },
  { id: 'trombone', name: '长号', en: 'Trombone', category: 'winds', bank: 0, program: 57, color: '#d4a66a', trim: 0.85, tags: ['管乐', '铜管', '爵士'] },
  { id: 'french-horn', name: '圆号', en: 'French Horn', category: 'winds', bank: 0, program: 60, color: '#cfa870', trim: 1.0, tags: ['管乐', '交响', '史诗'] },
  { id: 'brass-section', name: '铜管组', en: 'Brass Section', category: 'winds', bank: 0, program: 61, color: '#c4ab9b', trim: 0.49, tags: ['管乐', 'brass'] },
  { id: 'alto-sax', name: '中音萨克斯', en: 'Alto Sax', category: 'winds', bank: 0, program: 65, color: '#c0a89a', trim: 0.7, tags: ['sax', '爵士'] },
  { id: 'tenor-sax', name: '次中音萨克斯', en: 'Tenor Sax', category: 'winds', bank: 0, program: 66, color: '#cfa58a', trim: 0.8, tags: ['sax', '爵士', '抒情'] },
  { id: 'oboe', name: '双簧管', en: 'Oboe', category: 'winds', bank: 0, program: 68, color: '#b8a898', trim: 1.1, tags: ['木管', '交响', '田园'] },
  { id: 'clarinet', name: '单簧管', en: 'Clarinet', category: 'winds', bank: 0, program: 71, color: '#a8b0bd', trim: 1.2, tags: ['木管', '黑管', '爵士'] },
  { id: 'flute', name: '长笛', en: 'Flute', category: 'winds', bank: 0, program: 73, color: '#b9ada4', trim: 1.45, tags: ['flute', '木管'] },
  { id: 'pan-flute', name: '排箫', en: 'Pan Flute', category: 'winds', bank: 0, program: 75, color: '#c7c29f', trim: 1.5, tags: ['排箫', '民族', '空灵'] },

  // 民族 / 东方弹拨与吹管
  { id: 'koto', name: '和风古筝', en: 'Koto', category: 'world', bank: 0, program: 107, color: '#e6b88a', trim: 2.0, tags: ['古筝', '和风', '东方', 'touhou', '日系'] },
  { id: 'shamisen', name: '三味线', en: 'Shamisen', category: 'world', bank: 0, program: 106, color: '#d99b82', trim: 1.9, tags: ['三味线', '和风', '东方', '弹拨'] },
  { id: 'shakuhachi', name: '尺八', en: 'Shakuhachi', category: 'world', bank: 0, program: 77, color: '#9ec2a8', trim: 1.6, tags: ['尺八', '和风', '竹笛', '东方'] },
  { id: 'sitar', name: '西塔琴', en: 'Sitar', category: 'world', bank: 0, program: 104, color: '#d4a36e', trim: 1.7, tags: ['异域', '民族', '弹拨'] },
  { id: 'banjo', name: '班卓琴', en: 'Banjo', category: 'world', bank: 0, program: 105, color: '#d9bf86', trim: 1.8, tags: ['乡村', '蓝草', '弹拨'] },

  // 合成器
  { id: 'square-lead', name: '方波主音', en: 'Square Lead', category: 'synth', bank: 0, program: 80, color: '#9fc0d3', trim: 2.22, tags: ['lead', 'chiptune', '8bit'] },
  { id: 'saw-lead', name: '锯齿主音', en: 'Saw Lead', category: 'synth', bank: 0, program: 81, color: '#9bb9cf', trim: 1.47, tags: ['lead', '电子'] },
  { id: 'synth-brass', name: '合成铜管', en: 'Synth Brass', category: 'synth', bank: 0, program: 62, color: '#e0b370', trim: 1.2, tags: ['synth', '复古', '80s'] },
  { id: 'warm-pad', name: '温暖铺底', en: 'Warm Pad', category: 'synth', bank: 0, program: 89, color: '#b3abd8', trim: 1.57, tags: ['pad', '铺底'] },
  { id: 'polysynth', name: '复音合成', en: 'Polysynth', category: 'synth', bank: 0, program: 90, color: '#a8a5cf', trim: 0.76, tags: ['synth'] },
  { id: 'crystal-bell', name: '水晶铃音', en: 'FX Crystal', category: 'synth', bank: 0, program: 98, color: '#9ad9e8', trim: 1.9, tags: ['bell', '梦幻', '电音'] },

  // 鼓组（bank 128：标准鼓走内置 SF2，其余风格鼓组由独立 DSP 鼓机引擎驱动）
  { id: 'standard-kit', name: '标准鼓组', en: 'Standard Kit', category: 'drums', bank: 128, program: 0, color: '#99c3d1', trim: 0.42, tags: ['drums', '架子鼓', 'pop', '流行', 'standard', '原声'] },
  { id: 'metal-kit', name: '金属双踩鼓组', en: 'Metal Kit · Double Kick', category: 'drums', bank: 128, program: 16, color: '#e05a52', trim: 0.92, tags: ['drums', '架子鼓', 'metal', '金属', '重金属', '双踩', 'rock', 'power'] },
  { id: 'djent-metal-kit', name: '现代重金属鼓', en: 'Modern Metal · Tight Trigger', category: 'drums', bank: 128, program: 17, color: '#ff6b4a', trim: 0.94, tags: ['drums', '架子鼓', 'metal', '金属', 'djent', '现代金属', '核', 'metalcore', '触发'] },
  { id: 'fusion-kit', name: '融合爵士鼓组', en: 'Fusion Kit · Articulated', category: 'drums', bank: 128, program: 32, color: '#38c7b8', trim: 0.90, tags: ['drums', '架子鼓', 'fusion', '融合', '爵士融合', 'jazz', 'funk', '放克', '律动'] },
  { id: 'rock-room-kit', name: '摇滚房间鼓组', en: 'Arena Rock Room Kit', category: 'drums', bank: 128, program: 8, color: '#d99a52', trim: 0.90, tags: ['drums', '架子鼓', 'rock', '摇滚', 'room', '房间', 'arena'] },
  { id: 'jazz-brush-kit', name: '爵士刷鼓', en: 'Jazz Brush Kit', category: 'drums', bank: 128, program: 40, color: '#c4a87c', trim: 0.88, tags: ['drums', '架子鼓', 'jazz', '爵士', 'brush', '刷鼓', 'lofi', '轻柔'] },
  { id: 'electronic-kit', name: '电子鼓组', en: 'Electronic Kit', category: 'drums', bank: 128, program: 24, color: '#6ba8f0', trim: 0.88, tags: ['drums', '电子鼓', 'electronic', '电子', 'edm', 'club', 'house'] },
  { id: 'tr808-kit', name: 'TR-808 鼓机', en: 'TR-808 Sub Kit', category: 'drums', bank: 128, program: 25, color: '#e8a838', trim: 0.92, tags: ['drums', '808', 'tr808', '电子鼓', 'electronic', 'hiphop', 'trap', '嘻哈'] }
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
