// 针对实际测试发现的问题加的回归测试。
import test from 'node:test';
import assert from 'node:assert';
import midiModule from '@tonejs/midi';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { demoProject, validateProject } from '../src/model.mjs';
import { exportMidi, importMidi } from '../src/midi.mjs';
import { arrangeSlices } from '../src/sampler.mjs';

test('MIDI 往返保留 CC64/CC11 与弯音', () => {
  const project = demoProject();
  const pattern = project.tracks[0].patterns[0];
  pattern.cc = { '64': [{ beat: 0, value: 127 }, { beat: 2, value: 0 }], '11': [{ beat: 0, value: 100 }] };
  pattern.pitchBend = [{ beat: 0, value: 0 }, { beat: 1, value: 0.5 }];
  const reimported = importMidi(exportMidi(project), 'roundtrip');
  const rePattern = reimported.tracks[0].patterns[0];
  assert.ok(rePattern.cc?.['64']?.length, 'CC64 丢失');
  assert.ok(rePattern.cc?.['11']?.length, 'CC11 丢失');
  assert.ok(rePattern.pitchBend?.length, '弯音丢失');
  assert.equal(Math.round(rePattern.cc['64'][0].value), 127);
  assert.ok(Math.abs(rePattern.pitchBend[1].value - 0.5) < 0.01);
  validateProject(reimported);
});

test('不同文件夹的同名同大小采样不会撞 id', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const os = require('node:os');
  const { createSampleLibrary } = require('../electron/sample-library.cjs');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'samples-'));
  for (const [dir, value] of [['a', 0.2], ['b', 0.9]]) {
    fs.mkdirSync(path.join(tmp, dir), { recursive: true });
    const frames = 1000;
    const buffer = Buffer.alloc(44 + frames * 2);
    buffer.write('RIFF', 0, 'latin1'); buffer.writeUInt32LE(36 + frames * 2, 4); buffer.write('WAVE', 8, 'latin1');
    buffer.write('fmt ', 12, 'latin1'); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
    buffer.writeUInt32LE(44100, 24); buffer.writeUInt32LE(88200, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
    buffer.write('data', 36, 'latin1'); buffer.writeUInt32LE(frames * 2, 40);
    for (let i = 0; i < frames; i++) buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
    fs.writeFileSync(path.join(tmp, dir, 'kick.wav'), buffer); // 同名、同大小、内容不同
  }
  const library = createSampleLibrary(path.join(tmp, 'data'));
  const first = await library.addFolder(path.join(tmp, 'a'));
  const second = await library.addFolder(path.join(tmp, 'b'));
  const listA = await library.list({ folderId: first.id });
  const listB = await library.list({ folderId: second.id });
  assert.notEqual(listA.files[0].id, listB.files[0].id, '两个 kick.wav 的 id 相同');
  const bytesA = await library.readFile(listA.files[0].id);
  const bytesB = await library.readFile(listB.files[0].id);
  assert.notDeepEqual(bytesA, bytesB, '读取 B 却拿到 A 的内容');
});

test('“保留节奏换切片”会真的换内容，且不同种子不同', () => {
  const slices = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, start: i * 0.5, end: i * 0.5 + 0.5 }));
  const a = arrangeSlices(slices, { mode: 'rhythm', seed: 1 });
  const b = arrangeSlices(slices, { mode: 'rhythm', seed: 2 });
  const c = arrangeSlices(slices, { mode: 'rhythm', seed: 3 });
  const pitches = (list) => list.map((note) => note.note).join(',');
  assert.notEqual(pitches(a), pitches(b));
  assert.notEqual(pitches(b), pitches(c));
  assert.notEqual(pitches(a), slices.map((_, i) => 60 + i).join(','));
});

test('原顺序保留不等长切片的真实起点', () => {
  const slices = [
    { id: 'a', start: 0, end: 0.5 },
    { id: 'b', start: 0.5, end: 1.4 },
    { id: 'c', start: 1.4, end: 1.6 }
  ];
  const notes = arrangeSlices(slices, { mode: 'original' });
  assert.deepEqual(notes.map((note) => note.start), [0, 0.5, 1.4]);
  assert.deepEqual(notes.map((note) => +note.duration.toFixed(2)), [0.5, 0.9, 0.2]);
});
