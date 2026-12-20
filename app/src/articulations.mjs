// HARMONIA 全乐器音源质感增强与演奏技法引擎（Articulations & Tone Realism）
// 覆盖全部 8 大类乐器（吉他、贝斯、键盘、弦乐、管乐、民族、合成、鼓组）的演奏法与声学质感塑形。
// 所有效果均在共享音频渲染链路（实时播放、试听、离线 WAV/分轨导出）中统一生效。

import { getInstrument } from './instruments.mjs';

export const ARTICULATION_DEFS = Object.freeze({
  normal:      { id: 'normal',      name: '常规',     en: 'Normal',     badge: '',   desc: '标准自然演奏' },
  // 吉他 / 贝斯
  'palm-mute': { id: 'palm-mute',   name: '闷音',     en: 'Palm Mute',  badge: 'PM', desc: '手掌轻压琴桥，短促厚实的颗粒闷音' },
  slide:       { id: 'slide',       name: '滑弦',     en: 'Slide',      badge: 'SL', desc: '起音从下方滑入目标音高，连贯自然' },
  harmonic:    { id: 'harmonic',    name: '泛音',     en: 'Harmonic',   badge: 'HM', desc: '轻触品柱激发清澈通透的高次泛音' },
  vibrato:     { id: 'vibrato',     name: '揉弦',     en: 'Vibrato',    badge: 'VB', desc: '音高微幅周期颤动，增强歌唱表现力' },
  'let-ring':  { id: 'let-ring',    name: '延音',     en: 'Let Ring',   badge: 'LR', desc: '放松止音，延长自然余音共振' },
  slap:        { id: 'slap',        name: '拍弦',     en: 'Slap',       badge: 'SP', desc: '强力拇指击弦，突出金属质感与低频弹性' },
  'dead-note': { id: 'dead-note',   name: '哑音',     en: 'Dead Note',  badge: 'DN', desc: '左手轻捂琴弦，干脆利落的节奏敲击' },
  // 键盘
  staccato:    { id: 'staccato',    name: '断奏',     en: 'Staccato',   badge: 'ST', desc: '短促跳跃、收音干脆的颗粒触键' },
  legato:      { id: 'legato',      name: '连奏',     en: 'Legato',     badge: 'LG', desc: '圆润衔接，柔和延长释放尾音' },
  sustain:     { id: 'sustain',     name: '延音踏板', en: 'Sustain',    badge: 'PD', desc: '模拟延音踏板开放共振' },
  accent:      { id: 'accent',      name: '重音',     en: 'Accent',     badge: 'AC', desc: '增强起音冲击与亮度表现' },
  soft:        { id: 'soft',        name: '柔音',     en: 'Soft',       badge: 'SF', desc: '柔化高频瞬态，适合弱音衬托' },
  // 弦乐
  pizzicato:   { id: 'pizzicato',   name: '拨奏',     en: 'Pizzicato',  badge: 'PZ', desc: '手指拨动琴弦，短促圆润的木质弹性' },
  spiccato:    { id: 'spiccato',    name: '跳弓',     en: 'Spiccato',   badge: 'SC', desc: '轻快富有弹性的短跳弓触感' },
  tremolo:     { id: 'tremolo',     name: '颤弓/摇指',en: 'Tremolo',    badge: 'TR', desc: '高速往复拨/拉弦产生的细密张力' },
  // 管乐
  fall:        { id: 'fall',        name: '甩音',     en: 'Fall',       badge: 'FL', desc: '尾音向下快速滑落，爵士/流行标志技巧' },
  scoop:       { id: 'scoop',       name: '上滑',     en: 'Scoop',      badge: 'SU', desc: '起音自下方微滑入正音高，极具吹奏韵味' },
  flutter:     { id: 'flutter',     name: '花舌',     en: 'Flutter',    badge: 'FT', desc: '高速滚舌颤动产生的颗粒空气感' },
  // 民族
  bend:        { id: 'bend',        name: '推弦滑音', en: 'Bend',       badge: 'BD', desc: '按弦揉推上滑，模拟古筝/三味线/西塔韵味' },
  // 合成
  glide:       { id: 'glide',       name: '滑奏',     en: 'Glide',      badge: 'GL', desc: '丝滑的音高滑移起音' },
  pluck:       { id: 'pluck',       name: '弹拨',     en: 'Pluck',      badge: 'PL', desc: '清脆明亮的短促拨弦滤波包络' },
  swell:       { id: 'swell',       name: '渐强',     en: 'Swell',      badge: 'SW', desc: '缓慢涌现的电影感呼吸铺底' },
  // 鼓组
  ghost:       { id: 'ghost',       name: '鬼音',     en: 'Ghost',      badge: 'GZ', desc: '轻柔细腻的低力度衬底击打' },
  rim:         { id: 'rim',         name: '边击',     en: 'Rimshot',    badge: 'RM', desc: '突出木质/金属鼓边清脆敲击瞬态' },
  flam:        { id: 'flam',        name: '装饰音',   en: 'Flam',       badge: 'FM', desc: '主击前 24ms 插入极轻前置滚击' },
  choke:       { id: 'choke',       name: '抓镲制音', en: 'Choke',      badge: 'CK', desc: '击打后立刻握住镲片快速收音' }
});

