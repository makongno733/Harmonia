// 混音信号链：每轨 输入 → EQ（低架/峰值/高架）→ 压缩 → 音量 → 声像 → (干声 + 发送)
// → 混响返回 → 主总线（音量 + 限制器）→ 输出。
//
// 同一个 buildMixGraph 同时用于实时试听、WAV 导出与分轨导出，
// 因此三者的音色、电平和处理顺序完全一致，不会出现“导出跟试听不一样”。

import { createReverbBus } from './reverb.mjs';
import { createTrackCompressor } from './compressor.mjs';
import { normalizeBands } from './eq.mjs';
import { normalizePedals, GOODIZER_MODES } from './pedals.mjs';
import { createPostFxChain, effectiveGateForTrack } from './post-fx.mjs';
import { DRUM_PIECES, normalizeDrums } from './drums.mjs';

export const DEFAULT_TRACK_MIX = Object.freeze({
  eq: [],            // 参数均衡频段
  bypassEq: false,
  compThreshold: -18, // 压缩阈值 dB（-60..0）
  compRatio: 2.5,    // 压缩比（1..20）
  compAttack: 0.008, // 启动时间（秒）
  compRelease: 0.18, // 释放时间（秒）
  compKnee: 6,       // 拐点宽度 dB
  compMakeup: 0,     // 手动补偿增益 dB
  compMix: 1,        // 干湿比（1 = 全湿）
  send: 0,           // 混响发送量（0..1）
  stereoWidth: 1,    // 立体声宽度（0 = 单声道, 1 = 原声, 2 = 展宽）
  phaseInvert: false,// 极性反相 Ø
  sidechainSourceId: '', // 侧链触发源轨 ID（空串 = 自压缩）
  sidechainGain: 1   // 侧链检波灵敏度增益（0.25..4）
});

export const MIX_LIMITS = Object.freeze({
  compThreshold: [-60, 0], compRatio: [1, 20],
  compAttack: [0.0005, 0.5], compRelease: [0.01, 2], compKnee: [0, 24],
  compMakeup: [-12, 24], compMix: [0, 1], send: [0, 1], stereoWidth: [0, 2],
  sidechainGain: [0.25, 4]
});

function setSmoothParam(ctx, param, value) {
  if (!param) return;
  const isRealtime = typeof ctx?.startRendering !== 'function' && Number.isFinite(ctx?.currentTime) && typeof param.setTargetAtTime === 'function';
  if (isRealtime) {
    try {
      if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(ctx.currentTime);
      param.setTargetAtTime(value, ctx.currentTime, 0.012);
      return;
    } catch {}
  }
  param.value = value;
}

export const DEFAULT_REVERB = Object.freeze({ seconds: 2.2, decay: 2.4, damping: 0.3, predelay: 0.012, width: 1, level: 0.8 });

export function normalizeReverb(reverb) {
  const output = { ...DEFAULT_REVERB };
  if (!reverb || typeof reverb !== 'object') return output;
  const limits = { seconds: [0.2, 6], decay: [0.5, 8], damping: [0, 1], predelay: [0, 0.12], width: [0, 1], level: [0, 1.5], metallic: [0, 1], gate: [0, 1] };
  for (const [key, [min, max]] of Object.entries(limits)) {
    const value = Number(reverb[key]);
    if (Number.isFinite(value)) output[key] = Math.max(min, Math.min(max, value));
  }
  if (typeof reverb.model === 'string') output.model = reverb.model;
  if (typeof reverb.size === 'string') output.size = reverb.size;
  if (reverb.reflectionModel === 'image' && ['room','hall'].includes(output.model)) output.reflectionModel = 'image';
  if (reverb.plateModel === 'fdn' && output.model === 'plate') output.plateModel = 'fdn';
  return output;
}

export const DEFAULT_MASTER_GAIN = 0.8;

export function clampMixValue(key, value) {
  const limits = MIX_LIMITS[key];
  if (!limits || !Number.isFinite(value)) return DEFAULT_TRACK_MIX[key];
  return Math.max(limits[0], Math.min(limits[1], value));
}

/** 把工程里可能缺失或越界的混音字段整理成完整参数。 */
export function normalizeMix(mix) {
  const output = { ...DEFAULT_TRACK_MIX };
  if (!mix || typeof mix !== 'object') return output;
  for (const key of Object.keys(DEFAULT_TRACK_MIX)) {
    if (mix[key] !== undefined) output[key] = clampMixValue(key, Number(mix[key]));
  }
  output.bypassEq = mix.bypassEq === true;
  output.phaseInvert = mix.phaseInvert === true;
  output.sidechainSourceId = typeof mix.sidechainSourceId === 'string' ? mix.sidechainSourceId.trim() : '';
  if (mix.sidechainGain !== undefined) output.sidechainGain = clampMixValue('sidechainGain', Number(mix.sidechainGain));
  if (mix.stereoWidth !== undefined) output.stereoWidth = clampMixValue('stereoWidth', Number(mix.stereoWidth));
  if (Array.isArray(mix.eq)) {
    output.eq = normalizeBands(mix.eq);
  } else if (mix.lowGain !== undefined || mix.midGain !== undefined || mix.highGain !== undefined) {
    // 旧工程：三段固定 EQ → 参数频段，保持原来听到的响应
    const legacy = [];
    if (mix.lowGain) legacy.push({ type: 'lowshelf', freq: 220, gain: mix.lowGain, q: 0.7 });
    if (mix.midGain) legacy.push({ type: 'bell', freq: 1600, gain: mix.midGain, q: 0.9 });
    if (mix.highGain) legacy.push({ type: 'highshelf', freq: 6500, gain: mix.highGain, q: 0.7 });
    output.eq = normalizeBands(legacy);
  }
  return output;
}

