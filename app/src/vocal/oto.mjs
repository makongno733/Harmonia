// UTAU 声库格式：oto.ini + wav 采样。
// 这里只做“读”和“按歌词找音源”，不做 OpenUtau 的工程格式（UST/USTX）转换。
//
// oto.ini 每行：filename=alias,offset,consonant,cutoff,preutterance,overlap
// 数值单位毫秒；文件编码常见 Shift-JIS，也有 UTF-8，需要自动识别。

const ENCODINGS = ['utf-8', 'shift_jis', 'gbk'];

export function decodeOtoBytes(bytes) {
  for (const encoding of ENCODINGS) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      continue;
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

const ROMAJI = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', chi: 'ち', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を', n: 'ん', nn: 'ん'
};

const VOICED_CV = {
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ'
};

export function suggestCvAliases(symbol, aliases) {
  const consonant = symbol.toLowerCase();
  if (!/^[kgsztdnhbmpyrwf]$/.test(consonant)) return [];
  const spellings = { si: 'shi', ti: 'chi', tu: 'tsu', hu: 'fu' };
  const available = new Map(aliases.map(alias => [alias.normalize('NFKC').toLowerCase(), alias]));
  const suggestions = [];
  for (const vowel of 'aiueo') {
    const pair = consonant + vowel;
    const roman = spellings[pair] || pair;
    const kana = ROMAJI[roman] || VOICED_CV[pair];
    const katakana = kana && String.fromCharCode(kana.charCodeAt(0) + 0x60);
    const match = available.get(kana) || available.get(katakana) || available.get(roman) || available.get(pair);
    if (match) suggestions.push(match);
  }
  return [...new Set(suggestions)].slice(0, 5);
}

/** 把罗马音歌词转成假名；已经是假名或其它文字则原样返回。 */
export function lyricToKana(lyric) {
  const text = String(lyric ?? '').trim().toLowerCase();
  if (!text) return '';
  if (/^[\u3040-\u309f\u30a0-\u30ff]+$/.test(text)) return text;
  if (ROMAJI[text]) return ROMAJI[text];
  // 多音节罗马音串（如 "kasa"）逐段贪心转换
  let output = '';
  let index = 0;
  while (index < text.length) {
    let matched = null;
    for (let length = 3; length >= 1; length--) {
      const slice = text.slice(index, index + length);
      if (ROMAJI[slice]) { matched = { slice, kana: ROMAJI[slice] }; break; }
    }
    if (!matched) return String(lyric).trim();
    output += matched.kana;
    index += matched.slice.length;
  }
  return output;
}

const toSeconds = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number / 1000 : 0;
};

export function parseOto(text) {
  const entries = [];
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const file = line.slice(0, equals).trim();
    const fields = line.slice(equals + 1).split(',');
    if (fields.length < 5) continue;
    const alias = fields[0].trim() || file.replace(/^.*[\\/]/, '').replace(/\.wav$/i, '').trim();
    if (!file || !alias) continue;
    const cutoffRaw = String(fields[3] ?? '0').trim();
    const isPercent = cutoffRaw.endsWith('%');
    const cutoffValue = Number.parseFloat(cutoffRaw) || 0;
    entries.push({
      file,
      alias,
      offset: toSeconds(fields[1]),
      consonant: toSeconds(fields[2]),
      // cutoff：正值从结尾裁掉，负值表示从 offset 起保留多久；百分比留给后续扩展
      cutoff: isPercent ? null : Math.abs(cutoffValue) / 1000,
      cutoffFromEnd: !isPercent && cutoffValue >= 0,
      cutoffPercent: isPercent ? Math.abs(cutoffValue) : null,
      preutterance: toSeconds(fields[4]),
      overlap: toSeconds(fields[5] ?? fields[4] ?? 0)
    });
  }
  return entries;
}

/**
 * 按歌词找音源：精确 → 假名化 → 前缀（如 あ 匹配 あか）→ 首字符。
 * 找不到返回 null，调用方应把它计入“未命中”，不能静默跳过。
 */
import { phonemize } from './phonemes.mjs';

