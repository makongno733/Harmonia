import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createChannel } from '../src/mix.mjs';
import { buildImpulseResponse } from '../src/reverb.mjs';
import { parseSoundFont, findPreset, resolveVoices, mergeGenerators, timecentsToSeconds } from '../src/sf2/parse.mjs';
import { scheduleVoice } from '../src/sf2/player.mjs';
import { spawnVoice } from '../src/audio.mjs';
import { defaultSynth } from '../src/synth.mjs';
import { buildVocaloidSegments } from '../src/vocal/builtin-singers.mjs';
import { normalizeVocalStyle, presetStyleFor } from '../src/vocal/pitch.mjs';
import { workshopMarkup, ensureWorkflow } from '../src/vocal-workshop.mjs';
import { demoProject, createVocalTrack, validateProject, uid } from '../src/model.mjs';
import { scaleId, isScaleId } from '../src/scales.mjs';
import { SCALE_INTERVALS, parseRomanChord } from '../src/music-theory.mjs';
import { executeAgentTool } from '../src/agent-api.mjs';

const require = createRequire(import.meta.url);
const { sanitizeChatMessages } = require('../electron/chat-sanitize.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

function createMockAudioContext() {
  const mkParam = (v = 0) => ({
    value: v,
    events: [],
    setValueAtTime(x, t) { this.value = x; this.events.push(['set', x, t]); },
    linearRampToValueAtTime(x, t) { this.value = x; this.events.push(['lin', x, t]); },
    exponentialRampToValueAtTime(x, t) { this.value = x; this.events.push(['exp', x, t]); },
    setTargetAtTime(x, t) { this.value = x; this.events.push(['target', x, t]); },
    cancelScheduledValues() {}
  });
  const mkNode = () => ({
    connect(dest) { return dest; },
    disconnect() {},
    start() {},
    stop() {}
  });
  const nodes = { gains: [], oscs: [], sources: [] };
  return {
    currentTime: 0,
    sampleRate: 44100,
    nodes,
    destination: mkNode(),
    createGain: () => { const n = { ...mkNode(), gain: mkParam(1) }; nodes.gains.push(n); return n; },
    createBiquadFilter: () => ({ ...mkNode(), type: 'peaking', frequency: mkParam(1000), Q: mkParam(1), gain: mkParam(0) }),
    createWaveShaper: () => ({ ...mkNode(), curve: null, oversample: 'none' }),
    createOscillator: () => { const n = { ...mkNode(), type: 'sine', frequency: mkParam(440), detune: mkParam(0) }; nodes.oscs.push(n); return n; },
    createConstantSource: () => ({ ...mkNode(), offset: mkParam(0) }),
    createDelay: () => ({ ...mkNode(), delayTime: mkParam(0) }),
    createStereoPanner: () => ({ ...mkNode(), pan: mkParam(0) }),
    createChannelSplitter: () => mkNode(),
    createChannelMerger: () => mkNode(),
    createDynamicsCompressor: () => ({ ...mkNode(), threshold: mkParam(-24), knee: mkParam(6), ratio: mkParam(4), attack: mkParam(0.008), release: mkParam(0.18) }),
    createAnalyser: () => ({ ...mkNode(), fftSize: 256, smoothingTimeConstant: 0.6 }),
    createBuffer: (ch, len, sr) => {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: (i) => data[i] };
    },
    createConvolver: () => ({ ...mkNode(), buffer: null }),
    createBufferSource: () => { const n = { ...mkNode(), buffer: null, playbackRate: mkParam(1) }; nodes.sources.push(n); return n; }
  };
}

