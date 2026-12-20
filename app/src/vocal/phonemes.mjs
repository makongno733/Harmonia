// 多语言歌词 → 声库别名候选。
//
// 说明（诚实边界）：这不是完整的音素合成，而是把各种语言的书写形式拆成
// 「声母 + 韵母」这类 CV / VC 片段，再去匹配声库里真实存在的别名。
// 日语命中率最高（直接 kana / romaji）；中文只支持拼音输入（不内置汉字字典）；
// 拉丁系语言（英/法/德/意/西/葡/其他）用拼写规则近似；俄语做西里尔转写；
// 韩语按谚文拆字转写。**原词永远排在候选第一位**，所以只要声库里有对应别名
// （例如中文声库存汉字、韩语声库存谚文），即使不做转写也能命中。

const JA_ROMAJI = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', shi: 'し', su: 'す', se: 'せ', so: 'そ', ta: 'た', chi: 'ち', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の', ha: 'は', hi: 'ひ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も', ya: 'や', yu: 'ゆ', yo: 'よ', ra: 'ら', ri: 'り',
  ru: 'る', re: 'れ', ro: 'ろ', wa: 'わ', wo: 'を', n: 'ん', ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ', da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ', hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ'
};

const KATAKANA_TO_HIRAGANA = (text) => text.replace(/[\u30a1-\u30f6]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));

const SMALL_KANA = 'ゃゅょぁぃぅぇぉゎ';

/** 把假名拆成可匹配 CV 声库的音节（きゃ 作为一个整体）。 */
export function kanaSyllables(text) {
  const kana = KATAKANA_TO_HIRAGANA(String(text || ''));
  const output = [];
  for (let index = 0; index < kana.length; index += 1) {
    const char = kana[index];
    if (!/[\u3041-\u309f]/.test(char)) continue;
    const next = kana[index + 1];
    if (next && SMALL_KANA.includes(next)) { output.push(char + next); index += 1; continue; }
    output.push(char);
  }
  return output;
}

/** 拼音 → 声母 + 韵母（不带声调）。 */
const PINYIN_INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'];

export function stripTones(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[āáǎà]/g, 'a').replace(/[ēéěè]/g, 'e').replace(/[īíǐì]/g, 'i')
    .replace(/[ōóǒò]/g, 'o').replace(/[ūúǔù]/g, 'u').replace(/[ǖǘǚǜü]/g, 'v')
    .normalize('NFC');
}

function pinyinSyllable(syllable) {
  const plain = stripTones(syllable).replace(/[^a-zv]/gi, '').toLowerCase();
  if (!plain) return [];
  const initial = PINYIN_INITIALS.find((item) => plain.startsWith(item)) || '';
  const final = plain.slice(initial.length);
  const out = [];
  if (initial) out.push(initial);
  if (final) out.push(final);
  out.push(plain);
  return out;
}

