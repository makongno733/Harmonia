// 吉他踏板式音色链：包络(ADSR) → 降噪 → 压缩 → 音箱 → 均衡 → 混响。
// 压缩 / 均衡 / 混响沿用轨道已有的 mix 字段（同一套 DSP），只新增门限与音箱两级。
export const PEDAL_ORDER = ['adsr', 'gate', 'comp', 'amp', 'chorus', 'phaser', 'tremolo', 'delay', 'eq', 'reverb'];

export const PEDAL_INFO = {
  adsr: { name: '包络', en: 'ADSR', hint: '合成器的音量包络：起音、衰减、持续、释放' },
  gate: { name: '降噪', en: 'GATE', hint: '安静时切断底噪；阈值越高越激进' },
  comp: { name: '压缩', en: 'COMP', hint: '压住峰值、抬起平均音量' },
  amp: { name: '音箱', en: 'AMP', hint: '过载与箱体音染' },
  chorus: { name: '合唱', en: 'CHORUS', hint: '两路微延迟叠加，让声音变宽、带轻微摇晃' },
  phaser: { name: '相位', en: 'PHASER', hint: '四级全通滤波扫频，出现空洞的“呼——”' },
  tremolo: { name: '颤音', en: 'TREMOLO', hint: '音量周期性起伏（不是音高颤音）' },
  delay: { name: '延迟', en: 'DELAY', hint: '回声：时间、反馈与干湿比' },
  eq: { name: '均衡', en: 'EQ', hint: '三段音色：低频、中频、高频' },
  reverb: { name: '混响', en: 'REVERB', hint: '空间与尾巴' }
};

export const DEFAULT_PEDALS = Object.freeze({
  adsr: { on: true, attack: 0.01, decay: 0.3, sustain: 0.7, release: 0.4 },
  gate: { on: false, threshold: -55, release: 0.12 },
  amp: { on: false, drive: 0.25, bass: 0, mid: 0, treble: 0, level: 0.8, cab: 'open' },
  chorus: { on: false, rate: 0.8, depth: 0.35, mix: 0.45 },
  phaser: { on: false, rate: 0.45, depth: 0.6, mix: 0.5 },
  tremolo: { on: false, rate: 5, depth: 0.55 },
  delay: { on: false, time: 0.32, feedback: 0.35, mix: 0.3 },
  eq3: { on: true, low: 0, mid: 0, high: 0 },
  reverb: { on: false },
  goodizer: { on: false, mode: 'A', amount: 0.45 }
});

export const GOODIZER_MODES = Object.freeze({
  A: { id: 'A', name: '温暖厚实', en: 'Warm Punch', low: 5.2, lowFreq: 110, mid: -1.6, midFreq: 360, high: 3.4, highFreq: 8500, drive: 0.42 },
  B: { id: 'B', name: '清澈通透', en: 'Bright Air', low: 2.4, lowFreq: 95, mid: 3.8, midFreq: 3100, high: 5.0, highFreq: 11000, drive: 0.28 },
  C: { id: 'C', name: '史诗冲击', en: 'Epic Loud', low: 6.2, lowFreq: 85, mid: -2.4, midFreq: 440, high: 4.8, highFreq: 4600, drive: 0.65 },
  D: { id: 'D', name: '丝滑紧致', en: 'Tight Glue', low: 3.0, lowFreq: 140, mid: 2.4, midFreq: 2400, high: 2.2, highFreq: 9000, drive: 0.34 }
});

const AMP_CABS = new Set(['open', 'closed', 'direct']);
const clamp = (value, min, max) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : 0));

export function pedalEqBands(eq3) {
  const bands = [];
  if (eq3.low) bands.push({ type: 'lowshelf', freq: 200, gain: clamp(eq3.low, -18, 18), q: 0.7 });
  if (eq3.mid) bands.push({ type: 'bell', freq: 1200, gain: clamp(eq3.mid, -18, 18), q: 0.9 });
  if (eq3.high) bands.push({ type: 'highshelf', freq: 6000, gain: clamp(eq3.high, -18, 18), q: 0.7 });
  return bands;
}

const PEDAL_ORDER_KEYS = new Set(['gate', 'comp', 'amp', 'chorus', 'phaser', 'tremolo', 'delay', 'eq', 'reverb', 'goodizer']);

