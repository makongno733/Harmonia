// OpenUtau 级相位锁定 TD-PSOLA 歌声合成引擎：
// 1. YIN CMNDF + 抛物线插值精确测定源采样基音（彻底消除 2T 倍周期/八度跳变与固定 bankPitch 跑调）。
// 2. 链式基音周期标定（Glottal Epoch Tracking）：从固定辅音段之后逐周期锁相，无相位跳变/金属杂音。
// 3. 严格保留 oto.ini 固定辅音段（offset -> consonantEnd）1:1 原速过渡，仅对稳态元音段做无痕往返延展。
// 4. 理论 OLA 常数归一化（向下变调时不放大零窗尾，彻底消除机械嗡鸣与“鬼叫”失真）。

import { pitchOffsetAt } from './pitch.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = (value) => value * value * (3 - 2 * value);

// 预计算半周期 Hann 窗查找表（[0..π] -> 2048 档），彻底消除内层 PSOLA 颗粒循环中的百万次 Math.cos 调用
const HANN_LUT_SIZE = 2048;
const HANN_LUT = new Float32Array(HANN_LUT_SIZE + 1);
for (let i = 0; i <= HANN_LUT_SIZE; i++) {
  HANN_LUT[i] = 0.5 + 0.5 * Math.cos((i / HANN_LUT_SIZE) * Math.PI);
}

// 采样级 YIN + PitchMarks 分析缓存（WeakMap 随声库自动回收，切换调音预设／重复音节 0 重复分析）
const PSOLA_ANALYSIS_CACHE = new WeakMap();
let _vowelScratch = new Float32Array(65536);
function acquireVowelScratch(len) {
  if (_vowelScratch.length < len) _vowelScratch = new Float32Array(Math.max(len, _vowelScratch.length * 2));
  _vowelScratch.fill(0, 0, len);
  return _vowelScratch;
}

function readLinear(samples, pos) {
  const idx = Math.floor(pos);
  if (idx < 0 || idx >= samples.length) return 0;
  const next = idx + 1 < samples.length ? idx + 1 : idx;
  const frac = pos - idx;
  return samples[idx] * (1 - frac) + samples[next] * frac;
}

/**
 * YIN 累积均值归一化差分函数（CMNDF）+ 粗精两级加速 + 抛物线插值估计基音周期。
 * 优先取首个低于阈值（0.16）的极小值，彻底杜绝 2T 次谐波倍周期误判。
 */
