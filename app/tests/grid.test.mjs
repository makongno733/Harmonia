// 网格吸附档位循环（快捷键 G / ⇧G）
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRID_STEPS, nextGrid, gridLabel } from '../src/grid.mjs';

test('向前循环：1/2 → 1/4 → 1/8 → 1/16 → 1/32 → 1/64 → 自由 → 1/2', () => {
  let value = 2;
  const seen = [value];
  for (let i = 0; i < GRID_STEPS.length; i += 1) {
    value = nextGrid(value, 1);
    seen.push(value);
  }
  assert.deepEqual(seen, [2, 1, 0.5, 0.25, 0.125, 0.0625, 0, 2]);
});

test('向后循环是反向的', () => {
  assert.equal(nextGrid(0.25, -1), 0.5);
  assert.equal(nextGrid(2, -1), 0);
  assert.equal(nextGrid(0, -1), 0.0625);
});

test('认不出的值当作 1/16 的下一档', () => {
  assert.equal(nextGrid(0.3, 1), 0.125);
  assert.equal(nextGrid(undefined, 1), 0.125);
});

test('档位标签与界面一致', () => {
  assert.equal(gridLabel(2), '1/2');
  assert.equal(gridLabel(1), '1/4');
  assert.equal(gridLabel(0.5), '1/8');
  assert.equal(gridLabel(0.25), '1/16');
  assert.equal(gridLabel(0.125), '1/32');
  assert.equal(gridLabel(0.0625), '1/64');
  assert.equal(gridLabel(0), '自由');
});
