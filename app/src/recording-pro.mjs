// Cakewalk 风格专业录音管理模块（预备拍 Count-In / 循环穿插 Punch / 输入监听电平 / 多轨 Take 分层管理 / 延迟补偿）

const STORAGE_KEY = 'harmonia.recording.pro.v2';

export const DEFAULT_RECORDING_CONFIG = Object.freeze({
  countInBars: 1,       // 0 = 关, 1 = 1小节(4拍), 2 = 2小节(8拍)
  punchEnabled: false,  // 按循环选区自动穿插录（Punch-In / Punch-Out）
  inputMonitor: false,  // 录音前/录音中输入实时监听
  latencyMs: 0,         // 录音延迟自动补偿（-200 .. +200 ms）
  autoDenoise: false    // 录音结束后自动执行 FFT 频谱降噪并保存干净新 Take
});

export function normalizeRecordingConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const countInBars = [0, 1, 2].includes(Number(src.countInBars)) ? Number(src.countInBars) : DEFAULT_RECORDING_CONFIG.countInBars;
  const latencyMs = Math.max(-200, Math.min(200, Math.round(Number(src.latencyMs) || 0)));
  return {
    countInBars,
    punchEnabled: Boolean(src.punchEnabled),
    inputMonitor: Boolean(src.inputMonitor),
    latencyMs,
    autoDenoise: Boolean(src.autoDenoise)
  };
}

