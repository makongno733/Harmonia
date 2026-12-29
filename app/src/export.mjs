import { Mp3Encoder } from '@breezystack/lamejs';
import { AAC_SAMPLE_RATES, DSD_BASE_RATE, DSD64_RATE, PCM_SAMPLE_RATES } from './audio-rates.mjs';
import { encodeDsf } from './export-dsf.mjs';

// 导出编码：WAV（16/24/32-bit float，含抖动）、MP3（内置零依赖 LAME + 桌面 FFmpeg 加速，128–320 kbps）、
// FLAC（RFC 9639 Fixed 线性预测 0–4 阶 + Rice 熵编码 + MD5 校验真压缩无损）、M4A/AAC、DSD64。
// 编码器接收 Web Audio 的 AudioBuffer；采样率、声道与归一化在渲染阶段决定。

export const EXPORT_FORMATS = Object.freeze({
  wav: { name: 'WAV', desc: '无损母带 PCM', depths: [16, 24, 'float32'], defaultDepth: 24, sampleRates: PCM_SAMPLE_RATES },
  mp3: { name: 'MP3', desc: '通用发行有损（免 FFmpeg 内置编码）', depths: [24], defaultDepth: 24, sampleRates: [44100, 48000], bitrates: [128, 192, 256, 320], defaultBitrate: 320 },
  flac: { name: 'FLAC', desc: '真压缩无损归档', depths: [16, 24], defaultDepth: 24, sampleRates: PCM_SAMPLE_RATES },
  m4a: { name: 'M4A', desc: 'AAC 高效音频', depths: [24], defaultDepth: 24, sampleRates: AAC_SAMPLE_RATES, bitrates: [128, 192, 256, 320], defaultBitrate: 256 },
  dsf: { name: 'DSD64', desc: '1-bit Hi-Res', depths: [1], defaultDepth: 1, sampleRates: [DSD_BASE_RATE], outputRate: DSD64_RATE }
});

export function formatInfo(format) {
  return EXPORT_FORMATS[format] || EXPORT_FORMATS.wav;
}

/** 归一化：把峰值拉到目标 dBFS 以下（默认 -1 dB）。 */
export function normalizeBuffer(buffer, targetDb = -1) {
  const target = 10 ** (targetDb / 20);
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      const magnitude = Math.abs(data[i]);
      if (magnitude > peak) peak = magnitude;
    }
  }
  if (peak <= 1e-9) return { buffer, gain: 1, peak };
  const gain = target / peak;
  if (Math.abs(gain - 1) < 1e-6) return { buffer, gain: 1, peak };
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
  return { buffer, gain, peak };
}

// TPDF 抖动：整数位深导出时使用，避免量化失真
function ditherSample(random, amplitude) {
  return (random() - random()) * amplitude;
}

function makeRandom(seed = 12345) {
  let state = seed | 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  };
}

/** WAV：16-bit PCM、24-bit PCM 或 32-bit float。 */
export function encodeWav(buffer, { bitDepth = 16, dither = true } = {}) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const isFloat = bitDepth === 'float32';
  const bytesPerSample = isFloat ? 4 : bitDepth / 8;
  const dataBytes = frames * channels * bytesPerSample;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);
  const write = (offset, text) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
  write(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  // 3 = IEEE float，1 = PCM
  view.setUint16(20, isFloat ? 3 : 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, isFloat ? 32 : bitDepth, true);
  write(36, 'data');
  view.setUint32(40, dataBytes, true);

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  const random = makeRandom(97);
  // TPDF 抖动：±1 LSB（16-bit 为 ±1，24-bit 也为 ±1 个 LSB），在取整前加入
  const ditherAmplitude = dither && !isFloat ? 1 : 0;
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let channel = 0; channel < channels; channel++) {
      let sample = channelData[channel][i];
      if (!isFloat) sample = Math.max(-1, Math.min(1, sample));
      if (isFloat) {
        view.setFloat32(offset, sample, true);
        offset += 4;
      } else if (bitDepth === 24) {
        const value = Math.round(Math.max(-8388608, Math.min(8388607, sample * 8388607 + ditherSample(random, ditherAmplitude))));
        view.setUint8(offset, value & 0xff);
        view.setUint8(offset + 1, (value >> 8) & 0xff);
        view.setUint8(offset + 2, (value >> 16) & 0xff);
        offset += 3;
      } else {
        const value = Math.round(Math.max(-32768, Math.min(32767, sample * 32767 + ditherSample(random, ditherAmplitude))));
        view.setInt16(offset, value, true);
        offset += 2;
      }
    }
  }
  return new Uint8Array(out);
}

