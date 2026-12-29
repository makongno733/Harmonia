// HARMONIA 音乐理论与本地算法编曲引擎 2.0
// 支持紧凑乐谱记法双向转换、动机驱动旋律发展（A-A'-B-A''）、15+ 风格和弦进行与织体、
// 12+ 风格鼓组（含东方疾走/EDM/术力口摇滚/Jazz/CityPop/Trap/史诗）、贝斯技法与动态段落弧线。

import { uid } from './model.mjs';

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_TO_SEMI = {
  c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, fb: 4, 'e#': 5,
  f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11, cb: 11
};

export const SCALE_INTERVALS = Object.freeze({
  major: [0, 2, 4, 5, 7, 9, 11],
  ionian: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  'melodic-minor': [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  pentatonicMajor: [0, 2, 4, 7, 9],
  pentatonic: [0, 2, 4, 7, 9],
  'major-pentatonic': [0, 2, 4, 7, 9],
  pentatonicMinor: [0, 3, 5, 7, 10],
  'minor-pentatonic': [0, 3, 5, 7, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
});

export const STYLE_PROGRESSIONS = Object.freeze({
  'jpop-ballad': ['IVmaj7', 'V7', 'iiim7', 'vim7', 'iim7', 'V7', 'Imaj7', 'I7'],
  'royal-road': ['IVmaj7', 'V', 'iiim7', 'vim7'],
  canon: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'],
  pop: ['I', 'V', 'vi', 'IV'],
  lofi: ['iim7', 'V9', 'Imaj7', 'vim7'],
  cinematic: ['vi', 'IV', 'I', 'V'],
  emotional: ['vi', 'IV', 'I', 'V', 'ii', 'vi', 'IV', 'V'],
  rock: ['I', 'bVII', 'IV', 'I'],
  jazz: ['iim7', 'V9', 'Imaj7', 'VI7'],
  touhou: ['i', 'bVI', 'bVII', 'i', 'bIII', 'bVII', 'bVI', 'V7'],
  vocaloid: ['vi', 'IV', 'V', 'I', 'vi', 'IV', 'V', 'iii'],
  citypop: ['IVmaj7', 'III7', 'vim7', 'Imaj7', 'iim7', 'V9', 'Imaj7', 'VI7'],
  edm: ['i', 'bVI', 'bIII', 'bVII'],
  trap: ['i', 'bVI', 'i', 'V7'],
  'epic-sawano': ['i', 'bVII', 'bVI', 'bVII', 'i', 'bIII', 'bVI', 'V'],
  ghibli: ['IVmaj7', 'V7', 'iiim7', 'vim7', 'bVI', 'bVII', 'Imaj7', 'I']
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));

function seededRandom(seed = 42) {
  let s = (Number(seed) || 42) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** MIDI 音高转音名（60 -> C4） */
export function midiToNoteName(midi) {
  const m = Math.round(clamp(midi, 0, 127));
  const oct = Math.floor(m / 12) - 1;
  return `${NOTE_NAMES[m % 12]}${oct}`;
}

/** 音名或数字转 MIDI 音高（C#5 -> 73, Eb4 -> 63） */
export function noteNameToMidi(token, fallback = 60) {
  if (typeof token === 'number' && Number.isFinite(token)) return Math.round(clamp(token, 21, 108));
  const raw = String(token || '').trim();
  if (/^\d+$/.test(raw)) return Math.round(clamp(Number(raw), 21, 108));
  const m = raw.match(/^([A-Ga-g][#b]?)(-?\d)$/);
  if (!m) return fallback;
  const semi = NOTE_TO_SEMI[m[1].toLowerCase()];
  if (semi == null) return fallback;
  return Math.round(clamp((Number(m[2]) + 1) * 12 + semi, 21, 108));
}

/**
 * 解析极省 Token 的紧凑动机/乐谱记法：
 * 例："C5:0.5 D5:0.5 E5:1.0 G5:1.5@0.9|き R:0.5 A5:1.0|み"
 * 也支持和弦栈 "C4+E4+G4:2.0" 与小节分隔符 "/"。
 */
export function parseCompactMotif(motifInput, { startBar = 0, defaultVelocity = 0.78 } = {}) {
  const baseBeat = Math.max(0, Number(startBar) || 0) * 4;
  if (Array.isArray(motifInput)) {
    return motifInput
      .filter((item) => item && (item.pitch != null || item.note != null))
      .map((item) => {
        const pitch = noteNameToMidi(item.pitch ?? item.note, 60);
        const start = baseBeat + clamp(item.start ?? 0, 0, 512);
        const duration = clamp(item.duration ?? 0.5, 0.0625, 16);
        const velocity = clamp(item.velocity ?? defaultVelocity, 0.12, 1);
        const note = { id: uid(), start, pitch, duration, velocity };
        if (item.lyric != null && String(item.lyric).trim()) note.lyric = String(item.lyric).trim();
        return note;
      });
  }

  const text = String(motifInput || '').trim();
  if (!text) return [];
  const tokens = text.replace(/\s*\/\s*/g, ' |BAR| ').split(/\s+/).filter(Boolean);
  const notes = [];
  let cursor = baseBeat;
  let barIdx = Math.max(0, Number(startBar) || 0);

  for (const tok of tokens) {
    if (tok === '|BAR|') {
      barIdx += 1;
      cursor = Math.max(cursor, barIdx * 4);
      continue;
    }
    // 拆分可选歌词 "...|歌词"
    let body = tok;
    let lyric = '';
    const pipeIdx = tok.indexOf('|');
    if (pipeIdx > 0) {
      body = tok.slice(0, pipeIdx);
      lyric = tok.slice(pipeIdx + 1).trim();
    }
    // 拆分可选力度 "...@0.85"
    let vel = defaultVelocity;
    const atIdx = body.indexOf('@');
    if (atIdx > 0) {
      vel = clamp(Number(body.slice(atIdx + 1)), 0.12, 1);
      body = body.slice(0, atIdx);
    }
    const [pitchSpec, durSpec] = body.split(':');
    const dur = clamp(durSpec ? Number(durSpec) : 0.5, 0.0625, 16);
    if (/^(r|rest|-|_)$/i.test(pitchSpec)) {
      cursor += dur;
      continue;
    }
    const pitches = pitchSpec.split('+').map((p) => noteNameToMidi(p, null)).filter((p) => p != null);
    if (!pitches.length) continue;
    for (const pitch of pitches) {
      const n = { id: uid(), start: Number(cursor.toFixed(4)), pitch, duration: Math.max(0.0625, Number((dur - 0.02).toFixed(4))), velocity: vel };
      if (lyric) n.lyric = lyric;
      notes.push(n);
    }
    cursor += dur;
  }
  return notes;
}

/**
 * 将音轨音符序列化为极省 Token 的紧凑逐小节乐谱，供 Agent 「看见」真实旋律与歌词。
 */
export function serializeNotesCompact(notes = [], { startBar = 0, bars = 8, maxNotes = 128, isDrum = false } = {}) {
  const DRUM_LABEL = { 35: 'BD', 36: 'BD', 37: 'Rim', 38: 'SD', 39: 'Clap', 40: 'SD2', 42: 'CH', 43: 'LT', 45: 'MT', 46: 'OH', 47: 'HT', 48: 'HT', 49: 'Cr', 51: 'Rd' };
  const sBeat = Math.max(0, startBar) * 4;
  const eBeat = sBeat + Math.max(1, bars) * 4;
  const filtered = (notes || [])
    .filter((n) => n.start >= sBeat - 0.001 && n.start < eBeat - 0.001)
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch)
    .slice(0, maxNotes);

  if (!filtered.length) return `(第 ${startBar + 1}-${startBar + bars} 小节无音符)`;

  const byBar = new Map();
  for (const n of filtered) {
    const bar = Math.floor(n.start / 4);
    if (!byBar.has(bar)) byBar.set(bar, []);
    byBar.get(bar).push(n);
  }

  const lines = [];
  for (const [bar, list] of [...byBar.entries()].sort((a, b) => a[0] - b[0])) {
    const items = list.map((n) => {
      const beatInBar = Number((n.start - bar * 4).toFixed(2));
      const dur = Number((n.duration || 0.5).toFixed(2));
      const label = isDrum ? (DRUM_LABEL[Math.round(n.pitch)] || `D${n.pitch}`) : midiToNoteName(n.pitch);
      const lyr = n.lyric ? `(${n.lyric})` : '';
      return `@${beatInBar}:${label}:${dur}${lyr}`;
    });
    lines.push(`B${bar + 1}: ${items.join(' ')}`);
  }
  return lines.join('\n');
}

/** 解析罗马数字和弦记号，返回相对于主音的半音集合（根音 + 和弦音）。 */
export function parseRomanChord(symbol, root = 0, scale = 'major') {
  const raw = String(symbol || 'I').trim();
  const isMinorKey = ['minor', 'aeolian', 'harmonic-minor', 'harmonicMinor', 'melodic-minor', 'melodicMinor', 'dorian', 'phrygian', 'locrian', 'minor-pentatonic', 'pentatonicMinor'].includes(scale);
  const m = raw.match(/^(b|#)?(vii|vi|iv|v|iii|ii|i|VII|VI|IV|V|III|II|I)(.*)$/);
  if (!m) return { rootPc: (root % 12 + 12) % 12, intervals: isMinorKey ? [0, 3, 7] : [0, 4, 7] };

  const acc = m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
  const degStr = m[2];
  const suffix = (m[3] || '').toLowerCase();
  const degMap = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };
  const degree = degMap[degStr.toLowerCase()] ?? 0;
  // 降号和弦（bIII / bVI / bVII / bII / bV）一律以大调音阶度数为基准，避免小调下二次降半音；
  // 升号（如小调 #VI / #VII 导音）或无变音记号按当前大小调基准计算。
  const baseScale = acc < 0 ? SCALE_INTERVALS.major : (isMinorKey ? SCALE_INTERVALS.minor : SCALE_INTERVALS.major);
  const rootPc = (((root + baseScale[degree] + acc) % 12) + 12) % 12;

  const isLower = degStr === degStr.toLowerCase();
  let third = isLower ? 3 : 4;
  let fifth = 7;
  if (suffix.includes('dim') || suffix.includes('°')) { third = 3; fifth = 6; }
  else if (suffix.includes('aug') || suffix.includes('+')) { third = 4; fifth = 8; }
  else if (suffix.includes('sus2')) { third = 2; }
  else if (suffix.includes('sus4') || suffix.includes('sus')) { third = 5; }
  else if (suffix.startsWith('m') && !suffix.startsWith('maj')) { third = 3; }

  const intervals = [0, third, fifth];
  if (suffix.includes('maj9')) intervals.push(11, 14);
  else if (suffix.includes('maj7')) intervals.push(11);
  else if (suffix.includes('9')) intervals.push(10, 14);
  else if (suffix.includes('7')) intervals.push(10);
  else if (suffix.includes('add9')) intervals.push(14);
  else if (suffix.includes('6')) intervals.push(9);
  return { rootPc, intervals };
}

/** 声部进行优化：将新和弦就近转位到上一个和弦的中心音高附近，避免生硬跳跃。 */
export function voiceLeadChord(chord, baseOctave = 4, prevCenter = null) {
  const baseMidi = (baseOctave + 1) * 12 + chord.rootPc;
  let notes = chord.intervals.map((iv) => clamp(baseMidi + iv, 36, 88));
  if (prevCenter == null) return notes;
  const target = clamp(prevCenter, 52, 74);
  let best = notes;
  let bestDist = Infinity;
  for (let shift = -1; shift <= 1; shift++) {
    for (let inv = 0; inv < notes.length; inv++) {
      const cand = notes.map((n, idx) => clamp(n + shift * 12 + (idx < inv ? 12 : 0), 40, 84)).sort((a, b) => a - b);
      const center = cand.reduce((a, b) => a + b, 0) / cand.length;
      const dist = Math.abs(center - target);
      if (dist < bestDist) {
        bestDist = dist;
        best = cand;
      }
    }
  }
  return best;
}

export function resolveProgression(progression, style = 'jpop-ballad') {
  if (Array.isArray(progression) && progression.length) return progression;
  if (typeof progression === 'string' && progression.trim()) {
    const parts = progression.split(/[-,\s|/]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length > 1) return parts;
    if (STYLE_PROGRESSIONS[parts[0].toLowerCase()]) return STYLE_PROGRESSIONS[parts[0].toLowerCase()];
  }
  return STYLE_PROGRESSIONS[style] || STYLE_PROGRESSIONS['jpop-ballad'];
}

/** 生成和弦伴奏音符（支持 ballad / block / arpeggio / pad / touhou-arp / guitar-strum / syncopated-jpop / power-chords / edm-stabs / orchestral）。 */
export function generateChordNotes({
  root = 0,
  scale = 'major',
  progression,
  style = 'jpop-ballad',
  startBar = 0,
  bars = 8,
  pattern = 'ballad',
  octave = 4,
  velocity = 0.64
} = {}) {
  const prog = resolveProgression(progression, style);
  const notes = [];
  let prevCenter = null;

  for (let b = 0; b < bars; b++) {
    const sym = prog[b % prog.length];
    const chord = parseRomanChord(sym, root, scale);
    const voiced = voiceLeadChord(chord, octave, prevCenter);
    prevCenter = voiced.reduce((a, c) => a + c, 0) / voiced.length;
    const barBeat = (startBar + b) * 4;
    const bassRoot = clamp(36 + chord.rootPc + (chord.rootPc < 4 ? 12 : 0), 36, 55);

    if (pattern === 'pad') {
      for (const pitch of voiced) {
        notes.push({ id: uid(), start: barBeat, duration: 3.9, pitch, velocity: clamp(velocity * 0.88, 0.25, 0.95) });
      }
    } else if (pattern === 'orchestral') {
      // 宽广管弦双八度堆叠，带段落呼吸渐强
      const swell = 0.84 + 0.14 * ((b % 4) / 3);
      notes.push({ id: uid(), start: barBeat, duration: 3.9, pitch: bassRoot, velocity: clamp(velocity * swell, 0.25, 0.96) });
      for (const pitch of voiced) {
        notes.push({ id: uid(), start: barBeat, duration: 3.85, pitch, velocity: clamp(velocity * 0.86 * swell, 0.25, 0.95) });
      }
      notes.push({ id: uid(), start: barBeat, duration: 3.85, pitch: clamp(voiced[voiced.length - 1] + 12, 60, 92), velocity: clamp(velocity * 0.72 * swell, 0.22, 0.92) });
    } else if (pattern === 'block') {
      for (const beatOff of [0, 2]) {
        for (const pitch of voiced) {
          notes.push({ id: uid(), start: barBeat + beatOff, duration: 1.85, pitch, velocity: clamp(velocity * (beatOff === 0 ? 1 : 0.86), 0.25, 0.95) });
        }
      }
    } else if (pattern === 'touhou-arp') {
      // 东方 Project 标志性急促 16 分钢琴巴洛克分解和弦 + 左手强拍低音
      notes.push({ id: uid(), start: barBeat, duration: 1.9, pitch: bassRoot, velocity: clamp(velocity * 1.02, 0.3, 0.98) });
      notes.push({ id: uid(), start: barBeat + 2.0, duration: 1.9, pitch: clamp(bassRoot + 7, 40, 62), velocity: clamp(velocity * 0.92, 0.3, 0.95) });
      const pool = [...voiced, clamp(voiced[0] + 12, 52, 88), clamp((voiced[1] ?? voiced[0]) + 12, 55, 90)];
      const order = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 3, 4, 3, 2, 1, 2];
      for (let step = 0; step < 16; step++) {
        const pitch = pool[order[step] % pool.length];
        const accent = step % 4 === 0 ? 1.06 : step % 2 === 0 ? 0.90 : 0.78;
        notes.push({ id: uid(), start: barBeat + step * 0.25, duration: 0.28, pitch, velocity: clamp(velocity * accent, 0.25, 0.98) });
      }
    } else if (pattern === 'guitar-strum') {
      // 民谣/流行吉他扫弦型：D - D U - U D U（带微错开弦序与下/上扫方向）
      const strumVoicing = [bassRoot, ...voiced, clamp(voiced[0] + 12, 55, 84)].sort((a, b) => a - b).slice(0, 5);
      const strokes = [
        { off: 0.0, dir: 'down', dur: 0.9, accent: 1.04 },
        { off: 1.0, dir: 'down', dur: 0.45, accent: 0.86 },
        { off: 1.5, dir: 'up', dur: 0.9, accent: 0.80 },
        { off: 2.5, dir: 'up', dur: 0.45, accent: 0.82 },
        { off: 3.0, dir: 'down', dur: 0.45, accent: 0.94 },
        { off: 3.5, dir: 'up', dur: 0.42, accent: 0.78 }
      ];
      for (const st of strokes) {
        const seq = st.dir === 'down' ? strumVoicing : [...strumVoicing].reverse();
        seq.forEach((pitch, idx) => {
          notes.push({
            id: uid(),
            start: Number((barBeat + st.off + idx * 0.018).toFixed(4)),
            duration: st.dur,
            pitch,
            velocity: clamp(velocity * st.accent * (1 - idx * 0.05), 0.24, 0.96)
          });
        });
      }
    } else if (pattern === 'syncopated-jpop' || pattern === 'citypop') {
      // 日系流行/CityPop 切分律动和弦（含 16 分抢拍）
      notes.push({ id: uid(), start: barBeat, duration: 1.4, pitch: bassRoot, velocity: clamp(velocity * 0.95, 0.25, 0.95) });
      notes.push({ id: uid(), start: barBeat + 1.5, duration: 2.3, pitch: bassRoot, velocity: clamp(velocity * 0.88, 0.25, 0.95) });
      const hits = [[0.0, 0.7, 1.02], [0.75, 0.65, 0.84], [1.5, 0.9, 0.96], [2.75, 0.65, 0.86], [3.5, 0.45, 0.92]];
      for (const [off, dur, mult] of hits) {
        for (const pitch of voiced) {
          notes.push({ id: uid(), start: barBeat + off, duration: dur, pitch, velocity: clamp(velocity * mult, 0.25, 0.96) });
        }
      }
    } else if (pattern === 'power-chords') {
      // 摇滚/术力口 8 分制音强力和弦（1-5-8）
      const pwr = [bassRoot, clamp(bassRoot + 7, 40, 64), clamp(bassRoot + 12, 48, 72)];
      for (let step = 0; step < 8; step++) {
        const isAccent = step === 0 || step === 3 || step === 6;
        const dur = isAccent ? 0.44 : 0.26;
        const mult = isAccent ? 1.06 : 0.78;
        for (const pitch of pwr) {
          notes.push({ id: uid(), start: barBeat + step * 0.5, duration: dur, pitch, velocity: clamp(velocity * mult, 0.28, 0.98) });
        }
      }
    } else if (pattern === 'edm-stabs') {
      // 电子舞曲反拍 Supersaw 切分和弦
      const stabs = [[0.0, 0.65, 1.04], [0.75, 0.4, 0.86], [1.5, 0.65, 0.98], [2.25, 0.4, 0.84], [3.0, 0.45, 0.96], [3.5, 0.4, 0.88]];
      for (const [off, dur, mult] of stabs) {
        for (const pitch of voiced) {
          notes.push({ id: uid(), start: barBeat + off, duration: dur, pitch, velocity: clamp(velocity * mult, 0.28, 0.98) });
        }
      }
    } else if (pattern === 'arpeggio') {
      const arpPool = [bassRoot, ...voiced, clamp(voiced[0] + 12, 48, 88)];
      for (let step = 0; step < 8; step++) {
        const pitch = arpPool[step % arpPool.length];
        const accent = step % 4 === 0 ? 1.04 : step % 2 === 0 ? 0.92 : 0.78;
        notes.push({ id: uid(), start: barBeat + step * 0.5, duration: 0.75, pitch, velocity: clamp(velocity * accent, 0.25, 0.95) });
      }
    } else {
      // ballad: 左手低音根音 + 右手温柔分解与柱式呼吸
      notes.push({ id: uid(), start: barBeat, duration: 3.85, pitch: bassRoot, velocity: clamp(velocity * 0.92, 0.25, 0.95) });
      const top = voiced[voiced.length - 1];
      const mid = voiced[Math.floor(voiced.length / 2)] ?? voiced[0];
      const low = voiced[0];
      const seq = [
        [0.0, low, 1.5, 0.92],
        [0.5, mid, 1.2, 0.80],
        [1.0, top, 1.4, 0.88],
        [1.5, mid, 0.9, 0.74],
        [2.0, low, 1.8, 0.88],
        [2.5, top, 1.3, 0.84],
        [3.0, mid, 0.9, 0.76],
        [3.5, low, 0.45, 0.72]
      ];
      for (const [off, pitch, dur, mult] of seq) {
        notes.push({ id: uid(), start: barBeat + off, duration: dur, pitch, velocity: clamp(velocity * mult, 0.25, 0.95) });
      }
    }
  }
  return notes;
}

/**
 * 将一段 1–2 小节核心动机发展为完整 4/8/16 小节乐句（A - A' 模进 - B 对比爬升 - A'' 终止收束），
 * 强制贴合每小节真实和弦音与调内音阶，彻底告别无灵魂随机漫步。
 */
export function developMotifNotes({
  motifNotes = [],
  root = 0,
  scale = 'major',
  progression,
  style = 'jpop-ballad',
  startBar = 0,
  bars = 8,
  velocity = 0.78,
  climaxBoost = 0
} = {}) {
  const prog = resolveProgression(progression, style);
  const scaleIvs = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const scalePitches = [];
  for (let oct = 3; oct <= 7; oct++) {
    for (const iv of scaleIvs) {
      const p = (oct + 1) * 12 + ((root + iv) % 12);
      if (p >= 52 && p <= 93) scalePitches.push(p);
    }
  }
  scalePitches.sort((a, b) => a - b);

  const snapToScaleIdx = (midi) => {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < scalePitches.length; i++) {
      const d = Math.abs(scalePitches[i] - midi);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  };

  if (!motifNotes.length) return [];
  const originStart = Math.min(...motifNotes.map((n) => n.start));
  const motifSpanBeats = Math.max(...motifNotes.map((n) => n.start + n.duration)) - originStart;
  const motifBars = Math.max(1, Math.min(4, Math.ceil(motifSpanBeats / 4)));
  const relMotif = motifNotes.map((n) => ({
    offset: n.start - originStart,
    origPitch: n.pitch,
    scaleIdx: snapToScaleIdx(n.pitch),
    duration: n.duration,
    velocity: n.velocity ?? velocity,
    lyric: n.lyric
  }));
  const anchorIdx = relMotif[0].scaleIdx;
  const out = [];

  for (let phraseStart = 0; phraseStart < bars; phraseStart += motifBars) {
    const phraseNum = Math.floor(phraseStart / motifBars);
    const role = phraseNum % 4; // 0=A(忠实保留原作动机), 1=A'(模进), 2=B(对比高潮), 3=A''(终止收束)
    const shiftSteps = role === 0 ? 0 : role === 1 ? 1 : role === 2 ? 2 + climaxBoost : 0;

    for (const item of relMotif) {
      const relBar = Math.floor(item.offset / 4);
      const absBar = startBar + phraseStart + relBar;
      if (absBar >= startBar + bars) continue;
      const absStart = (startBar + phraseStart) * 4 + item.offset;
      if (phraseNum === 0) {
        const note = {
          id: uid(),
          start: Number(absStart.toFixed(4)),
          duration: clamp(item.duration, 0.125, 4),
          pitch: clamp(Math.round(item.origPitch), 21, 108),
          velocity: clamp(item.velocity, 0.3, 0.98)
        };
        if (item.lyric) note.lyric = item.lyric;
        out.push(note);
        continue;
      }
      const chord = parseRomanChord(prog[(phraseStart + relBar) % prog.length], root, scale);
      const chordPcs = new Set(chord.intervals.map((iv) => (chord.rootPc + iv) % 12));

      let idx = clamp(anchorIdx + (item.scaleIdx - anchorIdx) + shiftSteps, 2, scalePitches.length - 3);
      // B 段中后段做轻微倒影/对比拉高，A'' 尾音落回和弦主/三音
      const beatInBar = ((item.offset % 4) + 4) % 4;
      const isStrong = beatInBar < 0.05 || Math.abs(beatInBar - 2) < 0.05;
      const isPhraseFinal = role === 3 && item === relMotif[relMotif.length - 1];

      if (isStrong || isPhraseFinal) {
        let bestIdx = idx;
        let bestDist = Infinity;
        for (let i = Math.max(0, idx - 3); i <= Math.min(scalePitches.length - 1, idx + 3); i++) {
          if (chordPcs.has(scalePitches[i] % 12)) {
            const d = Math.abs(i - idx);
            if (d < bestDist) { bestDist = d; bestIdx = i; }
          }
        }
        idx = bestIdx;
      }

      const dur = isPhraseFinal ? Math.max(item.duration, 1.5) : item.duration;
      const velScale = role === 2 ? 1.06 : role === 3 && isPhraseFinal ? 0.88 : 1.0;
      const note = {
        id: uid(),
        start: Number(absStart.toFixed(4)),
        duration: clamp(dur, 0.125, 4),
        pitch: scalePitches[idx],
        velocity: clamp(item.velocity * velScale, 0.3, 0.98)
      };
      if (item.lyric && phraseNum === 0) note.lyric = item.lyric;
      out.push(note);
    }
  }
  return out;
}

/** 生成带有动机记忆点（A-A'-B-A''）、乐句呼吸感与和弦音锚定的旋律。 */
export function generateMelodyNotes({
  root = 0,
  scale = 'major',
  progression,
  style = 'jpop-ballad',
  startBar = 0,
  bars = 8,
  octave = 5,
  density = 'medium',
  velocity = 0.76,
  seed = 101,
  motif = null,
  contour = 'arch'
} = {}) {
  // 若外部/LLM 已提供灵魂动机，直接按和弦进行展开发展！
  if (motif) {
    const parsed = parseCompactMotif(motif, { startBar: 0, defaultVelocity: velocity });
    if (parsed.length) {
      return developMotifNotes({ motifNotes: parsed, root, scale, progression, style, startBar, bars, velocity });
    }
  }

  const prog = resolveProgression(progression, style);
  const scaleIvs = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const scalePitches = [];
  for (let oct = octave - 1; oct <= octave + 1; oct++) {
    for (const iv of scaleIvs) {
      const p = (oct + 1) * 12 + ((root + iv) % 12);
      if (p >= 55 && p <= 90) scalePitches.push(p);
    }
  }
  scalePitches.sort((a, b) => a - b);

  const rand = seededRandom(seed);
  // 构造 2 小节具有强辨识度的核心 Motif（避免千篇一律）
  const rhythmPacks = {
    sparse: [
      [[0, 1.5], [1.5, 1.0], [2.5, 1.25]],
      [[0, 1.0], [1.0, 1.5], [2.5, 1.0]]
    ],
    medium: [
      [[0, 0.75], [0.75, 0.75], [1.5, 1.0], [2.5, 0.5], [3.0, 0.85]],
      [[0, 1.0], [1.0, 0.5], [1.5, 0.5], [2.0, 1.0], [3.0, 0.75]],
      [[0.5, 0.5], [1.0, 1.0], [2.0, 0.5], [2.5, 0.5], [3.0, 0.85]]
    ],
    dense: [
      [[0, 0.5], [0.5, 0.5], [1.0, 0.5], [1.5, 0.5], [2.0, 0.75], [2.75, 0.75], [3.5, 0.45]],
      [[0, 0.75], [0.75, 0.25], [1.0, 0.5], [1.5, 0.5], [2.0, 0.5], [2.5, 0.5], [3.0, 0.5], [3.5, 0.45]]
    ]
  };
  const pack = rhythmPacks[density] || rhythmPacks.medium;
  const bar1Rhythm = pack[Math.floor(rand() * pack.length)];
  const bar2Rhythm = style === 'touhou' || density === 'dense'
    ? [[0, 0.5], [0.5, 0.5], [1.0, 1.0], [2.0, 1.45]]
    : [[0, 1.0], [1.0, 0.5], [1.5, 1.85]];

  // 按轮廓线规划 2 小节动机音高走向
  const baseIdx = Math.floor(scalePitches.length * (contour === 'ascending' ? 0.42 : 0.52));
  const contourOffsets = contour === 'touhou-heroic'
    ? [0, 2, 3, 4, 2, 4, 5, 4, 2, 1, 0]
    : contour === 'ascending'
      ? [0, 1, 2, 2, 3, 4, 5, 4, 3, 2]
      : [0, 1, 3, 2, 4, 3, 2, 1, 0, -1, 0]; // arch

  const seedMotif = [];
  let stepPtr = 0;
  for (let mb = 0; mb < 2; mb++) {
    const chord = parseRomanChord(prog[mb % prog.length], root, scale);
    const chordPcs = new Set(chord.intervals.map((iv) => (chord.rootPc + iv) % 12));
    const steps = mb === 0 ? bar1Rhythm : bar2Rhythm;
    for (let s = 0; s < steps.length; s++) {
      const [off, dur] = steps[s];
      let idx = clamp(baseIdx + contourOffsets[stepPtr % contourOffsets.length] + (rand() < 0.25 ? (rand() < 0.5 ? 1 : -1) : 0), 2, scalePitches.length - 3);
      if (off === 0 || off === 2) {
        let best = idx;
        let bestD = Infinity;
        for (let i = Math.max(0, idx - 3); i <= Math.min(scalePitches.length - 1, idx + 3); i++) {
          if (chordPcs.has(scalePitches[i] % 12) && Math.abs(i - idx) < bestD) { bestD = Math.abs(i - idx); best = i; }
        }
        idx = best;
      }
      const expr = off === 0 ? 1.04 : (mb === 1 && s === steps.length - 1) ? 0.86 : (0.88 + rand() * 0.14);
      seedMotif.push({
        id: uid(),
        start: mb * 4 + off,
        duration: Math.max(0.2, dur - 0.04),
        pitch: scalePitches[idx],
        velocity: clamp(velocity * expr, 0.35, 0.96)
      });
      stepPtr += 1;
    }
  }

  return developMotifNotes({
    motifNotes: seedMotif,
    root,
    scale,
    progression,
    style,
    startBar,
    bars,
    velocity,
    climaxBoost: style === 'touhou' || style === 'vocaloid' ? 1 : 0
  });
}

/** 生成对位副旋律 / 弦乐和声织体（避开主旋律同度碰撞，补齐三度/六度/反向对位） */
export function generateCounterMelodyNotes({
  sourceNotes = [],
  root = 0,
  scale = 'major',
  startBar = 0,
  bars = 8,
  intervalSteps = -2,
  velocity = 0.62
} = {}) {
  const scaleIvs = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const scalePitches = [];
  for (let oct = 2; oct <= 7; oct++) {
    for (const iv of scaleIvs) {
      const p = (oct + 1) * 12 + ((root + iv) % 12);
      if (p >= 43 && p <= 90) scalePitches.push(p);
    }
  }
  scalePitches.sort((a, b) => a - b);

  const sBeat = startBar * 4;
  const eBeat = (startBar + bars) * 4;
  const relevant = (sourceNotes || [])
    .filter((n) => n.start >= sBeat - 0.01 && n.start < eBeat - 0.01)
    .sort((a, b) => a.start - b.start);

  const out = [];
  for (let i = 0; i < relevant.length; i++) {
    const n = relevant[i];
    // 隔音留白或长音托底，形成有呼吸的对位而不是机械平行拷贝
    if (n.duration < 0.45 && i % 2 === 1) continue;
    let idx = 0;
    let bestD = Infinity;
    for (let k = 0; k < scalePitches.length; k++) {
      const d = Math.abs(scalePitches[k] - n.pitch);
      if (d < bestD) { bestD = d; idx = k; }
    }
    const targetIdx = clamp(idx + intervalSteps, 0, scalePitches.length - 1);
    const nextStart = relevant[i + 1]?.start ?? (n.start + n.duration);
    const dur = clamp(Math.min(Math.max(n.duration, 0.75), Math.max(0.4, nextStart - n.start)), 0.25, 3.8);
    out.push({
      id: uid(),
      start: n.start,
      duration: dur,
      pitch: scalePitches[targetIdx],
      velocity: clamp((n.velocity ?? 0.72) * (velocity / 0.72), 0.28, 0.88)
    });
  }
  return out;
}

/** 生成贝斯线（支持 ballad / root / pop / octave / touhou-gallop / walking / slap-funk / sub-808）。 */
export function generateBassNotes({
  root = 0,
  scale = 'major',
  progression,
  style = 'jpop-ballad',
  startBar = 0,
  bars = 8,
  pattern = 'ballad',
  velocity = 0.74
} = {}) {
  const prog = resolveProgression(progression, style);
  const notes = [];
  for (let b = 0; b < bars; b++) {
    const chord = parseRomanChord(prog[b % prog.length], root, scale);
    const nextChord = parseRomanChord(prog[(b + 1) % prog.length], root, scale);
    const barBeat = (startBar + b) * 4;
    const low = clamp(28 + ((chord.rootPc - 4 + 12) % 12), 28, 43);
    const third = clamp(low + (chord.intervals[1] || 4), 31, 48);
    const fifth = clamp(low + 7, 33, 52);
    const oct = clamp(low + 12, 40, 55);
    const nextLow = clamp(28 + ((nextChord.rootPc - 4 + 12) % 12), 28, 43);
    const approach = clamp(nextLow > low ? nextLow - 1 : nextLow + 1, 28, 52);

    if (pattern === 'ballad' || pattern === 'root') {
      notes.push({ id: uid(), start: barBeat, duration: 2.8, pitch: low, velocity });
      notes.push({ id: uid(), start: barBeat + 3.0, duration: 0.9, pitch: fifth, velocity: velocity * 0.85 });
    } else if (pattern === 'octave') {
      for (let i = 0; i < 8; i++) {
        notes.push({ id: uid(), start: barBeat + i * 0.5, duration: 0.42, pitch: i % 2 === 0 ? low : oct, velocity: velocity * (i % 2 === 0 ? 1 : 0.82) });
      }
    } else if (pattern === 'touhou-gallop') {
      // 东方/摇滚高速疾走八分+十六分推力贝斯
      const steps = [
        [0, low, 0.45, 1.02], [0.5, oct, 0.42, 0.86], [1.0, low, 0.45, 0.96], [1.5, fifth, 0.22, 0.82], [1.75, low, 0.22, 0.88],
        [2.0, low, 0.45, 1.00], [2.5, oct, 0.42, 0.86], [3.0, fifth, 0.45, 0.92], [3.5, approach, 0.44, 0.88]
      ];
      for (const [off, p, dur, mult] of steps) {
        notes.push({ id: uid(), start: barBeat + off, duration: dur, pitch: p, velocity: clamp(velocity * mult, 0.3, 0.98) });
      }
    } else if (pattern === 'walking') {
      // 爵士 Walking Bass：根音 → 三音 → 五音 → 半音导音
      const walk = [low, third, fifth, approach];
      for (let i = 0; i < 4; i++) {
        notes.push({ id: uid(), start: barBeat + i, duration: 0.92, pitch: walk[i], velocity: clamp(velocity * (i % 2 === 0 ? 1 : 0.88), 0.3, 0.95) });
      }
    } else if (pattern === 'slap-funk') {
      // CityPop / Funk 切分 Slap 八度律动
      const slap = [
        [0, low, 0.4, 1.04], [0.75, oct, 0.22, 0.90], [1.0, low, 0.35, 0.88],
        [1.5, fifth, 0.35, 0.86], [2.0, low, 0.4, 0.98], [2.75, oct, 0.22, 0.92],
        [3.25, fifth, 0.22, 0.84], [3.5, approach, 0.42, 0.90]
      ];
      for (const [off, p, dur, mult] of slap) {
        notes.push({ id: uid(), start: barBeat + off, duration: dur, pitch: p, velocity: clamp(velocity * mult, 0.3, 0.98) });
      }
    } else if (pattern === 'sub-808') {
      // Trap / EDM 强力 808 低音
      notes.push({ id: uid(), start: barBeat, duration: 1.45, pitch: low, velocity: clamp(velocity * 1.04, 0.35, 0.98) });
      notes.push({ id: uid(), start: barBeat + 1.5, duration: 0.95, pitch: low, velocity: clamp(velocity * 0.92, 0.35, 0.96) });
      notes.push({ id: uid(), start: barBeat + 2.5, duration: 1.35, pitch: b % 2 === 1 ? fifth : low, velocity: clamp(velocity * 0.96, 0.35, 0.98) });
    } else {
      // pop / groove
      notes.push({ id: uid(), start: barBeat, duration: 1.4, pitch: low, velocity });
      notes.push({ id: uid(), start: barBeat + 1.5, duration: 0.45, pitch: low, velocity: velocity * 0.85 });
      notes.push({ id: uid(), start: barBeat + 2.0, duration: 1.4, pitch: fifth, velocity: velocity * 0.92 });
      notes.push({ id: uid(), start: barBeat + 3.5, duration: 0.45, pitch: oct, velocity: velocity * 0.84 });
    }
  }
  return notes;
}

/** 生成 GM 打击乐鼓组（支持 12+ 真实风格：ballad-soft / lofi / pop / jpop / rock / touhou / edm / vocaloid / jazz / citypop / trap / cinematic）。 */
export function generateDrumNotes({
  startBar = 0,
  bars = 8,
  style = 'ballad-soft',
  velocity = 0.72
} = {}) {
  const notes = [];
  const add = (beat, pitch, vel, dur = 0.25) => {
    notes.push({ id: uid(), start: Number(beat.toFixed(4)), duration: dur, pitch, velocity: clamp(vel, 0.18, 0.99) });
  };
  const st = String(style || 'ballad-soft').toLowerCase();

  for (let b = 0; b < bars; b++) {
    const barBeat = (startBar + b) * 4;
    const isFill = (b % 4) === 3 && bars >= 4;
    const isPhraseStart = (b % 4) === 0;

    if (st === 'touhou') {
      // 东方 Project 高速弹幕疾走鼓：双踩底鼓推进 + 强力军鼓 + 开闭镲 + 4小节连滚通鼓加花
      for (const k of [0, 0.5, 1.5, 2.0, 2.5, 3.5]) add(barBeat + k, 36, velocity * (k % 1 === 0 ? 0.98 : 0.84));
      add(barBeat + 1, 38, velocity * 0.96);
      add(barBeat + 3, 38, velocity * 0.98);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, i % 4 === 2 ? 46 : 42, velocity * (i % 2 === 0 ? 0.74 : 0.52));
      }
      if (isPhraseStart) add(barBeat, 49, velocity * 0.90, 0.9);
      if (isFill) {
        add(barBeat + 3.0, 38, velocity * 0.86);
        add(barBeat + 3.25, 48, velocity * 0.88);
        add(barBeat + 3.5, 45, velocity * 0.90);
        add(barBeat + 3.75, 43, velocity * 0.94);
      }
    } else if (st === 'edm' || st === 'house' || st === 'trance') {
      // EDM 四四拍底鼓 + 反拍开镲 + 拍手 + 尾小节 16 分军鼓 Build-up 滚奏
      for (let i = 0; i < 4; i++) {
        add(barBeat + i, 36, velocity * 0.98);
        add(barBeat + i + 0.5, 46, velocity * 0.68, 0.35);
      }
      add(barBeat + 1, 39, velocity * 0.90);
      add(barBeat + 3, 39, velocity * 0.92);
      for (let i = 0; i < 16; i++) {
        if (i % 4 !== 2) add(barBeat + i * 0.25, 42, velocity * (i % 2 === 0 ? 0.44 : 0.30), 0.15);
      }
      if (isPhraseStart) add(barBeat, 49, velocity * 0.85, 0.9);
      if (isFill) {
        for (let r = 0; r < 8; r++) {
          add(barBeat + 2.0 + r * 0.25, 38, velocity * (0.55 + r * 0.055), 0.18);
        }
      }
    } else if (st === 'vocaloid' || st === 'hyperpop') {
      // 术力口疾走流行摇滚鼓：强力底鼓切分 + 脆军鼓 + Ghost 幽灵军鼓 + 亮擦片
      for (const k of [0, 0.75, 1.5, 2.0, 2.75]) add(barBeat + k, 36, velocity * 0.95);
      add(barBeat + 1, 38, velocity * 0.96);
      add(barBeat + 3, 38, velocity * 0.98);
      add(barBeat + 1.75, 38, velocity * 0.42); // ghost snare
      add(barBeat + 3.75, 38, velocity * 0.46);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, i === 7 ? 46 : 42, velocity * (i % 2 === 0 ? 0.72 : 0.48));
      }
      if (isPhraseStart) add(barBeat, 49, velocity * 0.88, 0.9);
      if (isFill) {
        add(barBeat + 3.25, 38, velocity * 0.82);
        add(barBeat + 3.5, 47, velocity * 0.86);
        add(barBeat + 3.75, 43, velocity * 0.90);
      }
    } else if (st === 'jazz' || st === 'swing') {
      // 爵士 Swing：叮-叮-哒-叮 Ride 镲 + 2/4 拍脚踏踩镲 + 轻柔 Comping
      add(barBeat + 0, 51, velocity * 0.78, 0.4);
      add(barBeat + 1, 51, velocity * 0.82, 0.35);
      add(barBeat + 1.66, 51, velocity * 0.62, 0.25);
      add(barBeat + 2, 51, velocity * 0.78, 0.4);
      add(barBeat + 3, 51, velocity * 0.82, 0.35);
      add(barBeat + 3.66, 51, velocity * 0.64, 0.25);
      add(barBeat + 1, 44, velocity * 0.62); // pedal hi-hat
      add(barBeat + 3, 44, velocity * 0.65);
      add(barBeat + 0, 36, velocity * 0.56);
      if (b % 2 === 1) add(barBeat + 2.66, 38, velocity * 0.52);
      if (isFill) {
        add(barBeat + 3.33, 38, velocity * 0.64);
        add(barBeat + 3.66, 47, velocity * 0.68);
      }
    } else if (st === 'citypop' || st === 'funk') {
      // CityPop / Funk 16 分清爽律动 + 反拍开镲抬升
      for (const k of [0, 1.5, 2.0, 3.25]) add(barBeat + k, 36, velocity * 0.92);
      add(barBeat + 1, 38, velocity * 0.92);
      add(barBeat + 3, 38, velocity * 0.94);
      add(barBeat + 1, 39, velocity * 0.58);
      add(barBeat + 3, 39, velocity * 0.62);
      for (let i = 0; i < 16; i++) {
        const isOpen = i === 14;
        add(barBeat + i * 0.25, isOpen ? 46 : 42, velocity * (i % 4 === 0 ? 0.64 : i % 2 === 0 ? 0.48 : 0.34), isOpen ? 0.35 : 0.14);
      }
      if (isPhraseStart) add(barBeat, 49, velocity * 0.78, 0.8);
    } else if (st === 'trap' || st === 'hiphop') {
      // Trap 半速军鼓（第 3 拍）+ 切分重底鼓 + 32 分 Hi-Hat Roll
      for (const k of [0, 1.75, 2.5, 3.5]) add(barBeat + k, 36, velocity * 0.96);
      add(barBeat + 2.0, 38, velocity * 0.95);
      add(barBeat + 2.0, 39, velocity * 0.78);
      for (let i = 0; i < 8; i++) add(barBeat + i * 0.5, 42, velocity * (i % 2 === 0 ? 0.64 : 0.44), 0.16);
      // 标志性 32 分踩镲滚奏
      for (let r = 0; r < 4; r++) add(barBeat + 3.25 + r * 0.125, 42, velocity * (0.48 + r * 0.08), 0.1);
    } else if (st === 'cinematic' || st === 'epic') {
      // 史诗管弦定音鼓/大鼓脉动 + 铜镲铺张
      for (const k of [0, 0.75, 1.5, 2.0, 3.0, 3.5]) add(barBeat + k, 36, velocity * (k === 0 || k === 2 ? 0.98 : 0.76), 0.4);
      add(barBeat + 1.0, 43, velocity * 0.82, 0.35);
      add(barBeat + 3.0, 45, velocity * 0.86, 0.35);
      if (isPhraseStart) add(barBeat, 49, velocity * 0.92, 1.2);
      if (isFill) {
        for (let r = 0; r < 4; r++) add(barBeat + 3.0 + r * 0.25, 43, velocity * (0.72 + r * 0.07), 0.22);
      }
    } else if (st === 'ballad-soft' || st === 'ballad' || st === 'lofi') {
      // 轻柔抒情鼓 / Lo-Fi（带微摇摆与 Ghost 军鼓）
      const swing = st === 'lofi' ? 0.045 : 0;
      add(barBeat + 0, 36, velocity * 0.88);
      add(barBeat + 2.5 + swing, 36, velocity * 0.72);
      add(barBeat + 1, st === 'lofi' ? 38 : 37, velocity * 0.76);
      add(barBeat + 3, st === 'lofi' ? 38 : 37, velocity * 0.80);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5 + (i % 2 === 1 ? swing : 0), 42, velocity * (i % 2 === 0 ? 0.52 : 0.36));
      }
      if (b === 0) add(barBeat, 49, velocity * 0.65, 0.8);
      if (isFill) {
        add(barBeat + 3.25, 47, velocity * 0.62);
        add(barBeat + 3.5, 45, velocity * 0.66);
        add(barBeat + 3.75, 43, velocity * 0.70);
      }
    } else if (st === 'rock' || st === 'jpop') {
      add(barBeat + 0, 36, velocity * 0.96);
      add(barBeat + 1.5, 36, velocity * 0.84);
      add(barBeat + 2.0, 36, velocity * 0.92);
      add(barBeat + 1, 38, velocity * 0.94);
      add(barBeat + 3, 38, velocity * 0.96);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, i === 7 && isFill ? 46 : 42, velocity * (i % 2 === 0 ? 0.68 : 0.48));
      }
      if (isPhraseStart) add(barBeat, 49, velocity * 0.82, 0.8);
      if (isFill) {
        add(barBeat + 3.25, 38, velocity * 0.78);
        add(barBeat + 3.5, 48, velocity * 0.82);
        add(barBeat + 3.75, 45, velocity * 0.86);
      }
    } else {
      // pop / default
      add(barBeat + 0, 36, velocity * 0.92);
      add(barBeat + 2.5, 36, velocity * 0.82);
      add(barBeat + 1, 38, velocity * 0.88);
      add(barBeat + 3, 38, velocity * 0.90);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, 42, velocity * (i % 2 === 0 ? 0.6 : 0.42));
      }
      if (isFill) {
        add(barBeat + 3.5, 38, velocity * 0.75);
        add(barBeat + 3.75, 45, velocity * 0.78);
      }
    }
  }
  return notes;
}

