import assert from 'node:assert/strict';
import test from 'node:test';
import { requestRecordingInput } from '../src/recording-input.mjs';

test('切换录音输入时使用指定设备，选回系统默认时省略设备 ID', async () => {
  const calls = [];
  const devices = { async getUserMedia(options) { calls.push(options); return {}; } };
  await requestRecordingInput(devices, 'built-in');
  await requestRecordingInput(devices, 'usb-interface');
  await requestRecordingInput(devices, '');
  assert.deepEqual(calls.map(options => options.audio.deviceId), [
    { exact: 'built-in' }, { exact: 'usb-interface' }, undefined
  ]);
  assert.ok(calls.every(({ video, audio }) => video === false && audio.autoGainControl === false));
});

test('设备已拔出时报告获取失败，避免在后台换用另一支麦克风', async () => {
  let attempts = 0;
  const devices = {
    async getUserMedia() {
      attempts++;
      throw new DOMException('Device unplugged', 'OverconstrainedError');
    }
  };
  await assert.rejects(requestRecordingInput(devices, 'usb-interface'), { name: 'OverconstrainedError' });
  assert.equal(attempts, 1);
});
