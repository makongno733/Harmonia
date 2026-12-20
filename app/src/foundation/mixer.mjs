export const SILENCE_DB = -96;
export const dbToGain = db => db <= SILENCE_DB ? 0 : 10 ** (db / 20);
export const gainToDb = gain => gain <= 0 ? SILENCE_DB : Math.max(SILENCE_DB, 20 * Math.log10(gain));

// Output and send edges both count: an indirect send must not create feedback.
export function validateRouting(buses, tracks) {
  const ids = new Set(buses.map(bus => bus.id));
  if (ids.size !== buses.length || !ids.has('master')) throw new Error('Mixer needs one unique master bus.');
  const edges = new Map();
  for (const bus of buses) {
    if (bus.id === 'master' ? bus.outputBusId !== null : !ids.has(bus.outputBusId)) throw new Error('Invalid bus output.');
    edges.set(bus.id, [...(bus.outputBusId ? [bus.outputBusId] : []), ...bus.sends.map(send => send.busId)]);
  }
  for (const mix of [...buses, ...tracks.map(track => track.mix)]) {
    if (!Number.isFinite(mix.gainDb) || mix.gainDb < SILENCE_DB || mix.gainDb > 12 || !Number.isFinite(mix.pan) || Math.abs(mix.pan) > 1) throw new Error('Invalid mixer level.');
    if (mix.outputBusId !== null && !ids.has(mix.outputBusId)) throw new Error('Missing output bus.');
    const sent = new Set();
    for (const send of mix.sends) {
      if (!ids.has(send.busId) || sent.has(send.busId) || !Number.isFinite(send.gainDb) || send.gainDb < SILENCE_DB || send.gainDb > 12 || !['pre', 'post'].includes(send.position)) throw new Error('Invalid bus send.');
      sent.add(send.busId);
    }
  }
  if (tracks.some(track => !ids.has(track.mix.outputBusId))) throw new Error('Track output cannot be disconnected.');
  const visiting = new Set(), done = new Set();
  const visit = id => {
    if (visiting.has(id)) throw new Error('Mixer feedback loop is not supported.');
    if (done.has(id)) return;
    visiting.add(id);
    for (const next of edges.get(id)) visit(next);
    visiting.delete(id); done.add(id);
  };
  for (const id of ids) visit(id);
}
