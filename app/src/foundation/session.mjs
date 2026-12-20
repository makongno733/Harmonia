import {validateProject as validateV1, INSTRUMENTS} from '../model.mjs';
import {DEFAULT_PPQ, validateTempoMap} from './time.mjs';
import {gainToDb, validateRouting} from './mixer.mjs';

export const SESSION_VERSION = 2;
const copy = value => structuredClone(value);
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const text = (value, max = 512) => typeof value === 'string' && value.length <= max && !value.includes('\0');
const list = (value, max = 65536) => Array.isArray(value) && value.length <= max;
const mix = (gain = .72) => ({gainDb: gainToDb(gain), pan: 0, outputBusId: 'master', sends: [], effects: []});

// Experimental v2 is deliberately separate from the shipping v1 file reader.
// Nothing here overwrites a v1 project or silently drops v2 data on downgrade.
export function migrateV1Project(input) {
  const legacy = validateV1(input);
  const ticks = beats => Math.round(beats * DEFAULT_PPQ);
  const instrumentIds = new Map(Object.keys(INSTRUMENTS).map(key => [key, `builtin-${key}`]));
  const session = {
    format: 'museline', version: SESSION_VERSION, id: legacy.id, name: legacy.name,
    createdAt: legacy.createdAt, key: {root: legacy.root, scale: legacy.scale},
    timeline: {ppq: DEFAULT_PPQ, lengthTicks: ticks(legacy.bars * 4), tempos: [{tick: 0, bpm: legacy.bpm}], meters: [{tick: 0, numerator: 4, denominator: 4}]},
    assets: [], instruments: Object.entries(INSTRUMENTS).map(([key, value]) => ({id: instrumentIds.get(key), engineId: 'builtin-web-audio', kind: 'builtin', preset: key, program: value.program, assetId: null})),
    buses: [{id: 'master', name: 'Master', ...mix(1), outputBusId: null}], automation: [],
    tracks: legacy.tracks.map(track => ({
      id: track.id, name: track.name, kind: 'midi', color: track.color, locked: Boolean(track.locked), mute: Boolean(track.mute), solo: Boolean(track.solo),
      instrumentId: instrumentIds.get(track.instrument), mix: {...mix(track.gain), pan: track.pan},
      patterns: track.patterns.map(pattern => ({id: pattern.id, name: pattern.name, lengthTicks: ticks(pattern.length), events: [], notes: pattern.notes.map(note => ({
        id: note.id, pitch: note.pitch, startTick: ticks(note.start), durationTicks: Math.max(1, ticks(note.duration)), velocity: note.velocity,
        releaseVelocity: .5, lyric: '', phonemes: [], articulation: 'normal', expression: {pitchCents: [], pressure: [], timbre: []}
      }))})),
      clips: track.clips.map(clip => ({id: clip.id, kind: 'pattern', patternId: clip.patternId, startTick: ticks(clip.start), lengthTicks: ticks(clip.length), offsetTick: 0}))
    }))
  };
  return validateSession(session);
}

