// 音频轨验证：素材加载、源偏移对齐、淡入淡出、缺失素材处理、
// 以及“较长工程”的渲染耗时。
import { demoProject, createAudioTrack, audioClip } from '../src/model.mjs';
import { AudioAssetLibrary, audioSegmentsForProject } from '../src/audio-assets.mjs';
import { renderWav } from '../src/audio.mjs';
import { parseSoundFont } from '../src/sf2/parse.mjs';
import { SoundFontBank } from '../src/sf2/player.mjs';

const ASSET_ID = 'cafebabe';
const RATE = 44100;

function decodeWav(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = view.getUint16(22, true);
  const frames = view.getUint32(40, true) / (channels * 2);
  const data = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += view.getInt16(44 + (i * channels + c) * 2, true) / 32768;
    data[i] = sum / channels;
  }
  return { data, frames, sampleRate: view.getUint32(24, true) };
}

function peakOf(data) {
  let peak = 0;
  for (const value of data) peak = Math.max(peak, Math.abs(value));
  return +peak.toFixed(4);
}

function onset(data, threshold = 0.02) {
  for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > threshold) return i / RATE;
  return -1;
}

function rmsWindow(data, fromSec, seconds) {
  const start = Math.round(fromSec * RATE);
  const end = Math.min(data.length, start + Math.round(seconds * RATE));
  let sum = 0;
  for (let i = start; i < end; i++) sum += data[i] * data[i];
  return +Math.sqrt(sum / Math.max(1, end - start)).toFixed(4);
}

function projectWithClip({ sourceOffset = 0, fadeIn = 0, fadeOut = 0, start = 2, length = 2 } = {}) {
  const project = demoProject();
  project.bpm = 120; // 1 拍 = 0.5 秒；片段从第 2 拍（1.0 秒）开始
  project.tracks = [];
  project.bars = 4;
  const track = createAudioTrack('音频轨', 16);
  track.clips.push(audioClip({ assetId: ASSET_ID, start, length, sourceOffset, fadeIn, fadeOut, name: '对齐测试' }));
  project.tracks.push(track);
  return project;
}

export async function run(fontBuffer) {
  const bank = new SoundFontBank(parseSoundFont(fontBuffer));
  const out = {};

  // 1) 源偏移对齐：从素材第 0.5 秒开始（正好是 1kHz 音的起点）
  {
    const project = projectWithClip({ sourceOffset: 0.5, length: 2 });
    const segments = await prepare(project);
    out.segments = segments.map((segment) => ({ startBeat: segment.startBeat, lengthBeats: segment.lengthBeats, bufferSeconds: +segment.duration.toFixed(3) }));
    const wav = decodeWav(await renderWav(project, { bank, audioSegments: segments }));
    out.alignment = {
      expectedOnset: 1.0,
      onset: +onset(wav.data).toFixed(3),
      peak: peakOf(wav.data),
      toneRms: rmsWindow(wav.data, 1.1, 0.3)
    };
  }

  // 2) 淡入：0.4 秒淡入应让起点明显更轻
  {
    const project = projectWithClip({ sourceOffset: 0.5, length: 2, fadeIn: 0.4 });
    const segments = await prepare(project);
    const wav = decodeWav(await renderWav(project, { bank, audioSegments: segments }));
    out.fadeIn = { atStart: rmsWindow(wav.data, 1.01, 0.06), afterFade: rmsWindow(wav.data, 1.45, 0.2) };
  }

  // 3) 缺失素材：不产生声音，并且如实报告
  {
    const project = projectWithClip({ sourceOffset: 0 });
    project.tracks[0].clips[0].assetId = 'deadbeef';
    const segments = await prepare(project);
    out.missing = {
      segments: segments.length,
      withBuffer: segments.filter((segment) => segment.buffer).length,
      reported: audioMissing,
      renderPeak: peakOf(decodeWav(await renderWav(project, { bank, audioSegments: segments })).data)
    };
  }

  // 4) 切片：切成两段后的音频应与原来一致（切口不加淡出）
  {
    const whole = projectWithClip({ sourceOffset: 0.5, length: 4, start: 2 });
    const wholeWav = decodeWav(await renderWav(whole, { bank, audioSegments: await prepare(whole) }));

    const split = projectWithClip({ sourceOffset: 0.5, length: 4, start: 2 });
    const clip = split.tracks[0].clips[0];
    const secondsPerBeat = 60 / split.bpm; // 0.5
    const leftBeats = 2;
    split.tracks[0].clips = [
      { ...clip, id: 'left', length: leftBeats, fadeOut: 0 },
      { ...clip, id: 'right', start: clip.start + leftBeats, length: clip.length - leftBeats, sourceOffset: clip.sourceOffset + leftBeats * secondsPerBeat, fadeIn: 0 }
    ];
    const splitWav = decodeWav(await renderWav(split, { bank, audioSegments: await prepare(split) }));
    let maxDiff = 0, sumDiff = 0;
    for (let i = 0; i < Math.min(wholeWav.frames, splitWav.frames); i++) {
      const diff = Math.abs(wholeWav.data[i] - splitWav.data[i]);
      maxDiff = Math.max(maxDiff, diff);
      sumDiff += diff * diff;
    }
    out.split = {
      maxDiff: +maxDiff.toFixed(5),
      rmsDiff: +Math.sqrt(sumDiff / wholeWav.frames).toFixed(5),
      wholePeak: peakOf(wholeWav.data),
      splitPeak: peakOf(splitWav.data)
    };
  }

  // 5) 较长工程：32 小节 + 音频片段，测渲染耗时与是否有削波
  {
    const project = projectWithClip({ sourceOffset: 0.5, length: 8, start: 4 });
    project.bars = 32;
    project.bpm = 120;
    const started = Date.now();
    const segments = await prepare(project);
    const wav = decodeWav(await renderWav(project, { bank, audioSegments: segments }));
    out.longProject = {
      seconds: +(wav.frames / RATE).toFixed(2),
      renderMs: Date.now() - started,
      peak: peakOf(wav.data)
    };
  }

  return out;

  async function prepare(project) {
    const library = new AudioAssetLibrary();
    const decodeContext = new OfflineAudioContext(1, 1, RATE);
    const result = await library.prepare(project, decodeContext);
    audioMissing = result.missing.length;
    return audioSegmentsForProject(project).map((segment) => ({
      ...segment,
      buffer: library.buffers.get(segment.assetId)?.buffer || null,
      duration: library.buffers.get(segment.assetId)?.duration || 0
    }));
  }
}

let audioMissing = 0;
