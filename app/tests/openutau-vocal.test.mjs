import test from 'node:test';
import assert from 'node:assert/strict';
import {
  noteNameToMidi,
  midiToNoteName,
  parsePrefixMap,
  resolveAffix,
  parseCharacterTxt,
  extractVowel
} from '../src/vocal/prefix-map.mjs';
import { parseOto, resolveAlias, detectVoicebankType } from '../src/vocal/oto.mjs';
import { sampleReadWindow, annotatePrevVowels } from '../src/vocal/render.mjs';

test('OpenUtau prefix.map parses pitches and falls back to nearest mapped pitch', () => {
  assert.equal(noteNameToMidi('C4'), 60);
  assert.equal(noteNameToMidi('A3'), 57);
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(midiToNoteName(69), 'A4');

  const map = parsePrefixMap(`
# comment
A3\t\t_A3
C4\t\t_C4
G4\t強\t_G4
`);
  assert.deepEqual(resolveAffix(map, 60), { prefix: '', suffix: '_C4' });
  assert.deepEqual(resolveAffix(map, 67), { prefix: '強', suffix: '_G4' });
  // D4 (62) is closer to C4 (60) than G4 (67)
  assert.deepEqual(resolveAffix(map, 62), { prefix: '', suffix: '_C4' });
});

test('character.txt parses metadata cleanly', () => {
  const meta = parseCharacterTxt('name=Kasane Teto\nauthor=TWINDRILL\nversion=1.0');
  assert.equal(meta.name, 'Kasane Teto');
  assert.equal(meta.author, 'TWINDRILL');
  assert.equal(meta.version, '1.0');
});

test('extractVowel and annotatePrevVowels drive VCV continuous synthesis', () => {
  assert.equal(extractVowel('か'), 'a');
  assert.equal(extractVowel('し'), 'i');
  assert.equal(extractVowel('きゃ'), 'a');
  assert.equal(extractVowel('ん'), 'n');
  assert.equal(extractVowel('a し'), 'i');
  assert.equal(extractVowel('R'), '-');

  const annotated = annotatePrevVowels([
    { start: 0, duration: 0.5, lyric: 'か' },
    { start: 0.5, duration: 0.5, lyric: 'し' },
    { start: 1.5, duration: 0.5, lyric: 'た' } // gap = 0.5s > 0.25s => start of new phrase '-'
  ]);
  assert.equal(annotated[0].prevVowel, '-');
  assert.equal(annotated[1].prevVowel, 'a');
  assert.equal(annotated[2].prevVowel, '-');
});

test('resolveAlias prefers VCV + prefix.map suffix and detectVoicebankType identifies VCV', () => {
  const oto = parseOto(`
a.wav=- あ,10,40,-200,30,15
a_c4.wav=- あ_C4,10,40,-200,30,15
aka.wav=a か,10,55,-200,35,20
aka_c4.wav=a か_C4,10,55,-200,35,20
ika.wav=i か,10,55,-200,35,20
ka.wav=か,10,50,-200,30,10
`);
  assert.equal(detectVoicebankType(oto), 'vcv');
  const hit1 = resolveAlias('か', oto, 'ja', { prevVowel: 'a', suffix: '_C4' });
  assert.equal(hit1?.alias, 'a か_C4');

  const hit2 = resolveAlias('か', oto, 'ja', { prevVowel: 'i' });
  assert.equal(hit2?.alias, 'i か');

  const hit3 = resolveAlias('あ', oto, 'ja', { prevVowel: '-', suffix: '_C4' });
  assert.equal(hit3?.alias, '- あ_C4');
});

test('sampleReadWindow computes fixed consonantEnd and clamped overlap', () => {
  const entry = { offset: 0.02, consonant: 0.08, cutoff: 0.1, cutoffFromEnd: true, preutterance: 0.06, overlap: 0.03 };
  const w = sampleReadWindow({ duration: 0.5 }, entry, 44100, 44100);
  assert.ok(w.consonantEnd > w.start);
  assert.ok(Math.abs(w.consonantEnd - (0.02 + 0.08) * 44100) < 2);
  assert.ok(Math.abs(w.overlap - 0.03) < 1e-6);
});
