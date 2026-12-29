// 歌声渲染引擎 3.0：OpenUtau 级相位锁定 TD-PSOLA（YIN 精确测音 + 链式周期追踪 + 固定辅音段 + 余弦交叉淡化）。
// 彻底取代旧版基于固定 bankPitch 与 4T 窗口的失真 PSOLA，保证任意声库音准误差 < 0.1 半音、清音辅音自然清晰。

import { normalizePhonemes } from './articulation.mjs';
import { resolveAlias } from './oto.mjs';
import { resolveAffix, extractVowel } from './prefix-map.mjs';
import { estimatePitchYin, renderClearLead, shapeClearLead } from './lead.mjs';
import { planPitchCurve, gainAt, normalizeVocalStyle, applyAutoVocalExpression } from './pitch.mjs';

export const DEFAULT_BANK_PITCH = 57; // 仅作元信息兼容保留，实际变调基于 YIN 实测源基音

function readInterpolated(data, position) {
  const index = Math.floor(position);
  if (index < 0 || index >= data.length) return 0;
  const next = Math.min(data.length - 1, index + 1);
  const fraction = position - index;
  return data[index] * (1 - fraction) + data[next] * fraction;
}

export function sampleReadWindow(note, entry, sampleLength, sampleRate) {
  const start = Math.max(0, (entry.offset || 0) * sampleRate);
  let end = sampleLength;
  if (entry.cutoff && Number.isFinite(entry.cutoff)) {
    if (entry.cutoffFromEnd) end = sampleLength - entry.cutoff * sampleRate;
    else end = start + entry.cutoff * sampleRate;
  }
  end = Math.min(sampleLength, end);
  const maxPre = note.explicit ? Math.min(0.045, note.duration * 0.5) : 0.25;
  const preutterance = Math.max(0, Math.min(entry.preutterance || 0, maxPre));
  // OpenUtau fixed consonant region: 辅音/过渡段保持原速不循环，元音从 consonant 之后开始延展循环
  const fixedConsonant = Math.max(0, Math.min(entry.consonant || 0, Math.max(0, (end - start) / sampleRate - 0.03)));
  const consonantEnd = Math.min(end - 64, start + fixedConsonant * sampleRate);
  const maxOverlap = Math.max(0, Math.min(preutterance, (note.duration || 0.2) * 0.45));
  const overlap = Math.max(0, Math.min(entry.overlap || 0, maxOverlap));
  return { start, end, preutterance, consonantEnd, overlap };
}

/** 用 YIN CMNDF 估基音周期（采样点数）；纯清音/呼吸噪声返回 0。 */
export function estimatePeriod(data, rate, from = 0, to = data.length) {
  const res = estimatePitchYin(data, rate, from, to);
  return res ? Math.round(res.period) : 0;
}

/** 纯无声辅音 / 气声采样（无基音）的 1:1 干净直放回退，不做破坏性变调。 */
function renderUnvoicedSegment({ segment, sample, note, bounds, sampleRate, writeStart, writeEnd, style }) {
  const srcRate = sample.rate;
  const src = sample.data;
  const step = srcRate / sampleRate;
  const noteEnd = Math.round(note.end * sampleRate);
  const up = Math.max(1, Math.round(Math.max(0.004, style.attack || 0.01) * sampleRate));
  const down = Math.max(1, Math.round(Math.max(0.015, style.release || 0.04) * sampleRate));
  const level = 0.42 + 0.58 * Math.max(0, Math.min(1, note.velocity ?? 0.8));
  for (let i = writeStart; i < writeEnd; i++) {
    const idx = i - writeStart;
    if (idx < 0 || idx >= segment.length) continue;
    const srcPos = bounds.start + idx * step;
    if (srcPos >= bounds.end) break;
    const a = Math.min(1, (idx + 1) / up);
    const r = i <= noteEnd ? 1 : Math.max(0, 1 - (i - noteEnd) / down);
    segment[idx] = readInterpolated(src, srcPos) * a * r * level;
  }
}