export function validateSession(input) {
  assert(input?.format === 'museline' && input.version === SESSION_VERSION, 'Unsupported session version.');
  assert(text(input.name, 160), 'Invalid session name.');
  const ids = new Set();
  const addId = id => {assert(typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !ids.has(id), 'Invalid or duplicate object ID.'); ids.add(id);};
  addId(input.id);
  const timeline = input.timeline;
  assert(timeline && integer(timeline.ppq, 24, 15360) && integer(timeline.lengthTicks, 1, 1e10), 'Invalid timeline.');
  assert(list(timeline.tempos, 10000) && list(timeline.meters, 10000), 'Invalid time maps.');
  validateTempoMap(timeline.tempos);
  assert(timeline.tempos.every(point => point.tick < timeline.lengthTicks), 'Tempo point outside session.');
  let previous = -1;
  for (const meter of timeline.meters) {
    assert(integer(meter.tick, 0, timeline.lengthTicks - 1) && meter.tick > previous && integer(meter.numerator, 1, 64) && [1,2,4,8,16,32,64].includes(meter.denominator), 'Invalid meter map.');
    previous = meter.tick;
  }
  assert(timeline.meters[0]?.tick === 0, 'Meter map must begin at 0.');
  assert(input.key && integer(input.key.root, 0, 11) && ['major','minor','chromatic'].includes(input.key.scale), 'Invalid key.');
  for (const key of ['assets','instruments','tracks','buses','automation']) assert(list(input[key], key === 'tracks' ? 256 : 10000), `Invalid ${key}.`);
  assert(input.tracks.length && input.buses.length, 'Session needs tracks and mixer.');

  const assets = new Map();
  for (const asset of input.assets) {
    addId(asset.id); assets.set(asset.id, asset);
    assert(['audio','soundfont','sfz','voicebank'].includes(asset.kind) && text(asset.name, 256) && /^[a-f0-9]{64}$/.test(asset.sha256), 'Invalid asset metadata.');
    const location = asset.location;
    assert(location && ['project','external'].includes(location.type) && text(location.path, 4096) && location.path.length && !location.path.includes('\\'), 'Invalid asset location.');
    assert(location.type === 'external' ? location.path.startsWith('/') : !location.path.startsWith('/') && !location.path.split('/').some(part => !part || part === '.' || part === '..'), 'Unsafe asset path.');
    assert(asset.license && text(asset.license.identifier, 160) && ['allowed','forbidden','unknown'].includes(asset.license.redistribution) && (asset.license.sourceURL === null || /^https:\/\//.test(asset.license.sourceURL)), 'Asset license must be explicit, including unknown.');
  }
  const instruments = new Map();
  for (const instrument of input.instruments) {
    addId(instrument.id); instruments.set(instrument.id, instrument);
    assert(text(instrument.engineId, 80) && instrument.engineId.length && ['builtin','sf2','sfz'].includes(instrument.kind) && text(instrument.preset, 256), 'Invalid instrument.');
    if (instrument.kind !== 'builtin') assert(assets.get(instrument.assetId)?.kind === (instrument.kind === 'sf2' ? 'soundfont' : 'sfz'), 'Instrument asset is missing or incompatible.');
  }
  const effects = new Set();
  const validateMix = channel => {
    assert(channel && list(channel.sends, 256) && list(channel.effects, 128), 'Invalid channel.');
    for (const effect of channel.effects) {
      addId(effect.id); effects.add(effect.id);
      assert(text(effect.processorId, 80) && effect.processorId.length && typeof effect.bypassed === 'boolean' && effect.parameters && typeof effect.parameters === 'object' && !Array.isArray(effect.parameters), 'Invalid effect.');
      assert(Object.entries(effect.parameters).every(([name,value]) => /^[a-zA-Z0-9_.-]{1,80}$/.test(name) && Number.isFinite(value)), 'Invalid effect parameter.');
    }
  };
  for (const bus of input.buses) {addId(bus.id); assert(text(bus.name, 160), 'Invalid bus.'); validateMix(bus);}
  let noteCount = 0;
  for (const track of input.tracks) {
    addId(track.id);
    assert(['midi','audio','vocal'].includes(track.kind) && text(track.name, 160) && /^#[0-9a-fA-F]{6}$/.test(track.color), 'Invalid track.');
    assert(['locked','mute','solo'].every(key => typeof track[key] === 'boolean'), 'Invalid track flags.');
    assert(list(track.patterns, 1024) && list(track.clips, 10000), 'Invalid track content.');
    validateMix(track.mix);
    assert(track.kind === 'midi' ? instruments.has(track.instrumentId) : track.instrumentId === null, 'Invalid track instrument.');
    if (track.kind === 'audio') assert(track.patterns.length === 0, 'Audio tracks cannot contain MIDI patterns.');
    const patterns = new Map();
    for (const pattern of track.patterns) {
      addId(pattern.id); patterns.set(pattern.id, pattern);
      assert(text(pattern.name, 160) && integer(pattern.lengthTicks, 1, 1e10) && list(pattern.notes) && list(pattern.events), 'Invalid pattern.');
      for (const note of pattern.notes) {
        addId(note.id); noteCount++;
        assert(integer(note.pitch, 0, 127) && integer(note.startTick, 0, pattern.lengthTicks - 1) && integer(note.durationTicks, 1, pattern.lengthTicks - note.startTick), 'Invalid note time or pitch.');
        assert(finite(note.velocity, 0, 1) && finite(note.releaseVelocity, 0, 1) && text(note.lyric, 1024) && list(note.phonemes, 128) && note.phonemes.every(value => text(value, 128)) && text(note.articulation, 160), 'Invalid performance data.');
        for (const [name,min,max] of [['pitchCents',-9600,9600],['pressure',0,1],['timbre',0,1]]) {
          const points = note.expression?.[name]; assert(list(points, 10000), 'Invalid note expression.');
          let last = -1;
          for (const point of points) {
            assert(integer(point.tick, 0, note.durationTicks) && point.tick > last && finite(point.value,min,max), 'Invalid expression point.'); last = point.tick;
          }
        }
      }
      for (const event of pattern.events) {
        addId(event.id); assert(integer(event.tick, 0, pattern.lengthTicks - 1), 'Invalid MIDI event time.');
        if (event.type === 'cc') assert(integer(event.controller, 0, 127) && finite(event.value, 0, 1), 'Invalid controller.');
        else if (event.type === 'pitchBend') assert(finite(event.value, -1, 1), 'Invalid pitch bend.');
        else if (event.type === 'program') assert(['program','bankMSB','bankLSB'].every(key => integer(event[key],0,127)), 'Invalid bank/program.');
        else throw new Error('Unsupported MIDI event.');
      }
    }
    for (const clip of track.clips) {
      addId(clip.id);
      assert(integer(clip.startTick, 0, timeline.lengthTicks - 1) && integer(clip.lengthTicks, 1, timeline.lengthTicks - clip.startTick), 'Invalid clip time.');
      if (clip.kind === 'pattern') {
        const pattern = patterns.get(clip.patternId);
        assert(track.kind !== 'audio' && pattern && integer(clip.offsetTick, 0, pattern.lengthTicks - 1), 'Invalid pattern clip.');
      } else if (clip.kind === 'audio') {
        assert(track.kind === 'audio' && assets.get(clip.assetId)?.kind === 'audio' && finite(clip.sourceOffsetSeconds,0,86400) && finite(clip.playbackRate,.125,8), 'Invalid audio clip.');
      } else throw new Error('Unsupported clip kind.');
    }
    if (track.kind === 'vocal') {
      const vocal = track.vocal;
      assert(vocal && text(vocal.engineId,80) && text(vocal.language,80) && text(vocal.phonemizerId,160) && (vocal.voicebankAssetId === null || assets.get(vocal.voicebankAssetId)?.kind === 'voicebank') && list(vocal.phrases,10000), 'Invalid vocal settings.');
      for (const phrase of vocal.phrases) {
        addId(phrase.id);
        assert(patterns.has(phrase.patternId) && (phrase.renderAssetId === null || assets.get(phrase.renderAssetId)?.kind === 'audio') && (phrase.cacheKey === null || /^[a-f0-9]{64}$/.test(phrase.cacheKey)), 'Invalid vocal render reference.');
      }
    }
  }
  assert(noteCount <= 250000, 'Session note limit exceeded.');
  validateRouting(input.buses, input.tracks);
  const trackIds = new Set(input.tracks.map(track => track.id)), busIds = new Set(input.buses.map(bus => bus.id));
  for (const lane of input.automation) {
    addId(lane.id);
    const ranges = {'track.gainDb':[-96,12], 'track.pan':[-1,1], 'bus.gainDb':[-96,12], 'bus.pan':[-1,1], 'effect.parameter':null};
    assert(Object.hasOwn(ranges,lane.target) && ['step','linear'].includes(lane.interpolation) && list(lane.points), 'Invalid automation lane.');
    const targets = lane.target.startsWith('track.') ? trackIds : lane.target.startsWith('bus.') ? busIds : effects;
    assert(targets.has(lane.targetId), 'Automation target is missing.');
    if (lane.target === 'effect.parameter') assert(text(lane.parameter,80) && lane.parameter.length && finite(lane.min,-1e9,1e9) && finite(lane.max,lane.min,1e9), 'Effect automation needs a parameter range.');
    const [min,max] = ranges[lane.target] || [lane.min,lane.max]; let last = -1;
    for (const point of lane.points) {assert(integer(point.tick,0,timeline.lengthTicks) && point.tick > last && finite(point.value,min,max), 'Invalid automation point.'); last = point.tick;}
  }
  return copy(input);
}

export function getAssetPackagingPlan(session) {
  const validated = validateSession(session);
  return validated.assets.map(asset => ({id:asset.id, name:asset.name, action:asset.license.redistribution === 'allowed' ? 'eligible-for-copy' : 'reference-only', reason:asset.license.redistribution}));
}