// ─── P0 #1: Mono tracks upmix cleanly to both L & R channels ───
test('P0-1: mix channel input/widthIn force stereo speaker upmixing and compressor worklet mirrors mono to stereo', () => {
  const ctx = createMockAudioContext();
  const master = ctx.createGain();
  const reverbInput = ctx.createGain();
  const ch = createChannel(ctx, { id: 'v1', kind: 'vocal', instrument: 'keys', gain: 0.8, pan: 0 }, { master, reverbInput });
  assert.equal(ch.input.channelCount, 2);
  assert.equal(ch.input.channelCountMode, 'explicit');
  assert.equal(ch.input.channelInterpretation, 'speakers');

  // Execute the real AudioWorklet processor source in a minimal VM sandbox
  const compSource = fs.readFileSync(path.join(APP_ROOT, 'src', 'compressor.mjs'), 'utf8');
  const match = compSource.match(/const WORKLET_SOURCE = `([\s\S]*?)`;/);
  assert.ok(match, 'WORKLET_SOURCE must be present in compressor.mjs');
  let ProcessorClass = null;
  const sandbox = {
    sampleRate: 44100,
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage() {} }; } },
    registerProcessor: (_name, Cls) => { ProcessorClass = Cls; }
  };
  vm.runInNewContext(match[1], sandbox);
  assert.ok(ProcessorClass, 'MuselineCompressorProcessor should register');

  const proc = new ProcessorClass();
  const params = {
    threshold: new Float32Array([-6]),
    ratio: new Float32Array([2]),
    attack: new Float32Array([0.008]),
    release: new Float32Array([0.18]),
    knee: new Float32Array([6]),
    gateOn: new Float32Array([0]),
    gateThreshold: new Float32Array([-55]),
    gateRelease: new Float32Array([0.12])
  };
  // 1-channel mono input -> 2-channel stereo output must fill BOTH L and R equally
  const monoIn = [new Float32Array([0.4, -0.4, 0.25, -0.25])];
  const stereoOut = [new Float32Array(4), new Float32Array(4)];
  proc.process([monoIn], [stereoOut], params);
  for (let i = 0; i < 4; i += 1) {
    assert.ok(Math.abs(stereoOut[0][i]) > 0.1, 'Left channel should be non-silent');
    assert.equal(stereoOut[1][i], stereoOut[0][i], 'Right channel must mirror mono Left channel instead of silence');
  }
  // >2-channel input -> 2-channel output must never throw out-of-bounds TypeError
  const quadIn = [new Float32Array(4).fill(0.2), new Float32Array(4).fill(0.3), new Float32Array(4).fill(0.1), new Float32Array(4).fill(0.1)];
  const stereoOut2 = [new Float32Array(4), new Float32Array(4)];
  assert.doesNotThrow(() => proc.process([quadIn], [stereoOut2], params));
});

// ─── P0 #2 & #3: Background export supports DiffSinger worker, VOCALOID tracks, and UTAU prefixMapText ───
test('P0-2/3: buildVocaloidSegments renders synced WAV & builtin fallback; main.cjs/export-page/main.mjs wire export cleanly', async () => {
  const ctx = createMockAudioContext();
  const project = demoProject();
  const vtSynced = createVocalTrack('洛天依 · 真声', 16, [{ id: uid(), start: 0, pitch: 69, duration: 1, velocity: 0.85, lyric: '星' }]);
  vtSynced.vocal = { engine: 'vocaloid', singerName: '洛天依 · 婉', syncedAssetId: 'abcd1234', syncedStartBeat: 4, language: 'zh' };
  const vtFallback = createVocalTrack('洛天依 · 预览', 16, [{ id: uid(), start: 0, pitch: 69, duration: 1, velocity: 0.85, lyric: '光' }]);
  vtFallback.vocal = { engine: 'vocaloid', singerName: '洛天依 · 萌', language: 'zh' };
  project.tracks.push(vtSynced, vtFallback);

  const syncedBuf = ctx.createBuffer(1, 22050, 44100);
  syncedBuf.getChannelData(0).fill(0.5);
  ctx.decodeAudioData = async () => syncedBuf;
  const built = await buildVocaloidSegments({
    project,
    decodeContext: ctx,
    fetchAudio: async (id) => (id === 'abcd1234' ? new ArrayBuffer(16) : null),
    sampleRate: 22050
  });
  assert.equal(built.misses.length, 0);
  assert.equal(built.segments.length, 2);
  assert.equal(built.segments[0].trackId, vtSynced.id);
  assert.equal(built.segments[0].startBeat, 4);
  assert.equal(built.segments[0].buffer, syncedBuf);
  assert.equal(built.segments[1].trackId, vtFallback.id);
  assert.ok(built.segments[1].buffer.length > 0);

  const mainCjs = fs.readFileSync(path.join(APP_ROOT, 'electron', 'main.cjs'), 'utf8');
  assert.ok(mainCjs.includes('exportJob.worker.webContents'), 'diffsinger:render must allow active export worker');
  const exportPage = fs.readFileSync(path.join(APP_ROOT, 'src', 'export-page.mjs'), 'utf8');
  assert.ok(exportPage.includes('buildVocaloidSegments'), 'export-page.mjs must render VOCALOID tracks');
  const mainMjs = fs.readFileSync(path.join(APP_ROOT, 'src', 'main.mjs'), 'utf8');
  assert.ok(mainMjs.includes('prefixMapText:state.voicebank.prefixMapText'), 'exportBackground must forward prefixMapText');
});

