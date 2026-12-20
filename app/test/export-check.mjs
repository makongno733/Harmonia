// 多格式导出验证：不同采样率/位深渲染后编码，检查文件头与可解码性。
import { demoProject } from '../src/model.mjs';
import { renderProjectBuffer } from '../src/audio.mjs';
import { encodeWav, encodeFlac, normalizeBuffer } from '../src/export.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

function header(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    magic: String.fromCharCode(...bytes.slice(0, 4)),
    audioFormat: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    bitDepth: view.getUint16(34, true),
    bytes: bytes.length
  };
}

function peakOf(buffer) {
  let peak = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
  }
  return +peak.toFixed(4);
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const project = demoProject();
  project.bars = 1;
  const out = {};

  const rendered = await renderProjectBuffer(project, { bank, sampleRate: 48000, channels: 2 });
  out.rendered = { sampleRate: rendered.sampleRate, channels: rendered.numberOfChannels, seconds: +(rendered.duration).toFixed(2), peak: peakOf(rendered) };

  out.wav16 = header(encodeWav(rendered, { bitDepth: 16 }));
  out.wav24 = header(encodeWav(rendered, { bitDepth: 24, dither: true }));
  out.wav32 = header(encodeWav(rendered, { bitDepth: 'float32' }));

  const flac16 = encodeFlac(rendered, { bitDepth: 16 });
  out.flac16 = { magic: String.fromCharCode(...flac16.slice(0, 4)), bytes: flac16.length };

  // 归一化：峰值应被拉到 -1 dB 附近
  const normalized = await renderProjectBuffer(project, { bank, sampleRate: 44100, channels: 2 });
  const before = peakOf(normalized);
  const result = normalizeBuffer(normalized, -1);
  out.normalize = { before, after: peakOf(normalized), gain: +result.gain.toFixed(2) };

  // 单声道渲染
  const mono = await renderProjectBuffer(project, { bank, sampleRate: 44100, channels: 1 });
  out.mono = { channels: mono.numberOfChannels, frames: mono.length };

  out.wavFiles = { 'export16.wav': encodeWav(rendered, { bitDepth: 16 }), 'export24.wav': encodeWav(rendered, { bitDepth: 24 }), 'export32.wav': encodeWav(rendered, { bitDepth: 'float32' }), 'export16.flac': flac16 };
  return out;
}
