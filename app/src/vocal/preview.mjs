import { VocalCache, renderVocalClip, VOCAL_SAMPLE_RATE } from './index.mjs';
import { normalizeVocalStyle } from './pitch.mjs';

const PREVIEW_SECONDS = .26;
const DURATION = .22;

export function defaultVocalLyric(track) {
  const language = track?.vocal?.language || 'ja';
  return language === 'ja' ? 'あ' : language === 'zh' ? '啊' : language === 'ko' ? '아' : 'a';
}

/** Local voiced-vowel fallback for immediate editing without an installed voicebank. */
function vowelBuffer(pitch, context) {
  const rate = VOCAL_SAMPLE_RATE;
  const buffer = context.createBuffer(1, Math.round(PREVIEW_SECONDS * rate), rate);
  const samples = buffer.getChannelData(0);
  const base = 440 * 2 ** ((pitch - 69) / 12);
  const formants = [[760,155,1], [1170,210,.68], [2550,330,.25], [3350,440,.13]];
  const partials = [];
  for (let k = 1; k <= 36 && k * base < rate * .45; k++) {
    const frequency = k * base;
    const resonance = formants.reduce((sum, [center, width, level]) => {
      return sum + level * Math.exp(-.5 * ((frequency - center) / width) ** 2);
    }, 0);
    partials.push({ frequency, gain: (resonance + .18) / k ** .77 });
  }
  const gain = .57 / Math.max(.25, partials.reduce((sum, part) => sum + part.gain, 0));
  for (let i = 0; i < samples.length; i++) {
    const time = i / rate;
    const attack = Math.min(1, time / .024);
    const release = Math.max(0, Math.min(1, (DURATION - time) / .049));
    const bend = 1 - .007 * Math.exp(-time / .028);
    let value = 0;
    for (const partial of partials) value += partial.gain * Math.sin(2 * Math.PI * partial.frequency * time * bend);
    samples[i] = value * gain * attack ** 2 * release ** 2;
  }
  return buffer;
}

export class VocalPreview {
  constructor() { this.cache = new VocalCache(48); }

  async get({ track, voicebank, pitch, context }) {
    const language = track.vocal?.language || 'ja';
    const style = normalizeVocalStyle({ ...track.vocal?.style, vibratoDepth: 0, portamento: 0 });
    const bankPitch = track.vocal?.bankPitch ?? voicebank?.bankPitch;
    const vowel = [defaultVocalLyric(track), 'a', 'あ', '啊'].find(lyric => voicebank?.aliasFor(lyric, language));
    const identity = vowel ? voicebank.fingerprint : 'local-vowel';
    const key = JSON.stringify([identity, pitch, bankPitch, language, style, vowel]);
    const cached = this.cache.get(key);
    if (cached) return cached;
    let buffer = null;
    if (vowel) {
      const result = await renderVocalClip({
        voicebank, bankPitch, style, language, decodeContext: context, patternLength: 1, clipLength: 1,
        clipStart: 0, bpm: 60, lengthSeconds: PREVIEW_SECONDS,
        notes: [{ start: 0, duration: DURATION, pitch, lyric: vowel, velocity: .86 }]
      });
      if (result.rendered && result.buffer.getChannelData(0).some(sample=>Math.abs(sample) > .001)) buffer = result.buffer;
    }
    return this.cache.set(key, buffer || vowelBuffer(pitch, context));
  }
}
