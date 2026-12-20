// 歌声渲染 2.0：TD-PSOLA（基音同步叠加）代替单纯变速播放。
//
// 为什么换：直接改读取速度等于同时改变共振峰，音高一旦偏离录音音高，
// 元音就会“变形”（女声变花栗鼠）。PSOLA 把源采样切成以基音为单位的
// 颗粒，按目标基音重新排列，共振峰留在原处，所以变调后元音仍然像人。
//
// 同时支持：连音滑音、颤音、逐点表情弯音、气声/音量包络、音符间交叉淡化。

import { normalizePhonemes } from './articulation.mjs';
import { resolveAlias } from './oto.mjs';
import { resolveAffix, extractVowel } from './prefix-map.mjs';
import { renderClearLead, shapeClearLead } from './lead.mjs';
import { planPitchCurve, pitchOffsetAt, gainAt, normalizeVocalStyle, applyAutoVocalExpression } from './pitch.mjs';

export const DEFAULT_BANK_PITCH = 57; // A3
const TAIL_TRIM = 0.02;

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

/** 用归一化自相关估基音周期（采样点数）；失败的清音返回 0。 */
export function estimatePeriod(data, rate, from = 0, to = data.length) {
  const span = Math.min(4096, to - from);
  if (span < 256) return 0;
  const minPeriod = Math.round(rate / 1200);
  const maxPeriod = Math.round(rate / 60);
  let best = 0;
  let bestScore = 0;
  const window = span;
  for (let windowStart = from; windowStart + window + maxPeriod < to; windowStart += Math.max(1, Math.floor(window / 2))) {
    for (let period = minPeriod; period <= maxPeriod; period += 1) {
      let sum = 0;
      let energy = 0;
      for (let i = 0; i < window; i += 2) {
        const a = data[windowStart + i];
        const b = data[windowStart + i + period];
        sum += a * b;
        energy += a * a + b * b;
      }
      const score = energy > 1e-9 ? (2 * sum) / energy : 0;
      if (score > bestScore) { bestScore = score; best = period; }
    }
    if (bestScore > 0.6) break;
  }
  return bestScore > 0.3 ? best : 0;
}

/**
 * 把一段源采样按时间相关的变调量合成到输出缓冲。
 * @returns {{written:number, psola:boolean}}
 */
function renderVoice({ output, note, source, target, sampleRate }) {
  const period = target.period;
  const psola = period > 1;
  const grainLength = psola ? period * 2 : 128;
  const window = new Float32Array(grainLength * 2);
  for (let i = 0; i < window.length; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (window.length - 1));
  const norm = new Float32Array(output.length);
  let written = 0;
  let sourcePos = target.readStart;
  let outputPos = target.writeStart;
  const endSample = Math.min(output.length, target.writeEnd);
  let guard = 0;
  while (outputPos < endSample && guard < 4_000_000) {
    guard += 1;
    const timeSeconds = outputPos / sampleRate;
    const offset = pitchOffsetAt(note, timeSeconds);
    const ratio = 2 ** ((note.pitch + offset - target.bankPitch) / 12);
    const periodOut = psola ? Math.max(2, period / ratio) : 0;
    const gain = gainAt(note, timeSeconds, target.style) * (note.velocityGain ?? 1);
    if (gain <= 0.0001 && timeSeconds > note.end) { outputPos += Math.max(1, Math.round(periodOut || 1)); sourcePos += period || 1; continue; }
    if (psola) {
      const center = Math.round(outputPos);
      for (let i = 0; i < window.length; i += 1) {
        const out = center + i;
        if (out < 0 || out >= output.length) continue;
        const value = readInterpolated(source, sourcePos + i - period) * window[i];
        output[out] += value * gain;
        norm[out] += window[i];
      }
      sourcePos += period;
      outputPos += periodOut;
    } else {
      const out = Math.round(outputPos);
      if (out >= 0 && out < output.length) {
        output[out] += readInterpolated(source, sourcePos) * gain;
        norm[out] += 1;
      }
      sourcePos += ratio;
      outputPos += 1;
    }
    // 源采样走到结尾时，用循环区间回绕，维持长音
    if (sourcePos >= target.readEnd) {
      if (!target.loopLength) break;
      sourcePos = target.readLoopStart + ((sourcePos - target.readLoopStart) % target.loopLength);
    }
    written += 1;
  }
  // 补偿叠加窗口造成的幅度起伏
  const from = Math.max(0, target.writeStart);
  const to = Math.min(output.length, target.writeEnd);
  for (let i = from; i < to; i += 1) {
    if (norm[i] > 1e-4) output[i] /= Math.max(1, norm[i] * 0.5);
  }
  applyNoteExpression(output, from, to, note, sampleRate, target.style);
  return { written, psola };
}

function applyNoteExpression(output, from, to, note, sampleRate, style) {
  // OPE：张口度。越低越闷（一阶低通），1 = 原样。
  const open = Number.isFinite(note.open) ? Math.max(0, Math.min(1, note.open)) : 1;
  if (open < 0.999) {
    const cutoff = 420 + 7600 * open * open;
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
    let state = output[from] || 0;
    for (let i = from; i < to; i += 1) {
      state += alpha * (output[i] - state);
      output[i] = state;
    }
  }
  // BRE：气声。在音头与持续段叠一层带限噪声，按包络收放。
  const breath = Number.isFinite(note.breath) ? Math.max(0, Math.min(1, note.breath)) : 0;
  if (breath > 0.002) {
    let seed = (note.pitch || 60) * 2654435761 + 12345;
    let previous = 0;
    for (let i = from; i < to; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const white = (seed >>> 0) / 2147483648 - 1;
      previous = previous * 0.55 + white * 0.45;
      const envelope = gainAt(note, i / sampleRate, style) * (note.velocityGain ?? 1);
      output[i] += previous * breath * 0.11 * Math.max(0, envelope);
    }
  }
}

