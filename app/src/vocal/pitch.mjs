// 歌声的音高轨迹与大师级全自动调教引擎（14 款多元曲风 + XY 情绪盘 + 滑音/过冲/转音/Hard-Tune/换气）：
// 支持连音滑音（portamento）、起音短滑音（しゃくり / scoop-in）、尾音自然下坠（fall-off）、
// R&B/国风转音（melisma）、未来电音硬锁（hardTune）、颤音（vibrato）、自动呼气（autoBreath）与自动张口度（autoOpen）。

import { curveAt, normalizeCurve } from './articulation.mjs';

export const DEFAULT_VOCAL_STYLE = Object.freeze({
  portamento: 0.06,   // 从前一个音滑到本音所需秒数（0 = 不滑）
  vibratoRate: 5.4,   // Hz
  vibratoDepth: 0.22, // 半音
  vibratoDelay: 0.18, // 起音后多久开始颤音
  attack: 0.02,       // 音头淡入
  release: 0.08,      // 音尾淡出
  autoVibrato: true,  // 自动颤音（长音自然绽放，短音保持纯净）
  autoBreath: true,   // 自动呼气（乐句起头/收尾气口自然带入呼吸感）
  autoOpen: true,     // 自动开阔度（随音高与力度动态调节张口明亮度）
  autoScoop: true     // AI 自动起音短滑音与尾音自然收束
});

export const CLEAR_LEAD_STYLE = Object.freeze({
  preset: 'clear-lead',
  portamento: 0.024,
  vibratoRate: 5.6,
  vibratoDepth: 0.10,
  vibratoDelay: 0.28,
  attack: 0.009,
  release: 0.038,
  autoVibrato: true,
  autoBreath: true,
  autoOpen: true,
  autoScoop: false
});

export const VOCAL_STYLE_CATEGORIES = Object.freeze([
  { id: 'all', name: '全部风格' },
  { id: 'pop', name: '流行·疾走' },
  { id: 'emotion', name: '抒情·国风' },
  { id: 'stage', name: '摇滚·戏剧' },
  { id: 'stylized', name: '灵魂·电音' }
]);