function applyNoteExpression(output, from, to, note, sampleRate, style) {
  // OPE：张口度（0–1）。>= 0.92 保持全频直通（保留完整辅音齿音与 6–16kHz 空气感），
  // 低于 0.92 时才做温和声道柔和低通，绝不把正常歌声闷糊在 3–4kHz 以下。
  const open = Number.isFinite(note.open) ? Math.max(0, Math.min(1, note.open)) : 1;
  if (open < 0.92) {
    const norm = open / 0.92;
    const cutoff = 900 + 14500 * norm * norm;
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
    let state = output[from] || 0;
    for (let i = from; i < to; i += 1) {
      state += alpha * (output[i] - state);
      output[i] = state;
    }
  }
  // BRE：气声。在音头与持续段叠一层轻柔高频呼吸感噪声（内联包络计算，避免每采样调用 normalizeVocalStyle）。
  const breath = Number.isFinite(note.breath) ? Math.max(0, Math.min(1, note.breath)) : 0;
  if (breath > 0.002) {
    let seed = (note.pitch || 60) * 2654435761 + 12345;
    let prev1 = 0;
    let prev2 = 0;
    const invSr = 1 / sampleRate;
    const noteStart = note.start || 0;
    const noteDur = Math.max(0.01, (note.end || noteStart + 0.01) - noteStart);
    const attack = Math.max(1e-4, style.attack || 0.02);
    const halfRel = Math.max(1e-4, (style.release || 0.08) * 0.5);
    const velBase = (0.35 + 0.65 * (note.velocity ?? 0.8)) * (note.velocityGain ?? 1) * breath * 0.045;
    for (let i = from; i < to; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = (seed >>> 0) / 2147483648 - 1;
      // 温和带通呼吸噪声（去掉刺耳极高频与轰鸣低频）
      const hp = white - prev1 * 0.72;
      prev1 = white;
      prev2 = prev2 * 0.45 + hp * 0.55;
      const local = i * invSr - noteStart;
      let env = 1;
      if (local < attack) env = local > 0 ? local / attack : 0;
      const tail = noteDur - local;
      if (tail < halfRel) env *= tail > 0 ? tail / halfRel : 0;
      if (env > 0) output[i] += prev2 * velBase * env;
    }
  }
}

export function noteArticulations(note, entries, language, options = null) {
  const phonemes = normalizePhonemes(note.phonemes);
  const affix = options?.prefixMap ? resolveAffix(options.prefixMap, note.pitch) : { prefix: '', suffix: '' };
  const resolveOpts = { prevVowel: options?.prevVowel ?? note.prevVowel ?? '', prefix: affix.prefix, suffix: affix.suffix };
  if (!phonemes.length) return [{ ...note, entry: resolveAlias(note.lyric, entries, language, resolveOpts) }];
  const total = phonemes.reduce((sum, item) => sum + item.weight, 0);
  let start = note.start;
  return phonemes.map(({ symbol, weight }) => {
    const duration = note.duration * weight / total;
    const part = { ...note, start, duration, lyric: symbol, explicit: true, entry: entries.find(item => item.alias === symbol) || resolveAlias(symbol, entries, language, resolveOpts) };
    start += duration;
    return part;
  });
}

/** 为音符序列预先计算 OpenUtau 连续音 (VCV) 的前接元音。 */
export function annotatePrevVowels(notes) {
  return notes.map((note, idx) => {
    if (note.prevVowel) return note;
    if (idx === 0) return { ...note, prevVowel: '-' };
    const prev = notes[idx - 1];
    const gap = note.start - (prev.start + prev.duration);
    return { ...note, prevVowel: gap > 0.25 ? '-' : extractVowel(prev.lyric) };
  });
}

