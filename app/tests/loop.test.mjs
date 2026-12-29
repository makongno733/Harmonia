import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLoopRange,
  resolveLoopDrag,
  resolveLoopEdgeResize,
  resolveLoopMove,
  loopSpan,
  spanLength,
  foldBeat,
  cycleOf,
  MIN_LOOP_BEATS
} from '../src/loop.mjs';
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

test('标尺拖出循环区间，拖回相同位置或极短距离时取消返回 null', () => {
  assert.deepEqual(resolveLoopDrag(4.2, 11.8, 32), { start: 4, end: 12 });
  assert.deepEqual(resolveLoopDrag(15.5, 8.2, 32), { start: 8, end: 16 });
  assert.equal(resolveLoopDrag(8, 8, 32), null);
  assert.equal(resolveLoopDrag(8, 8.6, 32), null);
  assert.equal(resolveLoopDrag(12, 11.3, 32), null);
});

test('拖拽循环边缘手柄：可向外拉出来，拖到另一侧相同位置或跨过时拉没取消', () => {
  const base = { start: 8, end: 16 };
  // 向右拉出来
  assert.deepEqual(resolveLoopEdgeResize(base, 'right', 24, 32), { range: { start: 8, end: 24 }, collapsed: false });
  // 向左拉出来
  assert.deepEqual(resolveLoopEdgeResize(base, 'left', 0, 32), { range: { start: 0, end: 16 }, collapsed: false });
  // 向内收缩到 1 小节
  assert.deepEqual(resolveLoopEdgeResize(base, 'right', 12, 32), { range: { start: 8, end: 12 }, collapsed: false });
  assert.deepEqual(resolveLoopEdgeResize(base, 'left', 12, 32), { range: { start: 12, end: 16 }, collapsed: false });
  // 右边缘拖到与左边缘相同的位置（拉没取消）
  assert.deepEqual(resolveLoopEdgeResize(base, 'right', 8, 32), { range: null, collapsed: true });
  assert.deepEqual(resolveLoopEdgeResize(base, 'right', 4, 32), { range: null, collapsed: true });
  assert.deepEqual(resolveLoopEdgeResize(base, 'right', 9.2, 32), { range: null, collapsed: true });
  // 左边缘拖到与右边缘相同的位置（拉没取消）
  assert.deepEqual(resolveLoopEdgeResize(base, 'left', 16, 32), { range: null, collapsed: true });
  assert.deepEqual(resolveLoopEdgeResize(base, 'left', 20, 32), { range: null, collapsed: true });
  assert.deepEqual(resolveLoopEdgeResize(base, 'left', 14.5, 32), { range: null, collapsed: true });
});

test('整体平移循环区间并夹紧在工程范围内', () => {
  assert.deepEqual(resolveLoopMove({ start: 4, end: 12 }, 8, 32), { start: 12, end: 20 });
  assert.deepEqual(resolveLoopMove({ start: 4, end: 12 }, -10, 32), { start: 0, end: 8 });
  assert.deepEqual(resolveLoopMove({ start: 20, end: 28 }, 12, 32), { start: 24, end: 32 });
});

test('播放中关闭循环并清空区间时，音频引擎平滑重锚不跳拍不断音', () => {
  const engine = new AudioEngine();
  engine.setProject({ bars: 8, bpm: 120, tracks: [], patterns: [] });
  engine.context = { currentTime: 10 };
  engine.running = true;
  engine.loop = true;
  engine.setLoopRange({ start: 8, end: 16 });
  // 模拟已经循环到第 2 圈第 10 拍（absolute = 18，折叠位置 = 10）
  engine.startTime = 10 - 18 * 0.5;
  engine.position = 10;
  engine.scheduledUntil = 18.2;
  assert.equal(engine.currentPosition(), 10);

  engine.setLoopEnabled(false, { clearRangeWhenOff: true });
  assert.equal(engine.loop, false);
  assert.equal(engine.loopRange, null);
  assert.deepEqual(engine.loopSpan(), { start: 0, end: 32 });
  assert.ok(Math.abs(engine.currentPosition() - 10) < 0.02, `expected playhead to stay at beat 10, got ${engine.currentPosition()}`);
  assert.ok(engine.scheduledUntil >= 10.15 && engine.scheduledUntil <= 10.3, `expected lookahead preserved, got ${engine.scheduledUntil}`);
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
