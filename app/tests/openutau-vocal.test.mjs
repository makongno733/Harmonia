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
import { sampleReadWindow, annotatePrevVowels, renderPhrase } from '../src/vocal/render.mjs';
import { estimatePitchYin } from '../src/vocal/lead.mjs';
import { VOCAL_STYLE_PRESETS, presetStyleFor, planPitchCurve, pitchOffsetAt } from '../src/vocal/pitch.mjs';
import { phonemize } from '../src/vocal/phonemes.mjs';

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

test('OpenUtau TD-PSOLA locks onto true sample F0 (no tritone/+18st ghost screaming on D#4 voicebanks)', () => {
  const sr = 44100;
  // Synthetic D#4 (311.13 Hz, Teto-like recording) harmonic vowel + 35ms unvoiced consonant burst
  const len = Math.round(sr * 0.7);
  const data = new Float32Array(len);
  const f0Src = 311.13;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    if (t < 0.035) {
      data[i] = (((i * 1103515245 + 12345) & 0x7fff) / 32768 - 0.5) * 0.12;
    } else {
      data[i] = 0.25 * Math.sin(2 * Math.PI * f0Src * t)
        + 0.14 * Math.sin(2 * Math.PI * f0Src * 2 * t)
        + 0.07 * Math.sin(2 * Math.PI * f0Src * 3 * t);
    }
  }
  const entries = [{ file: 'ka.wav', alias: 'か', offset: 0, consonant: 0.08, cutoff: 0.02, cutoffFromEnd: true, preutterance: 0.035, overlap: 0.015 }];
  const notes = [
    { start: 0.1, duration: 0.5, pitch: 64, lyric: 'か', velocity: 0.85 },
    { start: 0.7, duration: 0.5, pitch: 72, lyric: 'か', velocity: 0.85 }
  ];
  // Default source style (NOT clear-lead) with default bankPitch=57 MUST still hit exact target pitch!
  const res = renderPhrase({
    notes, entries, getSample: () => ({ data, rate: sr }), sampleRate: sr, lengthSeconds: 1.5, language: 'ja'
  });
  assert.equal(res.rendered, 2);
  for (const n of notes) {
    const est = estimatePitchYin(res.samples, sr, Math.round((n.start + 0.15) * sr), Math.round((n.start + 0.42) * sr));
    assert.ok(est, `expected voiced pitch for MIDI ${n.pitch}`);
    const actualMidi = 69 + 12 * Math.log2((sr / est.period) / 440);
    assert.ok(Math.abs(actualMidi - n.pitch) < 0.25, `MIDI ${n.pitch} drifted to ${actualMidi.toFixed(2)}`);
  }
});

test('Hyperpop and SynthV AI presets apply automatic short pre-note scoop-in and phrase-end fall-off', () => {
  assert.ok(VOCAL_STYLE_PRESETS.hyperpop);
  assert.ok(VOCAL_STYLE_PRESETS['synthv-ai']);
  const hyper = presetStyleFor('hyperpop');
  assert.equal(hyper.autoScoop, true);
  assert.ok(hyper.scoopSemis < -0.5);
  assert.ok(hyper.overshoot > 0.2);

  const notes = [
    { start: 0.0, duration: 0.5, pitch: 64, lyric: 'き' },
    { start: 0.5, duration: 0.8, pitch: 71, lyric: 'み' }
  ];
  const plans = planPitchCurve(notes, hyper);
  // Phrase-start scoop-in dips below 0 at note attack and settles to 0
  const onsetDip = pitchOffsetAt(plans[0], 0.005);
  const steady = pitchOffsetAt(plans[0], 0.25);
  assert.ok(onsetDip < -0.4, `expected hyperpop scoop-in dip, got ${onsetDip}`);
  assert.ok(Math.abs(steady) < 0.12, `expected settled steady pitch, got ${steady}`);
  // Upward leap (E4->B4) has crisp overshoot and phrase-end note drops slightly at tail
  assert.ok(plans[1].overshoot > 0.2);
  assert.ok(plans[1].fallSemis < 0);
});

test('Cross-lingual Teto support resolves Chinese hanzi, pinyin, and English to Japanese kana aliases', () => {
  const tetoAliases = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く', 'け', 'こ', 'さ', 'し', 'す', 'せ', 'そ', 'た', 'ち', 'つ', 'て', 'と', 'な', 'に', 'ぬ', 'ね', 'の', 'は', 'ひ', 'ふ', 'へ', 'ほ', 'ま', 'み', 'む', 'め', 'も', 'や', 'ゆ', 'よ', 'ら', 'り', 'る', 'れ', 'ろ', 'わ', 'ん'];
  const oto = parseOto(tetoAliases.map((a) => `${a}.wav=${a},10,45,-200,30,10`).join('\n'));

  // Chinese characters & pinyin sung on Japanese Teto voicebank
  for (const [lyric, lang] of [['爱', 'zh'], ['星', 'zh'], ['光', 'zh'], ['梦', 'zh'], ['我', 'zh'], ['你', 'zh'], ['ni', 'zh'], ['hao', 'zh'], ['love', 'en'], ['star', 'en'], ['dream', 'en'], ['sky', 'en']]) {
    const cands = phonemize(lyric, lang);
    const hit = resolveAlias(lyric, oto, lang);
    assert.ok(cands.length > 0 && hit, `expected Japanese voicebank alias fallback for "${lyric}" (${lang}), candidates=${JSON.stringify(cands)}`);
  }
});
