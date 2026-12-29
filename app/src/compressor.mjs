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
      { name: 'gateRelease', defaultValue: 0.12, minValue: 0.01, maxValue: 1, automationRate: 'k-rate' },
      { name: 'sidechainOn', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'sidechainGain', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }
    ];
  }
  constructor() {
    super();
    this.gainDb = 0;
    this.reductionDb = 0;
    this.gateGain = 1;
    this.disposed = false;
    this.port.onmessage = (event) => {
      if (event?.data?.dispose) this.disposed = true;
    };
  }
  process(inputs, outputs, parameters) {
    if (this.disposed) return false;
    // 每若干块把当前增益衰减回传给主线程，用于 GR 表
    if (this.__blocks === undefined) this.__blocks = 0;
    if (++this.__blocks % 8 === 0) this.port.postMessage({ reductionDb: this.reductionDb });
    const input = inputs[0];
    const sidechain = inputs[1];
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
    const useSidechain = (parameters.sidechainOn?.[0] || 0) > 0.5 && sidechain && sidechain.length > 0 && sidechain[0]?.length >= length;
    const scGain = Math.max(0.25, Math.min(4, parameters.sidechainGain?.[0] ?? 1));
    const scChannels = useSidechain ? sidechain.length : 0;
    for (let i = 0; i < length; i++) {
      let mainPeak = 0;
      for (let c = 0; c < channels; c++) {
        const value = input[c][i];
        const magnitude = value < 0 ? -value : value;
        if (magnitude > mainPeak) mainPeak = magnitude;
      }
      let detPeak = mainPeak;
      if (useSidechain) {
        detPeak = 0;
        for (let c = 0; c < scChannels; c++) {
          const v = sidechain[c][i] * scGain;
          const mag = v < 0 ? -v : v;
          if (mag > detPeak) detPeak = mag;
        }
      }
      const mainDb = 20 * Math.log10(mainPeak > 1e-7 ? mainPeak : 1e-7);
      const detDb = 20 * Math.log10(detPeak > 1e-7 ? detPeak : 1e-7);
      const gateTarget = !gateOn || mainDb >= gateThreshold ? 1 : 0;
      const gateCoef = gateTarget > this.gateGain ? gateAttackCoef : gateReleaseCoef;
      this.gateGain = gateCoef * this.gateGain + (1 - gateCoef) * gateTarget;
      const over = detDb - threshold;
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
      const outChannels = output.length;
      for (let c = 0; c < outChannels; c++) {
        const src = input[c < channels ? c : 0];
        if (src) output[c][i] = src[i] * gain;
      }
    }
    return true;
  }
}
registerProcessor('museline-compressor', MuselineCompressorProcessor);
`;

const state = new WeakMap();
const pending = new WeakMap();

/** 在给定 AudioContext／OfflineAudioContext 上注册 worklet（每个上下文仅加载一次，并发调用共享同一 Promise）。 */
export async function ensureCompressorWorklet(ctx) {
  const cached = state.get(ctx);
  if (cached !== undefined) return cached;
  const inflight = pending.get(ctx);
  if (inflight) return inflight;
  if (!ctx.audioWorklet?.addModule || typeof Blob !== 'function') {
    state.set(ctx, false);
    return false;
  }
  const task = (async () => {
    const url = URL.createObjectURL(new Blob([WORKLET_SOURCE], { type: 'application/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
      state.set(ctx, true);
      return true;
    } catch {
      if (state.get(ctx) !== true) state.set(ctx, false);
      return state.get(ctx) === true;
    } finally {
      try { URL.revokeObjectURL(url); } catch {}
      pending.delete(ctx);
    }
  })();
  pending.set(ctx, task);
  return task;
}

/**
 * 建立轨道压缩器。可用 worklet 时用自研实现；
 * 否则退回内置节点（行为不同，调用方应记录 compressorMode 以便如实报告）。
 */
export function createTrackCompressor(ctx, mix, options = {}) {
  const { gate = null } = options;
  const attack = Number.isFinite(options.attack) ? options.attack : (Number.isFinite(mix?.compAttack) ? mix.compAttack : 0.008);
  const release = Number.isFinite(options.release) ? options.release : (Number.isFinite(mix?.compRelease) ? mix.compRelease : 0.18);
  const knee = Number.isFinite(options.knee) ? options.knee : (Number.isFinite(mix?.compKnee) ? mix.compKnee : 6);
  if (state.get(ctx) === true) {
    const node = new AudioWorkletNode(ctx, 'museline-compressor', {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      channelCount: 2,
      channelCountMode: 'explicit',
      channelInterpretation: 'speakers',
      outputChannelCount: [2],
      parameterData: {
        threshold: mix.compThreshold,
        ratio: mix.compRatio,
        attack,
        release,
        knee,
        gateOn: gate?.on ? 1 : 0,
        gateThreshold: gate?.threshold ?? -55,
        gateRelease: gate?.release ?? 0.12,
        sidechainOn: mix?.sidechainSourceId ? 1 : 0,
        sidechainGain: Number.isFinite(mix?.sidechainGain) ? Math.max(0.25, Math.min(4, mix.sidechainGain)) : 1
      }
    });
    return {
      node,
      mode: 'worklet',
      supportsSidechain: true,
      setMix(next) {
        node.parameters.get('threshold').value = next.compThreshold;
        node.parameters.get('ratio').value = next.compRatio;
        if (Number.isFinite(next.compAttack)) node.parameters.get('attack').value = Math.max(0.0005, Math.min(0.5, next.compAttack));
        if (Number.isFinite(next.compRelease)) node.parameters.get('release').value = Math.max(0.005, Math.min(2, next.compRelease));
        if (Number.isFinite(next.compKnee)) node.parameters.get('knee').value = Math.max(0, Math.min(24, next.compKnee));
        node.parameters.get('sidechainOn').value = next.sidechainSourceId ? 1 : 0;
        if (Number.isFinite(next.sidechainGain)) node.parameters.get('sidechainGain').value = Math.max(0.25, Math.min(4, next.sidechainGain));
      },
      setSidechain(enabled, gain = 1) {
        node.parameters.get('sidechainOn').value = enabled ? 1 : 0;
        node.parameters.get('sidechainGain').value = Math.max(0.25, Math.min(4, Number(gain) || 1));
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
  node.knee.value = Math.max(0, Math.min(40, Number.isFinite(knee) ? knee : 6));
  node.ratio.value = mix.compRatio;
  node.attack.value = Math.max(0.0005, Math.min(1, Number.isFinite(attack) ? attack : 0.008));
  node.release.value = Math.max(0.005, Math.min(1, Number.isFinite(release) ? release : 0.18));
  return {
    node,
    mode: 'dynamics-compressor',
    setMix(next) {
      node.threshold.value = next.compThreshold;
      node.ratio.value = next.compRatio;
      if (Number.isFinite(next.compAttack)) node.attack.value = Math.max(0.0005, Math.min(1, next.compAttack));
      if (Number.isFinite(next.compRelease)) node.release.value = Math.max(0.005, Math.min(1, next.compRelease));
      if (Number.isFinite(next.compKnee)) node.knee.value = Math.max(0, Math.min(40, next.compKnee));
    }
  };
}