/** 规划完整歌曲结构（支持全部 16 种曲风的起承转合段落弧线与小节标记）。 */
export function planSongStructure({ bpm = 76, durationSeconds = 180, style = 'jpop-ballad' } = {}) {
  const safeBpm = clamp(Number(bpm) || 76, 48, 200);
  const safeSec = clamp(Number(durationSeconds) || 180, 24, 420);
  const rawBars = Math.round((safeSec * safeBpm) / 240);
  const totalBars = clamp(Math.round(rawBars / 4) * 4, 16, 128);

  const progMain = STYLE_PROGRESSIONS[style] || STYLE_PROGRESSIONS['jpop-ballad'];
  const progChorus = style === 'touhou'
    ? STYLE_PROGRESSIONS.touhou
    : style === 'vocaloid'
      ? STYLE_PROGRESSIONS.vocaloid
      : style === 'citypop'
        ? STYLE_PROGRESSIONS.citypop
        : style === 'edm' || style === 'trap'
          ? STYLE_PROGRESSIONS[style]
          : style === 'epic-sawano'
            ? STYLE_PROGRESSIONS['epic-sawano']
            : STYLE_PROGRESSIONS['royal-road'];
  const progBridge = style === 'touhou' || style === 'epic-sawano'
    ? ['bVI', 'bVII', 'i', 'V7']
    : STYLE_PROGRESSIONS.emotional;

  const sections = [];
  let cursor = 0;
  const pushSection = (name, len, intensity, prog) => {
    const actual = Math.min(len, totalBars - cursor);
    if (actual <= 0) return;
    sections.push({ name, startBar: cursor, bars: actual, intensity, progression: prog });
    cursor += actual;
  };

  if (totalBars <= 24) {
    pushSection('Intro', 4, 0.35, progMain);
    pushSection('Verse', 8, 0.60, progMain);
    pushSection('Chorus', 8, 0.94, progChorus);
    pushSection('Outro', totalBars - cursor, 0.40, progMain);
  } else if (totalBars <= 48) {
    pushSection('Intro', 4, 0.35, progMain);
    pushSection('Verse 1', 8, 0.58, progMain);
    pushSection('Chorus 1', 8, 0.88, progChorus);
    pushSection('Verse 2', 8, 0.68, progMain);
    pushSection('Chorus 2', 8, 0.96, progChorus);
    pushSection('Outro', totalBars - cursor, 0.38, progMain);
  } else {
    pushSection('Intro', 4, 0.35, progMain);
    pushSection('Verse 1', 8, 0.56, progMain);
    pushSection('Pre-Chorus', 4, 0.74, progBridge);
    pushSection('Chorus 1', 8, 0.90, progChorus);
    pushSection('Verse 2', 8, 0.68, progMain);
    pushSection('Chorus 2', 8, 0.96, progChorus);
    pushSection('Bridge', 8, 0.78, progBridge);
    pushSection('Final Chorus', 8, 1.00, progChorus);
    pushSection('Outro', totalBars - cursor, 0.36, progMain);
  }

  return { bpm: safeBpm, totalBars, estimatedSeconds: Math.round((totalBars * 240) / safeBpm), sections };
}
