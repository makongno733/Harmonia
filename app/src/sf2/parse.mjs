// SF2 (SoundFont 2.04) 只读解析器。
// 目标：把 RIFF/sfbk 二进制拆成 preset → instrument → sample 的可播放树，
// PCM 数据保持原始字节视图，由播放层按需解码。
// 生成器编号与取值范围依据：FluidSynth include/fluidsynth/gen.h、TinySoundFont tsf.h、SF2.04 §8.1.2。

function tag(view, offset) {
  return String.fromCharCode(
    view.getUint8(offset), view.getUint8(offset + 1),
    view.getUint8(offset + 2), view.getUint8(offset + 3)
  );
}

function readFixedString(view, offset, length) {
  let text = '';
  for (let i = 0; i < length; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    text += String.fromCharCode(code);
  }
  return text.trim();
}

// 递归遍历 chunk；LIST 块的 payload 以 4 字节类型名开头。
function eachChunk(view, start, end, visit) {
  let offset = start;
  while (offset + 8 <= end) {
    const id = tag(view, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (body + size > end + 1) break;
    if (id === 'LIST') {
      const listType = tag(view, body);
      eachChunk(view, body + 4, body + size, (chunkId, chunkOffset, chunkSize) => visit(chunkId, chunkOffset, chunkSize, listType));
    } else {
      visit(id, body, size, null);
    }
    offset = body + size + (size % 2);
  }
}

const GENERATOR_NAMES = {
  0: 'startAddrsOffset', 1: 'endAddrsOffset', 2: 'startloopAddrsOffset', 3: 'endloopAddrsOffset',
  4: 'startAddrsCoarseOffset', 5: 'modLfoToPitch', 6: 'vibLfoToPitch', 7: 'modEnvToPitch',
  8: 'initialFilterFc', 9: 'initialFilterQ', 10: 'modLfoToFilterFc', 11: 'modEnvToFilterFc',
  12: 'endAddrsCoarseOffset', 13: 'modLfoToVolume', 15: 'chorusSend', 16: 'reverbSend',
  17: 'pan', 21: 'modLfoDelay', 22: 'modLfoFreq', 23: 'vibLfoDelay', 24: 'vibLfoFreq',
  25: 'delayModEnv', 26: 'attackModEnv', 27: 'holdModEnv', 28: 'decayModEnv', 29: 'sustainModEnv',
  30: 'releaseModEnv', 31: 'keynumToModEnvHold', 32: 'keynumToModEnvDecay',
  33: 'delayVolEnv', 34: 'attackVolEnv', 35: 'holdVolEnv', 36: 'decayVolEnv', 37: 'sustainVolEnv',
  38: 'releaseVolEnv', 39: 'keynumToVolEnvHold', 40: 'keynumToVolEnvDecay',
  41: 'instrument', 43: 'keyRange', 44: 'velRange', 45: 'startloopAddrsCoarseOffset',
  46: 'keynum', 47: 'velocity', 48: 'initialAttenuation', 50: 'endloopAddrsCoarseOffset',
  51: 'coarseTune', 52: 'fineTune', 53: 'sampleID', 54: 'sampleModes', 56: 'scaleTuning',
  57: 'exclusiveClass', 58: 'overridingRootKey'
};

const RANGE_GENERATORS = new Set(['keyRange', 'velRange']);
// 这些生成器是“取值”而非“累加”，合并时后一层覆盖前一层。
const OVERRIDE_GENERATORS = new Set([
  'sampleModes', 'exclusiveClass', 'overridingRootKey', 'keynum', 'velocity'
]);
// 按 SF2.04 §9.4 规范，这些采样地址/绝对绑定生成器仅在 Instrument 层有效，Preset 层必须忽略。
const PRESET_IGNORED_GENERATORS = new Set([
  'startAddrsOffset', 'endAddrsOffset', 'startloopAddrsOffset', 'endloopAddrsOffset',
  'startAddrsCoarseOffset', 'endAddrsCoarseOffset', 'startloopAddrsCoarseOffset', 'endloopAddrsCoarseOffset',
  'keynum', 'velocity', 'instrument', 'sampleID', 'sampleModes', 'exclusiveClass', 'overridingRootKey'
]);

export const GENERATOR_DEFAULTS = Object.freeze({
  startAddrsOffset: 0, endAddrsOffset: 0, startloopAddrsOffset: 0, endloopAddrsOffset: 0,
  startAddrsCoarseOffset: 0, endAddrsCoarseOffset: 0,
  startloopAddrsCoarseOffset: 0, endloopAddrsCoarseOffset: 0,
  initialFilterFc: 13500, initialFilterQ: 0, pan: 0,
  delayVolEnv: -12000, attackVolEnv: -12000, holdVolEnv: -12000, decayVolEnv: -12000,
  sustainVolEnv: 0, releaseVolEnv: -12000, keynumToVolEnvHold: 0, keynumToVolEnvDecay: 0,
  coarseTune: 0, fineTune: 0, sampleModes: 0, scaleTuning: 100,
  initialAttenuation: 0, overridingRootKey: -1, exclusiveClass: 0, reverbSend: 0,
  keyRange: { low: 0, high: 127 }, velRange: { low: 0, high: 127 }
});

const GENERATOR_LIMITS = {
  initialFilterFc: [1500, 13500], initialFilterQ: [0, 960], pan: [-500, 500],
  initialAttenuation: [0, 1440], delayVolEnv: [-12000, 8000], attackVolEnv: [-12000, 8000],
  holdVolEnv: [-12000, 8000], decayVolEnv: [-12000, 8000], sustainVolEnv: [0, 1440],
  releaseVolEnv: [-12000, 8000], keynumToVolEnvHold: [-1200, 1200], keynumToVolEnvDecay: [-1200, 1200],
  coarseTune: [-120, 120], fineTune: [-99, 99], scaleTuning: [0, 1200]
};

function clampGenerator(name, value) {
  const limits = GENERATOR_LIMITS[name];
  if (!limits) return value;
  return Math.max(limits[0], Math.min(limits[1], value));
}

// 只返回显式出现的生成器；默认值在解析成 voice 时统一套用，
// 否则 preset 与 instrument 两层的默认值会被错误相加。
function parseGenerators(view, genOffset, count) {
  const generators = {};
  for (let i = 0; i < count; i++) {
    const offset = genOffset + i * 4;
    const name = GENERATOR_NAMES[view.getUint16(offset, true)];
    if (!name) continue;
    if (RANGE_GENERATORS.has(name)) {
      generators[name] = { low: view.getUint8(offset + 2), high: view.getUint8(offset + 3) };
    } else {
      generators[name] = view.getInt16(offset + 2, true);
    }
  }
  return generators;
}

// 按 SF2 规则合并：Preset 相对数值累加在 Instrument 有效值（含规范默认值）之上，
// 范围型取交集，且忽略 SF2.04 §9.4 禁止出现在 Preset 层的绝对生成器。
export function mergeGenerators(base, overlay) {
  const merged = { ...base };
  for (const [key, value] of Object.entries(overlay || {})) {
    if (value === undefined || value === null) continue;
    if (PRESET_IGNORED_GENERATORS.has(key)) continue;
    if (RANGE_GENERATORS.has(key)) {
      const previous = merged[key];
      merged[key] = previous
        ? { low: Math.max(previous.low, value.low), high: Math.min(previous.high, value.high) }
        : { ...value };
    } else if (OVERRIDE_GENERATORS.has(key)) {
      merged[key] = value;
    } else {
      const defaultVal = typeof GENERATOR_DEFAULTS[key] === 'number' ? GENERATOR_DEFAULTS[key] : 0;
      merged[key] = (merged[key] ?? defaultVal) + value;
    }
  }
  return merged;
}

function zoneInRange(generators, key, velocity) {
  const keyRange = generators.keyRange || GENERATOR_DEFAULTS.keyRange;
  if (key < keyRange.low || key > keyRange.high) return false;
  const velRange = generators.velRange || GENERATOR_DEFAULTS.velRange;
  if (velocity < velRange.low || velocity > velRange.high) return false;
  return true;
}

export function parseSoundFont(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.byteLength < 12 || tag(view, 0) !== 'RIFF' || tag(view, 8) !== 'sfbk') {
    throw new Error('不是有效的 SoundFont（缺少 RIFF/sfbk 头）');
  }

  const chunks = {};
  eachChunk(view, 12, view.byteLength, (id, offset, size) => {
    if (!chunks[id]) chunks[id] = { offset, size };
  });

  for (const required of ['phdr', 'pbag', 'pgen', 'inst', 'ibag', 'igen', 'shdr', 'smpl']) {
    if (!chunks[required]) throw new Error(`SoundFont 缺少 ${required} 块`);
  }

  const samples = [];
  {
    const { offset, size } = chunks.shdr;
    for (let record = 0; record + 46 <= size; record += 46) {
      const at = offset + record;
      const name = readFixedString(view, at, 20);
      if (name === 'EOS') break;
      samples.push({
        name,
        start: view.getUint32(at + 20, true),
        end: view.getUint32(at + 24, true),
        startLoop: view.getUint32(at + 28, true),
        endLoop: view.getUint32(at + 32, true),
        rate: view.getUint32(at + 36, true) || 44100,
        rootKey: view.getUint8(at + 40),
        pitchCorrection: view.getInt8(at + 41),
        link: view.getUint16(at + 42, true),
        type: view.getUint16(at + 44, true)
      });
    }
  }

  const readBags = (chunk) => {
    const bags = [];
    for (let record = 0; record + 4 <= chunk.size; record += 4) {
      bags.push({
        genNdx: view.getUint16(chunk.offset + record, true),
        modNdx: view.getUint16(chunk.offset + record + 2, true)
      });
    }
    return bags;
  };

  // bag i 的生成器区间是 [bags[i].genNdx, bags[i+1].genNdx)。
  const zonesBetween = (bags, genChunk, bagStart, bagEnd) => {
    const zones = [];
    for (let bag = bagStart; bag < bagEnd; bag++) {
      const from = bags[bag]?.genNdx ?? 0;
      const to = bags[bag + 1]?.genNdx ?? from;
      zones.push(parseGenerators(view, genChunk.offset + from * 4, Math.max(0, to - from)));
    }
    return zones;
  };

  const bagOffsets = (chunk, recordSize, terminator) => {
    const records = [];
    for (let record = 0; record + recordSize <= chunk.size; record += recordSize) {
      const at = chunk.offset + record;
      const name = readFixedString(view, at, 20);
      if (name === terminator) break;
      records.push({ name, at });
    }
    return records;
  };

  const instruments = [];
  {
    const records = bagOffsets(chunks.inst, 22, 'EOI');
    const bags = readBags(chunks.ibag);
    for (let i = 0; i < records.length; i++) {
      const bagStart = view.getUint16(records[i].at + 20, true);
      const bagEnd = i + 1 < records.length ? view.getUint16(records[i + 1].at + 20, true) : bags.length - 1;
      instruments.push({
        name: records[i].name,
        zones: zonesBetween(bags, chunks.igen, bagStart, Math.max(bagStart + 1, bagEnd))
      });
    }
  }

  const presets = [];
  {
    const records = bagOffsets(chunks.phdr, 38, 'EOP');
    const bags = readBags(chunks.pbag);
    for (let i = 0; i < records.length; i++) {
      const bagStart = view.getUint16(records[i].at + 24, true);
      const bagEnd = i + 1 < records.length ? view.getUint16(records[i + 1].at + 24, true) : bags.length - 1;
      presets.push({
        name: records[i].name,
        program: view.getUint16(records[i].at + 20, true),
        bank: view.getUint16(records[i].at + 22, true),
        zones: zonesBetween(bags, chunks.pgen, bagStart, Math.max(bagStart + 1, bagEnd))
      });
    }
  }

  let name = '';
  {
    const chunk = chunks.INAM;
    if (chunk) name = readFixedString(view, chunk.offset, Math.min(chunk.size, 256));
  }
  if (!name) name = 'SoundFont';

  const pcmOffset = chunks.smpl.offset;
  const pcmLength = Math.floor(chunks.smpl.size / 2);

  // 修正个别转换器写出的越界采样范围。
  for (const sample of samples) {
    sample.start = Math.min(sample.start, pcmLength);
    sample.end = Math.min(sample.end, pcmLength);
    sample.startLoop = Math.min(Math.max(sample.startLoop, sample.start), sample.end);
    sample.endLoop = Math.min(Math.max(sample.endLoop, sample.startLoop), sample.end);
  }

  // PCM 按需解码（16 bit 小端单声道），避免加载 200 MB 级音色库时内存翻倍。
  const decodePcm = (start, count) => {
    const length = Math.max(0, Math.min(count, pcmLength - start));
    const output = new Float32Array(length);
    let position = pcmOffset + start * 2;
    for (let i = 0; i < length; i++, position += 2) {
      output[i] = view.getInt16(position, true) / 32768;
    }
    return output;
  };

  return {
    name,
    presets,
    instruments,
    samples,
    pcmLength,
    decodePcm,
    stats: { presets: presets.length, instruments: instruments.length, samples: samples.length }
  };
}

