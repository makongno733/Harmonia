import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VOCAL_STYLE_PRESETS,
  VOCAL_STYLE_CATEGORIES,
  presetStyleFor,
  normalizeVocalStyle,
  planPitchCurve,
  pitchOffsetAt,
  applyAutoVocalExpression,
  tokenizeSmartLyrics
} from '../src/vocal/pitch.mjs';
import {
  BUILTIN_SINGERS,
  getBuiltinSinger,
  renderBuiltinSingerPhrase,
  buildHarmonyNotes,
  singerPixelAvatarSvg
} from '../src/vocal/builtin-singers.mjs';
import {
  normalizeDiscoveredSingers,
  styleContourSvg,
  describeVocalMood
} from '../src/vocal-studio.mjs';
import { pedalboardMarkup } from '../src/pedalboard.mjs';
import { createTrack } from '../src/model.mjs';

test('VOCAL_STYLE_PRESETS exposes 14 distinct trademark-clean vocal tuning styles', () => {
  const presets = Object.values(VOCAL_STYLE_PRESETS);
  assert.ok(presets.length >= 14, `expected >= 14 presets, got ${presets.length}`);
  assert.ok(VOCAL_STYLE_CATEGORIES.length >= 5);
  for (const preset of presets) {
    assert.ok(preset.preset && preset.label && preset.shortName && preset.hint);
    assert.ok(!/deco\*?27/i.test(`${preset.label} ${preset.hint} ${preset.shortName}`), 'must stay trademark-clean');
    const svg = styleContourSvg(preset);
    assert.ok(svg.includes('<path d="M '), `contour SVG missing path for ${preset.preset}`);
  }
});

test('Hard-Tune locks pitch strictly to 0 drift while R&B and Guofeng add real melisma ornaments', () => {
  const notes = [
    { start: 0.0, duration: 0.4, pitch: 64, velocity: 0.85, lyric: 'あ' },
    { start: 0.42, duration: 0.8, pitch: 69, velocity: 0.88, lyric: 'い' }
  ];

  const hardVoices = planPitchCurve(notes, presetStyleFor('hard-tune'));
  assert.equal(hardVoices[1].hardTune, true);
  assert.equal(hardVoices[1].glide, 0);
  assert.equal(pitchOffsetAt(hardVoices[1], 0.45), 0);
  assert.equal(pitchOffsetAt(hardVoices[1], 0.90), 0);

  const rnbVoices = planPitchCurve(notes, presetStyleFor('rnb-soul'));
  assert.equal(rnbVoices[1].melisma, 'rnb');
  const rnbMid = pitchOffsetAt(rnbVoices[1], 0.42 + 0.8 * 0.65);
  assert.ok(Math.abs(rnbMid) > 0.05, `expected audible R&B melisma deflection, got ${rnbMid}`);

  const guoVoices = planPitchCurve(notes, presetStyleFor('guofeng'));
  assert.equal(guoVoices[1].melisma, 'guofeng');
  const guoMid = pitchOffsetAt(guoVoices[1], 0.42 + 0.8 * 0.60);
  assert.ok(Math.abs(guoMid) > 0.05, `expected audible Guofeng melisma deflection, got ${guoMid}`);
});

test('XY Mood Pad energy and air modulate vocal style parameters smoothly', () => {
  const softAiry = normalizeVocalStyle({ preset: 'synthv-ai', moodEnergy: 0.1, moodAir: 0.9 });
  const fierceDry = normalizeVocalStyle({ preset: 'synthv-ai', moodEnergy: 0.95, moodAir: 0.1 });
  assert.ok(softAiry.breathBias > fierceDry.breathBias, 'airy mood should raise breath bias');
  assert.ok(fierceDry.tensionBoost > softAiry.tensionBoost, 'high energy mood should raise tension');
  assert.ok(fierceDry.attack < softAiry.attack, 'high energy mood should sharpen attack');
  assert.equal(describeVocalMood(0.15, 0.85), '空灵耳语 · 空气轻柔');
  assert.equal(describeVocalMood(0.85, 0.15), '燃系穿透 · 贴脸爆发');

  const notes = [{ start: 0, duration: 0.6, pitch: 67, velocity: 0.8, lyric: '星' }];
  const airyNotes = applyAutoVocalExpression(notes, softAiry);
  const dryNotes = applyAutoVocalExpression(notes, fierceDry);
  assert.ok(airyNotes[0].breath > dryNotes[0].breath);
});

