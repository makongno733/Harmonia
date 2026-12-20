// 全乐器演奏技法（Articulations）与声学质感参数回归测试
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARTICULATION_DEFS,
  CATEGORY_ARTICULATIONS,
  CATEGORY_TONE_PROFILES,
  articulationsForCategory,
  articulationsForTrack,
  shapeEventForArticulation,
  normalizeArticulation
} from '../src/articulations.mjs';
import { CATEGORIES, INSTRUMENTS } from '../src/instruments.mjs';
import { demoProject, validateProject } from '../src/model.mjs';

test('全部 8 大类与全部 60 款内置乐器均有完整演奏法与声学质感配置', () => {
  for (const cat of CATEGORIES) {
    const arts = articulationsForCategory(cat.id);
    assert.ok(arts.length >= 5, `${cat.id} 演奏法数量不足`);
    assert.equal(arts[0].id, 'normal', `${cat.id} 第一项应为 normal`);
    const tone = CATEGORY_TONE_PROFILES[cat.id];
    assert.ok(tone && tone.lowFreq > 0 && tone.midFreq > 0 && tone.highFreq > 0, `${cat.id} 缺少质感参数`);
  }
  for (const inst of INSTRUMENTS) {
    const list = articulationsForTrack({ voice: { instrumentId: inst.id } });
    assert.ok(list.length >= 5, `${inst.id} 缺少演奏法`);
    for (const a of list) {
      assert.ok(ARTICULATION_DEFS[a.id], `未定义的演奏法 ${a.id}`);
    }
  }
});

test('吉他/贝斯/弦乐/管乐/民族/合成/鼓组标志性演奏法齐全', () => {
  assert.ok(CATEGORY_ARTICULATIONS.guitar.includes('palm-mute'));
  assert.ok(CATEGORY_ARTICULATIONS.guitar.includes('slide'));
  assert.ok(CATEGORY_ARTICULATIONS.guitar.includes('harmonic'));
  assert.ok(CATEGORY_ARTICULATIONS.bass.includes('slap'));
  assert.ok(CATEGORY_ARTICULATIONS.bass.includes('dead-note'));
  assert.ok(CATEGORY_ARTICULATIONS.strings.includes('pizzicato'));
  assert.ok(CATEGORY_ARTICULATIONS.strings.includes('tremolo'));
  assert.ok(CATEGORY_ARTICULATIONS.winds.includes('fall'));
  assert.ok(CATEGORY_ARTICULATIONS.winds.includes('flutter'));
  assert.ok(CATEGORY_ARTICULATIONS.world.includes('bend'));
  assert.ok(CATEGORY_ARTICULATIONS.synth.includes('glide'));
  assert.ok(CATEGORY_ARTICULATIONS.drums.includes('ghost'));
  assert.ok(CATEGORY_ARTICULATIONS.drums.includes('flam'));
  assert.ok(CATEGORY_ARTICULATIONS.drums.includes('choke'));
});

test('shapeEventForArticulation 正确改写时长、力度、泛音八度与滑音弯音', () => {
  const pm = shapeEventForArticulation({ pitch: 52, velocity: 0.9, articulation: 'palm-mute' }, 1.2);
  assert.ok(pm.duration <= 0.22);

  const hm = shapeEventForArticulation({ pitch: 52, velocity: 0.8, articulation: 'harmonic' }, 0.3);
  assert.equal(hm.pitchOffset, 12);
  assert.ok(hm.duration >= 0.55);

  const sl = shapeEventForArticulation({ pitch: 55, velocity: 0.8, articulation: 'slide' }, 0.6);
  assert.ok(Array.isArray(sl.bendPoints) && sl.bendPoints.length >= 2);
  assert.ok(sl.bendPoints[0].value < 0);

  const fl = shapeEventForArticulation({ pitch: 38, velocity: 0.85, articulation: 'flam' }, 0.25);
  assert.equal(fl.extraFlam, true);

  const gz = shapeEventForArticulation({ pitch: 38, velocity: 0.8, articulation: 'ghost' }, 0.3);
  assert.ok(gz.velocity < 0.4);

  assert.equal(normalizeArticulation('normal'), undefined);
  assert.equal(normalizeArticulation('palm-mute'), 'palm-mute');
});

test('工程校验保留合法 note.articulation', () => {
  const p = demoProject();
  p.tracks[0].patterns[0].notes[0].articulation = 'palm-mute';
  const validated = validateProject(p);
  assert.equal(validated.tracks[0].patterns[0].notes[0].articulation, 'palm-mute');
});
