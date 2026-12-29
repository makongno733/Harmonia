import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { encodeFlac, encodeMp3 } from '../src/export.mjs';
import { beatToSeconds, secondsToBeat, buildBarTable, formatTimecode, totalBeatsForProject } from '../src/tempo-map.mjs';
import { exportMidi, importMidi } from '../src/midi.mjs';
import { wsolaStretchChannel, timeStretchAndPitchShift, applyOverlapCrossfades } from '../src/time-stretch.mjs';
import { detectPitchYin, analyzeAudioBlobs, snapAudioBlobsToScale, resynthesizeAudioBlobs } from '../src/audio-melodyne.mjs';
import { setCompRegion, clearCompRegions } from '../src/recording-pro.mjs';
import { audioSegmentsForProject } from '../src/audio-assets.mjs';
import { MidiLearnController } from '../src/midi-learn.mjs';
import { History, newProject, clone, uid, deepEqual, diffProject, applyProjectPatch } from '../src/model.mjs';
import { computeArrangeWindow, filterVisibleGhostNotes } from '../src/canvas-views.mjs';
import { PROJECT_EXTENSIONS, isBundlePath, bundleFilename } from '../src/project-file.mjs';

const require = createRequire(import.meta.url);
const { packProjectBundle, unpackProjectBundle, isZipBuffer } = require('../electron/project-bundle.cjs');
const { createAudioLibrary } = require('../electron/audio-library.cjs');
const { parseSemver, compareSemver } = require('../electron/updater.cjs');
const nativeDs = require('../electron/diffsinger-native.cjs');
const { createPluginHost } = require('../electron/plugin-host.cjs');

function makeSine(freq, sr, durSec, amp = 0.6) {
  const n = Math.round(sr * durSec);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin(2 * Math.PI * freq * i / sr);
  return out;
}

function makeFakeBuffer(channels, sampleRate = 44100) {
  const len = channels[0].length;
  return {
    numberOfChannels: channels.length,
    sampleRate,
    length: len,
    duration: len / sampleRate,
    getChannelData: ch => channels[ch]
  };
}

test('v2.3.0: audio import & recording limits raised to 200 MB + HARMONIA env aliases', () => {
  const mainCjs = fs.readFileSync(path.resolve('electron/main.cjs'), 'utf8');
  assert.match(mainCjs, /200\s*\*\s*1024\s*\*\s*1024/);
  assert.match(mainCjs, /HARMONIA_FFMPEG/);
  const dsCjs = fs.readFileSync(path.resolve('electron/diffsinger.cjs'), 'utf8');
  assert.match(dsCjs, /HARMONIA_DS_PYTHON/);
  assert.match(dsCjs, /HARMONIA_DS_VOICEBANK/);
});

test('v2.3.0: real RFC 9639 compressed FLAC beats uncompressed WAV and has valid stream markers', () => {
  const sr = 44100;
  const ch = makeSine(440, sr, 0.5, 0.5);
  const buf = makeFakeBuffer([ch, ch], sr);
  const flac = encodeFlac(buf, 16);
  assert.equal(String.fromCharCode(...flac.slice(0, 4)), 'fLaC');
  const rawPcmBytes = ch.length * 2 * 2;
  assert.ok(flac.length < rawPcmBytes * 0.6, `Expected compressed FLAC (${flac.length}) < 60% of raw PCM (${rawPcmBytes})`);
});

test('v2.3.0: built-in zero-FFmpeg MP3 encoder produces valid MPEG audio stream', () => {
  const sr = 44100;
  const ch = makeSine(440, sr, 0.4, 0.5);
  const buf = makeFakeBuffer([ch, ch], sr);
  const mp3 = encodeMp3(buf, { kbps: 320 });
  assert.ok(mp3 instanceof Uint8Array && mp3.length > 2000, 'MP3 output should be non-empty');
  assert.equal(mp3[0], 0xff);
  assert.equal((mp3[1] & 0xe0), 0xe0, 'MP3 must start with valid MPEG frame sync');
});