// 参数均衡：固定 8 个双二阶槽位，按频段配置；不足的槽位置为中性。
const EQ_SLOTS = 8;

/**
 * 建立一条轨道通道。
 * @returns {{input:AudioNode, output:AudioNode, analyser:AnalyserNode, dispose:()=>void}}
 */
export function createChannel(ctx, track, { master, reverbInput, solo = false, includeMuted = false }) {
  let currentSolo = Boolean(solo);
  const mix = normalizeMix(track.mix);
  const input = ctx.createGain();
  input.gain.value = 1;
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  input.channelInterpretation = 'speakers';

  const eqNodes = [];
  for (let i = 0; i < EQ_SLOTS; i++) {
    const node = ctx.createBiquadFilter();
    node.type = 'peaking';
    node.frequency.value = 1000;
    node.Q.value = 1;
    node.gain.value = 0;
    eqNodes.push(node);
  }

  // 鼓组：按部件（底鼓/军鼓/通鼓/镲…）各建一条总线，单独音量、声像与三段 EQ，最后汇进轨道链。
  const drumBuses = new Map();
  if (track.instrument === 'drums' || track.kind === 'drums') {
    for (const piece of DRUM_PIECES) {
      const busGain = ctx.createGain();
      const busLow = ctx.createBiquadFilter(); busLow.type = 'lowshelf'; busLow.frequency.value = 110;
      const busMid = ctx.createBiquadFilter(); busMid.type = 'peaking'; busMid.frequency.value = 900; busMid.Q.value = 0.8;
      const busHigh = ctx.createBiquadFilter(); busHigh.type = 'highshelf'; busHigh.frequency.value = 4200;
      const busPan = ctx.createStereoPanner();
      busGain.connect(busLow); busLow.connect(busMid); busMid.connect(busHigh); busHigh.connect(busPan); busPan.connect(input);
      drumBuses.set(piece.id, { gain: busGain, pan: busPan, low: busLow, mid: busMid, high: busHigh });
    }
  }
  const applyDrums = (drums) => {
    if (!drumBuses.size) return;
    const normalized = normalizeDrums(drums);
    for (const [id, bus] of drumBuses) {
      const piece = normalized.pieces[id];
      bus.gain.gain.value = piece.gain;
      bus.pan.pan.value = piece.pan;
      bus.low.gain.value = piece.low;
      bus.mid.gain.value = piece.mid;
      bus.high.gain.value = piece.high;
    }
  };
  applyDrums(track.drums);

  const pedals = normalizePedals(track.pedals);
  const compressor = createTrackCompressor(ctx, mix, { attack: mix.compAttack, release: mix.compRelease, knee: mix.compKnee, gate: effectiveGateForTrack(pedals.gate, track.postFx) });
  const comp = compressor.node;
  const reduction = { value: 0 };
  if (comp.port) comp.port.onmessage = (event) => { if (Number.isFinite(event.data?.reductionDb)) reduction.value = event.data.reductionDb; };
  const makeup = ctx.createGain();
  makeup.gain.value = 10 ** ((mix.compMakeup || 0) / 20);
  const wet = ctx.createGain();
  const dry = ctx.createGain();
  wet.gain.value = Math.max(0, Math.min(1, mix.compMix ?? 1));
  dry.gain.value = 1 - wet.gain.value;
  const compMix = ctx.createGain();

  // 音箱级：过载波形 → 低频/中频/高频 → 箱体低通/高通 → 输出增益
  const shaper = ctx.createWaveShaper();
  shaper.oversample = '2x';
  const ampBass = ctx.createBiquadFilter(); ampBass.type = 'lowshelf'; ampBass.frequency.value = 120;
  const ampMid = ctx.createBiquadFilter(); ampMid.type = 'peaking'; ampMid.frequency.value = 800; ampMid.Q.value = 0.9;
  const ampTreble = ctx.createBiquadFilter(); ampTreble.type = 'highshelf'; ampTreble.frequency.value = 3500;
  const cabLow = ctx.createBiquadFilter(); cabLow.type = 'highpass'; cabLow.frequency.value = 20; cabLow.Q.value = 0.7;
  const cabHigh = ctx.createBiquadFilter(); cabHigh.type = 'lowpass'; cabHigh.frequency.value = 20000; cabHigh.Q.value = 0.7;
  const ampOut = ctx.createGain();
  // 固定软削波曲线；drive 通过前置增益把信号推入饱和区，这才是真正的“过载”。
  const ampPre = ctx.createGain();
  const driveCurve = (amount) => {
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = amount <= 0 ? x : Math.tanh(1.6 * x) / Math.tanh(1.6);
    }
    return curve;
  };

  // —— 调制类踏板：合唱 → 相位 → 颤音 → 延迟 ——
  // 每个都是干湿并联：旁通时干路直通、湿路静音，切换不重建节点。
  const chorusIn = ctx.createGain();
  const chorusOut = ctx.createGain();
  const chorusDry = ctx.createGain();
  const chorusWet = ctx.createGain();
  const chorusDelayA = ctx.createDelay(0.08);
  const chorusDelayB = ctx.createDelay(0.08);
  const chorusDepthA = ctx.createGain();
  const chorusDepthB = ctx.createGain();
  const chorusLfo = ctx.createOscillator();
  chorusLfo.type = 'sine';
  chorusDelayA.delayTime.value = 0.013;
  chorusDelayB.delayTime.value = 0.021;
  chorusLfo.connect(chorusDepthA).connect(chorusDelayA.delayTime);
  chorusLfo.connect(chorusDepthB).connect(chorusDelayB.delayTime);
  chorusIn.connect(chorusDry).connect(chorusOut);
  chorusIn.connect(chorusDelayA).connect(chorusWet);
  chorusIn.connect(chorusDelayB).connect(chorusWet);
  chorusWet.connect(chorusOut);
  chorusLfo.start();

  const phaserIn = ctx.createGain();
  const phaserOut = ctx.createGain();
  const phaserDry = ctx.createGain();
  const phaserWet = ctx.createGain();
  const phaserStages = [0, 1, 2, 3].map((index) => {
    const node = ctx.createBiquadFilter();
    node.type = 'allpass';
    node.frequency.value = 320 * (index + 1);
    node.Q.value = 0.7;
    return node;
  });
  const phaserLfo = ctx.createOscillator();
  phaserLfo.type = 'sine';
  const phaserDepth = ctx.createGain();
  phaserLfo.connect(phaserDepth);
  for (const stage of phaserStages) phaserDepth.connect(stage.frequency);
  phaserLfo.start();
  phaserIn.connect(phaserDry).connect(phaserOut);
  phaserIn.connect(phaserStages[0]);
  for (let i = 0; i < phaserStages.length - 1; i += 1) phaserStages[i].connect(phaserStages[i + 1]);
  phaserStages[phaserStages.length - 1].connect(phaserWet).connect(phaserOut);

  const tremoloIn = ctx.createGain();
  const tremoloOut = ctx.createGain();
  const tremoloGain = ctx.createGain();
  const tremoloLfo = ctx.createOscillator();
  tremoloLfo.type = 'sine';
  const tremoloDepth = ctx.createGain();
  tremoloLfo.connect(tremoloDepth).connect(tremoloGain.gain);
  tremoloIn.connect(tremoloGain).connect(tremoloOut);
  tremoloLfo.start();

  const delayIn = ctx.createGain();
  const delayOut = ctx.createGain();
  const delayDry = ctx.createGain();
  const delayWet = ctx.createGain();
  const delayNode = ctx.createDelay(1.3);
  const delayFeedback = ctx.createGain();
  const delayTone = ctx.createBiquadFilter();
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 4200;
  delayNode.connect(delayTone).connect(delayFeedback).connect(delayNode);
  delayNode.connect(delayWet).connect(delayOut);
  delayIn.connect(delayDry).connect(delayOut);
  delayIn.connect(delayNode);

  const applyModPedals = (p) => {
    chorusDry.gain.value = p.chorus.on ? Math.max(0, 1 - p.chorus.mix * 0.5) : 1;
    chorusWet.gain.value = p.chorus.on ? p.chorus.mix : 0;
    chorusLfo.frequency.value = p.chorus.rate;
    const chorusSwing = 0.0004 + p.chorus.depth * 0.004;
    chorusDepthA.gain.value = chorusSwing;
    chorusDepthB.gain.value = -chorusSwing;
    phaserDry.gain.value = p.phaser.on ? Math.max(0, 1 - p.phaser.mix * 0.5) : 1;
    phaserWet.gain.value = p.phaser.on ? p.phaser.mix : 0;
    phaserLfo.frequency.value = p.phaser.rate;
    phaserDepth.gain.value = p.phaser.on ? 120 + p.phaser.depth * 1500 : 0;
    tremoloDepth.gain.value = p.tremolo.on ? p.tremolo.depth * 0.5 : 0;
    tremoloGain.gain.value = p.tremolo.on ? 1 - p.tremolo.depth * 0.5 : 1;
    tremoloLfo.frequency.value = p.tremolo.rate;
    delayDry.gain.value = p.delay.on ? Math.max(0, 1 - p.delay.mix * 0.4) : 1;
    delayWet.gain.value = p.delay.on ? p.delay.mix : 0;
    delayNode.delayTime.value = p.delay.time;
    delayFeedback.gain.value = p.delay.on ? p.delay.feedback : 0;
  };

  // —— FL Studio Soundgoodizer 一键好听器（多段激励 + 并联温暖饱和 + 增益补偿）——
  const sgIn = ctx.createGain();
  const sgOut = ctx.createGain();
  const sgDry = ctx.createGain();
  const sgWet = ctx.createGain();
  const sgLow = ctx.createBiquadFilter(); sgLow.type = 'lowshelf'; sgLow.frequency.value = 110;
  const sgMid = ctx.createBiquadFilter(); sgMid.type = 'peaking'; sgMid.frequency.value = 360; sgMid.Q.value = 0.9;
  const sgHigh = ctx.createBiquadFilter(); sgHigh.type = 'highshelf'; sgHigh.frequency.value = 8500;
  const sgExciter = ctx.createWaveShaper();
  sgExciter.oversample = '2x';
  const sgCurve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    sgCurve[i] = Math.tanh(x * 1.85 + 0.06 * x * x) / Math.tanh(1.85);
  }
  sgExciter.curve = sgCurve;
  const sgDrive = ctx.createGain();
  const sgTrim = ctx.createGain();
  sgIn.connect(sgDry).connect(sgOut);
  sgIn.connect(sgLow).connect(sgMid).connect(sgHigh).connect(sgDrive).connect(sgExciter).connect(sgTrim).connect(sgWet).connect(sgOut);

  const applyGoodizer = (g) => {
    const on = g?.on === true && (g?.amount || 0) > 0.005;
    const amt = on ? Math.max(0, Math.min(1, Number(g.amount) || 0)) : 0;
    const cfg = GOODIZER_MODES[g?.mode] || GOODIZER_MODES.A;
    sgLow.frequency.value = cfg.lowFreq;
    sgLow.gain.value = cfg.low * amt;
    sgMid.frequency.value = cfg.midFreq;
    sgMid.gain.value = cfg.mid * amt;
    sgHigh.frequency.value = cfg.highFreq;
    sgHigh.gain.value = cfg.high * amt;
    const drv = 1 + cfg.drive * amt * 1.9;
    sgDrive.gain.value = drv;
    sgTrim.gain.value = 1 / Math.sqrt(drv);
    sgDry.gain.value = 1 - amt * 0.65;
    sgWet.gain.value = amt * 0.85;
  };

  // 声音后期处理：智能降噪（去喷麦/50·60Hz 电流/去齿音/去嘶声）+ 场景声学模拟（电话亭/收音机/对讲机/扩音器/广播…）
  const postFxChain = createPostFxChain(ctx, track.postFx);

  // 极性反相 (Ø) + M/S 立体声宽度矩阵（支持 0% 单声道 → 100% 原始 → 200% 展宽）
  const phaseNode = ctx.createGain();
  phaseNode.gain.value = mix.phaseInvert ? -1 : 1;
  const widthIn = ctx.createGain();
  widthIn.channelCount = 2;
  widthIn.channelCountMode = 'explicit';
  widthIn.channelInterpretation = 'speakers';
  const widthOut = ctx.createGain();
  let widthNodes = [];
  let wMidL = null, wMidR = null, wSideL = null, wSideR = null, wCrossL = null, wCrossR = null;
  if (typeof ctx.createChannelSplitter === 'function' && typeof ctx.createChannelMerger === 'function') {
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);
    wMidL = ctx.createGain(); wMidR = ctx.createGain();
    wSideL = ctx.createGain(); wSideR = ctx.createGain();
    wCrossL = ctx.createGain(); wCrossR = ctx.createGain();
    widthIn.connect(splitter);
    // L_out = ((1+w)/2)*L + ((1-w)/2)*R ; R_out = ((1-w)/2)*L + ((1+w)/2)*R
    splitter.connect(wMidL, 0); wMidL.connect(merger, 0, 0);
    splitter.connect(wCrossR, 1); wCrossR.connect(merger, 0, 0);
    splitter.connect(wMidR, 1); wMidR.connect(merger, 0, 1);
    splitter.connect(wCrossL, 0); wCrossL.connect(merger, 0, 1);
    merger.connect(widthOut);
    widthNodes = [splitter, merger, wMidL, wMidR, wSideL, wSideR, wCrossL, wCrossR];
  } else {
    widthIn.connect(widthOut);
  }
  const applyStereoWidth = (wVal) => {
    if (!wMidL) return;
    const w = Math.max(0, Math.min(2, Number.isFinite(wVal) ? wVal : 1));
    const same = (1 + w) * 0.5;
    const cross = (1 - w) * 0.5;
    setSmoothParam(ctx, wMidL.gain, same);
    setSmoothParam(ctx, wMidR.gain, same);
    setSmoothParam(ctx, wCrossL.gain, cross);
    setSmoothParam(ctx, wCrossR.gain, cross);
  };
  applyStereoWidth(mix.stereoWidth);

  const fader = ctx.createGain();
  fader.gain.value = Math.max(0, Math.min(2.0, Number.isFinite(track.gain) ? track.gain : 0.72));

  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, Number.isFinite(track.pan) ? track.pan : 0));

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.6;
  let meterSplitter = null, analyserL = null, analyserR = null;
  if (typeof ctx.createChannelSplitter === 'function') {
    meterSplitter = ctx.createChannelSplitter(2);
    analyserL = ctx.createAnalyser(); analyserL.fftSize = 256; analyserL.smoothingTimeConstant = 0.55;
    analyserR = ctx.createAnalyser(); analyserR.fftSize = 256; analyserR.smoothingTimeConstant = 0.55;
    analyser.connect(meterSplitter);
    meterSplitter.connect(analyserL, 0);
    meterSplitter.connect(analyserR, 1);
  }

  const send = ctx.createGain();
  send.gain.value = mix.send;

  input.connect(eqNodes[0]);
  for (let i = 0; i < EQ_SLOTS - 1; i++) eqNodes[i].connect(eqNodes[i + 1]);
  const eqOut = eqNodes[EQ_SLOTS - 1];
  eqOut.connect(comp);
  comp.connect(makeup);
  makeup.connect(wet);
  wet.connect(compMix);
  eqOut.connect(dry);
  dry.connect(compMix);
  compMix.connect(ampPre);
  ampPre.connect(shaper); shaper.connect(ampBass); ampBass.connect(ampMid); ampMid.connect(ampTreble);
  ampTreble.connect(cabLow); cabLow.connect(cabHigh); cabHigh.connect(ampOut);
  const pedalStages = {
    amp: { in: ampPre, out: ampOut },
    chorus: { in: chorusIn, out: chorusOut },
    phaser: { in: phaserIn, out: phaserOut },
    tremolo: { in: tremoloIn, out: tremoloOut },
    delay: { in: delayIn, out: delayOut }
  };
  const defaultStageKeys = ['amp', 'chorus', 'phaser', 'tremolo', 'delay'];
  let activeStageOrder = '';
  const wirePedalStages = (orderList) => {
    const custom = Array.isArray(orderList) ? orderList.filter((k) => pedalStages[k]) : [];
    const seq = [...new Set([...custom, ...defaultStageKeys])];
    const sig = seq.join(',');
    if (sig === activeStageOrder) return;
    if (activeStageOrder) {
      try { compMix.disconnect(); } catch {}
      for (const k of defaultStageKeys) { try { pedalStages[k].out.disconnect(); } catch {} }
    }
    let head = compMix;
    for (const k of seq) {
      head.connect(pedalStages[k].in);
      head = pedalStages[k].out;
    }
    head.connect(sgIn);
    activeStageOrder = sig;
  };
  try { compMix.disconnect(); } catch {}
  wirePedalStages(pedals.order);
  sgOut.connect(postFxChain.input); postFxChain.output.connect(phaseNode); phaseNode.connect(widthIn); widthOut.connect(fader);
  fader.connect(panner);
  panner.connect(analyser);
  analyser.connect(master);
  analyser.connect(send);
  send.connect(reverbInput);

  const applyAmp = (amp) => {
    const on = amp.on === true;
    shaper.curve = driveCurve(on ? amp.drive : 0);
    ampPre.gain.value = on ? 1 + amp.drive * 22 : 1;
    ampBass.gain.value = on ? amp.bass : 0;
    ampMid.gain.value = on ? amp.mid : 0;
    ampTreble.gain.value = on ? amp.treble : 0;
    if (!on || amp.cab === 'direct') { cabLow.frequency.value = 20; cabHigh.frequency.value = 20000; }
    else if (amp.cab === 'closed') { cabLow.frequency.value = 95; cabHigh.frequency.value = 3900; }
    else { cabLow.frequency.value = 75; cabHigh.frequency.value = 5400; }
    // 过载会进入 tanh 软削波饱和区（输出受限于 [-1, 1]），不能线性除以 (1 + drive*22)（否则高驱动会把吉他/贝斯压低 18~24 dB）；
    // 按 0.42 次幂做响度补偿，保证从清音到重金属失真全程响度稳定饱满。
    ampOut.gain.value = Math.max(0, Math.min(1.6, on ? (amp.level * 1.12) / Math.pow(Math.max(1, 1 + amp.drive * 22), 0.42) : 1));
  };
  applyModPedals(pedals);
  const channel = {
    input,
    output: panner,
    analyser,
    analyserL,
    analyserR,
    mix,
    reduction: {
      get value() {
        return compressor.mode === 'worklet'
          ? -Math.abs(reduction.value)
          : (Number.isFinite(comp.reduction) ? comp.reduction : 0);
      }
    },
    eqNodes, comp, fader, panner, send, shaper, ampBass, ampMid, ampTreble, cabLow, cabHigh, ampOut, phaseNode,
    compressorMode: compressor.mode,
    supportsSidechain: Boolean(compressor.supportsSidechain),
    sidechainTap: analyser,
    setSidechain: (enabled, scGain) => compressor.setSidechain?.(enabled, scGain),
    /** 鼓件输入：鼓组轨道按部件取总线，其它轨道回落到轨道输入。 */
    pieceInput(pieceId) {
      const bus = drumBuses.get(pieceId);
      return bus ? bus.gain : null;
    },
    /** 播放中修改推子／EQ／静音时直接更新参数，不重建节点、不断音。 */
    applyTrack(nextTrack, nextSolo = currentSolo) {
      currentSolo = Boolean(nextSolo);
      const next = normalizeMix(nextTrack.mix);
      const bands = next.bypassEq ? [] : next.eq;
      for (let i = 0; i < EQ_SLOTS; i++) {
        const node = eqNodes[i];
        const band = bands[i];
        if (!band || band.enabled === false) { node.type = 'peaking'; node.frequency.value = 1000; node.Q.value = 1; node.gain.value = 0; continue; }
        // 自定义类型名 → Web Audio 的 BiquadFilterNode 类型
        node.type = { bell: 'peaking', lowcut: 'highpass', highcut: 'lowpass', notch: 'notch', lowshelf: 'lowshelf', highshelf: 'highshelf' }[band.type] || 'peaking';
        node.frequency.value = Math.max(20, Math.min(20000, band.freq));
        const linearQ = Math.max(0.1, Math.min(18, Number.isFinite(band.q) ? band.q : 0.7071));
        // Web Audio 规范中 highpass/lowpass 的 Q 单位为 dB（20*log10(Q)），peaking/notch 为线性 Q
        node.Q.value = (band.type === 'lowcut' || band.type === 'highcut')
          ? 20 * Math.log10(linearQ)
          : (band.type === 'bell' || band.type === 'notch' ? linearQ : 0.7071);
        node.gain.value = ['lowcut', 'highcut', 'notch'].includes(band.type) ? 0 : Math.max(-24, Math.min(24, band.gain));
      }
      compressor.setMix(next);
      makeup.gain.value = 10 ** ((next.compMakeup || 0) / 20);
      const wetAmount = Math.max(0, Math.min(1, next.compMix ?? 1));
      wet.gain.value = wetAmount;
      dry.gain.value = 1 - wetAmount;
      const nextPedals = normalizePedals(nextTrack.pedals);
      wirePedalStages(nextPedals.order);
      compressor.setGate?.(effectiveGateForTrack(nextPedals.gate, nextTrack.postFx));
      applyAmp(nextPedals.amp);
      applyDrums(nextTrack.drums);
      applyModPedals(nextPedals);
      applyGoodizer(nextPedals.goodizer);
      postFxChain.apply(nextTrack.postFx);
      setSmoothParam(ctx, phaseNode.gain, next.phaseInvert ? -1 : 1);
      applyStereoWidth(next.stereoWidth);
      const targetGain = Math.max(0, Math.min(2.0, Number.isFinite(nextTrack.gain) ? nextTrack.gain : 0.72));
      setSmoothParam(ctx, fader.gain, targetGain <= 0.00015 ? 0 : targetGain);
      setSmoothParam(ctx, panner.pan, Math.max(-1, Math.min(1, Number.isFinite(nextTrack.pan) ? nextTrack.pan : 0)));
      setSmoothParam(ctx, send.gain, next.send);
      const audible = includeMuted || (!nextTrack.mute && (!currentSolo || nextTrack.solo));
      setSmoothParam(ctx, input.gain, audible ? 1 : 0);
      channel.mix = next;
      return audible;
    },
    dispose() {
      if (comp.port) {
        try { comp.port.postMessage({ dispose: true }); } catch {}
        try { comp.port.onmessage = null; } catch {}
      }
      for (const osc of [chorusLfo, phaserLfo, tremoloLfo]) { try { osc.stop(); } catch {} }
      try { postFxChain.dispose(); } catch {}
      for (const bus of drumBuses.values()) { for (const node of [bus.gain, bus.pan, bus.low, bus.mid, bus.high]) { try { node.disconnect(); } catch {} } }
      for (const node of [input, ...eqNodes, comp, makeup, wet, dry, compMix, ampPre, shaper, ampBass, ampMid, ampTreble, cabLow, cabHigh, ampOut, chorusIn, chorusOut, chorusDry, chorusWet, chorusDelayA, chorusDelayB, chorusDepthA, chorusDepthB, phaserIn, phaserOut, phaserDry, phaserWet, ...phaserStages, phaserDepth, tremoloIn, tremoloOut, tremoloGain, tremoloDepth, delayIn, delayOut, delayDry, delayWet, delayNode, delayFeedback, delayTone, sgIn, sgOut, sgDry, sgWet, sgLow, sgMid, sgHigh, sgDrive, sgExciter, sgTrim, phaseNode, widthIn, widthOut, ...widthNodes, fader, panner, analyser, meterSplitter, analyserL, analyserR, send].filter(Boolean)) {
        try { node.disconnect(); } catch {}
      }
    }
  };
  channel.applyTrack(track);
  return channel;
}

