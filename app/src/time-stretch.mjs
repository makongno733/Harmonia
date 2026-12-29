// HARMONIA · WSOLA 不变调时间伸缩（Warp）+ 不变速移调 + 等功率交叉淡化引擎
// 纯 Float32Array 高性能实现，浏览器 / Electron 实时播放与离线导出共用，零外部依赖。

const _warpCache = new WeakMap();

function hannWindow(size) {
  const win = new Float32Array(size);
  const denom = Math.max(1, size - 1);
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }
  return win;
}

/** 线性/三次 Hermite 重采样（用于变调与变速组合）。 */
export function resampleChannel(input, ratio) {
  const r = Math.max(0.125, Math.min(8, Number(ratio) || 1));
  if (Math.abs(r - 1) < 1e-4) return new Float32Array(input);
  const outLen = Math.max(1, Math.round(input.length / r));
  const out = new Float32Array(outLen);
  const last = input.length - 1;
  for (let i = 0; i < outLen; i++) {
    const pos = i * r;
    const i1 = Math.floor(pos);
    const frac = pos - i1;
    const y0 = input[Math.max(0, i1 - 1)];
    const y1 = input[Math.min(last, i1)];
    const y2 = input[Math.min(last, i1 + 1)];
    const y3 = input[Math.min(last, i1 + 2)];
    const c0 = y1;
    const c1 = 0.5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
    out[i] = ((c3 * frac + c2) * frac + c1) * frac + c0;
  }
  return out;
}

/**
 * WSOLA（Waveform Similarity Overlap-Add）不变调时间伸缩。
 * @param {Float32Array} input 单声道输入样本
 * @param {number} stretchRatio 输出时长 / 输入时长（>1 变慢拉长，<1 变快缩短，音高不变）
 * @param {number} sampleRate 采样率
 */
export function wsolaStretchChannel(input, stretchRatio, sampleRate = 44100) {
  const ratio = Math.max(0.25, Math.min(4.0, Number(stretchRatio) || 1));
  if (!input || input.length < 64 || Math.abs(ratio - 1) < 1e-3) {
    return new Float32Array(input || 0);
  }
  const winSize = Math.max(256, Math.min(2048, (Math.round(sampleRate * 0.024) >> 1) << 1));
  const synHop = winSize >> 1;
  const searchRadius = Math.max(32, winSize >> 2);
  const outLen = Math.max(1, Math.round(input.length * ratio));
  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);
  const win = hannWindow(winSize);

  // 首帧直接写入
  const firstCount = Math.min(winSize, input.length, outLen);
  for (let i = 0; i < firstCount; i++) {
    out[i] += input[i] * win[i];
    norm[i] += win[i];
  }

  let prevNaturalPos = synHop;
  for (let outPos = synHop; outPos < outLen; outPos += synHop) {
    const targetInPos = Math.round(outPos / ratio);
    const minSearch = Math.max(0, targetInPos - searchRadius);
    const maxSearch = Math.min(Math.max(0, input.length - winSize), targetInPos + searchRadius);

    // 用互相关寻找与上一帧自然延续最匹配的波形起点（消除相位抵消与金属颤声）
    let bestInPos = Math.max(0, Math.min(Math.max(0, input.length - winSize), targetInPos));
    if (maxSearch > minSearch && prevNaturalPos + synHop <= input.length) {
      let bestCorr = -Infinity;
      const cmpLen = Math.min(synHop, input.length - prevNaturalPos, winSize);
      // 步长 4 粗搜 + 步长 1 精搜，提速 4 倍且精度无损
      let coarseBest = bestInPos;
      for (let cand = minSearch; cand <= maxSearch; cand += 4) {
        let dot = 0;
        let energy = 1e-9;
        for (let k = 0; k < cmpLen; k += 2) {
          const ref = input[prevNaturalPos + k];
          const cur = input[cand + k];
          dot += ref * cur;
          energy += cur * cur;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestCorr) {
          bestCorr = score;
          coarseBest = cand;
        }
      }
      bestCorr = -Infinity;
      const fineMin = Math.max(minSearch, coarseBest - 4);
      const fineMax = Math.min(maxSearch, coarseBest + 4);
      for (let cand = fineMin; cand <= fineMax; cand++) {
        let dot = 0;
        let energy = 1e-9;
        for (let k = 0; k < cmpLen; k++) {
          const ref = input[prevNaturalPos + k];
          const cur = input[cand + k];
          dot += ref * cur;
          energy += cur * cur;
        }
        const score = dot / Math.sqrt(energy);
        if (score > bestCorr) {
          bestCorr = score;
          bestInPos = cand;
        }
      }
    }

    const copyLen = Math.min(winSize, input.length - bestInPos, outLen - outPos);
    for (let i = 0; i < copyLen; i++) {
      out[outPos + i] += input[bestInPos + i] * win[i];
      norm[outPos + i] += win[i];
    }
    prevNaturalPos = bestInPos + synHop;
  }

  for (let i = 0; i < outLen; i++) {
    if (norm[i] > 1e-5) out[i] /= norm[i];
  }
  return out;
}

