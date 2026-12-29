// SF2 播放层：把 resolveVoices 的结果变成 Web Audio 节点图。
// 同一个 scheduleVoice 同时服务实时试听与 OfflineAudioContext 离线渲染，
// 因此“试听”和“导出 WAV”走完全相同的代码路径，不会出现两套声音。

import { resolveVoices, timecentsToSeconds, centibelsToGain, centsToFrequency } from './parse.mjs';

const VELOCITY_EXPONENT = 1.6;
const PITCH_BEND_RANGE = 2; // 半音；标准 MIDI 默认

// 采样按需解码并缓存；AudioBuffer 也缓存，同一采样在不同音高间复用。
export class SoundFontBank {
  constructor(font, { toneMode = 'faithful' } = {}) {
    this.font = font;
    this.sampleCache = new Map();
    this.bufferCache = new Map();
    // 'faithful'：完全按音色库生成器渲染（钢琴在 MuseScore_General 里带 300 Hz 截止）。
    // 'bright'：跳过低于 2.6 kHz 的初始截止，用于钢琴明显偏闷时；这是偏离音色库原意的选择。
    this.toneMode = toneMode;
  }

  shouldBypassFilter(voice) {
    return this.toneMode === 'bright' && voice.filterCents > 0 && voice.filterCents < 10000;
  }

  sampleData(index) {
    let data = this.sampleCache.get(index);
    if (!data) {
      const sample = this.font.samples[index];
      data = this.font.decodePcm(sample.start, sample.end - sample.start);
      this.sampleCache.set(index, data);
    }
    return data;
  }

  audioBuffer(ctx, voice) {
    const frames = Math.max(1, voice.sampleEnd - voice.sampleStart);
    const key = `${voice.sampleIndex}:${voice.sampleStart}:${frames}`;
    let buffer = this.bufferCache.get(key);
    if (!buffer) {
      const data = this.sampleData(voice.sampleIndex);
      buffer = ctx.createBuffer(1, frames, voice.sample.rate || 44100);
      const channel = buffer.getChannelData(0);
      const offset = voice.sampleStart - voice.sample.start;
      const available = Math.min(frames, data.length - offset);
      if (available > 0) channel.set(data.subarray(offset, offset + available));
      this.bufferCache.set(key, buffer);
    }
    return buffer;
  }

  presetFor(bank, program) {
    const font = this.font;
    const exact = font.presets.find((preset) => preset.bank === bank && preset.program === program);
    if (exact) return exact;
    if (bank === 128) {
      return font.presets.find((preset) => preset.bank === 128 && preset.program === 0)
        || font.presets.find((preset) => preset.bank === 128)
        || null;
    }
    return font.presets.find((preset) => preset.program === program && preset.bank !== 128)
      || null;
  }
}

export function velocityGain(velocity) {
  return Math.max(0.0001, (Math.max(1, Math.min(127, velocity)) / 127) ** VELOCITY_EXPONENT);
}

