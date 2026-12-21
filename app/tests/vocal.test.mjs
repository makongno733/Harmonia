// UTAU 声库解析与歌词解析的自动测试（不依赖 Web Audio）。
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { decodeOtoBytes, parseOto, resolveAlias, lyricToKana, voicebankFingerprint } from '../src/vocal/oto.mjs';
import { Voicebank } from '../src/vocal/index.mjs';

const bankPath = path.resolve(import.meta.dirname, '../test/soundbanks/vowel-demo/oto.ini');
const available = fs.existsSync(bankPath);
const otoText = available ? decodeOtoBytes(new Uint8Array(fs.readFileSync(bankPath))) : '';
const entries = available ? parseOto(otoText) : [];

test('Shift-JIS 的 oto.ini 能正确解码', { skip: !available && '缺少测试声库' }, () => {
  assert.match(otoText, /あ/);
  assert.match(otoText, /a\.wav=/);
  assert.doesNotMatch(otoText, /\ufffd/);
});

test('oto 条目字段与单位正确', { skip: !available && '缺少测试声库' }, () => {
  assert.ok(entries.length >= 10);
  const entry = entries.find((item) => item.alias === 'あ');
  assert.ok(entry);
  assert.equal(entry.file, 'a.wav');
  assert.equal(entry.offset, 0);
  assert.ok(Math.abs(entry.preutterance - 0.02) < 1e-9, 'preutterance 应从毫秒换算为秒');
  assert.ok(Math.abs(entry.overlap - 0.008) < 1e-9);
});

test('罗马音与假名都能解析到音源', { skip: !available && '缺少测试声库' }, () => {
  assert.equal(lyricToKana('ka'), 'か');
  assert.equal(lyricToKana('あ'), 'あ');
  assert.equal(resolveAlias('あ', entries)?.file, 'a.wav');
  assert.equal(resolveAlias('a', entries)?.file, 'a.wav');
  assert.equal(resolveAlias('い', entries)?.file, 'i.wav');
  assert.equal(resolveAlias('zzz', entries), null, '不存在的歌词应返回 null');
});

test('UTAU cutoff 正值从末尾裁剪，负值是从 offset 起的长度', () => {
  const parsed = parseOto('x.wav=か,-100,50,-200,80,40\ny.wav=さ,10,50,200,80,40');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].cutoffFromEnd, false);
  assert.equal(parsed[1].cutoffFromEnd, true);
  assert.equal(parsed[0].cutoff, 0.2);
  assert.equal(parsed[0].consonant, 0.05);
});

test('声库指纹随内容变化', () => {
  const a = voicebankFingerprint({ name: 'bank', files: ['a.wav', 'i.wav'], otoText: 'a' });
  const b = voicebankFingerprint({ name: 'bank', files: ['a.wav', 'i.wav'], otoText: 'b' });
  const c = voicebankFingerprint({ name: 'bank', files: ['a.wav'], otoText: 'a' });
  assert.notEqual(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^bank-[0-9a-f]+-2$/);
});

test('Voicebank.fromIndex 保留完整路径，避免子文件夹名 A4/C3 导致语种与歌姬自动切换失效', () => {
  const vb = Voicebank.fromIndex({
    name: 'A4',
    path: '/Users/demo/Music/Kithara 声库/hitsuboku-kumi-chn/A4',
    entries: [],
    files: [],
    otoText: ''
  });
  assert.equal(vb.path, '/Users/demo/Music/Kithara 声库/hitsuboku-kumi-chn/A4');
});
