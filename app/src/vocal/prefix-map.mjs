// OpenUtau 兼容的 prefix.map 解析、多音阶音色路由与前接元音提取（支持 CV / VCV / CVVC 连续音）。

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_INDEX = {
  c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5,
  'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11
};

/** 将音名（如 C4, A#3, F#5）转换为 MIDI 音高；无效返回 null。 */
export function noteNameToMidi(name) {
  const m = String(name ?? '').trim().match(/^([A-Ga-g][#b]?)(-?\d)$/);
  if (!m) return null;
  const semi = NOTE_INDEX[m[1].toLowerCase()];
  if (semi === undefined) return null;
  const octave = Number(m[2]);
  return (octave + 1) * 12 + semi;
}

/** 将 MIDI 音高转换为 OpenUtau 标准音名（如 60 → C4）。 */
export function midiToNoteName(midi) {
  const n = Math.round(Number(midi));
  if (!Number.isFinite(n)) return 'C4';
  const semi = ((n % 12) + 12) % 12;
  const octave = Math.floor(n / 12) - 1;
  return `${NOTE_NAMES[semi]}${octave}`;
}

/**
 * 解析 UTAU / OpenUtau 的 prefix.map 文件。
 * 每行格式：<音名>\t<前缀>\t<后缀>（也兼容逗号/多空格分隔，允许前缀或后缀为空）。
 * @returns {Map<number, { prefix: string, suffix: string }>}
 */
export function parsePrefixMap(text) {
  const map = new Map();
  if (!text) return map;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const parts = line.includes('\t') ? line.split('\t') : line.trim().split(/\s+/);
    const midi = noteNameToMidi(parts[0]);
    if (midi === null) continue;
    const prefix = String(parts[1] ?? '').trim();
    const suffix = String(parts[2] ?? '').trim();
    // 保留空前后缀行（例如标准中音区 C4\t\t），防止中音区落入相邻 _Low/_High 子声库
    map.set(midi, { prefix, suffix });
  }
  return map;
}

/**
 * 根据目标 MIDI 音高从 prefix.map 获取最匹配的前后缀。
 * 优先精确音高；未命中时回退到最近的已映射音高（遵循 OpenUtau 多音阶音色就近选择逻辑）。
 */
export function resolveAffix(prefixMap, midiPitch) {
  if (!prefixMap || !(prefixMap instanceof Map) || prefixMap.size === 0) {
    return { prefix: '', suffix: '' };
  }
  const pitch = Math.round(Number(midiPitch));
  if (!Number.isFinite(pitch)) return { prefix: '', suffix: '' };
  if (prefixMap.has(pitch)) return prefixMap.get(pitch);
  let best = null;
  let bestDist = Infinity;
  for (const [k, v] of prefixMap.entries()) {
    const dist = Math.abs(k - pitch);
    if (dist < bestDist) { bestDist = dist; best = v; }
  }
  return best || { prefix: '', suffix: '' };
}

/** 解析 character.txt（name/author/image/web/version/sample）。 */
export function parseCharacterTxt(text) {
  const meta = {};
  if (!text) return meta;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    const colon = line.indexOf(':');
    const sep = idx > 0 ? idx : colon;
    if (sep <= 0) continue;
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();
    if (key && value) meta[key] = value;
  }
  return meta;
}

// 日语假名 → 末尾元音表（供 OpenUtau VCV 连续音前接元音推导使用）
const KANA_VOWEL_GROUPS = [
  ['a', 'あかがさざただなはばぱまやらわぁゃゎアカガサザタダナハバパマヤラワァャヮ'],
  ['i', 'いきぎしじちぢにひびぴみりゐぃイキギシジチヂニヒビピミリヰィ'],
  ['u', 'うくぐすずっつづぬふぶぷむゆるぅゅウクグスズッツヅヌフブプムユルゥュ'],
  ['e', 'えけげせぜてでねへべぺめれゑぇエケゲセゼテデネヘベペメレヱェ'],
  ['o', 'おこごそぞとどのほぼぽもよろをぉょオコゴソゾトドノホボポモヨロヲォョ'],
  ['n', 'んン']
];
const KANA_TO_VOWEL = new Map();
for (const [vowel, chars] of KANA_VOWEL_GROUPS) {
  for (const ch of chars) KANA_TO_VOWEL.set(ch, vowel);
}

/**
 * 提取歌词的末尾元音（'a' | 'i' | 'u' | 'e' | 'o' | 'n' | '-'）。
 * 用于 OpenUtau VCV 连续音：例如前一个音是「か」，下一个音是「し」，
 * 则下一个音优先匹配「a し」而非孤立的「し」。
 */
export function extractVowel(lyric) {
  const raw = String(lyric ?? '').trim();
  if (!raw || raw === '-' || raw.toUpperCase() === 'R') return '-';
  // 如果已是 VCV 别名（如 "a か"），取最后一段
  const parts = raw.split(/\s+/);
  const tail = parts[parts.length - 1].replace(/^[\-–—＊*·・$~]+/, '');
  // 从末尾向前找第一个假名元音
  const chars = [...tail];
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const v = KANA_TO_VOWEL.get(chars[i]);
    if (v) return v;
  }
  // 罗马音 / 拼音 / 拉丁字母回退：取最后一个元音或 n
  const lower = tail.toLowerCase();
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    const ch = lower[i];
    if ('aeiou'.includes(ch)) return ch;
    if (ch === 'n') return 'n';
  }
  return '-';
}
