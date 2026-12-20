// 采样工作站核心逻辑测试。
import test from 'node:test';
import assert from 'node:assert';
import {
  normalizeSlices, gridSlices, autoSlices, sliceForNote, noteForSlice,
  classifyDrumName, assignPads, arrangeSlices, seededRandom, resolveSamplerHit, samplerSampleIds
} from '../src/sampler.mjs';

function clickTrack() {
  // 4 个瞬态：0.1 / 0.4 / 0.7 / 1.0 秒
  const rate = 22050;
  const samples = new Float32Array(rate * 1.4);
  for (const at of [0.1, 0.4, 0.7, 1.0]) {
    const start = Math.round(at * rate);
    for (let i = 0; i < 400; i++) samples[start + i] = 0.8 * Math.exp(-i / 90);
  }
  return { samples, rate };
}

test('切片整理：排序、去重、不重叠、丢弃过短片段', () => {
  const slices = normalizeSlices([0.5, 0, 0.5, 0.501, 1], 1);
  // 0.5→0.501 只有 1ms，短于最小切片长度会被丢弃
  assert.equal(slices.length, 2);
  for (let i = 1; i < slices.length; i++) assert.ok(slices[i].start >= slices[i - 1].end - 1e-9);
  assert.equal(slices.at(-1).end, 1);
  assert.ok(slices.every((slice) => slice.id));
});

test('按网格切片遵循拍点', () => {
  const slices = gridSlices(2, 120, 1); // 2 秒 = 4 拍，每拍一片
  assert.equal(slices.length, 4);
  assert.ok(Math.abs(slices[1].start - 0.5) < 1e-6);
});

test('瞬态自动切片能落在起音附近', () => {
  const { samples, rate } = clickTrack();
  const slices = autoSlices(samples, rate, { sensitivity: 0.6, minLength: 0.05 });
  assert.ok(slices.length >= 3, `只切出 ${slices.length} 片`);
  const starts = slices.map((slice) => slice.start);
  for (const target of [0.1, 0.4, 0.7, 1.0]) {
    assert.ok(starts.some((value) => Math.abs(value - target) < 0.06), `缺少 ${target}s 附近的切片`);
  }
});

test('切片映射：音符只决定用哪一片', () => {
  const slices = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(noteForSlice(0, 60), 60);
  assert.equal(sliceForNote(61, 60, slices)?.index, 1);
  assert.equal(sliceForNote(60, 60, slices)?.slice.id, 'a');
  assert.equal(sliceForNote(59, 60, slices), null);
  assert.equal(sliceForNote(99, 60, slices), null);
});

test('触发键不改变音高，调音才改变', () => {
  const samples = new Map([['k', { buffer: {}, duration: 1 }]]);
  const track = { kind: 'sampler', sampler: { mode: 'slice', sampleId: 'k', baseNote: 60, tune: 0, slices: [{ id: 's1', start: 0, end: 1 }] } };
  const hit60 = resolveSamplerHit(track, 60, samples);
  const hit72 = resolveSamplerHit(track, 72, samples);
  assert.equal(hit60.rate, 1);
  assert.equal(hit72, null, '超出切片数量的键不发声');
  const tuned = resolveSamplerHit({ ...track, sampler: { ...track.sampler, tune: 12 } }, 60, samples);
  assert.ok(Math.abs(tuned.rate - 2) < 1e-9);
});

test('旋律模式按根音移调', () => {
  const samples = new Map([['m', { buffer: {}, duration: 2 }]]);
  const track = { kind: 'sampler', sampler: { mode: 'melodic', sampleId: 'm', rootKey: 60, tune: 0 } };
  assert.ok(Math.abs(resolveSamplerHit(track, 72, samples).rate - 2) < 1e-9);
  assert.ok(Math.abs(resolveSamplerHit(track, 48, samples).rate - 0.5) < 1e-9);
});

test('鼓垫：触发音与调音分开', () => {
  const samples = new Map([['d', { buffer: {}, duration: 1 }]]);
  const track = { kind: 'sampler', sampler: { mode: 'drum', sampleId: '', pads: [{ id: 'p', sampleId: 'd', note: 36, tune: 7, volume: 0.5, pan: -0.2, start: 0, end: 1, fadeIn: 0, fadeOut: 0.01, choke: 'hat' }] } };
  const hit = resolveSamplerHit(track, 36, samples);
  assert.ok(Math.abs(hit.rate - 2 ** (7 / 12)) < 1e-9, '调音改变播放速率');
  assert.equal(hit.choke, 'hat');
  assert.equal(resolveSamplerHit(track, 37, samples), null, '未分配的键不发声');
});