// —— 纯 JS 流式 MD5（用于 FLAC STREAMINFO 无损签名，浏览器与 Node 通用） ——

const MD5_S = new Uint8Array([
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
]);
const MD5_K = Uint32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);

class StreamingMd5 {
  constructor() {
    this.a = 0x67452301;
    this.b = 0xefcdab89;
    this.c = 0x98badcfe;
    this.d = 0x10325476;
    this.buf = new Uint8Array(64);
    this.bufLen = 0;
    this.totalBytes = 0;
    this.words = new Uint32Array(16);
  }
  _block(src, off) {
    const M = this.words;
    for (let i = 0; i < 16; i++) {
      const p = off + i * 4;
      M[i] = (src[p] | (src[p + 1] << 8) | (src[p + 2] << 16) | (src[p + 3] << 24)) >>> 0;
    }
    let A = this.a, B = this.b, C = this.c, D = this.d;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) & 15; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) & 15; }
      else { F = C ^ (B | ~D); g = (7 * i) & 15; }
      const tmp = (A + F + MD5_K[i] + M[g]) >>> 0;
      const s = MD5_S[i];
      const rot = ((tmp << s) | (tmp >>> (32 - s))) >>> 0;
      A = D; D = C; C = B; B = (B + rot) >>> 0;
    }
    this.a = (this.a + A) >>> 0;
    this.b = (this.b + B) >>> 0;
    this.c = (this.c + C) >>> 0;
    this.d = (this.d + D) >>> 0;
  }
  update(bytes, len = bytes.length) {
    this.totalBytes += len;
    let i = 0;
    if (this.bufLen > 0) {
      const need = Math.min(64 - this.bufLen, len);
      this.buf.set(bytes.subarray(0, need), this.bufLen);
      this.bufLen += need;
      i += need;
      if (this.bufLen === 64) {
        this._block(this.buf, 0);
        this.bufLen = 0;
      }
    }
    while (i + 64 <= len) {
      this._block(bytes, i);
      i += 64;
    }
    if (i < len) {
      this.buf.set(bytes.subarray(i, len), 0);
      this.bufLen = len - i;
    }
  }
  digest() {
    const bitLenLow = (this.totalBytes * 8) >>> 0;
    const bitLenHigh = Math.floor((this.totalBytes * 8) / 0x100000000) >>> 0;
    const pad = new Uint8Array(this.bufLen < 56 ? 56 - this.bufLen : 120 - this.bufLen);
    pad[0] = 0x80;
    const lenBuf = new Uint8Array(8);
    lenBuf[0] = bitLenLow & 0xff;
    lenBuf[1] = (bitLenLow >>> 8) & 0xff;
    lenBuf[2] = (bitLenLow >>> 16) & 0xff;
    lenBuf[3] = (bitLenLow >>> 24) & 0xff;
    lenBuf[4] = bitLenHigh & 0xff;
    lenBuf[5] = (bitLenHigh >>> 8) & 0xff;
    lenBuf[6] = (bitLenHigh >>> 16) & 0xff;
    lenBuf[7] = (bitLenHigh >>> 24) & 0xff;
    this.update(pad);
    this.update(lenBuf);
    const out = new Uint8Array(16);
    const vals = [this.a, this.b, this.c, this.d];
    for (let i = 0; i < 4; i++) {
      out[i * 4] = vals[i] & 0xff;
      out[i * 4 + 1] = (vals[i] >>> 8) & 0xff;
      out[i * 4 + 2] = (vals[i] >>> 16) & 0xff;
      out[i * 4 + 3] = (vals[i] >>> 24) & 0xff;
    }
    return out;
  }
}

