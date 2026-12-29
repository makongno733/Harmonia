// HARMONIA · 多拍号（Meter Map）与曲中变速曲线（Tempo Map）数学引擎
// 坐标约定：内部统一使用四分音符拍（quarter-note beat），100% 向后兼容旧版 4/4 恒定 BPM 工程。

export const TIME_SIG_PRESETS = Object.freeze([
  { label: '4/4', num: 4, den: 4, desc: '标准四四拍（流行 / 摇滚 / EDM）' },
  { label: '3/4', num: 3, den: 4, desc: '三四拍（圆舞曲 / 抒情民谣）' },
  { label: '6/8', num: 6, den: 8, desc: '六八拍（复合二拍 / 摇摆抒情）' },
  { label: '2/4', num: 2, den: 4, desc: '二四拍（进行曲 / 疾走朋克）' },
  { label: '5/4', num: 5, den: 4, desc: '五四拍（奇数律动 / 前卫爵士）' },
  { label: '7/8', num: 7, den: 8, desc: '七八拍（东方 / 数学摇滚变拍）' },
  { label: '12/8', num: 12, den: 8, desc: '十二八拍（布鲁斯 / 史诗摇滚）' }
]);

const VALID_DENS = new Set([2, 4, 8, 16]);

export function normalizeTimeSig(raw) {
  const num = Number.isInteger(raw?.num) ? Math.max(1, Math.min(16, raw.num)) : 4;
  const den = VALID_DENS.has(Number(raw?.den)) ? Number(raw.den) : 4;
  return { num, den };
}

/** 每小节对应的四分音符拍数：4/4 -> 4，3/4 -> 3，6/8 -> 3，7/8 -> 3.5。 */
export function barBeats(timeSig) {
  const sig = normalizeTimeSig(timeSig);
  return sig.num * (4 / sig.den);
}

/** 单次节拍器脉冲对应的四分音符长度（如 6/8 为 0.5 拍八分音符，4/4 为 1 拍四分音符）。 */
export function pulseBeats(timeSig) {
  const sig = normalizeTimeSig(timeSig);
  return 4 / sig.den;
}

export function normalizeMeterMap(raw, baseSig) {
  const base = normalizeTimeSig(baseSig);
  if (!Array.isArray(raw) || !raw.length) return [{ bar: 0, ...base }];
  const byBar = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const bar = Number.isInteger(item.bar) && item.bar >= 0 ? item.bar : 0;
    byBar.set(bar, { bar, ...normalizeTimeSig(item) });
  }
  if (!byBar.has(0)) byBar.set(0, { bar: 0, ...base });
  return [...byBar.values()].sort((a, b) => a.bar - b.bar);
}

export function normalizeTempoMap(raw, baseBpm = 120) {
  const fallback = Number.isFinite(baseBpm) ? Math.max(30, Math.min(300, Number(baseBpm))) : 120;
  if (!Array.isArray(raw) || !raw.length) return [{ beat: 0, bpm: fallback, curve: 'step' }];
  const byBeat = new Map();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const beat = Number.isFinite(item.beat) && item.beat >= 0 ? Math.round(item.beat * 1000) / 1000 : 0;
    const bpm = Number.isFinite(item.bpm) ? Math.max(30, Math.min(300, Number(item.bpm))) : fallback;
    const curve = item.curve === 'linear' ? 'linear' : 'step';
    byBeat.set(beat, { beat, bpm, curve });
  }
  if (!byBeat.has(0)) byBeat.set(0, { beat: 0, bpm: fallback, curve: 'step' });
  return [...byBeat.values()].sort((a, b) => a.beat - b.beat);
}

export function hasDynamicTempo(project) {
  const map = project?.tempoMap;
  if (!Array.isArray(map) || !map.length) return false;
  if (map.length > 1) return true;
  return Math.abs((map[0]?.bpm ?? project.bpm) - project.bpm) > 1e-4;
}

export function hasCustomMeter(project) {
  if (Array.isArray(project?.meterMap) && project.meterMap.length > 1) return true;
  const sig = normalizeTimeSig(project?.timeSig || project?.meterMap?.[0]);
  return sig.num !== 4 || sig.den !== 4;
}

