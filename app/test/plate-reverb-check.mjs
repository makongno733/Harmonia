import { createReverbBus, reverbModelParams } from '../src/reverb.mjs';

const rate = 44100;

async function impulse(options, sampleRate = rate) {
  const ctx = new OfflineAudioContext(2, sampleRate * 8, sampleRate);
  const bus = createReverbBus(ctx, ctx.destination, options);
  const source = ctx.createBufferSource();
  source.buffer = ctx.createBuffer(1, 128, sampleRate);
  source.buffer.getChannelData(0)[0] = 0.8;
  source.connect(bus.input);
  source.start();
  const buffer = await ctx.startRendering();
  return { method: bus.algorithmic || 'convolution', left: buffer.getChannelData(0), right: buffer.getChannelData(1) };
}

function decayTime(samples, sampleRate) {
  const energy = samples.reduce((sum, sample) => sum + sample * sample, 0);
  if (!(energy > 0)) return 0;
  let remaining = energy;
  let start = -1;
  for (let i = 0; i < samples.length; i += 1) {
    remaining -= samples[i] ** 2;
    if (start < 0 && remaining <= energy * 10 ** (-5 / 10)) start = i;
    if (start >= 0 && remaining <= energy * 10 ** (-25 / 10)) return (i - start) * 3 / sampleRate;
  }
  return 0;
}

function peakProminence(samples) {
  // Nine probes per third-octave band suppress individual-bin noise.
  const levels = Array.from({ length: 19 }, (_, band) => {
    const center = 160 * 2 ** (band / 3);
    let energy = 0;
    for (let probe = -4; probe <= 4; probe += 1) {
      const frequency = center * 2 ** (probe / 27);
      const coefficient = 2 * Math.cos(2 * Math.PI * frequency / rate);
      let previous = 0;
      let older = 0;
      for (let i = 0; i < rate; i += 1) {
        const next = samples[i] + coefficient * previous - older;
        older = previous;
        previous = next;
      }
      energy += previous ** 2 + older ** 2 - coefficient * previous * older;
    }
    return 10 * Math.log10(Math.max(1e-15, energy));
  });
  return Math.max(0, ...levels.slice(1,-1).map((value,i) => value - (levels[i] + levels[i+2]) / 2));
}

function stats(render, sampleRate) {
  const { left, right } = render;
  let peak = 0;
  let stereoDifference = 0;
  for (let i = 0; i < left.length; i += 1) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    stereoDifference += (left[i] - right[i]) ** 2;
  }
  return {
    method: render.method, peak, t20Rt60: decayTime(left, sampleRate),
    stereoRmsDifference: Math.sqrt(stereoDifference / left.length)
  };
}

export async function run() {
  const preset = reverbModelParams('plate', 'medium');
  const { plateModel, ...legacyOptions } = preset;
  const newImpulse = await impulse(preset);
  const plate = stats(newImpulse, rate);
  const legacy = stats(await impulse(legacyOptions), rate);
  const mono = stats(await impulse({ ...preset, width: 0 }), rate);
  const stress = stats(await impulse({ ...preset, seconds: 6, decay: 0.5, damping: 0, level: 1.5 }, 48000), 48000);
  const prominenceDb = peakProminence(newImpulse.left);
  const differenceRatio = Math.abs(plate.t20Rt60 / legacy.t20Rt60 - 1);
  const ok = plate.method === 'plate-fdn' && legacy.method === 'convolution'
    && differenceRatio < 0.2 && Math.min(plate.peak, stress.peak) > 0.001
    && Math.max(plate.peak, stress.peak) < 1 && prominenceDb < 12
    && plate.stereoRmsDifference > 0 && mono.stereoRmsDifference < 1e-7;
  return { ok, plate, legacy, mono, stress, prominenceDb, differenceRatio };
}
