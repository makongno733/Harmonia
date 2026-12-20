// 多语言歌词 → 声库别名候选的回归测试。
// 这些断言只覆盖「候选是怎么算出来的」，不代表某个声库真的有这些别名——
// 真实发音仍取决于声库内容（原词永远排在候选第一位）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { VOCAL_LANGUAGES, phonemize, hangulToLatin, cyrillicToLatin, deaccent } from '../src/vocal/phonemes.mjs';

const SAMPLES = {
  ja: 'きゃく',
  zh: 'ni hao',
  en: 'hello',
  fr: 'bonjour',
  de: 'schön',
  it: 'ciao',
  es: 'hola',
  pt: 'olá',
  latin: 'merhaba',
  ru: 'привет',
  ko: '안녕',
  raw: '你好'
};

test('语言列表：每种语言都有样例，且都能产出候选', () => {
  assert.ok(VOCAL_LANGUAGES.length >= 12, `语言条目只有 ${VOCAL_LANGUAGES.length} 个`);
  for (const language of VOCAL_LANGUAGES) {
    const sample = SAMPLES[language.id];
    assert.ok(sample, `${language.id} 缺少测试样例`);
    const candidates = phonemize(sample, language.id);
    assert.ok(candidates.length > 0, `${language.id} 没有产出任何候选`);
    assert.equal(candidates[0], sample, `${language.id} 的候选首项应该是原词`);
  }
});

test('日语：假名按音节拆开，片假名先转平假名', () => {
  const candidates = phonemize('キャク', 'ja');
  assert.ok(candidates.includes('きゃく'));
  assert.ok(candidates.includes('きゃ'));
  assert.ok(candidates.includes('く'));
});

test('日语：罗马音能转成假名', () => {
  const candidates = phonemize('kyaku', 'ja');
  assert.ok(candidates.includes('きゃく'));
});

test('中文：拼音拆声母与韵母，汉字原样保留', () => {
  const pinyin = phonemize('zhong guo', 'zh');
  assert.ok(pinyin.includes('zhong'));
  assert.ok(pinyin.includes('zh'));
  assert.ok(pinyin.includes('ong'));
  const hanzi = phonemize('中国', 'zh');
  assert.ok(hanzi.includes('中国'), '汉字原词应该保留');
  assert.ok(hanzi.includes('中'), '汉字声库常按单字存别名');
});

test('拉丁系语言：重音符号被去掉，仍能拆出 CV 片段', () => {
  assert.equal(deaccent('schön'), 'schon');
  const candidates = phonemize('schön', 'de');
  assert.ok(candidates.includes('scho'));
  assert.ok(candidates.includes('schon'));
  const portuguese = phonemize('olá', 'pt');
  assert.ok(portuguese.includes('ola'));
});

test('俄语：西里尔字母转写成拉丁近似', () => {
  assert.equal(cyrillicToLatin('привет'), 'privet');
  const candidates = phonemize('привет', 'ru');
  assert.ok(candidates.includes('privet'));
  assert.ok(candidates.includes('ve'));
});

test('韩语：谚文按首/中/终声拼成拉丁转写', () => {
  assert.equal(hangulToLatin('안녕'), 'annyeong');
  assert.equal(hangulToLatin('안녕하세요'), 'annyeonghaseyo');
  const candidates = phonemize('안녕', 'ko');
  assert.ok(candidates.includes('annyeong'));
});

test('原样模式：原词与单字都在候选里，不做转写', () => {
  const candidates = phonemize('你好', 'raw');
  assert.equal(candidates[0], '你好');
  assert.ok(candidates.includes('你'));
  assert.ok(candidates.includes('好'));
});

test('未知语言回退到日语规则，空歌词返回空数组', () => {
  assert.deepEqual(phonemize('', 'xx'), []);
  assert.deepEqual(phonemize('   ', 'ko'), []);
  const fallback = phonemize('きゃく', 'xx');
  assert.ok(fallback.includes('きゃ'));
});

test('候选去重且不含空串', () => {
  const candidates = phonemize('ni hao', 'zh');
  assert.equal(new Set(candidates).size, candidates.length);
  assert.ok(candidates.every((item) => typeof item === 'string' && item.length > 0));
});
