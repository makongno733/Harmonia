// 最小 SFZ 支持：只解析单层 <region>（sample / lokey / hikey / pitch_keycenter /
// volume / pan / tune），足以让“一个采样铺到一段键位”的乐器用起来。
// 复杂特性（groups、round robin、滤波器、多个 opcode 层）不在支持范围内，遇到时不静默假装支持。

const OPCODES = ['sample', 'lokey', 'hikey', 'key', 'pitch_keycenter', 'volume', 'pan', 'tune', 'tuneup', 'tunedown', 'lovel', 'hivel'];

const NOTE_NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** 解析音名：C4=60 采用科学音高记法（C-1 = 0）。 */
export function noteToMidi(value) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  if (/^-?\d+$/.test(text)) return Math.max(0, Math.min(127, Number(text)));
  const match = /^([a-gA-G])([#b]?)(-?\d+)$/.exec(text);
  if (!match) return null;
  const base = NOTE_NAMES[match[1].toLowerCase()];
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0;
  const octave = Number(match[3]);
  return Math.max(0, Math.min(127, (octave + 1) * 12 + base + accidental));
}

export function parseSfz(text) {
  const regions = [];
  let current = null;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const line = rawLine.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    // 逐 token 解析：段头与 opcode 可以在同一行，也可以分开写
    for (const token of line.split(/\s+/)) {
      const header = /^<([a-z]+)>/i.exec(token);
      if (header) {
        if (header[1].toLowerCase() === 'region') { current = {}; regions.push(current); }
        else current = null; // group/master/global 暂不处理
        continue;
      }
      if (!current) continue;
      const match = /^([a-z_]+)=(.+)$/i.exec(token);
      if (!match) continue;
      const key = match[1].toLowerCase();
      if (OPCODES.includes(key)) current[key] = match[2].trim();
    }
  }
  return regions.map((region, index) => {
    const lokey = noteToMidi(region.lokey ?? region.key) ?? 60;
    const hikey = noteToMidi(region.hikey ?? region.key) ?? lokey;
    const rootKey = noteToMidi(region.pitch_keycenter) ?? lokey;
    // SFZ 的 tune／tuneup／tunedown 单位是音分（1 半音 = 100 音分）
    const tuneCents = (Number(region.tune) || 0) + (Number(region.tuneup) || 0) - (Number(region.tunedown) || 0);
    const volume = region.volume === undefined ? 0 : Number(region.volume);
    const pan = region.pan === undefined ? 0 : Number(region.pan);
    return {
      index,
      sample: region.sample || null,
      lokey: Math.min(lokey, hikey),
      hikey: Math.max(lokey, hikey),
      rootKey,
      // 内部统一用半音，SFZ 的 tune 是音分
      tune: tuneCents / 100,
      // SFZ 的 volume 是 dB，转成 0..1 的线性增益；pan 是 -100..100
      gain: Number.isFinite(volume) ? Math.max(0, Math.min(2, 10 ** (volume / 20))) : 1,
      pan: Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan / 100)) : 0,
      lovel: Number(region.lovel ?? 0),
      hivel: Number(region.hivel ?? 127)
    };
  }).filter((region) => region.sample);
}

/** 把 SFZ 区域映射成采样乐器：每个区域一个鼓垫式映射，可按键位演奏。 */
export function sfzToSampler(regions, { baseNote = 60 } = {}) {
  return regions.map((region, index) => ({
    id: `sfz-${index}`,
    sampleId: region.sample,
    name: region.sample.split('/').pop().replace(/\.[^.]+$/, ''),
    note: region.lokey,
    kind: null,
    tune: region.tune,
    volume: Math.max(0, Math.min(1, region.gain)),
    pan: region.pan,
    start: 0,
    end: 0,
    fadeIn: 0.003,
    fadeOut: 0.01,
    choke: null,
    rootKey: region.rootKey,
    keyHigh: region.hikey
  }));
}
