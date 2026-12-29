// HARMONIA 原创多歌姬内置声道合成引擎 & 歌姬视觉立绘库
// 让用户不仅拥有本机重音 Teto / Chiaki / 笔墨久美 / Matteo / Minato / Ponbo 等外部声库，
// 更开箱内置 4 位免下载即唱虚拟歌姬（Sora 澄空 / Lumi 琉璃 / Ren 苍岚 / Vesper 暮星），
// 完整支持 14 款大师调音风格、情绪 XY 盘、跨语种元音/辅音建模与一键智能和声。

import { planPitchCurve, pitchOffsetAt, applyAutoVocalExpression, normalizeVocalStyle, gainAt } from './pitch.mjs';
import { clipNotesToSeconds } from './render.mjs';
import { extractVowel } from './prefix-map.mjs';
import { nearestScalePitch } from '../scales.mjs';
import { uid } from '../model.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const BUILTIN_SINGERS = Object.freeze([
  Object.freeze({
    id: 'harmonia-sora',
    name: '澄空 Sora',
    en: 'Sora',
    engine: 'builtin',
    language: 'ja',
    langs: ['日', '中', '英'],
    voiceType: '元气女高音',
    range: 'A3–G5',
    tagline: '清澈明亮 · 流行 / 术力口首选',
    defaultPreset: 'hyperpop',
    accent: '#5fd4ff',
    hair: '#48b8f0',
    hairHi: '#a6e9ff',
    eye: '#1c4d8c',
    outfit: '#20324c',
    skin: '#ffe3d2',
    formantScale: 1.14,
    brightness: 1.18,
    breathFloor: 0.08,
    warmth: 0.35,
    subMix: 0.04,
    shimmer: 0.22
  }),
  Object.freeze({
    id: 'harmonia-lumi',
    name: '琉璃 Lumi',
    en: 'Lumi',
    engine: 'builtin',
    language: 'zh',
    langs: ['中', '日', '英'],
    voiceType: '治愈气声女声',
    range: 'G3–F5',
    tagline: '温润空气感 · 抒情 / 国风 / 仙音',
    defaultPreset: 'ballad',
    accent: '#c59bff',
    hair: '#9c74e6',
    hairHi: '#e0ccff',
    eye: '#4b2a7d',
    outfit: '#2b2042',
    skin: '#ffe5d8',
    formantScale: 1.07,
    brightness: 0.92,
    breathFloor: 0.22,
    warmth: 0.58,
    subMix: 0.06,
    shimmer: 0.14
  }),
  Object.freeze({
    id: 'harmonia-ren',
    name: '苍岚 Ren',
    en: 'Ren',
    engine: 'builtin',
    language: 'ja',
    langs: ['日', '英', '中'],
    voiceType: '通透少年男声',
    range: 'C3–C5',
    tagline: '清爽张力 · 摇滚 / CityPop / R&B',
    defaultPreset: 'rock',
    accent: '#5be09d',
    hair: '#2a7f62',
    hairHi: '#85efc6',
    eye: '#144237',
    outfit: '#1d2d2a',
    skin: '#f8d8c4',
    formantScale: 0.87,
    brightness: 1.04,
    breathFloor: 0.10,
    warmth: 0.52,
    subMix: 0.14,
    shimmer: 0.10
  }),
  Object.freeze({
    id: 'harmonia-vesper',
    name: '暮星 Vesper',
    en: 'Vesper',
    engine: 'builtin',
    language: 'en',
    langs: ['英', '日', '中'],
    voiceType: '冷艳电音歌姬',
    range: 'G3–A5',
    tagline: '星际空灵 · 未来电音 / 交响美声',
    defaultPreset: 'yoasobi',
    accent: '#ff74a4',
    hair: '#d9457c',
    hairHi: '#ffb3ce',
    eye: '#591636',
    outfit: '#2f192b',
    skin: '#fce2db',
    formantScale: 1.18,
    brightness: 1.28,
    breathFloor: 0.12,
    warmth: 0.28,
    subMix: 0.08,
    shimmer: 0.34
  })
]);

