// 生成音频轨对齐测试素材：0.5s 静音 + 0.5s 1kHz 正弦 + 0.2s 静音（44.1kHz 单声道）。
import fs from 'node:fs';
import path from 'node:path';

const RATE = 44100;
const segments = [[0, 0.5, 0], [0.5, 0.5, 1000], [1.0, 0.2, 0]];
const total = Math.round(segments.reduce((sum, [, seconds]) => sum + seconds, 0) * RATE);
const samples = new Float32Array(total);
let offset = 0;
for (const [start, seconds, frequency] of segments) {
  const length = Math.round(seconds * RATE);
  for (let i = 0; i < length; i++) {
    samples[offset + i] = frequency ? 0.5 * Math.sin((2 * Math.PI * frequency * i) / RATE) : 0;
  }
  offset += length;
}

const out = Buffer.alloc(44 + total * 2);
out.write('RIFF', 0, 'latin1');
out.writeUInt32LE(36 + total * 2, 4);
out.write('WAVE', 8, 'latin1');
out.write('fmt ', 12, 'latin1');
out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
out.write('data', 36, 'latin1'); out.writeUInt32LE(total * 2, 40);
for (let i = 0; i < total; i++) out.writeInt16LE(Math.round(samples[i] * 32767), 44 + i * 2);

const target = path.resolve(import.meta.dirname, '../test/assets/alignment.wav');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out);
console.log('已生成', target, `${(total / RATE).toFixed(2)} 秒`);