/** 调度单条 voice。返回 {release, stop, end}。 */
export function scheduleVoice(ctx, bank, voice, options) {
  const {
    when, duration, velocity = 100, pitchBend = 0, destination, gain = 1, pan = 0, key = 60
  } = options;
  const now = ctx.currentTime ?? 0;
  const start = Math.max(when, now);
  const sampleRate = voice.sample.rate || 44100;
  const envelope = voice.envelope;

  const source = ctx.createBufferSource();
  source.buffer = bank.audioBuffer(ctx, voice);

  // 弯音可以是曲线：按点排到 playbackRate 上（相对音符起点，秒为单位）
  const baseRate = 2 ** (voice.cents / 1200);
  source.playbackRate.value = baseRate;
  const bendPoints = Array.isArray(options.bend)
    ? options.bend
    : (Array.isArray(options.bend?.points) ? options.bend.points : null);
  const bendRange = Number.isFinite(options.bend?.range) ? options.bend.range : PITCH_BEND_RANGE;
  if (bendPoints?.length >= 1) {
    const first = bendPoints[0];
    const firstSec = Math.max(0, first.seconds ?? first.offset ?? 0);
    const startRate = firstSec <= 0.001 ? baseRate * 2 ** ((first.value * bendRange) / 12) : baseRate;
    source.playbackRate.setValueAtTime(startRate, start);
    for (const point of bendPoints) {
      const semitones = point.value * bendRange;
      const sec = Math.max(0, point.seconds ?? point.offset ?? 0);
      const targetRate = baseRate * 2 ** (semitones / 12);
      if (sec <= 0.001) source.playbackRate.setValueAtTime(targetRate, start);
      else source.playbackRate.linearRampToValueAtTime(targetRate, start + sec);
    }
  } else {
    const bendSemitones = (pitchBend || 0) * PITCH_BEND_RANGE;
    source.playbackRate.value = 2 ** ((voice.cents + bendSemitones * 100) / 1200);
  }

  const looped = (voice.loopMode === 1 || voice.loopMode === 3)
    && voice.loopEnd - voice.loopStart > 32;
  if (looped) {
    source.loop = true;
    source.loopStart = (voice.loopStart - voice.sampleStart) / sampleRate;
    source.loopEnd = (voice.loopEnd - voice.sampleStart) / sampleRate;
  }

  const amp = ctx.createGain();
  // 钢琴/弦乐/键盘按音区微立体声展开（低音略偏左、高音略偏右），贝斯与鼓保持居中扎实
  const keySpread = key >= 36 && !options.isBass && !options.isDrum ? ((key - 60) * 0.0065) : 0;
  const totalPan = Math.max(-1, Math.min(1, pan + (voice.pan || 0) + keySpread));
  let panner = null;
  if (Math.abs(totalPan) >= 0.015) {
    panner = ctx.createStereoPanner();
    panner.pan.value = totalPan;
  }

  let head = source;
  let filterNode = null;
  // 力度联动滤波器亮度：轻弹温暖柔和，重弹高频泛音自然打开（真实原声乐器动态）
  const velNorm = Math.max(0.08, Math.min(1, velocity / 127));
  if (voice.filterCents > 0 && voice.filterCents < 13400 && !bank.shouldBypassFilter(voice)) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCut = centsToFrequency(voice.filterCents);
    // 防止部分 SF2 音色默认截止过低偏闷，按力度动态上探泛音明亮度
    const dynCut = Math.max(baseCut, 480) * (0.68 + velNorm * 0.92);
    filter.frequency.value = Math.min(ctx.sampleRate / 2 - 200, Math.max(240, dynCut));
    filter.Q.value = Math.max(0.0001, Math.min(6, 10 ** (voice.filterQ / 200)));
    source.connect(filter);
    head = filter;
    filterNode = filter;
  } else if (!options.isDrum && velNorm < 0.72) {
    // 无内置滤波器时仅对真正轻弹音符做柔和低通呼吸，强力度保持全频通透且显著降低离线滤波开销
    const dynFilter = ctx.createBiquadFilter();
    dynFilter.type = 'lowpass';
    dynFilter.frequency.value = Math.min(ctx.sampleRate / 2 - 200, 3200 + velNorm * 12500);
    dynFilter.Q.value = 0.55;
    source.connect(dynFilter);
    head = dynFilter;
    filterNode = dynFilter;
  }
  // 表情（CC11）单独一层增益，避免和音量包络的自动化打架
  let expressionNode = null;
  const expressionPoints = Array.isArray(options.expression) ? options.expression : null;
  if (expressionPoints?.length) {
    expressionNode = ctx.createGain();
    const first = expressionPoints[0];
    expressionNode.gain.setValueAtTime(Math.max(0.0001, first.value ?? 1), start);
    for (const point of expressionPoints.slice(1)) {
      expressionNode.gain.linearRampToValueAtTime(Math.max(0.0001, point.value ?? 1), start + Math.max(0, point.seconds || 0));
    }
  }
  head.connect(expressionNode || amp);
  if (expressionNode) expressionNode.connect(amp);
  if (panner) {
    amp.connect(panner);
    panner.connect(destination);
  } else {
    amp.connect(destination);
  }

  const level = velocityGain(velocity) * gain * centibelsToGain(voice.attenuationCb);
  const peak = Math.max(0.00002, level);
  const sustain = Math.max(0.00002, level * centibelsToGain(envelope.sustain));

  const delay = timecentsToSeconds(envelope.delay, 0, key);
  const attack = Math.max(0.0005, timecentsToSeconds(envelope.attack, 0, key));
  const hold = Math.max(0, timecentsToSeconds(envelope.hold, envelope.keynumToHold, key));
  const decay = Math.max(0.004, timecentsToSeconds(envelope.decay, envelope.keynumToDecay, key));
  const release = Math.max(0.015, timecentsToSeconds(envelope.release, 0, key));

  const toneStart = start + delay;
  const attackEnd = toneStart + attack;
  const holdEnd = attackEnd + hold;
  const noteOff = Math.max(toneStart + 0.005, start + Math.max(0.02, duration));
  const endTime = noteOff + release;

  amp.gain.setValueAtTime(0.00002, Math.min(toneStart, noteOff));
  if (noteOff < attackEnd) {
    const frac = Math.max(0, Math.min(1, (noteOff - toneStart) / attack));
    const atOff = Math.max(0.00002, 0.00002 + (peak - 0.00002) * frac);
    amp.gain.linearRampToValueAtTime(atOff, noteOff);
  } else if (noteOff < holdEnd) {
    amp.gain.linearRampToValueAtTime(peak, attackEnd);
    amp.gain.setValueAtTime(peak, noteOff);
  } else {
    amp.gain.linearRampToValueAtTime(peak, attackEnd);
    if (hold > 0) amp.gain.setValueAtTime(peak, holdEnd);
    // 指数式衰减：time constant 取 decay/3，约 3 个常数后接近持续电平。
    amp.gain.setTargetAtTime(sustain, Math.max(holdEnd, attackEnd), decay / 3);
  }
  amp.gain.setTargetAtTime(0.00002, noteOff, release / 3.5);

  source.start(toneStart);
  source.stop(endTime + 0.05);

  // sampleModes=3（循环到释放）必须在按键松开时关掉循环，尾音才自然。
  // 离线渲染（OfflineAudioContext）不能用墙钟 setTimeout，避免中途错误切断循环音符。
  const isOffline = typeof ctx?.startRendering === 'function';
  let loopTimer = null;
  if (!isOffline && voice.loopMode === 3 && looped) {
    const delayMs = Math.max(0, (noteOff - now) * 1000);
    loopTimer = typeof setTimeout === 'function' ? setTimeout(() => { try { source.loop = false; } catch {} }, delayMs) : null;
  }

  let stopped = false;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    if (loopTimer) clearTimeout(loopTimer);
    try { source.stop((ctx.currentTime ?? 0) + 0.02); } catch {}
    try { source.disconnect(); filterNode?.disconnect(); amp.disconnect(); panner?.disconnect(); expressionNode?.disconnect(); } catch {}
  };
  if (!isOffline) {
    source.onended = () => {
      if (stopped) return;
      stopped = true;
      if (loopTimer) clearTimeout(loopTimer);
      try { source.disconnect(); filterNode?.disconnect(); amp.disconnect(); panner?.disconnect(); expressionNode?.disconnect(); } catch {}
    };
  }

  return { end: endTime, stop: cleanup, noteOff };
}

/**
 * 播放一个音符：解析出全部命中 voice（立体声对、叠加层），一起调度。
 * @returns {{stop:()=>void, end:number}|null}
 */
export function scheduleNote(ctx, bank, preset, key, options) {
  const voices = resolveVoices(bank.font, preset, key, options.velocity ?? 100);
  if (!voices.length) return null;
  const handles = voices
    .map((voice) => scheduleVoice(ctx, bank, voice, { ...options, key }))
    .filter(Boolean);
  if (!handles.length) return null;
  return {
    end: Math.max(...handles.map((handle) => handle.end)),
    stop: () => handles.forEach((handle) => handle.stop())
  };
}
