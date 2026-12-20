// 生成一个自制测试声库（共振峰合成的日语元音），用于验证 UTAU 声库渲染链路。
// 这是本项目自己合成的音频，不含任何第三方声库，可自由分发。
//
// 输出：app/test/soundbanks/vowel-demo/{a,i,u,e,o}.wav + oto.ini（Shift-JIS）

import fs from 'node:fs';
import path from 'node:path';

const RATE = 44100;
const F0 = 220; // 声库录音音高 A3 = 57
const DURATION = 0.5;

const VOWELS = {
  あ: { formants: [[800, 90, 1], [1200, 110, 0.5], [2500, 160, 0.25]] },
  い: { formants: [[300, 70, 1], [2300, 120, 0.45], [3000, 180, 0.2]] },
  う: { formants: [[350, 70, 1], [1250, 110, 0.4], [2400, 160, 0.2]] },
  え: { formants: [[500, 80, 1], [1800, 110, 0.5], [2600, 170, 0.22]] },
  お: { formants: [[500, 80, 1], [900, 100, 0.5], [2400, 160, 0.2]] }
};

// 源-滤波器模型：谐波串 × 三个共振峰的加权
function synthesiseVowel(vowel) {
  const length = Math.round(DURATION * RATE);
  const data = new Float32Array(length);
  const harmonics = [];
  for (let h = 1; h * F0 < 6000; h++) {
    const frequency = h * F0;
    let gain = 0;
    for (const [center, bandwidth, amplitude] of vowel.formants) {
      gain += amplitude / (1 + ((frequency - center) / bandwidth) ** 2);
    }
    // 声门脉冲的谱包络大致按 1/h 衰减
    harmonics.push({ frequency, amplitude: gain / h });
  }
  const totalAmplitude = harmonics.reduce((sum, item) => sum + item.amplitude, 0) || 1;
  for (let i = 0; i < length; i++) {
    const t = i / RATE;
    let value = 0;
    for (const harmonic of harmonics) {
      value += harmonic.amplitude * Math.sin(2 * Math.PI * harmonic.frequency * t);
    }
    // 轻微的音头与音尾，避免爆音
    const attack = Math.min(1, t / 0.012);
    const release = Math.min(1, (DURATION - t) / 0.05);
    data[i] = (value / totalAmplitude) * Math.min(attack, release);
  }
  return data;
}

function encodeWav(samples, rate) {
  const frames = samples.length;
  const out = Buffer.alloc(44 + frames * 2);
  out.write('RIFF', 0, 'latin1');
  out.writeUInt32LE(36 + frames * 2, 4);
  out.write('WAVE', 8, 'latin1');
  out.write('fmt ', 12, 'latin1');
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36, 'latin1');
  out.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    out.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return out;
}

const target = path.resolve(import.meta.dirname, '../test/soundbanks/vowel-demo');
fs.mkdirSync(target, { recursive: true });

const ROMAJI = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o' };
const otoLines = [];
for (const [kana, vowel] of Object.entries(VOWELS)) {
  const file = `${ROMAJI[kana]}.wav`;
  fs.writeFileSync(path.join(target, file), encodeWav(synthesiseVowel(vowel), RATE));
  // filename=alias,offset,consonant,cutoff,preutterance,overlap（毫秒）
  otoLines.push(`${file}=${kana},0,0,0,20,8`);
  otoLines.push(`${file}=${ROMAJI[kana]},0,0,0,20,8`);
}

// Node 的 Buffer 不支持 shift_jis 编码；这里只需要给用到的假名做最小映射，
// 以便生成真正的 Shift-JIS 文件来测试解析器（真实 Teto 声库也是 Shift-JIS）。
const SJIS = { あ: [0x82, 0xa0], い: [0x82, 0xa2], う: [0x82, 0xa4], え: [0x82, 0xa6], お: [0x82, 0xa8] };
function encodeShiftJis(text) {
  const bytes = [];
  for (const character of text) {
    const mapped = SJIS[character];
    if (mapped) bytes.push(...mapped);
    else if (character.charCodeAt(0) < 128) bytes.push(character.charCodeAt(0));
    else throw new Error('测试声库只支持 あいうえお 与 ASCII：' + character);
  }
  return Buffer.from(bytes);
}
fs.writeFileSync(path.join(target, 'oto.ini'), encodeShiftJis(otoLines.join('\r\n')));
console.log(`已生成测试声库：${target}`);
console.log(`  5 个元音采样，录音音高 A3 (${F0} Hz)，oto.ini 为 Shift-JIS`);