export function getBuiltinSinger(id) {
  return BUILTIN_SINGERS.find((s) => s.id === id) || BUILTIN_SINGERS[0];
}

// 5 大标准元音共振峰频率（Hz）与带宽（Hz），按声道比例缩放
const VOWEL_FORMANTS = Object.freeze({
  a: [[760, 85, 1.0], [1240, 105, 0.78], [2680, 160, 0.34]],
  i: [[310, 60, 0.95], [2280, 115, 0.74], [3080, 175, 0.36]],
  u: [[350, 68, 0.96], [860, 95, 0.68], [2420, 155, 0.26]],
  e: [[520, 75, 0.98], [1880, 110, 0.76], [2650, 165, 0.32]],
  o: [[470, 75, 1.0], [920, 95, 0.74], [2500, 155, 0.28]],
  n: [[300, 75, 0.72], [1150, 130, 0.32], [2350, 180, 0.16]]
});

// 常见汉字与英文词首音快速元音映射（保证中文/英文歌词有清晰元音变化）
const HAN_VOWEL_HINT = {
  '爱': 'a', '安': 'a', '暗': 'a', '白': 'a', '光': 'a', '花': 'a', '夏': 'a', '海': 'a', '蓝': 'a', '山': 'a', '星': 'i', '心': 'i',
  '你': 'i', '我': 'o', '他': 'a', '她': 'a', '的': 'e', '了': 'e', '在': 'a', '一': 'i', '不': 'u', '人': 'e', '天': 'a', '风': 'e',
  '梦': 'e', '夜': 'e', '月': 'e', '雪': 'e', '雨': 'u', '云': 'u', '空': 'o', '红': 'o', '火': 'o', '歌': 'e', '声': 'e', '听': 'i',
  '影': 'i', '明': 'i', '晴': 'i', '微': 'e', '笑': 'a', '泪': 'e', '飞': 'e', '追': 'e', '走': 'o', '手': 'o', '眸': 'o', '流': 'u',
  '秋': 'u', '春': 'u', '冬': 'o', '城': 'e', '灯': 'e', '路': 'u', '雾': 'u', '晨': 'e', '尘': 'e', '生': 'e', '命': 'i', '记': 'i',
  '忆': 'i', '离': 'i', '别': 'e', '见': 'a', '远': 'a', '边': 'a', '念': 'a', '恋': 'a', '燃': 'a', '闪': 'a', '耀': 'a'
};

export function inferSyllableAcoustics(lyric, language = 'ja') {
  const raw = String(lyric || '').trim();
  if (!raw || raw === '-' || raw === 'ー') return { vowel: 'a', consonant: 'none', isBreath: false };
  if (/^(息|br|breath|吸|气|R)$/i.test(raw)) return { vowel: 'a', consonant: 'breath', isBreath: true };

  // 1) 判断元音
  let vowel = '';
  const firstChar = Array.from(raw)[0];
  if (HAN_VOWEL_HINT[firstChar]) {
    vowel = HAN_VOWEL_HINT[firstChar];
  } else if (/[\u4e00-\u9fff]/.test(firstChar)) {
    const code = firstChar.codePointAt(0) || 0;
    vowel = ['a', 'i', 'u', 'e', 'o'][code % 5];
  } else {
    const extracted = extractVowel(raw);
    if (VOWEL_FORMANTS[extracted]) vowel = extracted;
    else {
      const m = raw.toLowerCase().match(/[aeiou]/g);
      vowel = m ? m[m.length - 1] : (language === 'zh' ? 'a' : 'a');
    }
  }

  // 2) 判断轻度辅音瞬态类型（增强咬字清晰度）
  const low = raw.toLowerCase();
  let consonant = 'soft';
  if (/^[szshcj]|^[さしすせそざじずぜぞちつ]/.test(low)) consonant = 'sibilant';
  else if (/^[ktpbdg]|^[かきくけこたちつてとぱぴぷぺぽ]/.test(low)) consonant = 'plosive';
  else if (/^[hfw]|^[はひふへほ]/.test(low)) consonant = 'aspirate';
  else if (/^[aeiouあいうえお]/.test(low)) consonant = 'none';

  return { vowel: VOWEL_FORMANTS[vowel] ? vowel : 'a', consonant, isBreath: false };
}

