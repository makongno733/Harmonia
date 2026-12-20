import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank, scheduleNote } from '../src/sf2/player.mjs';
import { INSTRUMENTS } from '../src/instruments.mjs';

function measure(buffer) {
  const l = buffer.getChannelData(0), r = buffer.getChannelData(1);
  let peak = 0, sum = 0;
  for (let i = 0; i < l.length; i++) { const m = (l[i] + r[i]) / 2; peak = Math.max(peak, Math.abs(m)); sum += m * m; }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(sum / l.length).toFixed(4) };
}

export async function run(fontBuffer) {
  const font = parseSoundFont(fontBuffer);
  const rows = [];
  for (const instrument of INSTRUMENTS) {
    const bank = new SoundFontBank(font);
    const preset = bank.presetFor(instrument.bank, instrument.program);
    if (!preset) { rows.push({ id: instrument.id, missing: true }); continue; }
    const key = instrument.category === 'drums' ? 36 : instrument.category === 'bass' ? 40 : 60;
    const ctx = new OfflineAudioContext(2, 44100 * 2, 44100);
    const master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    scheduleNote(ctx, bank, preset, key, { when: 0.02, duration: 1.5, velocity: 100, destination: master, gain: 1, pan: 0 });
    const stats = measure(await ctx.startRendering());
    const target = 0.2;
    rows.push({
      id: instrument.id, name: instrument.name, peak: stats.peak, rms: stats.rms,
      currentTrim: instrument.trim,
      suggested: +(target / Math.max(1e-6, stats.peak)).toFixed(2)
    });
  }
  return { rows };
}
