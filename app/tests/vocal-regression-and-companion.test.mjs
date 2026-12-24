import assert from 'node:assert/strict';
import test from 'node:test';
import { phonemize } from '../src/vocal/phonemes.mjs';
import { resolveAlias, parseOto } from '../src/vocal/oto.mjs';
import { buildVocalSegments, Voicebank } from '../src/vocal/index.mjs';
import { buildBuiltinVocalSegments } from '../src/vocal/builtin-singers.mjs';
import { vocalSignature, isVocalTrackAudible } from '../src/audio.mjs';
import { buildMixGraph } from '../src/mix.mjs';
import { DANCER_GROUPS, DANCERS, getDancer, nextDancerId, pickIdleEasterEgg, dancerSpriteSvg } from '../src/dancers.mjs';
import { demoSongCn } from '../src/demo-song-cn.mjs';

test('Cross-lingual phonemize & oto resolve Hanzi with ja/en language and Kana with zh/en language', () => {
  const jaForHanzi = phonemize('长', 'ja');
  assert.ok(jaForHanzi.includes('chang') || jaForHanzi.includes('ちゃ'), 'Hanzi under ja lang should yield pinyin/kana candidates');

  const zhForKana = phonemize('さくら', 'zh');
  assert.ok(zhForKana.includes('sa') || zhForKana.includes('sakura'), 'Kana under zh lang should yield romaji/pinyin candidates');

  // Pitch-suffixed aliases (like hitsuboku-kumi-chn A4 `- chang_A4`) resolve cleanly without prefix.map
  const kumiEntries = parseOto('chang.wav=- chang_A4,10,40,-100,20,10\nsa.wav=- sa_A4,10,40,-100,20,10');
  assert.equal(resolveAlias('长', kumiEntries, 'ja')?.alias, '- chang_A4');
  assert.equal(resolveAlias('さ', kumiEntries, 'zh')?.alias, '- sa_A4');
  assert.equal(resolveAlias('zzz', kumiEntries, 'ja'), null);
});

test('skipMuted=true skips muted or solo-silenced vocal tracks in both UTAU and builtin builders', async () => {
  const proj = demoSongCn();
  const lead = proj.tracks.find((t) => t.id === 'qiandeng-teto-lead');
  const harm = proj.tracks.find((t) => t.id === 'qiandeng-sora-harm');
  assert.ok(lead && harm);

  // Mute both vocal tracks -> 0 segments rendered
  lead.mute = true;
  harm.mute = true;
  assert.equal(isVocalTrackAudible(lead, proj), false);
  assert.equal(isVocalTrackAudible(harm, proj), false);

  const fakeCtx = {
    createBuffer: (ch, len, sr) => {
      const data = new Float32Array(len);
      return { duration: len / sr, sampleRate: sr, getChannelData: () => data };
    }
  };
  const fakeBank = new Voicebank({ name: 'Mock', entries: parseOto('a.wav=あ,0,10,-100,10,5') });

  const utauMuted = await buildVocalSegments({ project: proj, voicebank: fakeBank, decodeContext: fakeCtx, skipMuted: true });
  assert.equal(utauMuted.segments.length, 0);
  assert.equal(utauMuted.rendered, 0);

  const builtinMuted = await buildBuiltinVocalSegments({ project: proj, decodeContext: fakeCtx, skipMuted: true });
  assert.equal(builtinMuted.segments.length, 0);
  assert.equal(builtinMuted.rendered, 0);

  // Unmute vocal tracks, solo a non-vocal instrument -> vocal tracks still skipped!
  lead.mute = false;
  harm.mute = false;
  const nonVocal = proj.tracks.find((t) => t.kind !== 'vocal');
  nonVocal.solo = true;
  assert.equal(isVocalTrackAudible(lead, proj), false);
  const builtinSoloBlocked = await buildBuiltinVocalSegments({ project: proj, decodeContext: fakeCtx, skipMuted: true });
  assert.equal(builtinSoloBlocked.segments.length, 0);

  // vocalSignature changes when unmuting / clearing solo so live hot-reload triggers automatically
  const sigBlocked = vocalSignature(proj, fakeBank);
  nonVocal.solo = false;
  const sigAudible = vocalSignature(proj, fakeBank);
  assert.notEqual(sigBlocked, sigAudible);
});