// ─── P0 #4: Articulation pitch bends work on Synth (no TypeError) and SF2 ───
test('P0-4: articulation pitch bends do not crash synth and apply ramps on both synth and SF2', () => {
  const ctx = createMockAudioContext();
  const dest = ctx.createGain();
  const design = defaultSynth('lead');
  assert.doesNotThrow(() => {
    spawnVoice(ctx, null, {
      pitch: 64, velocity: 0.85, instrument: 'keys', articulation: 'glide', synth: design
    }, 1.0, 0.6, dest);
  });
  assert.ok(ctx.nodes.oscs.some((o) => o.detune.events.some((e) => e[0] === 'lin')), 'synth glide should schedule detune ramp');

  const sf2Ctx = createMockAudioContext();
  const fakeBuf = sf2Ctx.createBuffer(1, 4410, 44100);
  const fakeBank = { audioBuffer: () => fakeBuf, shouldBypassFilter: () => true };
  const fakeVoice = {
    sample: { rate: 44100 },
    cents: 0,
    loopMode: 0,
    loopStart: 0,
    loopEnd: 0,
    sampleStart: 0,
    pan: 0,
    filterCents: 13500,
    filterQDb: 0,
    attenuationCb: 0,
    envelope: { delay: -12000, attack: -12000, hold: -12000, decay: -12000, sustainCb: 0, release: -6000, keynumToHold: 0, keynumToDecay: 0 }
  };
  scheduleVoice(sf2Ctx, fakeBank, fakeVoice, {
    when: 0.5,
    duration: 0.5,
    velocity: 100,
    destination: sf2Ctx.createGain(),
    bend: [{ seconds: 0, value: -0.95 }, { seconds: 0.1, value: 0 }]
  });
  const srcEvents = sf2Ctx.nodes.sources[0].playbackRate.events;
  assert.ok(srcEvents.some((e) => e[0] === 'set'), 'SF2 bend should anchor initial playbackRate');
  assert.ok(srcEvents.some((e) => e[0] === 'lin'), 'SF2 bend should ramp playbackRate');
});

// ─── P0 #5: Reverb damping=0 is bright & non-silent, damping=1 is darker ───
test('P0-5: buildImpulseResponse damping=0 is non-silent bright and damping=1 attenuates high frequencies', () => {
  const ctx = createMockAudioContext();
  const bright = buildImpulseResponse(ctx, { seconds: 1.0, decay: 2.0, damping: 0, seed: 11 });
  const dark = buildImpulseResponse(ctx, { seconds: 1.0, decay: 2.0, damping: 1, seed: 11 });
  const bData = bright.getChannelData(0);
  const dData = dark.getChannelData(0);
  const rms = (arr) => Math.sqrt(arr.reduce((s, x) => s + x * x, 0) / arr.length);
  const hfDiff = (arr) => {
    let s = 0;
    for (let i = 1; i < arr.length; i += 1) { const d = arr[i] - arr[i - 1]; s += d * d; }
    return Math.sqrt(s / arr.length);
  };
  assert.ok(rms(bData) > 0.05, `damping=0 must NOT be silent (got rms=${rms(bData)})`);
  assert.ok(rms(dData) > 0.01, `damping=1 must still be audible (got rms=${rms(dData)})`);
  assert.ok(hfDiff(bData) / rms(bData) > hfDiff(dData) / rms(dData) * 1.5, 'damping=0 should be significantly brighter than damping=1');
});