/**
 * 渲染一段歌声。
 * @param {object} options
 * @param {Array<{start:number,duration:number,pitch:number,lyric:string,velocity?:number,drift?:Array}>} options.notes 秒
 * @param {Array} options.entries oto 条目
 * @param {(entry:object)=>({data:Float32Array,rate:number}|null)} options.getSample
 * @param {number} options.sampleRate
 * @param {number} [options.bankPitch]
 * @param {object} [options.style] 连音/颤音/包络参数
 * @param {number} options.lengthSeconds
 */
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

  for (let index = 0; index < expressiveNotes.length; index += 1) {
    const voice = voices[index];
    let noteRendered = false;
    for (const note of noteArticulations(expressiveNotes[index], entries, language, { prefixMap, prevVowel: expressiveNotes[index].prevVowel })) {
      const lyric = String(note.lyric ?? '').trim();
      if (!lyric) { misses.push({ lyric: '', reason: '没有歌词' }); continue; }
      const entry = note.entry;
      if (!entry) { misses.push({ lyric, reason: '声库里没有对应发音' }); continue; }
      const sample = getSample(entry);
      if (!sample || !sample.data?.length) { misses.push({ lyric, reason: '采样缺失或损坏' }); continue; }

      const bounds = sampleReadWindow(note, entry, sample.data.length, sample.rate);
      const { start, end, preutterance, consonantEnd, overlap } = bounds;
      if (end - start < 64) { misses.push({ lyric, reason: '采样区间为空' }); continue; }

      const writeStart = Math.max(0, Math.round((note.start - preutterance) * sampleRate));
      const noteEndSample = Math.min(total, Math.round((note.start + note.duration) * sampleRate));
      const writeEnd = Math.min(total, noteEndSample + Math.round(Math.max(0.02, settings.release) * sampleRate));
      // OpenUtau 循环起点：严格置于固定辅音段 (consonantEnd) 之后，防止辅音被拉长/变形
      const minLoopStart = Math.max(consonantEnd, start + preutterance * sample.rate * 0.5);
      const loopStart = Math.min(end - 64, minLoopStart);
      let loopEnd = end - TAIL_TRIM * sample.rate;
      if (loopEnd - loopStart < 0.03 * sample.rate) loopEnd = 0;

      if (settings.preset === 'clear-lead') {
        const tail = note.explicit ? noteEndSample : writeEnd;
        const segment = new Float32Array(Math.max(0, tail - writeStart));
        const voiced = { ...voice, start: note.start, end: note.start + note.duration, open: note.open, breath: note.breath };
        if (renderClearLead({ output: segment, sample, note: voiced, bounds, sampleRate, writeStart, writeEnd: tail, style: settings })) {
          const local = { ...voiced, start: voiced.start - writeStart / sampleRate, end: voiced.end - writeStart / sampleRate };
          applyNoteExpression(segment, 0, segment.length, local, sampleRate, settings);
          // OpenUtau overlap 余弦交叉淡入，消除相邻音符接合处爆音
          const ovSamples = Math.min(segment.length, Math.round(overlap * sampleRate));
          for (let i = 0; i < segment.length; i++) {
            const ovGain = ovSamples > 1 && i < ovSamples ? 0.5 - 0.5 * Math.cos(Math.PI * (i / ovSamples)) : 1;
            output[writeStart + i] += segment[i] * ovGain;
          }
          psolaVoices++;
          noteRendered = true;
          continue;
        }
      }

      const period = estimatePeriod(sample.data, sample.rate, Math.round(loopStart), Math.round(end));
      const base = note.explicit || overlap > 0.004 ? writeStart : 0;
      const tail = note.explicit ? noteEndSample : writeEnd;
      const useSegment = note.explicit || overlap > 0.004;
      const segment = useSegment ? new Float32Array(Math.max(0, tail - base)) : output;
      const result = renderVoice({
        output: segment,
        note: {
          ...voice, start: voice.start - base / sampleRate, end: voice.end - base / sampleRate,
          open: note.open, breath: note.breath
        },
        source: sample.data,
        sampleRate,
        target: {
          period,
          bankPitch,
          style: settings,
          readStart: start,
          readEnd: end,
          readLoopStart: loopStart,
          loopLength: loopEnd ? loopEnd - loopStart : 0,
          writeStart: writeStart - base,
          writeEnd: tail - base
        }
      });
      if (useSegment) {
        const edgeFade = Math.max(1, Math.round(sampleRate * 0.004));
        const ovIn = Math.max(edgeFade, Math.round(overlap * sampleRate));
        for (let i = 0; i < segment.length; i++) {
          const inGain = i < ovIn ? 0.5 - 0.5 * Math.cos(Math.PI * (i + 1) / ovIn) : 1;
          const outGain = Math.min(1, (segment.length - i) / edgeFade);
          output[base + i] += segment[i] * Math.min(inGain, outGain);
        }
      }
      if (result.psola) psolaVoices += 1;
      noteRendered = true;
    }
    if (noteRendered) rendered += 1;
  }

  if (settings.preset === 'clear-lead') shapeClearLead(output, sampleRate);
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
        // 歌姬表情：张口度与气声，逐音符透传给渲染器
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
  return output;
}
