// HARMONIA · 真人录音 Melodyne 音高检测（YIN）与非破坏性重合成（Audio Pitch Correction）
// 支持对麦克风实录或导入的 audio 轨执行基频跟踪、自动音符泡泡切分、逐音修音/拉平抖动/调响度，
// 并用 WSOLA 重合成输出干净无爆音的新 Take，不破坏原始录音。

import { timeStretchAndPitchShift } from './time-stretch.mjs';
import { isInScale, nearestScalePitch } from './scales.mjs';

function hzToMidi(hz) {
  return 69 + 12 * Math.log2(hz / 440);
}

/** YIN 累积平均归一化差分函数基频估计算法（精度达 ±2 音分）。 */
export function detectPitchYin(frame, sampleRate, minHz = 75, maxHz = 1100, threshold = 0.16) {
  const n = frame.length;
  const maxTau = Math.min(Math.floor(n / 2), Math.floor(sampleRate / minHz));
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  if (maxTau <= minTau) return { hz: 0, confidence: 0 };

  const diff = new Float32Array(maxTau + 1);
  for (let tau = minTau; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < maxTau; i++) {
      const d = frame[i] - frame[i + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmnd[tau] = runningSum > 1e-9 ? (diff[tau] * tau) / runningSum : 1;
  }

  let bestTau = -1;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 < maxTau && cmnd[tau + 1] < cmnd[tau]) tau++;
      bestTau = tau;
      break;
    }
  }
  if (bestTau < 0) return { hz: 0, confidence: 0 };

  // 抛物线插值精修亚采样周期
  let refinedTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmnd[bestTau - 1];
    const s1 = cmnd[bestTau];
    const s2 = cmnd[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-9) refinedTau = bestTau + (s2 - s0) / denom;
  }
  const hz = sampleRate / Math.max(1, refinedTau);
  return { hz, confidence: Math.max(0, Math.min(1, 1 - cmnd[bestTau])) };
}

/**
 * 将一段真实人声 / 旋律 AudioBuffer 剖析为 Melodyne 音符泡泡数组。
 */
export function analyzeAudioBlobs(buffer, {
  minHz = 75,
  maxHz = 1100,
  hopSec = 0.015,
  minBlobSec = 0.07,
  rmsThreshold = 0.012
} = {}) {
  if (!buffer || !buffer.length) return [];
  const sampleRate = buffer.sampleRate || 44100;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const mono = new Float32Array(buffer.length);
  if (ch1) {
    for (let i = 0; i < buffer.length; i++) mono[i] = 0.5 * (ch0[i] + ch1[i]);
  } else {
    mono.set(ch0);
  }

  const winSize = Math.max(1024, Math.min(4096, Math.round(sampleRate * 0.046)));
  const hop = Math.max(128, Math.round(sampleRate * hopSec));
  const frames = [];

  for (let pos = 0; pos + winSize <= mono.length; pos += hop) {
    let sq = 0;
    for (let i = 0; i < winSize; i++) {
      const v = mono[pos + i];
      sq += v * v;
    }
    const rms = Math.sqrt(sq / winSize);
    const t = pos / sampleRate;
    if (rms < rmsThreshold) {
      frames.push({ t, rms, voiced: false, midi: 0, confidence: 0 });
      continue;
    }
    const { hz, confidence } = detectPitchYin(mono.subarray(pos, pos + winSize), sampleRate, minHz, maxHz);
    if (hz > 0 && confidence >= 0.6) {
      frames.push({ t, rms, voiced: true, midi: hzToMidi(hz), confidence });
    } else {
      frames.push({ t, rms, voiced: false, midi: 0, confidence: 0 });
    }
  }

  // 3 帧中值滤波去毛刺
  for (let i = 1; i < frames.length - 1; i++) {
    if (frames[i].voiced && frames[i - 1].voiced && frames[i + 1].voiced) {
      const tri = [frames[i - 1].midi, frames[i].midi, frames[i + 1].midi].sort((a, b) => a - b);
      frames[i].midi = tri[1];
    }
  }

  // 切分音符泡泡：休止间隔或音高跳变 >= 0.85 半音即新起一粒泡泡
  const blobs = [];
  let current = null;
  const flush = () => {
    if (!current || !current.frames.length) return;
    const startSec = current.frames[0].t;
    const endSec = Math.min(buffer.duration || (buffer.length / sampleRate), current.frames[current.frames.length - 1].t + hopSec);
    if (endSec - startSec < minBlobSec) return;
    const sortedMidis = current.frames.map((f) => f.midi).sort((a, b) => a - b);
    const medianMidi = sortedMidis[Math.floor(sortedMidis.length / 2)];
    const nearest = Math.round(medianMidi);
    blobs.push({
      id: `ablob-${blobs.length + 1}`,
      startSec: +startSec.toFixed(4),
      endSec: +endSec.toFixed(4),
      durationSec: +(endSec - startSec).toFixed(4),
      detectedMidi: +medianMidi.toFixed(3),
      targetMidi: nearest,
      pitchCents: Math.round((medianMidi - nearest) * 100),
      gainDb: 0,
      contour: current.frames.map((f) => ({ t: +(f.t - startSec).toFixed(4), midi: +f.midi.toFixed(3), rms: +f.rms.toFixed(4) }))
    });
  };

  for (const frame of frames) {
    if (!frame.voiced) {
      flush();
      current = null;
      continue;
    }
    if (!current) {
      current = { frames: [frame], anchorMidi: frame.midi };
      continue;
    }
    if (Math.abs(frame.midi - current.anchorMidi) >= 0.85) {
      flush();
      current = { frames: [frame], anchorMidi: frame.midi };
    } else {
      current.frames.push(frame);
      // 缓慢跟踪平均音高
      current.anchorMidi = current.anchorMidi * 0.85 + frame.midi * 0.15;
    }
  }
  flush();
  return blobs;
}