test('buildMixGraph updates channel solo state cleanly without stale solo closure muting tracks', () => {
  const makeParam = (val = 0) => {
    const p = { value: val, cancelled: false, setTargetAtTime(v) { p.value = v; }, cancelScheduledValues() { p.cancelled = true; } };
    return p;
  };
  const fakeCtx = {
    currentTime: 1,
    destination: {},
    createGain: () => ({ gain: makeParam(1), connect() { return this; }, disconnect() {} }),
    createBiquadFilter: () => ({ type: 'peaking', frequency: makeParam(1000), Q: makeParam(1), gain: makeParam(0), connect() { return this; }, disconnect() {} }),
    createDynamicsCompressor: () => ({ threshold: makeParam(-18), knee: makeParam(6), ratio: makeParam(2.5), attack: makeParam(0.008), release: makeParam(0.18), reduction: 0, connect() { return this; }, disconnect() {} }),
    createStereoPanner: () => ({ pan: makeParam(0), connect() { return this; }, disconnect() {} }),
    createAnalyser: () => ({ fftSize: 256, smoothingTimeConstant: 0.5, frequencyBinCount: 128, connect() { return this; }, disconnect() {} }),
    createWaveShaper: () => ({ curve: null, oversample: 'none', connect() { return this; }, disconnect() {} }),
    createDelay: () => ({ delayTime: makeParam(0), connect() { return this; }, disconnect() {} }),
    createOscillator: () => ({ type: 'sine', frequency: makeParam(1), start() {}, stop() {}, connect() { return this; }, disconnect() {} }),
    createConvolver: () => ({ buffer: null, connect() { return this; }, disconnect() {} }),
    createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
    sampleRate: 44100
  };
  const proj = {
    masterGain: 0.8,
    tracks: [
      { id: 't1', name: 'Vocal', kind: 'vocal', gain: 0.8, pan: 0, mute: false, solo: false },
      { id: 't2', name: 'Piano', kind: 'midi', gain: 0.8, pan: 0, mute: false, solo: true }
    ]
  };
  const graph = buildMixGraph(fakeCtx, proj);
  // Initially t2 is solo -> t1 muted (0), t2 audible (1)
  assert.equal(graph.channels.get('t1').input.gain.value, 0);
  assert.equal(graph.channels.get('t2').input.gain.value, 1);

  // Clear solo on t2 -> graph.update + channel.applyTrack must restore t1 to 1 (not stale solo=true!)
  proj.tracks[1].solo = false;
  graph.update(proj);
  assert.equal(graph.solo, false);
  assert.equal(graph.channels.get('t1').input.gain.value, 1);

  // Calling applyTrack again directly (like updateTrackLive) must STILL keep t1 audible
  graph.channels.get('t1').applyTrack(proj.tracks[0], graph.solo);
  assert.equal(graph.channels.get('t1').input.gain.value, 1);
  graph.dispose();
});

test('Single Clippy-style pixel companion exposes classic paperclip, cycling, unique dances, and idle Easter eggs', () => {
  assert.ok(DANCER_GROUPS.some((g) => g.id === 'classic'));
  assert.equal(DANCERS[0].id, 'clippy');
  assert.ok(DANCERS.length >= 15);
  assert.equal(getDancer('clippy').kind, 'clippy');
  assert.equal(nextDancerId('clippy'), DANCERS[1].id);
  assert.equal(nextDancerId(DANCERS[DANCERS.length - 1].id), DANCERS[0].id);

  // Every character renders distinct idle, dance, and Easter egg SVGs
  for (const d of DANCERS) {
    assert.ok(Array.isArray(d.idleEggs) && d.idleEggs.length >= 2, `${d.id} has idle Easter eggs`);
    const idleSvg = dancerSpriteSvg(d, 0, { mode: 'idle' });
    const danceSvg = dancerSpriteSvg(d, 1, { mode: 'dance' });
    const egg = pickIdleEasterEgg(d);
    const eggSvg = dancerSpriteSvg(d, 0, { mode: 'easter', action: egg.action });
    assert.ok(idleSvg.includes('<svg') && danceSvg.includes('<svg') && eggSvg.includes('<svg'));
    assert.notEqual(idleSvg, danceSvg, `${d.id} dance frame differs from idle`);
    assert.notEqual(idleSvg, eggSvg, `${d.id} Easter egg (${egg.action}) differs from idle`);
  }
});