// —— FLAC（RFC 9639 真压缩：CONSTANT / FIXED 0–4 阶线性预测 + Rice 熵编码 + MD5） ——

function flacFrameNumber(frameNumber) {
  if (frameNumber < 0x80) return [frameNumber];
  if (frameNumber < 0x800) return [0xc0 | (frameNumber >> 6), 0x80 | (frameNumber & 0x3f)];
  if (frameNumber < 0x10000) return [0xe0 | (frameNumber >> 12), 0x80 | ((frameNumber >> 6) & 0x3f), 0x80 | (frameNumber & 0x3f)];
  return [0xf0 | (frameNumber >> 18), 0x80 | ((frameNumber >> 12) & 0x3f), 0x80 | ((frameNumber >> 6) & 0x3f), 0x80 | (frameNumber & 0x3f)];
}

function crc8(bytes, len = bytes.length) {
  let crc = 0;
  for (let i = 0; i < len; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

function crc16(bytes, len = bytes.length) {
  let crc = 0;
  for (let i = 0; i < len; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

class BitWriter {
  constructor(initialCapacity = 16384) {
    this.buf = new Uint8Array(initialCapacity);
    this.bytePos = 0;
    this.acc = 0;
    this.bitCount = 0;
  }
  _ensure(extraBytes) {
    if (this.bytePos + extraBytes <= this.buf.length) return;
    let nextCap = this.buf.length * 2;
    while (nextCap < this.bytePos + extraBytes) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.bytePos));
    this.buf = next;
  }
  writeByte(b) {
    if (this.bitCount === 0) {
      this._ensure(1);
      this.buf[this.bytePos++] = b & 0xff;
      return;
    }
    this.writeBits(b & 0xff, 8);
  }
  writeBits(value, count) {
    let remaining = count;
    while (remaining > 0) {
      const take = Math.min(remaining, 24);
      const shift = remaining - take;
      const chunk = shift === 0 ? (value % (2 ** take)) : Math.floor(value / (2 ** shift)) % (2 ** take);
      const mask = (1 << take) - 1;
      this.acc = (this.acc * (1 << take)) + (chunk & mask);
      this.bitCount += take;
      while (this.bitCount >= 8) {
        this.bitCount -= 8;
        this._ensure(1);
        this.buf[this.bytePos++] = Math.floor(this.acc / (1 << this.bitCount)) & 0xff;
        this.acc = this.acc & ((1 << this.bitCount) - 1);
      }
      remaining -= take;
    }
  }
  writeSigned(value, bitDepth) {
    const mod = 2 ** bitDepth;
    const unsigned = value < 0 ? value + mod : value;
    this.writeBits(unsigned, bitDepth);
  }
  writeUnary(zeros) {
    let rem = zeros;
    while (rem >= 24) {
      this.writeBits(0, 24);
      rem -= 24;
    }
    if (rem > 0) this.writeBits(0, rem);
    this.writeBits(1, 1);
  }
  alignToByte() {
    if (this.bitCount > 0) {
      this.writeBits(0, 8 - this.bitCount);
    }
  }
  toUint8Array() {
    return this.buf.subarray(0, this.bytePos);
  }
}

function fixedResiduals(samples, count, order, out) {
  let absSum = 0;
  if (order === 0) {
    for (let i = 0; i < count; i++) {
      const r = samples[i];
      out[i] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 1) {
    for (let i = 1; i < count; i++) {
      const r = samples[i] - samples[i - 1];
      out[i - 1] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 2) {
    for (let i = 2; i < count; i++) {
      const r = samples[i] - 2 * samples[i - 1] + samples[i - 2];
      out[i - 2] = r;
      absSum += r < 0 ? -r : r;
    }
  } else if (order === 3) {
    for (let i = 3; i < count; i++) {
      const r = samples[i] - 3 * samples[i - 1] + 3 * samples[i - 2] - samples[i - 3];
      out[i - 3] = r;
      absSum += r < 0 ? -r : r;
    }
  } else {
    for (let i = 4; i < count; i++) {
      const r = samples[i] - 4 * samples[i - 1] + 6 * samples[i - 2] - 4 * samples[i - 3] + samples[i - 4];
      out[i - 4] = r;
      absSum += r < 0 ? -r : r;
    }
  }
  return absSum;
}

function writeFlacSubframe(bw, samples, count, bitDepth, resScratch) {
  // 1. CONSTANT 子帧（静音或恒定直流，极致压缩到数字节）
  const first = samples[0];
  let allSame = true;
  for (let i = 1; i < count; i++) {
    if (samples[i] !== first) { allSame = false; break; }
  }
  if (allSame) {
    bw.writeBits(0, 8); // 0 + 000000 (CONSTANT) + 0
    bw.writeSigned(first, bitDepth);
    return;
  }

  // 2. 选择最优 FIXED 线性预测阶数（0..4）
  let bestOrder = 0;
  let bestAbsSum = Infinity;
  const maxOrder = Math.min(4, count - 1);
  for (let order = 0; order <= maxOrder; order++) {
    const absSum = fixedResiduals(samples, count, order, resScratch);
    if (absSum < bestAbsSum) {
      bestAbsSum = absSum;
      bestOrder = order;
    }
  }
  fixedResiduals(samples, count, bestOrder, resScratch);

  // 分区阶数：块长为 2 的幂时用 16 分区（pOrder=4），尾块退化到 1 分区（pOrder=0）
  let pOrder = 0;
  if (count >= 256 && (count & (count - 1)) === 0) {
    pOrder = 4;
    while (pOrder > 0 && (count >> pOrder) <= bestOrder) pOrder--;
  }
  const numParts = 1 << pOrder;
  const partSamples = count >> pOrder;

  // 估算每个分区的最佳 Rice 参数 k 并判断是否需要 RICE2（5-bit k，支持 24-bit 大残差）
  const partK = new Uint8Array(numParts);
  let needRice2 = false;
  let estBits = 8 + bestOrder * bitDepth + 6;
  let maxQuotient = 0;
  let rIdx = 0;
  for (let p = 0; p < numParts; p++) {
    const n = p === 0 ? partSamples - bestOrder : partSamples;
    let partAbs = 0;
    let partMaxU = 0;
    for (let i = 0; i < n; i++) {
      const r = resScratch[rIdx + i];
      const u = r >= 0 ? r * 2 : (-r) * 2 - 1;
      partAbs += u;
      if (u > partMaxU) partMaxU = u;
    }
    const meanU = n > 0 ? partAbs / n : 0;
    let k = meanU > 1 ? Math.floor(Math.log2(meanU)) : 0;
    // 限制最大商 <= 1024，避免单样本极端尖峰产生超长一元码
    while (k < 29 && Math.floor(partMaxU / (2 ** k)) > 1024) k++;
    if (k > 14) needRice2 = true;
    partK[p] = k;
    const div = 2 ** k;
    let qSum = 0;
    for (let i = 0; i < n; i++) {
      const r = resScratch[rIdx + i];
      const u = r >= 0 ? r * 2 : (-r) * 2 - 1;
      const q = Math.floor(u / div);
      qSum += q;
      if (q > maxQuotient) maxQuotient = q;
    }
    estBits += (needRice2 ? 5 : 4) + qSum + n * (1 + k);
    rIdx += n;
  }

  const verbatimBits = 8 + count * bitDepth;
  if (estBits >= verbatimBits || maxQuotient > 4096) {
    // 退回 VERBATIM：保证永远不比原始 PCM 大
    bw.writeBits(0x02, 8);
    for (let i = 0; i < count; i++) bw.writeSigned(samples[i], bitDepth);
    return;
  }

  // 写入 FIXED 子帧头 + 预热样本 + Rice 残差
  bw.writeBits(((8 + bestOrder) << 1), 8); // 0 + (001000..001100) + 0
  for (let i = 0; i < bestOrder; i++) bw.writeSigned(samples[i], bitDepth);
  bw.writeBits(needRice2 ? 1 : 0, 2);
  bw.writeBits(pOrder, 4);
  const kBits = needRice2 ? 5 : 4;
  rIdx = 0;
  for (let p = 0; p < numParts; p++) {
    const n = p === 0 ? partSamples - bestOrder : partSamples;
    const k = partK[p];
    bw.writeBits(k, kBits);
    const div = 2 ** k;
    for (let i = 0; i < n; i++) {
      const r = resScratch[rIdx + i];
      const u = r >= 0 ? r * 2 : (-r) * 2 - 1;
      const q = Math.floor(u / div);
      const rem = u - q * div;
      bw.writeUnary(q);
      if (k > 0) bw.writeBits(rem, k);
    }
    rIdx += n;
  }
}

/** RFC 9639 标准真压缩无损 FLAC 编码（Fixed 0–4 阶预测 + 分区 Rice 编码 + STREAMINFO MD5）。 */
export function encodeFlac(buffer, { bitDepth = 16, dither = true } = {}) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const rate = buffer.sampleRate;
  const blockSize = 4096;
  const bytesPerSample = bitDepth / 8;
  const maxVal = bitDepth === 24 ? 8388607 : 32767;
  const minVal = bitDepth === 24 ? -8388608 : -32768;

  const chunks = [];
  let totalBytes = 42;
  const headerOut = new Uint8Array(42);
  let hOff = 0;
  const pushH = (...values) => { headerOut.set(values, hOff); hOff += values.length; };
  const pushUintH = (value, bytes) => { for (let i = bytes - 1; i >= 0; i--) pushH((value >>> (8 * i)) & 0xff); };

  // fLaC + STREAMINFO（34 字节；min/max frame size 与 MD5 在编完所有帧后回填）
  pushH(0x66, 0x4c, 0x61, 0x43);
  pushH(0x80, 0x00, 0x00, 0x22);
  pushUintH(blockSize, 2);
  pushUintH(blockSize, 2);
  pushUintH(0, 3); pushUintH(0, 3);
  const packedBits = `${rate.toString(2).padStart(20, '0')}${(channels - 1).toString(2).padStart(3, '0')}${(bitDepth - 1).toString(2).padStart(5, '0')}${frames.toString(2).padStart(36, '0')}`;
  for (let i = 0; i < 8; i++) pushH(parseInt(packedBits.slice(i * 8, i * 8 + 8), 2));
  for (let i = 0; i < 16; i++) pushH(0);

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  const random = makeRandom(31);
  const ditherAmplitude = dither ? 1 : 0;
  const md5 = new StreamingMd5();
  const blockSamples = Array.from({ length: channels }, () => new Int32Array(blockSize));
  const resScratch = new Float64Array(blockSize);
  const pcmChunk = new Uint8Array(blockSize * channels * bytesPerSample);
  let frameNumber = 0;
  let minFrameSize = 0xffffff;
  let maxFrameSize = 0;

  // RFC 9639 §9.1.2: 0x9=44.1k, 0xa=48k, 0xb=96k, 0x0=从 STREAMINFO 读取（88.2/176.4/192k）
  const rateCode = rate === 44100 ? 0x9
    : rate === 48000 ? 0xa
    : rate === 96000 ? 0xb
    : 0x0;
  const channelCode = channels === 2 ? 0x1 : 0x0;
  const depthCode = bitDepth === 24 ? 0x6 : 0x4;

  for (let start = 0; start < frames; start += blockSize) {
    const count = Math.min(blockSize, frames - start);
    let pcmOff = 0;
    for (let i = 0; i < count; i++) {
      for (let ch = 0; ch < channels; ch++) {
        const sample = Math.max(-1, Math.min(1, channelData[ch][start + i]));
        const quantized = Math.round(Math.max(minVal, Math.min(maxVal, sample * maxVal + ditherSample(random, ditherAmplitude))));
        blockSamples[ch][i] = quantized;
        pcmChunk[pcmOff++] = quantized & 0xff;
        pcmChunk[pcmOff++] = (quantized >> 8) & 0xff;
        if (bitDepth === 24) pcmChunk[pcmOff++] = (quantized >> 16) & 0xff;
      }
    }
    md5.update(pcmChunk, pcmOff);

    const bw = new BitWriter(count * channels * bytesPerSample + 64);
    const frameHeader = [0xff, 0xf8, (0x07 << 4) | rateCode, (channelCode << 4) | (depthCode << 1), ...flacFrameNumber(frameNumber), ((count - 1) >> 8) & 0xff, (count - 1) & 0xff];
    frameHeader.push(crc8(frameHeader));
    for (let i = 0; i < frameHeader.length; i++) bw.writeByte(frameHeader[i]);

    for (let ch = 0; ch < channels; ch++) {
      writeFlacSubframe(bw, blockSamples[ch], count, bitDepth, resScratch);
    }
    bw.alignToByte();
    const frameBody = bw.toUint8Array();
    const checksum = crc16(frameBody, frameBody.length);
    const frameOut = new Uint8Array(frameBody.length + 2);
    frameOut.set(frameBody);
    frameOut[frameBody.length] = (checksum >> 8) & 0xff;
    frameOut[frameBody.length + 1] = checksum & 0xff;

    if (frameOut.length < minFrameSize) minFrameSize = frameOut.length;
    if (frameOut.length > maxFrameSize) maxFrameSize = frameOut.length;
    chunks.push(frameOut);
    totalBytes += frameOut.length;
    frameNumber++;
  }

  // 回填 min/max frame size 与 MD5 摘要到 STREAMINFO
  if (frames > 0) {
    headerOut[12] = (minFrameSize >> 16) & 0xff;
    headerOut[13] = (minFrameSize >> 8) & 0xff;
    headerOut[14] = minFrameSize & 0xff;
    headerOut[15] = (maxFrameSize >> 16) & 0xff;
    headerOut[16] = (maxFrameSize >> 8) & 0xff;
    headerOut[17] = maxFrameSize & 0xff;
  }
  headerOut.set(md5.digest(), 26);

  const out = new Uint8Array(totalBytes);
  out.set(headerOut, 0);
  let offset = 42;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** 内置零 FFmpeg 依赖的纯 JS LAME MP3 编码器（支持单/立体声 128–320 kbps，全平台开箱即用）。 */
export function encodeMp3(buffer, { audioBitrate = 320, dither = true } = {}) {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels || 1));
  const rate = buffer.sampleRate || 44100;
  const validBitrates = [96, 112, 128, 160, 192, 224, 256, 320];
  const reqKbps = Number(audioBitrate) || 320;
  const kbps = validBitrates.reduce((best, b) => Math.abs(b - reqKbps) < Math.abs(best - reqKbps) ? b : best, 320);
  const encoder = new Mp3Encoder(channels, rate, kbps);
  const frames = buffer.length;
  const leftSrc = buffer.getChannelData(0);
  const rightSrc = channels > 1 ? buffer.getChannelData(1) : null;
  const random = makeRandom(131);
  const ditherAmplitude = dither ? 1 : 0;

  const blockSize = 1152;
  const leftBuf = new Int16Array(blockSize);
  const rightBuf = channels > 1 ? new Int16Array(blockSize) : null;
  const parts = [];
  let total = 0;

  for (let start = 0; start < frames; start += blockSize) {
    const count = Math.min(blockSize, frames - start);
    for (let i = 0; i < count; i++) {
      const l = Math.max(-1, Math.min(1, leftSrc[start + i]));
      leftBuf[i] = Math.round(Math.max(-32768, Math.min(32767, l * 32767 + ditherSample(random, ditherAmplitude))));
      if (rightBuf && rightSrc) {
        const r = Math.max(-1, Math.min(1, rightSrc[start + i]));
        rightBuf[i] = Math.round(Math.max(-32768, Math.min(32767, r * 32767 + ditherSample(random, ditherAmplitude))));
      }
    }
    const lSlice = count === blockSize ? leftBuf : leftBuf.subarray(0, count);
    const rSlice = rightBuf ? (count === blockSize ? rightBuf : rightBuf.subarray(0, count)) : undefined;
    const mp3buf = channels > 1 ? encoder.encodeBuffer(lSlice, rSlice) : encoder.encodeBuffer(lSlice);
    if (mp3buf && mp3buf.length > 0) {
      const copy = new Uint8Array(mp3buf.length);
      copy.set(mp3buf);
      parts.push(copy);
      total += copy.length;
    }
  }
  const flush = encoder.flush();
  if (flush && flush.length > 0) {
    const copy = new Uint8Array(flush.length);
    copy.set(flush);
    parts.push(copy);
    total += copy.length;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function encodeExport(buffer, options = {}) {
  const format = options.format || 'wav';
  if (format === 'wav') return { bytes: encodeWav(buffer, options), mime: 'audio/wav', ext: 'wav' };
  if (format === 'flac') return { bytes: encodeFlac(buffer, options), mime: 'audio/flac', ext: 'flac' };
  if (format === 'mp3') return { bytes: encodeMp3(buffer, options), mime: 'audio/mpeg', ext: 'mp3' };
  if (format === 'dsf') return { bytes: encodeDsf(buffer), mime: 'audio/x-dsf', ext: 'dsf' };
  if (format === 'm4a') throw new Error('M4A 需要桌面端系统 AAC 编码器转码，请在桌面窗口里导出。');
  throw new Error('不支持的导出格式。');
}

// —— True Peak：8 倍过采样检测采样间峰值，并按目标电平限幅 ——

const TP_FACTOR = 8;
const TP_HALF = 12;

function sinc(x) {
  if (Math.abs(x) < 1e-9) return 1;
  const value = Math.PI * x;
  return Math.sin(value) / value;
}

const phaseFilters = Array.from({length: TP_FACTOR - 1}, (_, index) => {
  const fraction = (index + 1) / TP_FACTOR;
  return Float64Array.from({length: 2 * TP_HALF}, (_, i) => {
    const distance = fraction - (i - TP_HALF + 1);
    return sinc(distance) * (.5 + .5 * Math.cos(Math.PI * distance / TP_HALF));
  });
});
function interpolateAt(data, center, filter) {
  const start = center - TP_HALF + 1;
  const from = Math.max(0, -start), to = Math.min(filter.length, data.length - start);
  let sum = 0;
  for (let i = from; i < to; i++) sum += data[start + i] * filter[i];
  return sum;
}

/** 返回 dBTP（真峰值）。 */
export function truePeakDb(buffer) {
  let peak = 0;
  const filters = buffer.sampleRate >= 176400 ? [phaseFilters[3]] : phaseFilters;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) {
      peak = Math.max(peak, Math.abs(data[i]));
      for (const filter of filters) {
        peak = Math.max(peak, Math.abs(interpolateAt(data, i, filter)));
      }
    }
  }
  return peak > 1e-9 ? 20 * Math.log10(peak) : -120;
}

/**
 * 把真峰值压到目标 dBTP 以下（整体缩放，不做动态限幅）。
 * 留 0.6 dB 安全余量：插值测量与 ffmpeg 的 ebur128 相比约有这个量级的偏差。
 */
export function limitTruePeak(buffer, targetDb = -1) {
  const current = truePeakDb(buffer);
  const safeTarget = targetDb - 0.6;
  if (current <= safeTarget) return { gain: 1, from: current, to: current };
  const gain = 10 ** ((safeTarget - current) / 20);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
  return { gain, from: current, to: current + 20 * Math.log10(gain) };
}

/** 按时间范围裁剪（秒）。用于“只导出某个小节区间”。 */
export function sliceBuffer(buffer, startSec, endSec) {
  const rate = buffer.sampleRate;
  const from = Math.max(0, Math.min(buffer.duration, startSec));
  const to = Math.max(from, Math.min(buffer.duration, endSec));
  const frames = Math.max(1, Math.round((to - from) * rate));
  const output = new AudioBuffer({ numberOfChannels: buffer.numberOfChannels, length: frames, sampleRate: rate });
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const source = buffer.getChannelData(channel);
    const target = output.getChannelData(channel);
    const offset = Math.round(from * rate);
    for (let i = 0; i < frames; i++) target[i] = source[offset + i] || 0;
  }
  return output;
}
