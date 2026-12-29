import { buildDiffSingerSegments } from './vocal/diffsinger.mjs';
import { buildBuiltinVocalSegments, buildVocaloidSegments } from './vocal/builtin-singers.mjs';
// 后台导出页：在隐藏窗口（独立渲染进程）里完成渲染与编码。
// 主进程按块接收字节写入文件；点“取消”时主进程直接销毁这个窗口，渲染随之中断。

import { renderProjectBuffer } from './audio.mjs';
import { AudioAssetLibrary, audioSegmentsForProject, AUDIO_SAMPLE_RATE } from './audio-assets.mjs';
import { warpAudioBuffer } from './time-stretch.mjs';
import { Voicebank, VocalCache, buildVocalSegments, VOCAL_SAMPLE_RATE } from './vocal/index.mjs';
import { samplerSampleIds } from './sampler.mjs';
import { encodeExport, normalizeBuffer, sliceBuffer, limitTruePeak } from './export.mjs';
import { barStartBeat, beatToSeconds, totalBeatsForProject } from './tempo-map.mjs';
import { parseSoundFont } from './sf2/parse.mjs';
import { SoundFontBank } from './sf2/player.mjs';

const api = window.exportApi;

async function loadBank(libraryId, toneMode = 'faithful') {
  const response = await fetch(`museline://font/${encodeURIComponent(libraryId || 'core')}`);
  if (!response.ok) throw new Error('音色库不可用：' + libraryId);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return new SoundFontBank(parseSoundFont(bytes), { toneMode });
}

function chunks(bytes, size = 4 * 1024 * 1024) {
  const list = [];
  for (let offset = 0; offset < bytes.length; offset += size) list.push(bytes.subarray(offset, offset + size));
  return list;
}