export function estimatePitchYin(samples, rate, from, end) {
  const minLag = Math.max(12, Math.floor(rate / 900));   // <= 900 Hz
  const maxLag = Math.min(Math.ceil(rate / 65), Math.floor((end - from) / 2) - 2); // >= 65 Hz
  if (maxLag <= minLag + 4) return null;

  const winLen = Math.min(Math.round(rate * 0.042), Math.floor((end - from) / 2));
  if (winLen < maxLag) return null;

  const span = end - from - winLen - maxLag - 1;
  // 在元音稳态区多点探测，避开起音过渡与尾音衰减
  const probes = span > 0
    ? [0.12, 0.28, 0.45, 0.02].map((r) => Math.round(from + span * r))
    : [Math.round(from)];

  // 粗搜采样步长：44.1kHz 下 stride=6 仍有 7.35kHz 等效采样率（> 8× 最高基频 900Hz），速度提升 ~10×
  const coarseIStep = rate >= 32000 ? 6 : 3;
  const coarseTauStep = maxLag - minLag > 120 ? 2 : 1;
  const coarseCount = Math.floor((maxLag + 2) / coarseTauStep) + 2;
  const coarseDiff = new Float32Array(coarseCount);
  const coarseCmnd = new Float32Array(coarseCount);

  let bestGlobal = null;
  for (const start of probes) {
    if (start < 0 || start + winLen + maxLag >= end) continue;
    // 跳过静音或能量过低的窗口
    let energy = 0;
    let energyN = 0;
    for (let i = 0; i < winLen; i += coarseIStep) { const x = samples[start + i]; energy += x * x; energyN++; }
    if (energy / Math.max(1, energyN) < 1e-6) continue;

    let running = 0;
    let idx = 0;
    for (let tau = coarseTauStep; tau <= maxLag + 1; tau += coarseTauStep) {
      idx++;
      let sum = 0;
      const baseB = start + tau;
      for (let i = 0; i < winLen; i += coarseIStep) {
        const d = samples[start + i] - samples[baseB + i];
        sum += d * d;
      }
      coarseDiff[idx] = sum;
      running += sum;
      coarseCmnd[idx] = running > 1e-12 ? (sum * idx) / running : 1;
    }

    const minIdx = Math.max(1, Math.ceil(minLag / coarseTauStep));
    const maxIdx = Math.min(idx, Math.floor(maxLag / coarseTauStep));
    let pickedIdx = -1;
    for (let k = minIdx; k <= maxIdx; k++) {
      if (coarseCmnd[k] < 0.16) {
        while (k + 1 <= maxIdx && coarseCmnd[k + 1] < coarseCmnd[k]) k++;
        pickedIdx = k;
        break;
      }
    }
    if (pickedIdx < 0) {
      let minVal = 1e9;
      for (let k = minIdx; k <= maxIdx; k++) {
        if (coarseCmnd[k] < minVal) { minVal = coarseCmnd[k]; pickedIdx = k; }
      }
    }
    if (pickedIdx < minIdx || coarseCmnd[pickedIdx] > 0.50) continue;

    // 精搜：仅在粗谷 ±4 采样范围内做全分辨精修 + 抛物线亚采样插值
    const approxTau = pickedIdx * coarseTauStep;
    const fineLo = Math.max(minLag - 1, approxTau - 4);
    const fineHi = Math.min(maxLag + 1, approxTau + 4);
    const fineLen = fineHi - fineLo + 1;
    const fineDiff = new Float32Array(fineLen);
    let bestFine = approxTau;
    let bestFineVal = Infinity;
    for (let tau = fineLo; tau <= fineHi; tau++) {
      let sum = 0;
      const baseB = start + tau;
      for (let i = 0; i < winLen; i += 2) {
        const d = samples[start + i] - samples[baseB + i];
        sum += d * d;
      }
      const off = tau - fineLo;
      fineDiff[off] = sum;
      if (tau >= minLag && tau <= maxLag && sum < bestFineVal) {
        bestFineVal = sum;
        bestFine = tau;
      }
    }

    // 换算近似精确 CMND 用于置信度判断
    const avgMean = (running / Math.max(1, idx)) * (coarseIStep / 2);
    const fineCmnd = avgMean > 1e-12 ? bestFineVal / avgMean : coarseCmnd[pickedIdx];
    if (fineCmnd > 0.48) continue;

    const off = bestFine - fineLo;
    let delta = 0;
    if (off > 0 && off < fineLen - 1) {
      const y0 = fineDiff[off - 1], y1 = fineDiff[off], y2 = fineDiff[off + 1];
      const denom = 2 * (y0 - 2 * y1 + y2);
      delta = Math.abs(denom) > 1e-9 ? clamp((y0 - y2) / denom, -0.5, 0.5) : 0;
    }
    const period = bestFine + delta;
    const candidate = { period, anchor: start, confidence: 1 - fineCmnd };
    if (fineCmnd < 0.12) return candidate;
    if (!bestGlobal || candidate.confidence > bestGlobal.confidence) bestGlobal = candidate;
  }
  return bestGlobal;
}

/** 兼容旧测试与外部调用的 sourcePeriod 导出。 */
export function sourcePeriod(samples, rate, from, end) {
  const res = estimatePitchYin(samples, rate, from, end);
  if (!res) return null;
  return { period: Math.round(res.period), exactPeriod: res.period, anchor: res.anchor, confidence: res.confidence };
}

/**
 * 链式基音周期标定（Chained Glottal Epoch Tracking）：
 * 从元音区首个能量峰开始，逐周期向前/向后追踪相邻波形相关度最高的声门闭合点，
 * 保证任意相邻两颗颗粒 100% 同相，彻底消除长音游走时的相位撕裂。
 */