/** 创建二阶共振峰带通滤波状态 */
function makeResonator(freq, bw, sr) {
  const r = Math.exp(-Math.PI * bw / sr);
  const w = (2 * Math.PI * clamp(freq, 80, sr * 0.44)) / sr;
  const a1 = -2 * r * Math.cos(w);
  const a2 = r * r;
  const gain = (1 - r) * Math.sin(w);
  return { a1, a2, gain, y1: 0, y2: 0 };
}

function stepResonator(res, x) {
  const y = res.gain * x - res.a1 * res.y1 - res.a2 * res.y2;
  res.y2 = res.y1;
  res.y1 = y;
  return y;
}

const SIN_LUT_SIZE = 2048;
const SIN_LUT_MASK = SIN_LUT_SIZE - 1;
const SIN_LUT = new Float32Array(SIN_LUT_SIZE);
for (let i = 0; i < SIN_LUT_SIZE; i += 1) {
  SIN_LUT[i] = Math.sin((2 * Math.PI * i) / SIN_LUT_SIZE);
}

/**
 * 渲染单段内置虚拟歌姬人声（纯 DSP、控制率加速、零外部依赖、完整支持 14 款调音风格 + XY 情绪盘）。
 */
export function renderBuiltinSingerPhrase({ notes, singerId = 'harmonia-sora', sampleRate = 44100, lengthSeconds, style = null, language = 'ja' }) {
  const singer = getBuiltinSinger(singerId);
  const settings = normalizeVocalStyle(style || { preset: singer.defaultPreset });
  const total = Math.max(1, Math.ceil(lengthSeconds * sampleRate));
  const output = new Float32Array(total);
  const expressive = applyAutoVocalExpression(notes, settings);
  const voices = planPitchCurve(expressive, settings);
  let rendered = 0;
  let minWritten = total;
  let maxWritten = 0;
  const invSr = 1 / sampleRate;
  const attackSec = Math.max(1e-4, settings.attack || 0.02);
  const halfRelSec = Math.max(1e-4, (settings.release || 0.08) * 0.5);

  for (let idx = 0; idx < expressive.length; idx += 1) {
    const note = expressive[idx];
    const voice = voices[idx];
    const nextVoice = idx + 1 < voices.length ? voices[idx + 1] : null;
    const ac = inferSyllableAcoustics(note.lyric, language);

    const writeStart = Math.max(0, Math.round(note.start * sampleRate));
    const noteEndSample = Math.min(total, Math.round((note.start + note.duration) * sampleRate));
    const maxTail = nextVoice ? Math.min(total, Math.round((nextVoice.start + 0.025) * sampleRate)) : total;
    const desiredEnd = Math.min(total, noteEndSample + Math.round(Math.max(0.03, settings.release) * sampleRate));
    const writeEnd = Math.max(noteEndSample, Math.min(desiredEnd, maxTail));
    if (writeEnd <= writeStart) continue;

    const len = writeEnd - writeStart;
    const open = clamp(Number.isFinite(note.open) ? note.open : 0.82, 0.35, 1.0);
    const breath = clamp((Number.isFinite(note.breath) ? note.breath : singer.breathFloor) + Math.max(0, settings.breathBias || 0) * 0.45, 0.02, 0.9);
    const tension = clamp((settings.tensionBoost || 0) / 4, -0.75, 1.0);
    const vel = clamp(note.velocity ?? 0.8, 0.15, 1.0);
    const outVelGain = 0.34 + 0.42 * vel;
    const edgeGain = clamp(0.18 + tension * 0.18 + singer.shimmer * 0.2, 0.05, 0.45);
    const breathExcGain = breath * 0.24;
    const breathAirGain = breath * 0.085;
    const warmth = singer.warmth;
    const subMix = singer.subMix;
    const hardTune = Boolean(settings.hardTune);
    const voiceStart = voice.start;
    const voiceDur = Math.max(0.01, voice.end - voice.start);

    // 声道共振峰随张口度与歌手声线自适应缩放
    const tractScale = singer.formantScale * (0.94 + open * 0.11);
    const formants = (VOWEL_FORMANTS[ac.vowel] || VOWEL_FORMANTS.a).map(([f, bw, amp]) => ({
      res: makeResonator(f * tractScale, bw * (1.08 - tension * 0.18), sampleRate),
      amp
    }));
    const f0 = formants[0]?.res, a0 = formants[0]?.amp || 0;
    const f1 = formants[1]?.res, a1 = formants[1]?.amp || 0;
    const f2 = formants[2]?.res, a2 = formants[2]?.amp || 0;
    const f3 = formants[3]?.res, a3 = formants[3]?.amp || 0;

    // 柔和声门波 + 轻度谐波亮度 + 呼吸气声
    let phase = 0;
    let subPhase = 0;
    let seed = ((note.pitch || 60) * 73856093 + idx * 19349663 + 42) | 0;
    let lpNoise = 0;
    let hpPrev = 0;
    let consLen = ac.consonant === 'sibilant' ? Math.round(0.032 * sampleRate)
      : ac.consonant === 'plosive' ? Math.round(0.016 * sampleRate)
      : ac.consonant === 'aspirate' ? Math.round(0.028 * sampleRate)
      : 0;
    consLen = Math.min(consLen, Math.floor(len * 0.35));
    const cGain = ac.consonant === 'sibilant' ? 0.15 : ac.consonant === 'plosive' ? 0.22 : 0.12;
    const invConsLen = consLen > 0 ? 1 / consLen : 0;

    const fadeIn = Math.max(1, Math.round(Math.max(0.006, settings.attack) * sampleRate));
    const fadeOut = Math.max(1, Math.round(Math.max(0.018, settings.release) * sampleRate));
    const invFadeIn = Math.PI / fadeIn;
    const invFadeOut = Math.PI / fadeOut;

    // 控制率（每 16 采样 = 0.36ms 更新一次目标基频，消除百万次 Math.pow 与对象分配）
    let hz = 440 * Math.pow(2, (clamp(note.pitch + pitchOffsetAt(voice, writeStart * invSr), 28, 102) - 69) / 12);
    let hzStep = 0;

    for (let i = 0; i < len; i += 1) {
      const sampleIdx = writeStart + i;
      if ((i & 15) === 0) {
        const nextI = Math.min(len - 1, i + 16);
        const midiNext = clamp(note.pitch + pitchOffsetAt(voice, (writeStart + nextI) * invSr), 28, 102);
        const hzNext = 440 * Math.pow(2, (midiNext - 69) / 12);
        hzStep = nextI > i ? (hzNext - hz) / (nextI - i) : 0;
      } else {
        hz += hzStep;
      }

      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = (seed >>> 0) / 2147483648 - 1;
      const hp = white - hpPrev * 0.78;
      hpPrev = white;
      lpNoise = lpNoise * 0.52 + hp * 0.48;

      // 换气音直接输出自然气流呼吸声
      if (ac.isBreath) {
        const env = Math.sin(Math.PI * (i / Math.max(1, len - 1)));
        output[sampleIdx] += lpNoise * env * 0.16 * vel;
        continue;
      }

      // 微小人类级音高抖动（Hard-Tune 模式下完全锁死 0 抖动）
      const jitter = hardTune ? 0 : lpNoise * 0.0018;
      phase += (hz * (1 + jitter)) * invSr;
      if (phase >= 1) phase -= Math.floor(phase);
      subPhase += (hz * 0.5) * invSr;
      if (subPhase >= 1) subPhase -= Math.floor(subPhase);

      // 声门波形（查找表正弦 + 柔和锯齿 + 温暖基频 + 高张力谐波）
      const p = phase;
      const glottal = p < 0.62
        ? SIN_LUT[(p * 1651.6129) & SIN_LUT_MASK] - 0.34 * SIN_LUT[(p * 3303.2258) & SIN_LUT_MASK]
        : -0.22 * Math.exp(-9 * (p - 0.62));
      const warmFund = SIN_LUT[(p * SIN_LUT_SIZE) & SIN_LUT_MASK] * warmth;
      const edge = (2 * p - 1) * edgeGain;
      const sub = SIN_LUT[(subPhase * SIN_LUT_SIZE) & SIN_LUT_MASK] * subMix;
      const excitation = glottal * 0.68 + warmFund * 0.35 + edge * 0.42 + sub + lpNoise * breathExcGain;

      let vocal = 0;
      if (f0) vocal += stepResonator(f0, excitation) * a0;
      if (f1) vocal += stepResonator(f1, excitation) * a1;
      if (f2) vocal += stepResonator(f2, excitation) * a2;
      if (f3) vocal += stepResonator(f3, excitation) * a3;
      // 轻度明亮气场直通分量
      vocal = vocal * 2.15 + warmFund * 0.16 + lpNoise * breathAirGain;

      // 辅音起头瞬态
      if (i < consLen) {
        const u = i * invConsLen;
        const cEnv = SIN_LUT[(u * 1024) & SIN_LUT_MASK];
        vocal = vocal * (0.4 + 0.6 * u) + hp * cEnv * cGain;
      }

      const envIn = i < fadeIn ? 0.5 - 0.5 * Math.cos((i + 1) * invFadeIn) : 1;
      const remain = len - i;
      const envOut = remain < fadeOut ? 0.5 - 0.5 * Math.cos(remain * invFadeOut) : 1;
      const local = sampleIdx * invSr - voiceStart;
      let gEnv = 1;
      if (local < attackSec) gEnv = local > 0 ? local / attackSec : 0;
      const tail = voiceDur - local;
      if (tail < halfRelSec) gEnv *= tail > 0 ? tail / halfRelSec : 0;
      if (gEnv < 0.15) gEnv = 0.15;
      output[sampleIdx] += vocal * envIn * envOut * gEnv * outVelGain;
    }
    if (writeStart < minWritten) minWritten = writeStart;
    if (writeEnd > maxWritten) maxWritten = writeEnd;
    rendered += 1;
  }

  // 直流去除 + 丝滑暖润防削波（仅处理有声区间）
  if (rendered > 0 && maxWritten > minWritten) {
    const dc = 1 - Math.exp((-2 * Math.PI * 75) / sampleRate);
    let dcState = 0;
    for (let i = minWritten; i < maxWritten; i += 1) {
      dcState += dc * (output[i] - dcState);
      const s = (output[i] - dcState) * 0.92;
      output[i] = (s > 0.88 || s < -0.88) ? Math.tanh(s) : s;
    }
  }
  return { samples: output, sampleRate, rendered, misses: [], lengthSeconds: total / sampleRate };
}

