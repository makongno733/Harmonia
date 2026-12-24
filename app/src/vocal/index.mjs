// 歌声轨的渲染与缓存。
//
// 声库由用户自行安装（例如重音 Teto 的 UTAU 版本），应用只读取本机文件夹，
// 不随包分发、不上传。找不到声库时明确报告，不产生假音频。

import { normalizeVocalStyle } from './pitch.mjs';
import { parseOto, decodeOtoBytes, resolveAlias, detectVoicebankType, voicebankFingerprint, lyricToKana } from './oto.mjs';
import { parsePrefixMap, parseCharacterTxt } from './prefix-map.mjs';
import { noteArticulations, annotatePrevVowels, renderPhrase, clipNotesToSeconds, DEFAULT_BANK_PITCH } from './render.mjs';

export { lyricToKana, DEFAULT_BANK_PITCH };

export const VOCAL_SAMPLE_RATE = 44100;

export class VocalCache {
  constructor(limit = 48) { this.limit = limit; this.map = new Map(); }
  key(parts) { return parts.join('::'); }
  has(key) { return this.map.has(key); }
  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    // 简单 LRU：命中后移到末尾
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }
  set(key, value) {
    this.map.set(key, value);
    while (this.map.size > this.limit) this.map.delete(this.map.keys().next().value);
    return value;
  }
  clear() { this.map.clear(); }
  get size() { return this.map.size; }
}

export class Voicebank {
  constructor({ name, path = '', entries, files, otoText, prefixMapText = '', characterText = '', bankPitch = DEFAULT_BANK_PITCH, baseUrl, loadSample }) {
    this.name = name || '未命名声库';
    this.path = path || '';
    this.entries = entries || [];
    this.files = files || [];
    this.otoText = otoText || '';
    this.prefixMapText = prefixMapText || '';
    this.prefixMap = parsePrefixMap(this.prefixMapText);
    this.character = parseCharacterTxt(characterText || '');
    this.bankType = detectVoicebankType(this.entries);
    this.bankPitch = bankPitch;
    this.baseUrl = baseUrl || '';
    // 测试或其它宿主可以注入自定义采样读取方式，避免依赖协议
    this.loadSample = loadSample || null;
    this.fingerprint = voicebankFingerprint({ name: this.name, files: this.files, otoText: this.otoText + '::' + this.prefixMapText });
    this.samples = new Map(); // entry.file -> {data,rate} | null
    this.pendingSamples = new Map();
  }

  static fromIndex(index) {
    const bytes = index.otoBytes instanceof Uint8Array ? index.otoBytes : null;
    const otoText = index.otoText ?? (bytes ? decodeOtoBytes(bytes) : '');
    return new Voicebank({
      name: index.name,
      path: index.path || '',
      entries: index.entries ?? parseOto(otoText),
      files: index.files,
      otoText,
      prefixMapText: index.prefixMapText || '',
      characterText: index.characterText || '',
      bankPitch: index.bankPitch ?? DEFAULT_BANK_PITCH,
      baseUrl: index.baseUrl
    });
  }

  aliasFor(lyric, language = 'ja', options = null) { return resolveAlias(lyric, this.entries, language, options); }

  /** 取采样数据；失败返回 null，由调用方记录“未命中”。 */
  async sample(entry, decodeContext) {
    if (!entry) return null;
    if (this.samples.has(entry.file)) return this.samples.get(entry.file);
    if (this.pendingSamples.has(entry.file)) return this.pendingSamples.get(entry.file);
    const request = this.decodeSample(entry.file, decodeContext);
    this.pendingSamples.set(entry.file, request);
    const result = await request;
    this.samples.set(entry.file, result);
    this.pendingSamples.delete(entry.file);
    return result;
  }

  async decodeSample(file, decodeContext) {
    let result = null;
    try {
      let bytes = null;
      if (this.loadSample) {
        bytes = await this.loadSample(file);
      } else {
        const url = `${this.baseUrl}${file.split('/').map(encodeURIComponent).join('/')}`;
        const response = await fetch(url);
        if (response.ok) bytes = await response.arrayBuffer();
      }
      if (bytes) {
        const audio = await decodeContext.decodeAudioData(bytes.slice ? bytes.slice(0) : bytes);
        result = { data: audio.getChannelData(0).slice(), rate: audio.sampleRate };
      }
    } catch {
      result = null;
    }
    return result;
  }
}

/** 渲染一条 clip 的歌声，返回 44.1 kHz 的 AudioBuffer（与播放上下文无关）。 */
export async function renderVocalClip({ voicebank, notes, patternLength, clipStart, clipLength, bpm, lengthSeconds, decodeContext, sampleRate = VOCAL_SAMPLE_RATE, language = 'ja', style = null, bankPitch = voicebank.bankPitch }) {
  const expanded = annotatePrevVowels(clipNotesToSeconds({ notes, patternLength, clipStart, clipLength, bpm }));
  const cache = new Map();
  const getSample = (entry) => cache.get(entry.file) ?? null;

  // 先并行加载这一段用到的采样
  const files = new Set();
  const prefixMap = voicebank.prefixMap;
  for (const note of expanded) {
    for (const { entry } of noteArticulations(note, voicebank.entries, language, { prefixMap })) {
      if (entry) files.add(entry.file);
    }
  }
  await Promise.all([...files].map(async (file) => {
    const entry = voicebank.entries.find((item) => item.file === file);
    const sample = await voicebank.sample(entry, decodeContext);
    cache.set(file, sample);
  }));

  const result = renderPhrase({
    notes: expanded,
    entries: voicebank.entries,
    getSample,
    sampleRate,
    bankPitch,
    language,
    style,
    prefixMap,
    lengthSeconds
  });

  const context = decodeContext;
  const buffer = context.createBuffer(1, result.samples.length, sampleRate);
  buffer.getChannelData(0).set(result.samples);
  // 标记来源，便于诊断与测试区分“歌声段落”和采样音源
  buffer.muselineVocal = true;
  return {
    buffer,
    misses: result.misses,
    rendered: result.rendered,
    fingerprint: voicebank.fingerprint
  };
}