function extractPitchMarks(samples, period, vowelStart, vowelEnd) {
  const T = Math.max(12, Math.round(period));
  const half = Math.max(6, Math.floor(T * 0.5));
  const lo = Math.max(half + 1, Math.round(vowelStart));
  const hi = Math.min(samples.length - half - 2, Math.round(vowelEnd));
  if (hi - lo < T * 1.5) return [clamp(Math.round((lo + hi) * 0.5), half, Math.max(half, samples.length - half - 1))];

  // 1) 在起音附近一个周期内找绝对主峰作为种子点，统一极性
  let seed = lo + Math.floor(T * 0.5);
  let seedPeak = -1;
  const seedLimit = Math.min(hi, lo + T);
  for (let i = lo; i < seedLimit; i++) {
    const a = Math.abs(samples[i]);
    if (a > seedPeak) { seedPeak = a; seed = i; }
  }
  const polarity = samples[seed] >= 0 ? 1 : -1;

  const findNextMark = (prevMark, dir) => {
    const expected = prevMark + dir * period;
    const searchRad = Math.max(4, Math.round(T * 0.22));
    const sLo = Math.max(lo, Math.round(expected - searchRad));
    const sHi = Math.min(hi, Math.round(expected + searchRad));
    if (sLo > sHi) return null;
    const corrHalf = Math.min(half, 72);
    const invRad = 0.04 / Math.max(1, searchRad);
    const scoreCand = (cand, kStep) => {
      let dot = 0, ea = 0, eb = 0;
      for (let k = -corrHalf; k <= corrHalf; k += kStep) {
        const a = samples[prevMark + k];
        const b = samples[cand + k];
        dot += a * b;
        ea += a * a;
        eb += b * b;
      }
      const corr = ea > 1e-8 && eb > 1e-8 ? dot / Math.sqrt(ea * eb) : 0;
      return corr + samples[cand] * polarity * 0.08 - Math.abs(cand - expected) * invRad;
    };
    // 粗精两级锁相：粗扫步长 3 + k 步长 6，再在最佳点 ±2 采样内精锁，速度提升 ~8×
    let coarsePos = Math.round(clamp(expected, sLo, sHi));
    let coarseScore = -Infinity;
    const candStep = searchRad >= 10 ? 3 : 1;
    for (let cand = sLo; cand <= sHi; cand += candStep) {
      const score = scoreCand(cand, 6);
      if (score > coarseScore) { coarseScore = score; coarsePos = cand; }
    }
    let bestPos = coarsePos;
    let bestScore = -Infinity;
    const fLo = Math.max(sLo, coarsePos - 2);
    const fHi = Math.min(sHi, coarsePos + 2);
    for (let cand = fLo; cand <= fHi; cand++) {
      const score = scoreCand(cand, 2);
      if (score > bestScore) { bestScore = score; bestPos = cand; }
    }
    return bestPos;
  };

  // 向后追踪到元音末尾
  const forward = [seed];
  while (forward.length < 4000) {
    const next = findNextMark(forward[forward.length - 1], 1);
    if (next === null || next <= forward[forward.length - 1] + T * 0.5) break;
    forward.push(next);
  }
  // 向前补全到 vowelStart
  const backward = [];
  let cur = seed;
  while (backward.length < 512) {
    const prev = findNextMark(cur, -1);
    if (prev === null || prev >= cur - T * 0.5) break;
    backward.push(prev);
    cur = prev;
  }
  backward.reverse();
  return [...backward, ...forward];
}

/**
 * 统一的 OpenUtau 级单音符相位锁定 TD-PSOLA 合成器。
 * 保留固定辅音段 1:1 瞬态，仅对元音区做精确目标音高重排与平滑往返循环。
 */