export async function buildBuiltinVocalSegments({ project, decodeContext, cache = null, sampleRate = 44100, onProgress = null, shouldCancel = null, skipMuted = false }) {
  const segments = [];
  const jobs = [];
  const anySolo = skipMuted && project.tracks.some((t) => t.solo);
  for (const track of project.tracks) {
    if (track.kind !== 'vocal' || track.vocal?.engine !== 'builtin') continue;
    if (skipMuted && (track.mute || (anySolo && !track.solo))) continue;
    for (const clip of track.clips) {
      const pattern = track.patterns.find((p) => p.id === clip.patternId);
      if (!pattern?.notes?.length) continue;
      jobs.push({ track, clip, pattern });
    }
  }
  let renderedCount = 0;
  let cachedCount = 0;
  for (let i = 0; i < jobs.length; i += 1) {
    if (shouldCancel?.()) return { segments, misses: [], cancelled: true, rendered: renderedCount, cached: cachedCount };
    const { track, clip, pattern } = jobs[i];
    onProgress?.({ done: i, total: jobs.length, trackId: track.id, clipId: clip.id });
    const singerId = track.vocal?.singerId || track.vocal?.builtinSinger || 'harmonia-sora';
    const style = normalizeVocalStyle(track.vocal?.style || null);
    const language = track.vocal?.language || 'ja';
    const cacheKey = cache ? JSON.stringify([
      'builtin-vocal-v2', singerId, language, style, sampleRate, project.bpm, pattern.length, clip.length,
      pattern.notes.map((n) => [n.start, n.pitch, n.duration, n.lyric ?? '', n.velocity ?? null, n.open ?? null, n.breath ?? null, n.pit ?? null, n.vib ?? null, n.vibratoRate ?? null, n.pitCurve ?? null, n.vibCurve ?? null])
    ]) : null;
    const hit = cacheKey ? cache.get(cacheKey) : null;
    if (hit?.buffer) {
      segments.push({ trackId: track.id, startBeat: clip.start, lengthBeats: clip.length, buffer: hit.buffer, cached: true });
      cachedCount += 1;
      continue;
    }
    const expanded = clipNotesToSeconds({
      notes: pattern.notes,
      patternLength: pattern.length,
      clipStart: clip.start,
      clipLength: clip.length,
      bpm: project.bpm
    }).sort((a, b) => a.start - b.start);
    const lengthSeconds = (clip.length * 60) / project.bpm + 0.55;
    const res = renderBuiltinSingerPhrase({
      notes: expanded,
      singerId,
      sampleRate,
      lengthSeconds,
      style,
      language
    });
    const buffer = decodeContext.createBuffer(1, res.samples.length, sampleRate);
    buffer.getChannelData(0).set(res.samples);
    buffer.muselineVocal = true;
    if (cacheKey) cache.set(cacheKey, { buffer, misses: [] });
    renderedCount += 1;
    segments.push({ trackId: track.id, startBeat: clip.start, lengthBeats: clip.length, buffer, cached: false });
  }
  if (jobs.length) onProgress?.({ done: jobs.length, total: jobs.length, finished: true });
  return { segments, misses: [], cancelled: false, rendered: renderedCount, cached: cachedCount };
}