export const VOCAL_STYLE_PRESETS = Object.freeze({
  'synthv-ai': Object.freeze({
    preset: 'synthv-ai',
    category: 'pop',
    accent: '#5fd4ff',
    badge: '全自动',
    label: 'AI 拟真 · 灵魂全自动',
    shortName: 'AI 拟真',
    hint: '人类级自然起音短滑音、有机换气、尾音柔滑下坠与动态颤音',
    portamento: 0.048,
    vibratoRate: 5.5,
    vibratoDepth: 0.20,
    vibratoDelay: 0.20,
    attack: 0.011,
    release: 0.055,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.6,
    scoopSec: 0.048,
    overshoot: 0.08,
    fallSemis: -0.45,
    tensionBoost: 1.4,
    breathBias: 0,
    openBias: 0.02,
    melisma: 'none',
    hardTune: false
  }),
  hyperpop: Object.freeze({
    preset: 'hyperpop',
    category: 'pop',
    accent: '#ff6f9c',
    badge: '术力口',
    label: '疾走术力口 · 高能电音',
    shortName: '疾走术力口',
    hint: '利落起音上滑、清脆咬字微过冲、高张力明亮流行主唱',
    portamento: 0.032,
    vibratoRate: 6.1,
    vibratoDepth: 0.17,
    vibratoDelay: 0.22,
    attack: 0.007,
    release: 0.036,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -2.1,
    scoopSec: 0.038,
    overshoot: 0.28,
    fallSemis: -0.35,
    tensionBoost: 2.8,
    breathBias: -0.02,
    openBias: 0.08,
    melisma: 'none',
    hardTune: false
  }),
  yoasobi: Object.freeze({
    preset: 'yoasobi',
    category: 'pop',
    accent: '#58e2c2',
    badge: '夜游疾走',
    label: '夜游疾走 · 清亮切音',
    shortName: '夜游疾走',
    hint: '超敏捷高频咬字、零拖泥带水短连音、都市霓虹晶莹临场感',
    portamento: 0.018,
    vibratoRate: 6.4,
    vibratoDepth: 0.12,
    vibratoDelay: 0.26,
    attack: 0.005,
    release: 0.026,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.1,
    scoopSec: 0.026,
    overshoot: 0.16,
    fallSemis: -0.22,
    tensionBoost: 2.2,
    breathBias: -0.01,
    openBias: 0.10,
    melisma: 'none',
    hardTune: false
  }),
  'clear-lead': Object.freeze({
    ...CLEAR_LEAD_STYLE,
    category: 'pop',
    accent: '#f5b84b',
    badge: '清澈流行',
    label: '明弦流行 · 透明贴脸',
    shortName: '明弦流行',
    hint: '清澈贴脸的现代流行主唱，音准稳健干脆、极易融入伴奏',
    scoopSemis: 0,
    scoopSec: 0,
    overshoot: 0,
    fallSemis: 0,
    tensionBoost: 1.0,
    breathBias: 0,
    openBias: 0.04,
    melisma: 'none',
    hardTune: false
  }),
  ballad: Object.freeze({
    preset: 'ballad',
    category: 'emotion',
    accent: '#9fb4ff',
    badge: '抒情气声',
    label: '治愈抒情 · 温柔气声',
    shortName: '治愈抒情',
    hint: '柔滑连音、深情渐进颤音、充沛呼吸感与叹息式句尾回落',
    portamento: 0.078,
    vibratoRate: 5.0,
    vibratoDepth: 0.27,
    vibratoDelay: 0.16,
    attack: 0.018,
    release: 0.088,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.3,
    scoopSec: 0.060,
    overshoot: 0,
    fallSemis: -0.55,
    tensionBoost: -0.6,
    breathBias: 0.12,
    openBias: -0.06,
    melisma: 'none',
    hardTune: false
  }),
  guofeng: Object.freeze({
    preset: 'guofeng',
    category: 'emotion',
    accent: '#e87a64',
    badge: '国风戏韵',
    label: '国风戏韵 · 婉转拖腔',
    shortName: '国风戏韵',
    hint: '中式戏腔上挑拐音、长音婉转细密小颤与飘逸清扬收尾',
    portamento: 0.068,
    vibratoRate: 6.6,
    vibratoDepth: 0.25,
    vibratoDelay: 0.14,
    attack: 0.014,
    release: 0.078,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.9,
    scoopSec: 0.056,
    overshoot: 0.22,
    fallSemis: 0.35,
    tensionBoost: 0.8,
    breathBias: 0.08,
    openBias: 0.02,
    melisma: 'guofeng',
    hardTune: false
  }),
  ethereal: Object.freeze({
    preset: 'ethereal',
    category: 'emotion',
    accent: '#c59bff',
    badge: '空灵仙音',
    label: '空灵仙音 · 梦幻飘渺',
    shortName: '空灵仙音',
    hint: '羽柔无棱角起音、飘渺空气假声感、轻盈悬浮式微颤',
    portamento: 0.095,
    vibratoRate: 4.8,
    vibratoDepth: 0.16,
    vibratoDelay: 0.24,
    attack: 0.032,
    release: 0.12,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -0.9,
    scoopSec: 0.072,
    overshoot: 0,
    fallSemis: -0.30,
    tensionBoost: -1.4,
    breathBias: 0.24,
    openBias: -0.10,
    melisma: 'none',
    hardTune: false
  }),
  'whisper-asmr': Object.freeze({
    preset: 'whisper-asmr',
    category: 'emotion',
    accent: '#e0b8ff',
    badge: '耳语叙事',
    label: '耳语叙事 · 贴耳轻唱',
    shortName: '耳语轻唱',
    hint: '极近场温柔轻语、细腻高气声比例与轻柔气息停顿',
    portamento: 0.054,
    vibratoRate: 4.5,
    vibratoDepth: 0.09,
    vibratoDelay: 0.30,
    attack: 0.024,
    release: 0.095,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -0.65,
    scoopSec: 0.052,
    overshoot: 0,
    fallSemis: -0.40,
    tensionBoost: -2.0,
    breathBias: 0.34,
    openBias: -0.16,
    melisma: 'none',
    hardTune: false
  }),
  rock: Object.freeze({
    preset: 'rock',
    category: 'stage',
    accent: '#ff8247',
    badge: '燃系摇滚',
    label: '燃系摇滚 · 嘶鸣张力',
    shortName: '燃系摇滚',
    hint: '强力大跨度起音上冲、高胸声张力爆发与热烈尾音颤音',
    portamento: 0.028,
    vibratoRate: 6.3,
    vibratoDepth: 0.26,
    vibratoDelay: 0.17,
    attack: 0.006,
    release: 0.032,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -2.4,
    scoopSec: 0.036,
    overshoot: 0.36,
    fallSemis: -0.45,
    tensionBoost: 3.6,
    breathBias: 0.02,
    openBias: 0.12,
    melisma: 'none',
    hardTune: false
  }),
  'opera-drama': Object.freeze({
    preset: 'opera-drama',
    category: 'stage',
    accent: '#f0c45c',
    badge: '交响美声',
    label: '交响美声 · 戏剧歌剧',
    shortName: '交响美声',
    hint: '宽幅饱满共鸣张口、宏大稳健歌剧颤音与剧场级强弱起伏',
    portamento: 0.062,
    vibratoRate: 5.7,
    vibratoDepth: 0.44,
    vibratoDelay: 0.12,
    attack: 0.016,
    release: 0.085,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.2,
    scoopSec: 0.052,
    overshoot: 0.12,
    fallSemis: -0.25,
    tensionBoost: 2.0,
    breathBias: -0.04,
    openBias: 0.16,
    melisma: 'none',
    hardTune: false
  }),
  'rnb-soul': Object.freeze({
    preset: 'rnb-soul',
    category: 'stylized',
    accent: '#f59c42',
    badge: 'R&B 转音',
    label: 'R&B / Soul · 丝滑转音',
    shortName: 'R&B 转音',
    hint: '长音自动融入丝滑灵魂转音拐折、丝绒圆润中频与松弛律动',
    portamento: 0.082,
    vibratoRate: 5.3,
    vibratoDepth: 0.24,
    vibratoDelay: 0.20,
    attack: 0.015,
    release: 0.072,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.75,
    scoopSec: 0.058,
    overshoot: 0.14,
    fallSemis: -0.68,
    tensionBoost: -0.2,
    breathBias: 0.10,
    openBias: -0.02,
    melisma: 'rnb',
    hardTune: false
  }),
  'jazz-citypop': Object.freeze({
    preset: 'jazz-citypop',
    category: 'stylized',
    accent: '#6ad9a8',
    badge: 'CityPop',
    label: 'CityPop / 爵士 · 慵懒微醺',
    shortName: 'CityPop 爵士',
    hint: '复古都市微滑进拍、温暖丝滑中频与随性爵士尾音下滑',
    portamento: 0.072,
    vibratoRate: 5.1,
    vibratoDepth: 0.18,
    vibratoDelay: 0.24,
    attack: 0.015,
    release: 0.068,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -1.45,
    scoopSec: 0.055,
    overshoot: 0.06,
    fallSemis: -0.75,
    tensionBoost: -0.5,
    breathBias: 0.09,
    openBias: -0.04,
    melisma: 'none',
    hardTune: false
  }),
  'hard-tune': Object.freeze({
    preset: 'hard-tune',
    category: 'stylized',
    accent: '#42e3ff',
    badge: '电音锁音',
    label: '未来电音 · 机械锁音',
    shortName: '电音锁音',
    hint: '零滑音阶梯 Hard-Tune 音准硬锁、冷峻未来电子流行质感',
    portamento: 0,
    vibratoRate: 0,
    vibratoDepth: 0,
    vibratoDelay: 1.5,
    attack: 0.004,
    release: 0.024,
    autoVibrato: false,
    autoBreath: false,
    autoOpen: true,
    autoScoop: false,
    scoopSemis: 0,
    scoopSec: 0,
    overshoot: 0,
    fallSemis: 0,
    tensionBoost: 3.0,
    breathBias: -0.08,
    openBias: 0.14,
    melisma: 'none',
    hardTune: true
  }),
  source: Object.freeze({
    ...DEFAULT_VOCAL_STYLE,
    preset: 'source',
    category: 'pop',
    accent: '#98a4b8',
    badge: '原生直出',
    label: '原声直出 · 零修饰',
    shortName: '原声直出',
    hint: '保留声库原生录音质感与自然微表情，不做额外风格渲染',
    autoScoop: false,
    scoopSemis: 0,
    scoopSec: 0,
    overshoot: 0,
    fallSemis: 0,
    tensionBoost: 0,
    breathBias: 0,
    openBias: 0,
    melisma: 'none',
    hardTune: false
  })
});

