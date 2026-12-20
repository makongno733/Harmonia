// 从一个完整 SF2 中提取子集，生成随应用分发的小体积音色库。
//
// 动机：MuseScore_General.sf2（MIT）有 205 MB 采样，其中钢琴 96 MB。
// 应用只需要钢琴／贝斯／铺底／弦乐／鼓，且循环采样在循环点之后的长尾
// 对声音没有贡献，可以裁掉。这里重建一个新的合法 SF2（衍生作品，
// 保留 MIT 版权声明，见 assets/soundfonts/LICENSE）。
//
// 用法：node scripts/build-soundfont.mjs [源 sf2] [输出 sf2]

import fs from 'node:fs';
import path from 'node:path';
import { parseSoundFont } from '../src/sf2/parse.mjs';

const SELECTION = [
  ...Array.from({ length: 128 }, (_, program) => ({ bank: 0, program })),
  { bank: 128, program: 0 }
];

const TAIL_SECONDS = 0.35; // 循环点之后保留的尾长
const MIN_TAIL_SECONDS = 0.8;

function u16(value) { return [value & 0xff, (value >> 8) & 0xff]; }
function u32(value) { return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]; }
function fixed(text, length) {
  const bytes = new Uint8Array(length);
  const encoded = Buffer.from(text, 'latin1');
  bytes.set(encoded.subarray(0, Math.min(length, encoded.length)));
  return bytes;
}
function chunk(id, body) {
  const head = Buffer.alloc(8);
  head.write(id, 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  const pad = body.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0);
  return Buffer.concat([head, body, pad]);
}
function listChunk(type, body) {
  return chunk('LIST', Buffer.concat([Buffer.from(type, 'latin1'), body]));
}

// 复制源文件里的生成器原始 4 字节记录，并替换其中的索引型生成器。
function copyGenerators(source, genRecords, indexRemap) {
  const out = [];
  for (const record of genRecords) {
    const oper = source.view.getUint16(record + 0, true);
    const copy = Buffer.alloc(4);
    source.view.getUint8(record + 0, true);
    copy.writeUInt16LE(oper, 0);
    copy.writeUInt8(source.view.getUint8(record + 2), 2);
    copy.writeUInt8(source.view.getUint8(record + 3), 3);
    const mapped = indexRemap.get(oper);
    if (mapped !== undefined) copy.writeInt16LE(mapped, 2);
    out.push(copy);
  }
  return out;
}