/** 构造小节起止拍表（用于快速定位任意拍所属小节与拍号）。 */
export function buildBarTable(project) {
  const bars = Math.max(1, Number.isInteger(project?.bars) ? project.bars : 8);
  const meters = normalizeMeterMap(project?.meterMap, project?.timeSig);
  const table = new Array(bars);
  let mIdx = 0;
  let cursor = 0;
  for (let bar = 0; bar < bars; bar++) {
    while (mIdx + 1 < meters.length && meters[mIdx + 1].bar <= bar) mIdx++;
    const sig = meters[mIdx];
    const length = barBeats(sig);
    table[bar] = { bar, startBeat: cursor, endBeat: cursor + length, length, num: sig.num, den: sig.den };
    cursor += length;
  }
  return { bars: table, totalBeats: cursor };
}

export function totalBeatsForProject(project) {
  if (!project) return 0;
  if (!hasCustomMeter(project)) return project.bars * 4;
  return buildBarTable(project).totalBeats;
}

export function barStartBeat(project, barIndex) {
  const bar = Math.max(0, Math.floor(Number(barIndex) || 0));
  if (!hasCustomMeter(project)) return bar * 4;
  const { bars, totalBeats } = buildBarTable(project);
  if (bar < bars.length) return bars[bar].startBeat;
  const last = bars[bars.length - 1];
  return totalBeats + (bar - bars.length) * last.length;
}

export function beatToBarInfo(project, beat) {
  const b = Math.max(0, Number(beat) || 0);
  if (!hasCustomMeter(project)) {
    const bar = Math.floor(b / 4);
    const inBar = b - bar * 4;
    const pulseIdx = Math.floor(inBar);
    const sub = Math.floor((inBar - pulseIdx) * 4) + 1;
    return {
      bar,
      barNumber: bar + 1,
      beatInBar: inBar,
      pulseIndex: pulseIdx,
      pulseNumber: pulseIdx + 1,
      subdivision: sub,
      timeSig: { num: 4, den: 4 },
      isDownbeat: pulseIdx === 0,
      isSubAccent: pulseIdx === 2
    };
  }
  const { bars } = buildBarTable(project);
  let target = bars[bars.length - 1];
  for (let i = 0; i < bars.length; i++) {
    if (b < bars[i].endBeat - 1e-9 || i === bars.length - 1) {
      target = bars[i];
      break;
    }
  }
  const step = pulseBeats(target);
  const offset = Math.max(0, b - target.startBeat);
  const extraBars = b >= target.endBeat ? Math.floor((b - target.endBeat) / target.length) + 1 : 0;
  const bar = target.bar + extraBars;
  const inBar = extraBars > 0 ? (b - target.endBeat) % target.length : offset;
  const pulseIdx = Math.floor((inBar + 1e-7) / step);
  const sub = Math.floor(((inBar - pulseIdx * step) / step) * 4) + 1;
  const isCompound = target.den === 8 && target.num % 3 === 0;
  return {
    bar,
    barNumber: bar + 1,
    beatInBar: inBar,
    pulseIndex: pulseIdx,
    pulseNumber: pulseIdx + 1,
    subdivision: Math.max(1, Math.min(4, sub)),
    timeSig: { num: target.num, den: target.den },
    isDownbeat: pulseIdx === 0,
    isSubAccent: isCompound ? (pulseIdx > 0 && pulseIdx % 3 === 0) : (target.num >= 4 && pulseIdx === Math.floor(target.num / 2))
  };
}

export function formatTimecode(project, beat) {
  const info = beatToBarInfo(project, beat);
  return `${String(info.barNumber).padStart(3, '0')}.${info.pulseNumber}.${info.subdivision}`;
}

