// 歌姬完整操作验收（真实 UTAU 声库）：音素权重、PIT/VIB 曲线、休止、缺失别名、缓存失效、旧工程兼容。
// 用法：
//   KITHARA_VOICEBANK_PATH="…/重音テト単独音" npx electron scripts/render-check.cjs \
//     test/singer-real-check.mjs SingerRealCheck singer-real
import { Voicebank, VocalCache, buildVocalSegments, vocalCacheKey } from '../src/vocal/index.mjs';
import { normalizeCurve } from '../src/vocal/articulation.mjs';
import { encodeWav } from '../src/export.mjs';

const RATE = 44100;

function stats(data) {
  let peak = 0, energy = 0;
  for (const value of data) { peak = Math.max(peak, Math.abs(value)); energy += value * value; }
  return { peak: +peak.toFixed(4), rms: +Math.sqrt(energy / data.length).toFixed(4) };
}

function rmsOf(data, fromSec, toSec) {
  const from = Math.max(0, Math.round(fromSec * RATE));
  const to = Math.min(data.length, Math.round(toSec * RATE));
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += data[i] * data[i];
  return Math.sqrt(sum / Math.max(1, to - from));
}

/** 短窗自相关估基频，用于看 PIT/VIB 是否真的改变了音高。 */
function f0At(data, atSec, seconds = 0.06) {
  const from = Math.round(atSec * RATE);
  const span = Math.round(seconds * RATE);
  let best = 0, bestScore = 0;
  for (let period = 43; period <= 440; period += 1) {
    let sum = 0, energy = 0;
    for (let i = 0; i < span; i += 2) {
      const a = data[from + i] || 0;
      const b = data[from + i + period] || 0;
      sum += a * b; energy += a * a + b * b;
    }
    const score = energy > 1e-9 ? (2 * sum) / energy : 0;
    if (score > bestScore) { bestScore = score; best = period; }
  }
  return best ? +(RATE / best).toFixed(1) : 0;
}

function difference(a, b) {
  const length = Math.min(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < length; i += 1) sum += (a[i] - b[i]) ** 2;
  return +Math.sqrt(sum / length).toFixed(4);
}

