// 语音控制端到端契约测试：WAV 编码、静音拦截、音量归一化、转写回调与异常提示
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VoiceController } from '../src/voice-control.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('VoiceController 无桌面桥接时给出清晰提示', async () => {
  const vc = new VoiceController({ lang: 'zh-CN' });
  let errMsg = '';
  await vc.start({
    bridge: null,
    onError: (e) => { errMsg = e.message; }
  });
  assert.ok(errMsg.includes('桌面应用'));
  assert.equal(vc.active, false);
});

test('VoiceController 正确拦截静音录音', async () => {
  const vc = new VoiceController({ lang: 'zh-CN' });
  let errMsg = '';
  vc.active = true;
  vc._chunks = [new Float32Array(4096)]; // 全静音
  vc._ctx = { sampleRate: 48000, close() {} };
  vc._bridge = { transcribeVoice: async () => ({ ok: true, text: 'should not happen' }) };
  vc._callbacks = { onError: (e) => { errMsg = e.message; } };
  await vc.stopAndTranscribe();
  assert.ok(errMsg.includes('未检测到清晰人声'));
  assert.equal(vc.active, false);
});

test('VoiceController 将非静音 PCM 下采样归一化并编码为有效 16kHz 单声道 WAV 送入 IPC', async () => {
  const vc = new VoiceController({ lang: 'zh-CN' });
  let received = null;
  let finalText = '';
  const sampleRate = 48000;
  const buf = new Float32Array(sampleRate); // 1s 440Hz sine
  for (let i = 0; i < buf.length; i++) buf[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.15;

  vc.active = true;
  vc._chunks = [buf];
  vc._ctx = { sampleRate, close() {} };
  vc._bridge = {
    transcribeVoice: async (payload) => {
      received = payload;
      return { ok: true, text: '帮我写一段金属鼓', engine: 'macos-speech-app' };
    }
  };
  vc._callbacks = { onFinal: (t) => { finalText = t; } };
  await vc.stopAndTranscribe();

  assert.equal(finalText, '帮我写一段金属鼓');
  assert.equal(received.lang, 'zh-CN');
  assert.ok(received.wavBytes instanceof Uint8Array);
  const riff = String.fromCharCode(...received.wavBytes.slice(0, 4));
  const wave = String.fromCharCode(...received.wavBytes.slice(8, 12));
  assert.equal(riff, 'RIFF');
  assert.equal(wave, 'WAVE');
  const view = new DataView(received.wavBytes.buffer);
  assert.equal(view.getUint16(22, true), 1); // mono
  assert.equal(view.getUint32(24, true), 16000); // 16kHz
});

test('macOS 语音辅助脚本与打包配置包含 HarmoniaSpeech.app 的 TCC UsageDescription', () => {
  const swift = fs.readFileSync(path.join(APP_ROOT, 'electron', 'speech-macos.swift'), 'utf8');
  assert.ok(swift.includes('RunLoop.main.run'), 'speech-macos.swift 必须使用 RunLoop 避免主线程死锁');
  assert.ok(swift.includes('outJsonPath'), 'speech-macos.swift 应支持原子 JSON 输出文件');

  const pkgScript = fs.readFileSync(path.join(APP_ROOT, 'scripts', 'package.mjs'), 'utf8');
  assert.ok(pkgScript.includes('HarmoniaSpeech.app'), 'package.mjs 必须打包 HarmoniaSpeech.app');
  assert.ok(pkgScript.includes('NSSpeechRecognitionUsageDescription'), 'HarmoniaSpeech.app Info.plist 必须含 NSSpeechRecognitionUsageDescription');
});
