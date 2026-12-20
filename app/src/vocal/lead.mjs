import { pitchOffsetAt } from './pitch.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = value => value * value * (3 - 2 * value);

function correlation(samples, a, b, length, stride = 2) {
  let cross = 0, left = 0, right = 0;
  for (let i = 0; i < length; i += stride) {
    const x = samples[a + i] || 0, y = samples[b + i] || 0;
    cross += x * y;
    left += x * x;
    right += y * y;
  }
  return left > 1e-6 && right > 1e-6 ? cross / Math.sqrt(left * right) : 0;
}

export function sourcePeriod(samples, rate, from, end) {
  const min = Math.ceil(rate / 700), max = Math.floor(rate / 70);
  const length = Math.floor(rate * .038);
  const scores = new Float32Array(max + 2);
  for (const offset of [.015, .045, .08, 0]) {
    const start = Math.round(from + offset * rate);
    const limit = Math.min(max, Math.floor(end) - start - length - 1);
    if (limit <= min) continue;
    let peak = 0;
    for (let lag = min - 1; lag <= limit + 1; lag++) {
      scores[lag] = correlation(samples, start, start + lag, length);
      peak = Math.max(peak, scores[lag]);
    }
    const threshold = Math.max(.52, peak * .86);
    for (let lag = min; lag <= limit; lag++) {
      if (scores[lag] >= threshold && scores[lag] >= scores[lag - 1] && scores[lag] > scores[lag + 1]) {
        return { period: lag, anchor: start };
      }
    }
  }
  return null;
}

function alignGrain(samples, center, anchor, period, start, end) {
  const radius = Math.round(period * .48);
  const half = Math.floor(period / 2);
  const first = Math.max(start, center - radius), last = Math.min(end, center + radius);
  let closest = clamp(center, start, end), best = -Infinity;
  for (let i = first; i <= last; i += 2) {
    const score = correlation(samples, i - half, anchor - half, 2 * half, 4)
      - .025 * Math.abs(i - center) / Math.max(1, radius);
    if (score > best) { best = score; closest = i; }
  }
  return closest;
}

/** Retain the original transient and move pitch-synchronous vowel grains to the score pitch. */
export function renderClearLead({ output, sample, note, bounds, sampleRate, writeStart, writeEnd, style }) {
  const sourceRate = sample.rate, source = sample.data;
  const attackLength = Math.round(Math.min(bounds.preutterance, .13, (note.end - note.start) * .42) * sampleRate);
  const onset = Math.round(note.start * sampleRate);
  const consonantStart = Math.max(writeStart, onset - attackLength);
  const vowelStart = consonantStart + attackLength;
  const readVowel = clamp(Math.round(bounds.start + bounds.preutterance * sourceRate), 0, bounds.end - 1);
  const pitch = sourcePeriod(source, sourceRate, readVowel, bounds.end);
  if (!pitch || vowelStart >= writeEnd) return false;

  const { period, anchor } = pitch;
  const crossfade = Math.max(1, Math.round(.009 * sampleRate));
  const grainRadius = Math.ceil(period * sampleRate / sourceRate);
  const norm = new Float32Array(output.length);
  const vowelWidth = Math.max(1, Math.floor(bounds.end - anchor - period - .015 * sourceRate));
  const grainWindow = new Float32Array(2 * grainRadius + 1);
  for (let i = -grainRadius; i <= grainRadius; i++) {
    grainWindow[i + grainRadius] = .5 + .5 * Math.cos(Math.PI * i / grainRadius);
  }
  const sourceStep = sourceRate / sampleRate;
  for (let mark = vowelStart; mark < writeEnd + grainRadius;) {
    const elapsed = mark - vowelStart;
    const phase = (Math.max(0, elapsed) * sourceStep) % (2 * vowelWidth);
    const preferred = anchor + Math.round(phase <= vowelWidth ? phase : 2 * vowelWidth - phase);
    const center = alignGrain(source, preferred, anchor, period, Math.max(period, anchor - period), Math.max(anchor, Math.floor(bounds.end - period)));
    const targetHz = 440 * 2 ** ((note.pitch - 69 + pitchOffsetAt(note, mark / sampleRate)) / 12);
    for (let i = -grainRadius; i <= grainRadius; i++) {
      const index = Math.round(mark) + i;
      if (index < vowelStart || index >= writeEnd) continue;
      const weight = grainWindow[i + grainRadius];
      const frame = Math.round(center + i * sourceStep);
      output[index - writeStart] += (source[frame] || 0) * weight;
      norm[index - writeStart] += weight;
    }
    mark += Math.max(2, sampleRate / targetHz);
  }

  const noteEnd = Math.round(note.end * sampleRate);
  const down = Math.max(1, Math.round(style.release * sampleRate));
  const up = Math.max(1, Math.round(style.attack * sampleRate));
  const level = .38 + .62 * note.velocity;
  for (let i = consonantStart; i < writeEnd; i++) {
    const index = i - writeStart;
    const mix = smooth(clamp((i - vowelStart) / crossfade, 0, 1));
    const transientAt = Math.round(readVowel + (i - vowelStart) * sourceStep);
    const transient = transientAt >= bounds.start ? source[transientAt] || 0 : 0;
    const grain = norm[index] > .001 ? output[index] / norm[index] : 0;
    const envelope = smooth(clamp((i - consonantStart + 1) / up, 0, 1))
      * smooth(clamp((noteEnd - i) / down, 0, 1));
    output[index] = (transient * (1 - mix) + grain * mix) * envelope * level;
  }
  return true;
}

/** Mild presence and body compensation for the pop lead voice. */
export function shapeClearLead(samples, rate) {
  const dc = 1 - Math.exp(-2 * Math.PI * 70 / rate);
  const body = 1 - Math.exp(-2 * Math.PI * 780 / rate);
  const presence = 1 - Math.exp(-2 * Math.PI * 4300 / rate);
  let base = 0, low = 0, upper = 0;
  for (let i = 0; i < samples.length; i++) {
    base += dc * (samples[i] - base);
    const signal = samples[i] - base;
    low += body * (signal - low);
    upper += presence * (signal - upper);
    const shaped = 1.46 * (signal + .18 * low + .28 * (upper - low));
    samples[i] = shaped / Math.sqrt(1 + shaped * shaped);
  }
  return samples;
}
