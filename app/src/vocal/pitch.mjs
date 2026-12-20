// 歌声的音高轨迹：连音滑音（portamento）、颤音（vibrato）与表情弯音。
// 输出的是「相对声库录音音高的半音偏移」，渲染器按采样逐点换算成播放速率。

import { curveAt, normalizeCurve } from './articulation.mjs';

export const DEFAULT_VOCAL_STYLE = Object.freeze({
  portamento: 0.06,   // 从前一个音滑到本音所需秒数（0 = 不滑）
  vibratoRate: 5.4,   // Hz
  vibratoDepth: 0.22, // 半音
  vibratoDelay: 0.18, // 起音后多久开始颤音
  attack: 0.02,       // 音头淡入
  release: 0.08       // 音尾淡出
});

export const CLEAR_LEAD_STYLE = Object.freeze({
  preset: 'clear-lead',
  portamento: .024,
  vibratoRate: 5.6,
  vibratoDepth: .10,
  vibratoDelay: .28,
  attack: .009,
  release: .038
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function normalizeVocalStyle(style) {
  const source = style && typeof style === 'object' ? style : {};
  const preset = source.preset === CLEAR_LEAD_STYLE.preset ? CLEAR_LEAD_STYLE : DEFAULT_VOCAL_STYLE;
  const output = { ...preset };
  for (const key of Object.keys(DEFAULT_VOCAL_STYLE)) {
    const fallback = preset[key];
    const value = Number(source[key]);
    output[key] = Number.isFinite(value) ? value : fallback;
  }
  output.portamento = clamp(output.portamento, 0, 0.6);
  output.vibratoRate = clamp(output.vibratoRate, 0, 12);
  output.vibratoDepth = clamp(output.vibratoDepth, 0, 1.2);
  output.vibratoDelay = clamp(output.vibratoDelay, 0, 1.5);
  output.attack = clamp(output.attack, 0, 0.3);
  output.release = clamp(output.release, 0, 1);
  return output;
}

/**
 * 给定音符序列，返回每个音符的起始/结束时间与音高曲线参数。
 * @param {Array<{start:number,duration:number,pitch:number,drift?:Array<{offset:number,value:number}>}>} notes 秒
 */
export function planPitchCurve(notes, style) {
  const settings = normalizeVocalStyle(style);
  return notes.map((note, index) => {
    const previous = index > 0 ? notes[index - 1] : null;
    const gap = previous ? note.start - (previous.start + previous.duration) : Infinity;
    // 只有紧邻（或重叠）的音才做滑音，断开的句子不硬接
    const connected = settings.preset === 'clear-lead'
      ? gap >= -.025 && gap <= .05 && Math.abs((previous?.pitch ?? note.pitch) - note.pitch) <= 5
      : gap <= .12;
    const glide = previous && connected ? settings.portamento : 0;
    const fromPitch = glide > 0 ? previous.pitch : note.pitch;
    return {
      start: note.start,
      end: note.start + note.duration,
      pitch: note.pitch,
      glide,
      fromPitch,
      bend: Array.isArray(note.drift) ? note.drift.slice().sort((a, b) => a.offset - b.offset) : [],
      // 逐音符表情：PIT = 音尾弯到多少半音（余弦过渡），VIB = 颤音深度倍率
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

/** 某个时刻（秒）相对音符起点的半音偏移；noteDuration 用来推断颤音位置。 */
export function pitchOffsetAt(voice, timeSeconds) {
  const local = timeSeconds - voice.start;
  const duration = Math.max(0.01, voice.end - voice.start);
  let offset = 0;
  if (voice.glide > 0 && local < voice.glide) {
    // 余弦插值：两端斜率为 0，听感更自然
    const t = clamp(local / voice.glide, 0, 1);
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * t);
    offset += (voice.fromPitch - voice.pitch) * (1 - ease);
  }
  const progress = clamp(local / duration, 0, 1);
  const depth = Math.min(1.6, voice.vibrato.depth * curveAt(voice.vibrato.curve, progress, voice.vibrato.scale ?? 1));
  if (depth > 0 && local > voice.vibrato.delay) {
    const fade = clamp((local - voice.vibrato.delay) / 0.12, 0, 1);
    // 长音后半段稍微加强，模仿人声的自然抖动
    const grow = clamp(local / Math.max(0.35, duration), 0, 1) * 0.4 + 0.75;
    offset += Math.sin(2 * Math.PI * voice.vibrato.rate * local) * depth * fade * grow;
  }
  if (voice.pitCurve?.length) {
    offset += curveAt(voice.pitCurve, progress, 0);
  } else if (voice.pit) {
    // 音尾弯音：最后 55% 用余弦从原音高滑到 pitch+pit，避免阶跃听起来像断音
    const from = duration * 0.45;
    if (local > from) {
      const t = clamp((local - from) / Math.max(0.02, duration - from), 0, 1);
      offset += voice.pit * (0.5 - 0.5 * Math.cos(Math.PI * t));
    }
  }
  for (const point of voice.bend) {
    if (point.offset > local + 1e-6) break;
    offset += Number(point.value) || 0;
  }
  return offset;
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
