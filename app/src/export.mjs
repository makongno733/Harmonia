import { AAC_SAMPLE_RATES, DSD_BASE_RATE, DSD64_RATE, PCM_SAMPLE_RATES } from './audio-rates.mjs';
import { encodeDsf } from './export-dsf.mjs';

// 导出编码：WAV（16/24/32-bit float，含抖动）、MP3（FFmpeg libmp3lame 128–320 kbps）、FLAC（无损）、M4A/AAC、DSD64。
// 编码器接收 Web Audio 的 AudioBuffer；采样率、声道与归一化在渲染阶段决定。

export const EXPORT_FORMATS = Object.freeze({
  wav: { name: 'WAV', desc: '无损母带 PCM', depths: [16, 24, 'float32'], defaultDepth: 24, sampleRates: PCM_SAMPLE_RATES },
  mp3: { name: 'MP3', desc: '通用发行有损', depths: [24], defaultDepth: 24, sampleRates: [44100, 48000], bitrates: [128, 192, 256, 320], defaultBitrate: 320 },
  flac: { name: 'FLAC', desc: '无损压缩归档', depths: [16, 24], defaultDepth: 24, sampleRates: PCM_SAMPLE_RATES },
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

// —— FLAC（verbatim 子帧，无损但体积接近 WAV） ——

function flacFrameNumber(frameNumber) {
  if (frameNumber < 0x80) return [frameNumber];
  if (frameNumber < 0x800) return [0xc0 | (frameNumber >> 6), 0x80 | (frameNumber & 0x3f)];
  if (frameNumber < 0x10000) return [0xe0 | (frameNumber >> 12), 0x80 | ((frameNumber >> 6) & 0x3f), 0x80 | (frameNumber & 0x3f)];
  return [0xf0 | (frameNumber >> 18), 0x80 | ((frameNumber >> 12) & 0x3f), 0x80 | ((frameNumber >> 6) & 0x3f), 0x80 | (frameNumber & 0x3f)];
}
function crc8(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** 最小可用的 FLAC 编码：STREAMINFO + verbatim 子帧。无损、体积略大于 WAV。 */
export function encodeFlac(buffer, { bitDepth = 16, dither = true } = {}) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const rate = buffer.sampleRate;
  const blockSize = 4096;
  const bytesPerSample = bitDepth / 8;
  const out = new Uint8Array(42 + frames * channels * bytesPerSample + Math.ceil(frames / blockSize) * (16 + channels));
  let offset = 0;
  const push = (...values) => { out.set(values, offset); offset += values.length; };
  const pushUint = (value, bytes) => { for (let i = bytes - 1; i >= 0; i--) push((value >>> (8 * i)) & 0xff); };

  // fLaC + STREAMINFO（34 字节）
  push(0x66, 0x4c, 0x61, 0x43);
  push(0x80, 0x00, 0x00, 0x22);
  pushUint(blockSize, 2);
  pushUint(blockSize, 2);
  pushUint(0, 3); pushUint(0, 3); // min/max frame size 未知
  // 采样率(20) + 声道-1(3) + 位深-1(5) + 总采样数(36) = 64 bit = 8 字节
  const packedBits = `${rate.toString(2).padStart(20, '0')}${(channels - 1).toString(2).padStart(3, '0')}${(bitDepth - 1).toString(2).padStart(5, '0')}${frames.toString(2).padStart(36, '0')}`;
  for (let i = 0; i < 8; i++) push(parseInt(packedBits.slice(i * 8, i * 8 + 8), 2));
  for (let i = 0; i < 16; i++) push(0); // MD5 未计算

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  const random = makeRandom(31);
  const ditherAmplitude = dither ? 1 : 0;
  let frameNumber = 0;

  for (let start = 0; start < frames; start += blockSize) {
    const count = Math.min(blockSize, frames - start);
    const frame = [];
    const pushFrame = (...values) => frame.push(...values);

    // —— 帧头（CRC-8 覆盖从同步码到块大小补充字节） ——
    const header = [];
    const pushHeader = (...values) => header.push(...values);
    pushHeader(0xff, 0xf8);
    // 0111 = 16 位块大小（count-1），因为块大小 4096 超出 8 位能表示的范围
    const blockCode = 0x07;
    const rateCode = rate === 44100 ? 0x9 : rate === 48000 ? 0xa : rate === 96000 ? 0xc : 0x0;
    pushHeader((blockCode << 4) | rateCode);
    const channelCode = channels === 2 ? 0x1 : 0x0;
    const depthCode = bitDepth === 24 ? 0x6 : 0x4;
    pushHeader((channelCode << 4) | (depthCode << 1));
    pushHeader(...flacFrameNumber(frameNumber));
    pushHeader(((count - 1) >> 8) & 0xff, (count - 1) & 0xff);
    pushHeader(crc8(header)); // 帧头 CRC-8，缺了它解码器会拒绝整个帧
    pushFrame(...header);

    // —— 子帧（verbatim） ——
    for (let channel = 0; channel < channels; channel++) {
      pushFrame(0x02);
      for (let i = 0; i < count; i++) {
        const sample = Math.max(-1, Math.min(1, channelData[channel][start + i]));
        if (bitDepth === 24) {
          const value = Math.round(Math.max(-8388608, Math.min(8388607, sample * 8388607 + ditherSample(random, ditherAmplitude)))) & 0xffffff;
          pushFrame((value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff);
        } else {
          const value = Math.round(Math.max(-32768, Math.min(32767, sample * 32767 + ditherSample(random, ditherAmplitude)))) & 0xffff;
          pushFrame((value >> 8) & 0xff, value & 0xff);
        }
      }
    }

    // —— 帧尾 CRC-16（覆盖帧头 + 子帧） ——
    const checksum = crc16(frame);
    pushFrame((checksum >> 8) & 0xff, checksum & 0xff);
    out.set(frame, offset);
    offset += frame.length;
    frameNumber++;
  }
  return out.subarray(0, offset);
}

/** MP3：桌面端通过 FFmpeg (libmp3lame) 无损母带转码，纯浏览器离线编码不直接执行。 */
export function encodeMp3() {
  throw new Error('MP3 需要桌面端编码器（FFmpeg/LAME）转码，请在桌面应用中通过后台导出完成。');
}

export function encodeExport(buffer, options = {}) {
  const format = options.format || 'wav';
  if (format === 'wav') return { bytes: encodeWav(buffer, options), mime: 'audio/wav', ext: 'wav' };
  if (format === 'flac') return { bytes: encodeFlac(buffer, options), mime: 'audio/flac', ext: 'flac' };
  if (format === 'dsf') return { bytes: encodeDsf(buffer), mime: 'audio/x-dsf', ext: 'dsf' };
  if (format === 'mp3') throw new Error('MP3 需要桌面端编码器（FFmpeg/LAME）转码，只能在桌面窗口里导出。');
  if (format === 'm4a') throw new Error('M4A 需要系统编码器转码，只能在桌面窗口里导出。');
  throw new Error('不支持的导出格式。');
}

// —— True Peak：4 倍过采样检测采样间峰值，并按目标电平限幅 ——

// 4 倍过采样：窗函数 sinc（Hann 窗，16 抽头），用于检测采样间峰值
const TP_FACTOR = 8;   // 8 倍过采样，减小采样间峰值的低估
const TP_HALF = 12;    // 24 抽头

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
 * 留 0.3 dB 安全余量：插值测量与 ffmpeg 的 ebur128 相比约有这个量级的偏差。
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
