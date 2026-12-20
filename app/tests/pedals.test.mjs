import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePedals, pedalEqBands, applyPedalsToTrack, applyPreset, PEDAL_PRESETS, GOODIZER_MODES, DEFAULT_PEDALS, applyAdsr, readAdsr } from '../src/pedals.mjs';
import { defaultSynth } from '../src/synth.mjs';

test('默认踏板：全部旁通，只有均衡默认开', () => {
  const pedals = normalizePedals(undefined);
  assert.equal(pedals.gate.on, false);
  assert.equal(pedals.amp.on, false);
  assert.equal(pedals.eq3.on, true);
  assert.equal(pedals.reverb.on, false);
  assert.equal(pedals.adsr.on, true);
});

test('越界与脏数据被夹取，不会留下 NaN', () => {
  const pedals = normalizePedals({ gate: { threshold: -999, release: 9 }, amp: { drive: 4, bass: 'x', cab: 'weird' }, eq3: { low: 99 } });
  assert.equal(pedals.gate.threshold, -80);
  assert.equal(pedals.gate.release, 1);
  assert.equal(pedals.amp.drive, 1);
  assert.equal(pedals.amp.bass, 0);
  assert.equal(pedals.amp.cab, 'open');
  assert.equal(pedals.eq3.low, 18);
  for (const value of Object.values(pedals.amp)) assert.ok(value === value);
});

test('三段均衡映射成三个频段，0 值不产生频段', () => {
  assert.equal(pedalEqBands({ low: 0, mid: 0, high: 0 }).length, 0);
  const bands = pedalEqBands({ low: 3, mid: -2, high: 4 });
  assert.deepEqual(bands.map((band) => band.type), ['lowshelf', 'bell', 'highshelf']);
  assert.deepEqual(bands.map((band) => band.gain), [3, -2, 4]);
});

test('应用踏板时同步写回 mix.eq 与旁路标记', () => {
  const track = { mix: {}, pedals: null };
  applyPedalsToTrack(track, { eq3: { on: false, low: 5, mid: 0, high: 0 } });
  assert.deepEqual(track.mix.eq, []);
  assert.equal(track.mix.bypassEq, true);
  applyPedalsToTrack(track, { eq3: { on: true, low: 5, mid: 0, high: 0 } });
  assert.equal(track.mix.eq.length, 1);
  assert.equal(track.mix.bypassEq, false);
});

test('九个预设都能落到轨道，且参数在合法范围', () => {
  assert.equal(PEDAL_PRESETS.length, 9);
  for (const preset of PEDAL_PRESETS) {
    const track = { mix: {}, pedals: null };
    assert.equal(applyPreset(track, preset.id), true, preset.id);
    const pedals = normalizePedals(track.pedals);
    assert.ok(track.mix.compRatio >= 1 && track.mix.compRatio <= 20);
    assert.ok(track.mix.send >= 0 && track.mix.send <= 1);
    assert.ok(pedals.amp.drive >= 0 && pedals.amp.drive <= 1);
    assert.ok(['open', 'closed', 'direct'].includes(pedals.amp.cab));
  }
  assert.equal(applyPreset({ mix: {}, pedals: null }, 'missing'), false);
});

test('ADSR 踏板直接改合成器 ENV1，没有合成器时安全返回', () => {
  const track = { synth: defaultSynth('pluck'), mix: {}, pedals: null };
  assert.equal(applyAdsr(track, { attack: 0.05, decay: 0.4, sustain: 0.5, release: 1.2 }), true);
  const env = track.synth.nodes.find((node) => node.type === 'envelope');
  assert.equal(env.attack, 0.05);
  assert.equal(env.release, 1.2);
  assert.equal(readAdsr(track).sustain, 0.5);
  assert.equal(applyAdsr({ synth: null }, {}), false);
});

test('Soundgoodizer A/B/C/D 模式与强度归一化正确', () => {
  assert.deepEqual(Object.keys(GOODIZER_MODES), ['A', 'B', 'C', 'D']);
  const def = normalizePedals(undefined).goodizer;
  assert.equal(def.on, false);
  assert.equal(def.mode, 'A');
  assert.equal(def.amount, 0.45);
  const clamped = normalizePedals({ goodizer: { on: true, mode: 'Z', amount: 3.5 } }).goodizer;
  assert.equal(clamped.on, true);
  assert.equal(clamped.mode, 'A');
  assert.equal(clamped.amount, 1);
  const modeC = normalizePedals({ goodizer: { on: true, mode: 'C', amount: 0.72 } }).goodizer;
  assert.equal(modeC.mode, 'C');
  assert.equal(modeC.amount, 0.72);
});
