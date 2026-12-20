// 点按定速算法测试。
import test from 'node:test';
import assert from 'node:assert';
import { createTapState, tap, clampBpm, formatBpm, TAP_MIN_INTERVAL_MS } from '../src/tempo.mjs';

test('三次等间隔点按给出正确 BPM', () => {
  const state = createTapState();
  const at = (t) => tap(state, t);
  assert.equal(at(1000).bpm, null, '第一次只记录');
  assert.equal(at(1500).bpm, null, '两次还不足以确定');
  const third = at(2000);
  assert.equal(third.bpm, 120, '60000/500 = 120');
  const fourth = at(2500);
  assert.equal(fourth.bpm, 120);
});

test('过短的间隔视为误触并丢弃', () => {
  const state = createTapState();
  tap(state, 1000);
  const tooFast = tap(state, 1000 + TAP_MIN_INTERVAL_MS - 40);
  assert.equal(tooFast.ignored, true);
  assert.equal(tooFast.bpm, null);
});

test('长时间停顿后重新计数', () => {
  const state = createTapState();
  tap(state, 1000);
  tap(state, 1500);
  const restarted = tap(state, 5000);
  assert.equal(restarted.reset, true);
  assert.equal(restarted.bpm, null);
  assert.equal(restarted.count, 1);
});

test('中位数能抵抗一次手抖', () => {
  const state = createTapState();
  // 正常 500ms，第三次抖成 300ms
  for (const at of [0, 500, 800, 1300, 1800]) tap(state, 1000 + at);
  const result = tap(state, 3300);
  assert.ok(result.bpm > 110 && result.bpm < 130, `得到 ${result.bpm}`);
});

test('BPM 会被夹到 30..300 并保留一位小数', () => {
  assert.equal(clampBpm(10), 30);
  assert.equal(clampBpm(1000), 300);
  assert.equal(clampBpm(123.456), 123.5);
  assert.equal(clampBpm(Number.NaN), null);
  assert.equal(formatBpm(120), '120');
  assert.equal(formatBpm(120.5), '120.5');
  assert.equal(formatBpm(null), '—');
});
