import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

import { demoProject } from '../src/model.mjs';
import { normalizePedals } from '../src/pedals.mjs';
import { buildMixGraph } from '../src/mix.mjs';
import { arrangeSlices } from '../src/sampler.mjs';
import { defaultSynth, spawnSynthVoice } from '../src/synth.mjs';
import { createPostFxChain, getPostFxScene } from '../src/post-fx.mjs';
import { applyLatencyShift } from '../src/recording-pro.mjs';
import { extractTextToolCalls, DESTRUCTIVE_TOOLS, parseLocalIntent } from '../src/agent-api.mjs';
import { getInstrument } from '../src/instruments.mjs';
import { VocalPreview } from '../src/vocal/preview.mjs';
import { pitchOffsetAt } from '../src/vocal/pitch.mjs';

function createMockAudioCtx() {
  const mkParam = (v = 0) => {
    const events = [];
    const p = {
      value: v,
      events,
      setValueAtTime(val, t) { events.push({ op: 'set', val, t }); p.value = val; },
      linearRampToValueAtTime(val, t) { events.push({ op: 'linear', val, t }); p.value = val; },
      exponentialRampToValueAtTime(val, t) { events.push({ op: 'exp', val, t }); p.value = val; },
      setTargetAtTime(val, t, tc) { events.push({ op: 'target', val, t, tc }); p.value = val; },
      cancelScheduledValues(t) { events.push({ op: 'cancel', t }); }
    };
    return p;
  };
  const created = { gains: [], filters: [], oscs: [] };
  const mkNode = (extra = {}) => ({
    connections: [],
    connect(dest) { this.connections.push(dest); return dest; },
    disconnect() { this.connections = []; },
    ...extra
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    destination: mkNode(),
    createGain() { const n = mkNode({ gain: mkParam(1) }); created.gains.push(n); return n; },
    createStereoPanner() { return mkNode({ pan: mkParam(0) }); },
    createBiquadFilter() {
      const n = mkNode({ type: 'peaking', frequency: mkParam(1000), gain: mkParam(0), Q: mkParam(1) });
      created.filters.push(n);
      return n;
    },
    createDynamicsCompressor() {
      return mkNode({ threshold: mkParam(-24), ratio: mkParam(4), attack: mkParam(0.01), release: mkParam(0.2), knee: mkParam(6), reduction: 0 });
    },
    createWaveShaper() { return mkNode({ curve: null, oversample: 'none' }); },
    createDelay() { return mkNode({ delayTime: mkParam(0) }); },
    createOscillator() {
      const o = mkNode({ type: 'sine', frequency: mkParam(440), detune: mkParam(0), start() {}, stop() {} });
      created.oscs.push(o);
      return o;
    },
    createConstantSource() { return mkNode({ offset: mkParam(0), start() {}, stop() {} }); },
    createChannelSplitter() { return mkNode(); },
    createChannelMerger() { return mkNode(); },
    createConvolver() { return mkNode({ buffer: null, normalize: true }); },
    createAnalyser() { return mkNode({ fftSize: 256, getFloatTimeDomainData() {} }); },
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
    },
    createBufferSource() {
      return mkNode({ buffer: null, loop: false, playbackRate: mkParam(1), start() {}, stop() {} });
    }
  };
  return { ctx, created };
}

test('P2 #36: Pedals order preservation & DSP wiring, Pro-Q lowcut dB Q, masterGain 2.0, sampler BPM, synth CC11 anchor & negative latency', () => {
  // normalizePedals preserves sanitized pedal order
  const norm = normalizePedals({ order: ['delay', 'amp', 'invalid', 'delay', 'chorus'] });
  assert.deepEqual(norm.order, ['delay', 'amp', 'chorus']);

  // buildMixGraph allows masterGain up to 2.0 and converts lowcut linear Q to Web Audio dB
  const { ctx } = createMockAudioCtx();
  const project = demoProject();
  project.masterGain = 1.85;
  project.tracks[0].mix = { eq: [{ type: 'lowcut', freq: 120, gain: 0, q: 2.0, enabled: true }], bypassEq: false };
  project.tracks[0].pedals = { order: ['delay', 'amp', 'chorus'] };
  const graph = buildMixGraph(ctx, project);
  assert.equal(graph.master.gain.value, 1.85, 'buildMixGraph must allow masterGain up to 2.0');
  const ch = graph.channels.get(project.tracks[0].id);
  const expectedDbQ = 20 * Math.log10(2.0);
  assert.ok(Math.abs(ch.eqNodes[0].Q.value - expectedDbQ) < 1e-4, `expected lowcut Q in dB (${expectedDbQ}), got ${ch.eqNodes[0].Q.value}`);
  graph.dispose();

  // arrangeSlices converts seconds -> beats when explicit bpm is provided
  const slices = [
    { id: 's1', start: 0, end: 0.5 },
    { id: 's2', start: 0.5, end: 1.0 }
  ];
  const at120 = arrangeSlices(slices, { mode: 'original', bpm: 120 });
  assert.equal(at120[0].start, 0);
  assert.equal(at120[0].duration, 1.0);
  assert.equal(at120[1].start, 1.0);

  // spawnSynthVoice anchors CC11 expression ramp with setValueAtTime and honors event.pitchBend
  const { ctx: sctx, created: sc } = createMockAudioCtx();
  const design = defaultSynth();
  spawnSynthVoice(sctx, design, { pitch: 60, velocity: 0.8, pitchBend: 0.5 }, 1.0, 0.5, sctx.destination, {
    expression: [{ seconds: 0.25, value: 0.5 }]
  });
  const osc = sc.oscs[0];
  assert.ok(osc.detune.value >= 99, `expected event.pitchBend 0.5 -> +100 cents detune, got ${osc.detune.value}`);
  const exprGain = sc.gains.find((g) => g.gain.events.some((e) => e.op === 'linear' && e.val === 0.5));
  assert.ok(exprGain, 'CC11 controller gain node created');
  assert.equal(exprGain.gain.events[0].op, 'set', 'CC11 ramp must start with setValueAtTime anchor');

  // applyLatencyShift handles negative latency by shifting clip start forward in beats
  const neg = applyLatencyShift(2.0, -50, 120);
  assert.equal(neg.sourceOffset, 0);
  assert.equal(neg.startShiftBeats, 0.1);
});

