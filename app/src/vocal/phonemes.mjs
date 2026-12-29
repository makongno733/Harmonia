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

// 假名 → 罗马音与近似中文拼音映射（让中文/英文声库如笔墨久美 Kumi、Matteo 也能清晰演唱日语假名歌词）
const KANA_TO_ROMAJI = Object.freeze({
  ...Object.fromEntries(Object.entries(JA_ROMAJI).map(([rom, kana]) => [kana, rom])),
  を: 'o', ぢ: 'ji', づ: 'zu', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
  ふぁ: 'fa', ふぃ: 'fi', ふぇ: 'fe', ふぉ: 'fo',
  てぃ: 'ti', でぃ: 'di', とぅ: 'tu', どぅ: 'du',
  うぃ: 'wi', うぇ: 'we', うぉ: 'wo',
  つぁ: 'tsa', つぃ: 'tsi', つぇ: 'tse', つぉ: 'tso',
  じゃ: 'ja', じゅ: 'ju', じぇ: 'je', じょ: 'jo',
  ぎゃ: 'gya', ぎゅ: 'gyu', ぎょ: 'gyo',
  びゃ: 'bya', びゅ: 'byu', びょ: 'byo',
  ぴゃ: 'pya', ぴゅ: 'pyu', ぴょ: 'pyo',
  みゃ: 'mya', みゅ: 'myu', みょ: 'myo'
});

const ROMAJI_TO_PINYIN_FALLBACK = Object.freeze({
  tsu: ['cu', 'su', 'tu', 'u'],
  shi: ['xi', 'shi', 'si', 'i'],
  chi: ['qi', 'chi', 'ci', 'i'],
  ji: ['ji', 'zi', 'i'],
  ja: ['jia', 'zha', 'a'],
  ju: ['ju', 'zhu', 'u'],
  jo: ['jiao', 'zhao', 'o'],
  sha: ['xia', 'sha', 'a'],
  shu: ['xu', 'shu', 'u'],
  sho: ['xiao', 'shao', 'o'],
  cha: ['qia', 'cha', 'a'],
  chu: ['qu', 'chu', 'u'],
  cho: ['qiao', 'chao', 'o'],
  ki: ['ji', 'qi', 'i'],
  ko: ['kou', 'ke', 'o'],
  no: ['nou', 'ne', 'o'],
  to: ['tou', 'te', 'o'],
  do: ['dou', 'de', 'o'],
  ro: ['lou', 'le', 'o'],
  so: ['sou', 'se', 'o'],
  zo: ['zou', 'ze', 'o'],
  ho: ['hou', 'he', 'o'],
  go: ['gou', 'ge', 'o'],
  ra: ['la', 'a'], ri: ['li', 'i'], ru: ['lu', 'u'], re: ['le', 'e'],
  ra0: ['la'],
  n: ['en', 'n'],
  nn: ['en', 'n']
});

export function kanaToRomajiCandidates(text) {
  const syls = kanaSyllables(text);
  if (!syls.length) return [];
  const out = [];
  let joined = '';
  for (const s of syls) {
    const rom = KANA_TO_ROMAJI[s] || (s.length > 1 ? KANA_TO_ROMAJI[s[0]] : '') || '';
    if (!rom) continue;
    out.push(rom);
    joined += rom;
    const pyAlts = ROMAJI_TO_PINYIN_FALLBACK[rom];
    if (pyAlts) out.push(...pyAlts);
    else if (rom.startsWith('r') && rom.length >= 2) out.push('l' + rom.slice(1));
    const vMatch = rom.match(/[aeiou]$/);
    if (vMatch) out.push(vMatch[0]);
  }
  if (joined && syls.length > 1) out.push(joined);
  return out;
}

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
    .replace(/[ǖǘǚǜü]/g, 'v')
    .replace(/[ǕǗǙǛÜ]/g, 'V')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[āáǎà]/g, 'a').replace(/[ēéěè]/g, 'e').replace(/[īíǐì]/g, 'i')
    .replace(/[ōóǒò]/g, 'o').replace(/[ūúǔù]/g, 'u')
    .normalize('NFC');
}