test('4 built-in virtual singers render clean non-silent audio across languages without external voicebanks', () => {
  assert.equal(BUILTIN_SINGERS.length, 4);
  const notes = [
    { start: 0, duration: 0.35, pitch: 64, velocity: 0.85, lyric: '星' },
    { start: 0.36, duration: 0.35, pitch: 67, velocity: 0.88, lyric: '光' },
    { start: 0.72, duration: 0.55, pitch: 72, velocity: 0.9, lyric: 'ら' }
  ];
  for (const singer of BUILTIN_SINGERS) {
    assert.equal(getBuiltinSinger(singer.id).id, singer.id);
    const avatar = singerPixelAvatarSvg(singer);
    assert.ok(avatar.includes('vs-pixel-avatar'));
    const res = renderBuiltinSingerPhrase({
      notes,
      singerId: singer.id,
      sampleRate: 22050,
      lengthSeconds: 1.5,
      style: presetStyleFor(singer.defaultPreset),
      language: singer.language
    });
    assert.equal(res.rendered, 3);
    let peak = 0;
    for (let i = 0; i < res.samples.length; i += 1) {
      const a = Math.abs(res.samples[i]);
      assert.ok(Number.isFinite(a), 'output must not contain NaN/Infinity');
      if (a > peak) peak = a;
    }
    assert.ok(peak > 0.05 && peak <= 1.0, `singer ${singer.id} peak out of musical range: ${peak}`);
  }
});

test('Smart multilingual lyric tokenizer splits Chinese, Japanese kana digraphs, and English cleanly', () => {
  const zh = tokenizeSmartLyrics('星光闪烁在夜空，微风轻吹！');
  assert.equal(zh.language, 'zh');
  assert.deepEqual(zh.tokens, ['星', '光', '闪', '烁', '在', '夜', '空', '微', '风', '轻', '吹']);

  const ja = tokenizeSmartLyrics('きゃらめるのゆめ');
  assert.equal(ja.language, 'ja');
  assert.deepEqual(ja.tokens, ['きゃ', 'ら', 'め', 'る', 'の', 'ゆ', 'め']);

  const en = tokenizeSmartLyrics('shine bright tonight');
  assert.equal(en.language, 'en');
  assert.deepEqual(en.tokens, ['shine', 'bright', 'tonight']);
});

test('Auto harmony and discovered multi-singer roster normalization work cleanly', () => {
  const lead = [
    { id: 'n1', start: 0, duration: 1, pitch: 60, velocity: 0.85, lyric: 'あ' },
    { id: 'n2', start: 1, duration: 1, pitch: 64, velocity: 0.85, lyric: 'い' }
  ];
  const harmony = buildHarmonyNotes(lead, { mode: 'third-up', root: 0, scale: 'major' });
  assert.equal(harmony.length, 2);
  assert.notEqual(harmony[0].id, lead[0].id);
  assert.ok(harmony[0].pitch > lead[0].pitch);
  assert.ok(harmony[0].velocity < lead[0].velocity);

  const roster = normalizeDiscoveredSingers([
    { name: '重音テト音声ライブラリー', folder: '重音テト単独音', path: '/vb/teto', aliases: 220, engine: 'utau' },
    { name: 'Chiaki', folder: 'Chiaki', path: '/vb/chiaki', aliases: 1000, engine: 'diffsinger' },
    { name: 'hitsuboku-kumi-chn', folder: 'A4', path: '/vb/kumi/A4', aliases: 2289, engine: 'utau' },
    { name: 'hitsuboku-kumi-chn', folder: 'C4', path: '/vb/kumi/C4', aliases: 1800, engine: 'utau' }
  ]);
  assert.equal(roster.filter((s) => s.name === '笔墨久美 Kumi').length, 1, 'duplicate multi-pitch folders should deduplicate');
  assert.ok(roster.some((s) => s.name === '重音 Teto'));
  assert.ok(roster.some((s) => s.name === '千秋 Chiaki' && s.engine === 'diffsinger'));
  assert.ok(roster.some((s) => s.name === '澄空 Sora' && s.engine === 'builtin'));
  for (const s of roster) {
    assert.ok(!/2289|aliases|发音/i.test(`${s.name} ${s.voiceType} ${s.tagline}`), 'zero internal noise in singer cards');
  }
});

test('Pedalboard markup includes data-knobs sizing, corner hardware screws, and A/B bypass button', () => {
  const track = createTrack('吉他主音', 'keys', 16, []);
  const html = pedalboardMarkup(track, () => '<svg></svg>', {});
  assert.ok(html.includes('id="pedal-bypass-all"'));
  assert.ok(html.includes('class="stomp-screw tl"'));
  assert.ok(html.includes('data-knobs="5"'));
  assert.ok(html.includes('data-knobs="2"'));
  assert.ok(html.includes('data-knobs="1"'));
});
