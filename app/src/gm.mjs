// GM 音色 → 现有音源：把 MIDI 里的 program 编号挑到我们真正有的预设上。
// 规则：先按 GM 家族挑“同类”预设，找不到就挑编号最近的；打击乐走 bank 128。
export const GM_FAMILIES = [
  { id: 'piano', name: '钢琴', from: 0, to: 7, targets: [0, 4] },
  { id: 'chromatic', name: '键盘打击', from: 8, to: 15, targets: [4, 0, 24] },
  { id: 'organ', name: '风琴', from: 16, to: 23, targets: [16, 19] },
  { id: 'guitar', name: '吉他', from: 24, to: 31, targets: [27, 25, 24, 30] },
  { id: 'bass', name: '贝斯', from: 32, to: 39, targets: [33, 38] },
  { id: 'strings', name: '弦乐', from: 40, to: 47, targets: [40, 48] },
  { id: 'ensemble', name: '合奏', from: 48, to: 55, targets: [48, 89] },
  { id: 'brass', name: '铜管', from: 56, to: 63, targets: [56, 61] },
  { id: 'reed', name: '簧管', from: 64, to: 71, targets: [65] },
  { id: 'pipe', name: '吹管', from: 72, to: 79, targets: [73] },
  { id: 'lead', name: '合成主音', from: 80, to: 87, targets: [80, 81] },
  { id: 'pad', name: '合成铺底', from: 88, to: 95, targets: [89, 90] },
  { id: 'fx', name: '合成效果', from: 96, to: 103, targets: [89, 80] },
  { id: 'ethnic', name: '民族', from: 104, to: 111, targets: [24, 73] },
  { id: 'percussive', name: '打击', from: 112, to: 119, targets: [128] },
  { id: 'sfx', name: '音效', from: 120, to: 127, targets: [128] }
];