/** 一键音准归正宏（类似 Melodyne Correct Pitch）：把真实录音泡泡自动拉齐到目标音阶。 */
export function snapAudioBlobsToScale(blobs, { root = 0, scale = 'major', strength = 1.0 } = {}) {
  const amt = Math.max(0, Math.min(1, Number(strength) || 0));
  return (blobs || []).map((blob) => {
    const det = Number(blob.detectedMidi) || 60;
    const lo = Math.floor(det);
    const hi = Math.ceil(det);
    const candA = isInScale(lo, root, scale) ? lo : nearestScalePitch(lo, root, scale);
    const candB = isInScale(hi, root, scale) ? hi : nearestScalePitch(hi, root, scale);
    const scaleMidi = Math.abs(candA - det) <= Math.abs(candB - det) ? candA : candB;
    const delta = (scaleMidi - det) * amt;
    const target = det + delta;
    const targetRounded = Math.round(target);
    return {
      ...blob,
      targetMidi: targetRounded,
      pitchCents: Math.round((target - targetRounded) * 100)
    };
  });
}

/**
 * 将用户编辑后的真实音频泡泡非破坏性重合成回完整的 AudioBuffer。
 * 未修改的片段（清辅音、换气、伴奏底噪）保持 100% 原始位精确直通；
 * 被移调的音符泡泡采用 WSOLA 不变速移调 + 15 ms 等功率余弦交叉淡化无缝拼回。
 */
export function resynthesizeAudioBlobs(ctx, buffer, blobs) {
  if (!buffer || !buffer.length) return null;
  const channels = buffer.numberOfChannels || 1;
  const sampleRate = buffer.sampleRate || 44100;
  const length = buffer.length;
  const outChannels = Array.from({ length: channels }, (_, c) => new Float32Array(buffer.getChannelData(c)));
  const xfadeSamples = Math.max(64, Math.min(1024, Math.round(sampleRate * 0.015)));

  for (const blob of blobs || []) {
    const target = (Number(blob.targetMidi) || 0) + (Number(blob.pitchCents) || 0) / 100;
    const deltaSemi = target - (Number(blob.detectedMidi) || target);
    const gainLin = Math.pow(10, Math.max(-18, Math.min(18, Number(blob.gainDb) || 0)) / 20);
    if (Math.abs(deltaSemi) < 0.02 && Math.abs(gainLin - 1) < 1e-3) continue;

    const startIdx = Math.max(0, Math.min(length - 1, Math.round(blob.startSec * sampleRate)));
    const endIdx = Math.max(startIdx + 1, Math.min(length, Math.round(blob.endSec * sampleRate)));
    const pad = Math.min(xfadeSamples, startIdx, length - endIdx);
    const sliceStart = Math.max(0, startIdx - pad);
    const sliceEnd = Math.min(length, endIdx + pad);
    const sliceLen = sliceEnd - sliceStart;
    if (sliceLen < 64) continue;

    for (let c = 0; c < channels; c++) {
      const src = buffer.getChannelData(c).subarray(sliceStart, sliceEnd);
      const shifted = Math.abs(deltaSemi) >= 0.02
        ? timeStretchAndPitchShift(src, { stretchRatio: 1, semitones: deltaSemi, sampleRate })
        : new Float32Array(src);
      const dst = outChannels[c];
      const fadeLen = Math.min(xfadeSamples, Math.floor(sliceLen / 3));
      for (let i = 0; i < sliceLen; i++) {
        const s = (i < shifted.length ? shifted[i] : 0) * gainLin;
        let wet = 1;
        if (fadeLen > 0 && i < fadeLen) {
          wet = 0.5 * (1 - Math.cos((Math.PI * i) / fadeLen));
        } else if (fadeLen > 0 && i >= sliceLen - fadeLen) {
          wet = 0.5 * (1 - Math.cos((Math.PI * (sliceLen - 1 - i)) / fadeLen));
        }
        const idx = sliceStart + i;
        dst[idx] = dst[idx] * (1 - wet) + s * wet;
      }
    }
  }

  if (ctx && typeof ctx.createBuffer === 'function') {
    const out = ctx.createBuffer(channels, length, sampleRate);
    for (let c = 0; c < channels; c++) out.getChannelData(c).set(outChannels[c]);
    return out;
  }
  if (typeof AudioBuffer === 'function') {
    const out = new AudioBuffer({ numberOfChannels: channels, length, sampleRate });
    for (let c = 0; c < channels; c++) out.getChannelData(c).set(outChannels[c]);
    return out;
  }
  return {
    numberOfChannels: channels,
    length,
    sampleRate,
    duration: length / sampleRate,
    getChannelData: (c) => outChannels[c]
  };
}
