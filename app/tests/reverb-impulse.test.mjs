import assert from 'node:assert/strict';
import test from 'node:test';
import { buildImpulseResponse, buildSpaceImpulse, createReverbBus, reverbModelParams, REVERB_SIZES } from '../src/reverb.mjs';
import { normalizeReverb } from '../src/mix.mjs';

const context = {
  sampleRate: 44100,
  createBuffer(channels, length) {
    const samples = Array.from({ length: channels }, () => new Float32Array(length));
    return { length, getChannelData: index => samples[index] };
  }
};

test('门限混响淡出到截止点后保持静音，包括立体声和各尺寸', () => {
  const { sampleRate } = context;
  for (const { id } of REVERB_SIZES) {
    const options = reverbModelParams('gate', id);
    const impulse = buildImpulseResponse(context, options);
    const uncut = buildImpulseResponse(context, { ...options, gate: 0 });
    const cutoff = Math.round(impulse.length * (1 - options.gate * 0.55));
    const predelay = Math.round(options.predelay * sampleRate);
    const fadeSamples = Math.min(cutoff, Math.round(sampleRate * 0.06));
    const midFade = cutoff + predelay - Math.round(fadeSamples / 2);

    for (const channel of [0, 1]) {
      const wet = impulse.getChannelData(channel);
      const dry = uncut.getChannelData(channel);
      assert.equal(wet[cutoff + predelay - fadeSamples], dry[cutoff + predelay - fadeSamples]);
      assert.ok(Math.abs(wet[midFade] - dry[midFade] * 0.5) < 1e-5);
      assert.ok(wet.subarray(cutoff + predelay).every(sample => sample === 0));
    }
  }
});

test('房间与大厅按尺寸推迟早反射，保留稳定的尾声和旧卷积路径', () => {
  const firstReflection = (model, size) => {
    const options = reverbModelParams(model, size);
    const data = buildSpaceImpulse(context, options).getChannelData(0);
    assert.ok(data.every(value => Number.isFinite(value) && Math.abs(value) < 1));
    assert.ok(data.slice(Math.round(data.length / 2)).some(value => Math.abs(value) > 1e-5));
    return data.findIndex(value => value !== 0) / context.sampleRate - options.predelay;
  };
  for (const model of ['room', 'hall']) {
    assert.ok(firstReflection(model, 'large') > firstReflection(model, 'small'));
  }
  assert.ok(firstReflection('hall', 'medium') > firstReflection('room', 'medium'));
  const routingContext = {
    ...context,
    createGain: () => ({ gain: {}, connect() {} }),
    createConvolver: () => ({ connect() {} })
  };
  const preset = reverbModelParams('room', 'medium');
  const { reflectionModel, ...legacy } = preset;
  assert.equal(reflectionModel, 'image');
  assert.equal(createReverbBus(routingContext, {}, normalizeReverb(preset)).algorithmic, 'image-source');
  assert.equal(createReverbBus(routingContext, {}, normalizeReverb(legacy)).algorithmic, undefined);
});

test('新选板式走延迟网络（非卷积），旧工程的板式仍用卷积', () => {
  const node = () => ({ connect() {}, disconnect() {} });
  let delayCount = 0;
  let convolverCount = 0;
  const routingContext = {
    ...context,
    createGain: () => ({ ...node(), gain: {} }),
    createDelay: () => { delayCount += 1; return { ...node(), delayTime: {} }; },
    createBiquadFilter: () => ({ ...node(), frequency: {}, Q: {} }),
    createChannelMerger: node,
    createConvolver: () => { convolverCount += 1; return node(); }
  };
  const preset = reverbModelParams('plate', 'medium');
  const { plateModel, ...legacy } = preset;
  assert.equal(plateModel, 'fdn');
  const plate = createReverbBus(routingContext, node(), normalizeReverb(preset));
  assert.equal(plate.algorithmic, 'plate-fdn');
  // 3 级扩散全通 + 10 条阻尼梳状 + 预延迟，至少 8 条延迟线
  assert.ok(delayCount >= 8, `延迟线条数 ${delayCount}`);
  assert.equal(convolverCount, 0);
  plate.dispose();
  assert.equal(createReverbBus(routingContext, node(), normalizeReverb(legacy)).algorithmic, undefined);
  assert.equal(convolverCount, 1);
});
