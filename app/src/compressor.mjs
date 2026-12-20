// 自研压缩器（AudioWorklet）。
//
// 为什么不用内置 DynamicsCompressorNode：Blink 的实现带自动补偿增益，
// 实测阈值越低、压缩比越高，输出反而越响（阈值 -24 dB + 压缩比 20 时
// 峰值是未压缩的 3.5 倍）。这对混音台是错误行为，因此自己做增益衰减，
// 不做任何自动补偿。

const WORKLET_SOURCE = `
class MuselineCompressorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -18, minValue: -60, maxValue: 0, automationRate: 'k-rate' },
      { name: 'ratio', defaultValue: 2.5, minValue: 1, maxValue: 20, automationRate: 'k-rate' },
      { name: 'attack', defaultValue: 0.008, minValue: 0.001, maxValue: 0.5, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 0.18, minValue: 0.01, maxValue: 2, automationRate: 'k-rate' },
      { name: 'knee', defaultValue: 6, minValue: 0, maxValue: 24, automationRate: 'k-rate' },
      { name: 'gateOn', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gateThreshold', defaultValue: -55, minValue: -80, maxValue: -10, automationRate: 'k-rate' },
      { name: 'gateRelease', defaultValue: 0.12, minValue: 0.01, maxValue: 1, automationRate: 'k-rate' }
    ];
  }
  constructor() {
    super();
    this.gainDb = 0;
    this.reductionDb = 0;
    this.gateGain = 1;
  }
  process(inputs, outputs, parameters) {
    // 每若干块把当前增益衰减回传给主线程，用于 GR 表
    if (this.__blocks === undefined) this.__blocks = 0;
    if (++this.__blocks % 8 === 0) this.port.postMessage({ reductionDb: this.reductionDb });
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output || output.length === 0) return true;
    const threshold = parameters.threshold[0];
    const ratio = Math.max(1, parameters.ratio[0]);
    const knee = Math.max(0, parameters.knee[0]);
    const attackCoef = Math.exp(-1 / (Math.max(0.0005, parameters.attack[0]) * sampleRate));
    const releaseCoef = Math.exp(-1 / (Math.max(0.005, parameters.release[0]) * sampleRate));
    const channels = input.length;
    const length = input[0].length;
    const slope = 1 - 1 / ratio;

    const gateOn = parameters.gateOn[0] > 0.5;
    const gateThreshold = parameters.gateThreshold[0];
    const gateReleaseCoef = Math.exp(-1 / (Math.max(0.005, parameters.gateRelease[0]) * sampleRate));
    const gateAttackCoef = Math.exp(-1 / (0.003 * sampleRate));
    for (let i = 0; i < length; i++) {
      let peak = 0;
      for (let c = 0; c < channels; c++) {
        const value = input[c][i];
        const magnitude = value < 0 ? -value : value;
        if (magnitude > peak) peak = magnitude;
      }
      const levelDb = 20 * Math.log10(peak > 1e-7 ? peak : 1e-7);
      const gateTarget = !gateOn || levelDb >= gateThreshold ? 1 : 0;
      const gateCoef = gateTarget > this.gateGain ? gateAttackCoef : gateReleaseCoef;
      this.gateGain = gateCoef * this.gateGain + (1 - gateCoef) * gateTarget;
      const over = levelDb - threshold;
      let targetReduction = 0;
      if (knee > 0 && over > -knee / 2 && over < knee / 2) {
        const shifted = over + knee / 2;
        targetReduction = (slope * shifted * shifted) / (2 * knee);
      } else if (over >= knee / 2) {
        targetReduction = slope * over;
      }
      const coefficient = targetReduction > this.reductionDb ? attackCoef : releaseCoef;
      this.reductionDb = coefficient * this.reductionDb + (1 - coefficient) * targetReduction;
      const gain = Math.pow(10, -this.reductionDb / 20) * this.gateGain;
      for (let c = 0; c < channels; c++) output[c][i] = input[c][i] * gain;
    }
    return true;
  }
}
registerProcessor('museline-compressor', MuselineCompressorProcessor);
`;

const state = new WeakMap();

/** 在给定 AudioContext／OfflineAudioContext 上注册 worklet（每个上下文一次）。 */
export async function ensureCompressorWorklet(ctx) {
  const cached = state.get(ctx);
  if (cached !== undefined) return cached;
  if (!ctx.audioWorklet?.addModule || typeof Blob !== 'function') {
    state.set(ctx, false);
    return false;
  }
  try {
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    state.set(ctx, true);
    return true;
  } catch (error) {
    state.set(ctx, false);
    return false;
  }
}

/**
 * 建立轨道压缩器。可用 worklet 时用自研实现；
 * 否则退回内置节点（行为不同，调用方应记录 compressorMode 以便如实报告）。
 */
export function createTrackCompressor(ctx, mix, { attack = 0.008, release = 0.18, knee = 6, gate = null } = {}) {
  if (state.get(ctx) === true) {
    const node = new AudioWorkletNode(ctx, 'museline-compressor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      parameterData: {
        threshold: mix.compThreshold,
        ratio: mix.compRatio,
        attack,
        release,
        knee,
        gateOn: gate?.on ? 1 : 0,
        gateThreshold: gate?.threshold ?? -55,
        gateRelease: gate?.release ?? 0.12
      }
    });
    return {
      node,
      mode: 'worklet',
      setMix(next) {
        node.parameters.get('threshold').value = next.compThreshold;
        node.parameters.get('ratio').value = next.compRatio;
      },
      setGate(nextGate) {
        node.parameters.get('gateOn').value = nextGate?.on ? 1 : 0;
        node.parameters.get('gateThreshold').value = nextGate?.threshold ?? -55;
        node.parameters.get('gateRelease').value = nextGate?.release ?? 0.12;
      }
    };
  }
  const node = ctx.createDynamicsCompressor();
  node.threshold.value = mix.compThreshold;
  node.knee.value = 6;
  node.ratio.value = mix.compRatio;
  node.attack.value = attack;
  node.release.value = release;
  return {
    node,
    mode: 'dynamics-compressor',
    setMix(next) {
      node.threshold.value = next.compThreshold;
      node.ratio.value = next.compRatio;
    }
  };
}
