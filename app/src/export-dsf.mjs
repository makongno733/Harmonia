import { DSD_BASE_RATE, DSD64_RATE } from './audio-rates.mjs';

const BLOCK_BYTES = 4096;
const HEADER_BYTES = 92;
const UPSAMPLE = DSD64_RATE / DSD_BASE_RATE;

/** DSF, raw DSD64. The source is the app's high-rate PCM mix. */
export function encodeDsf(buffer) {
  const channels = buffer.numberOfChannels;
  if (buffer.sampleRate !== DSD_BASE_RATE || (channels !== 1 && channels !== 2)) {
    throw new Error('DSD64 编码需要 176.4 kHz 的单声道或立体声混音。');
  }
  const samples = buffer.length * UPSAMPLE;
  const bytesPerChannel = Math.ceil(samples / 8);
  const blocks = Math.ceil(bytesPerChannel / BLOCK_BYTES);
  const payloadBytes = blocks * BLOCK_BYTES * channels;
  const bytes = new Uint8Array(HEADER_BYTES + payloadBytes);
  const view = new DataView(bytes.buffer);
  const tag = (at, name) => { for (let i = 0; i < name.length; i++) bytes[at + i] = name.charCodeAt(i); };
  const u32 = (at, value) => view.setUint32(at, value, true);
  const u64 = (at, value) => view.setBigUint64(at, BigInt(value), true);
  tag(0, 'DSD '); u64(4, 28); u64(12, bytes.length);
  tag(28, 'fmt '); u64(32, 52);
  u32(40, 1); u32(48, channels); u32(52, channels);
  u32(56, DSD64_RATE); u32(60, 1); u64(64, samples); u32(72, BLOCK_BYTES);
  tag(80, 'data'); u64(84, payloadBytes + 12);
  bytes.fill(0x69, HEADER_BYTES);

  for (let channel = 0; channel < channels; channel++) {
    const pcm = buffer.getChannelData(channel);
    let e1 = 0, e2 = 0;
    for (let block = 0, byte = 0; block < blocks; block++) {
      const base = HEADER_BYTES + (block * channels + channel) * BLOCK_BYTES;
      const count = Math.min(BLOCK_BYTES, bytesPerChannel - byte);
      for (let i = 0; i < count; i++, byte++) {
        const frame = byte >> 1;
        const value = Math.max(-.5, Math.min(.5, pcm[frame] * .5));
        const next = Math.max(-.5, Math.min(.5, (pcm[frame + 1] ?? 0) * .5));
        const slope = (next - value) / UPSAMPLE;
        let input = (byte & 1) ? value + 8 * slope : value;
        let packed = 0;
        for (let bit = 0; bit < 8; bit++, input += slope) {
          // Second-order, damped error feedback with headroom for stable 1-bit quantization.
          const shaped = input + 1.74 * e1 - .75 * e2;
          const sign = shaped >= 0 ? 1 : -1;
          e2 = e1;
          e1 = shaped - sign;
          if (sign > 0) packed |= 1 << bit;
        }
        bytes[base + i] = packed;
      }
    }
  }
  return bytes;
}
