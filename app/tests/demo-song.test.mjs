import test from 'node:test';
import assert from 'node:assert/strict';
import { demoSong, DEMO_SONG_META } from '../src/demo-song.mjs';
import { validateProject, eventsForProject } from '../src/model.mjs';

test('内置示例曲可以校验，元信息与生成时一致', () => {
  const project = demoSong();
  const valid = validateProject(project);
  assert.equal(valid.tracks.length, DEMO_SONG_META.tracks);
  assert.equal(valid.bars, DEMO_SONG_META.bars);
  assert.equal(valid.bpm, DEMO_SONG_META.bpm);
  assert.ok(valid.bars <= 256);
  const notes = valid.tracks.reduce((sum, track) => sum + track.patterns.reduce((count,pattern)=>count+pattern.notes.length,0), 0);
  assert.equal(notes, DEMO_SONG_META.notes);
  assert.ok(notes > 6000);
});

test('示例曲声部都有可用的音色与名称，不会静音', () => {
  const project = demoSong();
  const instruments = project.tracks.filter(track=>track.kind!=='vocal');
  for (const track of instruments) {
    assert.ok(track.name && !/^声部 \d+$/.test(track.name), track.name);
    assert.ok(track.voice && Number.isInteger(track.voice.program), track.name);
    assert.equal(track.voice.libraryId, 'core');
    assert.ok(track.patterns[0].notes.length > 0);
  }
  const programs = new Set(instruments.map((track) => track.voice.bank + ':' + track.voice.program));
  for (const key of ['0:0', '0:33', '0:48', '0:80', '128:0']) assert.ok(programs.has(key), key);
});

test('返回的是副本，改动不会污染缓存', () => {
  const first = demoSong();
  first.name = '被改过';
  first.tracks[0].patterns[0].notes.length = 0;
  const second = demoSong();
  assert.notEqual(second.name, '被改过');
  assert.ok(second.tracks[0].patterns[0].notes.length > 100);
});

test('事件展开能在整首长度内取到音符', () => {
  const project = demoSong();
  const events = eventsForProject(project);
  assert.ok(events.length > 5000);
  const last = events.reduce((max, event) => Math.max(max, event.start + event.duration), 0);
  assert.ok(last <= project.bars * 4 + 0.001);
});

test('日文歌声对齐钢琴上声部，并保留原旋律的音级', () => {
  const project = demoSong();
  const lead = project.tracks.find(track=>track.name==='钢琴 A');
  const vocal = project.tracks.find(track=>track.kind==='vocal');
  const clip = vocal.clips[0], notes = vocal.patterns[0].notes;
  assert.equal(clip.start, 16);
  assert.equal(clip.length, 16);
  assert.equal(vocal.vocal.language, 'ja');
  assert.equal(notes.map(note=>note.lyric).join(''), 'つきのまどかげがおどるゆめへ');
  const source = lead.patterns[0].notes;
  for (const note of notes) {
    const pitches = source.filter(item=>item.start===clip.start+note.start).map(item=>item.pitch);
    assert.equal(note.pitch%12,Math.max(...pitches)%12);
  }
  assert.ok(notes.slice(0,5).every((note,index)=>note.start+note.duration===notes[index+1].start));
  assert.equal(notes.at(-1).phonemes[0].symbol,'え');
  assert.equal(vocal.clips.length,11);
  assert.equal(vocal.patterns.flatMap(pattern=>pattern.notes).length,172);
  assert.ok(vocal.mix.eq.length>=3&&vocal.mix.compRatio>1);
});