// GM 128 音色目录（名称按通用 MIDI 规范）。我们只有 21 个采样音色，
// 所以每条都会明确写出“映射到内置的哪个音色”，不假装有 128 份独立采样。
export const GM_PROGRAMS = Object.freeze([
	{ program: 0, name: 'Acoustic Grand Piano', zh: '大钢琴' },
	{ program: 1, name: 'Bright Acoustic Piano' },
	{ program: 2, name: 'Electric Grand Piano' },
	{ program: 3, name: 'Honky-tonk Piano' },
	{ program: 4, name: 'Electric Piano 1', zh: '电钢琴' },
	{ program: 5, name: 'Electric Piano 2' },
	{ program: 6, name: 'Harpsichord', zh: '羽管键琴' },
	{ program: 7, name: 'Clavinet' },
	{ program: 8, name: 'Celesta' },
	{ program: 9, name: 'Glockenspiel' },
	{ program: 10, name: 'Music Box' },
	{ program: 11, name: 'Vibraphone' },
	{ program: 12, name: 'Marimba' },
	{ program: 13, name: 'Xylophone' },
	{ program: 14, name: 'Tubular Bells' },
	{ program: 15, name: 'Dulcimer' },
	{ program: 16, name: 'Drawbar Organ', zh: '拉杆风琴' },
	{ program: 17, name: 'Percussive Organ' },
	{ program: 18, name: 'Rock Organ' },
	{ program: 19, name: 'Church Organ', zh: '管风琴' },
	{ program: 20, name: 'Reed Organ' },
	{ program: 21, name: 'Accordion' },
	{ program: 22, name: 'Harmonica' },
	{ program: 23, name: 'Tango Accordion' },
	{ program: 24, name: 'Nylon Guitar', zh: '尼龙弦吉他' },
	{ program: 25, name: 'Steel Guitar', zh: '钢弦吉他' },
	{ program: 26, name: 'Jazz Guitar' },
	{ program: 27, name: 'Clean Guitar', zh: '清音吉他' },
	{ program: 28, name: 'Muted Guitar' },
	{ program: 29, name: 'Overdriven Guitar' },
	{ program: 30, name: 'Distortion Guitar', zh: '失真吉他' },
	{ program: 31, name: 'Guitar Harmonics' },
	{ program: 32, name: 'Acoustic Bass' },
	{ program: 33, name: 'Finger Bass', zh: '指弹贝斯' },
	{ program: 34, name: 'Pick Bass' },
	{ program: 35, name: 'Fretless Bass' },
	{ program: 36, name: 'Slap Bass 1' },
	{ program: 37, name: 'Slap Bass 2' },
	{ program: 38, name: 'Synth Bass 1', zh: '合成贝斯' },
	{ program: 39, name: 'Synth Bass 2' },
	{ program: 40, name: 'Violin', zh: '小提琴' },
	{ program: 41, name: 'Viola', zh: '中提琴' },
	{ program: 42, name: 'Cello', zh: '大提琴' },
	{ program: 43, name: 'Contrabass' },
	{ program: 44, name: 'Tremolo Strings' },
	{ program: 45, name: 'Pizzicato Strings' },
	{ program: 46, name: 'Orchestral Harp' },
	{ program: 47, name: 'Timpani' },
	{ program: 48, name: 'String Ensemble 1', zh: '弦乐合奏' },
	{ program: 49, name: 'String Ensemble 2' },
	{ program: 50, name: 'Synth Strings 1' },
	{ program: 51, name: 'Synth Strings 2' },
	{ program: 52, name: 'Choir Aahs', zh: '人声合唱' },
	{ program: 53, name: 'Voice Oohs' },
	{ program: 54, name: 'Synth Voice' },
	{ program: 55, name: 'Orchestra Hit' },
	{ program: 56, name: 'Trumpet', zh: '小号' },
	{ program: 57, name: 'Trombone' },
	{ program: 58, name: 'Tuba' },
	{ program: 59, name: 'Muted Trumpet' },
	{ program: 60, name: 'French Horn' },
	{ program: 61, name: 'Brass Section', zh: '铜管组' },
	{ program: 62, name: 'Synth Brass 1' },
	{ program: 63, name: 'Synth Brass 2' },
	{ program: 64, name: 'Soprano Sax' },
	{ program: 65, name: 'Alto Sax', zh: '中音萨克斯' },
	{ program: 66, name: 'Tenor Sax' },
	{ program: 67, name: 'Baritone Sax' },
	{ program: 68, name: 'Oboe', zh: '双簧管' },
	{ program: 69, name: 'English Horn' },
	{ program: 70, name: 'Bassoon' },
	{ program: 71, name: 'Clarinet', zh: '单簧管' },
	{ program: 72, name: 'Piccolo' },
	{ program: 73, name: 'Flute', zh: '长笛' },
	{ program: 74, name: 'Recorder' },
	{ program: 75, name: 'Pan Flute' },
	{ program: 76, name: 'Blown Bottle', zh: '陶笛' },
	{ program: 77, name: 'Shakuhachi' },
	{ program: 78, name: 'Whistle' },
	{ program: 79, name: 'Ocarina' },
	{ program: 80, name: 'Lead 1 Square', zh: '方波主音' },
	{ program: 81, name: 'Lead 2 Saw', zh: '锯齿主音' },
	{ program: 82, name: 'Lead 3 Calliope' },
	{ program: 83, name: 'Lead 4 Chiff' },
	{ program: 84, name: 'Lead 5 Charang' },
	{ program: 85, name: 'Lead 6 Voice' },
	{ program: 86, name: 'Lead 7 Fifths' },
	{ program: 87, name: 'Lead 8 Bass+Lead' },
	{ program: 88, name: 'Pad 1 New Age' },
	{ program: 89, name: 'Pad 2 Warm', zh: '温暖铺底' },
	{ program: 90, name: 'Pad 3 Polysynth', zh: '合成铺底' },
	{ program: 91, name: 'Pad 4 Choir', zh: '人声铺底' },
	{ program: 92, name: 'Pad 5 Bowed' },
	{ program: 93, name: 'Pad 6 Metallic' },
	{ program: 94, name: 'Pad 7 Halo' },
	{ program: 95, name: 'Pad 8 Sweep' },
	{ program: 96, name: 'FX 1 Rain' },
	{ program: 97, name: 'FX 2 Soundtrack' },
	{ program: 98, name: 'FX 3 Crystal' },
	{ program: 99, name: 'FX 4 Atmosphere' },
	{ program: 100, name: 'FX 5 Brightness' },
	{ program: 101, name: 'FX 6 Goblins' },
	{ program: 102, name: 'FX 7 Echoes' },
	{ program: 103, name: 'FX 8 Sci-Fi' },
	{ program: 104, name: 'Sitar' },
	{ program: 105, name: 'Banjo' },
	{ program: 106, name: 'Shamisen' },
	{ program: 107, name: 'Koto' },
	{ program: 108, name: 'Kalimba' },
	{ program: 109, name: 'Bag Pipe' },
	{ program: 110, name: 'Fiddle' },
	{ program: 111, name: 'Shanai' },
	{ program: 112, name: 'Tinkle Bell', zh: '铃铛' },
	{ program: 113, name: 'Agogo' },
	{ program: 114, name: 'Steel Drums' },
	{ program: 115, name: 'Woodblock' },
	{ program: 116, name: 'Taiko Drum', zh: '太鼓' },
	{ program: 117, name: 'Melodic Tom' },
	{ program: 118, name: 'Synth Drum' },
	{ program: 119, name: 'Reverse Cymbal', zh: '反向镲' },
	{ program: 120, name: 'Guitar Fret Noise' },
	{ program: 121, name: 'Breath Noise' },
	{ program: 122, name: 'Seashore' },
	{ program: 123, name: 'Bird Tweet' },
	{ program: 124, name: 'Telephone Ring' },
	{ program: 125, name: 'Helicopter' },
	{ program: 126, name: 'Applause' },
	{ program: 127, name: 'Gunshot' },
]);

export function gmProgram(program) {
  const value = Number(program);
  if (!Number.isInteger(value) || value < 0 || value > 127) return null;
  return GM_PROGRAMS[value];
}