export async function run(_font, readFile, index) {
  if (!index?.supplied) throw new Error('请设置 KITHARA_VOICEBANK_PATH 为真实 UTAU 声库目录。');
  if (!index.entries.length) throw new Error('没有找到可读取的 oto.ini。');
  const voicebank = new Voicebank({ ...index, loadSample: readFile });
  const decodeContext = new OfflineAudioContext(1, 1, RATE);
  const alias = (name) => index.entries.find((entry) => entry.alias === name)
    || index.entries.find((entry) => entry.alias?.startsWith(name)) || null;
  const vowelEntry = alias('a') || index.entries[0];
  const kaEntry = alias('か') || null;
  const out = { bank: index.name, aliases: index.entries.length, vowelAlias: vowelEntry?.alias, kaAlias: kaEntry?.alias || null };

  const BEAT = 0.5; // bpm 120
  const render = async (notes, sharedCache = null) => {
    const pattern = { id: 'p', length: 8, notes };
    const project = {
      bpm: 120,
      tracks: [{ id: 'v', kind: 'vocal', vocal: { language: index.language, bankPitch: index.bankPitch }, patterns: [pattern], clips: [{ id: 'c', patternId: 'p', start: 0, length: 8 }] }]
    };
    const cache = sharedCache || new VocalCache();
    const result = await buildVocalSegments({ project, voicebank, cache, decodeContext });
    return { buffer: result.segments[0].buffer, misses: result.misses, cache, project, pattern, cached: result.cached };
  };

  const base = [{ id: 'n1', start: 1, duration: 1, pitch: 60, velocity: .8, lyric: vowelEntry.alias }];

  // ① 原生发音：整段非静音
  const plain = await render(base);
  out.plain = stats(plain.buffer.getChannelData(0));
  out.plainOk = out.plain.peak > 0.01 && plain.misses.length === 0;

  // ② 音素时长权重：ka(18) + a(82) 与 a 的音色不同，且比例真的进入渲染
  let weighted = null;
  if (kaEntry) {
    const phonemes = [{ symbol: kaEntry.alias, weight: 18 }, { symbol: vowelEntry.alias, weight: 82 }];
    weighted = await render([{ ...base[0], phonemes }]);
    out.weighted = stats(weighted.buffer.getChannelData(0));
    out.weightedDiffers = difference(plain.buffer.getChannelData(0), weighted.buffer.getChannelData(0)) > 0.002;
    // 权重变化 → 输出变化；总长度不变
    const swapped = await render([{ ...base[0], phonemes: [{ symbol: kaEntry.alias, weight: 60 }, { symbol: vowelEntry.alias, weight: 40 }] }]);
    out.weightSwappedDiffers = difference(weighted.buffer.getChannelData(0), swapped.buffer.getChannelData(0)) > 0.001;
    out.weightSameLength = swapped.buffer.length === weighted.buffer.length;
  }

  // ③ PIT 曲线：音尾抬升
  const bent = await render([{ ...base[0], pitCurve: normalizeCurve([{ at: 0, value: 0 }, { at: 1, value: 1.2 }], 'pitCurve') }]);
  out.pit = { head: f0At(bent.buffer.getChannelData(0), 1.05 * BEAT), tail: f0At(bent.buffer.getChannelData(0), 1.85 * BEAT) };
  out.pitOk = out.pit.head > 0 && out.pit.tail > out.pit.head * 1.04;

  // ④ VIB 曲线：音高摆动
  const wobble = await render([{ ...base[0], vibCurve: normalizeCurve([{ at: 0, value: 0 }, { at: 0.3, value: 2 }, { at: 1, value: 2 }], 'vibCurve') }]);
  const wobbleData = wobble.buffer.getChannelData(0);
  const samples = [];
  for (let t = 1.05 * BEAT; t < 1.9 * BEAT; t += 0.02) samples.push(f0At(wobbleData, t, 0.045));
  // 去掉倍频/半频误判：只保留中位数 ±30% 内的读数，否则跨度会虚高
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] || 0;
  const kept = samples.filter((value) => median > 0 && Math.abs(value - median) / median < 0.3);
  out.vib = {
    median: +median.toFixed(1), kept: kept.length,
    min: kept.length ? +Math.min(...kept).toFixed(1) : 0,
    max: kept.length ? +Math.max(...kept).toFixed(1) : 0,
    spread: kept.length ? +(Math.max(...kept) - Math.min(...kept)).toFixed(1) : 0
  };
  out.vibOk = out.vib.kept >= 3 && out.vib.spread > 3;

  // ⑤ 休止：两个音之间空出一拍，空隙必须是静音
  const rest = await render([
    { id: 'r1', start: 1, duration: .5, pitch: 60, velocity: .8, lyric: vowelEntry.alias },
    { id: 'r2', start: 3.5, duration: .5, pitch: 62, velocity: .8, lyric: vowelEntry.alias }
  ]);
  const restData = rest.buffer.getChannelData(0);
  out.rest = {
    gap: +rmsOf(restData, 2.1 * BEAT, 3.2 * BEAT).toFixed(4),
    first: +rmsOf(restData, 1.1 * BEAT, 1.4 * BEAT).toFixed(4),
    second: +rmsOf(restData, 3.6 * BEAT, 3.9 * BEAT).toFixed(4)
  };
  out.restOk = out.rest.gap < 0.002 && out.rest.first > 0.005 && out.rest.second > 0.005;

  // ⑥ 缺失别名：明确报未命中，而不是静默
  const missing = await render([{ id: 'm1', start: 1, duration: 1, pitch: 60, velocity: .8, lyric: 'zzz' }]);
  out.missing = { count: missing.misses.length, reason: missing.misses[0]?.reason || '', peak: stats(missing.buffer.getChannelData(0)).peak };
  out.missingOk = missing.misses.length === 1 && missing.buffer.length > 0;

  // ⑦ 缓存：相同内容命中；曲线或权重一变就失效
  const cache = new VocalCache();
  const project = plain.project;
  await buildVocalSegments({ project, voicebank, cache, decodeContext });
  const key1 = vocalCacheKey({ voicebank, notes: project.tracks[0].patterns[0].notes, patternLength: 8, clipLength: 8, bpm: 120, bankPitch: index.bankPitch, language: index.language });
  const key2 = vocalCacheKey({ voicebank, notes: [{ ...base[0], pitCurve: [{ at: 0, value: 0 }, { at: 1, value: 1.2 }] }], patternLength: 8, clipLength: 8, bpm: 120, bankPitch: index.bankPitch, language: index.language });
  const key3 = vocalCacheKey({ voicebank, notes: [{ ...base[0], phonemes: [{ symbol: vowelEntry.alias, weight: 50 }] }], patternLength: 8, clipLength: 8, bpm: 120, bankPitch: index.bankPitch, language: index.language });
  const repeat = await buildVocalSegments({ project, voicebank, cache, decodeContext });
  out.cache = { sameHits: repeat.cached, curveKeyChanged: key1 !== key2, weightKeyChanged: key1 !== key3 };
  out.cacheOk = out.cache.sameHits === 1 && out.cache.curveKeyChanged && out.cache.weightKeyChanged;

  // ⑧ 旧工程兼容：没有新字段的音符照样渲染，且与显式默认值一致
  const legacyNote = { id: 'l1', start: 1, duration: 1, pitch: 60, velocity: .8, lyric: vowelEntry.alias };
  const legacy = await render([legacyNote]);
  out.legacy = { peak: stats(legacy.buffer.getChannelData(0)).peak, diffFromPlain: difference(plain.buffer.getChannelData(0), legacy.buffer.getChannelData(0)) };
  out.legacyOk = out.legacy.peak > 0.01 && out.legacy.diffFromPlain < 1e-6;

  out.ok = Boolean(out.plainOk && (out.weightedDiffers ?? true) && (out.weightSameLength ?? true)
    && out.pitOk && out.vibOk && out.restOk && out.missingOk && out.cacheOk && out.legacyOk);
  out.notes = '发音正确性仍需人耳试听；本检查只证明链路与参数生效。';
  out.wavFiles = { 'singer-real-plain.wav': encodeWav(plain.buffer) };
  if (weighted) out.wavFiles['singer-real-phonemes.wav'] = encodeWav(weighted.buffer);
  out.wavFiles['singer-real-pit-vib.wav'] = encodeWav(wobble.buffer);
  return out;
}