/** 缓存键：声库指纹 + 段落内容。歌词、音高、时值、调音高任一变化都会失效。 */
export const VOCAL_ENGINE_VERSION = 'openutau-psola-10';

export function vocalCacheKey({ voicebank, notes, patternLength, clipLength, bpm, bankPitch, language = 'ja', style = null, sampleRate = VOCAL_SAMPLE_RATE }) {
  return JSON.stringify([
    VOCAL_ENGINE_VERSION, voicebank.fingerprint, language, normalizeVocalStyle(style),
    bankPitch ?? voicebank.bankPitch, sampleRate, patternLength, clipLength, bpm,
    notes.map(note => [note.start, note.pitch, note.duration, note.lyric ?? '', note.velocity ?? null, note.drift ?? null, note.open ?? null, note.breath ?? null, note.pit ?? null, note.vib ?? null, note.vibratoRate ?? null, note.phonemes ?? null, note.pitCurve ?? null, note.vibCurve ?? null])
  ]);
}

/**
 * 为工程里的歌声轨生成可播放的段落。
 * 返回 [{trackId, startBeat, lengthBeats, buffer}] 以及未命中信息。
 * 缓存命中时不会重复渲染；歌词、音高、时值或声库变化都会让旧缓存失效。
 */
export async function buildVocalSegments({ project, voicebank, cache, decodeContext, sampleRate = VOCAL_SAMPLE_RATE, onProgress = null, shouldCancel = null, skipMuted = false }) {
  const segments = [];
  const misses = [];
  const renderedTracks = new Set();
  if (!voicebank) return { segments, misses, missing: 'no-voicebank', cancelled: false, rendered: 0, cached: 0 };

  const anySolo = skipMuted && project.tracks.some((t) => t.solo);
  // 先把所有片段列出来，方便报告进度与总量
  const jobs = [];
  for (const track of project.tracks) {
    if (track.kind !== 'vocal' || track.vocal?.engine === 'diffsinger' || track.vocal?.engine === 'builtin' || track.vocal?.engine === 'vocaloid') continue;
    if (skipMuted && (track.mute || (anySolo && !track.solo))) continue;
    renderedTracks.add(track.id);
    for (const clip of track.clips) {
      const pattern = track.patterns.find((item) => item.id === clip.patternId);
      if (!pattern) continue;
      const bankPitch = track.vocal?.bankPitch ?? voicebank.bankPitch;
      const language = track.vocal?.language || 'ja';
      const style = track.vocal?.style || null;
      const key = vocalCacheKey({
        voicebank, notes: pattern.notes, patternLength: pattern.length,
        clipLength: clip.length, bpm: project.bpm, bankPitch, language, style, sampleRate
      });
      jobs.push({ track, clip, pattern, bankPitch, language, style, key });
    }
  }

  let rendered = 0;
  let cached = 0;
  const total = jobs.length;
  for (let index = 0; index < jobs.length; index += 1) {
    if (shouldCancel?.()) return { segments, misses, cancelled: true, rendered, cached, total };
    const { track, clip, pattern, bankPitch, language, style, key } = jobs[index];
    onProgress?.({ done: index, total, trackId: track.id, clipId: clip.id });
    // Yield to browser events so progress can paint and a real cancel click can run.
    await new Promise(resolve => setTimeout(resolve, 0));
    if (shouldCancel?.()) return { segments, misses, cancelled: true, rendered, cached, total };
    const hit = cache?.get(key);
    if (hit) {
      segments.push({ trackId: track.id, startBeat: clip.start, lengthBeats: clip.length, buffer: hit.buffer, cached: true });
      for (const miss of hit.misses || []) misses.push({ trackId: track.id, ...miss });
      cached += 1;
      continue;
    }
    const lengthSeconds = (clip.length * 60) / project.bpm + 0.5;
    const result = await renderVocalClip({
      voicebank,
      notes: pattern.notes,
      patternLength: pattern.length,
      clipStart: clip.start,
      clipLength: clip.length,
      bpm: project.bpm,
      lengthSeconds,
      decodeContext,
      sampleRate,
      language,
      style,
      bankPitch
    });
    cache?.set(key, result);
    rendered += 1;
    segments.push({ trackId: track.id, startBeat: clip.start, lengthBeats: clip.length, buffer: result.buffer, cached: false });
    for (const miss of result.misses) misses.push({ trackId: track.id, ...miss });
  }
  if (shouldCancel?.()) return { segments, misses, cancelled: true, rendered, cached, total };
  onProgress?.({ done: total, total, finished: true });
  return { segments, misses, tracks: [...renderedTracks], rendered, cached, total, cancelled: false };
}
