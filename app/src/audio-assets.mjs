// 音频轨素材：从应用素材库读取并解码，供播放与导出共用。
//
// 素材通过 museline://audio/<assetId> 由主进程按登记表提供；
// 支持 Multi-Take Comping 选段拼贴、Warp 不变调伸缩元数据与重叠等功率交叉淡化。

import { applyOverlapCrossfades } from './time-stretch.mjs';

export const AUDIO_SAMPLE_RATE = 44100;

export class AudioAssetLibrary {
  constructor() {
    this.buffers = new Map(); // assetId -> {buffer, duration, sampleRate}
    this.missing = new Map(); // assetId -> reason
  }

  async load(assetId, decodeContext) {
    if (this.buffers.has(assetId)) return this.buffers.get(assetId);
    if (this.missing.has(assetId)) return null;
    try {
      const response = await fetch(`museline://audio/${encodeURIComponent(assetId)}`);
      if (!response.ok) throw new Error(`素材不可用（${response.status}）`);
      const bytes = await response.arrayBuffer();
      const decoded = await decodeContext.decodeAudioData(bytes.slice(0));
      decoded.muselineAsset = assetId;
      const entry = { buffer: decoded, duration: decoded.duration, sampleRate: decoded.sampleRate };
      this.buffers.set(assetId, entry);
      return entry;
    } catch (error) {
      this.missing.set(assetId, error?.message || '读取失败');
      return null;
    }
  }

  /** 预先加载工程里用到的素材（含多 Take Comping 引用的素材），返回缺失清单。 */
  async prepare(project, decodeContext) {
    const ids = new Set();
    for (const track of project.tracks) {
      if (track.kind !== 'audio') continue;
      for (const clip of track.clips) {
        if (clip.assetId) ids.add(clip.assetId);
        if (Array.isArray(clip.compRegions)) {
          for (const reg of clip.compRegions) {
            if (reg?.assetId) ids.add(reg.assetId);
            const take = (clip.takes || []).find((t) => t.id === reg?.takeId);
            if (take?.assetId) ids.add(take.assetId);
          }
        }
      }
    }
    await Promise.all([...ids].map((id) => this.load(id, decodeContext)));
    const missing = [...ids].filter((id) => !this.buffers.has(id)).map((id) => ({ assetId: id, reason: this.missing.get(id) || '未找到素材' }));
    return { loaded: [...ids].filter((id) => this.buffers.has(id)).length, missing };
  }

  clear() { this.buffers.clear(); this.missing.clear(); }
}

/** 把音频轨的 clip（含 Swipe Comping 分段与 Warp/Crossfade 参数）展开成可调度的段落。 */
export function audioSegmentsForProject(project) {
  const spb = 60 / Math.max(30, Number(project?.bpm) || 120);
  const segments = [];
  for (const track of project.tracks) {
    if (track.kind !== 'audio') continue;
    for (const clip of track.clips) {
      const warp = clip.warp && typeof clip.warp === 'object' ? { ...clip.warp } : null;
      if (Array.isArray(clip.compRegions) && clip.compRegions.length) {
        const takesById = new Map((clip.takes || []).map((t) => [t.id, t]));
        const regions = [...clip.compRegions].sort((a, b) => a.startBeat - b.startBeat);
        for (let idx = 0; idx < regions.length; idx++) {
          const reg = regions[idx];
          const take = takesById.get(reg.takeId);
          const assetId = reg.assetId || take?.assetId || clip.assetId;
          if (!assetId) continue;
          const localStart = Math.max(0, Number(reg.startBeat) || 0);
          const localEnd = Math.min(clip.length || localStart, Number(reg.endBeat) || 0);
          if (localEnd <= localStart + 1e-4) continue;
          const xfade = Math.max(0, Math.min(0.25, Number(reg.crossfadeSec) || 0.015));
          const baseOffset = Math.max(0, take?.sourceOffset ?? clip.sourceOffset ?? 0);
          segments.push({
            trackId: track.id,
            clipId: clip.id,
            assetId,
            startBeat: clip.start + localStart,
            lengthBeats: localEnd - localStart,
            sourceOffset: baseOffset + localStart * spb,
            fadeIn: idx === 0 ? Math.max(0, clip.fadeIn || 0) : xfade,
            fadeOut: idx === regions.length - 1 ? Math.max(0, clip.fadeOut || 0) : xfade,
            warp,
            crossfade: clip.crossfade !== false
          });
        }
        continue;
      }
      if (!clip.assetId) continue;
      segments.push({
        trackId: track.id,
        clipId: clip.id,
        assetId: clip.assetId,
        startBeat: clip.start,
        lengthBeats: clip.length,
        sourceOffset: Math.max(0, clip.sourceOffset || 0),
        fadeIn: Math.max(0, clip.fadeIn || 0),
        fadeOut: Math.max(0, clip.fadeOut || 0),
        warp,
        crossfade: clip.crossfade !== false
      });
    }
  }
  return applyOverlapCrossfades(segments, spb);
}
