import test from 'node:test';
import assert from 'node:assert/strict';
import { stepDamped, normalizeWheelDelta } from '../src/smooth-scroll.mjs';

test('stepDamped converges smoothly across multiple 60fps frames and settles within 300-600ms', () => {
  let value = 0;
  const target = 240;
  let frames = 0;
  let done = false;
  while (!done && frames < 120) {
    const res = stepDamped(value, target, 16.67);
    assert.ok(res.value > value, `frame ${frames} should progress toward target`);
    assert.ok(res.value <= target, `frame ${frames} must not overshoot target`);
    value = res.value;
    done = res.done;
    frames++;
  }
  assert.equal(done, true, 'should converge and mark done');
  assert.equal(value, target, 'final value should snap to exact target');
  const elapsedMs = frames * 16.67;
  assert.ok(frames >= 10, `should take multiple frames (took ${frames})`);
  assert.ok(elapsedMs >= 250 && elapsedMs <= 650, `settle time ${elapsedMs.toFixed(1)}ms should be within ~300-600ms`);
});

test('stepDamped snaps immediately when already within settle epsilon', () => {
  const res = stepDamped(99.8, 100, 16.67);
  assert.equal(res.done, true);
  assert.equal(res.value, 100);
});

test('normalizeWheelDelta handles pixel, line, page modes and Shift+wheel horizontal swap', () => {
  const box = { clientWidth: 1000, clientHeight: 500 };

  const px = normalizeWheelDelta({ deltaMode: 0, deltaX: 12, deltaY: 48, shiftKey: false }, box);
  assert.deepEqual(px, { dx: 12, dy: 48 });

  const line = normalizeWheelDelta({ deltaMode: 1, deltaX: 0, deltaY: 3, shiftKey: false }, box);
  assert.equal(line.dx, 0);
  assert.ok(line.dy >= 60 && line.dy <= 72, `3 lines should scale to ~66px (got ${line.dy})`);

  const page = normalizeWheelDelta({ deltaMode: 2, deltaX: 0, deltaY: 1, shiftKey: false }, box);
  assert.equal(page.dx, 0);
  assert.ok(page.dy >= 400 && page.dy <= 450, `1 page should scale to ~85% of clientHeight (got ${page.dy})`);

  const shift = normalizeWheelDelta({ deltaMode: 0, deltaX: 0, deltaY: 80, shiftKey: true }, box);
  assert.deepEqual(shift, { dx: 80, dy: 0 });
});