export function presetStyleFor(id) {
  if (id && VOCAL_STYLE_PRESETS[id]) return { ...VOCAL_STYLE_PRESETS[id] };
  return { ...VOCAL_STYLE_PRESETS.source };
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function normalizeVocalStyle(style) {
  const source = style && typeof style === 'object' ? style : {};
  const presetObj = source.preset && VOCAL_STYLE_PRESETS[source.preset]
    ? VOCAL_STYLE_PRESETS[source.preset]
    : (source.preset === CLEAR_LEAD_STYLE.preset ? CLEAR_LEAD_STYLE : DEFAULT_VOCAL_STYLE);
  const output = { ...DEFAULT_VOCAL_STYLE, ...presetObj };
  if (source.preset && VOCAL_STYLE_PRESETS[source.preset]) output.preset = source.preset;
  else if (source.preset === CLEAR_LEAD_STYLE.preset) output.preset = CLEAR_LEAD_STYLE.preset;
  else delete output.preset;

  // 若输入已由 normalizeVocalStyle 调制过且 preset 一致，则未被动过的字段先还原回未调制基准值，
  // 保证 normalizeVocalStyle(normalizeVocalStyle(x)) 严格幂等，且拖动/归中情绪 XY 盘绝不复利漂移。
  const snap = source._moodSnapshot && typeof source._moodSnapshot === 'object'
    && (source._moodSnapshot.preset ?? null) === (output.preset ?? null)
    ? source._moodSnapshot
    : null;
  const pickBase = (key, fallback) => {
    const raw = Number(source[key]);
    if (!Number.isFinite(raw)) return fallback;
    if (snap && snap.base && snap.modulated && Number.isFinite(Number(snap.base[key])) && Number.isFinite(Number(snap.modulated[key]))) {
      if (Math.abs(raw - Number(snap.modulated[key])) < 1e-6) return Number(snap.base[key]);
    }
    return raw;
  };

  for (const key of Object.keys(DEFAULT_VOCAL_STYLE)) {
    const fallback = presetObj[key] !== undefined ? presetObj[key] : DEFAULT_VOCAL_STYLE[key];
    if (typeof fallback === 'boolean') {
      output[key] = source[key] === undefined ? fallback : Boolean(source[key]);
      continue;
    }
    output[key] = pickBase(key, fallback);
  }

  // XY 情绪调音盘（可选，默认 0.5 中性，确保向后兼容旧工程与单测）
  const hasEnergy = Number.isFinite(Number(source.moodEnergy));
  const hasAir = Number.isFinite(Number(source.moodAir));
  const moodEnergy = hasEnergy ? clamp(Number(source.moodEnergy), 0, 1) : 0.5;
  const moodAir = hasAir ? clamp(Number(source.moodAir), 0, 1) : 0.5;
  output.moodEnergy = moodEnergy;
  output.moodAir = moodAir;
  const energyDelta = moodEnergy - 0.5; // -0.5 .. +0.5
  const airDelta = moodAir - 0.5;       // -0.5 .. +0.5

  output.hardTune = source.hardTune !== undefined ? Boolean(source.hardTune) : Boolean(presetObj.hardTune);
  output.melisma = typeof source.melisma === 'string' ? source.melisma : (presetObj.melisma || 'none');

  const basePortamento = output.portamento;
  const baseVibratoRate = output.vibratoRate;
  const baseVibratoDepth = output.vibratoDepth;
  const baseAttack = output.attack;
  const baseRelease = output.release;
  const baseScoop = pickBase('scoopSemis', presetObj.scoopSemis ?? (output.autoScoop ? -1.4 : 0));
  const baseOvershoot = pickBase('overshoot', presetObj.overshoot ?? 0);
  const baseTension = pickBase('tensionBoost', presetObj.tensionBoost ?? 0);
  const baseBreathBias = pickBase('breathBias', presetObj.breathBias ?? 0);
  const baseOpenBias = pickBase('openBias', presetObj.openBias ?? 0);

  if (output.hardTune) {
    output.portamento = 0;
    output.vibratoDepth = 0;
    output.autoScoop = false;
  } else {
    output.portamento = clamp(basePortamento * (1 - energyDelta * 0.35 + airDelta * 0.25), 0, 0.6);
    output.vibratoRate = clamp(baseVibratoRate + energyDelta * 0.9 - airDelta * 0.4, 0, 12);
    output.vibratoDepth = clamp(baseVibratoDepth * (1 + airDelta * 0.55 + energyDelta * 0.22), 0, 1.2);
  }
  output.vibratoDelay = clamp(output.vibratoDelay, 0, 1.5);
  output.attack = clamp(baseAttack * (1 - energyDelta * 0.45 + airDelta * 0.35), 0.003, 0.3);
  output.release = clamp(baseRelease * (1 + airDelta * 0.4), 0.012, 1);

  // 透传预设的高级调教特征（起音滑音/过冲/尾音下坠/张力/气声偏置/开阔度偏置）
  output.scoopSemis = output.hardTune ? 0 : Number((baseScoop * (1 + energyDelta * 0.45)).toFixed(3));
  output.scoopSec = output.hardTune ? 0 : (Number.isFinite(Number(source.scoopSec)) ? Number(source.scoopSec) : (presetObj.scoopSec ?? (output.autoScoop ? 0.044 : 0)));
  output.overshoot = output.hardTune ? 0 : Number(clamp(baseOvershoot + Math.max(0, energyDelta) * 0.16, 0, 0.6).toFixed(3));
  output.fallSemis = output.hardTune ? 0 : (Number.isFinite(Number(source.fallSemis)) ? Number(source.fallSemis) : (presetObj.fallSemis ?? (output.autoScoop ? -0.35 : 0)));
  output.tensionBoost = Number(clamp(baseTension + energyDelta * 3.0 - airDelta * 1.2, -4, 6).toFixed(2));
  output.breathBias = Number(clamp(baseBreathBias + airDelta * 0.36 - Math.max(0, energyDelta) * 0.08, -0.15, 0.55).toFixed(3));
  output.openBias = Number(clamp(baseOpenBias + energyDelta * 0.22 - airDelta * 0.14, -0.3, 0.3).toFixed(3));

  output._moodSnapshot = {
    preset: output.preset ?? null,
    base: {
      portamento: basePortamento,
      vibratoRate: baseVibratoRate,
      vibratoDepth: baseVibratoDepth,
      attack: baseAttack,
      release: baseRelease,
      scoopSemis: baseScoop,
      overshoot: baseOvershoot,
      tensionBoost: baseTension,
      breathBias: baseBreathBias,
      openBias: baseOpenBias
    },
    modulated: {
      portamento: output.portamento,
      vibratoRate: output.vibratoRate,
      vibratoDepth: output.vibratoDepth,
      attack: output.attack,
      release: output.release,
      scoopSemis: output.scoopSemis,
      overshoot: output.overshoot,
      tensionBoost: output.tensionBoost,
      breathBias: output.breathBias,
      openBias: output.openBias
    }
  };
  return output;
}

/**
 * 给定音符序列，返回每个音符的起始/结束时间与音高曲线参数（含自动起音短滑音、转音弯折、Hard-Tune 硬锁与尾音自然下坠）。
 */
export function planPitchCurve(notes, style) {
  const settings = normalizeVocalStyle(style);
  const useAutoScoop = Boolean(!settings.hardTune && settings.autoScoop && settings.scoopSemis && settings.scoopSec > 0);
  return notes.map((note, index) => {
    const previous = index > 0 ? notes[index - 1] : null;
    const next = index < notes.length - 1 ? notes[index + 1] : null;
    const gap = previous ? note.start - (previous.start + previous.duration) : Infinity;
    const gapAfter = next ? next.start - (note.start + note.duration) : Infinity;
    const connected = settings.hardTune
      ? false
      : settings.preset === 'clear-lead'
        ? gap >= -0.025 && gap <= 0.05 && Math.abs((previous?.pitch ?? note.pitch) - note.pitch) <= 5
        : gap <= 0.12;
    const glide = previous && connected ? settings.portamento : 0;
    const fromPitch = glide > 0 ? previous.pitch : note.pitch;

    const upwardLeap = previous ? note.pitch - previous.pitch : 0;
    const isPhraseStart = gap > 0.22;
    let scoopSemis = 0;
    let scoopSec = 0;
    let overshoot = 0;
    if (useAutoScoop && note.duration >= 0.18 && !(Array.isArray(note.pitCurve) && note.pitCurve.length)) {
      if (isPhraseStart) {
        scoopSemis = settings.scoopSemis;
        scoopSec = Math.min(settings.scoopSec, note.duration * 0.24);
      } else if (upwardLeap >= 3) {
        scoopSemis = Math.max(-2.6, settings.scoopSemis * (0.75 + Math.min(0.45, upwardLeap * 0.06)));
        scoopSec = Math.min(settings.scoopSec * 0.9, note.duration * 0.22);
        overshoot = settings.overshoot || 0;
      }
    }

    // 乐句收尾长音（>= 0.55s 且后有气口）：结尾 18% 自然下坠或国风轻挑
    const fallSemis = useAutoScoop && gapAfter > 0.22 && note.duration >= 0.55 && !note.pit && !(Array.isArray(note.pitCurve) && note.pitCurve.length)
      ? (settings.fallSemis || 0)
      : 0;

    // R&B / 国风自动转音装饰（Melisma）：仅在较长音且无手绘 pitCurve 时生效
    let melisma = 'none';
    if (!settings.hardTune && settings.melisma && settings.melisma !== 'none' && note.duration >= 0.48 && !note.pit && !(Array.isArray(note.pitCurve) && note.pitCurve.length)) {
      melisma = settings.melisma;
    }

    return {
      start: note.start,
      end: note.start + note.duration,
      pitch: note.pitch,
      glide,
      fromPitch,
      scoopSemis,
      scoopSec,
      overshoot,
      fallSemis,
      melisma,
      hardTune: settings.hardTune,
      bend: Array.isArray(note.drift) ? note.drift.slice().sort((a, b) => a.offset - b.offset) : [],
      pitCurve: normalizeCurve(note.pitCurve, 'pitCurve'),
      pit: clamp(Number(note.pit ?? 0), -12, 12),
      vibrato: {
        rate: settings.hardTune ? 0 : clamp(Number(note.vibratoRate ?? settings.vibratoRate), 0, 12),
        depth: settings.hardTune ? 0 : settings.vibratoDepth,
        scale: settings.hardTune ? 0 : clamp(Number(note.vib ?? 1), 0, 2),
        curve: settings.hardTune ? [] : normalizeCurve(note.vibCurve, 'vibCurve'),
        delay: settings.vibratoDelay
      },
      velocity: clamp(Number(note.velocity ?? 0.8), 0, 1)
    };
  });
}

/** 某个时刻（秒）相对音符起点的半音偏移。 */
export function pitchOffsetAt(voice, timeSeconds) {
  if (!voice || !Number.isFinite(timeSeconds) || !Number.isFinite(voice.start) || !Number.isFinite(voice.end)) return 0;
  const local = timeSeconds - voice.start;
  const duration = Math.max(0.01, voice.end - voice.start);
  const progress = clamp(local / duration, 0, 1);

  if (voice.hardTune) {
    // 未来电音机械锁音：除明确手绘曲线外强制归零，手绘曲线按半音阶梯量化
    let hard = 0;
    if (voice.pitCurve?.length) hard += Math.round(curveAt(voice.pitCurve, progress, 0));
    else if (Number.isFinite(voice.pit) && voice.pit) hard += Math.round(voice.pit);
    return Number.isFinite(hard) ? clamp(hard, -24, 24) : 0;
  }

  let offset = 0;

  if (voice.glide > 0 && local < voice.glide) {
    const t = clamp(local / voice.glide, 0, 1);
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
    offset += (voice.fromPitch - voice.pitch) * (1 - ease);
  }

  // 起音短滑音（しゃくり）+ 疾走流行微过冲
  if (voice.scoopSec > 0 && voice.scoopSemis && local >= 0 && local < voice.scoopSec * 1.8) {
    if (local < voice.scoopSec) {
      const t = clamp(local / voice.scoopSec, 0, 1);
      const curve = 1 - Math.pow(1 - t, 2.4);
      offset += voice.scoopSemis * (1 - curve);
    }
    if (voice.overshoot && local >= voice.scoopSec * 0.7 && local < voice.scoopSec * 1.8) {
      const p = clamp((local - voice.scoopSec * 0.7) / (voice.scoopSec * 1.1), 0, 1);
      offset += voice.overshoot * Math.sin(Math.PI * p);
    }
  }

  // R&B / 国风细腻转音装饰（中后段优雅弯折）
  if (voice.melisma === 'rnb' && progress > 0.52 && progress < 0.86) {
    const u = (progress - 0.52) / 0.34;
    // 经典 R&B 三音小回旋：微上扬 +2 半音后柔滑回落至 -0.35 半音再归位
    offset += Math.sin(u * Math.PI) * (0.95 * Math.sin(u * Math.PI * 2) - 0.28);
  } else if (voice.melisma === 'guofeng' && progress > 0.42 && progress < 0.88) {
    const u = (progress - 0.42) / 0.46;
    // 国风戏腔小拐音：轻挑大二度余韵后优雅回落
    offset += Math.sin(u * Math.PI) * (0.85 * Math.sin(u * Math.PI * 1.5) + 0.18);
  }

  const depth = Math.min(1.6, voice.vibrato.depth * curveAt(voice.vibrato.curve, progress, voice.vibrato.scale ?? 1));
  if (depth > 0 && local > voice.vibrato.delay) {
    const fade = clamp((local - voice.vibrato.delay) / 0.12, 0, 1);
    const grow = clamp(local / Math.max(0.35, duration), 0, 1) * 0.4 + 0.75;
    offset += Math.sin(2 * Math.PI * voice.vibrato.rate * local) * depth * fade * grow;
  }

  if (voice.pitCurve?.length) {
    offset += curveAt(voice.pitCurve, progress, 0);
  } else if (voice.pit) {
    const from = duration * 0.45;
    if (local > from) {
      const t = clamp((local - from) / Math.max(0.02, duration - from), 0, 1);
      offset += voice.pit * (0.5 - 0.5 * Math.cos(Math.PI * t));
    }
  } else if (voice.fallSemis && progress > 0.82) {
    const t = clamp((progress - 0.82) / 0.18, 0, 1);
    offset += voice.fallSemis * (t * t);
  }

  if (Array.isArray(voice.bend) && voice.bend.length) {
    // 分段线性插值弯音轨迹（而非累加所有历史弯音点导致漂移）
    let prev = null;
    let next = null;
    for (const point of voice.bend) {
      if (!point || !Number.isFinite(point.offset)) continue;
      if (point.offset <= local + 1e-6) prev = point;
      else { next = point; break; }
    }
    if (prev && next) {
      const span = Math.max(1e-6, next.offset - prev.offset);
      const frac = clamp((local - prev.offset) / span, 0, 1);
      const pv = Number.isFinite(Number(prev.value)) ? Number(prev.value) : 0;
      const nv = Number.isFinite(Number(next.value)) ? Number(next.value) : 0;
      offset += pv + (nv - pv) * frac;
    } else if (prev) {
      offset += Number.isFinite(Number(prev.value)) ? Number(prev.value) : 0;
    }
  }
  return Number.isFinite(offset) ? clamp(offset, -24, 24) : 0;
}

/**
 * 自动歌姬表情规划器（自动颤音 + 自动呼气 + 自动开阔度）。
 * 仅补全未手动指定的参数，绝不覆盖用户已经手绘或手动调整过的表情值。
 */
export function applyAutoVocalExpression(notes, style) {
  const settings = normalizeVocalStyle(style);
  if (!Array.isArray(notes) || !notes.length) return [];
  const breathBias = settings.breathBias || 0;
  const openBias = settings.openBias || 0;

  return notes.map((note, index) => {
    const prev = index > 0 ? notes[index - 1] : null;
    const next = index < notes.length - 1 ? notes[index + 1] : null;
    const dur = Math.max(0.01, Number(note.duration) || 0.25);
    const pitch = Number(note.pitch ?? 60);
    const vel = clamp(Number(note.velocity ?? 0.8), 0, 1);
    const gapBefore = prev ? note.start - (prev.start + prev.duration) : Infinity;
    const gapAfter = next ? next.start - (note.start + dur) : Infinity;
    const out = { ...note };

    // 1) 自动颤音：短音干净稳准，中长音逐渐绽放自然颤音曲线（Hard-Tune 禁用颤音）
    if (settings.hardTune && !Number.isFinite(note.vib)) {
      out.vib = 0;
    } else if (settings.autoVibrato && !Number.isFinite(note.vib) && !(Array.isArray(note.vibCurve) && note.vibCurve.length)) {
      if (dur < 0.36) {
        out.vib = 0.08;
      } else if (dur < 0.72) {
        out.vib = Number((0.45 + (dur - 0.36) * 1.35).toFixed(2));
      } else {
        out.vib = Number(clamp(1.0 + (dur - 0.72) * 0.25, 1.0, 1.38).toFixed(2));
        out.vibCurve = [
          { at: 0.0, value: 0.0 },
          { at: 0.28, value: 0.15 },
          { at: 0.56, value: 0.92 },
          { at: 0.82, value: 1.08 },
          { at: 1.0, value: 0.62 }
        ];
      }
    }

    // 2) 自动呼气：乐句起头、长尾收束气口与轻柔低力度音符自然带入呼吸感
    if (settings.autoBreath && !Number.isFinite(note.breath)) {
      const isBallad = settings.preset === 'ballad';
      let b = (isBallad ? 0.14 : 0.06) + Math.max(0, breathBias);
      if (gapBefore >= 0.26) b = Math.max(b, clamp(0.22 + Math.min(0.18, gapBefore * 0.16) + breathBias * 0.5, 0.22, 0.55));
      if (gapAfter >= 0.22 && dur >= 0.45) b = Math.max(b, clamp(0.20 + Math.min(0.16, dur * 0.08) + breathBias * 0.5, 0.20, 0.52));
      if (vel < 0.55) b = Math.max(b, 0.18 + Math.max(0, breathBias * 0.5));
      out.breath = Number(clamp(b, 0, 0.85).toFixed(2));
    }

    // 3) 自动开阔度：正常高强音保持 0.92–1.00 全开阔清晰咬字，低音轻声温和收敛到 0.72–0.86，不再闷糊
    if (settings.autoOpen && !Number.isFinite(note.open)) {
      const pitchNorm = clamp((pitch - 50) / 26, 0, 1);
      const brightBias = (settings.preset === 'hyperpop' || settings.preset === 'rock') ? 0.08 : openBias;
      const openVal = 0.62 + brightBias + pitchNorm * 0.24 + vel * 0.18;
      out.open = Number(clamp(openVal, 0.54, 1.0).toFixed(2));
    }
    return out;
  });
}

/**
 * 智能多语种歌词分词器：
 * 直接粘贴一整段中文、日文假名或英文歌词（无需手动敲空格），自动按音节切分并识别主导语种。
 */
export function tokenizeSmartLyrics(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { tokens: [], language: 'ja' };
  const cleaned = text.replace(/[，。！？、；：""''（）()【】\[\]《》<>…·—~,.!?;:]+/g, ' ').trim();
  const smallKana = new Set(['ゃ', 'ゅ', 'ょ', 'ぁ', 'ぃ', 'ぅ', 'ぇ', 'ぉ', 'ャ', 'ュ', 'ョ', 'ァ', 'ィ', 'ゥ', 'ェ', 'ォ']);
  const tokens = [];
  let zhCount = 0;
  let jaCount = 0;
  let enCount = 0;

  for (const chunk of cleaned.split(/\s+/).filter(Boolean)) {
    // 若用户本身就用空格分好了短词（例如 "ka ki ku" 或 "月 の 窓"），保留拉丁词完整，对连续 CJK / 假名自动逐拍拆分
    if (/^[a-zA-Z0-9'-]+$/.test(chunk)) {
      tokens.push(chunk);
      enCount += 1;
      continue;
    }
    let buf = '';
    const chars = Array.from(chunk);
    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      const isKana = /[\u3040-\u30ff]/.test(ch);
      const isHan = /[\u4e00-\u9fff]/.test(ch);
      if (isKana) {
        if (buf) { tokens.push(buf); buf = ''; }
        jaCount += 1;
        const next = chars[i + 1];
        if (next && smallKana.has(next)) {
          tokens.push(ch + next);
          i += 1;
        } else {
          tokens.push(ch);
        }
      } else if (isHan) {
        if (buf) { tokens.push(buf); buf = ''; }
        zhCount += 1;
        tokens.push(ch);
      } else if (/[a-zA-Z0-9'-]/.test(ch)) {
        buf += ch;
        enCount += 1;
      }
    }
    if (buf) tokens.push(buf);
  }

  let language = 'ja';
  if (jaCount > 0 && jaCount >= zhCount * 0.4) language = 'ja';
  else if (zhCount > 0 && zhCount >= enCount) language = 'zh';
  else if (enCount > 0 && zhCount === 0 && jaCount === 0) language = 'en';

  return { tokens, language };
}

/** 渲染用的振幅包络（0..1）：音头淡入、音尾淡出，超出的部分交给释放。 */
export function gainAt(voice, timeSeconds, style) {
  const settings = normalizeVocalStyle(style);
  const local = timeSeconds - voice.start;
  const duration = Math.max(0.01, voice.end - voice.start);
  let gain = 1;
  if (local < settings.attack) gain = Math.max(0, local / Math.max(1e-4, settings.attack));
  const tail = duration - local;
  if (tail < settings.release * 0.5) gain *= clamp(tail / Math.max(1e-4, settings.release * 0.5), 0, 1);
  return clamp(gain, 0, 1) * (0.35 + 0.65 * voice.velocity);
}