test('P3 #39: Post-FX scene.texture actually modulates DSP texture wet gain', () => {
  const { ctx, created } = createMockAudioCtx();
  const phone = getPostFxScene('telephone');
  const chain = createPostFxChain(ctx, { scene: { ...phone.scene, preset: 'telephone', on: true } });
  const activeWet = created.gains.filter((g) => Math.abs(g.gain.value - phone.scene.texture * 0.32) < 1e-6);
  assert.equal(activeWet.length, 1, 'textureWet gain node should reflect telephone scene.texture');
  chain.apply({ scene: { ...phone.scene, preset: 'telephone', on: true, texture: 0 } });
  assert.equal(activeWet[0].gain.value, 0, 'texture=0 must mute texture path cleanly');
  chain.dispose();
});

test('P2 #38: Agent nested-JSON extractor, DESTRUCTIVE_TOOLS, real guofeng IDs, VocalPreview engine isolation & pitchOffsetAt interpolation', async () => {
  // Balanced-brace extractor parses un-fenced JSON with nested args/arrays
  const nested = '我将配置均衡器 {"tool":"configure_proq_eq","args":{"trackId":"t1","bands":[{"type":"bell","freq":1200,"gain":3.5,"q":1.2}]}} 完成。';
  const calls = extractTextToolCalls(nested);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].function.name, 'configure_proq_eq');
  const parsedArgs = JSON.parse(calls[0].function.arguments);
  assert.equal(parsedArgs.bands[0].freq, 1200);

  // compose_full_song is marked destructive so non-Full-Access asks confirmation
  assert.equal(DESTRUCTIVE_TOOLS.has('compose_full_song'), true);

  // parseLocalIntent maps Chinese guofeng requests to real catalog IDs
  const kotoIntent = parseLocalIntent('添加一条古筝轨');
  assert.equal(kotoIntent?.tool, 'create_track');
  assert.equal(kotoIntent?.args?.instrumentId, 'koto');
  assert.ok(getInstrument(kotoIntent.args.instrumentId), 'resolved instrumentId must exist in INSTRUMENTS');

  // VocalPreview uses builtin singer for builtin tracks and never touches UTAU voicebank for diffsinger/builtin
  const preview = new VocalPreview();
  const { ctx } = createMockAudioCtx();
  let utauTouched = false;
  const fakeUtauBank = {
    fingerprint: 'utau-fp',
    bankPitch: 60,
    aliasFor() { utauTouched = true; return 'a'; }
  };
  const builtinBuf = await preview.get({
    track: { vocal: { engine: 'builtin', singerId: 'harmonia-sora', language: 'ja' } },
    voicebank: fakeUtauBank,
    pitch: 64,
    context: ctx
  });
  assert.ok(builtinBuf && builtinBuf.length > 0);
  assert.equal(utauTouched, false, 'builtin vocal track preview must not query UTAU voicebank');

  const dsBuf = await preview.get({
    track: { vocal: { engine: 'diffsinger', language: 'zh' } },
    voicebank: fakeUtauBank,
    pitch: 64,
    context: ctx
  });
  assert.ok(dsBuf && dsBuf.length > 0);
  assert.equal(utauTouched, false, 'diffsinger vocal track preview must not query UTAU voicebank');

  // pitchOffsetAt interpolates voice.bend instead of accumulating all past bend points, and guards NaN
  const voice = {
    start: 0,
    end: 1,
    pitch: 60,
    fromPitch: 60,
    glide: 0,
    scoopSec: 0,
    scoopSemis: 0,
    overshoot: 0,
    fallSemis: 0,
    hardTune: false,
    melisma: 'none',
    vibrato: { depth: 0, rate: 5, delay: 1, curve: [], scale: 1 },
    bend: [
      { offset: 0, value: 0 },
      { offset: 0.2, value: 0.5 },
      { offset: 0.4, value: 1.0 }
    ]
  };
  const mid = pitchOffsetAt(voice, 0.3);
  assert.ok(Math.abs(mid - 0.75) < 1e-4, `expected linear interpolation 0.75 at t=0.3, got ${mid}`);
  const end = pitchOffsetAt(voice, 0.5);
  assert.ok(Math.abs(end - 1.0) < 1e-4, `expected held bend 1.0 (not cumulative 1.5), got ${end}`);
  assert.equal(pitchOffsetAt(voice, Number.NaN), 0, 'NaN timeSeconds must safely return 0');
});

