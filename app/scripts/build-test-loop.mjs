// 生成采样工作站测试素材：4 段 220Hz 短音，每段 0.2s，间隔 0.05s。
// 用于验证切片、映射与“触发键不改音高、调音才改”。
import fs from 'node:fs';
import path from 'node:path';

const RATE = 44100;
const bursts = 4;
const toneSeconds = 0.2;
const gapSeconds = 0.05;
const total = Math.round((toneSeconds + gapSeconds) * bursts * RATE);
const samples = new Float32Array(total);
for (let b = 0; b < bursts; b++) {
  const start = Math.round(b * (toneSeconds + gapSeconds) * RATE);
  for (let i = 0; i < Math.round(toneSeconds * RATE); i++) {
    const envelope = Math.min(1, i / 300) * Math.min(1, (toneSeconds * RATE - i) / 600);
    samples[start + i] = 0.6 * envelope * Math.sin((2 * Math.PI * 220 * i) / RATE);
  }
}
const out = Buffer.alloc(44 + total * 2);
out.write('RIFF', 0, 'latin1');
out.writeUInt32LE(36 + total * 2, 4);
out.write('WAVE', 8, 'latin1');
out.write('fmt ', 12, 'latin1');
out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
out.write('data', 36, 'latin1'); out.writeUInt32LE(total * 2, 40);
for (let i = 0; i < total; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);

const target = path.resolve(import.meta.dirname, '../test/assets/sliced-tone.wav');
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, out);
console.log('已生成', target, (total / RATE).toFixed(2) + ' 秒');