// 有些声库（例如 minato86）把每个别名都写成「- あ」这种带前后缀的形式，
// 直接按字面找会对不上。这里把别名规范化后再比一次：去掉开头的「- / ＊ / · / $」与多余空格，
// 并把空格后面的最后一段也当成可匹配的别名（`a あ` → `あ`）。
const ALIAS_PREFIX = /^[\s\-–—＊*·・$~]+/;
const PITCH_SUFFIX = /(?:[_\-]?[A-G][#b]?\d|\+)$/i;
function normalizeAliasText(alias) {
  return String(alias ?? '').replace(ALIAS_PREFIX, '').replace(/\s+/g, ' ').trim();
}
function stripPitchSuffix(text) {
  return String(text ?? '').replace(PITCH_SUFFIX, '').trim();
}
function aliasTail(alias) {
  const parts = normalizeAliasText(alias).split(' ');
  return parts[parts.length - 1] || '';
}
function aliasTailClean(alias) {
  return stripPitchSuffix(aliasTail(alias));
}

/** 检测声库类型：连续音 (vcv)、CVVC (cvvc) 或单音/单独音 (cv)。 */
export function detectVoicebankType(entries) {
  if (!Array.isArray(entries) || !entries.length) return 'cv';
  let vcvCount = 0;
  let vcCount = 0;
  const sample = Math.min(entries.length, 400);
  for (let i = 0; i < sample; i += 1) {
    const alias = entries[i]?.alias || '';
    if (/^[aiueon\-R]\s+\S+/.test(alias)) vcvCount += 1;
    else if (/\s+[a-z]{1,2}$/i.test(alias)) vcCount += 1;
  }
  if (vcvCount >= Math.max(3, sample * 0.08)) return 'vcv';
  if (vcCount >= Math.max(3, sample * 0.08)) return 'cvvc';
  return 'cv';
}

const OTO_INDEX_CACHE = new WeakMap();
function getOtoIndex(entries) {
  let idx = OTO_INDEX_CACHE.get(entries);
  if (idx && idx.len === entries.length) return idx;
  const byAlias = new Map();
  const byNorm = new Map();
  const byTail = new Map();
  const byTailClean = new Map();
  const byFirst = new Map();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const alias = entry.alias;
    if (!byAlias.has(alias)) byAlias.set(alias, entry);
    const norm = normalizeAliasText(alias);
    if (norm && !byNorm.has(norm)) byNorm.set(norm, entry);
    const parts = norm.split(' ');
    const tail = parts[parts.length - 1] || '';
    if (tail && !byTail.has(tail)) byTail.set(tail, entry);
    const clean = stripPitchSuffix(tail);
    if (clean && !byTailClean.has(clean)) byTailClean.set(clean, entry);
    const firstChar = alias[0];
    if (firstChar && !byFirst.has(firstChar)) byFirst.set(firstChar, entry);
  }
  idx = { len: entries.length, byAlias, byNorm, byTail, byTailClean, byFirst };
  OTO_INDEX_CACHE.set(entries, idx);
  return idx;
}

export function resolveAlias(lyric, entries, language = 'ja', options = null) {
  const text = String(lyric ?? '').trim();
  if (!text || !entries.length) return null;
  const kana = lyricToKana(text);
  const prevVowel = options?.prevVowel || '';
  const prefix = options?.prefix || '';
  const suffix = options?.suffix || '';
  const hasAffix = Boolean(prefix || suffix);

  const candidates = [text, kana, ...phonemize(text, language)].filter(Boolean);
  const uniqueCandidates = [...new Set(candidates)];
  const { byAlias, byNorm, byTail, byTailClean, byFirst } = getOtoIndex(entries);

  // 1) OpenUtau VCV 连续音 + prefix.map 前后缀精确命中（如 `a か_C4`, `- あ_C4`）
  if (prevVowel) {
    if (hasAffix) {
      for (const c of uniqueCandidates) {
        const hit = byAlias.get(`${prefix}${prevVowel} ${c}${suffix}`) || byAlias.get(`${prevVowel} ${prefix}${c}${suffix}`);
        if (hit) return hit;
      }
    }
    for (const c of uniqueCandidates) {
      const hit = byAlias.get(`${prevVowel} ${c}`);
      if (hit) return hit;
    }
    // 句首 `- あ` 回退
    if (prevVowel !== '-') {
      for (const c of uniqueCandidates) {
        const hit = byAlias.get(`- ${prefix}${c}${suffix}`) || byAlias.get(`- ${c}`);
        if (hit) return hit;
      }
    }
  }

  // 2) 带 prefix.map 前后缀的 CV 精确匹配（如 `か_C4`）
  if (hasAffix) {
    for (const c of uniqueCandidates) {
      const hit = byAlias.get(`${prefix}${c}${suffix}`);
      if (hit) return hit;
    }
  }

  // 3) 精确匹配
  for (const c of uniqueCandidates) {
    const exact = byAlias.get(c);
    if (exact) return exact;
  }

  // 4) 规范化后的完全匹配：`- あ` 能被 `あ` 命中
  for (const c of uniqueCandidates) {
    const normalized = byNorm.get(c);
    if (normalized) return normalized;
  }

  // 5) 空格分段的最后一段：CVVC/VCV 里的 `a あ`、`- あ`、`- chang_A4` 都能命中
  for (const c of uniqueCandidates) {
    const tail = byTail.get(c);
    if (tail) return tail;
  }
  for (const c of uniqueCandidates) {
    const tailClean = byTailClean.get(c);
    if (tailClean) return tailClean;
  }

  // 6) 前缀 / 首字符回退
  for (const c of uniqueCandidates) {
    const prefixHit = entries.find((entry) => entry.alias.startsWith(c));
    if (prefixHit) return prefixHit;
    const startsWithEntry = entries.find((entry) => c.startsWith(entry.alias));
    if (startsWithEntry) return startsWithEntry;
  }
  const first = [...(kana || text)][0];
  return byFirst.get(first) || null;
}

/** 声库内容指纹：用文件名、大小与 oto 内容摘要，判断缓存是否失效。 */
export function voicebankFingerprint({ name, files, otoText }) {
  const fileList = [...(files || [])].sort().join('|');
  let hash = 2166136261;
  const seed = `${name}::${fileList}::${otoText}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${name}-${(hash >>> 0).toString(16)}-${(files || []).length}`;
}