export function gmLabel(program) {
  const item = gmProgram(program);
  if (!item) return '音色 ' + program;
  return item.zh ? item.zh + '（' + item.name + '）' : item.name;
}

export const PERCUSSION_BANK = 128;

export function familyOf(program) {
  const value = Number(program);
  if (!Number.isFinite(value)) return GM_FAMILIES[0];
  return GM_FAMILIES.find((family) => value >= family.from && value <= family.to) || GM_FAMILIES[0];
}

/** 声部类型：决定轨道图标、默认音色行为。 */
export function kindForProgram(program) {
  const family = familyOf(program);
  if (family.id === 'bass') return 'bass';
  if (family.id === 'percussive' || family.id === 'sfx') return 'drums';
  if (['pad', 'strings', 'ensemble', 'fx'].includes(family.id)) return 'pad';
  return 'keys';
}

function nearest(program, presets, bank) {
  const pool = presets.filter((preset) => (bank === undefined ? true : preset.bank === bank));
  if (!pool.length) return null;
  return pool.reduce((best, preset) => {
    const distance = Math.abs(Number(preset.program) - program);
    const bestDistance = Math.abs(Number(best.program) - program);
    if (distance < bestDistance) return preset;
    if (distance === bestDistance && preset.bank < best.bank) return preset;
    return best;
  }, pool[0]);
}

/**
 * 在现有预设里为某个 program 选一个最合适的。
 * @param {{bank:number,program:number,name:string}[]} presets 可用预设
 * @param {{program:number, percussion?:boolean}} options
 */
export function choosePreset(program, presets, options = {}) {
  const list = Array.isArray(presets) ? presets.filter((preset) => Number.isInteger(Number(preset.program))) : [];
  if (!list.length) return null;
  if (options.percussion) {
    const drums = list.find((preset) => preset.bank === PERCUSSION_BANK && Number(preset.program) === 0)
      || list.find((preset) => preset.bank === PERCUSSION_BANK);
    return drums || nearest(0, list, 0);
  }
  const family = familyOf(program);
  const melodic = list.filter((preset) => preset.bank !== PERCUSSION_BANK);
  const candidates = [];
  for (const target of family.targets) {
    if (target === PERCUSSION_BANK) continue;
    const exact = melodic.find((preset) => Number(preset.program) === target);
    if (exact) candidates.push(exact);
  }
  // 家族里多个候选时，取编号离原 program 最近的（例如 6 号羽管键琴更像电钢琴）
  if (candidates.length) return candidates.reduce((best, preset) => Math.abs(preset.program - program) < Math.abs(best.program - program) ? preset : best, candidates[0]);
  // 同家族里最近的旋律预设
  const inFamily = melodic.filter((preset) => preset.program >= family.from && preset.program <= family.to);
  if (inFamily.length) return nearest(program, inFamily, 0);
  return nearest(program, melodic, 0) || melodic[0];
}

/** 给导入后的轨道批量分配音源，返回每个声部的分配说明（用于提示）。 */
export function assignInstruments(tracks, presets) {
  const report = [];
  for (const track of tracks) {
    const percussion = track.voice?.bank === PERCUSSION_BANK || track.voice?.percussion === true;
    const program = Number(track.voice?.program ?? 0);
    const preset = choosePreset(program, presets, { percussion });
    if (!preset) continue;
    const wasProgram = program;
    track.voice = {
      ...(track.voice || {}),
      bank: preset.bank,
      program: preset.program,
      name: preset.name,
      libraryId: preset.libraryId || track.voice?.libraryId || 'core'
    };
    track.instrument = percussion ? 'drums' : kindForProgram(preset.program);
    report.push({ track: track.name, from: wasProgram, to: preset.program, bank: preset.bank, preset: preset.name, changed: wasProgram !== preset.program || percussion });
  }
  return report;
}

/** 常见预设的中文显示名（导入后用作声部名，读起来更顺）。 */
export const PRESET_NAMES = {
  'Grand Piano': '大钢琴',
  'Tine Electric Piano': '电钢琴',
  'Drawbar Organ': '拉杆风琴',
  'Church Organ': '管风琴',
  'Nylon String Guitar': '尼龙弦吉他',
  'Steel String Guitar': '钢弦吉他',
  'Clean Guitar': '清音吉他',
  'Distortion Guitar': '失真吉他',
  'Fingered Bass': '指弹贝斯',
  'Synth Bass 1': '合成贝斯',
  Violin: '小提琴',
  'Strings Fast': '弦乐',
  Trumpet: '小号',
  'Brass Section': '铜管组',
  'Alto Sax': '中音萨克斯',
  Flute: '长笛',
  'Square Lead': '方波主音',
  'Saw Lead': '锯齿主音',
  'Warm Pad': '温暖铺底',
  Polysynth: '合成铺底',
  Standard: '标准鼓组'
};

export function presetLabel(name) {
  return PRESET_NAMES[name] || name || '乐器';
}