/** 英文拼写 → 近似 CV 片段。 */
function englishChunks(word) {
  const text = String(word || '').toLowerCase().replace(/[^a-z']/g, '');
  if (!text) return [];
  const chunks = [];
  const vowels = 'aeiouy';
  let buffer = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    buffer += char;
    const isVowel = vowels.includes(char);
    const nextIsVowel = index + 1 < text.length && vowels.includes(text[index + 1]);
    if (isVowel && nextIsVowel) continue;          // 双元音先攒着
    if (isVowel || index === text.length - 1) { chunks.push(buffer); buffer = ''; }
  }
  if (buffer) chunks.push(buffer);
  const candidates = [];
  for (const chunk of chunks) {
    candidates.push(chunk);
    const leadingVowel = chunk.match(/^[aeiouy]+/);
    if (leadingVowel) candidates.push(leadingVowel[0]);
    const trailingVowel = chunk.match(/[aeiouy]+$/);
    if (trailingVowel) candidates.push(trailingVowel[0]);
  }
  candidates.push(text);
  return [...new Set(candidates)];
}

/** 法语拼写 → 近似 CV 片段（鼻化元音、结尾辅音不发音）。 */
function frenchChunks(word) {
  let text = String(word || '').toLowerCase().replace(/[^a-zà-ÿ'’-]/g, '');
  if (!text) return [];
  text = text.replace(/(ent|es|e)$/g, '').replace(/[tdsxz]$/g, '');
  const nasals = ['ain', 'ein', 'oin', 'an', 'en', 'in', 'on', 'un', 'am', 'em', 'om', 'um'];
  const candidates = [];
  let rest = text;
  while (rest.length) {
    const nasal = nasals.find((item) => rest.startsWith(item));
    if (nasal) { candidates.push(nasal, nasal[0] + 'n'); rest = rest.slice(nasal.length); continue; }
    const cluster = rest.match(/^[bcdfghjklmnpqrstvwxz]{1,3}/);
    if (cluster) { candidates.push(cluster[0], cluster[0].slice(0, 1)); rest = rest.slice(cluster[0].length); continue; }
    const vowel = rest.match(/^[aeiouyàâäéèêëîïôöùûüœ]+/);
    if (vowel) { candidates.push(vowel[0], vowel[0].slice(0, 1)); rest = rest.slice(vowel[0].length); continue; }
    rest = rest.slice(1);
  }
  candidates.push(text);
  return [...new Set(candidates)];
}

/**
 * 把一句歌词拆成「别名候选」列表（按优先级）。
 * @param {string} text
 * @param {'ja'|'zh'|'en'|'fr'} language
 */
export function phonemize(text, language = 'ja') {
  const raw = String(text ?? '').trim();
  if (!raw) return [];
  const lang = LANGUAGE_IDS.has(language) ? language : 'ja';
  const candidates = [raw];

  if (lang === 'ja') {
    const hira = KATAKANA_TO_HIRAGANA(raw);
    candidates.push(hira);
    candidates.push(...kanaSyllables(hira));
    const romaji = raw.toLowerCase().replace(/[^a-z]/g, '');
    if (romaji) {
      candidates.push(romaji);
      let index = 0;
      let joined = '';
      while (index < romaji.length) {
        let matched = null;
        for (let length = 3; length >= 1; length -= 1) {
          const piece = romaji.slice(index, index + length);
          if (JA_ROMAJI[piece]) { matched = piece; break; }
        }
        if (matched) { candidates.push(JA_ROMAJI[matched]); joined += JA_ROMAJI[matched]; index += matched.length; }
        else index += 1;
      }
      // 整串拼出来的假名（kyaku → きゃく）：有些声库按整词存别名
      if (joined) candidates.push(joined);
    }
  } else if (lang === 'zh') {
    const syllables = raw.split(/[\s'’·-]+/).filter(Boolean);
    for (const syllable of syllables) candidates.push(...pinyinSyllable(syllable));
    // 直接写汉字的情况：声库若按汉字存别名，原词/单字就能命中（不内置汉字→拼音字典）
    if (/[\u3400-\u9fff]/.test(raw)) candidates.push(...rawChunks(raw));
  } else if (lang === 'en') {
    for (const word of raw.split(/\s+/)) candidates.push(...englishChunks(word));
  } else if (lang === 'fr') {
    for (const word of raw.split(/\s+/)) candidates.push(...frenchChunks(word));
  } else if (lang === 'de' || lang === 'it' || lang === 'es' || lang === 'pt' || lang === 'latin') {
    for (const word of raw.split(/\s+/)) candidates.push(...latinChunks(word));
  } else if (lang === 'ru') {
    const latin = cyrillicToLatin(raw);
    candidates.push(latin);
    for (const word of latin.split(/\s+/)) candidates.push(...latinChunks(word));
    candidates.push(...rawChunks(raw));
  } else if (lang === 'ko') {
    const latin = hangulToLatin(raw);
    candidates.push(latin);
    for (const word of latin.split(/\s+/)) candidates.push(...latinChunks(word));
    candidates.push(...rawChunks(raw));
  } else if (lang === 'raw') {
    candidates.push(...rawChunks(raw));
  }
  return [...new Set(candidates.filter(Boolean))];
}

/** 语言标签（界面用）。填词本身不限语言，这里只影响「歌词 → 声库别名」的推导方式。 */
export const VOCAL_LANGUAGES = [
  { id: 'ja', name: '日语', hint: '假名 / 罗马音' },
  { id: 'zh', name: '中文', hint: '拼音（不含声调）' },
  { id: 'en', name: '英语', hint: '拼写近似' },
  { id: 'fr', name: '法语', hint: '拼写近似' },
  { id: 'de', name: '德语', hint: '拼写近似' },
  { id: 'it', name: '意大利语', hint: '拼写近似' },
  { id: 'es', name: '西班牙语', hint: '拼写近似' },
  { id: 'pt', name: '葡萄牙语', hint: '拼写近似' },
  { id: 'latin', name: '其他拉丁字母语言', hint: '拼写近似' },
  { id: 'ru', name: '俄语', hint: '西里尔转写' },
  { id: 'ko', name: '韩语', hint: '谚文转写' },
  { id: 'raw', name: '其他（原样匹配）', hint: '不做转写，直接用原词' }
];

const LANGUAGE_IDS = new Set(VOCAL_LANGUAGES.map((item) => item.id));

/** 去掉重音符号：é → e、ü → u，便于拉丁系语言共用拼写规则。 */
export function deaccent(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

// 西里尔字母 → 拉丁近似（读法优先，不追求正字法）。
const CYRILLIC_TO_LATIN = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i',
  й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't',
  у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'i',
  ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g'
};
export function cyrillicToLatin(text) {
  return [...String(text ?? '').toLowerCase()]
    .map((char) => (char in CYRILLIC_TO_LATIN ? CYRILLIC_TO_LATIN[char] : char))
    .join('');
}

// 谚文 → 拉丁近似（首／中／终声三张表，按「一个字 = 一个音节」拼）。
const HANGUL_INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const HANGUL_MEDIAL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const HANGUL_FINAL = ['', 'k', 'k', 'ks', 'n', 'nj', 'nh', 't', 'l', 'lk', 'lm', 'lb', 'ls', 'lt', 'lp', 'lh', 'm', 'b', 'bs', 's', 'ss', 'ng', 'j', 'ch', 'k', 't', 'p', 'h'];
export function hangulToLatin(text) {
  return [...String(text ?? '')].map((char) => {
    const code = char.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) return char;
    const index = code - 0xac00;
    return HANGUL_INITIAL[Math.floor(index / 588)] + HANGUL_MEDIAL[Math.floor((index % 588) / 28)] + HANGUL_FINAL[index % 28];
  }).join('');
}

/** 通用拉丁拼写规则：任何拉丁字母语言都能拆出可匹配的 CV 片段（英/法有更细的专用规则）。 */
function latinChunks(word) {
  const text = deaccent(word).toLowerCase().replace(/[^a-z']/g, '');
  if (!text) return [];
  return englishChunks(text);
}

/** 不转写时用：按空白/标点切词，再补每个字（中文、韩文声库常按单字存别名）。 */
function rawChunks(text) {
  const words = String(text ?? '').split(/[\s,，、。.!?！？;；:：/\\|·・]+/).filter(Boolean);
  const out = [...words];
  for (const word of words) {
    const chars = [...word];
    if (chars.length > 1 && chars.length <= 8) out.push(...chars);
  }
  return out;
}