export function normalizePedals(pedals) {
  const source = pedals && typeof pedals === 'object' ? pedals : {};
  const adsr = source.adsr || {};
  const gate = source.gate || {};
  const amp = source.amp || {};
  const eq3 = source.eq3 || {};
  const reverb = source.reverb || {};
  const chorus = source.chorus || {};
  const phaser = source.phaser || {};
  const tremolo = source.tremolo || {};
  const delay = source.delay || {};
  const goodizer = source.goodizer || {};
  const order = Array.isArray(source.order)
    ? [...new Set(source.order.filter((k) => PEDAL_ORDER_KEYS.has(k)))]
    : null;
  return {
    ...(order && order.length ? { order } : {}),
    adsr: {
      on: adsr.on !== false,
      attack: clamp(adsr.attack ?? DEFAULT_PEDALS.adsr.attack, 0.001, 2),
      decay: clamp(adsr.decay ?? DEFAULT_PEDALS.adsr.decay, 0.01, 3),
      sustain: clamp(adsr.sustain ?? DEFAULT_PEDALS.adsr.sustain, 0, 1),
      release: clamp(adsr.release ?? DEFAULT_PEDALS.adsr.release, 0.01, 5)
    },
    gate: {
      on: gate.on === true,
      threshold: clamp(gate.threshold ?? DEFAULT_PEDALS.gate.threshold, -80, -10),
      release: clamp(gate.release ?? DEFAULT_PEDALS.gate.release, 0.01, 1)
    },
    amp: {
      on: amp.on === true,
      drive: clamp(amp.drive ?? DEFAULT_PEDALS.amp.drive, 0, 1),
      bass: clamp(amp.bass ?? 0, -12, 12),
      mid: clamp(amp.mid ?? 0, -12, 12),
      treble: clamp(amp.treble ?? 0, -12, 12),
      level: clamp(amp.level ?? DEFAULT_PEDALS.amp.level, 0, 1.5),
      cab: AMP_CABS.has(amp.cab) ? amp.cab : 'open'
    },
    eq3: {
      on: eq3.on !== false,
      low: clamp(eq3.low ?? 0, -18, 18),
      mid: clamp(eq3.mid ?? 0, -18, 18),
      high: clamp(eq3.high ?? 0, -18, 18)
    },
    chorus: {
      on: chorus.on === true,
      rate: clamp(chorus.rate ?? DEFAULT_PEDALS.chorus.rate, 0.1, 8),
      depth: clamp(chorus.depth ?? DEFAULT_PEDALS.chorus.depth, 0, 1),
      mix: clamp(chorus.mix ?? DEFAULT_PEDALS.chorus.mix, 0, 1)
    },
    phaser: {
      on: phaser.on === true,
      rate: clamp(phaser.rate ?? DEFAULT_PEDALS.phaser.rate, 0.05, 5),
      depth: clamp(phaser.depth ?? DEFAULT_PEDALS.phaser.depth, 0, 1),
      mix: clamp(phaser.mix ?? DEFAULT_PEDALS.phaser.mix, 0, 1)
    },
    tremolo: {
      on: tremolo.on === true,
      rate: clamp(tremolo.rate ?? DEFAULT_PEDALS.tremolo.rate, 0.3, 14),
      depth: clamp(tremolo.depth ?? DEFAULT_PEDALS.tremolo.depth, 0, 1)
    },
    delay: {
      on: delay.on === true,
      time: clamp(delay.time ?? DEFAULT_PEDALS.delay.time, 0.02, 1.2),
      feedback: clamp(delay.feedback ?? DEFAULT_PEDALS.delay.feedback, 0, 0.92),
      mix: clamp(delay.mix ?? DEFAULT_PEDALS.delay.mix, 0, 1)
    },
    reverb: { on: reverb.on === true },
    goodizer: {
      on: goodizer.on === true,
      mode: ['A', 'B', 'C', 'D'].includes(goodizer.mode) ? goodizer.mode : 'A',
      amount: clamp(goodizer.amount ?? DEFAULT_PEDALS.goodizer.amount, 0, 1)
    }
  };
}

/** 把踏板链写回轨道：默认同步 eq3 到 mix.eq；修改非 EQ 踏板时可传 { syncEq3: false } 保留自定义 8 段参数均衡。 */
export function applyPedalsToTrack(track, pedals, { syncEq3 = true } = {}) {
  const normalized = normalizePedals(pedals);
  track.pedals = normalized;
  if (syncEq3) {
    track.mix = { ...(track.mix || {}), eq: normalized.eq3.on ? pedalEqBands(normalized.eq3) : [], bypassEq: !normalized.eq3.on };
  }
  return track;
}