api.onRun(async (payload) => {
  try {
    api.progress({ stage: '准备音源', done: 0, total: 1 });
    // 按工程里实际用到的库逐个加载（用户 SF2 也要用上），并沿用工程的明亮度设置
    const toneMode = payload.project.soundfontTone || 'faithful';
    let bank = null;
    let missingLibraries = [];
    if (payload.project.soundfont !== false) {
      const libraryIds = new Set(['core']);
      for (const track of payload.project.tracks) {
        if ((track.kind || 'midi') === 'midi' && track.voice?.libraryId) libraryIds.add(track.voice.libraryId);
      }
      const banks = new Map();
      for (const libraryId of libraryIds) {
        api.progress({ stage: `加载音色库 ${libraryId}`, done: 0.02, total: 1 });
        try { banks.set(libraryId, await loadBank(libraryId, toneMode)); }
        catch { missingLibraries.push(libraryId); }
      }
      if (!banks.size) throw new Error('音色库都不可用，无法导出。');
      bank = banks;
      if (missingLibraries.length) api.progress({ stage: `缺少音色库 ${missingLibraries.length} 个`, done: 0.05, total: 1 });
    }
    api.progress({ stage: '离线渲染', done: 0.1, total: 1 });
    const project = payload.project;
    // 与界面内导出相同的准备步骤：按目标导出采样率解码音频与采样，避免 96/192 kHz 导出被 44.1 kHz 截断高频
    const targetDecodeRate = Math.max(8000, Math.min(192000, Number(payload.options?.sampleRate) || AUDIO_SAMPLE_RATE));
    const decodeContext = new OfflineAudioContext(1, 1, targetDecodeRate);
    let audioSegments = [];
    let samplerAssets = new Map();
    let vocalSegments = [];
    const missingAssets = [];

    if (project.tracks.some((track) => track.kind === 'audio')) {
      api.progress({ stage: '加载音频素材', done: 0.2, total: 1 });
      const library = new AudioAssetLibrary();
      const prepared = await library.prepare(project, decodeContext);
      for (const item of prepared.missing || []) missingAssets.push({ kind: 'audio', id: item.assetId });
      audioSegments = audioSegmentsForProject(project).map((segment) => {
        const entry = library.buffers.get(segment.assetId);
        let buffer = entry?.buffer || null;
        if (buffer && segment.warp && (segment.warp.enabled || segment.warp.semitones || segment.warp.cents)) {
          buffer = warpAudioBuffer(decodeContext, buffer, {
            sourceBpm: segment.warp.enabled ? (segment.warp.sourceBpm || project.bpm) : null,
            targetBpm: segment.warp.enabled ? project.bpm : null,
            semitones: segment.warp.semitones || 0,
            cents: segment.warp.cents || 0
          });
        }
        return {
          ...segment,
          buffer,
          duration: buffer?.duration || entry?.duration || 0
        };
      });
    }

    if (project.tracks.some((track) => track.kind === 'sampler')) {
      api.progress({ stage: '加载采样', done: 0.3, total: 1 });
      const inlineMap = payload.inlineSamples && typeof payload.inlineSamples === 'object' ? payload.inlineSamples : {};
      for (const id of samplerSampleIds(project)) {
        try {
          if (inlineMap[id]) {
            const raw = inlineMap[id];
            const ab = raw instanceof ArrayBuffer ? raw.slice(0) : raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
            const decoded = await decodeContext.decodeAudioData(ab);
            samplerAssets.set(id, { buffer: decoded, duration: decoded.duration });
            continue;
          }
          const response = await fetch(`museline://sample/${encodeURIComponent(id)}`);
          if (!response.ok) { missingAssets.push({ kind: 'sample', id }); continue; }
          const decoded = await decodeContext.decodeAudioData(await response.arrayBuffer());
          samplerAssets.set(id, { buffer: decoded, duration: decoded.duration });
        } catch {
          missingAssets.push({ kind: 'sample', id });
        }
      }
    }

    const vocalContext = new OfflineAudioContext(1, 1, VOCAL_SAMPLE_RATE);
    const diff = await buildDiffSingerSegments(project, api.diffRender, vocalContext, {
      onProgress: ({ done, total }) => api.progress({ stage: `DiffSinger 合成 ${done}/${total}`, done: 0.4, total: 1 })
    });
    vocalSegments.push(...diff.segments);
    for (const miss of diff.misses) missingAssets.push({ kind: 'library', id: 'diffsinger:' + miss.reason.slice(0, 80) });

    const builtin = await buildBuiltinVocalSegments({
      project,
      decodeContext: vocalContext,
      onProgress: ({ done, total }) => api.progress({ stage: `内置歌姬合成 ${done}/${total}`, done: 0.42, total: 1 })
    });
    vocalSegments.push(...builtin.segments);

    const vocaloid = await buildVocaloidSegments({
      project,
      decodeContext: vocalContext,
      sampleRate: VOCAL_SAMPLE_RATE,
      onProgress: ({ done, total }) => api.progress({ stage: `VOCALOID 轨合成 ${done}/${total}`, done: 0.44, total: 1 })
    });
    vocalSegments.push(...vocaloid.segments);
    for (const miss of vocaloid.misses) missingAssets.push({ kind: 'audio', id: 'vocaloid:' + miss.reason.slice(0, 80) });

    if (project.tracks.some((track) => track.kind === 'vocal' && !['diffsinger', 'builtin', 'vocaloid'].includes(track.vocal?.engine)) && payload.voicebank) {
      api.progress({ stage: '渲染歌声', done: 0.4, total: 1 });
      const voicebank = Voicebank.fromIndex({ ...payload.voicebank, baseUrl: 'museline://voicebank/' });
      const result = await buildVocalSegments({
        onProgress: ({ done, total }) => api.progress({ stage: `合成歌声 ${done}/${total}`, done: 0.4 + (done / Math.max(1, total)) * 0.2, total: 1 }),
        project, voicebank, cache: new VocalCache(), decodeContext: vocalContext
      });
      vocalSegments = vocalSegments.concat(result.segments);
    }

    const buffer = await renderProjectBuffer(project, {
      bank,
      sampleRate: payload.options.sampleRate,
      channels: payload.options.channels,
      audioSegments,
      samplerAssets,
      vocalSegments,
      onRenderProgress:(done,total)=>api.progress({stage:`离线渲染 ${done}/${total} 段`,done:.60+.18*done/total,total:1})
    });
    api.progress({ stage: '归一化与编码', done: 0.8, total: 1 });
    let output = buffer;
    const { startBar, endBar, tailMode } = payload.options;
    if (Number.isFinite(startBar) && Number.isFinite(endBar) && endBar > startBar) {
      const startSec = beatToSeconds(payload.project, barStartBeat(payload.project, startBar));
      const endSec = beatToSeconds(payload.project, barStartBeat(payload.project, endBar));
      const tailSec = tailMode === 'cut' ? 0 : 0.8;
      output = sliceBuffer(buffer, startSec, endSec + tailSec);
    } else if (tailMode === 'cut') {
      const exactDuration = beatToSeconds(payload.project, totalBeatsForProject(payload.project));
      if (buffer.duration > exactDuration + 0.05) output = sliceBuffer(buffer, 0, exactDuration);
    }
    if (payload.options.normalize) normalizeBuffer(output, -1);
    if (payload.options.truePeak) limitTruePeak(output, -1);
    const encoded = encodeExport(output, {
      format: payload.options.format,
      bitDepth: payload.options.bitDepth,
      dither: payload.options.dither
    });
    api.progress({ stage: '写入文件', done: 0.95, total: 1 });
    const parts = chunks(encoded.bytes);
    for (let index = 0; index < parts.length; index++) api.chunk({ index, data: parts[index] });
    api.done({ bytes: encoded.bytes.length, missingAudio: missingAssets, missingLibraries });
  } catch (error) {
    api.failed(String(error?.message || error));
  }
});