// ─── P0 #6: SF2 preset deltas add onto GENERATOR_DEFAULTS, fixing Vibraphone & GM presets ───
test('P0-6: SF2 mergeGenerators applies preset deltas onto GENERATOR_DEFAULTS and ignores preset-only absolute gens', () => {
  const merged = mergeGenerators({}, { attackVolEnv: 3600, initialFilterFc: -2084, sampleModes: 1 });
  assert.equal(merged.attackVolEnv, -8400, 'preset +3600 attack delta on default -12000 must equal -8400');
  assert.equal(merged.initialFilterFc, 11416, 'preset -2084 filter delta on default 13500 must equal 11416');
  assert.equal(merged.sampleModes, undefined, 'preset-level sampleModes must be ignored per SF2.04 §9.4');

  const sf2Path = path.join(APP_ROOT, 'assets', 'soundfonts', 'museline-core.sf2');
  if (fs.existsSync(sf2Path)) {
    const font = parseSoundFont(fs.readFileSync(sf2Path));
    const vibe = resolveVoices(font, findPreset(font, 0, 11), 60, 100)[0];
    assert.ok(vibe, 'Vibraphone voice should resolve');
    assert.ok(timecentsToSeconds(vibe.envelope.attack) < 0.05, `Vibraphone attack should be fast (<50ms), got ${timecentsToSeconds(vibe.envelope.attack)}s`);
    const egrand = resolveVoices(font, findPreset(font, 0, 2), 60, 100)[0];
    assert.ok(egrand.filterCents > 8000, `Electric Grand filterCents should not collapse to 1500 floor, got ${egrand.filterCents}`);
  }
});

// ─── P0 #7, #8, #9: Template resetPath, piano roll local beat, syncTrackMirrors, doExport ───
test('P0-7/8/9: main.mjs fixes template path reset, piano roll local beat, and removes undefined function calls', () => {
  const mainMjs = fs.readFileSync(path.join(APP_ROOT, 'src', 'main.mjs'), 'utf8');
  assert.ok(!mainMjs.includes('syncTrackGainUI('), 'undefined syncTrackGainUI must be replaced with syncTrackMirrors');
  assert.ok(!mainMjs.includes('doExportMidi('), 'undefined doExportMidi must be replaced with doExport("mid")');
  assert.ok(!mainMjs.includes('doExportWav('), 'undefined doExportWav must be replaced with doExport("wav")');
  assert.ok(!mainMjs.includes('const local=patternBeat(start.beat);'), 'pianoPointerDown must use pattern-local start.beat');
  const tplStart = mainMjs.indexOf('function openTemplateGallery()');
  const tplChunk = mainMjs.slice(tplStart, tplStart + 900);
  assert.ok(tplChunk.includes('bridge?.resetPath()'), 'openTemplateGallery must reset projectPath before replaceProject');
});