export const PEDAL_PRESETS = [
  { id: 'clean', name: '清音', en: 'Clean', eq3: { low: 1, mid: 0, high: 2 }, comp: { threshold: -20, ratio: 2, makeup: 1.5 }, amp: { drive: 0.08, level: 0.85, cab: 'open' }, gate: { on: false }, reverb: 0.12 },
  { id: 'warm', name: '温暖清音', en: 'Warm', eq3: { low: 3, mid: -1, high: 1 }, comp: { threshold: -22, ratio: 2.2, makeup: 2 }, amp: { drive: 0.15, level: 0.8, cab: 'open' }, gate: { on: false }, reverb: 0.18 },
  { id: 'blues', name: '布鲁斯过载', en: 'Blues', eq3: { low: 1, mid: 3, high: -1 }, comp: { threshold: -18, ratio: 3, makeup: 2.5 }, amp: { drive: 0.42, level: 0.72, cab: 'open' }, gate: { on: true, threshold: -60 }, reverb: 0.22 },
  { id: 'crunch', name: '经典摇滚', en: 'Crunch', eq3: { low: 0, mid: 2, high: 1 }, comp: { threshold: -16, ratio: 4, makeup: 3 }, amp: { drive: 0.6, level: 0.62, cab: 'closed' }, gate: { on: true, threshold: -55 }, reverb: 0.2 },
  { id: 'lead', name: '高增益主音', en: 'Lead', eq3: { low: -1, mid: 4, high: 2 }, comp: { threshold: -14, ratio: 6, makeup: 2 }, amp: { drive: 0.82, level: 0.52, cab: 'closed' }, gate: { on: true, threshold: -48, release: 0.06 }, reverb: 0.28 },
  { id: 'fuzz', name: '毛刺模糊', en: 'Fuzz', eq3: { low: -3, mid: 5, high: -2 }, comp: { threshold: -12, ratio: 8, makeup: 0 }, amp: { drive: 1, level: 0.42, cab: 'closed' }, gate: { on: true, threshold: -46, release: 0.05 }, reverb: 0.16 },
  { id: 'ambient', name: '环境空间', en: 'Ambient', eq3: { low: 2, mid: -2, high: 3 }, comp: { threshold: -26, ratio: 1.6, makeup: 1 }, amp: { drive: 0.05, level: 0.9, cab: 'direct' }, gate: { on: false }, reverb: 0.55 },
  { id: 'lofi', name: '低保真', en: 'Lo-Fi', eq3: { low: -2, mid: 1, high: -8 }, comp: { threshold: -20, ratio: 3.5, makeup: 2 }, amp: { drive: 0.35, level: 0.7, cab: 'direct' }, gate: { on: true, threshold: -52 }, reverb: 0.3 },
  { id: 'bypass', name: '直通', en: 'Bypass', eq3: { low: 0, mid: 0, high: 0 }, comp: { threshold: -18, ratio: 1, makeup: 0 }, amp: { drive: 0, level: 1, cab: 'direct' }, gate: { on: false }, reverb: 0 }
];

const MIX_DEFAULTS = { compThreshold: -18, compRatio: 2.5, compAttack: 0.008, compRelease: 0.18, compKnee: 6, compMakeup: 0, compMix: 1, send: 0 };

export function applyPreset(track, presetId) {
  const preset = PEDAL_PRESETS.find((item) => item.id === presetId);
  if (!preset) return false;
  const pedals = normalizePedals(track.pedals);
  pedals.eq3 = { on: preset.eq3.low !== 0 || preset.eq3.mid !== 0 || preset.eq3.high !== 0, ...preset.eq3 };
  pedals.gate = { on: preset.gate.on === true, release: preset.gate.release ?? pedals.gate.release, threshold: preset.gate.threshold ?? pedals.gate.threshold };
  pedals.amp = { on: preset.amp.drive > 0.02, cab: preset.amp.cab, drive: preset.amp.drive, level: preset.amp.level, bass: pedals.amp.bass, mid: pedals.amp.mid, treble: pedals.amp.treble };
  pedals.reverb = { on: preset.reverb > 0.001 };
  track.pedals = pedals;
  track.mix = {
    ...(track.mix || {}),
    ...MIX_DEFAULTS,
    compThreshold: preset.comp.threshold,
    compRatio: preset.comp.ratio,
    compMakeup: preset.comp.makeup,
    send: preset.reverb
  };
  applyPedalsToTrack(track, pedals, { syncEq3: true });
  track.pedalPreset = preset.id;
  return true;
}

/** ADSR 踏板直接改合成器的 ENV1 节点；没有合成器时返回 false。 */
export function applyAdsr(track, adsr) {
  if (!track.synth?.nodes) return false;
  const env = track.synth.nodes.find((node) => node.type === 'envelope');
  if (!env) return false;
  const normalized = normalizePedals(track.pedals).adsr;
  env.attack = adsr.attack ?? normalized.attack;
  env.decay = adsr.decay ?? normalized.decay;
  env.sustain = adsr.sustain ?? normalized.sustain;
  env.release = adsr.release ?? normalized.release;
  return true;
}

export function readAdsr(track) {
  const env = track.synth?.nodes?.find((node) => node.type === 'envelope');
  const pedals = normalizePedals(track.pedals);
  return env ? { on: pedals.adsr.on, attack: env.attack, decay: env.decay, sustain: env.sustain, release: env.release } : pedals.adsr;
}