/**
 * 建立整个工程的混音图。
 * @returns {{master: GainNode, channels: Map<string, object>, reverb: object, dispose: ()=>void}}
 */
export function buildMixGraph(ctx, project, { includeMuted = false, limiter: withLimiter = true } = {}) {
  const masterGain = ctx.createGain();
  const masterLevel = Number.isFinite(project.masterGain) ? project.masterGain : DEFAULT_MASTER_GAIN;
  masterGain.gain.value = Math.max(0.0001, Math.min(2.0, masterLevel));

  // 母带级音质润色：30Hz 次低频净化 + 10kHz 柔和空气感高架（保持透明不染色）
  const masterHpf = ctx.createBiquadFilter();
  masterHpf.type = 'highpass';
  masterHpf.frequency.value = 28;
  masterHpf.Q.value = 0.7;

  const masterAir = ctx.createBiquadFilter();
  masterAir.type = 'highshelf';
  masterAir.frequency.value = 9500;
  masterAir.gain.value = 1.4;

  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 3;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.14;

  const masterAnalyser = ctx.createAnalyser();
  masterAnalyser.fftSize = 512;
  masterAnalyser.smoothingTimeConstant = 0.55;
  let masterSplitter = null, masterAnalyserL = null, masterAnalyserR = null;
  if (typeof ctx.createChannelSplitter === 'function') {
    masterSplitter = ctx.createChannelSplitter(2);
    masterAnalyserL = ctx.createAnalyser(); masterAnalyserL.fftSize = 256; masterAnalyserL.smoothingTimeConstant = 0.55;
    masterAnalyserR = ctx.createAnalyser(); masterAnalyserR.fftSize = 256; masterAnalyserR.smoothingTimeConstant = 0.55;
    masterAnalyser.connect(masterSplitter);
    masterSplitter.connect(masterAnalyserL, 0);
    masterSplitter.connect(masterAnalyserR, 1);
  }

  // 主总线多段激励器（Master Goodizer）：与轨道级相同拓扑，默认旁通零染色
  const mgIn = ctx.createGain();
  const mgOut = ctx.createGain();
  const mgDry = ctx.createGain();
  const mgWet = ctx.createGain();
  const mgLow = ctx.createBiquadFilter(); mgLow.type = 'lowshelf'; mgLow.frequency.value = 110;
  const mgMid = ctx.createBiquadFilter(); mgMid.type = 'peaking'; mgMid.frequency.value = 360; mgMid.Q.value = 0.9;
  const mgHigh = ctx.createBiquadFilter(); mgHigh.type = 'highshelf'; mgHigh.frequency.value = 8500;
  const mgExciter = ctx.createWaveShaper();
  mgExciter.oversample = '2x';
  const mgCurve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    mgCurve[i] = Math.tanh(x * 1.65 + 0.04 * x * x) / Math.tanh(1.65);
  }
  mgExciter.curve = mgCurve;
  const mgDrive = ctx.createGain();
  const mgTrim = ctx.createGain();
  mgIn.connect(mgDry).connect(mgOut);
  mgIn.connect(mgLow).connect(mgMid).connect(mgHigh).connect(mgDrive).connect(mgExciter).connect(mgTrim).connect(mgWet).connect(mgOut);
  const applyMasterGoodizer = (g) => {
    const on = g?.on === true && (g?.amount || 0) > 0.005;
    const amt = on ? Math.max(0, Math.min(1, Number(g.amount) || 0)) : 0;
    const cfg = GOODIZER_MODES[g?.mode] || GOODIZER_MODES.A;
    mgLow.frequency.value = cfg.lowFreq;
    mgLow.gain.value = cfg.low * amt * 0.7;
    mgMid.frequency.value = cfg.midFreq;
    mgMid.gain.value = cfg.mid * amt * 0.7;
    mgHigh.frequency.value = cfg.highFreq;
    mgHigh.gain.value = cfg.high * amt * 0.7;
    const drv = 1 + cfg.drive * amt * 1.35;
    mgDrive.gain.value = drv;
    mgTrim.gain.value = 1 / Math.sqrt(drv);
    mgDry.gain.value = 1 - amt * 0.55;
    mgWet.gain.value = amt * 0.65;
  };
  applyMasterGoodizer(project.masterGoodizer);

  masterGain.connect(masterHpf);
  masterHpf.connect(masterAir);
  masterAir.connect(mgIn);
  if (withLimiter) {
    mgOut.connect(limiter);
    limiter.connect(masterAnalyser);
  } else {
    mgOut.connect(masterAnalyser);
  }
  masterAnalyser.connect(ctx.destination);

  const reverb = createReverbBus(ctx, masterGain, normalizeReverb(project.reverb));

  const channels = new Map();
  let currentSolo = project.tracks.some((track) => track.solo);
  for (const track of project.tracks) {
    channels.set(track.id, createChannel(ctx, track, {
      master: masterGain, reverbInput: reverb.input, solo: currentSolo, includeMuted
    }));
  }

  // 多轨真实音频总线侧链路由（防环路检测）：把触发轨（如底鼓）输出接入目标轨压缩器 input #1
  const sidechainLinks = new Map(); // targetTrackId -> { sourceId, node }
  const wireSidechains = (proj) => {
    // 清理旧侧链连线
    for (const [, link] of sidechainLinks) {
      try { link.srcTap.disconnect(link.dstComp, 0, 1); } catch {}
    }
    sidechainLinks.clear();
    const scMap = new Map();
    for (const t of proj.tracks || []) {
      const srcId = t.mix?.sidechainSourceId;
      if (srcId && srcId !== t.id && channels.has(srcId)) scMap.set(t.id, srcId);
    }
    const createsCycle = (targetId, sourceId) => {
      const seen = new Set([targetId]);
      let cur = sourceId;
      while (cur) {
        if (seen.has(cur)) return true;
        seen.add(cur);
        cur = scMap.get(cur);
      }
      return false;
    };
    for (const t of proj.tracks || []) {
      const dstCh = channels.get(t.id);
      if (!dstCh || !dstCh.supportsSidechain) continue;
      const srcId = scMap.get(t.id);
      if (srcId && !createsCycle(t.id, srcId)) {
        const srcCh = channels.get(srcId);
        if (srcCh?.sidechainTap) {
          try {
            srcCh.sidechainTap.connect(dstCh.comp, 0, 1);
            dstCh.setSidechain(true, t.mix?.sidechainGain ?? 1);
            sidechainLinks.set(t.id, { sourceId: srcId, srcTap: srcCh.sidechainTap, dstComp: dstCh.comp });
            continue;
          } catch {}
        }
      }
      dstCh.setSidechain(false, 1);
    }
  };
  wireSidechains(project);

  return {
    master: masterGain,
    channels,
    reverb,
    masterAnalyser,
    masterAnalyserL,
    masterAnalyserR,
    get sidechainCount() { return sidechainLinks.size; },
    get solo() { return currentSolo; },
    setMasterGain(level) {
      const clamped = Math.max(0, Math.min(2.0, Number.isFinite(level) ? level : DEFAULT_MASTER_GAIN));
      setSmoothParam(ctx, masterGain.gain, clamped <= 0.00015 ? 0 : clamped);
    },
    compressorMode: [...channels.values()][0]?.compressorMode || 'none',
    /** 输入节点；鼓组可按部件取总线；未知轨道回退到总线，避免丢音。 */
    inputFor(trackId, pieceId) {
      const channel = channels.get(trackId);
      if (!channel) return masterGain;
      if (pieceId) return channel.pieceInput(pieceId) || channel.input;
      return channel.input;
    },
    /** 工程变化时刷新所有通道参数（含静音／独奏与总线音量）。 */
    update(nextProject) {
      currentSolo = nextProject.tracks.some((track) => track.solo);
      for (const track of nextProject.tracks) {
        const channel = channels.get(track.id);
        if (!channel) continue;
        channel.applyTrack(track, currentSolo);
      }
      wireSidechains(nextProject);
      const level = Number.isFinite(nextProject.masterGain) ? nextProject.masterGain : DEFAULT_MASTER_GAIN;
      setSmoothParam(ctx, masterGain.gain, Math.max(0, Math.min(2.0, level)));
      applyMasterGoodizer(nextProject.masterGoodizer);
    },
    dispose() {
      for (const channel of channels.values()) channel.dispose();
      reverb.dispose();
      for (const node of [masterGain, masterHpf, masterAir, mgIn, mgOut, mgDry, mgWet, mgLow, mgMid, mgHigh, mgDrive, mgExciter, mgTrim, limiter, masterAnalyser, masterSplitter, masterAnalyserL, masterAnalyserR].filter(Boolean)) {
        try { node.disconnect(); } catch {}
      }
    }
  };
}