// ─── P0 #10: normalizeVocalStyle is strictly idempotent and XY drag/reset never compounds ───
test('P0-10: normalizeVocalStyle is idempotent across repeated calls, XY pad drags, and neutral reset', () => {
  const base = normalizeVocalStyle({ preset: 'synthv-ai', moodEnergy: 0.5, moodAir: 0.5 });
  let cur = normalizeVocalStyle({ preset: 'synthv-ai', moodEnergy: 0.9, moodAir: 0.85 });
  const firstPass = structuredClone(cur);
  // Simulate 50 consecutive 60Hz XY pad drags + 4x render chain calls
  for (let i = 0; i < 50; i += 1) {
    cur = normalizeVocalStyle({ ...cur, moodEnergy: 0.9, moodAir: 0.85 });
  }
  assert.equal(cur.tensionBoost, firstPass.tensionBoost, 'tensionBoost must not compound on repeated normalization');
  assert.equal(cur.vibratoDepth, firstPass.vibratoDepth, 'vibratoDepth must not compound');
  assert.equal(cur.breathBias, firstPass.breathBias, 'breathBias must not compound');
  assert.equal(cur.attack, firstPass.attack, 'attack must not compound');
  // Double-clicking XY pad back to (0.5, 0.5) must restore exact neutral preset parameters
  const reset = normalizeVocalStyle({ ...cur, moodEnergy: 0.5, moodAir: 0.5 });
  assert.equal(reset.tensionBoost, base.tensionBoost);
  assert.equal(reset.vibratoDepth, base.vibratoDepth);
  assert.equal(reset.breathBias, base.breathBias);
  // Explicit single-field override (like VocalPreview setting vibratoDepth: 0) must still be respected
  const preview = normalizeVocalStyle({ ...cur, vibratoDepth: 0, portamento: 0 });
  assert.equal(preview.vibratoDepth, 0);
  assert.equal(preview.portamento, 0);
});

// ─── P0 #11: Vocal Workshop escapes all HTML & validateProject rejects malicious workflow ───
test('P0-11: workshopMarkup escapes XSS payloads and validateProject rejects unsafe track.vocal.workflow', () => {
  const xssWorkflow = {
    nodes: [
      { id: 'n1"><img src=x onerror=alert(1)>', type: 'pitch', x: 10, y: 20, params: { 'portamento"><svg/onload=alert(1)>': 0.1 } },
      { id: 'bad', type: 'nonexistent_type', x: 0, y: 0, params: {} }
    ],
    edges: [{ from: 'n1"><img src=x onerror=alert(1)>', fromPort: 'pitch', to: 'n1"><script>alert(1)</script>', toPort: 'pitch">' }]
  };
  const html = workshopMarkup({ workflow: xssWorkflow, icon: () => '', selected: null, status: { text: '' }, running: false });
  assert.ok(!html.includes('<img src=x'), 'node.id XSS payload must be escaped');
  assert.ok(!html.includes('<svg/onload='), 'param key XSS payload must be escaped');
  assert.ok(!html.includes('<script>'), 'edge XSS payload must be escaped');

  const safeWf = ensureWorkflow(xssWorkflow);
  assert.equal(safeWf.nodes.length, 1, 'unknown node types must be filtered by ensureWorkflow');
  assert.deepEqual(Object.keys(safeWf.nodes[0].params).sort(), ['portamento', 'vibrato', 'vibratoRate']);

  const proj = demoProject();
  const vt = createVocalTrack('主唱', 16, [{ id: uid(), start: 0, pitch: 64, duration: 1, velocity: 0.8, lyric: 'a' }]);
  vt.vocal = { engine: 'utau', workflow: xssWorkflow };
  proj.tracks.push(vt);
  assert.throws(() => validateProject(proj), /歌声工坊/);
});

