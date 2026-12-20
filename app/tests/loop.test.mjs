import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLoopRange, loopSpan, spanLength, foldBeat, cycleOf, MIN_LOOP_BEATS } from '../src/loop.mjs';
import { AudioEngine } from '../src/audio.mjs';

test('拖动反方向也能得到有序区间', () => {
  assert.deepEqual(normalizeLoopRange(16, 8, 32), { start: 8, end: 16 });
  assert.deepEqual(normalizeLoopRange(8, 16, 32), { start: 8, end: 16 });
});

test('至少一小节，并且夹在工程长度内', () => {
  assert.equal(MIN_LOOP_BEATS, 4);
  assert.deepEqual(normalizeLoopRange(8, 9, 32), { start: 8, end: 12 });
  assert.deepEqual(normalizeLoopRange(30, 40, 32), { start: 28, end: 32 });
  assert.deepEqual(normalizeLoopRange(-4, 2, 32), { start: 0, end: 4 });
});

test('没有选区时整首循环', () => {
  assert.deepEqual(loopSpan(null, 32), { start: 0, end: 32 });
  assert.deepEqual(loopSpan({ start: 8, end: 16 }, 32), { start: 8, end: 16 });
  assert.equal(spanLength({ start: 8, end: 16 }), 8);
});

test('播放头折叠进区间', () => {
  const span = { start: 8, end: 16 };
  assert.equal(foldBeat(8, span), 8);
  assert.equal(foldBeat(15, span), 15);
  assert.equal(foldBeat(16, span), 8);
  assert.equal(foldBeat(17.5, span), 9.5);
  assert.equal(foldBeat(0, span), 8);
  assert.equal(foldBeat(24, { start: 0, end: 32 }), 24);
});

test('不循环时停在区间末尾', () => {
  const span = { start: 8, end: 16 };
  assert.equal(foldBeat(20, span, false), 16);
  assert.equal(foldBeat(10, span, false), 10);
});

test('区间内音符换算到第几个循环', () => {
  const span = { start: 8, end: 16 };
  assert.deepEqual(cycleOf(8, span), { cycle: 0, offset: 0 });
  assert.deepEqual(cycleOf(12, span), { cycle: 0, offset: 4 });
  assert.deepEqual(cycleOf(20, span), { cycle: 1, offset: 4 });
});

test('音频引擎按区间循环，清空后回到整首', () => {
  const engine = new AudioEngine();
  engine.setProject({ bars: 8, bpm: 120, tracks: [], patterns: [] });
  engine.setLoopRange({ start: 8, end: 12 });
  assert.deepEqual(engine.loopSpan(), { start: 8, end: 12 });
  engine.setLoopRange({ start: 30, end: 40 });
  assert.deepEqual(engine.loopSpan(), { start: 28, end: 32 });
  engine.setLoopRange(null);
  assert.deepEqual(engine.loopSpan(), { start: 0, end: 32 });
});

test('播放头在区间内折叠，停止时不越界', () => {
  const engine = new AudioEngine();
  engine.setProject({ bars: 8, bpm: 120, tracks: [], patterns: [] });
  engine.setLoopRange({ start: 8, end: 16 });
  engine.position = 20;
  engine.running = false;
  assert.deepEqual(engine.loopSpan(), { start: 8, end: 16 });
  assert.equal(foldBeat(20, engine.loopSpan()), 12);
  assert.equal(foldBeat(20, engine.loopSpan(), false), 16);
});
