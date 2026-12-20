import test from 'node:test';
import assert from 'node:assert/strict';
import { demoProject, validateProject } from '../src/model.mjs';
import { splitMelodyneNote } from '../src/melodyne.mjs';
import { parseUstx, ustxToVocalTrack, exportTrackToUstx } from '../src/ustx.mjs';
import { PROJECT_TEMPLATES, buildTemplateProject } from '../src/pro-studio.mjs';
import { masterTelemetry } from '../src/mix.mjs';

test('Melodyne splitMelodyneNote cuts a vocal blob cleanly into two joined notes', () => {
  const notes = [{ id: 'n1', start: 0, duration: 2.0, pitch: 64, velocity: 0.85, lyric: 'き' }];
  const res = splitMelodyneNote(notes, 'n1', 1.0);
  assert.equal(res.ok, true);
  assert.equal(res.notes.length, 2);
  assert.equal(res.notes[0].duration, 1.0);
  assert.equal(res.notes[1].start, 1.0);
  assert.equal(res.notes[1].duration, 1.0);
  assert.equal(res.notes[1].lyric, '-');
});

test('OpenUtau .ustx bidirectional import & export preserves notes, pitch, timing, and lyrics', () => {
  const sampleUstx = `name: "Test Song"
bpm: 152
voice_parts:
  - name: "Lead"
    position: 0
    notes:
      - position: 0
        duration: 480
        tone: 64
        lyric: "き"
      - position: 480
        duration: 240
        tone: 67
        lyric: "み"
`;
  const parsed = parseUstx(sampleUstx);
  assert.equal(parsed.bpm, 152);
  assert.equal(parsed.notes.length, 2);
  assert.equal(parsed.notes[0].pitch, 64);
  assert.equal(parsed.notes[0].lyric, 'き');
  assert.equal(parsed.notes[1].start, 1.0);
  assert.equal(parsed.notes[1].duration, 0.5);

  const track = ustxToVocalTrack(parsed);
  assert.equal(track.kind, 'vocal');
  const exported = exportTrackToUstx({ name: 'Roundtrip', bpm: 152 }, track);
  assert.ok(exported.includes('ustx_version:') && exported.includes('lyric: "き"') && exported.includes('tone: 67'));
  const reparsed = parseUstx(exported);
  assert.equal(reparsed.notes.length, 2);
  assert.equal(reparsed.notes[1].lyric, 'み');
});

test('All 5 Pro Starter Project Templates build valid playable Harmonia projects', async () => {
  assert.equal(PROJECT_TEMPLATES.length, 5);
  for (const tpl of PROJECT_TEMPLATES) {
    const proj = await buildTemplateProject(tpl.id);
    validateProject(proj);
    assert.ok(proj.tracks.length >= 1, `template ${tpl.id} has tracks`);
  }
});

test('Master bus telemetry computes real LUFS, Peak dB, and stereo correlation', () => {
  const makeMockAnalyser = (val) => ({
    fftSize: 256,
    getByteTimeDomainData(buf) {
      for (let i = 0; i < buf.length; i++) buf[i] = Math.round(128 + Math.sin(i * 0.25) * val);
    }
  });
  const tel = masterTelemetry(makeMockAnalyser(64), makeMockAnalyser(64));
  assert.ok(tel.lufs > -20 && tel.lufs < 0);
  assert.ok(tel.peakDb > -10 && tel.peakDb < 0);
  assert.ok(tel.correlation > 0.95);
});