/**
 * 为 VOCALOID5/6 桥接轨道生成可播放/可导出的段落：
 * 已同步真声 WAV 时直接读取 museline://audio/<syncedAssetId>；
 * 尚未同步或素材读取失败时自动走内置歌姬高保真预览，保证实时播放与后台导出完全一致。
 */
export async function buildVocaloidSegments({
  project,
  decodeContext,
  audioBuffers = null,
  fetchAudio = null,
  sampleRate = 44100,
  onProgress = null,
  shouldCancel = null,
  skipMuted = false
}) {
  const segments = [];
  const misses = [];
  const anySolo = skipMuted && project.tracks.some((t) => t.solo);
  const targets = project.tracks.filter((track) => {
    if (track.kind !== 'vocal' || track.vocal?.engine !== 'vocaloid') return false;
    if (skipMuted && (track.mute || (anySolo && !track.solo))) return false;
    return true;
  });
  let renderedCount = 0;
  for (let idx = 0; idx < targets.length; idx += 1) {
    if (shouldCancel?.()) return { segments, misses, cancelled: true, rendered: renderedCount };
    const track = targets[idx];
    onProgress?.({ done: idx, total: targets.length, trackId: track.id });
    const syncedId = track.vocal?.syncedAssetId;
    let usedSynced = false;
    if (syncedId) {
      try {
        let entry = audioBuffers?.get(syncedId) || null;
        if (!entry?.buffer) {
          let arrayBuf = null;
          if (typeof fetchAudio === 'function') {
            arrayBuf = await fetchAudio(syncedId);
          } else if (typeof fetch === 'function') {
            const resp = await fetch(`museline://audio/${encodeURIComponent(syncedId)}`);
            if (resp.ok) arrayBuf = await resp.arrayBuffer();
          }
          if (arrayBuf) {
            const decoded = await decodeContext.decodeAudioData(arrayBuf);
            entry = { buffer: decoded, duration: decoded.duration };
            audioBuffers?.set(syncedId, entry);
          }
        }
        if (entry?.buffer) {
          segments.push({ trackId: track.id, startBeat: track.vocal?.syncedStartBeat || 0, buffer: entry.buffer });
          renderedCount += 1;
          usedSynced = true;
        }
      } catch (err) {
        misses.push({ trackId: track.id, reason: err?.message || '同步的 VOCALOID 音频读取失败' });
      }
    }
    if (!usedSynced) {
      const fallbackSinger = /萌|meng/i.test(track.vocal?.singerName || '') ? 'harmonia-sora' : 'harmonia-lumi';
      for (const clip of track.clips || []) {
        if (shouldCancel?.()) return { segments, misses, cancelled: true, rendered: renderedCount };
        const pat = track.patterns?.find((p) => p.id === clip.patternId);
        if (!pat?.notes?.length) continue;
        const expanded = clipNotesToSeconds({
          notes: pat.notes,
          patternLength: pat.length,
          clipStart: clip.start,
          clipLength: clip.length,
          bpm: project.bpm
        }).sort((a, b) => a.start - b.start);
        const lengthSeconds = Math.max(0.4, (clip.length * 60) / Math.max(30, project.bpm || 120) + 0.45);
        const res = renderBuiltinSingerPhrase({
          notes: expanded,
          singerId: fallbackSinger,
          sampleRate,
          lengthSeconds,
          style: track.vocal?.style,
          language: track.vocal?.language || 'zh'
        });
        const buf = decodeContext.createBuffer(1, res.samples.length, sampleRate);
        buf.getChannelData(0).set(res.samples);
        buf.muselineVocal = true;
        segments.push({ trackId: track.id, startBeat: clip.start, lengthBeats: clip.length, buffer: buf });
        renderedCount += 1;
      }
    }
  }
  if (targets.length) onProgress?.({ done: targets.length, total: targets.length, finished: true });
  return { segments, misses, cancelled: false, rendered: renderedCount };
}