/** 把自动化曲线排到音频参数上：起点取值 + 逐点线性斜坡。
 *  realtime 与离线渲染调用同一个函数，保证试听与导出听到的是同一条曲线。 */
export function scheduleAutomation(graph, project, { startBeat = 0, startTime = 0, secondsPerBeat = 0.5, endBeat = Infinity } = {}) {
  if (!(secondsPerBeat > 0)) return 0;
  let scheduled = 0;
  for (const track of project.tracks) {
    const channel = graph.channels.get(track.id);
    if (!channel || !track.automation) continue;
    for (const [param, points] of Object.entries(track.automation)) {
      if (!Array.isArray(points) || !points.length) continue;
      const target = param === 'volume' ? channel.fader.gain
        : param === 'pan' ? channel.panner.pan
        : param === 'send' ? channel.send.gain
        : null;
      if (!target) continue;
      const sorted = [...points].sort((a, b) => a.beat - b.beat);
      if (typeof target.cancelScheduledValues === 'function') target.cancelScheduledValues(startTime);
      const startValue = valueAtBeat(sorted, startBeat);
      if (typeof target.setValueAtTime === 'function') target.setValueAtTime(startValue, startTime);
      for (const point of sorted) {
        if (point.beat <= startBeat || point.beat > endBeat) continue;
        const time = startTime + (point.beat - startBeat) * secondsPerBeat;
        if (typeof target.linearRampToValueAtTime === 'function') target.linearRampToValueAtTime(point.value, time);
        scheduled++;
      }
    }
  }
  return scheduled;
}