function pinyinSyllable(syllable) {
  const plain = stripTones(syllable).replace(/[^a-zv]/gi, '').toLowerCase();
  if (!plain) return [];
  const initial = PINYIN_INITIALS.find((item) => plain.startsWith(item)) || '';
  const final = plain.slice(initial.length);
  // 完整音节（如 chang / deng / zhao）永远优先于拆开的韵母/声母，避免中文声库丢掉声母！
  const out = [plain];
  if (final && final !== plain) out.push(final);
  if (initial && initial !== plain) out.push(initial);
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

  const appendHanziCandidates = () => {
    candidates.push(...rawChunks(raw));
    for (const ch of [...raw]) {
      if (!/[\u3400-\u9fff]/.test(ch)) continue;
      const py = HANZI_TO_PINYIN[ch];
      if (py) {
        candidates.push(...pinyinSyllable(py));
        candidates.push(...pinyinToKana(py));
      } else {
        // 未收录生僻字兜底：按字符码点映射稳定元音，避免切歌姬/填新词时静默丢音
        const fallbackVowels = [['a', 'あ'], ['i', 'い'], ['u', 'う'], ['e', 'え'], ['o', 'お']];
        const [vLat, vKana] = fallbackVowels[(ch.codePointAt(0) || 0) % 5];
        candidates.push(vLat, vKana);
      }
    }
  };

  const appendKanaCandidates = () => {
    const hira = KATAKANA_TO_HIRAGANA(raw);
    candidates.push(hira);
    candidates.push(...kanaSyllables(hira));
    candidates.push(...kanaToRomajiCandidates(hira));
  };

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
    candidates.push(...kanaToRomajiCandidates(hira));
  } else if (lang === 'zh') {
    const syllables = raw.split(/[\s'’·-]+/).filter(Boolean);
    for (const syllable of syllables) candidates.push(...pinyinSyllable(syllable));
    // 直接写汉字的情况：先保留原字（命中原生中文声库），再转拼音与跨语种假名近似（让重音 Teto 等日语声库也能清晰唱中文！）
    if (/[\u3400-\u9fff]/.test(raw)) {
      appendHanziCandidates();
    }
    for (const syllable of syllables) candidates.push(...pinyinToKana(syllable));
  } else if (lang === 'en') {
    for (const word of raw.split(/\s+/)) {
      candidates.push(...englishChunks(word));
      candidates.push(...latinToKana(word));
    }
  } else if (lang === 'fr') {
    for (const word of raw.split(/\s+/)) {
      candidates.push(...frenchChunks(word));
      candidates.push(...latinToKana(word));
    }
  } else if (lang === 'de' || lang === 'it' || lang === 'es' || lang === 'pt' || lang === 'latin') {
    for (const word of raw.split(/\s+/)) {
      candidates.push(...latinChunks(word));
      candidates.push(...latinToKana(word));
    }
  } else if (lang === 'ru') {
    const latin = cyrillicToLatin(raw);
    candidates.push(latin);
    for (const word of latin.split(/\s+/)) {
      candidates.push(...latinChunks(word));
      candidates.push(...latinToKana(word));
    }
    candidates.push(...rawChunks(raw));
  } else if (lang === 'ko') {
    const latin = hangulToLatin(raw);
    candidates.push(latin);
    for (const word of latin.split(/\s+/)) {
      candidates.push(...latinChunks(word));
      candidates.push(...latinToKana(word));
    }
    candidates.push(...rawChunks(raw));
  } else if (lang === 'raw') {
    candidates.push(...rawChunks(raw));
  }

  // 跨语种自动识别兜底（原样模式 raw 除外）：切换歌姬或声库语种与歌词文字不一致时，绝不丢音静音！
  if (lang !== 'raw') {
    if (lang !== 'zh' && /[\u3400-\u9fff]/.test(raw)) appendHanziCandidates();
    if (lang !== 'ja' && /[\u3040-\u30ff]/.test(raw)) appendKanaCandidates();
    if (lang !== 'ko' && /[\uac00-\ud7a3]/.test(raw)) {
      const latin = hangulToLatin(raw);
      candidates.push(latin);
      for (const word of latin.split(/\s+/)) {
        candidates.push(...latinChunks(word));
        candidates.push(...latinToKana(word));
      }
    }
    if (lang !== 'ru' && /[\u0400-\u04ff]/.test(raw)) {
      const latin = cyrillicToLatin(raw);
      candidates.push(latin);
      for (const word of latin.split(/\s+/)) {
        candidates.push(...latinChunks(word));
        candidates.push(...latinToKana(word));
      }
    }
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

// 常用歌词汉字 → 拼音表（使重音 Teto 等日语声库也能流畅唱中文歌词，且优先兼容原生中文声库）
const HANZI_TO_PINYIN = {
  你:'ni',我:'wo',他:'ta',她:'ta',它:'ta',的:'de',了:'le',是:'shi',在:'zai',有:'you',不:'bu',这:'zhe',那:'na',
  人:'ren',一:'yi',二:'er',三:'san',四:'si',五:'wu',六:'liu',七:'qi',八:'ba',九:'jiu',十:'shi',百:'bai',千:'qian',万:'wan',
  爱:'ai',梦:'meng',风:'feng',月:'yue',星:'xing',光:'guang',海:'hai',天:'tian',空:'kong',夜:'ye',云:'yun',雨:'yu',雪:'xue',
  花:'hua',心:'xin',手:'shou',眼:'yan',泪:'lei',声:'sheng',音:'yin',歌:'ge',唱:'chang',笑:'xiao',哭:'ku',走:'zou',来:'lai',
  去:'qu',回:'hui',到:'dao',想:'xiang',念:'nian',忘:'wang',记:'ji',永:'yong',远:'yuan',时:'shi',间:'jian',年:'nian',岁:'sui',
  春:'chun',夏:'xia',秋:'qiu',冬:'dong',黑:'hei',白:'bai',红:'hong',蓝:'lan',青:'qing',紫:'zi',金:'jin',银:'yin',
  世:'shi',界:'jie',未:'wei',希:'xi',望:'wang',自:'zi',由:'you',孤:'gu',独:'du',温:'wen',柔:'rou',美:'mei',丽:'li',
  快:'kuai',乐:'le',悲:'bei',伤:'shang',忆:'yi',相:'xiang',遇:'yu',离:'li',开:'kai',等:'deng',待:'dai',守:'shou',护:'hu',
  奇:'qi',迹:'ji',魔:'mo',法:'fa',闪:'shan',耀:'yao',燃:'ran',烧:'shao',飞:'fei',翔:'xiang',好:'hao',吗:'ma',吧:'ba',呢:'ne',
  啊:'a',呀:'ya',哦:'o',嗯:'en',啦:'la',哈:'ha',再:'zai',见:'jian',说:'shuo',听:'ting',看:'kan',知:'zhi',道:'dao',明:'ming',
  日:'ri',今:'jin',昨:'zuo',早:'zao',晚:'wan',晨:'chen',暮:'mu',阳:'yang',影:'ying',火:'huo',水:'shui',山:'shan',河:'he',
  路:'lu',门:'men',窗:'chuang',灯:'deng',城:'cheng',街:'jie',落:'luo',吹:'chui',起:'qi',停:'ting',住:'zhu',下:'xia',
  上:'shang',前:'qian',后:'hou',左:'zuo',右:'you',中:'zhong',里:'li',外:'wai',边:'bian',头:'tou',尾:'wei',
  谁:'shei',什:'shen',么:'me',为:'wei',何:'he',如:'ru',果:'guo',就:'jiu',也:'ye',都:'dou',还:'hai',会:'hui',能:'neng',
  要:'yao',愿:'yuan',给:'gei',把:'ba',被:'bei',让:'rang',和:'he',与:'yu',同:'tong',共:'gong',只:'zhi',因:'yin',
  向:'xiang',着:'zhe',过:'guo',完:'wan',全:'quan',真:'zhen',很:'hen',太:'tai',最:'zui',更:'geng',多:'duo',少:'shao',
  大:'da',小:'xiao',长:'chang',短:'duan',高:'gao',低:'di',深:'shen',浅:'qian',轻:'qing',重:'zhong',冷:'leng',暖:'nuan',
  甜:'tian',苦:'ku',酸:'suan',痛:'tong',醉:'zui',醒:'xing',睡:'shui',幻:'huan',灵:'ling',魂:'hun',命:'ming',运:'yun',
  神:'shen',仙:'xian',樱:'ying',蝶:'die',羽:'yu',翼:'yi',剑:'jian',琴:'qin',弦:'xian',律:'lv',调:'diao',拍:'pai',舞:'wu',
  // 国风 / 黄金年代中文术力口扩展字表（覆盖千灯破晓录与常用古风叙事词）
  安:'an',色:'se',照:'zhao',亮:'liang',背:'bei',锋:'feng',鞘:'qiao',酒:'jiu',馆:'guan',鼓:'gu',敲:'qiao',闯:'chuang',霄:'xiao',
  折:'zhe',扇:'shan',摇:'yao',清:'qing',漫:'man',化:'hua',作:'zuo',谣:'yao',悬:'xuan',铜:'tong',号:'hao',响:'xiang',端:'duan',
  招:'zhao',算:'suan',飘:'piao',底:'di',焰:'yan',从:'cong',熄:'xi',灭:'mie',拉:'la',奔:'ben',地:'di',鸣:'ming',斩:'zhan',
  破:'po',指:'zhi',苍:'cang',穹:'qiong',勾:'gou',誓:'shi',纵:'zong',身:'shen',跃:'yue',入:'ru',翻:'fan',涌:'yong',阴:'yin',
  流:'liu',转:'zhuan',晓:'xiao',之:'zhi',结:'jie',东:'dong',浪:'lang',蓬:'peng',莱:'lai',阁:'ge',檐:'yan',古:'gu',筝:'zheng',
  拨:'bo',乱:'luan',铃:'ling',曲:'qu',惊:'jing',动:'dong',荒:'huang',管:'guan',妖:'yao',迷:'mi',雾:'wu',并:'bing',肩:'jian',
  行:'xing',无:'wu',所:'suo',畏:'wei',惧:'ju',言:'yan',刻:'ke',此:'ci',燎:'liao',原:'yuan',阑:'lan',珊:'shan',首:'shou',
  微:'wei',尖:'jian',冲:'chong',迎:'ying',接:'jie',黎:'li',直:'zhi',西:'xi',南:'nan',北:'bei',霜:'shuang',岚:'lan',烟:'yan',
  侠:'xia',龙:'long',凤:'feng',狐:'hu',墨:'mo',画:'hua',诗:'shi',茶:'cha',尘:'chen',缘:'yuan',劫:'jie'
};

const DAKUTEN_FALLBACK = {
  が:'か',ぎ:'き',ぐ:'く',げ:'け',ご:'こ',ざ:'さ',じ:'し',ず:'す',ぜ:'せ',ぞ:'そ',
  だ:'た',ぢ:'ち',づ:'つ',で:'て',ど:'と',ば:'は',び:'ひ',ぶ:'ふ',べ:'へ',ぼ:'ほ',
  ぱ:'は',ぴ:'ひ',ぷ:'ふ',ぺ:'へ',ぽ:'ほ',を:'お'
};

const PINYIN_INIT_TO_KANA_ROW = {
  '': ['あ','い','う','え','お'],
  b: ['ば','び','ぶ','べ','ぼ'], p: ['ぱ','ぴ','ぷ','ぺ','ぽ'],
  m: ['ま','み','む','め','も'], f: ['ふぁ','ふぃ','ふ','ふぇ','ふぉ'],
  d: ['だ','でぃ','どぅ','で','ど'], t: ['た','てぃ','とぅ','て','と'],
  n: ['な','に','ぬ','ね','の'], l: ['ら','り','る','れ','ろ'],
  g: ['が','ぎ','ぐ','げ','ご'], k: ['か','き','く','け','こ'],
  h: ['は','ひ','ふ','へ','ほ'],
  j: ['じゃ','じ','じゅ','じぇ','じょ'], q: ['ちゃ','ち','ちゅ','ちぇ','ちょ'], x: ['しゃ','し','しゅ','しぇ','しょ'],
  zh: ['じゃ','じ','じゅ','じぇ','じょ'], ch: ['ちゃ','ち','ちゅ','ちぇ','ちょ'], sh: ['しゃ','し','しゅ','しぇ','しょ'],
  r: ['ら','り','る','れ','ろ'],
  z: ['ざ','じ','ず','ぜ','ぞ'], c: ['つぁ','ち','つ','つぇ','つぉ'], s: ['さ','し','す','せ','そ'],
  y: ['や','い','ゆ','いぇ','よ'], w: ['わ','うぃ','う','うぇ','を']
};

/** 拼音 → 近似日语假名（让重音 Teto 等日语 UTAU 声库能自然演唱中文）。 */
export function pinyinToKana(syllable) {
  const plain = stripTones(syllable).replace(/[^a-zv]/gi, '').toLowerCase();
  if (!plain) return [];
  const init = PINYIN_INITIALS.find((item) => plain.startsWith(item)) || '';
  const fin = plain.slice(init.length);
  const row = PINYIN_INIT_TO_KANA_ROW[init] || PINYIN_INIT_TO_KANA_ROW[''];
  let vIdx = 0;
  if (/^(i|in|ing)$/.test(fin) || fin === '') vIdx = 1;
  else if (/^(u|un|v|vn|ue|iu|ou|ong)$/.test(fin)) vIdx = fin === 'ou' || fin === 'ong' ? 4 : 2;
  else if (/^(e|ei|en|eng|ie|ye|er)$/.test(fin)) vIdx = 3;
  else if (/^(o|uo|ao)$/.test(fin)) vIdx = 4;
  else if (/^(a|ai|an|ang|ia|ian|iang|ua|uai|uan|uang)$/.test(fin)) vIdx = 0;
  const primary = row[vIdx] || row[0];
  const fallbackSimple = primary.length > 1 ? primary[0] : '';
  const unvoiced = DAKUTEN_FALLBACK[primary] || DAKUTEN_FALLBACK[fallbackSimple] || '';
  return [primary, fallbackSimple, unvoiced].filter(Boolean);
}

const EN_WORD_KANA = {
  hello:'へ', world:'わ', love:'ら', you:'ゆ', me:'み', my:'ま', sky:'す', star:'た',
  night:'な', light:'ら', dream:'ど', song:'そ', sing:'し', heart:'は', time:'た',
  fly:'ふ', high:'は', free:'ふ', fire:'ふぁ', wind:'うぃ', rain:'れ', snow:'す',
  moon:'む', sun:'さ', day:'で', way:'うぇ', stay:'す', say:'せ', play:'ぷ',
  blue:'ぶ', red:'れ', white:'わ', dark:'だ', soul:'そ', voice:'ぼ', eyes:'あ',
  forever:'ふぉ', never:'ね', ever:'え', always:'お', feel:'ふぃ', see:'し', be:'び'
};

/** 英语/拉丁音节 → 近似日语假名（让 Teto 等日语声库也能唱英语/韩语/法语）。 */
export function latinToKana(word) {
  const clean = deaccent(word).toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return [];
  if (EN_WORD_KANA[clean]) {
    const k0 = EN_WORD_KANA[clean];
    return [k0, k0.length > 1 ? k0[0] : '', DAKUTEN_FALLBACK[k0] || ''].filter(Boolean);
  }
  if (JA_ROMAJI[clean]) return [JA_ROMAJI[clean]];
  const m = clean.match(/^([bcdfghjklmnpqrstvwxz]{0,2})([aeiouy]+)/);
  if (!m) return ['あ'];
  const c = m[1];
  const v = m[2][0];
  const vMap = { a: 0, i: 1, y: 1, u: 2, e: 3, o: 4 };
  const cMap = {
    '': ['あ','い','う','え','お'],
    k: ['か','き','く','け','こ'], c: ['か','し','く','せ','こ'], g: ['が','ぎ','ぐ','げ','ご'],
    s: ['さ','し','す','せ','そ'], sh: ['しゃ','し','しゅ','しぇ','しょ'], z: ['ざ','じ','ず','ぜ','ぞ'],
    t: ['た','ち','つ','て','と'], th: ['さ','し','す','せ','そ'], ch: ['ちゃ','ち','ちゅ','ちぇ','ちょ'],
    d: ['だ','でぃ','どぅ','で','ど'], n: ['な','に','ぬ','ね','の'],
    h: ['は','ひ','ふ','へ','ほ'], f: ['ふぁ','ふぃ','ふ','ふぇ','ふぉ'],
    p: ['ぱ','ぴ','ぷ','ぺ','ぽ'], b: ['ば','び','ぶ','べ','ぼ'], v: ['ば','び','ぶ','べ','ぼ'],
    m: ['ま','み','む','め','も'], r: ['ら','り','る','れ','ろ'], l: ['ら','り','る','れ','ろ'],
    w: ['わ','うぃ','う','うぇ','を'], j: ['じゃ','じ','じゅ','じぇ','じょ'], y: ['や','い','ゆ','いぇ','よ']
  };
  const row = cMap[c] || cMap[c[0]] || cMap[''];
  const k = row[vMap[v] ?? 0] || 'あ';
  return [k, k.length > 1 ? k[0] : ''].filter(Boolean);
}
