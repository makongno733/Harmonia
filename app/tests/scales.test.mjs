// 调式与编辑工具的自动测试。
import test from 'node:test';
import assert from 'node:assert';
import { SCALES, SCALE_CHOICES, scaleId, scaleInfo, isInScale, nearestScalePitch, isScaleId } from '../src/scales.mjs';
import { legato, scaleLength, quantizeNotes, transpose, limitToScale, chordNotes, arpeggiate, duplicate, humanize } from '../src/tools.mjs';

test('调式表覆盖要求的十二种，且含中英文名', () => {
  assert.equal(SCALE_CHOICES.length, 12);
  for (const id of ['ionian', 'aeolian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'harmonicMinor', 'melodicMinor', 'pentatonicMajor', 'pentatonicMinor', 'chromatic']) {
    assert.ok(SCALES[id], `缺少 ${id}`);
    assert.ok(SCALES[id].name && SCALES[id].en);
  }
  assert.deepEqual(SCALES.ionian.intervals, [0, 2, 4, 5, 7, 9, 11]);
  assert.deepEqual(SCALES.aeolian.intervals, [0, 2, 3, 5, 7, 8, 10]);
});

test('旧工程的 major / minor 仍可识别', () => {
  assert.equal(scaleId('major'), 'ionian');
  assert.equal(scaleId('minor'), 'aeolian');
  assert.ok(isScaleId('major') && isScaleId('minor') && isScaleId('dorian'));
  assert.ok(!isScaleId('bogus'));
  assert.equal(scaleInfo('major').en.startsWith('Ionian'), true);
});

test('音阶级内判断与最近音', () => {
  assert.ok(isInScale(60, 0, 'ionian'));
  assert.ok(!isInScale(61, 0, 'ionian'));
  assert.ok(isInScale(61, 0, 'chromatic'));
  // C 大调里 C♯ 最近的是 C 还是 D：距离相同取上方 → 62
  assert.equal(nearestScalePitch(61, 0, 'ionian'), 62);
  assert.equal(nearestScalePitch(60, 0, 'ionian'), 60);
  // A 小调五声：A C D E G
  assert.ok(isInScale(69, 9, 'pentatonicMinor'));
  assert.ok(!isInScale(70, 9, 'pentatonicMinor'));
});

test('连奏把音符延到下一个起点', () => {
  const notes = [{ id: 'a', start: 0, duration: 0.5, pitch: 60, velocity: 0.8 }, { id: 'b', start: 2, duration: 1, pitch: 62, velocity: 0.8 }];
  const out = legato(notes, 8);
  assert.equal(out[0].duration, 2);
  assert.equal(out[1].duration, 6);
});

test('时值缩放与量化强度', () => {
  const notes = [{ id: 'a', start: 1.1, duration: 1, pitch: 60, velocity: 0.8 }];
  assert.equal(scaleLength(notes, 0.5)[0].duration, 0.5);
  assert.ok(Math.abs(quantizeNotes(notes, 0.5, 1)[0].start - 1) < 1e-9);
  const half = quantizeNotes(notes, 0.5, 0.5)[0].start;
  assert.ok(Math.abs(half - 1.05) < 1e-9, `得到 ${half}`);
  assert.equal(quantizeNotes(notes, 0.5, 0)[0].start, 1.1);
});

test('移调不越界，音阶限制只改音高', () => {
  assert.equal(transpose([{ id: 'a', start: 0, duration: 1, pitch: 125, velocity: 0.8 }], 12)[0].pitch, 127);
  const limited = limitToScale([{ id: 'a', start: 0, duration: 1, pitch: 61, velocity: 0.8 }], 0, 'ionian', nearestScalePitch);
  assert.equal(limited[0].pitch, 62);
  assert.equal(limited[0].start, 0);
});

test('和弦与琶音', () => {
  const chord = chordNotes(60, 'min7', { start: 0, duration: 2, velocity: 0.8, id: 'r' });
  assert.deepEqual(chord.map((note) => note.pitch), [60, 63, 67, 70]);
  const arp = arpeggiate(chord, { grid: 0.25 });
  assert.deepEqual(arp.map((note) => note.start), [0, 0.25, 0.5, 0.75]);
  assert.deepEqual(arp.map((note) => note.pitch), [60, 63, 67, 70]);
  const down = arpeggiate(chord, { grid: 0.25, direction: 'down' });
  assert.deepEqual(down.map((note) => note.pitch), [70, 67, 63, 60]);
});

test('重复会丢弃越界副本，人性化可复现', () => {
  const notes = [{ id: 'a', start: 0, duration: 1, pitch: 60, velocity: 0.8 }, { id: 'b', start: 14, duration: 2, pitch: 62, velocity: 0.8 }];
  const copies = duplicate(notes, { offset: 4, times: 1, patternLength: 16 });
  assert.equal(copies.length, 1, '第二个音符越界应被丢弃');
  assert.equal(copies[0].start, 4);
  const a = humanize(notes, { seed: 7 });
  const b = humanize(notes, { seed: 7 });
  const c = humanize(notes, { seed: 8 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});