/** 一键智能和声生成器：为当前主唱音符生成贴合调式的三度/五度/八度柔和和声 */
export function buildHarmonyNotes(notes, { mode = 'third-up', root = 0, scale = 'major' } = {}) {
  const offset = mode === 'third-down' ? -3 : mode === 'fifth-up' ? 7 : mode === 'octave-up' ? 12 : mode === 'octave-down' ? -12 : 4;
  return (notes || []).map((n) => {
    const rawPitch = clamp((n.pitch || 60) + offset, 36, 96);
    const pitch = Math.abs(offset) === 12 ? rawPitch : nearestScalePitch(rawPitch, root, scale);
    return {
      ...n,
      id: uid(),
      pitch,
      velocity: Number(clamp((n.velocity ?? 0.8) * 0.78, 0.3, 0.88).toFixed(2)),
      breath: Number(clamp((n.breath ?? 0.14) + 0.12, 0.12, 0.55).toFixed(2)),
      open: Number(clamp((n.open ?? 0.8) * 0.9, 0.45, 0.95).toFixed(2))
    };
  });
}

/**
 * 为任意歌姬（重音 Teto、Chiaki、久美、Matteo、Minato、Ponbo、内置原创歌姬或自导入声库）
 * 生成高辨识度像素立绘头像（原创绘制、零版权素材依赖）。
 */