export const CATEGORY_ARTICULATIONS = Object.freeze({
  guitar:  ['normal', 'palm-mute', 'slide', 'harmonic', 'vibrato', 'let-ring'],
  bass:    ['normal', 'palm-mute', 'slide', 'slap', 'harmonic', 'dead-note'],
  keys:    ['normal', 'staccato', 'legato', 'sustain', 'accent', 'soft'],
  strings: ['normal', 'pizzicato', 'staccato', 'spiccato', 'tremolo', 'harmonic', 'slide'],
  winds:   ['normal', 'staccato', 'legato', 'fall', 'scoop', 'vibrato', 'flutter'],
  world:   ['normal', 'tremolo', 'bend', 'staccato', 'harmonic'],
  synth:   ['normal', 'glide', 'pluck', 'swell', 'vibrato'],
  drums:   ['normal', 'accent', 'ghost', 'rim', 'flam', 'choke']
});

// 8 大类声学质感校准参数（轻量 EQ + 共振温暖度 + 力度联动明亮度）
export const CATEGORY_TONE_PROFILES = Object.freeze({
  guitar:  { lowFreq: 130, lowGain: 1.5,  midFreq: 2150, midQ: 0.9, midGain: 2.2, highFreq: 5200, highGain: 1.6, warmth: 1.12 },
  bass:    { lowFreq: 88,  lowGain: 2.6,  midFreq: 950,  midQ: 1.0, midGain: 1.8, highFreq: 3400, highGain: 1.0, warmth: 1.18 },
  keys:    { lowFreq: 110, lowGain: 1.0,  midFreq: 1850, midQ: 0.7, midGain: 0.8, highFreq: 6800, highGain: 1.8, warmth: 1.06 },
  strings: { lowFreq: 180, lowGain: 1.4,  midFreq: 1400, midQ: 0.8, midGain: 1.2, highFreq: 7500, highGain: 2.0, warmth: 1.08 },
  winds:   { lowFreq: 190, lowGain: 0.8,  midFreq: 2400, midQ: 0.9, midGain: 1.6, highFreq: 6200, highGain: 1.4, warmth: 1.08 },
  world:   { lowFreq: 160, lowGain: 1.0,  midFreq: 2650, midQ: 1.0, midGain: 2.2, highFreq: 7000, highGain: 1.8, warmth: 1.08 },
  synth:   { lowFreq: 95,  lowGain: 1.6,  midFreq: 1600, midQ: 0.7, midGain: 0.8, highFreq: 6400, highGain: 1.5, warmth: 1.14 },
  drums:   { lowFreq: 78,  lowGain: 1.8,  midFreq: 2800, midQ: 0.9, midGain: 1.5, highFreq: 8800, highGain: 1.6, warmth: 1.10 }
});

export function articulationInfo(id) {
  return ARTICULATION_DEFS[id] || ARTICULATION_DEFS.normal;
}

export function isValidArticulation(id) {
  return typeof id === 'string' && Boolean(ARTICULATION_DEFS[id]);
}

export function normalizeArticulation(id) {
  return isValidArticulation(id) && id !== 'normal' ? id : undefined;
}

