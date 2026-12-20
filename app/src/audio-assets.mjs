// 音频轨素材：从应用素材库读取并解码，供播放与导出共用。
//
// 素材通过 museline://audio/<assetId> 由主进程按登记表提供；
// 缺失的素材明确记为 missing，不产生静音占位。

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
      // 标记来源，便于诊断与测试区分音频素材
      decoded.muselineAsset = assetId;
      const entry = { buffer: decoded, duration: decoded.duration, sampleRate: decoded.sampleRate };
      this.buffers.set(assetId, entry);
      return entry;
    } catch (error) {
      this.missing.set(assetId, error?.message || '读取失败');
      return null;
    }
  }

  /** 预先加载工程里用到的素材，返回缺失清单。 */
  async prepare(project, decodeContext) {
    const ids = new Set();
    for (const track of project.tracks) {
      if (track.kind !== 'audio') continue;
      for (const clip of track.clips) if (clip.assetId) ids.add(clip.assetId);
    }
    await Promise.all([...ids].map((id) => this.load(id, decodeContext)));
    const missing = [...ids].filter((id) => !this.buffers.has(id)).map((id) => ({ assetId: id, reason: this.missing.get(id) || '未找到素材' }));
    return { loaded: [...ids].filter((id) => this.buffers.has(id)).length, missing };
  }

  clear() { this.buffers.clear(); this.missing.clear(); }
}

/** 把音频轨的 clip 展开成可调度的段落（拍为单位）。 */
export function audioSegmentsForProject(project) {
  const segments = [];
  for (const track of project.tracks) {
    if (track.kind !== 'audio') continue;
    for (const clip of track.clips) {
      if (!clip.assetId) continue;
      segments.push({
        trackId: track.id,
        assetId: clip.assetId,
        startBeat: clip.start,
        lengthBeats: clip.length,
        sourceOffset: Math.max(0, clip.sourceOffset || 0),
        fadeIn: Math.max(0, clip.fadeIn || 0),
        fadeOut: Math.max(0, clip.fadeOut || 0)
      });
    }
  }
  return segments;
}
