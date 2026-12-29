import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

import { demoProject, validateProject, eventsForProject, createVocalTrack } from '../src/model.mjs';
import { ensureCompressorWorklet, createTrackCompressor } from '../src/compressor.mjs';
import { buildMixGraph } from '../src/mix.mjs';
import { spawnDrumKitVoice } from '../src/drum-kits.mjs';
import { scheduleVoice } from '../src/sf2/player.mjs';
import { clipNotesToSeconds } from '../src/vocal/render.mjs';
import { parseOto } from '../src/vocal/oto.mjs';
import { stripTones } from '../src/vocal/phonemes.mjs';
import { parsePrefixMap, resolveAffix } from '../src/vocal/prefix-map.mjs';
import { buildDiffSingerSegments } from '../src/vocal/diffsinger.mjs';
import { parseUstx, exportTrackToUstx } from '../src/ustx.mjs';
import { exportMidi, importMidi } from '../src/midi.mjs';
import { parseSfz } from '../src/sfz.mjs';
import { buildVocaloidVpr } from '../src/vocal/vpr.mjs';
import { defaultWorkflow, resolveWorkshopRender } from '../src/vocal-graph.mjs';
import { characterEnergyMarkup } from '../src/track-character.mjs';
import { parseRomanChord } from '../src/music-theory.mjs';
import { executeAgentTool, analyzeMixAudio } from '../src/agent-api.mjs';
import { makeBand } from '../src/eq.mjs';
import { VoiceController } from '../src/voice-control.mjs';

const require = createRequire(import.meta.url);
const { createSampleLibrary } = require('../electron/sample-library.cjs');

// 轻量级 Web Audio mock（覆盖压缩器、混音图、鼓组 Clap、SF2 包络调度测试）
function createMockAudioContext({ workletDelayMs = 0, failWorklet = false } = {}) {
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
  const mkNode = (extra = {}) => ({
    connect() { return arguments[0]; },
    disconnect() {},
    ...extra
  });
  const created = { gains: [], filters: [], compressors: [], sources: [], addModuleCalls: 0 };
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    destination: mkNode(),
    audioWorklet: {
      async addModule() {
        created.addModuleCalls += 1;
        if (workletDelayMs) await new Promise((r) => setTimeout(r, workletDelayMs));
        if (failWorklet) throw new Error('worklet load failed');
      }
    },
    createGain() {
      const n = mkNode({ gain: mkParam(1) });
      created.gains.push(n);
      return n;
    },
    createStereoPanner() { return mkNode({ pan: mkParam(0) }); },
    createBiquadFilter() {
      const n = mkNode({ type: 'peaking', frequency: mkParam(1000), gain: mkParam(0), Q: mkParam(1) });
      created.filters.push(n);
      return n;
    },
    createDynamicsCompressor() {
      const n = mkNode({
        threshold: mkParam(-24),
        ratio: mkParam(12),
        attack: mkParam(0.003),
        release: mkParam(0.25),
        knee: mkParam(30),
        reduction: -4.2
      });
      created.compressors.push(n);
      return n;
    },
    createWaveShaper() { return mkNode({ curve: null, oversample: 'none' }); },
    createDelay() { return mkNode({ delayTime: mkParam(0) }); },
    createOscillator() { return mkNode({ type: 'sine', frequency: mkParam(440), start() {}, stop() {} }); },
    createChannelSplitter() { return mkNode(); },
    createChannelMerger() { return mkNode(); },
    createConvolver() { return mkNode({ buffer: null, normalize: true }); },
    createAnalyser() { return mkNode({ fftSize: 256, getFloatTimeDomainData() {} }); },
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: (c) => data[c] };
    },
    createBufferSource() {
      const s = mkNode({
        buffer: null,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: mkParam(1),
        start() {},
        stop() {}
      });
      created.sources.push(s);
      return s;
    }
  };
  return { ctx, created };
}