/** 联合时间伸缩与移调处理（不变调改速 + 不变速移调）。 */
export function timeStretchAndPitchShift(channelData, {
  stretchRatio = 1,
  semitones = 0,
  sampleRate = 44100
} = {}) {
  const stretch = Math.max(0.25, Math.min(4.0, Number(stretchRatio) || 1));
  const semi = Math.max(-24, Math.min(24, Number(semitones) || 0));
  if (Math.abs(stretch - 1) < 1e-3 && Math.abs(semi) < 1e-3) {
    return new Float32Array(channelData);
  }
  const pitchFactor = Math.pow(2, semi / 12);
  // 先做 WSOLA 伸缩（总伸缩倍率 = stretch * pitchFactor），再按 pitchFactor 重采样得到目标时长 + 目标音高
  const wsolaRatio = Math.max(0.25, Math.min(4.0, stretch * pitchFactor));
  const stretched = Math.abs(wsolaRatio - 1) < 1e-3
    ? channelData
    : wsolaStretchChannel(channelData, wsolaRatio, sampleRate);
  if (Math.abs(pitchFactor - 1) < 1e-4) return stretched;
  return resampleChannel(stretched, pitchFactor);
}

/**
 * 将 AudioBuffer 按 Warp 参数进行缓存式不变调伸缩 / 移调。
 * 支持真实 Web Audio AudioBuffer 以及 Node 单元测试中的类 AudioBuffer 对象。
 */
export function warpAudioBuffer(ctx, buffer, {
  sourceBpm = null,
  targetBpm = null,
  stretchRatio = null,
  semitones = 0,
  cents = 0
} = {}) {
  if (!buffer) return null;
  const computedStretch = Number.isFinite(stretchRatio) && stretchRatio > 0
    ? stretchRatio
    : (Number.isFinite(sourceBpm) && sourceBpm > 0 && Number.isFinite(targetBpm) && targetBpm > 0
      ? sourceBpm / targetBpm
      : 1);
  const totalSemi = (Number(semitones) || 0) + (Number(cents) || 0) / 100;
  if (Math.abs(computedStretch - 1) < 1e-3 && Math.abs(totalSemi) < 1e-3) return buffer;

  const key = `${computedStretch.toFixed(4)}:${totalSemi.toFixed(3)}`;
  let byBuffer = _warpCache.get(buffer);
  if (byBuffer?.has(key)) return byBuffer.get(key);

  const channels = buffer.numberOfChannels || 1;
  const sampleRate = buffer.sampleRate || 44100;
  const processed = [];
  let maxLen = 1;
  for (let c = 0; c < channels; c++) {
    const ch = timeStretchAndPitchShift(buffer.getChannelData(c), {
      stretchRatio: computedStretch,
      semitones: totalSemi,
      sampleRate
    });
    processed.push(ch);
    if (ch.length > maxLen) maxLen = ch.length;
  }

  let outBuf;
  if (ctx && typeof ctx.createBuffer === 'function') {
    outBuf = ctx.createBuffer(channels, maxLen, sampleRate);
    for (let c = 0; c < channels; c++) outBuf.getChannelData(c).set(processed[c]);
  } else if (typeof AudioBuffer === 'function') {
    outBuf = new AudioBuffer({ numberOfChannels: channels, length: maxLen, sampleRate });
    for (let c = 0; c < channels; c++) outBuf.getChannelData(c).set(processed[c]);
  } else {
    outBuf = {
      numberOfChannels: channels,
      length: maxLen,
      sampleRate,
      duration: maxLen / sampleRate,
      getChannelData: (c) => processed[c]
    };
  }

  if (!byBuffer) {
    byBuffer = new Map();
    _warpCache.set(buffer, byBuffer);
  }
  if (byBuffer.size > 16) byBuffer.delete(byBuffer.keys().next().value);
  byBuffer.set(key, outBuf);
  return outBuf;
}

/** 计算同轨相邻重叠片段的等功率交叉淡化时长（自动避免拼接爆音）。 */
export function applyOverlapCrossfades(segments, secondsPerBeat = 0.5) {
  if (!Array.isArray(segments) || segments.length < 2) return segments || [];
  const cloned = segments.map((s) => ({ ...s }));
  const byTrack = new Map();
  for (const seg of cloned) {
    if (!byTrack.has(seg.trackId)) byTrack.set(seg.trackId, []);
    byTrack.get(seg.trackId).push(seg);
  }
  for (const list of byTrack.values()) {
    list.sort((a, b) => a.startBeat - b.startBeat);
    for (let i = 0; i < list.length - 1; i++) {
      const prev = list[i];
      const next = list[i + 1];
      if (prev.crossfade === false || next.crossfade === false) continue;
      const prevEnd = prev.startBeat + (prev.lengthBeats || 0);
      const overlapBeats = prevEnd - next.startBeat;
      if (overlapBeats > 1e-4) {
        const xfadeSec = Math.min(1.5, Math.max(0.008, overlapBeats * secondsPerBeat));
        prev.fadeOut = Math.max(prev.fadeOut || 0, xfadeSec);
        next.fadeIn = Math.max(next.fadeIn || 0, xfadeSec);
        prev.equalPowerFade = true;
        next.equalPowerFade = true;
      }
    }
  }
  return cloned;
}