export function loadRecordingConfig() {
  try {
    return normalizeRecordingConfig(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return { ...DEFAULT_RECORDING_CONFIG };
  }
}

export function saveRecordingConfig(cfg) {
  const next = normalizeRecordingConfig(cfg);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
  return next;
}

/** 计算延迟补偿后的源偏移秒数（防止音频开头被切或拍点滞后）。 */
export function applyLatencyCompensation(durationSeconds, latencyMs = 0) {
  const dur = Math.max(0, Number(durationSeconds) || 0);
  const ms = Math.max(-200, Math.min(200, Number(latencyMs) || 0));
  if (ms <= 0 || dur <= 0) return 0;
  return Number(Math.min(dur * 0.45, ms / 1000).toFixed(4));
}

/** 完整双向延迟补偿：正值裁剪音频开头（sourceOffset），负值将片段起点向后推移（startShiftBeats）。 */
export function applyLatencyShift(durationSeconds, latencyMs = 0, bpm = 120) {
  const ms = Math.max(-200, Math.min(200, Number(latencyMs) || 0));
  if (ms >= 0) return { sourceOffset: applyLatencyCompensation(durationSeconds, ms), startShiftBeats: 0 };
  const shiftSec = Math.abs(ms) / 1000;
  const beats = Number((shiftSec * Math.max(30, Math.min(300, Number(bpm) || 120)) / 60).toFixed(4));
  return { sourceOffset: 0, startShiftBeats: beats };
}

/** Cakewalk Take Comping：向音频片段追加一条新 Take 并自动设为当前生效 Take。 */
export function recordTakeToClip(clip, { assetId, name, duration, sourceOffset = 0 }) {
  if (!clip || !assetId) return null;
  if (!Array.isArray(clip.takes)) clip.takes = [];
  if (!clip.takes.length && clip.assetId) {
    clip.takes.push({
      id: 'take-1',
      name: 'Take 1',
      assetId: clip.assetId,
      duration: clip.duration || duration,
      sourceOffset: clip.sourceOffset || 0
    });
  }
  const idx = clip.takes.length + 1;
  const take = {
    id: `take-${Date.now().toString(36)}-${idx}`,
    name: `Take ${idx}`,
    assetId,
    fileName: name || `Take ${idx}.wav`,
    duration,
    sourceOffset
  };
  clip.takes.push(take);
  clip.activeTakeId = take.id;
  clip.assetId = take.assetId;
  clip.name = name || clip.name;
  clip.duration = duration;
  clip.sourceOffset = sourceOffset;
  return take;
}

/** 切换音频片段当前试听/导出的 Take。 */
export function switchClipTake(clip, takeId) {
  if (!clip || !Array.isArray(clip.takes)) return false;
  const take = clip.takes.find((t) => t.id === takeId);
  if (!take) return false;
  clip.activeTakeId = take.id;
  clip.assetId = take.assetId;
  clip.duration = take.duration ?? clip.duration;
  clip.sourceOffset = take.sourceOffset ?? 0;
  return true;
}

/** 删除一条不需要的 Take（至少保留 1 条）。 */
export function deleteClipTake(clip, takeId) {
  if (!clip || !Array.isArray(clip.takes) || clip.takes.length <= 1) return false;
  const idx = clip.takes.findIndex((t) => t.id === takeId);
  if (idx < 0) return false;
  clip.takes.splice(idx, 1);
  if (Array.isArray(clip.compRegions)) {
    clip.compRegions = clip.compRegions.filter((r) => r.takeId !== takeId);
  }
  if (clip.activeTakeId === takeId) {
    const fallback = clip.takes[Math.max(0, idx - 1)] || clip.takes[0];
    if (fallback) switchClipTake(clip, fallback.id);
  }
  return true;
}

/**
 * Multi-Take Swipe Comping：在音频片段的局部拍区间指定生效 Take，并自动裁切旧重叠区间、附加无缝交叉淡化。
 */
export function setCompRegion(clip, { startBeat, endBeat, takeId, crossfadeSec = 0.015 }) {
  if (!clip || !Array.isArray(clip.takes)) return null;
  const take = clip.takes.find((t) => t.id === takeId);
  if (!take) return null;
  const s = Math.max(0, Math.min(clip.length || 0, Number(startBeat) || 0));
  const e = Math.max(s, Math.min(clip.length || 0, Number(endBeat) || 0));
  if (e - s <= 0.01) return null;

  const existing = Array.isArray(clip.compRegions) && clip.compRegions.length
    ? clip.compRegions
    : [{ startBeat: 0, endBeat: clip.length || e, takeId: clip.activeTakeId || clip.takes[0].id, assetId: clip.assetId, crossfadeSec }];

  const next = [];
  for (const r of existing) {
    if (r.endBeat <= s + 1e-6 || r.startBeat >= e - 1e-6) {
      next.push({ ...r });
      continue;
    }
    if (r.startBeat < s - 1e-6) next.push({ ...r, endBeat: s });
    if (r.endBeat > e + 1e-6) next.push({ ...r, startBeat: e });
  }
  const region = {
    startBeat: +s.toFixed(4),
    endBeat: +e.toFixed(4),
    takeId: take.id,
    assetId: take.assetId,
    crossfadeSec: Math.max(0, Math.min(0.25, Number(crossfadeSec) || 0.015))
  };
  next.push(region);
  next.sort((a, b) => a.startBeat - b.startBeat);
  // 合并相邻同 Take 区间
  const merged = [];
  for (const r of next) {
    const prev = merged[merged.length - 1];
    if (prev && prev.takeId === r.takeId && Math.abs(prev.endBeat - r.startBeat) < 1e-4) {
      prev.endBeat = r.endBeat;
    } else {
      merged.push(r);
    }
  }
  clip.compRegions = merged;
  return merged;
}

export function clearCompRegions(clip) {
  if (!clip) return;
  delete clip.compRegions;
}

/** 预备拍倒计时：按工程 BPM 逐拍播放节拍器提示音并触发 UI 倒计时。 */
export async function runCountIn({ bpm = 120, bars = 1, beatsPerBar = 4, playClick, onBeat, isCancelled }) {
  const totalBeats = Math.max(0, Math.round(bars) * beatsPerBar);
  if (!totalBeats) return true;
  const beatMs = (60 / Math.max(30, Math.min(300, Number(bpm) || 120))) * 1000;
  for (let i = 0; i < totalBeats; i++) {
    if (isCancelled?.()) return false;
    const isAccent = i % beatsPerBar === 0;
    const remaining = totalBeats - i;
    onBeat?.({ index: i, total: totalBeats, remaining, bar: Math.floor(i / beatsPerBar) + 1, beat: (i % beatsPerBar) + 1, accent: isAccent });
    playClick?.(isAccent);
    await new Promise((resolve) => setTimeout(resolve, beatMs));
  }
  return !isCancelled?.();
}