export function buildSubset(sourceBuffer, options = {}) {
  const source = parseSoundFont(sourceBuffer);
  const view = new DataView(sourceBuffer.buffer, sourceBuffer.byteOffset, sourceBuffer.byteLength);
  const tailFrames = Math.round((options.tailSeconds ?? TAIL_SECONDS) * 44100);

  // 让 parse.mjs 内部结构可用于按原始记录遍历：重新扫描 pdta 各块偏移。
  const genCount = new Map();
  const chunks = {};
  {
    const scan = (start, end, listType) => {
      let offset = start;
      while (offset + 8 <= end) {
        const id = Buffer.from(sourceBuffer.subarray(offset, offset + 4)).toString('latin1');
        const size = view.getUint32(offset + 4, true);
        const body = offset + 8;
        if (id === 'LIST') { scan(body + 4, body + size); }
        else chunks[id] = { offset: body, size };
        offset = body + size + (size % 2);
      }
    };
    scan(12, sourceBuffer.byteLength);
  }

  const bagGenIndex = (bagChunk, bagIndex) => view.getUint16(bagChunk.offset + bagIndex * 4, true);
  const presetBagCount = Math.floor(chunks.pbag.size / 4);
  const instrumentBagCount = Math.floor(chunks.ibag.size / 4);
  const presetGenCount = Math.floor(chunks.pgen.size / 4);
  const instrumentGenCount = Math.floor(chunks.igen.size / 4);
  const presetBags = (presetIndex) => {
    const record = chunks.phdr.offset + presetIndex * 38;
    return view.getUint16(record + 24, true);
  };

  // —— 收集选中 preset 的 zone 生成器原始记录 ——
  const presetOut = [];
  const usedInstruments = new Map(); // 源 instrument 索引 → 新索引
  for (const { bank, program } of SELECTION) {
    const presetIndex = source.presets.findIndex((preset) => preset.bank === bank && preset.program === program);
    if (presetIndex < 0) throw new Error(`源音色库缺少采样预设 ${bank}:${program}`);
    const preset = source.presets[presetIndex];
    const bagStart = presetBags(presetIndex);
    const bagEnd = presetIndex + 1 < source.presets.length ? presetBags(presetIndex + 1) : -1;

    const zones = [];
    for (let bag = bagStart; bag < presetBagCount - 1; bag++) {
      const from = Math.min(bagGenIndex(chunks.pbag, bag), presetGenCount);
      const to = Math.min(bagGenIndex(chunks.pbag, bag + 1), presetGenCount);
      if (bagEnd >= 0 && bag >= bagEnd) break;
      if (to <= from) { zones.push({ gens: [], instrument: -1 }); continue; }

      const records = [];
      let instrument = -1;
      for (let g = from; g < to; g++) {
        const at = chunks.pgen.offset + g * 4;
        records.push(at);
        const oper = view.getUint16(at, true);
        if (oper === 41) instrument = view.getInt16(at + 2, true);
      }
      zones.push({ gens: records, instrument });
      if (instrument >= 0 && !usedInstruments.has(instrument)) usedInstruments.set(instrument, usedInstruments.size);
    }
    presetOut.push({ name: preset.name, bank, program, zones });
  }

  // —— 收集这些 instrument 的 zone 与 sample ——
  const instrumentOut = [];
  const usedSamples = new Map(); // 源 sample 索引 → 新索引
  for (const [sourceIndex, newIndex] of usedInstruments) {
    const record = chunks.inst.offset + sourceIndex * 22;
    const name = Buffer.from(sourceBuffer.subarray(record, record + 20)).toString('latin1').replace(/\0.*$/s, '').trim();
    const bagStart = view.getUint16(record + 20, true);
    const bagEnd = sourceIndex + 1 < source.instruments.length ? view.getUint16(chunks.inst.offset + (sourceIndex + 1) * 22 + 20, true) : -1;

    const zones = [];
    for (let bag = bagStart; bag < instrumentBagCount - 1; bag++) {
      const from = Math.min(bagGenIndex(chunks.ibag, bag), instrumentGenCount);
      const to = Math.min(bagGenIndex(chunks.ibag, bag + 1), instrumentGenCount);
      if (bagEnd >= 0 && bag >= bagEnd) break;
      if (to <= from) { zones.push({ gens: [], sample: -1 }); continue; }
      const records = [];
      let sample = -1;
      for (let g = from; g < to; g++) {
        const at = chunks.igen.offset + g * 4;
        records.push(at);
        if (view.getUint16(at, true) === 53) sample = view.getInt16(at + 2, true);
      }
      zones.push({ gens: records, sample });
      if (sample >= 0 && !usedSamples.has(sample)) usedSamples.set(sample, usedSamples.size);
    }
    instrumentOut[newIndex] = { name, zones };
  }

  // —— 重排采样数据：裁掉循环点之后的长尾 ——
  const sampleOut = [];
  const pcmParts = [];
  let pcmCursor = 0;
  const sourcePcmOffset = chunks.smpl.offset;
  for (const [sourceIndex, newIndex] of usedSamples) {
    const sample = source.samples[sourceIndex];
    const trimmedEnd = Math.min(
      sample.end,
      Math.max(sample.endLoop + tailFrames, sample.start + Math.round(MIN_TAIL_SECONDS * 44100), sample.start + 2048)
    );
    const frames = trimmedEnd - sample.start;
    const bytes = Buffer.alloc(frames * 2);
    sourceBuffer.copy(bytes, 0, sourcePcmOffset + sample.start * 2, sourcePcmOffset + trimmedEnd * 2);
    pcmParts.push(bytes);
    sampleOut[newIndex] = {
      name: sample.name,
      start: pcmCursor,
      end: pcmCursor + frames,
      startLoop: pcmCursor + (sample.startLoop - sample.start),
      endLoop: pcmCursor + Math.min(sample.endLoop, trimmedEnd) - sample.start,
      rate: sample.rate,
      rootKey: sample.rootKey,
      pitchCorrection: sample.pitchCorrection,
      type: sample.type,
      link: sample.link
    };
    pcmCursor += frames;
  }
  const pcm = Buffer.concat(pcmParts);
  if (pcm.length % 2) pcm.write('\0', pcm.length - 1);

  // —— 写 pdta ——
  const sampleIndexRemap = new Map([[53, 0]]); // 占位，逐 zone 单独替换
  const presetGenRecords = [];
  const presetBagsOut = [];
  for (const preset of presetOut) {
    const bagNdx = presetBagsOut.length;
    for (const zone of preset.zones) {
      const genNdx = presetGenRecords.length;
      const remap = new Map();
      if (zone.instrument >= 0) remap.set(41, usedInstruments.get(zone.instrument));
      for (const buffer of copyGenerators({ view }, zone.gens, remap)) presetGenRecords.push(buffer);
      presetBagsOut.push({ genNdx, modNdx: 0 });
    }
    preset.bagNdx = bagNdx;
  }
  presetBagsOut.push({ genNdx: presetGenRecords.length, modNdx: 0 });

  const instrumentGenRecords = [];
  const instrumentBagsOut = [];
  for (const instrument of instrumentOut) {
    const bagNdx = instrumentBagsOut.length;
    for (const zone of instrument.zones) {
      const genNdx = instrumentGenRecords.length;
      const remap = new Map();
      if (zone.sample >= 0) remap.set(53, usedSamples.get(zone.sample));
      for (const buffer of copyGenerators({ view }, zone.gens, remap)) instrumentGenRecords.push(buffer);
      instrumentBagsOut.push({ genNdx, modNdx: 0 });
    }
    instrument.bagNdx = bagNdx;
  }
  instrumentBagsOut.push({ genNdx: instrumentGenRecords.length, modNdx: 0 });

  const phdr = Buffer.concat([
    ...presetOut.map((preset) => {
      const record = Buffer.alloc(38);
      record.set(fixed(preset.name, 20), 0);
      record.writeUInt16LE(preset.program, 20);
      record.writeUInt16LE(preset.bank, 22);
      record.writeUInt16LE(preset.bagNdx, 24);
      return record;
    }),
    Buffer.concat([fixed('EOP', 20), Buffer.alloc(18)])
  ]);
  const pbag = Buffer.concat(presetBagsOut.map((bag) => Buffer.from([...u16(bag.genNdx), ...u16(bag.modNdx)])));
  const pgen = Buffer.concat(presetGenRecords);
  const inst = Buffer.concat([
    ...instrumentOut.map((instrument) => {
      const record = Buffer.alloc(22);
      record.set(fixed(instrument.name, 20), 0);
      record.writeUInt16LE(instrument.bagNdx, 20);
      return record;
    }),
    Buffer.concat([fixed('EOI', 20), Buffer.alloc(2)])
  ]);
  const ibag = Buffer.concat(instrumentBagsOut.map((bag) => Buffer.from([...u16(bag.genNdx), ...u16(bag.modNdx)])));
  const igen = Buffer.concat(instrumentGenRecords);
  const shdr = Buffer.concat([
    ...sampleOut.map((sample) => {
      const record = Buffer.alloc(46);
      record.set(fixed(sample.name, 20), 0);
      record.writeUInt32LE(sample.start, 20);
      record.writeUInt32LE(sample.end, 24);
      record.writeUInt32LE(sample.startLoop, 28);
      record.writeUInt32LE(sample.endLoop, 32);
      record.writeUInt32LE(sample.rate, 36);
      record.writeUInt8(sample.rootKey, 40);
      record.writeInt8(sample.pitchCorrection, 41);
      record.writeUInt16LE(sample.link, 42);
      record.writeUInt16LE(sample.type, 44);
      return record;
    }),
    Buffer.concat([fixed('EOS', 20), Buffer.alloc(26)])
  ]);

  const info = Buffer.concat([
    chunk('ifil', Buffer.from([...u16(2), ...u16(1)])),
    chunk('isng', Buffer.from('EMU8000\0', 'latin1')),
    chunk('INAM', fixed(options.name || 'Museline Core SoundFont', 32)),
    chunk('ISFT', fixed('Museline build-soundfont', 32)),
    chunk('ICOP', fixed('Derived from MuseScore_General.sf2 (MIT). FluidR3 (c) Frank Wen, Mono conversion (c) Michael Cowgill, adaptation (c) S. Christian Collins.', 200))
  ]);
  const pdta = Buffer.concat([
    chunk('phdr', phdr), chunk('pbag', pbag), chunk('pmod', Buffer.alloc(0)), chunk('pgen', pgen),
    chunk('inst', inst), chunk('ibag', ibag), chunk('imod', Buffer.alloc(0)), chunk('igen', igen),
    chunk('shdr', shdr)
  ]);

  const sfbk = Buffer.concat([
    Buffer.from('sfbk', 'latin1'),
    listChunk('INFO', info),
    listChunk('sdta', chunk('smpl', pcm)),
    listChunk('pdta', pdta)
  ]);
  const file = Buffer.concat([
    Buffer.from('RIFF', 'latin1'),
    Buffer.from(u32(sfbk.length)),
    sfbk
  ]);
  return { file, stats: { presets: presetOut.length, instruments: instrumentOut.length, samples: sampleOut.length, bytes: file.length } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const appRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const sourcePath = process.argv[2] || path.resolve(appRoot, '../sources/soundfonts/MuseScore_General.sf2');
  const outputPath = process.argv[3] || path.resolve(appRoot, 'assets/soundfonts/museline-core.sf2');
  const { file, stats } = buildSubset(fs.readFileSync(sourcePath));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, file);
  console.log(`已生成 ${outputPath}`);
  console.log(`  preset=${stats.presets} instrument=${stats.instruments} sample=${stats.samples} 体积=${(stats.bytes / 1048576).toFixed(1)} MB`);
}