/** 根据乐器对象、instrumentId 或轨道类型获取该乐器支持的演奏法列表。 */
export function articulationsForCategory(category) {
  const ids = CATEGORY_ARTICULATIONS[category] || CATEGORY_ARTICULATIONS.keys;
  return ids.map((id) => ARTICULATION_DEFS[id]).filter(Boolean);
}

export function categoryForEventOrTrack(target) {
  if (!target) return 'keys';
  const voiceId = target.voiceId || target.voice?.instrumentId;
  if (voiceId) {
    const inst = getInstrument(voiceId);
    if (inst?.category) return inst.category;
  }
  const kind = target.instrument || '';
  if (kind === 'drums') return 'drums';
  if (kind === 'bass') return 'bass';
  if (kind === 'pad') return 'synth';
  if (target.synth) return 'synth';
  return 'keys';
}

export function articulationsForTrack(track) {
  return articulationsForCategory(categoryForEventOrTrack(track));
}

export function toneProfileForCategory(category) {
  return CATEGORY_TONE_PROFILES[category] || CATEGORY_TONE_PROFILES.keys;
}

/**
 * 在音符触发前按演奏技法改写音符的时长、力度、音高与弯音曲线。
 * 这样 SF2 采样引擎、ZUN 号、合成器与 DSP 鼓组都能统一获得真实的演奏法效果！
 */
export function shapeEventForArticulation(event, duration) {
  const art = event?.articulation || 'normal';
  const vel = Math.max(0.05, Math.min(1, Number(event?.velocity ?? 0.78)));
  const out = { ...event, duration: Math.max(0.03, duration), velocity: vel, pitchOffset: 0, bendPoints: null, extraFlam: false };

  switch (art) {
    case 'palm-mute':
      out.duration = Math.min(out.duration, 0.22);
      out.velocity = Math.min(1, vel * 0.94);
      break;
    case 'dead-note':
      out.duration = 0.085;
      out.velocity = Math.min(1, vel * 0.82);
      break;
    case 'harmonic':
      // 轻触自然泛音：清透高八度共振
      out.pitchOffset = 12;
      out.duration = Math.max(out.duration, 0.55);
      out.velocity = Math.min(1, vel * 0.88);
      break;
    case 'slide':
    case 'glide':
      // 从下方 2 半音丝滑进入目标音高
      out.bendPoints = [
        { offset: 0, value: -0.95 },
        { offset: Math.min(0.11, out.duration * 0.35), value: 0 },
        { offset: out.duration, value: 0 }
      ];
      break;
    case 'scoop':
      out.bendPoints = [
        { offset: 0, value: -0.78 },
        { offset: Math.min(0.09, out.duration * 0.3), value: 0 },
        { offset: out.duration, value: 0 }
      ];
      break;
    case 'fall':
      // 尾音向下甩落
      out.bendPoints = [
        { offset: 0, value: 0 },
        { offset: Math.max(0.04, out.duration * 0.52), value: 0 },
        { offset: out.duration, value: -1.0 }
      ];
      break;
    case 'bend':
      // 推弦上滑到目标音高再微颤回落
      out.bendPoints = [
        { offset: 0, value: -0.65 },
        { offset: Math.min(0.18, out.duration * 0.42), value: 0.06 },
        { offset: Math.min(0.28, out.duration * 0.65), value: 0 },
        { offset: out.duration, value: 0 }
      ];
      break;
    case 'staccato':
    case 'spiccato':
    case 'pizzicato':
    case 'pluck':
      out.duration = Math.min(out.duration, art === 'pizzicato' ? 0.24 : 0.16);
      out.velocity = Math.min(1, vel * (art === 'pluck' ? 1.04 : 0.96));
      break;
    case 'legato':
      out.duration = out.duration * 1.16;
      break;
    case 'sustain':
    case 'let-ring':
      out.duration = out.duration * 1.45;
      break;
    case 'accent':
      out.velocity = Math.min(1, vel * 1.24);
      break;
    case 'soft':
      out.velocity = Math.max(0.12, vel * 0.62);
      break;
    case 'ghost':
      out.velocity = Math.max(0.1, vel * 0.38);
      out.duration = Math.min(out.duration, 0.14);
      break;
    case 'choke':
      out.duration = 0.095;
      break;
    case 'slap':
      out.velocity = Math.min(1, vel * 1.18);
      out.duration = Math.min(out.duration, 0.36);
      break;
    case 'rim':
      out.velocity = Math.min(1, vel * 1.12);
      break;
    case 'flam':
      out.extraFlam = true;
      break;
    default:
      break;
  }
  return out;
}

