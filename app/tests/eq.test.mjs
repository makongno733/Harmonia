// 参数均衡器：频段归一化、频响曲线与预设。
import test from 'node:test';
import assert from 'node:assert';
import { normalizeBands, curvePoints, responseAt, xToFrequency, frequencyToX, presetBands, EQ_PRESETS, makeBand, EQ_TYPES } from '../src/eq.mjs';

test('频段归一化：类型、范围与数量', () => {
  const bands = normalizeBands([
    { type: 'bell', freq: 999999, gain: 99, q: 0 },
    { type: 'bogus', freq: 1000, gain: 0, q: 1 },
    { type: 'lowcut', freq: 80, gain: 5, q: 0.7 }
  ]);
  assert.equal(bands.length, 3);
  assert.equal(bands[0].freq, 20000);
  assert.equal(bands[0].gain, 24);
  assert.equal(bands[0].q, 0.1);
  assert.equal(bands[1].type, 'bell', '未知类型退回峰值');
  assert.ok(bands.every((band) => band.id));
});

test('频率轴可逆', () => {
  for (const freq of [20, 100, 1000, 10000, 20000]) {
    assert.ok(Math.abs(xToFrequency(frequencyToX(freq)) - freq) < 0.5);
  }
});

test('峰值频段在中心频率提升、远处近似不变', () => {
  const bands = normalizeBands([{ type: 'bell', freq: 1000, gain: 12, q: 1 }]);
  const atCenter = 20 * Math.log10(responseAt(bands, 1000, 44100));
  assert.ok(atCenter > 10 && atCenter <= 12.5, `中心增益 ${atCenter}`);
  const far = 20 * Math.log10(responseAt(bands, 60, 44100));
  assert.ok(Math.abs(far) < 2, `远处 ${far}`);
});

test('低切衰减低频，旁路后不衰减', () => {
  const bands = normalizeBands([{ type: 'lowcut', freq: 500, q: 0.7 }]);
  const low = 20 * Math.log10(responseAt(bands, 60, 44100));
  assert.ok(low < -12, `60Hz 应明显衰减，得到 ${low}`);
  const bypassed = normalizeBands([{ type: 'lowcut', freq: 500, q: 0.7, enabled: false }]);
  assert.ok(Math.abs(20 * Math.log10(responseAt(bypassed, 60, 44100))) < 0.01);
});

test('曲线点覆盖整个频率范围且有对应 dB', () => {
  const points = curvePoints(normalizeBands([{ type: 'highshelf', freq: 4000, gain: 6, q: 0.7 }]), { points: 64 });
  assert.equal(points.length, 64);
  assert.ok(points[0].freq < 25 && points.at(-1).freq > 19000);
  assert.ok(points.every((point) => Number.isFinite(point.db)));
  assert.ok(points.at(-1).db > 3);
});

test('预设都是有效频段', () => {
  for (const id of Object.keys(EQ_PRESETS)) {
    const bands = presetBands(id);
    assert.ok(bands.length <= 8);
    for (const band of bands) assert.ok(EQ_TYPES[band.type], `${id} 含无效类型`);
  }
  assert.equal(presetBands('flat').length, 0);
  assert.ok(makeBand('bell').id);
});
