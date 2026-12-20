// SFZ 最小解析测试：音名、区域、音量与声像换算。
import test from 'node:test';
import assert from 'node:assert';
import { parseSfz, noteToMidi, sfzToSampler } from '../src/sfz.mjs';

test('音名与数字都能解析', () => {
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('A#3'), 58);
  assert.equal(noteToMidi('Bb3'), 58);
  assert.equal(noteToMidi('36'), 36);
  assert.equal(noteToMidi(''), null);
  assert.equal(noteToMidi('H9'), null);
});

test('同一行写多个 opcode 也能解析', () => {
  const regions = parseSfz('<region> sample=Kick.wav lokey=36 hikey=36 pitch_keycenter=36 volume=-3 pan=-20');
  assert.equal(regions.length, 1);
  assert.equal(regions[0].sample, 'Kick.wav');
  assert.equal(regions[0].lokey, 36);
  assert.ok(Math.abs(regions[0].gain - 10 ** (-3 / 20)) < 1e-9);
  assert.ok(Math.abs(regions[0].pan + 0.2) < 1e-9);
});

test('多区域与音名键位', () => {
  const regions = parseSfz('// 注释\n<region> sample=a.wav lokey=C3 hikey=C4 pitch_keycenter=C3\n<region> sample=b.wav lokey=40 hikey=50 tune=200');
  assert.equal(regions.length, 2);
  assert.deepEqual([regions[0].lokey, regions[0].hikey, regions[0].rootKey], [48, 60, 48]);
  assert.equal(regions[1].tune, 2, 'SFZ 的 tune 是音分，200 音分 = 2 半音');
});

test('没有 sample 的区域会被丢掉', () => {
  assert.equal(parseSfz('<region> lokey=36 hikey=36').length, 0);
});

test('映射成采样鼓垫：触发键与调音分开', () => {
  const pads = sfzToSampler(parseSfz('<region> sample=Piano_C4.wav lokey=48 hikey=72 pitch_keycenter=60 tune=0'));
  assert.equal(pads.length, 1);
  assert.equal(pads[0].note, 48);
  assert.equal(pads[0].rootKey, 60);
  assert.equal(pads[0].sampleId, 'Piano_C4.wav');
});
