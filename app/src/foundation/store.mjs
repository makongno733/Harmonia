import {validateSession} from './session.mjs';

const copy = value => structuredClone(value);
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export class RevisionConflict extends Error {
  constructor(expected, actual) {super(`Project changed: expected revision ${expected}, current ${actual}.`); this.name = 'RevisionConflict';}
}

// mutate is a trusted local callback, NEVER a string or function supplied by a model.
export class SessionStore {
  #session; #revision = 0; #undo = []; #redo = []; #limit;
  constructor(session, {historyLimit = 80} = {}) {
    if (!Number.isInteger(historyLimit) || historyLimit < 1 || historyLimit > 1000) throw new Error('Invalid history limit.');
    this.#session = validateSession(session); this.#limit = historyLimit;
  }
  get revision() {return this.#revision;}
  snapshot() {return {revision:this.#revision, session:copy(this.#session)};}
  transact({expectedRevision, label, origin = 'user', scopeTrackIds = []}, mutate) {
    if (expectedRevision !== this.#revision) throw new RevisionConflict(expectedRevision,this.#revision);
    if (!['user','assistant'].includes(origin) || typeof label !== 'string' || !label.trim() || label.length > 160 || typeof mutate !== 'function') throw new Error('Invalid transaction.');
    const before = this.#session, draft = copy(before);
    mutate(draft);
    const next = validateSession(draft);
    if (origin === 'assistant') {
      if (!Array.isArray(scopeTrackIds) || !scopeTrackIds.length || scopeTrackIds.some(id => typeof id !== 'string')) throw new Error('Assistant needs an explicit track scope.');
      const allowed = new Set(scopeTrackIds), oldTracks = new Map(before.tracks.map(track => [track.id,track])), newTracks = new Map(next.tracks.map(track => [track.id,track]));
      for (const id of new Set([...oldTracks.keys(),...newTracks.keys()])) {
        if ((!allowed.has(id) || oldTracks.get(id)?.locked) && !same(oldTracks.get(id),newTracks.get(id))) throw new Error('Assistant changed a protected or out-of-scope track.');
      }
      const withoutTracks = session => Object.fromEntries(Object.entries(session).filter(([key]) => key !== 'tracks'));
      if (!same(withoutTracks(before),withoutTracks(next))) throw new Error('Assistant changed session-wide data.');
      // Existing track order is user-controlled. New tracks may only be appended.
      if (!same(before.tracks.map(track => track.id), next.tracks.filter(track => oldTracks.has(track.id)).map(track => track.id))) throw new Error('Assistant removed or reordered existing tracks.');
      if (next.tracks.some((track,index) => !oldTracks.has(track.id) && index < before.tracks.length)) throw new Error('Assistant inserted a track into the existing order.');
    }
    if (same(before,next)) return this.snapshot();
    this.#undo.push({session:before,label}); if (this.#undo.length > this.#limit) this.#undo.shift();
    this.#redo = []; this.#session = next; this.#revision++;
    return this.snapshot();
  }
  undo() {return this.#restore(this.#undo,this.#redo);}
  redo() {return this.#restore(this.#redo,this.#undo);}
  #restore(from,to) {
    const entry = from.pop(); if (!entry) return null;
    to.push({session:this.#session,label:entry.label});
    this.#session = entry.session; this.#revision++;
    return this.snapshot();
  }
}
