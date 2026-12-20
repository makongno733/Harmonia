// 歌声分句缓存验证：命中、局部重渲染、语言/表情失效、进度与取消。
import { Voicebank, VocalCache, buildVocalSegments } from '../src/vocal/index.mjs';

function makeBank(readFile) {
  const entries = ['a', 'i', 'u', 'e', 'o'].map((alias) => ({
    file: alias + '.wav', alias, offset: 0, consonant: 0, cutoff: 0, cutoffFromEnd: false, preutterance: 0.02, overlap: 0.008
  }));
  return new Voicebank({ name: 'vowel-demo', entries, files: entries.map((entry) => entry.file), otoText: 'demo', bankPitch: 57, loadSample: async (file) => readFile(file) });
}

function makeProject() {
  const notes = (lyric) => [{ id: 'n1', start: 0, duration: 1, pitch: 60, velocity: 0.8, lyric }];
  return {
    format: 'museline', version: 1, id: 'p', name: 'cache-test', bpm: 120, bars: 8, root: 0, scale: 'minor', masterGain: 0.8,
    tracks: [{
      id: 'v1', name: '歌声', kind: 'vocal', instrument: 'keys', color: '#e0a6b8', gain: 0.8, pan: 0, mute: false, solo: false, locked: false,
      vocal: { bankPitch: 57, language: 'ja' },
      patterns: [
        { id: 'p1', name: 'A', length: 4, notes: notes('a') },
        { id: 'p2', name: 'B', length: 4, notes: notes('i') },
        { id: 'p3', name: 'C', length: 4, notes: notes('u') }
      ],
      clips: [
        { id: 'c1', patternId: 'p1', start: 0, length: 4 },
        { id: 'c2', patternId: 'p2', start: 4, length: 4 },
        { id: 'c3', patternId: 'p3', start: 8, length: 4 }
      ]
    }]
  };
}

export async function run() {
  const voicebank = makeBank(async (file) => {
    // 只有 oto 里用到的元音；返回一个简单正弦，足够验证缓存与进度
    const rate = 44100;
    const length = Math.round(rate * 0.4);
    const out = new ArrayBuffer(44 + length * 2);
    const view = new DataView(out);
    const write = (offset, text) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
    write(0, 'RIFF'); view.setUint32(4, 36 + length * 2, true); write(8, 'WAVE'); write(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    write(36, 'data'); view.setUint32(40, length * 2, true);
    for (let i = 0; i < length; i++) view.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 220 * i) / rate) * 12000, true);
    return out;
  });
  const decodeContext = new OfflineAudioContext(1, 1, 44100);
  const cache = new VocalCache(24);
  const project = makeProject();
  const out = {};

  const progress = [];
  const first = await buildVocalSegments({ project, voicebank, cache, decodeContext, onProgress: (event) => progress.push(event.done) });
  out.first = { rendered: first.rendered, cached: first.cached, segments: first.segments.length, progress };
  out.progressOk = progress.length >= 4 && progress[progress.length - 1] === 3;

  const second = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.second = { rendered: second.rendered, cached: second.cached };

  // 改一个 clip 的歌词 → 只重渲染这一段
  project.tracks[0].patterns[1].notes[0].lyric = 'e';
  const third = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.partial = { rendered: third.rendered, cached: third.cached };

  // 换语言 → 全部失效
  project.tracks[0].vocal.language = 'zh';
  const fourth = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.language = { rendered: fourth.rendered, cached: fourth.cached };

  // 换颤音深度 → 全部失效
  project.tracks[0].vocal.style = { portamento: 0.06, vibratoDepth: 0.5 };
  const fifth = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.style = { rendered: fifth.rendered, cached: fifth.cached };

  // 取消：第一次进度回调后立即要求取消
  let calls = 0;
  const cancelled = await buildVocalSegments({
    project, voicebank, cache: new VocalCache(), decodeContext,
    onProgress: () => { calls += 1; },
    shouldCancel: () => calls >= 1
  });
  out.cancel = { cancelled: cancelled.cancelled, segments: cancelled.segments.length };
  out.cancelOk = cancelled.cancelled === true && cancelled.segments.length < 3;

  out.ok = out.first.rendered === 3 && out.first.cached === 0
    && out.second.rendered === 0 && out.second.cached === 3
    && out.partial.rendered === 1 && out.partial.cached === 2
    && out.language.rendered === 3 && out.language.cached === 0
    && out.style.rendered === 3 && out.style.cached === 0
    && out.progressOk && out.cancelOk;
  return out;
}
