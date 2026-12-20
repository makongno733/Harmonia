import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/audio.mjs';
import { vocalCacheKey, Voicebank, VocalCache, buildVocalSegments } from '../src/vocal/index.mjs';

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function engine() {
  const audio = new AudioEngine();
  audio.ensure = async () => { audio.context = { currentTime: 0 }; };
  audio.setProject = project => { audio.project = project; };
  audio.refreshGraph = () => {};
  audio.prepareVocals = async () => ({});
  audio.prepareAudio = async () => {};
  audio.prepareSampler = async () => { audio.samplerBuffers.set('sample', { loaded: true }); };
  audio.tick = () => {};
  return audio;
}
const project = { bars: 4, bpm: 120, tracks: [] };

test('stop during vocal preparation prevents delayed playback', async () => {
  const audio = engine(), entered = deferred(), finish = deferred();
  audio.prepareVocals = async () => { entered.resolve(); await finish.promise; return {}; };
  const playing = audio.play(project);
  await entered.promise;
  audio.stop(); finish.resolve();
  assert.equal((await playing).cancelled, true);
  assert.equal(audio.running, false);
  assert.equal(audio.preparing, false);
  assert.equal(audio.timer, undefined);
});

test('preparation reports progress and automatically starts without discarding assets or controls', async () => {
  const audio = engine(), progress = [];
  audio.controls.set('expression', { bend: [1] });
  audio.metronome.on = true;
  audio.prepareVocals = async (_p, { onProgress }) => { onProgress({ done: 1, total: 1 }); return {}; };
  try {
    assert.equal((await audio.play(project, 0, { onProgress: e => progress.push(e.done) })).cancelled, false);
    assert.equal(audio.running, true);
    assert.deepEqual(progress, [1]);
    assert.equal(audio.samplerBuffers.has('sample'), true);
    assert.equal(audio.controls.has('expression'), true);
    assert.equal(audio.metronome.on, true);
  } finally { audio.stop(); }
});

test('cancellation during audio loading prevents playback', async () => {
  const audio = engine(); let cancel = false;
  audio.prepareAudio = async () => { cancel = true; };
  assert.equal((await audio.play(project, 0, { shouldCancel: () => cancel })).cancelled, true);
  assert.equal(audio.running, false);
});

test('older request cannot start or clear a newer pending request', async () => {
  const audio = engine(), first = deferred(), second = deferred(), entered = deferred(); let calls = 0;
  audio.prepareVocals = async () => { if (++calls === 1) { entered.resolve(); await first.promise; } else await second.promise; return {}; };
  const a = audio.play(project); await entered.promise;
  const b = audio.play(project); await new Promise(r => setTimeout(r, 0));
  first.resolve(); assert.equal((await a).cancelled, true);
  assert.equal(audio.preparing, true);
  second.resolve();
  try { assert.equal((await b).cancelled, false); assert.equal(audio.running, true); }
  finally { audio.stop(); }
});

test('vocal cache follows pitch curves, velocity and sample rate; style key order is irrelevant', () => {
  const input = { voicebank: { fingerprint: 'bank', bankPitch: 57 }, notes: [{ start: 0, pitch: 60, duration: 1, lyric: 'a', velocity: .8 }], bpm: 120, patternLength: 4, clipLength: 4 };
  const key = vocalCacheKey(input);
  const changed = structuredClone(input); changed.notes[0].drift = [{ offset: .1, value: .3 }];
  assert.notEqual(key, vocalCacheKey(changed));
  changed.notes[0].drift = undefined; changed.notes[0].velocity = .5;
  assert.notEqual(key, vocalCacheKey(changed));
  assert.notEqual(key, vocalCacheKey({ ...input, sampleRate: 48000 }));
  assert.equal(vocalCacheKey({ ...input, style: { vibratoDepth: .5, attack: .1 } }), vocalCacheKey({ ...input, style: { attack: .1, vibratoDepth: .5 } }));
});

function fixture() {
  const data = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(2 * Math.PI * 220 * i / 16000) * .3);
  const voicebank = new Voicebank({ name: 'synthetic-unit-fixture', entries: [{ alias: 'a', file: 'a.wav', offset: 0, cutoff: 0, preutterance: 0, overlap: 0 }], files: ['a.wav'], otoText: 'a' });
  voicebank.samples.set('a.wav', { data, rate: 16000 });
  const decodeContext = { createBuffer: (_channels, length, rate) => { const samples = new Float32Array(length); return { sampleRate: rate, length, getChannelData: () => samples }; } };
  const track = { id: 'v', kind: 'vocal', vocal: { language: 'en' }, patterns: [{ id: 'p', length: 1, notes: [{ start: 0, pitch: 60, duration: .2, lyric: 'a' }] }], clips: [{ id: 'c', patternId: 'p', start: 0, length: 1 }] };
  return { project: { bpm: 120, tracks: [track] }, voicebank, cache: new VocalCache(), decodeContext };
}

test('timer-based cancellation is handled before synchronous phrase rendering', async () => {
  const input = fixture(); let cancelled = false;
  const result = await buildVocalSegments({ ...input, onProgress: () => setTimeout(() => { cancelled = true; }, 0), shouldCancel: () => cancelled });
  assert.equal(result.cancelled, true);
  assert.equal(result.rendered, 0);
  assert.equal(result.segments.length, 0);
});

test('cached audio preserves missing-lyric warnings and respects output sample rate', async () => {
  const input = fixture();
  input.project.tracks[0].patterns[0].notes[0].lyric = 'unknown';
  const first = await buildVocalSegments(input);
  const second = await buildVocalSegments(input);
  assert.equal(first.misses.length, 1);
  assert.deepEqual(second.misses, first.misses);
  assert.equal(second.cached, 1);
  const changed = await buildVocalSegments({ ...input, sampleRate: 48000 });
  assert.equal(changed.rendered, 1);
  assert.equal(changed.segments[0].buffer.sampleRate, 48000);
});

test('phrase renderer receives track reference pitch, and its cached audio changes', async () => {
  const input = fixture();
  input.project.tracks[0].vocal.bankPitch = 57;
  const first = await buildVocalSegments(input);
  input.project.tracks[0].vocal.bankPitch = 60;
  const second = await buildVocalSegments(input);
  assert.equal(second.rendered, 1);
  assert.notDeepEqual(first.segments[0].buffer.getChannelData(0), second.segments[0].buffer.getChannelData(0));
});