test('P2/P3 #37–#43: Source-level invariants across UI, Electron SSE/MCP, DiffSinger, Swift Speech & packaging scripts', async () => {
  const [mainJs, mainCjs, dsCjs, dsPy, protoCjs, swift, pkgMac, pkgWin, paramCtrl] = await Promise.all([
    fs.readFile(new URL('../src/main.mjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../electron/main.cjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../electron/diffsinger.cjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../../tools/diffsinger_render.py', import.meta.url), 'utf8'),
    fs.readFile(new URL('../electron/font-protocol.cjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../electron/speech-macos.swift', import.meta.url), 'utf8'),
    fs.readFile(new URL('../scripts/package.mjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../scripts/package-win.mjs', import.meta.url), 'utf8'),
    fs.readFile(new URL('../src/parameter-controls.mjs', import.meta.url), 'utf8')
  ]);

  // UI fixes
  assert.match(paramCtrl, /\.pf-knobs-row input\[type="number"\]/, 'Post-FX inputs enhanced as knobs');
  assert.match(mainJs, /'pedalboard-dialog','melodyne-dialog','plugin-hub-dialog','cmd-palette-dialog'/, 'openModal clears specialized dialog classes');
  assert.match(mainJs, /if\(\$\('tempo'\)\)\{\n\s*const bpmEl=\$\('tempo'\)/, 'vertical BPM drag targets #tempo');
  assert.match(mainJs, /classList\.toggle\('is-muted',track\.mute\)/, 'mute toggle uses is-muted class');
  assert.match(mainJs, /!event\.target\.closest\('#track-add'\)/, 'outside-click closes #track-add popover');
  assert.ok(!mainJs.includes("openModal('歌声工坊 · ' + esc("), 'no double-escaped vocal workshop title');
  assert.ok(!mainJs.includes("openModal('鼓件混音 · '+esc("), 'no double-escaped drum mixer title');
  assert.ok(!mainJs.includes("openAudioModal('音色链工作台 · '+esc("), 'no double-escaped pedalboard title');

  // Electron & DiffSinger & Packaging hygiene
  assert.ok(!mainCjs.includes("Documents','ChatGPT','music"), 'no hardcoded dev path in electron/main.cjs');
  assert.ok(!dsCjs.includes("Documents', 'ChatGPT', 'music"), 'no hardcoded dev path in electron/diffsinger.cjs');
  assert.match(mainCjs, /Buffer\.concat\(chunks\)\.toString\('utf8'\)/, 'Live MCP server decodes UTF-8 from Buffer chunks');
  assert.match(mainCjs, /mode:0o600/, 'mcp-bridge.json written with owner-only 0600 permissions');
  assert.match(mainCjs, /buffer\+=decoder\.decode\(\);/, 'SSE stream flushes trailing decoder buffer');
  assert.ok(!dsPy.includes('chiaki_vocoder_2026.11.1.onnx'), 'DiffSinger discovers vocoder dynamically');
  assert.ok(!dsPy.includes('embeds/chiaki.emb'), 'DiffSinger discovers .emb dynamically');
  assert.match(protoCjs, /function decodePathSegment/, 'font-protocol guards malformed percent encoding');
  assert.match(swift, /canOnDevice = recognizer\.supportsOnDeviceRecognition/, 'Swift speech skips duplicate online pass when on-device unavailable');
  assert.match(pkgMac, /renderer\\\.js\\\.map/, 'macOS package excludes renderer.js.map');
  assert.match(pkgMac, /assets\\\/demos/, 'macOS package avoids duplicating assets/demos inside asar');
  assert.match(pkgWin, /renderer\\\.js\\\.map/, 'Windows package excludes renderer.js.map');
});
