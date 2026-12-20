import test from 'node:test';
import assert from 'node:assert/strict';
import { strumNotes, CHORD_QUALITIES, chordNotes } from '../src/tools.mjs';
import { curvePoints, bandCurvePoints, makeBand } from '../src/eq.mjs';
import { applyPedalsToTrack, normalizePedals } from '../src/pedals.mjs';

test('strumNotes staggers simultaneous chord notes down and up with natural velocity decay', () => {
  const chord = [
    { id: '1', pitch: 48, start: 0, duration: 2, velocity: 0.9 },
    { id: '2', pitch: 55, start: 0, duration: 2, velocity: 0.9 },
    { id: '3', pitch: 60, start: 0, duration: 2, velocity: 0.9 },
    { id: '4', pitch: 64, start: 0, duration: 2, velocity: 0.9 }
  ];
  const down = strumNotes(chord, { direction: 'down', spread: 0.06, velocityDecay: 0.1 });
  assert.equal(down.length, 4);
  assert.ok(down[0].pitch < down[3].pitch);
  assert.ok(down[0].start < down[1].start && down[1].start < down[2].start && down[2].start < down[3].start);
  assert.ok(down[3].velocity < down[0].velocity);

  const up = strumNotes(chord, { direction: 'up', spread: 0.06, velocityDecay: 0.1 });
  assert.ok(up[0].pitch > up[3].pitch);
  assert.ok(up[0].start < up[3].start);
});

test('guitar chord qualities include power5, sus2, and add9', () => {
  assert.deepEqual(CHORD_QUALITIES.power5.intervals, [0, 7, 12]);
  assert.deepEqual(CHORD_QUALITIES.sus2.intervals, [0, 2, 7]);
  assert.deepEqual(CHORD_QUALITIES.add9.intervals, [0, 4, 7, 14]);
  const p5 = chordNotes(40, 'power5', { id: 'n1', start: 0, duration: 1, velocity: 0.8 });
  assert.deepEqual(p5.map((n) => n.pitch), [40, 47, 52]);
});

test('precomputed curvePoints and bandCurvePoints compute 200 points fast and accurately', () => {
  const bands = [
    makeBand('lowcut', 80, 0, 0.7),
    makeBand('bell', 1000, 6, 1.4),
    makeBand('highshelf', 8000, -4, 0.7)
  ];
  const t0 = performance.now();
  for (let i = 0; i < 60; i++) curvePoints(bands, { points: 200 });
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 120, `60 frames of 200-pt EQ curve took ${elapsed.toFixed(1)}ms (should be well under 120ms)`);

  const pts = curvePoints(bands, { points: 200 });
  const at1k = pts.reduce((best, p) => Math.abs(p.freq - 1000) < Math.abs(best.freq - 1000) ? p : best, pts[0]);
  assert.ok(at1k.db > 5 && at1k.db < 7, `expected ~+6 dB at 1 kHz, got ${at1k.db.toFixed(2)}`);

  const single = bandCurvePoints(bands[1], { points: 140 });
  assert.equal(single.length, 140);
});

test('applyPedalsToTrack preserves custom 8-band parametric EQ unless syncEq3 is true', () => {
  const customEq = [makeBand('bell', 500, 4, 2), makeBand('bell', 3200, -3, 1.5)];
  const track = { mix: { eq: customEq, bypassEq: false }, pedals: normalizePedals({}) };
  const nextPedals = normalizePedals({ ...track.pedals, delay: { on: true, time: 0.3, feedback: 0.4, mix: 0.3 } });
  applyPedalsToTrack(track, nextPedals, { syncEq3: false });
  assert.equal(track.mix.eq.length, 2, 'editing delay must not clobber custom parametric EQ');
  assert.equal(track.mix.eq[0].freq, 500);

  applyPedalsToTrack(track, normalizePedals({ eq3: { on: true, low: 3, mid: 0, high: 0 } }), { syncEq3: true });
  assert.equal(track.mix.eq.length, 1, 'explicit eq3 sync updates mix.eq');
});