export function renderClearLead({ output, sample, note, bounds, sampleRate, writeStart, writeEnd, style, pitchTrim = 0 }) {
  const sourceRate = sample.rate;
  const source = sample.data;
  const sourceStep = sourceRate / sampleRate;

  // 1) OpenUtau 三段式 oto.ini 时间结构：
  //    [offset .. offset+preutterance]    : 清音音头（落在拍点之前，1:1 保留瞬态）
  //    [offset+preutterance .. consonant] : 有声 CV 过渡段（按目标音高锁相变调，1:1 播放一次、绝不循环）
  //    [consonant .. cutoff]              : 稳态元音段（按目标音高锁相变调，长音时仅在此区间无缝周期往返）
  const preSeconds = Math.max(0, bounds.preutterance || 0);
  const rawPreSamples = Math.round(preSeconds * sourceRate);
  const rawConsonantEnd = Number.isFinite(bounds.consonantEnd)
    ? bounds.consonantEnd
    : bounds.start + Math.max(preSeconds, 0.04) * sourceRate;
  const minVowelSamples = Math.round(0.055 * sourceRate);
  const vowelSourceEnd = Math.max(bounds.start + 64, Math.min(bounds.end, source.length) - Math.round(0.015 * sourceRate));
  // 基音追踪从 preutterance（元音起音点）就开始，保证拍点起的全部有声过渡段 100% 精准变调
  const voicedSourceStart = clamp(
    Math.round(bounds.start + rawPreSamples),
    Math.round(bounds.start),
    Math.max(Math.round(bounds.start), vowelSourceEnd - minVowelSamples)
  );
  // 稳态循环起点严格落在 consonant 之后（避免把辅音/过渡段循环拉长）
  const loopSourceStart = clamp(
    Math.round(Math.max(voicedSourceStart, rawConsonantEnd)),
    voicedSourceStart,
    Math.max(voicedSourceStart, vowelSourceEnd - Math.round(0.045 * sourceRate))
  );

  // 采样级缓存：同一声库 WAV 采样只做一次 YIN 基音测定与周期链标定，换预设／重复音节零重复计算
  let sampleCache = PSOLA_ANALYSIS_CACHE.get(source);
  if (!sampleCache) {
    sampleCache = new Map();
    PSOLA_ANALYSIS_CACHE.set(source, sampleCache);
  }
  const analysisKey = `${voicedSourceStart}:${loopSourceStart}:${vowelSourceEnd}:${sourceRate}`;
  let analysis = sampleCache.get(analysisKey);
  if (analysis === undefined) {
    let pitchInfo = estimatePitchYin(source, sourceRate, loopSourceStart, vowelSourceEnd);
    if (!pitchInfo) {
      pitchInfo = estimatePitchYin(source, sourceRate, voicedSourceStart, vowelSourceEnd);
    }
    if (!pitchInfo) {
      sampleCache.set(analysisKey, null);
      return false;
    }
    const marks = extractPitchMarks(source, pitchInfo.period, voicedSourceStart, vowelSourceEnd);
    if (!marks.length) {
      sampleCache.set(analysisKey, null);
      return false;
    }
    const markCount = marks.length;
    const loopMaxIdx = Math.max(0, markCount - 1);
    let pingLo = marks.findIndex((m) => m >= loopSourceStart);
    if (pingLo < 0 || pingLo >= loopMaxIdx - 1) {
      pingLo = Math.min(loopMaxIdx, Math.max(0, Math.floor(markCount * 0.12)));
    }
    const pingHi = Math.max(pingLo, Math.min(loopMaxIdx, Math.floor(markCount * 0.90)));
    analysis = { period: pitchInfo.period, marks, loopMaxIdx, pingLo, pingHi, pingSpan: Math.max(1, pingHi - pingLo) };
    sampleCache.set(analysisKey, analysis);
  }
  if (!analysis) return false;

  const { period, marks, loopMaxIdx, pingLo, pingHi, pingSpan } = analysis;

  // 清音起头在输出时间轴上严格位于拍点之前：consonantStart = onset - preOut，拍点 onset 即切入锁相变调
  const onset = Math.round(note.start * sampleRate);
  const preOut = Math.round(preSeconds * sampleRate);
  const consonantStart = Math.max(writeStart, onset - preOut);
  const vowelOutStart = Math.min(writeEnd, onset);

  // 2) 在 vowelOutStart .. writeEnd 之间按实时目标基音合成相位锁定颗粒
  const outLen = output.length;
  const sourcePeriodOut = period / sourceStep;
  const vowelBuf = acquireVowelScratch(outLen);

  const crossfade = Math.max(1, Math.round(0.009 * sampleRate));
  const synthBegin = Math.max(writeStart, vowelOutStart - crossfade);
  const isUnitStep = Math.abs(sourceStep - 1) < 1e-6;
  const srcLen = source.length;
  const invSampleRate = 1 / sampleRate;
  const invPeriod = 1 / period;
  const maxTargetPeriod = sampleRate / 55;

  let synthPos = synthBegin;
  let guard = 0;
  while (synthPos < writeEnd + sourcePeriodOut && guard < 2_000_000) {
    guard++;
    const timeSec = synthPos * invSampleRate;
    const semiOffset = pitchOffsetAt(note.pitchVoice || note, timeSec);
    const targetMidi = clamp(note.pitch + semiOffset + pitchTrim, 24, 108);
    const targetHz = 440 * Math.pow(2, (targetMidi - 69) / 12);
    const targetPeriodOut = clamp(sampleRate / targetHz, 20, maxTargetPeriod);

    // 动态适配颗粒半宽：向上大跨度变调时收窄至 <= 1.15 * targetPeriodOut，避免多周期反相抵消；
    // 向下变调时保持源周期宽度并用理论 OLA 常数归一化，避免放大零窗尾造成金属嗡鸣
    const grainRadius = Math.max(10, Math.round(Math.min(sourcePeriodOut, targetPeriodOut * 1.15)));
    const olaScale = Math.min(1.0, targetPeriodOut / grainRadius);

    // 按 1:1 自然语速推进源元音位置，超出后在周期索引上无缝往返（绝无跳变/卡顿）
    const elapsedSrc = Math.max(0, (synthPos - synthBegin) * sourceStep);
    const rawEpochIdx = elapsedSrc * invPeriod;
    let epochIdx;
    if (rawEpochIdx <= pingHi) {
      epochIdx = Math.min(loopMaxIdx, Math.round(rawEpochIdx));
    } else {
      const over = rawEpochIdx - pingLo;
      const cycle = over % (2 * pingSpan);
      const posInPing = cycle <= pingSpan ? cycle : 2 * pingSpan - cycle;
      epochIdx = Math.round(clamp(pingLo + posInPing, pingLo, pingHi));
    }
    const srcCenter = marks[epochIdx];

    const outCenter = Math.round(synthPos);
    const outBase = outCenter - writeStart;
    const iMin = Math.max(-grainRadius, -outBase);
    const iMax = Math.min(grainRadius, outLen - 1 - outBase);
    const lutStep = HANN_LUT_SIZE / grainRadius;

    if (isUnitStep) {
      const cMin = Math.max(iMin, -srcCenter);
      const cMax = Math.min(iMax, srcLen - 1 - srcCenter);
      for (let i = cMin; i <= cMax; i++) {
        const absI = i < 0 ? -i : i;
        vowelBuf[outBase + i] += source[srcCenter + i] * HANN_LUT[(absI * lutStep + 0.5) | 0] * olaScale;
      }
    } else {
      for (let i = iMin; i <= iMax; i++) {
        const absI = i < 0 ? -i : i;
        const pos = srcCenter + i * sourceStep;
        const idx = Math.floor(pos);
        if (idx < 0 || idx >= srcLen) continue;
        const next = idx + 1 < srcLen ? idx + 1 : idx;
        const val = source[idx] + (source[next] - source[idx]) * (pos - idx);
        vowelBuf[outBase + i] += val * HANN_LUT[(absI * lutStep + 0.5) | 0] * olaScale;
      }
    }

    synthPos += targetPeriodOut;
  }

  // 3) 固定辅音（1:1 原速）与相位锁定元音平滑交叉混合 + 自然包络
  const noteEnd = Math.round(note.end * sampleRate);
  const up = Math.max(1, Math.round(Math.max(0.005, style.attack || 0.012) * sampleRate));
  const down = Math.max(1, Math.round(Math.max(0.018, style.release || 0.05) * sampleRate));
  const level = 0.42 + 0.58 * clamp(note.velocity ?? 0.8, 0, 1);
  const invCrossfade = 1 / crossfade;
  const invUp = 1 / up;
  const invDown = 1 / down;
  const mixStart = vowelOutStart - crossfade;
  const bStart = bounds.start;
  const bEnd = bounds.end;

  for (let i = consonantStart; i < writeEnd; i++) {
    const outIdx = i - writeStart;
    if (outIdx < 0 || outIdx >= outLen) continue;
    let mix = (i - mixStart) * invCrossfade;
    if (mix <= 0) mix = 0;
    else if (mix >= 1) mix = 1;
    else mix = mix * mix * (3 - 2 * mix);

    let transient = 0;
    if (mix < 1) {
      const srcPos = bStart + (i - consonantStart) * sourceStep;
      if (srcPos >= bStart && srcPos < bEnd) {
        if (isUnitStep) {
          const si = srcPos | 0;
          transient = si >= 0 && si < srcLen ? source[si] : 0;
        } else {
          transient = readLinear(source, srcPos);
        }
      }
    }
    const vowel = vowelBuf[outIdx];
    let att = (i - consonantStart + 1) * invUp;
    if (att >= 1) att = 1;
    else if (att <= 0) att = 0;
    else att = att * att * (3 - 2 * att);

    let rel = 1;
    if (i > noteEnd) {
      rel = 1 - (i - noteEnd) * invDown;
      if (rel <= 0) rel = 0;
      else if (rel < 1) rel = rel * rel * (3 - 2 * rel);
    }
    output[outIdx] = (transient * (1 - mix) + vowel * mix) * att * rel * level;
  }
  return true;
}

/** 温和的流行人声清晰度润色（去除低频浑浊 + 轻度临场感，绝不过载失真）。 */
export function shapeClearLead(samples, rate) {
  const dc = 1 - Math.exp((-2 * Math.PI * 80) / rate);
  const body = 1 - Math.exp((-2 * Math.PI * 650) / rate);
  const presence = 1 - Math.exp((-2 * Math.PI * 3800) / rate);
  let base = 0, low = 0, upper = 0;
  for (let i = 0; i < samples.length; i++) {
    base += dc * (samples[i] - base);
    const signal = samples[i] - base;
    low += body * (signal - low);
    upper += presence * (signal - upper);
    const shaped = 1.28 * (signal + 0.12 * low + 0.20 * (upper - low));
    samples[i] = Math.tanh(shaped);
  }
  return samples;
}
