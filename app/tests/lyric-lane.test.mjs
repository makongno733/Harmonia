// 歌词带：连续唱的音符合成一句，遇到停顿断句。
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupLyricPhrases, joinLyricText } from '../src/lyric-lane.mjs';

const note = (start, duration, lyric) => ({ start, duration, lyric, pitch: 60 });

test('连续音符合成一句，停顿超过阈值断句', () => {
  const phrases = groupLyricPhrases([
    note(0, 1, 'あ'), note(1, 1, 'い'), note(2, 1, 'う'),
    note(6, 1, 'え'), note(7, 1, 'お')
  ]);
  assert.equal(phrases.length, 2);
  assert.equal(phrases[0].text, 'あいう');
  assert.equal(phrases[0].start, 0);
  assert.equal(phrases[0].end, 3);
  assert.equal(phrases[1].text, 'えお');
  assert.equal(phrases[1].start, 6);
});

test('跳跃的半拍内小间隙（同口气）算一句', () => {
  const phrases = groupLyricPhrases([note(0, 1, '你'), note(1.2, 1, '好')]);
  assert.equal(phrases.length, 1);
  assert.equal(phrases[0].text, '你好');
});

test('中文直接拼接，拉丁词之间补空格', () => {
  assert.equal(joinLyricText(['你', '好']), '你好');
  assert.equal(joinLyricText(['hello', 'world']), 'hello world');
  assert.equal(joinLyricText(['你', 'hello']), '你hello');
  assert.equal(joinLyricText(['hello', '你']), 'hello你');
});

test('空歌词与无歌词的音符不参与', () => {
  const phrases = groupLyricPhrases([note(0, 1, ''), note(1, 1, '  '), note(2, 1, 'あ'), { start: 3, duration: 1 }]);
  assert.equal(phrases.length, 1);
  assert.equal(phrases[0].text, 'あ');
});

test('乱序输入也按时间排好', () => {
  const phrases = groupLyricPhrases([note(2, 1, 'う'), note(0, 1, 'あ'), note(1, 1, 'い')]);
  assert.equal(phrases[0].text, 'あいう');
  assert.deepEqual(groupLyricPhrases([]), []);
});
