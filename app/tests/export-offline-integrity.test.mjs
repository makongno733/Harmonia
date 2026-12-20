import test from 'node:test';
import assert from 'node:assert/strict';
import { createArticulationChain } from '../src/articulations.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';
import { createChannel, buildMixGraph } from '../src/mix.mjs';

function createMockAudioContext({ offline = false } = {}) {
  const mkParam = (v = 0) => ({
    value: v,
    setValueAtTime(x) { this.value = x; },
    linearRampToValueAtTime(x) { this.value = x; },
    exponentialRampToValueAtTime(x) { this.value = x; },
    setTargetAtTime(x) { this.value = x; },
    cancelScheduledValues() {}
  });
  const mkNode = () => ({
    disconnected: false,
    connect(dest) { return dest; },
    disconnect() { this.disconnected = true; },
    start() {},
    stop() {}
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 44100,
    destination: mkNode(),
    createGain: () => ({ ...mkNode(), gain: mkParam(1) }),
    createBiquadFilter: () => ({ ...mkNode(), type: 'peaking', frequency: mkParam(1000), Q: mkParam(1), gain: mkParam(0) }),
    createWaveShaper: () => ({ ...mkNode(), curve: null, oversample: 'none' }),
    createOscillator: () => ({ ...mkNode(), type: 'sine', frequency: mkParam(440), detune: mkParam(0) }),
    createDelay: () => ({ ...mkNode(), delayTime: mkParam(0) }),
    createStereoPanner: () => ({ ...mkNode(), pan: mkParam(0) }),
    createDynamicsCompressor: () => ({ ...mkNode(), threshold: mkParam(-24), knee: mkParam(30), ratio: mkParam(12), attack: mkParam(0.003), release: mkParam(0.25) }),
    createAnalyser: () => ({ ...mkNode(), fftSize: 256, smoothingTimeConstant: 0.6 }),
    createBuffer: (ch, len, sr) => ({ numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => new Float32Array(len) }),
    createConvolver: () => ({ ...mkNode(), buffer: null }),
    createBufferSource: () => ({ ...mkNode(), buffer: null, playbackRate: mkParam(1) })
  };
  if (offline) ctx.startRendering = async () => null;
  return ctx;
}

test('createArticulationChain never disconnects nodes via setTimeout during OfflineAudioContext rendering', async () => {
  const origSetTimeout = globalThis.setTimeout;
  let scheduledTimers = 0;
  globalThis.setTimeout = (...args) => {
    scheduledTimers++;
    return origSetTimeout(...args);
  };
  try {
    const offlineCtx = createMockAudioContext({ offline: true });
    const dest = offlineCtx.createGain();
    const chain = createArticulationChain(offlineCtx, { instrument: 'keys', velocity: 0.85, articulation: 'vibrato' }, 0, 1.0, dest);
    chain.cleanup(1.0);
    assert.equal(scheduledTimers, 0, 'OfflineAudioContext must never schedule wall-clock setTimeout disconnects');
    assert.equal(chain.input.disconnected, false);
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});

test('SoundFontBank.presetFor falls back drum kits (bank 128) to Standard Drums, never a melodic program', () => {
  const fakeFont = {
    presets: [
      { bank: 0, program: 0, name: 'Grand Piano' },
      { bank: 0, program: 16, name: 'Drawbar Organ' },
      { bank: 128, program: 0, name: 'Standard' }
    ]
  };
  const bank = new SoundFontBank(fakeFont);
  const resolved = bank.presetFor(128, 16);
  assert.ok(resolved);
  assert.equal(resolved.bank, 128);
  assert.equal(resolved.program, 0);
  assert.equal(resolved.name, 'Standard');
});

test('Amp/Overdrive pedal maintains audible output compensation instead of crushing tracks by -20 dB', () => {
  const ctx = createMockAudioContext({ offline: true });
  const master = ctx.createGain();
  const reverbInput = ctx.createGain();
  const track = {
    id: 'gtr-1',
    kind: 'midi',
    instrument: 'keys',
    gain: 0.8,
    pan: 0,
    pedals: {
      amp: { on: true, drive: 0.45, level: 0.8, bass: 0, mid: 0, treble: 0, cab: 'open' }
    }
  };
  const channel = createChannel(ctx, track, { master, reverbInput });
  assert.ok(channel.ampOut.gain.value >= 0.30, `expected healthy ampOut gain >= 0.30, got ${channel.ampOut.gain.value}`);
});

test('buildMixGraph wires masterGoodizer and disposes cleanly', () => {
  const ctx = createMockAudioContext({ offline: true });
  const project = {
    bpm: 140,
    bars: 4,
    masterGain: 0.85,
    masterGoodizer: { on: true, mode: 'A', amount: 0.3 },
    reverb: { model: 'plate', seconds: 2.0 },
    tracks: [
      { id: 't1', kind: 'midi', instrument: 'keys', gain: 0.8, pan: 0, patterns: [], clips: [] },
      { id: 'd1', kind: 'midi', instrument: 'drums', gain: 0.9, pan: 0, patterns: [], clips: [] }
    ]
  };
  const graph = buildMixGraph(ctx, project);
  assert.ok(graph.inputFor('d1', 'kick'));
  assert.notEqual(graph.inputFor('d1', 'kick'), graph.inputFor('d1'));
  graph.update({ ...project, masterGoodizer: { on: false, mode: 'B', amount: 0 } });
  graph.dispose();
});