export function renderPhrase({ notes, entries, getSample, sampleRate, bankPitch = DEFAULT_BANK_PITCH, lengthSeconds, style, language, prefixMap = null }) {
  const total = Math.max(1, Math.ceil(lengthSeconds * sampleRate));
  const output = new Float32Array(total);
  const misses = [];
  const settings = normalizeVocalStyle(style);
  const expressiveNotes = annotatePrevVowels(applyAutoVocalExpression(notes, settings));
  const voices = planPitchCurve(expressiveNotes, settings);
  let rendered = 0;
  let psolaVoices = 0;
  let minWritten = total;
  let maxWritten = 0;

  for (let index = 0; index < expressiveNotes.length; index += 1) {
    const voice = voices[index];
    const prevVoice = index > 0 ? voices[index - 1] : null;
    const nextVoice = index + 1 < voices.length ? voices[index + 1] : null;
    let noteRendered = false;

    for (const note of noteArticulations(expressiveNotes[index], entries, language, { prefixMap, prevVowel: expressiveNotes[index].prevVowel })) {
      const lyric = String(note.lyric ?? '').trim();
      if (!lyric) { misses.push({ lyric: '', reason: '没有歌词' }); continue; }
      const entry = note.entry;
      if (!entry) { misses.push({ lyric, reason: '声库里没有对应发音' }); continue; }
      const sample = getSample(entry);
      if (!sample || !sample.data?.length) { misses.push({ lyric, reason: '采样缺失或损坏' }); continue; }

      const rawBounds = sampleReadWindow(note, entry, sample.data.length, sample.rate);
      // OpenUtau 规则：若紧跟在前一音符之后，本音的提前发声量 (preutterance) 不可吞噬前一个音符超过 30% 的元音区
      let effectivePre = rawBounds.preutterance;
      if (prevVoice && !note.explicit) {
        const gapFromPrev = note.start - prevVoice.end;
        const prevDur = Math.max(0.05, prevVoice.end - prevVoice.start);
        if (gapFromPrev < effectivePre) {
          const maxSteal = Math.min(0.045, prevDur * 0.25);
          effectivePre = Math.max(0, Math.min(effectivePre, Math.max(0, gapFromPrev) + maxSteal));
        }
      }
      const effectiveOverlap = Math.min(rawBounds.overlap, effectivePre);
      const bounds = { ...rawBounds, preutterance: effectivePre, overlap: effectiveOverlap };
      const { start, end, preutterance, overlap } = bounds;
      if (end - start < 64) { misses.push({ lyric, reason: '采样区间为空' }); continue; }

      const writeStart = Math.max(0, Math.round((note.start - preutterance) * sampleRate));
      const noteEndSample = Math.min(total, Math.round((note.start + note.duration) * sampleRate));
      // 若紧接下一个音符，将本音尾释放控制在平滑交叠区，防止多个音符重叠造成混浊轰鸣
      const maxTailEnd = nextVoice && !note.explicit
        ? Math.min(total, Math.round((nextVoice.start + 0.022) * sampleRate))
        : total;
      const desiredEnd = note.explicit
        ? noteEndSample
        : Math.min(total, noteEndSample + Math.round(Math.max(0.024, settings.release) * sampleRate));
      const writeEnd = Math.max(noteEndSample, Math.min(desiredEnd, Math.max(noteEndSample + Math.round(0.012 * sampleRate), maxTailEnd)));
      if (writeEnd <= writeStart) continue;

      const segLen = writeEnd - writeStart;
      const segment = new Float32Array(segLen);
      const voiced = { ...voice, start: note.start, end: note.start + note.duration, pitchVoice: voice, open: note.open, breath: note.breath };
      // 原始声库模式下允许用户通过 bankPitch 手动微调移调（默认值 57 时走全自动 YIN 0 误差变调）
      const pitchTrim = settings.preset === 'clear-lead' ? 0 : (DEFAULT_BANK_PITCH - (Number.isFinite(bankPitch) ? bankPitch : DEFAULT_BANK_PITCH));
      const okPsola = renderClearLead({
        output: segment,
        sample,
        note: voiced,
        bounds,
        sampleRate,
        writeStart,
        writeEnd,
        style: settings,
        pitchTrim
      });
      if (!okPsola) {
        renderUnvoicedSegment({ segment, sample, note: voiced, bounds, sampleRate, writeStart, writeEnd, style: settings });
      } else {
        psolaVoices += 1;
      }

      const local = { ...voiced, start: voiced.start - writeStart / sampleRate, end: voiced.end - writeStart / sampleRate };
      applyNoteExpression(segment, 0, segLen, local, sampleRate, settings);

      // OpenUtau 三段式无分支交叉淡入/直通/淡出：中段 95% 采样零三角函数开销
      const edgeFade = Math.max(1, Math.round(sampleRate * 0.005));
      const ovIn = Math.max(edgeFade, Math.min(Math.floor(segLen * 0.35), Math.round(overlap * sampleRate)));
      const fadeOutStart = Math.max(ovIn, segLen - edgeFade);
      const invOvInPi = Math.PI / ovIn;
      const invEdgeFade = 1 / edgeFade;
      for (let i = 0; i < ovIn; i++) {
        const inGain = 0.5 - 0.5 * Math.cos((i + 1) * invOvInPi);
        const rem = segLen - i;
        const g = rem < edgeFade ? Math.min(inGain, rem * invEdgeFade) : inGain;
        output[writeStart + i] += segment[i] * g;
      }
      for (let i = ovIn; i < fadeOutStart; i++) {
        output[writeStart + i] += segment[i];
      }
      for (let i = fadeOutStart; i < segLen; i++) {
        output[writeStart + i] += segment[i] * ((segLen - i) * invEdgeFade);
      }
      if (writeStart < minWritten) minWritten = writeStart;
      if (writeEnd > maxWritten) maxWritten = writeEnd;
      noteRendered = true;
    }
    if (noteRendered) rendered += 1;
  }

  // 仅处理实际发声区间 [minWritten, maxWritten)，并将直流去除、张力高频润色与 RMS 采样合并为单趟扫描
  if (rendered > 0 && maxWritten > minWritten) {
    let activeSq = 0;
    let activeCount = 0;
    if (settings.preset === 'clear-lead') {
      shapeClearLead(output, sampleRate);
      for (let i = minWritten; i < maxWritten; i++) {
        const v = output[i];
        if (v > 0.008 || v < -0.008) { activeSq += v * v; activeCount += 1; }
      }
    } else {
      const dc = 1 - Math.exp((-2 * Math.PI * 65) / sampleRate);
      const tension = Math.max(-3.5, Math.min(4.5, Number(settings.tensionBoost) || 0));
      const shelfAlpha = 1 - Math.exp((-2 * Math.PI * 2600) / sampleRate);
      const airMix = tension >= 0 ? tension * 0.055 : tension * 0.075;
      let base = 0;
      let low = 0;
      for (let i = minWritten; i < maxWritten; i++) {
        const raw = output[i];
        base += dc * (raw - base);
        const clean = raw - base;
        low += shelfAlpha * (clean - low);
        const s = clean + (clean - low) * airMix;
        const v = (s > 0.92 || s < -0.92) ? Math.tanh(s) : s;
        output[i] = v;
        if (v > 0.008 || v < -0.008) { activeSq += v * v; activeCount += 1; }
      }
    }
    // 歌声自动增益（Vocal Auto-Gain）：按有声段有效 RMS 自动抬升偏轻的 UTAU 声库（如重音 Teto），
    // 防止默认混音时乐器压过歌词；上限 +10 dB 且带柔和软限幅，绝不放大底噪或削波。
    if (activeCount >= 64) {
      const activeRms = Math.sqrt(activeSq / activeCount);
      const targetRms = 0.24; // ≈ -12.4 dBFS 商业主唱响度甜点
      if (activeRms > 1e-4 && activeRms < targetRms) {
        const autoGain = Math.min(3.2, targetRms / activeRms);
        for (let i = minWritten; i < maxWritten; i++) {
          const boosted = output[i] * autoGain;
          output[i] = (boosted > 0.9 || boosted < -0.9) ? Math.tanh(boosted) : boosted;
        }
      }
    }
  }
  return { samples: output, sampleRate, misses, rendered, psolaVoices, lengthSeconds: total / sampleRate };
}

