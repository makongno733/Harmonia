// SF2 解析与音色解析的自动测试。
// 使用随包分发的 museline-core.sf2；文件缺失时跳过相关断言，避免在纯源码环境误报。

import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { parseSoundFont, resolveVoice, resolveVoices, findPreset, timecentsToSeconds, centibelsToGain, centsToFrequency } from '../src/sf2/parse.mjs';

const fontPath = path.resolve(import.meta.dirname, '../assets/soundfonts/museline-core.sf2');
const available = fs.existsSync(fontPath);
const font = available ? parseSoundFont(fs.readFileSync(fontPath)) : null;

test('音色库文件存在并可有意义地解析', { skip: !available && '缺少 museline-core.sf2' }, () => {
  assert.ok(font.presets.length >= 4, '至少包含钢琴、贝斯、弦乐、铺底');
  assert.ok(font.samples.length >= 100);
  assert.ok(font.pcmLength > 1_000_000);
  assert.match(font.name, /SoundFont/);
  for (const preset of font.presets) {
    assert.ok(preset.program >= 0 && preset.program <= 127);
    assert.ok(preset.zones.length > 0, `${preset.name} 没有 zone`);
  }
});

test('钢琴音色解析出立体声采样对与循环', { skip: !available && '缺少音色库' }, () => {
  const preset = findPreset(font, 0, 0);
  assert.ok(preset, '找不到钢琴音色');
  const voices = resolveVoices(font, preset, 60, 100);
  assert.ok(voices.length >= 2, '钢琴应当是立体声或分层，至少两个 voice');
  const pans = voices.map((voice) => voice.pan);
  assert.ok(pans.some((pan) => pan <= -0.5) && pans.some((pan) => pan >= 0.5), '应有左右声道');
  for (const voice of voices) {
    assert.ok(voice.sampleEnd > voice.sampleStart, '采样区间有效');
    assert.ok(voice.loopEnd >= voice.loopStart);
    assert.ok(Number.isFinite(voice.cents));
    assert.ok(voice.sample.rate >= 8000);
  }
});

test('力度分层会切换采样或降低电平', { skip: !available && '缺少音色库' }, () => {
  const preset = findPreset(font, 0, 0);
  const soft = resolveVoices(font, preset, 60, 20)[0];
  const loud = resolveVoices(font, preset, 60, 120)[0];
  assert.ok(soft && loud);
  const changed = soft.sampleIndex !== loud.sampleIndex || soft.attenuationCb !== loud.attenuationCb;
  assert.ok(changed, '力度应当影响使用的采样或衰减');
});

test('鼓组走 bank 128', { skip: !available && '缺少音色库' }, () => {
  const preset = findPreset(font, 128, 0);
  assert.ok(preset, '找不到标准鼓组');
  const kick = resolveVoice(font, preset, 36, 110);
  const hat = resolveVoice(font, preset, 42, 64);
  assert.ok(kick && hat);
  assert.notStrictEqual(kick.sampleIndex, hat.sampleIndex, '底鼓与踩镲应是不同采样');
});

test('未覆盖的音高返回 null 而不是抛错', { skip: !available && '缺少音色库' }, () => {
  const preset = findPreset(font, 0, 0);
  assert.equal(resolveVoice(font, null, 60, 100), null);
  assert.deepEqual(resolveVoices(font, preset, 200, 100), []);
});

test('时间与增益换算遵循 SF2 定义', () => {
  assert.equal(timecentsToSeconds(0), 1);
  assert.equal(timecentsToSeconds(-1200), 0.5);
  assert.ok(Math.abs(centibelsToGain(0) - 1) < 1e-9);
  assert.ok(Math.abs(centibelsToGain(200) - 0.1) < 1e-9, '200 cB = 20 dB 衰减');
  assert.ok(Math.abs(centsToFrequency(13500) - 19912) < 60, '13500 cents 约 20 kHz');
});

test('全部 128 个 GM 预设按原 program 解析到有声采样', { skip: !available }, () => {
  const programs = font.presets.filter(preset => preset.bank === 0);
  assert.deepEqual(programs.map(preset => preset.program), Array.from({ length: 128 }, (_, index) => index));
  for (const preset of programs) {
    assert.ok([48, 60, 72].some(key => resolveVoices(font, preset, key, 100).some(voice => {
      const pcm = font.decodePcm(voice.sampleStart, Math.min(voice.sampleEnd - voice.sampleStart, 16384));
      return pcm.some(sample => Math.abs(sample) > 0.0001);
    })), `program ${preset.program} 没有读到有效采样`);
  }
});
