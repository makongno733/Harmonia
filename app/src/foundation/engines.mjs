import {AudioEngine, renderWav} from '../audio.mjs';

export const ENGINE_CANDIDATES = Object.freeze([
  Object.freeze({id:'builtin-web-audio', state:'implemented', purpose:'Legacy v1 preview and WAV export'}),
  Object.freeze({id:'sfizz', state:'planned', purpose:'SFZ sample playback; native helper not built'}),
  Object.freeze({id:'fluidsynth', state:'planned', purpose:'SoundFont playback; native helper not built'}),
  Object.freeze({id:'openutau', state:'research', purpose:'Singing synthesis/interchange; no headless API assumed'})
]);

export class CapabilityUnavailable extends Error {
  constructor(engineId, capability) {super(`${engineId}: ${capability} is unavailable.`); this.name='CapabilityUnavailable';}
}

export class EngineRegistry {
  #engines = new Map();
  register({id, capabilities, create}) {
    if (!/^[a-z0-9-]{1,80}$/.test(id) || this.#engines.has(id) || !Array.isArray(capabilities) || capabilities.some(value => typeof value !== 'string') || typeof create !== 'function') throw new Error('Invalid or duplicate engine registration.');
    this.#engines.set(id,{capabilities:new Set(capabilities),create,instance:null});
  }
  list() {return [...this.#engines].map(([id,entry]) => ({id,capabilities:[...entry.capabilities]}));}
  require(id, capability) {
    const entry = this.#engines.get(id);
    if (!entry?.capabilities.has(capability)) throw new CapabilityUnavailable(id,capability);
    entry.instance ??= entry.create();
    return entry.instance;
  }
}

export function createDefaultRegistry() {
  const registry = new EngineRegistry();
  const realtime = typeof globalThis.AudioContext === 'function', offline = typeof globalThis.OfflineAudioContext === 'function';
  registry.register({id:'builtin-web-audio', capabilities:[...(realtime ? ['legacy-v1.preview','legacy-v1.transport'] : []),...(offline ? ['legacy-v1.wav'] : [])], create:() => ({transport:new AudioEngine(),renderLegacyWav:renderWav})});
  // Candidates become registered engines only after an actual adapter exists.
  return registry;
}