function valueAtBeat(points, beat) {
  if (beat <= points[0].beat) return points[0].value;
  const last = points[points.length - 1];
  if (beat >= last.beat) return last.value;
  for (let i = 1; i < points.length; i++) {
    if (beat <= points[i].beat) {
      const previous = points[i - 1];
      const span = points[i].beat - previous.beat;
      if (span <= 0) return points[i].value;
      return previous.value + (points[i].value - previous.value) * ((beat - previous.beat) / span);
    }
  }
  return last.value;
}

/** 从 AnalyserNode 读一个 0..1 的电平（RMS 近似，带对数压缩便于观察）。 */
export function meterValue(analyser) {
  if (!analyser) return 0;
  const data = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(data);
  let sum = 0;
  for (let i = 0; i < data.length; i++) {
    const centered = (data[i] - 128) / 128;
    sum += centered * centered;
  }
  const rms = Math.sqrt(sum / data.length);
  // -60 dB..0 dB 映射到 0..1
  const db = 20 * Math.log10(Math.max(1e-5, rms));
  return Math.max(0, Math.min(1, (db + 60) / 60));
}

/** 实时广播级主总线遥测：瞬时 LUFS、Peak dB、立体声相位相关性 (-1..+1)。 */
export function masterTelemetry(analyserL, analyserR) {
  if (!analyserL) return { lufs: -60, peakDb: -60, correlation: 1 };
  const n = analyserL.fftSize || 256;
  const bufL = new Uint8Array(n);
  const bufR = analyserR ? new Uint8Array(n) : bufL;
  analyserL.getByteTimeDomainData(bufL);
  if (analyserR) analyserR.getByteTimeDomainData(bufR);
  let sumSq = 0;
  let peak = 0;
  let corrNum = 0;
  let corrL = 0;
  let corrR = 0;
  for (let i = 0; i < n; i++) {
    const l = (bufL[i] - 128) / 128;
    const r = (bufR[i] - 128) / 128;
    const m = 0.5 * (l + r);
    sumSq += m * m;
    const ap = Math.max(Math.abs(l), Math.abs(r));
    if (ap > peak) peak = ap;
    corrNum += l * r;
    corrL += l * l;
    corrR += r * r;
  }
  const rms = Math.sqrt(sumSq / n);
  const lufs = rms > 1e-5 ? Math.max(-60, Math.min(3, 20 * Math.log10(rms) - 0.691)) : -60;
  const peakDb = peak > 1e-5 ? Math.max(-60, Math.min(6, 20 * Math.log10(peak))) : -60;
  const correlation = corrL > 1e-7 && corrR > 1e-7 ? Math.max(-1, Math.min(1, corrNum / Math.sqrt(corrL * corrR))) : 1;
  return { lufs, peakDb, correlation };
}
