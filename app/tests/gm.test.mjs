import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePreset, familyOf, kindForProgram, assignInstruments, PERCUSSION_BANK } from '../src/gm.mjs';

const PRESETS = [
  { bank: 0, program: 0, name: 'Grand Piano' },
  { bank: 0, program: 4, name: 'Tine Electric Piano' },
  { bank: 0, program: 24, name: 'Nylon String Guitar' },
  { bank: 0, program: 33, name: 'Fingered Bass' },
  { bank: 0, program: 48, name: 'Strings Fast' },
  { bank: 0, program: 80, name: 'Square Lead' },
  { bank: 0, program: 89, name: 'Warm Pad' },
  { bank: 128, program: 0, name: 'Standard' }
];

test('GM 家族覆盖 0–127', () => {
  for (let program = 0; program < 128; program += 1) assert.ok(familyOf(program).name, String(program));
  assert.equal(familyOf(48).id, 'ensemble');
  assert.equal(familyOf(33).id, 'bass');
  assert.equal(familyOf(115).id, 'percussive');
});

test('同家族优先，没有就退到最近', () => {
  assert.equal(choosePreset(52, PRESETS).program, 48);          // 合奏 → 弦乐
  assert.equal(choosePreset(35, PRESETS).program, 33);          // 无品贝斯 → 指弹贝斯
  assert.equal(choosePreset(6, PRESETS).program, 4);            // 电钢琴家族
  assert.equal(choosePreset(1, PRESETS).program, 0);            // 亮度钢琴 → 大钢琴
  assert.equal(choosePreset(81, PRESETS).program, 80);          // 锯齿主音 → 方波主音
});

test('打击乐固定走 bank 128', () => {
  const drums = choosePreset(0, PRESETS, { percussion: true });
  assert.equal(drums.bank, PERCUSSION_BANK);
  assert.equal(drums.program, 0);
});

test('没有对应预设时不会返回空', () => {
  const only = [{ bank: 0, program: 0, name: 'Grand Piano' }];
  assert.equal(choosePreset(90, only).program, 0);
  assert.equal(choosePreset(48, []), null);
});

test('声部类型：贝斯/鼓/铺底/键盘', () => {
  assert.equal(kindForProgram(33), 'bass');
  assert.equal(kindForProgram(2), 'keys');
  assert.equal(kindForProgram(90), 'pad');
  assert.equal(kindForProgram(116), 'drums');
});

test('批量分配合成报告，并保留可用库标识', () => {
  const tracks = [
    { name: 'Piano', voice: { program: 0, bank: 0 } },
    { name: 'Strings', voice: { program: 48, bank: 0 } },
    { name: 'Drums', voice: { program: 0, bank: PERCUSSION_BANK } }
  ];
  const report = assignInstruments(tracks, PRESETS);
  assert.equal(report.length, 3);
  assert.equal(tracks[0].voice.program, 0);
  assert.equal(tracks[1].voice.program, 48);
  assert.equal(tracks[2].voice.bank, PERCUSSION_BANK);
  assert.equal(tracks[2].instrument, 'drums');
  assert.equal(report[2].preset, 'Standard');
});
