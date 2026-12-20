// 乐器注册表、迁移与 MIDI 音色导出的自动测试。
import test from 'node:test';
import assert from 'node:assert';
import {
  CATEGORIES, INSTRUMENTS, getInstrument, findInstrumentByPreset, searchInstruments,
  instrumentForLegacy, voiceFor, instrumentsInCategory
} from '../src/instruments.mjs';
import { demoProject, normalizeProject, validateProject, createTrack, bankForTrack, programForTrack } from '../src/model.mjs';
import { exportMidi } from '../src/midi.mjs';
import midiModule from '@tonejs/midi';

test('乐器注册表自洽：标识唯一、类别有效、bank/program 合法', () => {
  const ids = new Set();
  for (const instrument of INSTRUMENTS) {
    assert.ok(!ids.has(instrument.id), `重复的乐器 id：${instrument.id}`);
    ids.add(instrument.id);
    assert.ok(CATEGORIES.some((category) => category.id === instrument.category), `${instrument.id} 的类别无效`);
    assert.ok(Number.isInteger(instrument.bank) && instrument.bank >= 0 && instrument.bank <= 128);
    assert.ok(Number.isInteger(instrument.program) && instrument.program >= 0 && instrument.program <= 127);
    assert.ok(instrument.name && instrument.en);
  }
});

test('至少覆盖钢琴、吉他、贝斯、弦乐、管乐、合成与鼓组', () => {
  for (const category of ['keys', 'guitar', 'bass', 'strings', 'winds', 'synth', 'drums']) {
    assert.ok(instrumentsInCategory(category).length > 0, `${category} 没有乐器`);
  }
});

test('搜索支持中文、英文与标签', () => {
  assert.ok(searchInstruments('钢琴').some((item) => item.id === 'grand-piano'));
  assert.ok(searchInstruments('piano').some((item) => item.id === 'electric-piano'));
  assert.ok(searchInstruments('pad').some((item) => item.id === 'warm-pad'));
  assert.ok(searchInstruments('sax').some((item) => item.id === 'alto-sax'));
  assert.equal(searchInstruments('').length, INSTRUMENTS.length);
});

test('按 preset 反查与旧工程映射', () => {
  assert.equal(findInstrumentByPreset(0, 65)?.id, 'alto-sax');
  assert.equal(instrumentForLegacy('keys')?.id, 'grand-piano');
  assert.equal(instrumentForLegacy('pad')?.id, 'warm-pad');
  assert.equal(instrumentForLegacy('bass')?.id, 'fingered-bass');
  assert.equal(instrumentForLegacy('drums')?.id, 'standard-kit');
  assert.deepEqual(voiceFor(getInstrument('violin')), { instrumentId: 'violin', bank: 0, program: 40, name: '小提琴', libraryId: 'core' });
});

test('旧工程迁移补上 voice 且不改已有 voice', () => {
  const legacy = demoProject();
  for (const track of legacy.tracks) delete track.voice;
  const migrated = normalizeProject(legacy);
  assert.equal(migrated.tracks[0].voice.instrumentId, 'grand-piano');
  assert.equal(migrated.tracks[3].voice.bank, 128);
  validateProject(migrated);

  const custom = demoProject();
  custom.tracks[0].voice = { instrumentId: 'alto-sax', bank: 0, program: 65, name: '中音萨克斯' };
  const kept = normalizeProject(custom);
  assert.equal(kept.tracks[0].voice.program, 65);
  assert.equal(programForTrack(kept.tracks[0]), 65);
});

// MIDI 文本事件没有统一编码；我们写 UTF-8，这里按 UTF-8 读回校验
function utf8Name(name) {
  return Buffer.from(name, 'latin1').toString('utf8');
}

test('MIDI 导出使用工程里选择的乐器，鼓组走第 10 通道', () => {
  const project = demoProject();
  project.tracks[0].voice = { instrumentId: 'alto-sax', bank: 0, program: 65, name: '中音萨克斯' };
  const bytes = exportMidi(project);
  const { Midi } = midiModule;
  const midi = new Midi(bytes);
  const saxTrack = midi.tracks.find((track) => utf8Name(track.name) === project.tracks[0].name);
  assert.ok(saxTrack, '找不到导出的萨克斯轨');
  assert.equal(saxTrack.instrument.number, 65);
  const drumTrack = midi.tracks.find((track) => utf8Name(track.name) === project.tracks[3].name);
  assert.equal(drumTrack.channel, 9, '鼓组应使用 MIDI 通道 10（索引 9）');
  assert.equal(bankForTrack(project.tracks[3]), 128);
});

test('新增轨道默认带有可用的 voice', () => {
  const track = createTrack('新轨', 'keys', 8, []);
  assert.equal(track.kind, 'midi');
  assert.equal(track.voice.instrumentId, 'grand-piano');
  assert.equal(track.voice.program, 0);
});
