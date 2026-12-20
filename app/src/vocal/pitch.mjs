// 歌声的音高轨迹与 SynthV AI / DECO*27 风格自动调教引擎：
// 支持连音滑音（portamento）、起音短滑音（しゃくり / scoop-in）、尾音自然下坠（fall-off）、
// 颤音（vibrato）、自动呼气（autoBreath）与自动张口度（autoOpen）。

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
  autoScoop: true     // SynthV AI 自动起音短滑音与尾音自然收束
});

export const CLEAR_LEAD_STYLE = Object.freeze({
  preset: 'clear-lead',
  portamento: .024,
  vibratoRate: 5.6,
  vibratoDepth: .10,
  vibratoDelay: .28,
  attack: .009,
  release: .038,
  autoVibrato: true,
  autoBreath: true,
  autoOpen: true,
  autoScoop: false
});

export const VOCAL_STYLE_PRESETS = Object.freeze({
  'synthv-ai': Object.freeze({
    preset: 'synthv-ai',
    label: 'SynthV AI · 全自动拟真',
    hint: '自动起音短滑音、换气、自然尾音下坠与动态颤音',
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
    fallSemis: -0.45,
    tensionBoost: 1.4
  }),
  deco27: Object.freeze({
    preset: 'deco27',
    label: 'DECO*27 · 疾走电音流行',
    hint: '标志性利落起音上滑、清脆咬字、高张力明亮流行主唱',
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
    tensionBoost: 2.8
  }),
  'clear-lead': Object.freeze({
    ...CLEAR_LEAD_STYLE,
    label: '明弦 · 透明日系流行',
    hint: '清澈贴脸的现代流行主唱，音准稳健干脆',
    scoopSemis: 0,
    scoopSec: 0,
    fallSemis: 0,
    tensionBoost: 1.0
  }),
  ballad: Object.freeze({
    preset: 'ballad',
    label: '日系抒情 · 温柔气声',
    hint: '柔滑连音、深情渐进颤音与细腻换气呼吸感',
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
    fallSemis: -0.55,
    tensionBoost: -0.4
  }),
  rock: Object.freeze({
    preset: 'rock',
    label: '燃系摇滚 · 张力爆发',
    hint: '强力起音上冲、高张力嘶鸣感与爆发颤音',
    portamento: 0.028,
    vibratoRate: 6.3,
    vibratoDepth: 0.24,
    vibratoDelay: 0.18,
    attack: 0.006,
    release: 0.032,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: true,
    scoopSemis: -2.4,
    scoopSec: 0.036,
    overshoot: 0.35,
    fallSemis: -0.4,
    tensionBoost: 3.6
  }),
  source: Object.freeze({
    ...DEFAULT_VOCAL_STYLE,
    preset: 'source',
    label: '原始声库 · 自然直出',
    hint: '保留声库原生音色与自然微表情',
    autoScoop: false,
    scoopSemis: 0,
    scoopSec: 0,
    fallSemis: 0,
    tensionBoost: 0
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

  for (const key of Object.keys(DEFAULT_VOCAL_STYLE)) {
    const fallback = presetObj[key] !== undefined ? presetObj[key] : DEFAULT_VOCAL_STYLE[key];
    if (typeof fallback === 'boolean') {
      output[key] = source[key] === undefined ? fallback : Boolean(source[key]);
      continue;
    }
    const value = Number(source[key]);
    output[key] = Number.isFinite(value) ? value : fallback;
  }
  output.portamento = clamp(output.portamento, 0, 0.6);
  output.vibratoRate = clamp(output.vibratoRate, 0, 12);
  output.vibratoDepth = clamp(output.vibratoDepth, 0, 1.2);
  output.vibratoDelay = clamp(output.vibratoDelay, 0, 1.5);
  output.attack = clamp(output.attack, 0, 0.3);
  output.release = clamp(output.release, 0, 1);
  // 透传预设的高级调教特征（起音滑音/过冲/尾音下坠/张力）
  output.scoopSemis = Number.isFinite(Number(source.scoopSemis)) ? Number(source.scoopSemis) : (presetObj.scoopSemis ?? (output.autoScoop ? -1.4 : 0));
  output.scoopSec = Number.isFinite(Number(source.scoopSec)) ? Number(source.scoopSec) : (presetObj.scoopSec ?? (output.autoScoop ? 0.044 : 0));
  output.overshoot = Number.isFinite(Number(source.overshoot)) ? Number(source.overshoot) : (presetObj.overshoot ?? 0);
  output.fallSemis = Number.isFinite(Number(source.fallSemis)) ? Number(source.fallSemis) : (presetObj.fallSemis ?? (output.autoScoop ? -0.35 : 0));
  output.tensionBoost = Number.isFinite(Number(source.tensionBoost)) ? Number(source.tensionBoost) : (presetObj.tensionBoost ?? 0);
  return output;
}

/**
 * 给定音符序列，返回每个音符的起始/结束时间与音高曲线参数（含自动起音短滑音与尾音自然下坠）。
 */
export function planPitchCurve(notes, style) {
  const settings = normalizeVocalStyle(style);
  const useAutoScoop = Boolean(settings.autoScoop && settings.scoopSemis && settings.scoopSec > 0);
  return notes.map((note, index) => {
    const previous = index > 0 ? notes[index - 1] : null;
    const next = index < notes.length - 1 ? notes[index + 1] : null;
    const gap = previous ? note.start - (previous.start + previous.duration) : Infinity;
    const gapAfter = next ? next.start - (note.start + note.duration) : Infinity;
    const connected = settings.preset === 'clear-lead'
      ? gap >= -0.025 && gap <= 0.05 && Math.abs((previous?.pitch ?? note.pitch) - note.pitch) <= 5
      : gap <= 0.12;
    const glide = previous && connected ? settings.portamento : 0;
    const fromPitch = glide > 0 ? previous.pitch : note.pitch;

    // SynthV AI / DECO*27 起音短滑音（しゃくり）：在乐句首音或上行大跳（>= 3 半音）前加一段利落的短上滑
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
    // 乐句收尾长音（>= 0.55s 且后有气口）：结尾 16% 微微自然下坠（フォール）
    const fallSemis = useAutoScoop && gapAfter > 0.22 && note.duration >= 0.55 && !note.pit && !(Array.isArray(note.pitCurve) && note.pitCurve.length)
      ? (settings.fallSemis || 0)
      : 0;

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
      bend: Array.isArray(note.drift) ? note.drift.slice().sort((a, b) => a.offset - b.offset) : [],
      pitCurve: normalizeCurve(note.pitCurve, 'pitCurve'),
      pit: clamp(Number(note.pit ?? 0), -12, 12),
      vibrato: {
        rate: clamp(Number(note.vibratoRate ?? settings.vibratoRate), 0, 12),
        depth: settings.vibratoDepth,
        scale: clamp(Number(note.vib ?? 1), 0, 2),
        curve: normalizeCurve(note.vibCurve, 'vibCurve'),
        delay: settings.vibratoDelay
      },
      velocity: clamp(Number(note.velocity ?? 0.8), 0, 1)
    };
  });
}

/** 某个时刻（秒）相对音符起点的半音偏移。 */
export function pitchOffsetAt(voice, timeSeconds) {
  const local = timeSeconds - voice.start;
  const duration = Math.max(0.01, voice.end - voice.start);
  let offset = 0;

  if (voice.glide > 0 && local < voice.glide) {
    const t = clamp(local / voice.glide, 0, 1);
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
    offset += (voice.fromPitch - voice.pitch) * (1 - ease);
  }

  // 起音短滑音（しゃくり）+ DECO*27 标志性微过冲
  if (voice.scoopSec > 0 && voice.scoopSemis && local >= 0 && local < voice.scoopSec * 1.8) {
    if (local < voice.scoopSec) {
      const t = clamp(local / voice.scoopSec, 0, 1);
      // 指数加速上扬：前 40% 迅捷上冲，后 60% 精准锁死目标音高
      const curve = 1 - Math.pow(1 - t, 2.4);
      offset += voice.scoopSemis * (1 - curve);
    }
    if (voice.overshoot && local >= voice.scoopSec * 0.7 && local < voice.scoopSec * 1.8) {
      const p = clamp((local - voice.scoopSec * 0.7) / (voice.scoopSec * 1.1), 0, 1);
      offset += voice.overshoot * Math.sin(Math.PI * p);
    }
  }

  const progress = clamp(local / duration, 0, 1);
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

  for (const point of voice.bend) {
    if (point.offset > local + 1e-6) break;
    offset += Number(point.value) || 0;
  }
  return offset;
}

/**
 * 自动歌姬表情规划器（自动颤音 + 自动呼气 + 自动开阔度）。
 * 仅补全未手动指定的参数，绝不覆盖用户已经手绘或手动调整过的表情值。
 */
export function applyAutoVocalExpression(notes, style) {
  const settings = normalizeVocalStyle(style);
  if (!Array.isArray(notes) || !notes.length) return [];
  return notes.map((note, index) => {
    const prev = index > 0 ? notes[index - 1] : null;
    const next = index < notes.length - 1 ? notes[index + 1] : null;
    const dur = Math.max(0.01, Number(note.duration) || 0.25);
    const pitch = Number(note.pitch ?? 60);
    const vel = clamp(Number(note.velocity ?? 0.8), 0, 1);
    const gapBefore = prev ? note.start - (prev.start + prev.duration) : Infinity;
    const gapAfter = next ? next.start - (note.start + dur) : Infinity;
    const out = { ...note };

    // 1) 自动颤音：短音干净稳准，中长音逐渐绽放自然颤音曲线
    if (settings.autoVibrato && !Number.isFinite(note.vib) && !(Array.isArray(note.vibCurve) && note.vibCurve.length)) {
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
      let b = isBallad ? 0.14 : 0.06;
      if (gapBefore >= 0.26) b = Math.max(b, clamp(0.22 + Math.min(0.18, gapBefore * 0.16), 0.22, 0.38));
      if (gapAfter >= 0.22 && dur >= 0.45) b = Math.max(b, clamp(0.20 + Math.min(0.16, dur * 0.08), 0.20, 0.36));
      if (vel < 0.55) b = Math.max(b, 0.18);
      out.breath = Number(clamp(b, 0, 0.85).toFixed(2));
    }

    // 3) 自动开阔度：音越高、力度越强，声道张口越开阔明亮；低音轻声柔和收敛
    if (settings.autoOpen && !Number.isFinite(note.open)) {
      const pitchNorm = clamp((pitch - 50) / 26, 0, 1);
      const brightBias = (settings.preset === 'deco27' || settings.preset === 'rock') ? 0.08 : 0;
      const openVal = 0.50 + brightBias + pitchNorm * 0.32 + vel * 0.18;
      out.open = Number(clamp(openVal, 0.45, 1.0).toFixed(2));
    }
    return out;
  });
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
