import { Voicebank, VocalCache, buildVocalSegments } from '../src/vocal/index.mjs';
import { encodeWav } from '../src/export.mjs';

// Explicit path and lyrics are required: never silently certify the demo as a real bank.
export async function run(_font, readFile, index) {
  if (!index?.supplied) throw new Error('请设置 KITHARA_VOICEBANK_PATH 为真实 UTAU 声库目录。');
  if (!index.entries.length) throw new Error('没有找到可读取的 oto.ini；此验证器不支持 DiffSinger 模型。');
  if (!index.lyrics.trim()) throw new Error('请设置 KITHARA_VOICEBANK_LYRICS，用空格分隔每个音符的歌词。');
  const lyrics = index.lyrics.trim().split(/\s+/);
  if (lyrics.length > 32) throw new Error('短句验证最多 32 个音符。');
  const voicebank = new Voicebank({ ...index, loadSample: readFile });
  const pattern = { id: 'p', length: lyrics.length, notes: lyrics.map((lyric, i) => ({ id: `n${i}`, start: i, duration: .9, pitch: 60, velocity: .8, lyric })) };
  const project = { bpm: 120, tracks: [{ id: 'v', kind: 'vocal', vocal: { language: index.language, bankPitch: index.bankPitch }, patterns: [pattern], clips: [{ id: 'c', patternId: 'p', start: 0, length: lyrics.length }] }] };
  const cache = new VocalCache(), progress = [], decodeContext = new OfflineAudioContext(1, 1, 44100);
  const started = performance.now();
  const result = await buildVocalSegments({ project, voicebank, cache, decodeContext, onProgress: event => progress.push(event.done) });
  const elapsedMs = Math.round(performance.now() - started);
  const buffer = result.segments[0].buffer;
  let peak = 0, energy = 0;
  for (const value of buffer.getChannelData(0)) { peak = Math.max(peak, Math.abs(value)); energy += value * value; }
  const repeat = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  return {
    ok: peak > .0001 && result.misses.length === 0 && repeat.cached === 1,
    voicebank: index.name, language: index.language, lyrics, elapsedMs, peak, rms: Math.sqrt(energy / buffer.length),
    misses: result.misses, progress, cachedOnRepeat: repeat.cached,
    pronunciationAccepted: false,
    note: '非静音与缓存检查不代表发音正确，需试听 WAV 验收；音频仅保存在本机临时目录。',
    wavFiles: { 'real-voicebank.wav': encodeWav(buffer) }
  };
}
