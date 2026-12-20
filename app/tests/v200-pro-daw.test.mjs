import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CHANNEL_GAIN,
  UNITY_GAIN,
  FADER_TICKS,
  gainToDb,
  formatDb,
  gainToFaderNorm,
  faderNormToGain,
  snapPan,
  formatPanPro,
  constantPowerPanGains
} from '../src/console-math.mjs';
import { MELODYNE_TOOLS, applyMelodyneMacro } from '../src/melodyne.mjs';
import {
  normalizeRecordingConfig,
  applyLatencyCompensation,
  recordTakeToClip,
  switchClipTake,
  deleteClipTake
} from '../src/recording-pro.mjs';
import { newProject, validateProject } from '../src/model.mjs';
import { normalizeMix } from '../src/mix.mjs';

test('Pro console fader taper maps 0 dB unity at 76%, +6 dB headroom at 100%, and roundtrips accurately', () => {
  assert.equal(UNITY_GAIN, 1.0);
  assert.equal(MAX_CHANNEL_GAIN, 2.0);
  assert.equal(faderNormToGain(0), 0);
  assert.equal(faderNormToGain(0.76), 1.0);
  // Magnetic unity detent near 0.76
  assert.equal(faderNormToGain(0.755), 1.0);
  assert.equal(faderNormToGain(0.765), 1.0);
  // -6 dB at 0.58 and +6 dB at 1.0
  assert.ok(Math.abs(gainToDb(faderNormToGain(0.58)) - (-6)) < 0.05);
  assert.ok(Math.abs(gainToDb(faderNormToGain(1.0)) - 6) < 0.05);
  assert.equal(formatDb(1.0), '0.0 dB');
  assert.equal(formatDb(0), '−∞ dB');
  assert.ok(formatDb(1.4125).startsWith('+3.0'));
  // Roundtrip across key dB levels
  for (const g of [0.05, 0.25, 0.5, 0.72, 1.0, 1.5, 1.95]) {
    const rt = faderNormToGain(gainToFaderNorm(g));
    assert.ok(Math.abs(rt - g) < 0.03, `roundtrip failed for gain ${g}: got ${rt}`);
  }
  assert.ok(FADER_TICKS.some((t) => t.unity && t.pos === 76));
});

test('Constant-power -3 dB pan law preserves equal power and center detent snaps cleanly', () => {
  for (const p of [-1, -0.5, 0, 0.5, 1]) {
    const { left, right } = constantPowerPanGains(p);
    const power = left * left + right * right;
    assert.ok(Math.abs(power - 1.0) < 1e-6, `power drift at pan=${p}: ${power}`);
  }
  assert.equal(snapPan(0.02, false), 0);
  assert.equal(snapPan(-0.025, false), 0);
  assert.equal(snapPan(0.02, true), 0.02);
  assert.equal(formatPanPro(0), 'C');
  assert.equal(formatPanPro(-0.45), 'L45');
  assert.equal(formatPanPro(0.8), 'R80');
});

test('Celemony Melodyne Correct Pitch Macro snaps scale, centers pitch drift, and preserves unselected notes', () => {
  assert.ok(MELODYNE_TOOLS.length >= 6);
  const input = [
    { id: 'n1', start: 0, duration: 1, pitch: 61, pit: 0.8, vib: 1.8, pitCurve: [{ at: 0.5, value: 0.6 }] }, // C#4 (out of C major)
    { id: 'n2', start: 1, duration: 1, pitch: 64, pit: -0.4, vib: 1.5 }
  ];
  const res = applyMelodyneMacro(input, {
    pitchCenter: 1.0,
    pitchDrift: 0.8,
    snapToScale: true,
    root: 0,
    scale: 'major',
    selectedIds: new Set(['n1'])
  });
  assert.equal(res.changed, 1);
  // n1 snapped into C major (60 or 62), pit centered to 0, pitCurve cleared, vib tamed
  assert.ok([60, 62].includes(res.notes[0].pitch));
  assert.equal(res.notes[0].pit, 0);
  assert.equal(res.notes[0].pitCurve, undefined);
  assert.ok(res.notes[0].vib < 1.0);
  // Unselected n2 untouched
  assert.equal(res.notes[1].pit, -0.4);
  assert.equal(res.notes[1].vib, 1.5);
});

test('Cakewalk recording config, latency compensation, and multi-take comping work safely', () => {
  const cfg = normalizeRecordingConfig({ countInBars: 2, punchEnabled: true, latencyMs: 350 });
  assert.equal(cfg.countInBars, 2);
  assert.equal(cfg.punchEnabled, true);
  assert.equal(cfg.latencyMs, 200);
  assert.equal(applyLatencyCompensation(2.0, 45), 0.045);
  assert.equal(applyLatencyCompensation(2.0, -30), 0);

  const clip = { id: 'c1', assetId: 'a1', name: 'orig.wav', duration: 4.0, sourceOffset: 0 };
  const t2 = recordTakeToClip(clip, { assetId: 'a2', name: 'take2.wav', duration: 4.2, sourceOffset: 0.02 });
  assert.equal(clip.takes.length, 2);
  assert.equal(clip.assetId, 'a2');
  assert.equal(clip.activeTakeId, t2.id);

  assert.equal(switchClipTake(clip, 'take-1'), true);
  assert.equal(clip.assetId, 'a1');
  assert.equal(deleteClipTake(clip, 'take-1'), true);
  assert.equal(clip.takes.length, 1);
  assert.equal(clip.assetId, 'a2');
  // Cannot delete final remaining take
  assert.equal(deleteClipTake(clip, clip.takes[0].id), false);
});

test('Model and mix validate +6 dB channel headroom, stereoWidth, and phaseInvert cleanly', () => {
  const proj = newProject();
  proj.masterGain = 1.8;
  proj.tracks[0].gain = 1.95;
  proj.tracks[0].mix = normalizeMix({ stereoWidth: 1.6, phaseInvert: true });
  assert.equal(proj.tracks[0].mix.stereoWidth, 1.6);
  assert.equal(proj.tracks[0].mix.phaseInvert, true);
  validateProject(proj);
});