test('P1 #15 & #31 & #34: Electron main.cjs grants Web MIDI permission, isolates AI API key by origin, fixes Windows PS env & uses will-quit', async () => {
  const src = await fs.readFile(new URL('../electron/main.cjs', import.meta.url), 'utf8');
  assert.match(src, /if\(permission==='midi'\)return callback\(true\)/, 'Web MIDI permission granted for main window');
  assert.match(src, /const sameOrigin=\(a,b\)=>/, 'sameOrigin helper guards saved AI API keys');
  assert.match(src, /HARMONIA_WAV:tmpWav/, 'Windows voice transcription passes WAV path via env var');
  assert.match(src, /\$env:HARMONIA_WAV/, 'PowerShell script reads $env:HARMONIA_WAV instead of broken $args[0]');
  assert.match(src, /app\.on\('before-quit',\(\)=>\{quitting=true;\}\);/, 'before-quit only flags quitting');
  assert.match(src, /app\.on\('will-quit',\(\)=>\{stopLiveMcpBridge\(\);/, 'will-quit tears down MCP bridge & DiffSinger daemon');
});

test('P1 #17 & #21: Compressor setMix updates attack/release/knee, mix exposes channel.reduction, and ensureCompressorWorklet deduplicates concurrent loads', async () => {
  const { ctx, created } = createMockAudioContext({ workletDelayMs: 15 });
  const results = await Promise.all([
    ensureCompressorWorklet(ctx),
    ensureCompressorWorklet(ctx),
    ensureCompressorWorklet(ctx)
  ]);
  assert.equal(created.addModuleCalls, 1, 'concurrent ensureCompressorWorklet calls must coalesce into one addModule');
  assert.deepEqual(results, [true, true, true]);

  // Fallback DynamicsCompressorNode path updates attack/release/knee dynamically
  const { ctx: ctx2 } = createMockAudioContext({ failWorklet: true });
  const comp = createTrackCompressor(ctx2, { compThreshold: -20, compRatio: 4, compAttack: 0.012, compRelease: 0.22, compKnee: 8 });
  assert.equal(comp.node.knee.value, 8);
  comp.setMix({ compThreshold: -14, compRatio: 6, compAttack: 0.035, compRelease: 0.45, compKnee: 12, compMakeup: 3, compMix: 0.7 });
  assert.equal(comp.node.attack.value, 0.035);
  assert.equal(comp.node.release.value, 0.45);
  assert.equal(comp.node.knee.value, 12);

  // buildMixGraph exposes channel.reduction.value (negative dB)
  const project = demoProject();
  const graph = buildMixGraph(ctx2, project);
  const ch = graph.channels.get(project.tracks[0].id);
  assert.equal(typeof ch.reduction?.value, 'number');
  assert.ok(ch.reduction.value < 0, `expected negative GR from fallback compressor, got ${ch.reduction.value}`);
  graph.dispose();
});

test('P1 #20: Drum kit Clap pre-burst decay ramps never overlap the next burst start', () => {
  const { ctx, created } = createMockAudioContext();
  spawnDrumKitVoice(ctx, 'metal-kit', { pitch: 39, velocity: 0.9 }, 1.0, 0.5, ctx.destination);
  const clapGain = created.gains.find((g) => g.gain.events.length >= 6);
  assert.ok(clapGain, 'clap envelope gain node should be created');
  // Every scheduled event timestamp must be strictly non-decreasing (no backward-jumping ramps choking main tail)
  const times = clapGain.gain.events.map((e) => e.t);
  for (let i = 1; i < times.length; i++) {
    assert.ok(times[i] >= times[i - 1] - 1e-9, `clap event timestamps must be monotonic: ${times[i - 1]} -> ${times[i]}`);
  }
});

test('P1 #22: SF2 short-note volume envelope never schedules events past noteOff and ignores keynumToHold on attack', () => {
  const { ctx, created } = createMockAudioContext();
  const bank = {
    audioBuffer() { return ctx.createBuffer(1, 44100, 44100); }
  };
  const voice = {
    sample: { id: 's1', name: 'piano', rate: 44100 },
    cents: 0,
    attenuationCb: 0,
    sampleStart: 0,
    loopMode: 0,
    loopStart: 0,
    loopEnd: 0,
    gain: 0.8,
    pan: 0,
    filterCents: 13500,
    filterQ: 0,
    envelope: { delay: -12000, attack: -1200, hold: -1200, decay: -1200, sustain: 200, release: -2400, keynumToHold: 1200, keynumToDecay: 0 }
  };
  // Note duration 0.05s is much shorter than attack (~0.5s)
  scheduleVoice(ctx, bank, voice, { when: 1.0, duration: 0.05, velocity: 100, key: 84, destination: ctx.destination });
  const envGain = created.gains[0];
  assert.ok(envGain, 'SF2 voice gain created');
  const noteOff = 1.05;
  // Every scheduled envelope event must be at or before noteOff (no post-noteOff attack/decay swell)
  for (const ev of envGain.gain.events) {
    assert.ok(ev.t <= noteOff + 1e-6, `envelope event at ${ev.t} exceeds noteOff ${noteOff}`);
  }
  const ramp = envGain.gain.events.find((e) => e.op === 'linear');
  assert.ok(ramp && Math.abs(ramp.t - noteOff) < 1e-6, 'short note must ramp directly to noteOff');
});

test('P1 #24 & #25: Vocal oto blank alias, stripTones ü->v, prefix-map neutral row, clipNotesToSeconds sort, and DiffSinger small-gap retention', async () => {
  // Blank alias defaults to wav stem
  const oto = parseOto('ka.wav=,10,40,-60,20,15\n_a.wav=あ,5,30,-50,10,10');
  assert.equal(oto[0].alias, 'ka');
  assert.equal(oto[1].alias, 'あ');

  // stripTones preserves ü -> v before NFD diacritic stripping
  assert.equal(stripTones('lǜ'), 'lv');
  assert.equal(stripTones('nǚ'), 'nv');
  assert.equal(stripTones('lü'), 'lv');

  // prefix.map retains neutral empty-affix rows so mid-range overrides stay clean
  const pm = parsePrefixMap('C4\t\t\nC5\t\t_hi\nC3\tlo_\t');
  assert.equal(pm.size, 3);
  assert.deepEqual(resolveAffix(pm, 60), { prefix: '', suffix: '' });
  assert.deepEqual(resolveAffix(pm, 72), { prefix: '', suffix: '_hi' });

  // clipNotesToSeconds returns notes in chronological order
  const sorted = clipNotesToSeconds({
    notes: [
      { id: 'n2', start: 2, duration: 1, pitch: 64, lyric: 'み' },
      { id: 'n1', start: 0, duration: 1, pitch: 60, lyric: 'き' }
    ],
    patternLength: 4,
    clipStart: 0,
    clipLength: 4,
    bpm: 120
  });
  assert.equal(sorted[0].lyric, 'き');
  assert.equal(sorted[1].lyric, 'み');

  // DiffSinger folds small gaps in (1e-4, 0.015] into preceding note instead of losing timeline drift
  const proj = demoProject();
  const vt = createVocalTrack('DS', 16, [
    { id: 'd1', start: 0, duration: 0.98, pitch: 60, velocity: 0.8, lyric: 'a' },
    { id: 'd2', start: 1.0, duration: 1.0, pitch: 62, velocity: 0.8, lyric: 'i' }
  ]);
  vt.vocal = { engine: 'diffsinger', language: 'ja', diffsingerModel: '/tmp/fake-ds' };
  proj.tracks = [vt];
  proj.bpm = 120; // 0.02 beat = 0.01s = 10ms gap in (1e-4, 0.015]
  let capturedNotes = null;
  await buildDiffSingerSegments(proj, async (payload) => {
    capturedNotes = payload.spec.notes;
    return { ok: true, bytes: new ArrayBuffer(16) };
  }, {
    async decodeAudioData() {
      return { numberOfChannels: 1, length: 2205, sampleRate: 44100, getChannelData: () => new Float32Array(2205) };
    }
  });
  assert.ok(capturedNotes && capturedNotes.length === 2);
  assert.ok(Math.abs(capturedNotes[0].duration - 0.5) < 1e-4, `expected 10ms gap folded into note 0 (0.5s), got ${capturedNotes[0].duration}`);
});

test('P1 #26: USTX multi-part/empty/multi-clip, MIDI UTF-8 + CC decimation, SFZ spaces/defaults, and VPR non-Mandarin & non-overlap', () => {
  // USTX: custom resolution, first tempo only, multi voice_parts, unordered keys, valid empty YAML
  const ustx = `name: "Multi"
resolution: 960
tempos:
  - position: 0
    bpm: 140
  - position: 3840
    bpm: 180
voice_parts:
  - name: "P1"
    position: 0
    notes:
      - lyric: "あ"
        tone: 60
        duration: 960
        position: 0
  - name: "P2"
    position: 1920
    notes:
      - position: 0
        duration: 960
        tone: 64
        lyric: "い"
`;
  const parsedUstx = parseUstx(ustx);
  assert.equal(parsedUstx.bpm, 140, 'should use first tempo, not last');
  assert.equal(parsedUstx.notes.length, 2);
  assert.equal(parsedUstx.notes[0].lyric, 'あ');
  assert.equal(parsedUstx.notes[1].start, 2.0, 'part 2 offset 1920/960 = 2 beats');

  // Empty vocal track exports valid `notes: []`
  const emptyTrack = createVocalTrack('空轨', 16, []);
  const emptyYaml = exportTrackToUstx({ name: 'Empty', bpm: 120, bars: 4 }, emptyTrack);
  assert.ok(emptyYaml.includes('notes: []'));
  assert.equal(parseUstx(emptyYaml).notes.length, 0);

  // MIDI: UTF-8 track name & lyric roundtrip + >512 CC point decimation still passes validateProject
  const proj = demoProject();
  proj.tracks = [createVocalTrack('主唱·樱花', 16, [
    { id: 'v1', start: 0, duration: 1, pitch: 64, velocity: 0.8, lyric: '桜' },
    { id: 'v2', start: 1, duration: 1, pitch: 67, velocity: 0.8, lyric: '花' }
  ])];
  proj.tracks[0].patterns[0].cc = {
    1: Array.from({ length: 500 }, (_, i) => ({ beat: +(i * 0.03).toFixed(4), value: i % 128 }))
  };
  const midiBytes = exportMidi(proj);
  const imported = importMidi(midiBytes, '中文测试');
  validateProject(imported);
  assert.ok(imported.tracks[0].name.includes('主唱'), `expected UTF-8 track name, got ${imported.tracks[0].name}`);
  assert.equal(imported.tracks[0].patterns[0].notes[0].lyric, '桜');

  // SFZ: spaces in sample= path, glued header, omitted lokey/hikey defaults 0..127
  const sfz = parseSfz(`<group>ampeg_release=0.2
<region>sample=Samples/Grand Piano C4.wav pitch_keycenter=60
<region> sample=Snare Rim Shot.wav key=38`);
  assert.equal(sfz.length, 2);
  assert.equal(sfz[0].sample, 'Samples/Grand Piano C4.wav');
  assert.equal(sfz[0].lokey, 0);
  assert.equal(sfz[0].hikey, 127);
  assert.equal(sfz[1].sample, 'Snare Rim Shot.wav');
  assert.equal(sfz[1].lokey, 38);
  assert.equal(sfz[1].hikey, 38);

  // VPR: Japanese voice bank uses Japanese XSampa instead of Mandarin 'a', and overlaps are clamped
  const vprZip = buildVocaloidVpr({
    title: 'JP Test',
    bpm: 120,
    voiceName: 'Hatsune Miku',
    compID: 'JP_MIKU_ID',
    langID: 0,
    notes: [
      { start: 0, duration: 2.0, pitch: 64, lyric: 'き' },
      { start: 1.0, duration: 1.0, pitch: 67, lyric: 'み' }
    ]
  });
  const seq = vprZip.sequence;
  assert.ok(vprZip.zipBytes instanceof Uint8Array && vprZip.zipBytes.length > 0);
  const vprNotes = seq.tracks[0].parts[0].notes;
  assert.equal(vprNotes[0].phoneme, 'k\' i', 'Japanese kana should use Japanese XSampa');
  assert.ok(vprNotes[0].pos + vprNotes[0].duration <= vprNotes[1].pos, 'overlapping VPR notes must be clamped before next note');
});

test('P1 #27 & #30 & #31: Vocal workshop supports builtin/vocaloid, eventsForProject tolerates transient CC, track-character escapes XSS, VoiceController cancels safely', () => {
  const wf = defaultWorkflow();
  assert.equal(resolveWorkshopRender(wf, 'builtin').engine, 'builtin');
  assert.equal(resolveWorkshopRender(wf, 'vocaloid').engine, 'vocaloid');

  // eventsForProject no longer throws on transiently invalid pattern.cc
  const proj = demoProject();
  proj.tracks[0].patterns[0].cc = { 999: [{ beat: -5, value: 999 }] };
  assert.doesNotThrow(() => eventsForProject(proj));

  // track-character escapes malicious track name/id
  const html = characterEnergyMarkup({ id: 't1" onclick="alert(1)', name: '<img src=x onerror=alert(1)>', instrument: 'keys' });
  assert.ok(!html.includes('<img'), 'track name must be HTML-escaped');
  assert.ok(!html.includes('onclick="alert'), 'track id attribute must be escaped');

  // VoiceController stop() bumps sequence cleanly without throwing
  const vc = new VoiceController({ lang: 'zh-CN' });
  vc.stop();
  assert.equal(vc.active, false);
});

test('P1 #32 & #33: Minor bIII/bVI/bVII chord parsing + Super Music Agent safety, Melodyne/EQ fixes & validateProject compliance', async () => {
  // #32: In A minor (root = 9), bIII = C (0), bVI = F (5), bVII = G (7) — no double-flatting!
  assert.equal(parseRomanChord('bIII', 9, 'minor').rootPc, 0);
  assert.equal(parseRomanChord('bVI', 9, 'minor').rootPc, 5);
  assert.equal(parseRomanChord('bVII', 9, 'minor').rootPc, 7);
  assert.equal(parseRomanChord('i', 9, 'minor').rootPc, 9);
  assert.equal(parseRomanChord('#VII', 9, 'minor').rootPc, 8); // G# leading tone in Am

  const project = demoProject();
  const state = { trackId: project.tracks[0].id, clipId: project.tracks[0].clips[0].id, notes: new Set() };
  const ctx = {
    project,
    state,
    mutate: (_l, fn) => fn(),
    chooseClip: (tid, cid) => { state.trackId = tid; state.clipId = cid; }
  };

  // Explicit nonexistent trackId must fail instead of falling back to track 0
  const badUpdate = await executeAgentTool('update_track', { trackId: 'does-not-exist', gain: 0.1 }, ctx);
  assert.equal(badUpdate.ok, false);
  const badDeleteNoId = await executeAgentTool('delete_track', {}, ctx);
  assert.equal(badDeleteNoId.ok, false);
  const badDeleteMissing = await executeAgentTool('delete_track', { trackId: 'ghost-track' }, ctx);
  assert.equal(badDeleteMissing.ok, false);

  // configure_effects accepts 'gated' alias -> canonical 'gate'
  const revRes = await executeAgentTool('configure_effects', { trackId: project.tracks[0].id, reverbModel: 'gated' }, ctx);
  assert.equal(revRes.ok, true);
  assert.equal(project.reverb.model, 'gate');

  // configure_proq_eq maps highpass/lowpass -> lowcut/highcut
  const eqRes = await executeAgentTool('configure_proq_eq', {
    trackId: project.tracks[0].id,
    bands: [
      { type: 'highpass', freq: 120, gain: 0, q: 0.7 },
      { type: 'lowpass', freq: 8000, gain: 0, q: 0.7 }
    ]
  }, ctx);
  assert.equal(eqRes.ok, true);
  assert.equal(project.tracks[0].mix.eq[0].type, 'lowcut');
  assert.equal(project.tracks[0].mix.eq[1].type, 'highcut');

  // analyzeMixAudio respects linear responseAt & bypassEq: a deep -18dB cut lowers energy instead of boosting it
  const soloProj = demoProject();
  soloProj.tracks = [soloProj.tracks[0]];
  soloProj.tracks[0].patterns[0].notes = [{ id: 'eq1', start: 0, duration: 4, pitch: 69, velocity: 0.8 }]; // A4 = 440Hz
  soloProj.tracks[0].mix = { eq: [], bypassEq: false };
  const flatMix = analyzeMixAudio(soloProj, { startBar: 0, bars: 2 });
  soloProj.tracks[0].mix = { eq: [makeBand('bell', 440, -18, 0.8)], bypassEq: false };
  const cutMix = analyzeMixAudio(soloProj, { startBar: 0, bars: 2 });
  assert.ok(cutMix.lufs < flatMix.lufs, `expected -18dB EQ cut to lower LUFS (${cutMix.lufs} < ${flatMix.lufs})`);
  soloProj.tracks[0].mix.bypassEq = true;
  const bypassedMix = analyzeMixAudio(soloProj, { startBar: 0, bars: 2 });
  assert.equal(bypassedMix.lufs, flatMix.lufs, 'bypassEq must ignore EQ bands in analyzeMixAudio');

  // configure_vocal_tuning applies Melodyne macro & maps breathiness/tension
  const vCreate = await executeAgentTool('create_vocal_track', { name: 'V测试', startBar: 2, bars: 8, motif: 'C#4:1 D#4:1' }, ctx);
  assert.equal(vCreate.ok, true);
  const vTrack = project.tracks.find((t) => t.id === vCreate.data.trackId);
  vTrack.patterns[0].notes[0].pit = 0.8;
  project.root = 0; project.scale = 'major';
  const tuneRes = await executeAgentTool('configure_vocal_tuning', {
    trackId: vTrack.id,
    breathiness: 0.8,
    tension: 0.75,
    melodynePitchCenter: 1.0,
    snapToScale: true
  }, ctx);
  assert.equal(tuneRes.ok, true);
  assert.ok(vTrack.vocal.style.breathBias > 0.2, 'breathiness must map into vocal.style.breathBias');
  assert.ok(vTrack.vocal.style.tensionBoost > 1, 'tension must map into vocal.style.tensionBoost');
  assert.equal(vTrack.patterns[0].notes[0].pit, 0, 'Melodyne macro return value must be persisted');
  assert.ok([60, 62].includes(vTrack.patterns[0].notes[0].pitch), 'snapToScale must snap C#4 into C major');

  // configure_insert_rack updates track.fxOrder & enables proq/comp
  const rackRes = await executeAgentTool('configure_insert_rack', { trackId: project.tracks[0].id, slots: ['goodizer', 'proq', 'comp'] }, ctx);
  assert.equal(rackRes.ok, true);
  assert.deepEqual(project.tracks[0].fxOrder.slice(0, 3), ['goodizer', 'proq', 'comp']);

  // Shrinking project bars + edit_notes still passes validateProject
  await executeAgentTool('edit_notes', { trackId: project.tracks[0].id, durationScale: 2.0 }, ctx);
  await executeAgentTool('set_project_settings', { bars: 4 }, ctx);
  validateProject(project);
});

test('P1 #34 & #35: sample-library relocate preserves ID without mutating user folder, and MCP server returns -32700 & isError properly', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'harmonia-p1-'));
  try {
    const userDir = path.join(tmpRoot, 'user-samples');
    const appData = path.join(tmpRoot, 'userdata');
    await fs.mkdir(userDir, { recursive: true });
    const origWav = path.join(userDir, 'kick.wav');
    await fs.writeFile(origWav, Buffer.from('RIFF_OLD'));

    const lib = createSampleLibrary(appData);
    await lib.addFolder(userDir);
    const { files } = await lib.list({});
    assert.equal(files.length, 1);
    const origId = files[0].id;

    // Remove original file, then relocate with new bytes
    await fs.unlink(origWav);
    const reloc = await lib.relocate({ id: origId, bytes: Buffer.from('RIFF_NEW_AUDIO_DATA') });
    assert.equal(reloc.id, origId, 'relocate must preserve original sample ID for project continuity');
    // User sample directory must remain untouched (read-only guarantee)
    let existsInUserDir = true;
    try { await fs.access(origWav); } catch { existsInUserDir = false; }
    assert.equal(existsInUserDir, false, 'relocate must NOT write into user read-only sample folder');
    const data = await lib.readFile(origId);
    assert.equal(data.toString(), 'RIFF_NEW_AUDIO_DATA');

    // MCP server protocol check: invalid JSON -> -32700 Parse error, and initialize version matches package.json
    const pkg = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8'));
    const serverPath = new URL('../electron/mcp-server.cjs', import.meta.url).pathname;
    const child = spawn(process.execPath, [serverPath], { stdio: ['pipe', 'pipe', 'pipe'] });
    const lines = [];
    child.stdout.on('data', (chunk) => {
      for (const l of String(chunk).split('\n')) if (l.trim()) lines.push(JSON.parse(l));
    });
    child.stdin.write('{invalid-json\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
    child.stdin.end();
    await new Promise((resolve) => child.on('close', resolve));
    assert.equal(lines[0]?.error?.code, -32700, 'invalid JSON line must emit JSON-RPC -32700 Parse error');
    assert.equal(lines[1]?.result?.serverInfo?.version, pkg.version, 'MCP serverInfo.version must match package.json');
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