// ─── P0 #12: sanitizeChatMessages keeps active user prompt past 24 messages ───
test('P0-12: sanitizeChatMessages preserves active user turn and tool pairs when single turn exceeds 24 messages', () => {
  const msgs = [
    { role: 'system', content: 'You are Harmonia Super Music Agent.' },
    { role: 'user', content: '写一首 164 BPM 东方风格完整乐曲' }
  ];
  for (let i = 0; i < 16; i += 1) {
    msgs.push({
      role: 'assistant',
      content: '',
      tool_calls: [{ id: `call_${i}`, type: 'function', function: { name: 'edit_notes', arguments: JSON.stringify({ step: i }) } }]
    });
    msgs.push({ role: 'tool', tool_call_id: `call_${i}`, content: JSON.stringify({ ok: true, step: i }) });
  }
  // 1 system + 1 user + 32 assistant/tool = 34 messages (> 24)
  const out = sanitizeChatMessages(msgs, { stripTools: false, maxMessages: 24 });
  assert.equal(out[0].role, 'system');
  assert.equal(out[1].role, 'user');
  assert.equal(out[1].content, '写一首 164 BPM 东方风格完整乐曲', 'active user prompt must never be dropped');
  assert.ok(out.length > 2 && out.length <= 25, `expected bounded non-empty history, got ${out.length}`);
  assert.equal(out[2].role, 'assistant', 'first kept turn after user must start with assistant(tool_calls)');
  assert.ok(Array.isArray(out[2].tool_calls) && out[2].tool_calls.length === 1);
  assert.equal(out[3].role, 'tool');
  assert.equal(out[out.length - 1].tool_call_id, 'call_15', 'most recent tool result must be preserved');
});

// ─── P0 #13: Scale IDs unified across Agent, Music Theory, scales.mjs, and validateProject ───
test('P0-13: kebab-case & canonical scale IDs work across Agent tools, validateProject, and Music Theory', async () => {
  assert.equal(scaleId('harmonic-minor'), 'harmonicMinor');
  assert.equal(scaleId('minor-pentatonic'), 'pentatonicMinor');
  assert.equal(scaleId('pentatonic'), 'pentatonicMajor');
  assert.ok(isScaleId('harmonic-minor') && isScaleId('harmonicMinor'));
  assert.deepEqual(SCALE_INTERVALS.aeolian, SCALE_INTERVALS.minor);
  assert.deepEqual(SCALE_INTERVALS.harmonicMinor, SCALE_INTERVALS['harmonic-minor']);
  assert.deepEqual(parseRomanChord('i', 9, 'aeolian'), parseRomanChord('i', 9, 'minor'));

  const project = demoProject();
  const state = { trackId: project.tracks[0].id, notes: new Set() };
  const ctx = { project, state, mutate: (_l, fn) => fn(), chooseClip: () => {} };
  const res = await executeAgentTool('set_project_settings', { scale: 'harmonic-minor' }, ctx);
  assert.equal(res.ok, true);
  assert.equal(project.scale, 'harmonicMinor');
  assert.doesNotThrow(() => validateProject(project));
});

// ─── P0 #14: Standalone MCP bundle runs outside app/ and packaging checks soundfont/optional g2p ───
test('P0-14: bundled harmonia-mcp-server.cjs runs standalone from /tmp and packaging scripts validate soundfont', () => {
  const bundle = path.join(APP_ROOT, 'build', 'harmonia-mcp-server.cjs');
  assert.ok(fs.existsSync(bundle), 'build/harmonia-mcp-server.cjs must be built by npm run build');
  const out = execFileSync(process.execPath, [bundle], {
    cwd: '/tmp',
    input: '{"jsonrpc":"2.0","id":1,"method":"initialize"}\n{"jsonrpc":"2.0","id":2,"method":"ping"}\n',
    encoding: 'utf8',
    timeout: 10000
  });
  const lines = out.trim().split(/\r?\n/).map((l) => JSON.parse(l));
  assert.equal(lines[0].result.serverInfo.name, 'harmonia-mcp');
  assert.deepEqual(lines[1].result, {});

  const pkgMac = fs.readFileSync(path.join(APP_ROOT, 'scripts', 'package.mjs'), 'utf8');
  const pkgWin = fs.readFileSync(path.join(APP_ROOT, 'scripts', 'package-win.mjs'), 'utf8');
  assert.ok(pkgMac.includes('museline-core.sf2') && pkgMac.includes('harmonia-mcp-server.cjs'));
  assert.ok(pkgWin.includes('museline-core.sf2') && pkgWin.includes('harmonia-mcp-server.cjs'));
});