test('v2.3.0: lazy-loaded demo songs are emitted separately and renderer bundle stays lean', () => {
  const alicePath = path.resolve('build/demos/alice-maestra.json');
  const qianPath = path.resolve('build/demos/qiandeng-cn.json');
  const rendererPath = path.resolve('build/renderer.js');
  assert.ok(fs.existsSync(alicePath), 'build/demos/alice-maestra.json missing');
  assert.ok(fs.existsSync(qianPath), 'build/demos/qiandeng-cn.json missing');
  const alice = JSON.parse(fs.readFileSync(alicePath, 'utf8'));
  assert.ok(Array.isArray(alice.tracks) && alice.tracks.length >= 8);
  const rendererSize = fs.statSync(rendererPath).size;
  assert.ok(rendererSize < 2_500_000, `Expected renderer.js < 2.5 MB after lazy demo split, got ${rendererSize}`);
});

test('v2.3.0: .harmonia self-contained bundle packs & unpacks losslessly across machines', async () => {
  assert.ok(PROJECT_EXTENSIONS.includes('harmonia'));
  assert.equal(isBundlePath('/tmp/song.harmonia'), true);
  assert.equal(bundleFilename('My Song'), 'My Song.harmonia');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonia-bundle-'));
  try {
    const libSrc = createAudioLibrary(path.join(tmp, 'src-audio'));
    const libDst = createAudioLibrary(path.join(tmp, 'dst-audio'));
    const wavPayload = Buffer.from('RIFF....WAVEfmt mock-audio-payload-1234567890');
    const stored = await libSrc.store({ name: 'take1.wav', bytes: wavPayload });

    const proj = newProject();
    proj.name = 'Bundle Test';
    proj.tracks.push({
      id: uid(), name: 'Vocal Take', kind: 'audio', instrument: 'piano', color: '#5fd4ff',
      gain: 1, pan: 0, mute: false, solo: false, locked: false,
      patterns: [], clips: [{ id: uid(), name: 'Take 1', start: 0, length: 4, assetId: stored.assetId, sourceOffset: 0, gain: 1 }]
    });

    const packed = await packProjectBundle({ project: proj, audioLibrary: libSrc });
    assert.equal(isZipBuffer(packed.zipBuffer), true);
    assert.equal(packed.bundledAssets, 1);

    const unpacked = await unpackProjectBundle({ buffer: packed.zipBuffer, audioLibrary: libDst });
    assert.equal(unpacked.project.name, 'Bundle Test');
    assert.equal(unpacked.restoredAssets, 1);
    const regDst = await libDst.load();
    const restoredPath = regDst[stored.assetId]?.path;
    assert.ok(restoredPath && fs.existsSync(restoredPath));
    assert.deepEqual(fs.readFileSync(restoredPath), wavPayload);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('v2.3.0: updater semver comparison works cleanly', () => {
  assert.deepEqual(parseSemver('v2.3.0'), [2, 3, 0]);
  assert.ok(compareSemver('2.3.0', '2.2.1') > 0);
  assert.equal(compareSemver('2.3.0', 'v2.3.0'), 0);
  assert.ok(compareSemver('2.2.1', '2.3.0') < 0);
});

test('v2.3.0: multi-time-signature & Tempo Map analytical calculus + MIDI round-trip', () => {
  const proj = newProject('Meter & Tempo');
  proj.bars = 6;
  proj.bpm = 120;
  proj.timeSig = { num: 3, den: 4 };
  proj.meterMap = [{ bar: 0, num: 3, den: 4 }, { bar: 2, num: 7, den: 8 }, { bar: 4, num: 4, den: 4 }];
  proj.tempoMap = [{ beat: 0, bpm: 120, curve: 'linear' }, { beat: 8, bpm: 180, curve: 'step' }, { beat: 12, bpm: 90, curve: 'step' }];

  const { bars, totalBeats } = buildBarTable(proj);
  assert.equal(bars[0].length, 3);
  assert.equal(bars[2].length, 3.5);
  assert.equal(bars[4].length, 4);
  assert.equal(totalBeats, 3 + 3 + 3.5 + 3.5 + 4 + 4);
  assert.equal(totalBeatsForProject(proj), 21);

  for (const b of [0, 1.5, 4, 7.9, 8, 10.25, 15.5, 20]) {
    const sec = beatToSeconds(proj, b);
    const back = secondsToBeat(proj, sec);
    assert.ok(Math.abs(back - b) < 1e-5, `Beat ${b} -> ${sec}s -> ${back}`);
  }
  assert.match(formatTimecode(proj, 6), /^003\.1\.1/);

  proj.tracks[0].patterns[0].notes.push({ id: uid(), pitch: 60, start: 0, duration: 1, velocity: 0.8 });
  const smf = exportMidi(proj);
  const reimported = importMidi(smf, 'Meter & Tempo');
  assert.equal(reimported.timeSig.num, 3);
  assert.equal(reimported.timeSig.den, 4);
  assert.ok(reimported.meterMap.length >= 2);
  assert.ok(reimported.tempoMap.length >= 2);
});

test('v2.3.0: WSOLA time-stretch, pitch-shift, overlap crossfades & real-audio Melodyne', () => {
  const sr = 44100;
  const tone440 = makeSine(440, sr, 0.5, 0.6);

  const stretched = wsolaStretchChannel(tone440, 1.5, sr);
  assert.ok(Math.abs(stretched.length - Math.round(tone440.length * 1.5)) < 64);
  const midStart = Math.floor(stretched.length * 0.25);
  const fStretch = detectPitchYin(stretched.subarray(midStart, midStart + 4096), sr);
  assert.ok(Math.abs(fStretch.hz - 440) < 6, `WSOLA stretch pitch drifted to ${fStretch.hz} Hz`);

  const shifted = timeStretchAndPitchShift(tone440, { timeRatio: 1.0, semitones: 2, sampleRate: sr });
  const fShift = detectPitchYin(shifted.subarray(4096, 8192), sr);
  assert.ok(Math.abs(fShift.hz - 493.88) < 8, `+2 semitone pitch expected ~493.88 Hz, got ${fShift.hz} Hz`);

  // Melodyne: 453 Hz (sharp A4) snapped to C major -> A4 (440 Hz)
  const sharpA4 = makeSine(453, sr, 0.5, 0.65);
  const buf = makeFakeBuffer([sharpA4], sr);
  const blobs = analyzeAudioBlobs(buf);
  assert.ok(blobs.length >= 1);
  const snapped = snapAudioBlobsToScale(blobs, { root: 0, scale: 'major', strength: 1.0 });
  assert.equal(Math.round(snapped[0].targetMidi), 69);
  const mockCtx = {
    createBuffer: (ch, len, rate) => {
      const arrs = Array.from({ length: ch }, () => new Float32Array(len));
      return { numberOfChannels: ch, length: len, sampleRate: rate, duration: len / rate, getChannelData: i => arrs[i] };
    }
  };
  const fixed = resynthesizeAudioBlobs(mockCtx, buf, snapped);
  const fixedCh = fixed.getChannelData(0);
  const fFixed = detectPitchYin(fixedCh.subarray(4096, 8192), sr);
  assert.ok(Math.abs(fFixed.hz - 440) < 5, `Melodyne pitch expected ~440 Hz, got ${fFixed.hz} Hz`);

  // Overlap crossfades
  const segs = applyOverlapCrossfades([
    { trackId: 't1', startBeat: 0, lengthBeats: 4, fadeIn: 0, fadeOut: 0 },
    { trackId: 't1', startBeat: 3.5, lengthBeats: 4, fadeIn: 0, fadeOut: 0 }
  ], 0.5);
  assert.ok(segs[0].fadeOut >= 0.24 && segs[1].fadeIn >= 0.24);
});

test('v2.3.0: multi-take swipe comping expands clips into crossfaded sub-segments', () => {
  const proj = newProject('Comping');
  const clip = {
    id: 'c1', start: 0, length: 8, assetId: 'take-a', sourceOffset: 0, gain: 1,
    takes: [
      { id: 't1', assetId: 'take-a', sourceOffset: 0, name: 'Take 1' },
      { id: 't2', assetId: 'take-b', sourceOffset: 0, name: 'Take 2' }
    ]
  };
  setCompRegion(clip, { startBeat: 0, endBeat: 4, takeId: 't1' });
  setCompRegion(clip, { startBeat: 4, endBeat: 8, takeId: 't2' });
  proj.tracks.push({
    id: uid(), name: 'Vocal', kind: 'audio', instrument: 'piano', color: '#5fd4ff',
    gain: 1, pan: 0, mute: false, solo: false, locked: false, patterns: [], clips: [clip]
  });
  const expanded = audioSegmentsForProject(proj);
  assert.equal(expanded.length, 2);
  assert.equal(expanded[0].assetId, 'take-a');
  assert.equal(expanded[1].assetId, 'take-b');
  assert.ok(expanded[0].fadeOut > 0 && expanded[1].fadeIn > 0);
  clearCompRegions(clip);
  assert.equal(clip.compRegions, undefined);
});

test('v2.3.0: 2-input audio-bus sidechain compressor ducks main channel on sidechain pulse', () => {
  const src = fs.readFileSync(path.resolve('src/compressor.mjs'), 'utf8');
  const match = src.match(/const WORKLET_SOURCE = `([\s\S]*?)`;/);
  assert.ok(match, 'WORKLET_SOURCE should exist in src/compressor.mjs');

  let ProcessorClass = null;
  vm.runInNewContext(match[1], {
    AudioWorkletProcessor: class { constructor() { this.port = { postMessage() {}, onmessage: null }; } },
    registerProcessor: (_name, Cls) => { ProcessorClass = Cls; },
    sampleRate: 44100
  });
  assert.ok(ProcessorClass, 'MuselineCompressorProcessor should register');

  const proc = new ProcessorClass();
  const makeParams = (scOn) => ({
    threshold: new Float32Array([-24]),
    ratio: new Float32Array([8]),
    attack: new Float32Array([0.001]),
    release: new Float32Array([0.1]),
    knee: new Float32Array([0]),
    gateOn: new Float32Array([0]),
    gateThreshold: new Float32Array([-55]),
    gateRelease: new Float32Array([0.12]),
    sidechainOn: new Float32Array([scOn]),
    sidechainGain: new Float32Array([1])
  });

  const mainIn = new Float32Array(128).fill(0.05);
  const quietSc = new Float32Array(128).fill(0.0);
  const loudSc = new Float32Array(128).fill(0.9);
  const outQuiet = [new Float32Array(128), new Float32Array(128)];
  const outLoud = [new Float32Array(128), new Float32Array(128)];

  proc.process([[mainIn, mainIn], [quietSc, quietSc]], [outQuiet], makeParams(1));
  const peakQuiet = Math.max(...outQuiet[0].map(Math.abs));
  for (let k = 0; k < 6; k++) {
    proc.process([[mainIn, mainIn], [loudSc, loudSc]], [outLoud], makeParams(1));
  }
  const peakDucked = Math.max(...outLoud[0].map(Math.abs));
  assert.ok(peakDucked < peakQuiet * 0.5, `Expected sidechain ducking (${peakDucked}) < 50% of unducked (${peakQuiet})`);
});

test('v2.3.0: MIDI Learn controller binds CC and emits mapped parameter values', () => {
  const proj = newProject('MIDI Learn');
  proj.midiMappings = [];
  const applied = [];
  const ctrl = new MidiLearnController({
    getProject: () => proj,
    onBind: (m) => proj.midiMappings.push(m),
    onApply: (m, val) => applied.push({ param: m.param, val })
  });
  ctrl.startLearn({ trackId: proj.tracks[0].id, param: 'gain', label: 'Gain' });
  const bound = ctrl.handleCc({ channel: 0, cc: 74, value: 127 });
  assert.equal(bound, true);
  assert.equal(proj.midiMappings.length, 1);
  const matched = ctrl.handleCc({ channel: 0, cc: 74, value: 64 });
  assert.equal(matched, true);
  assert.ok(applied.length >= 1 && applied[applied.length - 1].param === 'gain');
});

test('v2.3.0: native ONNX DiffSinger engine & native CLAP/AU plugin host APIs are ready', () => {
  assert.equal(typeof nativeDs.renderNative, 'function');
  assert.equal(typeof nativeDs.isNativeAvailable, 'function');
  assert.equal(typeof nativeDs.discoverVoicebankFiles, 'function');
  const host = createPluginHost(os.tmpdir());
  assert.equal(typeof host.scanAll, 'function');
  assert.equal(typeof host.openPluginUi, 'function');
  assert.equal(typeof host.renderFx, 'function');
  assert.equal(typeof host.renderInstrument, 'function');
  if (process.platform === 'darwin') {
    const clapBin = path.resolve('electron/harmonia-clap-host');
    const auBin = path.resolve('electron/harmonia-au-host');
    assert.ok(fs.existsSync(clapBin), 'macOS CLAP host binary missing');
    assert.ok(fs.existsSync(auBin), 'macOS AU host binary missing');
    const scanOut = JSON.parse(execFileSync(clapBin, ['scan'], { encoding: 'utf8' }));
    assert.equal(scanOut.ok, true);
    assert.ok(Array.isArray(scanOut.clapPlugins));
  }
});

test('v2.3.0: delta-patch History compresses large-project undo stack >500x with bit-exact round-trip', () => {
  const alice = JSON.parse(fs.readFileSync(path.resolve('build/demos/alice-maestra.json'), 'utf8'));
  const h = new History(200);
  let cur = clone(alice);
  for (let i = 0; i < 30; i++) {
    const before = clone(cur);
    cur.tracks[0].patterns[0].notes.push({ id: uid(), pitch: 60 + (i % 12), start: i * 0.25, duration: 0.5, velocity: 0.75 });
    h.push(before, `step-${i}`, cur);
  }
  const stats = h.stats();
  assert.equal(stats.undoCount, 30);
  assert.equal(stats.deltaEntries, 30);
  const fullEquiv = JSON.stringify(alice).length * 30;
  assert.ok(fullEquiv / stats.estimatedBytes > 500, `Expected >500x compression, got ${(fullEquiv / stats.estimatedBytes).toFixed(1)}x`);

  let back = cur;
  for (let i = 0; i < 30; i++) back = h.undo(back);
  assert.equal(deepEqual(back, alice), true);
  let fwd = back;
  for (let i = 0; i < 30; i++) fwd = h.redo(fwd);
  assert.equal(deepEqual(fwd, cur), true);

  const p1 = newProject('Reorder');
  const p2 = clone(p1);
  p2.bpm = 135;
  p2.tracks.reverse();
  const patch = diffProject(p1, p2);
  assert.equal(deepEqual(applyProjectPatch(p2, patch, 'undo'), p1), true);
  assert.equal(deepEqual(applyProjectPatch(p1, patch, 'redo'), p2), true);
});

test('v2.3.0: Canvas 2D virtualized window culling filters off-screen tracks & ghost notes', () => {
  const win = computeArrangeWindow({ scrollLeft: 280, scrollTop: 156, viewWidth: 800, viewHeight: 234, timelineBeat: 28, rowHeight: 78, trackCount: 20 });
  assert.ok(win.fromRow >= 1 && win.toRow <= 7);
  assert.ok(win.fromBeat > 0 && win.toBeat > win.fromBeat);

  const visible = filterVisibleGhostNotes([
    { trackId: 't1', start: 2, duration: 1, pitch: 60 },
    { trackId: 't2', start: 2, duration: 1, pitch: 64 },
    { trackId: 't2', start: 40, duration: 1, pitch: 64 },
    { trackId: 't2', start: 2, duration: 1, pitch: 20 }
  ], { trackId: 't1', clipOffset: 0, patternLength: 16, fromBeat: 0, toBeat: 8, fromPitch: 48, toPitch: 84 });
  assert.equal(visible.length, 1);
  assert.equal(visible[0].pitch, 64);
});
