import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { demoSongCn, DEMO_CN_VOCAL_ID, DEMO_CN_META } from '../src/demo-song-cn.mjs';
import { validateProject, normalizeProject } from '../src/model.mjs';
import { phonemize } from '../src/vocal/phonemes.mjs';
import { auditProjectForAgent } from '../src/agent-api.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

test('Demo Song 2 《千灯破晓录 · 九重幻夜》 passes schema validation and has full commercial structure', () => {
  const project = demoSongCn();
  const validated = validateProject(normalizeProject(project));
  assert.equal(validated.bpm, 162);
  assert.equal(validated.bars, 108);
  assert.equal(validated.tracks.length, 11);
  assert.ok(validated.name.includes('千灯破晓录'));
  assert.ok(/teto/i.test(validated.name));
  assert.ok(Array.isArray(validated.markers) && validated.markers.length >= 10);
  assert.equal(DEMO_CN_META.bars, 108);
  assert.equal(DEMO_CN_META.bpm, 162);
  assert.equal(DEMO_CN_META.tracks, 11);
  assert.ok(DEMO_CN_META.notes > 5000);
});

test('Demo Song 2 lead Chinese vocal has 100% Teto cross-lingual kana coverage and Sora harmony', () => {
  const project = demoSongCn();
  const lead = project.tracks.find((t) => t.id === DEMO_CN_VOCAL_ID);
  assert.ok(lead, 'lead vocal track exists');
  assert.equal(lead.kind, 'vocal');
  assert.equal(lead.vocal.engine, 'utau');
  assert.equal(lead.vocal.language, 'zh');
  assert.ok(/teto|重音/i.test(lead.name));

  const notes = lead.patterns[0].notes;
  assert.ok(notes.length >= 300, `expected >= 300 vocal notes, got ${notes.length}`);

  const uniqueChars = [...new Set(notes.map((n) => n.lyric).filter(Boolean))];
  assert.ok(uniqueChars.length >= 150);
  const missing = uniqueChars.filter((ch) => !phonemize(ch, 'zh').some((c) => /[\u3040-\u309f]/.test(c)));
  assert.deepEqual(missing, [], `all Chinese lyric characters must map to kana for Teto, missing: ${missing.join('')}`);

  // Check +2 semitone modulation between Chorus 1 (bar 32 = beat 128) and Final Chorus (bar 80 = beat 320)
  const c1First = notes.find((n) => Math.abs(n.start - 128) < 0.01);
  const c2First = notes.find((n) => Math.abs(n.start - 320) < 0.01);
  assert.ok(c1First && c2First);
  assert.equal(c1First.lyric, '燃');
  assert.equal(c2First.lyric, '燃');
  assert.equal(c2First.pitch - c1First.pitch, 2, 'Final chorus must modulate up +2 semitones');

  const harm = project.tracks.find((t) => t.kind === 'vocal' && t.vocal?.engine === 'builtin');
  assert.ok(harm, 'builtin harmony vocal track exists');
  assert.equal(harm.vocal.builtinSinger, 'harmonia-sora');
  assert.ok(harm.patterns[0].notes.length > 100);
});

test('Demo Song 2 features dedicated Touhou ZUNpet track, Guofeng instruments, and rock rhythm section', () => {
  const project = demoSongCn();
  const voiceIds = new Set(project.tracks.map((t) => t.voice?.instrumentId).filter(Boolean));
  assert.ok(voiceIds.has('zun-trumpet'), 'must include Touhou ZUNpet track');
  assert.ok(voiceIds.has('koto'), 'must include Guofeng Koto track');
  assert.ok(voiceIds.has('flute'), 'must include Bamboo Flute track');
  assert.ok(voiceIds.has('distortion-guitar'));
  assert.ok(voiceIds.has('overdrive-guitar'));
  assert.ok(voiceIds.has('picked-bass'));
  assert.ok(voiceIds.has('rock-room-kit'));

  const zun = project.tracks.find((t) => t.voice?.instrumentId === 'zun-trumpet');
  assert.ok(zun.patterns[0].notes.length >= 120, 'ZUNpet must have rich fanfare, chorus counter, interlude solo, and outro');
});

test('Demo Song 2 standalone .teamo and rendered .mp3 assets exist and pass validation', () => {
  const teamoPath = path.join(root, 'assets', 'demos', 'QianDengPoXiaoLu-Teto-ZUN-CN.teamo');
  const mp3Path = path.join(root, 'assets', 'demos', 'QianDengPoXiaoLu-Teto-ZUN-CN.mp3');
  assert.ok(fs.existsSync(teamoPath), '.teamo file exists');
  assert.ok(fs.existsSync(mp3Path), '.mp3 showcase file exists');
  const parsed = JSON.parse(fs.readFileSync(teamoPath, 'utf8'));
  const valid = validateProject(normalizeProject(parsed));
  assert.equal(valid.bars, 108);
  assert.equal(valid.tracks.length, 11);
  assert.ok(fs.statSync(mp3Path).size > 2_000_000, 'MP3 must be full-length rendered audio');

  const audit = auditProjectForAgent(valid, '千灯破晓录 中文术力口 东方ZUN号');
  assert.ok(audit.score >= 85, `expected high musical audit score >= 85, got ${audit.score}`);
});