test('鼓文件识别与自动分配', () => {
  assert.equal(classifyDrumName('Kick_01'), 'kick');
  assert.equal(classifyDrumName('snare-top.wav'), 'snare');
  assert.equal(classifyDrumName('hat_open_2'), 'hatOpen');
  assert.equal(classifyDrumName('closed-hat'), 'hatClosed');
  assert.equal(classifyDrumName('random-thing'), null);
  const pads = assignPads([
    { id: '1', name: 'Kick' }, { id: '2', name: 'Snare' }, { id: '3', name: 'unknown-a' }, { id: '4', name: 'unknown-b' }
  ]);
  assert.equal(pads.length, 4);
  assert.equal(new Set(pads.map((pad) => pad.note)).size, 4, '鼓垫触发音不重复');
  assert.equal(pads.find((pad) => pad.sampleId === '1').note, 36);
  assert.equal(pads.find((pad) => pad.sampleId === '2').note, 38);
});

test('随机重排可复现，且不同种子结果不同', () => {
  const slices = Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, start: i * 0.5, end: i * 0.5 + 0.5 }));
  const a = arrangeSlices(slices, { mode: 'shuffle', seed: 42 });
  const b = arrangeSlices(slices, { mode: 'shuffle', seed: 42 });
  const c = arrangeSlices(slices, { mode: 'shuffle', seed: 43 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const original = arrangeSlices(slices, { mode: 'original', seed: 7 });
  assert.deepEqual(original.map((note) => note.note), Array.from({ length: 8 }, (_, i) => 60 + i));
  assert.equal(seededRandom(1)(), seededRandom(1)(), '同种子首个随机数一致');
});

test('统计工程里用到的采样', () => {
  const project = {
    tracks: [
      { kind: 'sampler', sampler: { sampleId: 'aaa', pads: [] } },
      { kind: 'sampler', sampler: { sampleId: '', pads: [{ sampleId: 'bbb' }, { sampleId: 'ccc' }] } },
      { kind: 'midi' }
    ]
  };
  assert.deepEqual(samplerSampleIds(project).sort(), ['aaa', 'bbb', 'ccc']);
});


import {
  snapZeroCrossing, equalSlices, splitSliceAt, trimSlicesToRange,
  EDM_CHOP_STYLES, generateEdmChopPattern
} from '../src/sampler.mjs';

test('Pro Sampler：零交叉吸附、等分/刀片分割、选区裁切与单片独立参数', () => {
  const sr = 22050;
  const wave = new Float32Array(sr);
  for (let i = 0; i < sr; i++) wave[i] = Math.sin((2 * Math.PI * 220 * i) / sr);
  const snapped = snapZeroCrossing(wave, sr, 0.251);
  assert.ok(Math.abs(snapped - 0.251) <= 0.009);

  const eq8 = equalSlices(4.0, 8, { trimStart: 0.5, trimEnd: 3.5 });
  assert.equal(eq8.length, 8);
  assert.ok(Math.abs(eq8[0].start - 0.5) < 1e-5);
  assert.ok(Math.abs(eq8.at(-1).end - 3.5) < 1e-5);

  const split = splitSliceAt(eq8, 1.0, 4.0);
  assert.equal(split.length, 9);

  const trimmed = trimSlicesToRange(split, 1.0, 2.5, 4.0);
  assert.ok(trimmed.every((s) => s.start >= 1.0 - 1e-6 && s.end <= 2.5 + 1e-6));

  // 单片独立音高/增益/声像/倒放 + 滤波器正确传递给播放引擎
  const samples = new Map([['k', { buffer: { duration: 4 }, duration: 4 }]]);
  const track = {
    kind: 'sampler',
    sampler: {
      mode: 'slice',
      sampleId: 'k',
      baseNote: 60,
      tune: 2,
      filterCutoff: 3200,
      filterQ: 2.5,
      slices: [{ id: 's0', start: 0.5, end: 1.0, gain: 1.25, pitch: 5, pan: -0.4, reverse: true, choke: 'cut' }]
    }
  };
  const hit = resolveSamplerHit(track, 60, samples);
  assert.ok(Math.abs(hit.rate - 2 ** (7 / 12)) < 1e-9);
  assert.equal(hit.gain, 1.25);
  assert.equal(hit.pan, -0.4);
  assert.equal(hit.reverse, true);
  assert.equal(hit.filterCutoff, 3200);
  assert.equal(hit.choke, 'cut');
});

test('Pro Sampler：6 种电音随机切片/Glitch 重排生成器可复现且在合法小节范围内', () => {
  const slices = equalSlices(4.0, 8);
  assert.equal(EDM_CHOP_STYLES.length, 6);
  for (const st of EDM_CHOP_STYLES) {
    const a = generateEdmChopPattern(slices, { baseNote: 60, style: st.id, bars: 2, seed: 77, glitchAmount: 0.45 });
    const b = generateEdmChopPattern(slices, { baseNote: 60, style: st.id, bars: 2, seed: 77, glitchAmount: 0.45 });
    assert.deepEqual(a, b, `style ${st.id} should be deterministic by seed`);
    assert.ok(a.length >= 10, `style ${st.id} should generate rich EDM chops`);
    assert.ok(a.every((n) => n.start >= 0 && n.start + n.duration <= 8.01 && n.pitch >= 60 && n.pitch < 68));
  }
});