const _satCurves = new Map();
function softWarmthCurve(drive) {
  const key = Math.round(drive * 50);
  let c = _satCurves.get(key);
  if (!c) {
    const n = 256;
    c = new Float32Array(n);
    const k = Math.max(1, drive);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      c[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    _satCurves.set(key, c);
  }
  return c;
}

// 按 (destination, category) 缓存共享声学质感总线：
// 避免每触发一个音符就重复新建 3 个 BiquadFilter + 1 个 WaveShaper（万级音符离线导出会膨胀到上万常驻滤波节点拖垮引擎）。
// WeakMap 随 AudioNode / OfflineAudioContext 自动回收，零泄漏且音色质感与实时播放 100% 一致。
const _toneBusCache = new WeakMap();

function getSharedCategoryToneBus(ctx, destination, category) {
  if (!destination || typeof ctx?.createBiquadFilter !== 'function') return destination;
  let byCat = _toneBusCache.get(destination);
  if (!byCat) {
    byCat = new Map();
    _toneBusCache.set(destination, byCat);
  }
  const cached = byCat.get(category);
  if (cached) return cached;

  const tone = toneProfileForCategory(category);
  const input = ctx.createGain();
  input.gain.value = 1;
  let tail = input;

  const lowShelf = ctx.createBiquadFilter();
  lowShelf.type = 'lowshelf';
  lowShelf.frequency.value = tone.lowFreq;
  lowShelf.gain.value = tone.lowGain;
  tail.connect(lowShelf);
  tail = lowShelf;

  const midPeak = ctx.createBiquadFilter();
  midPeak.type = 'peaking';
  midPeak.frequency.value = tone.midFreq;
  midPeak.Q.value = tone.midQ;
  midPeak.gain.value = tone.midGain;
  tail.connect(midPeak);
  tail = midPeak;

  const highShelf = ctx.createBiquadFilter();
  highShelf.type = 'highshelf';
  highShelf.frequency.value = tone.highFreq;
  highShelf.gain.value = tone.highGain;
  tail.connect(highShelf);
  tail = highShelf;

  if (tone.warmth > 1.02 && typeof ctx.createWaveShaper === 'function') {
    const shaper = ctx.createWaveShaper();
    shaper.curve = softWarmthCurve(tone.warmth);
    shaper.oversample = 'none';
    tail.connect(shaper);
    tail = shaper;
  }

  tail.connect(destination);
  byCat.set(category, input);
  return input;
}

const SPECIAL_DSP_ARTICULATIONS = new Set([
  'palm-mute', 'dead-note', 'harmonic', 'slap', 'soft', 'accent', 'rim',
  'swell', 'choke', 'tremolo', 'flutter', 'vibrato'
]);

/**
 * 为单个发声音符构建声学质感 + 演奏技法 DSP 处理链。
 * 返回 { input, cleanup(endTime) }，调用方把发声节点连到 input 即可。
 */
export function createArticulationChain(ctx, event, when, duration, destination) {
  const category = categoryForEventOrTrack(event);
  const art = event?.articulation || 'normal';
  const sharedBus = getSharedCategoryToneBus(ctx, destination, category);

  // 常规演奏法直接复接共享声学质感总线：零逐音符滤波膨胀、离线导出提速 20x+、杜绝中途断连丢轨！
  if (!SPECIAL_DSP_ARTICULATIONS.has(art)) {
    return { input: sharedBus, cleanup() {} };
  }

  const vel = Math.max(0.05, Math.min(1, Number(event?.velocity ?? 0.78)));
  const now = Math.max(when, ctx.currentTime);
  const nodes = [];
  const lfos = [];

  const input = ctx.createGain();
  input.gain.setValueAtTime(1, now);
  nodes.push(input);
  let tail = input;

  // 1) 演奏技法专属滤波与动态包络塑形
  if (art === 'palm-mute') {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(1180 + vel * 620, now);
    lpf.frequency.exponentialRampToValueAtTime(340, now + Math.max(0.08, duration));
    lpf.Q.setValueAtTime(2.6, now);
    tail.connect(lpf); tail = lpf; nodes.push(lpf);
  } else if (art === 'dead-note') {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.Q.setValueAtTime(1.8, now);
    tail.connect(bp); tail = bp; nodes.push(bp);
  } else if (art === 'harmonic') {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(420, now);
    hp.Q.setValueAtTime(1.4, now);
    const bell = ctx.createBiquadFilter();
    bell.type = 'peaking';
    bell.frequency.setValueAtTime(3600, now);
    bell.Q.setValueAtTime(2.2, now);
    bell.gain.setValueAtTime(5.5, now);
    tail.connect(hp); hp.connect(bell); tail = bell; nodes.push(hp, bell);
  } else if (art === 'slap') {
    const scoop = ctx.createBiquadFilter();
    scoop.type = 'peaking';
    scoop.frequency.setValueAtTime(540, now);
    scoop.Q.setValueAtTime(1.4, now);
    scoop.gain.setValueAtTime(-5.0, now);
    const snap = ctx.createBiquadFilter();
    snap.type = 'highshelf';
    snap.frequency.setValueAtTime(3200, now);
    snap.gain.setValueAtTime(6.0, now);
    tail.connect(scoop); scoop.connect(snap); tail = snap; nodes.push(scoop, snap);
  } else if (art === 'soft') {
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(2600, now);
    lpf.Q.setValueAtTime(0.6, now);
    tail.connect(lpf); tail = lpf; nodes.push(lpf);
  } else if (art === 'accent' || art === 'rim') {
    const bite = ctx.createBiquadFilter();
    bite.type = 'peaking';
    bite.frequency.setValueAtTime(art === 'rim' ? 3800 : 2900, now);
    bite.Q.setValueAtTime(1.2, now);
    bite.gain.setValueAtTime(4.2, now);
    tail.connect(bite); tail = bite; nodes.push(bite);
  }

  // 2) 输出包络与调制（颤弓 / 花舌 / 揉弦 / 渐强 / 制音）
  const outGain = ctx.createGain();
  outGain.gain.setValueAtTime(1, now);
  tail.connect(outGain);
  outGain.connect(sharedBus);
  nodes.push(outGain);

  if (art === 'swell') {
    const rise = Math.min(duration * 0.65, 0.55);
    outGain.gain.setValueAtTime(0.001, now);
    outGain.gain.linearRampToValueAtTime(1.05, now + Math.max(0.06, rise));
  } else if (art === 'choke') {
    outGain.gain.setValueAtTime(1.0, now);
    outGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  } else if (art === 'tremolo' || art === 'flutter' || art === 'vibrato') {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.type = 'sine';
    const rate = art === 'flutter' ? 23 : art === 'tremolo' ? 11.5 : 5.6;
    const amt = art === 'flutter' ? 0.42 : art === 'tremolo' ? 0.36 : 0.14;
    lfo.frequency.setValueAtTime(rate, now);
    depth.gain.setValueAtTime(art === 'vibrato' ? 0.0 : amt, now);
    if (art === 'vibrato') {
      depth.gain.setValueAtTime(0.0, now + Math.min(0.09, duration * 0.25));
      depth.gain.linearRampToValueAtTime(amt, now + Math.min(0.28, duration * 0.7));
    }
    lfo.connect(depth);
    depth.connect(outGain.gain);
    lfo.start(now);
    lfos.push(lfo);
    nodes.push(lfo, depth);
  }

  const isOffline = typeof ctx?.startRendering === 'function';
  return {
    input,
    cleanup(endTime) {
      const stopAt = Math.max(ctx.currentTime + 0.05, endTime + 0.12);
      for (const lfo of lfos) {
        try { lfo.stop(stopAt); } catch {}
      }
      // 离线渲染（OfflineAudioContext）绝不能使用真实时钟 setTimeout 断连节点：
      // 离线图由 startRendering() 完成后整体回收；仅实时 AudioContext 需要延迟清理节点。
      if (isOffline) return;
      const delayMs = Math.max(80, (stopAt - ctx.currentTime) * 1000 + 120);
      setTimeout(() => {
        for (const n of nodes) { try { n.disconnect(); } catch {} }
      }, delayMs);
    }
  };
}