export function bpmAtBeat(project, beat) {
  const base = Number.isFinite(project?.bpm) ? project.bpm : 120;
  if (!hasDynamicTempo(project)) return base;
  const map = normalizeTempoMap(project.tempoMap, base);
  const b = Math.max(0, Number(beat) || 0);
  if (b <= map[0].beat) return map[0].bpm;
  for (let i = 0; i < map.length - 1; i++) {
    const a = map[i];
    const next = map[i + 1];
    if (b < next.beat) {
      if (a.curve === 'linear' && next.beat > a.beat) {
        const ratio = (b - a.beat) / (next.beat - a.beat);
        return a.bpm + (next.bpm - a.bpm) * ratio;
      }
      return a.bpm;
    }
  }
  return map[map.length - 1].bpm;
}

/** 单段精确积分：从 beat0 到 beat1 的秒数（支持阶跃与线性变速斜坡）。 */
function segmentSeconds(b0, b1, bpm0, bpm1, curve) {
  const db = b1 - b0;
  if (db <= 0) return 0;
  if (curve === 'linear' && Math.abs(bpm1 - bpm0) > 1e-6) {
    return (60 * db / (bpm1 - bpm0)) * Math.log(bpm1 / bpm0);
  }
  return (60 * db) / bpm0;
}

/** 单段精确反演：给定段内经过秒数 dt，返回对应 beat。 */
function invertSegmentBeat(b0, b1, bpm0, bpm1, curve, dt) {
  if (dt <= 0) return b0;
  if (curve === 'linear' && Math.abs(bpm1 - bpm0) > 1e-6) {
    const db = b1 - b0;
    const slope = (bpm1 - bpm0) / db;
    const bpmAtT = bpm0 * Math.exp((dt * slope) / 60);
    return b0 + (bpmAtT - bpm0) / slope;
  }
  return b0 + (dt * bpm0) / 60;
}

/** 精确将歌曲拍（quarter-note beat）转换为物理秒数（支持 Tempo Map 阶跃与线性渐快/渐慢）。 */
export function beatToSeconds(project, beat) {
  const b = Number(beat) || 0;
  const base = Number.isFinite(project?.bpm) ? project.bpm : 120;
  if (b <= 0) return (b * 60) / base;
  if (!hasDynamicTempo(project)) return (b * 60) / base;
  const map = normalizeTempoMap(project.tempoMap, base);
  let sec = 0;
  for (let i = 0; i < map.length; i++) {
    const cur = map[i];
    const next = map[i + 1];
    if (!next || b <= next.beat) {
      const targetBpm = next && cur.curve === 'linear' && next.beat > cur.beat
        ? cur.bpm + (next.bpm - cur.bpm) * ((b - cur.beat) / (next.beat - cur.beat))
        : cur.bpm;
      sec += segmentSeconds(cur.beat, b, cur.bpm, targetBpm, cur.curve);
      return sec;
    }
    sec += segmentSeconds(cur.beat, next.beat, cur.bpm, next.bpm, cur.curve);
  }
  return sec;
}

/** 精确将物理秒数反演为歌曲拍（beatToSeconds 的严格逆函数）。 */
export function secondsToBeat(project, seconds) {
  const sec = Number(seconds) || 0;
  const base = Number.isFinite(project?.bpm) ? project.bpm : 120;
  if (sec <= 0) return (sec * base) / 60;
  if (!hasDynamicTempo(project)) return (sec * base) / 60;
  const map = normalizeTempoMap(project.tempoMap, base);
  let accSec = 0;
  for (let i = 0; i < map.length; i++) {
    const cur = map[i];
    const next = map[i + 1];
    if (!next) {
      return cur.beat + ((sec - accSec) * cur.bpm) / 60;
    }
    const segSec = segmentSeconds(cur.beat, next.beat, cur.bpm, next.bpm, cur.curve);
    if (sec <= accSec + segSec + 1e-12) {
      return invertSegmentBeat(cur.beat, next.beat, cur.bpm, next.bpm, cur.curve, sec - accSec);
    }
    accSec += segSec;
  }
  return (sec * base) / 60;
}

export function spanDurationSeconds(project, startBeat, endBeat) {
  return Math.max(0, beatToSeconds(project, endBeat) - beatToSeconds(project, startBeat));
}
