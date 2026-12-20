// HARMONIA 语音识别端到端实机验证脚本（macOS）
// 使用系统 say 合成真实中文语音 → 转为 16kHz 单声道 WAV → 通过 HarmoniaSpeech.app 转写并校验结果。
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const exec = promisify(execFile);
const speechApp = process.argv[2] || '/Applications/Harmonia.app/Contents/Resources/HarmoniaSpeech.app';
const phrase = process.argv[3] || '帮我写一段钢琴旋律';

const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'harmonia-voice-e2e-'));
const aiff = path.join(tmpDir, 'phrase.aiff');
const wav = path.join(tmpDir, 'phrase.wav');
const outJson = path.join(tmpDir, 'out.json');

try {
  console.log('[1/4] 检查 HarmoniaSpeech.app:', speechApp);
  await fs.access(path.join(speechApp, 'Contents', 'MacOS', 'harmonia-speech'));
  const plist = await fs.readFile(path.join(speechApp, 'Contents', 'Info.plist'), 'utf8');
  if (!plist.includes('NSSpeechRecognitionUsageDescription')) {
    throw new Error('HarmoniaSpeech.app Info.plist 缺少 NSSpeechRecognitionUsageDescription');
  }
  console.log('      OK: Info.plist 包含 NSSpeechRecognitionUsageDescription');

  console.log(`[2/4] 合成测试语音: "${phrase}"`);
  await exec('/usr/bin/say', ['-v', 'Tingting', '-o', aiff, phrase]);
  await exec('/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', aiff, wav]);

  console.log('[3/4] 调用 HarmoniaSpeech.app 执行识别...');
  await exec('/usr/bin/open', ['-W', '-n', '-g', speechApp, '--args', wav, 'zh-CN', outJson], { timeout: 35000 });

  console.log('[4/4] 解析识别结果...');
  const raw = await fs.readFile(outJson, 'utf8');
  const result = JSON.parse(raw);
  console.log('      RESULT:', result);
  if (!result.ok) {
    if (result.code === 'ERR_AUTH') {
      console.error('BLOCKED_BY_PERMISSION: 请在 macOS「系统设置 → 隐私与安全性 → 语音识别」中允许 HarmoniaSpeech 后重试。');
      process.exit(3);
    }
    throw new Error(`识别失败: ${result.code} ${result.error}`);
  }
  console.log('PASS: 语音识别端到端链路正常（无 TCC SIGABRT 崩溃）');
} finally {
  await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
}
