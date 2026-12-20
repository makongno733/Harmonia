// HARMONIA 音乐理论与本地算法生成引擎
// 负责调式、和弦进行、声部进行、旋律、伴奏、贝斯、鼓组与多段落歌曲结构的确定性/可控生成，
// 由 AI Agent 负责高层创意与规划，本地引擎负责高质量 MIDI 音符生成（低 Token 消耗、零音符幻觉）。

import { uid } from './model.mjs';

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const SCALE_INTERVALS = Object.freeze({
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  'minor-pentatonic': [0, 3, 5, 7, 10]
});

export const STYLE_PROGRESSIONS = Object.freeze({
  'jpop-ballad': ['IVmaj7', 'V7', 'iiim7', 'vim7', 'iim7', 'V7', 'Imaj7', 'I7'],
  'royal-road': ['IVmaj7', 'V', 'iiim7', 'vim7'],
  canon: ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'],
  pop: ['I', 'V', 'vi', 'IV'],
  lofi: ['iim7', 'V7', 'Imaj7', 'vim7'],
  cinematic: ['vi', 'IV', 'I', 'V'],
  emotional: ['vi', 'IV', 'I', 'V', 'ii', 'vi', 'IV', 'V'],
  rock: ['I', 'bVII', 'IV', 'I'],
  jazz: ['iim7', 'V7', 'Imaj7', 'VI7']
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function seededRandom(seed = 42) {
  let s = (Number(seed) || 42) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** 解析罗马数字和弦记号，返回相对于主音的半音集合（根音 + 和弦音）。 */
export function parseRomanChord(symbol, root = 0, scale = 'major') {
  const raw = String(symbol || 'I').trim();
  const isMinorKey = scale === 'minor' || scale === 'dorian' || scale === 'phrygian' || scale === 'minor-pentatonic';
  const m = raw.match(/^(b|#)?(vii|vi|iv|v|iii|ii|i|VII|VI|IV|V|III|II|I)(.*)$/);
  if (!m) return { rootPc: (root % 12 + 12) % 12, intervals: isMinorKey ? [0, 3, 7] : [0, 4, 7] };

  const acc = m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
  const degStr = m[2];
  const suffix = (m[3] || '').toLowerCase();
  const degMap = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };
  const degree = degMap[degStr.toLowerCase()] ?? 0;
  const baseScale = isMinorKey ? SCALE_INTERVALS.minor : SCALE_INTERVALS.major;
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
  if (suffix.includes('maj7')) intervals.push(11);
  else if (suffix.includes('7')) intervals.push(10);
  else if (suffix.includes('add9')) intervals.push(14);
  else if (suffix.includes('9')) intervals.push(10, 14);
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

/** 生成和弦伴奏音符（支持 block / ballad / arpeggio / pad / broken 等织体）。 */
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
    } else if (pattern === 'block') {
      for (const beatOff of [0, 2]) {
        for (const pitch of voiced) {
          notes.push({ id: uid(), start: barBeat + beatOff, duration: 1.85, pitch, velocity: clamp(velocity * (beatOff === 0 ? 1 : 0.86), 0.25, 0.95) });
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

/** 生成带有乐句呼吸感与和弦音锚定的旋律。 */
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
  seed = 101
} = {}) {
  const prog = resolveProgression(progression, style);
  const scaleIvs = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const scalePitches = [];
  for (let oct = octave - 1; oct <= octave + 1; oct++) {
    for (const iv of scaleIvs) {
      const p = (oct + 1) * 12 + ((root + iv) % 12);
      if (p >= 55 && p <= 88) scalePitches.push(p);
    }
  }
  scalePitches.sort((a, b) => a - b);

  const rand = seededRandom(seed);
  const notes = [];
  let cursorIdx = Math.floor(scalePitches.length * 0.52);

  // 2 小节动机，4 小节乐句（第 4 小节尾拍自然留白呼吸）
  const rhythmTemplates = density === 'sparse'
    ? [[0, 1.5], [1.5, 1.0], [2.5, 1.25]]
    : density === 'dense'
      ? [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2.0, 0.5], [2.5, 0.5], [3.0, 0.5], [3.5, 0.45]]
      : [[0, 1.0], [1.0, 0.5], [1.5, 1.0], [2.5, 0.5], [3.0, 0.85]];

  for (let b = 0; b < bars; b++) {
    const sym = prog[b % prog.length];
    const chord = parseRomanChord(sym, root, scale);
    const chordPcs = new Set(chord.intervals.map((iv) => (chord.rootPc + iv) % 12));
    const barBeat = (startBar + b) * 4;
    const isPhraseEnd = (b % 4) === 3;
    const steps = isPhraseEnd ? [[0, 1.5], [1.5, 1.75]] : rhythmTemplates;

    for (let s = 0; s < steps.length; s++) {
      const [off, dur] = steps[s];
      // 强拍优先落在和弦音上
      if (off === 0 || off === 2 || isPhraseEnd) {
        let bestIdx = cursorIdx;
        let bestDist = Infinity;
        for (let i = 0; i < scalePitches.length; i++) {
          if (chordPcs.has(scalePitches[i] % 12)) {
            const dist = Math.abs(i - cursorIdx);
            if (dist < bestDist && dist <= 4) {
              bestDist = dist;
              bestIdx = i;
            }
          }
        }
        cursorIdx = bestIdx;
      } else {
        const stepDelta = rand() < 0.52 ? (rand() < 0.5 ? 1 : -1) : (rand() < 0.5 ? 2 : -2);
        cursorIdx = clamp(cursorIdx + stepDelta, 2, scalePitches.length - 3);
      }
      const pitch = scalePitches[cursorIdx] ?? 72;
      const expr = off === 0 ? 1.04 : isPhraseEnd && s === steps.length - 1 ? 0.84 : (0.88 + rand() * 0.16);
      notes.push({
        id: uid(),
        start: barBeat + off,
        duration: Math.max(0.25, dur - 0.04),
        pitch,
        velocity: clamp(velocity * expr, 0.35, 0.96)
      });
    }
  }
  return notes;
}

/** 生成贝斯线（支持 ballad / root / pop / octave / walking）。 */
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
    const barBeat = (startBar + b) * 4;
    const low = clamp(28 + ((chord.rootPc - 4 + 12) % 12), 28, 43);
    const fifth = clamp(low + 7, 33, 52);
    const oct = clamp(low + 12, 40, 55);

    if (pattern === 'ballad' || pattern === 'root') {
      notes.push({ id: uid(), start: barBeat, duration: 2.8, pitch: low, velocity });
      notes.push({ id: uid(), start: barBeat + 3.0, duration: 0.9, pitch: fifth, velocity: velocity * 0.85 });
    } else if (pattern === 'octave') {
      for (let i = 0; i < 8; i++) {
        notes.push({ id: uid(), start: barBeat + i * 0.5, duration: 0.42, pitch: i % 2 === 0 ? low : oct, velocity: velocity * (i % 2 === 0 ? 1 : 0.82) });
      }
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

/** 生成 GM 打击乐鼓组（含每 4 小节轻柔过渡加花）。 */
export function generateDrumNotes({
  startBar = 0,
  bars = 8,
  style = 'ballad-soft',
  velocity = 0.72
} = {}) {
  const notes = [];
  const add = (beat, pitch, vel, dur = 0.25) => {
    notes.push({ id: uid(), start: beat, duration: dur, pitch, velocity: clamp(vel, 0.2, 0.98) });
  };

  for (let b = 0; b < bars; b++) {
    const barBeat = (startBar + b) * 4;
    const isFill = (b % 4) === 3 && bars >= 4;

    if (style === 'ballad-soft' || style === 'lofi') {
      // 轻柔抒情鼓：底鼓 1 & 2.5，边击/轻军鼓 2 & 4，轻柔八分踩镲
      add(barBeat + 0, 36, velocity * 0.88);
      add(barBeat + 2.5, 36, velocity * 0.72);
      add(barBeat + 1, style === 'ballad-soft' ? 37 : 38, velocity * 0.76);
      add(barBeat + 3, style === 'ballad-soft' ? 37 : 38, velocity * 0.80);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, 42, velocity * (i % 2 === 0 ? 0.52 : 0.36));
      }
      if (b === 0) add(barBeat, 49, velocity * 0.65, 0.8);
      if (isFill) {
        add(barBeat + 3.25, 47, velocity * 0.62);
        add(barBeat + 3.5, 45, velocity * 0.66);
        add(barBeat + 3.75, 43, velocity * 0.70);
      }
    } else if (style === 'rock' || style === 'jpop') {
      add(barBeat + 0, 36, velocity * 0.96);
      add(barBeat + 1.5, 36, velocity * 0.84);
      add(barBeat + 2.0, 36, velocity * 0.92);
      add(barBeat + 1, 38, velocity * 0.94);
      add(barBeat + 3, 38, velocity * 0.96);
      for (let i = 0; i < 8; i++) {
        add(barBeat + i * 0.5, i === 7 && isFill ? 46 : 42, velocity * (i % 2 === 0 ? 0.68 : 0.48));
      }
      if (b % 4 === 0) add(barBeat, 49, velocity * 0.82, 0.8);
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

/** 规划完整歌曲结构（如 3 分钟日系抒情纯音乐），返回分段列表与总小节数。 */
export function planSongStructure({ bpm = 76, durationSeconds = 180, style = 'jpop-ballad' } = {}) {
  const safeBpm = clamp(Number(bpm) || 76, 48, 190);
  const safeSec = clamp(Number(durationSeconds) || 180, 30, 420);
  const rawBars = Math.round((safeSec * safeBpm) / 240);
  const totalBars = clamp(Math.round(rawBars / 4) * 4, 16, 128);

  const progMain = STYLE_PROGRESSIONS[style] || STYLE_PROGRESSIONS['jpop-ballad'];
  const progChorus = STYLE_PROGRESSIONS['royal-road'];
  const progBridge = STYLE_PROGRESSIONS.emotional;

  // 按总小节数分配标准起承转合结构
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
    pushSection('Chorus', 8, 0.92, progChorus);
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
    pushSection('Pre-Chorus', 4, 0.72, progBridge);
    pushSection('Chorus 1', 8, 0.88, progChorus);
    pushSection('Verse 2', 8, 0.68, progMain);
    pushSection('Chorus 2', 8, 0.95, progChorus);
    pushSection('Bridge', 8, 0.78, progBridge);
    pushSection('Final Chorus', 8, 1.00, progChorus);
    pushSection('Outro', totalBars - cursor, 0.36, progMain);
  }

  return { bpm: safeBpm, totalBars, estimatedSeconds: Math.round((totalBars * 240) / safeBpm), sections };
}
