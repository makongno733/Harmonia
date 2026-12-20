// Musical time is integer ticks; tempo changes are step changes, not ramps.
export const DEFAULT_PPQ = 960;

export function validateTempoMap(tempos) {
  if (!Array.isArray(tempos) || !tempos.length || tempos[0].tick !== 0) throw new Error('Tempo map must begin at tick 0.');
  let previous = -1;
  for (const point of tempos) {
    if (!Number.isSafeInteger(point.tick) || point.tick <= previous || !Number.isFinite(point.bpm) || point.bpm < 10 || point.bpm > 500) throw new Error('Invalid tempo point.');
    previous = point.tick;
  }
}

function check(timeline, value) {
  if (!Number.isSafeInteger(timeline.ppq) || timeline.ppq < 24 || timeline.ppq > 15360 || !Number.isFinite(value) || value < 0) throw new Error('Invalid musical time.');
  validateTempoMap(timeline.tempos);
}

export function tickToSeconds(timeline, tick) {
  check(timeline, tick);
  let seconds = 0;
  for (let i = 0; i < timeline.tempos.length; i++) {
    const point = timeline.tempos[i];
    const end = Math.min(tick, timeline.tempos[i + 1]?.tick ?? tick);
    if (end > point.tick) seconds += (end - point.tick) * 60 / (point.bpm * timeline.ppq);
    if (end === tick) break;
  }
  return seconds;
}

export function secondsToTick(timeline, seconds) {
  check(timeline, seconds);
  let remaining = seconds;
  for (let i = 0; i < timeline.tempos.length; i++) {
    const point = timeline.tempos[i];
    const secondsPerTick = 60 / (point.bpm * timeline.ppq);
    const span = (timeline.tempos[i + 1]?.tick ?? Infinity) - point.tick;
    if (remaining <= span * secondsPerTick) return point.tick + remaining / secondsPerTick;
    remaining -= span * secondsPerTick;
  }
  throw new Error('Unreachable tempo segment.');
}