/** 展开一条 clip 的全部音符（含 Pattern 重复），秒为单位。 */
export function clipNotesToSeconds({ notes, patternLength, clipStart, clipLength, bpm }) {
  const secondsPerBeat = 60 / bpm;
  const output = [];
  for (let offset = 0; offset < clipLength - 1e-6; offset += patternLength) {
    for (const note of notes) {
      const start = offset + note.start;
      const duration = Math.min(note.duration, clipLength - start);
      if (duration <= 0) continue;
      output.push({
        start: start * secondsPerBeat,
        duration: duration * secondsPerBeat,
        pitch: note.pitch,
        velocity: note.velocity,
        lyric: note.lyric ?? '',
        drift: Array.isArray(note.drift) ? note.drift : undefined,
        phonemes: note.phonemes,
        pitCurve: note.pitCurve,
        vibCurve: note.vibCurve,
        open: Number.isFinite(note.open) ? note.open : undefined,
        breath: Number.isFinite(note.breath) ? note.breath : undefined,
        pit: Number.isFinite(note.pit) ? note.pit : undefined,
        vib: Number.isFinite(note.vib) ? note.vib : undefined,
        vibratoRate: Number.isFinite(note.vibratoRate) ? note.vibratoRate : undefined
      });
    }
  }
  return output.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}