export function findPreset(font, bank, program) {
  return font.presets.find((preset) => preset.bank === bank && preset.program === program)
    || font.presets.find((preset) => preset.program === program && preset.bank !== 128)
    || null;
}

function splitGlobalZone(zones, isGlobal) {
  if (zones.length > 1 && isGlobal(zones[0])) return { global: zones[0], locals: zones.slice(1) };
  return { global: {}, locals: zones };
}

// 同一层（instrument 或 preset）内，global zone 提供默认值，local zone 覆盖它。
// 这一点与“preset 层叠加到 instrument 层”不同：跨层才是相加。
function applyLocal(global, local) {
  const merged = { ...global };
  for (const [key, value] of Object.entries(local || {})) {
    if (value !== undefined && value !== null) merged[key] = value;
  }
  return merged;
}

/**
 * 把 (preset, key, velocity) 解析成全部命中的 voice 列表。
 * 立体声采样对、叠加音色、力度分层都属于“多个 zone 同时命中”，
 * 只取第一个 zone 会丢掉声像与层次，所以这里返回数组。
 */
export function resolveVoices(font, preset, key, velocity, maxVoices = 6) {
  if (!preset) return [];
  const clampedVelocity = Math.max(0, Math.min(127, Math.round(velocity)));
  const presetZones = splitGlobalZone(preset.zones, (zone) => zone.instrument === undefined);
  const voices = [];

  for (const presetZone of presetZones.locals) {
    const presetGens = applyLocal(presetZones.global, presetZone);
    if (!zoneInRange(presetGens, key, clampedVelocity)) continue;
    const instrument = font.instruments[presetGens.instrument];
    if (!instrument) continue;

    const instrumentZones = splitGlobalZone(instrument.zones, (zone) => zone.sampleID === undefined);
    for (const instrumentZone of instrumentZones.locals) {
      const instrumentGens = applyLocal(instrumentZones.global, instrumentZone);
      const gens = mergeGenerators(instrumentGens, presetGens);
      if (!zoneInRange(gens, key, clampedVelocity)) continue;

      const sample = font.samples[gens.sampleID];
      if (!sample) continue;

      const values = {};
      for (const [generator, value] of Object.entries(GENERATOR_DEFAULTS)) {
        if (RANGE_GENERATORS.has(generator)) continue;
        values[generator] = clampGenerator(generator, gens[generator] ?? value);
      }

      const rootKey = values.overridingRootKey >= 0 ? values.overridingRootKey : sample.rootKey;
      const cents = (key - rootKey) * values.scaleTuning
        + values.coarseTune * 100 + values.fineTune + sample.pitchCorrection;

      const start = sample.start + values.startAddrsOffset + values.startAddrsCoarseOffset * 32768;
      const end = sample.end + values.endAddrsOffset + values.endAddrsCoarseOffset * 32768;
      const loopStart = sample.startLoop + values.startloopAddrsOffset + values.startloopAddrsCoarseOffset * 32768;
      const loopEnd = sample.endLoop + values.endloopAddrsOffset + values.endloopAddrsCoarseOffset * 32768;

      voices.push({
        sampleIndex: gens.sampleID,
        sample,
        sampleStart: Math.max(0, Math.min(start, font.pcmLength)),
        sampleEnd: Math.max(0, Math.min(end, font.pcmLength)),
        loopStart: Math.max(0, Math.min(loopStart, font.pcmLength)),
        loopEnd: Math.max(0, Math.min(loopEnd, font.pcmLength)),
        cents,
        attenuationCb: values.initialAttenuation,
        pan: Math.max(-1, Math.min(1, values.pan / 500)),
        filterCents: values.initialFilterFc,
        filterQ: values.initialFilterQ,
        loopMode: values.sampleModes & 3,
        exclusiveClass: values.exclusiveClass,
        reverbSend: values.reverbSend,
        envelope: {
          delay: values.delayVolEnv,
          attack: values.attackVolEnv,
          hold: values.holdVolEnv,
          decay: values.decayVolEnv,
          sustain: values.sustainVolEnv,
          release: values.releaseVolEnv,
          keynumToHold: values.keynumToVolEnvHold,
          keynumToDecay: values.keynumToVolEnvDecay
        }
      });
      if (voices.length >= maxVoices) return voices;
    }
  }
  return voices;
}

/** 取第一条 voice；用于只需要“这个音有没有声音”的检查与测试。 */
export function resolveVoice(font, preset, key, velocity) {
  return resolveVoices(font, preset, key, velocity, 1)[0] ?? null;
}

export function timecentsToSeconds(timecents, keynumToTimecents = 0, key = 60) {
  const adjusted = timecents + (keynumToTimecents / 100) * (60 - key);
  if (adjusted <= -12000) return 0.0001;
  return 2 ** (adjusted / 1200);
}

export function centibelsToGain(centibels) {
  return 10 ** (-Math.max(0, centibels) / 200);
}

export function centsToFrequency(cents) {
  return 8.176 * 2 ** (cents / 1200);
}