export function singerPixelAvatarSvg(singer = {}) {
  const name = String(singer.name || singer.id || 'Singer');
  let hair = singer.hair;
  let hairHi = singer.hairHi;
  let eye = singer.eye || '#23324c';
  let outfit = singer.outfit || '#262d3d';
  let skin = singer.skin || '#ffe4d4';
  let accent = singer.accent || '#f5b84b';
  let twinDrills = false;
  let headphones = false;

  if (!hair) {
    if (/tianyi|天依|洛天依/i.test(name)) {
      hair = '#9ea8b8'; hairHi = '#d6e4f5'; eye = '#2ca06c'; outfit = '#1d2b3a'; accent = '#66ccff'; headphones = true;
    } else if (/teto|テト|重音/i.test(name)) {
      hair = '#d93d5c'; hairHi = '#ff859d'; eye = '#a61c3c'; outfit = '#2b2733'; accent = '#ff5e7d'; twinDrills = true;
    } else if (/chiaki|千秋/i.test(name)) {
      hair = '#3b6fe0'; hairHi = '#8cb6ff'; eye = '#1d3c82'; outfit = '#202b47'; accent = '#68b5ff'; headphones = true;
    } else if (/kumi|久美|chn|中/i.test(name)) {
      hair = '#d97a38'; hairHi = '#ffc085'; eye = '#6e3214'; outfit = '#38231d'; accent = '#f7a959';
    } else if (/matteo/i.test(name)) {
      hair = '#4e5d78'; hairHi = '#96a8c7'; eye = '#263854'; outfit = '#1d2738'; accent = '#6dc8ff'; headphones = true;
    } else if (/minato/i.test(name)) {
      hair = '#2c9c95'; hairHi = '#7ef0e6'; eye = '#14524e'; outfit = '#1a3236'; accent = '#4be3d6';
    } else if (/ponbo/i.test(name)) {
      hair = '#8f63cc'; hairHi = '#cfb3ff'; eye = '#3e2366'; outfit = '#281e3b'; accent = '#b78cff';
    } else {
      let hash = 0;
      for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
      hair = `hsl(${hash}, 58%, 54%)`;
      hairHi = `hsl(${hash}, 72%, 76%)`;
      accent = `hsl(${hash}, 78%, 68%)`;
      eye = `hsl(${(hash + 20) % 360}, 52%, 28%)`;
      outfit = `hsl(${hash}, 24%, 20%)`;
    }
  }

  return `<svg class="vs-pixel-avatar" viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true">
    <rect width="24" height="24" rx="4" fill="#131722"/>
    <rect x="1" y="1" width="22" height="22" rx="3" fill="${accent}" opacity="0.14"/>
    ${twinDrills ? `
      <rect x="2" y="7" width="4" height="3" fill="${hair}"/><rect x="1" y="10" width="4" height="4" fill="${hair}"/><rect x="2" y="14" width="3" height="3" fill="${hair}"/><rect x="3" y="8" width="2" height="1" fill="${hairHi}"/>
      <rect x="18" y="7" width="4" height="3" fill="${hair}"/><rect x="19" y="10" width="4" height="4" fill="${hair}"/><rect x="19" y="14" width="3" height="3" fill="${hair}"/><rect x="19" y="8" width="2" height="1" fill="${hairHi}"/>
    ` : `
      <rect x="4" y="6" width="16" height="12" fill="${hair}"/>
    `}
    <!-- 顶部发冠与高光 -->
    <rect x="6" y="3" width="12" height="4" fill="${hair}"/>
    <rect x="5" y="5" width="14" height="4" fill="${hair}"/>
    <rect x="7" y="4" width="4" height="1" fill="${hairHi}"/>
    <rect x="13" y="4" width="3" height="1" fill="${hairHi}"/>
    ${headphones ? `<rect x="4" y="8" width="2" height="5" fill="${accent}"/><rect x="18" y="8" width="2" height="5" fill="${accent}"/><rect x="6" y="2" width="12" height="1" fill="${accent}"/>` : ''}
    <!-- 脸庞 -->
    <rect x="7" y="8" width="10" height="8" fill="${skin}"/>
    <rect x="8" y="16" width="8" height="1" fill="${skin}"/>
    <!-- 刘海 -->
    <rect x="6" y="7" width="3" height="3" fill="${hair}"/>
    <rect x="15" y="7" width="3" height="3" fill="${hair}"/>
    <rect x="9" y="7" width="2" height="2" fill="${hair}"/>
    <rect x="13" y="7" width="2" height="2" fill="${hair}"/>
    <!-- 眼睛与高光 -->
    <rect x="8" y="11" width="2" height="2" fill="${eye}"/>
    <rect x="14" y="11" width="2" height="2" fill="${eye}"/>
    <rect x="8" y="11" width="1" height="1" fill="#ffffff"/>
    <rect x="14" y="11" width="1" height="1" fill="#ffffff"/>
    <!-- 腮红与微笑 -->
    <rect x="7" y="13" width="1" height="1" fill="#ff9ca8" opacity="0.7"/>
    <rect x="16" y="13" width="1" height="1" fill="#ff9ca8" opacity="0.7"/>
    <rect x="11" y="14" width="2" height="1" fill="#d9727a"/>
    <!-- 服装与领口徽章 -->
    <rect x="6" y="18" width="12" height="5" fill="${outfit}"/>
    <rect x="10" y="18" width="4" height="2" fill="#f0f4fc"/>
    <rect x="11" y="19" width="2" height="2" fill="${accent}"/>
  </svg>`;
}
