// 构建内置示例曲 2：《千灯破晓录 · 九重幻夜》
// 风格：黄金年代中文术力口（九九八十一 × 勾指起誓 × 达拉崩吧 神韵）× 东方 Project ZUN号疾走摇滚
// 主唱：重音 Teto（中文跨语种 UTAU 演唱）+ 澄空 Sora（内置和声叠唱）
// 结构：108 小节 · 162 BPM · D 小调 → 第 81 小节升大二度转 E 小调终章高潮（约 2 分 40 秒完整商业成品）

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORMAT_VERSION,
  createTrack,
  createVocalTrack,
  validateProject,
  normalizeProject
} from '../src/model.mjs';
import { getInstrument, voiceFor } from '../src/instruments.mjs';
import { presetStyleFor } from '../src/vocal/pitch.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

export const DEMO_CN_VOCAL_ID = 'qiandeng-teto-lead';
export const DEMO_CN_PROJECT_NAME = '千灯破晓录 · 九重幻夜 (Teto 中文 × 东方 ZUN号)';
export const DEMO_CN_FILE_BASE = 'QianDengPoXiaoLu-Teto-ZUN-CN';

const BPM = 162;
const BARS = 108;
const TOTAL_BEATS = BARS * 4; // 432 beats

const EQ = (id, type, freq, gain, q = 0.75) => ({ id, type, freq, gain, q });

// 节拍工具
const b = (bar, beat = 0) => bar * 4 + beat;

// 给音符数组批量写入辅助
function makeTrackCollector(track) {
  let seq = 0;
  const notes = [];
  const add = (start, duration, pitch, velocity = 0.8, extra = {}) => {
    const s = Math.max(0, Number(start));
    const d = Math.max(0.0625, Math.min(Number(duration), TOTAL_BEATS - s));
    if (d <= 0.01 || s >= TOTAL_BEATS) return;
    notes.push({
      id: `${track.id}-n${seq++}`,
      start: +s.toFixed(4),
      duration: +d.toFixed(4),
      pitch: Math.max(24, Math.min(108, Math.round(pitch))),
      velocity: +Math.max(0.08, Math.min(1, velocity)).toFixed(3),
      ...extra
    });
  };
  return { notes, add };
}

// 写一段带词的人声乐句：每个元素为 [beatOffset, duration, pitch, lyric, velocity?, extra?]
function addVocalPhrase(collector, barStart, phrase, transpose = 0) {
  for (let i = 0; i < phrase.length; i++) {
    const [offset, dur, pitch, lyric, vel = 0.90, extra = {}] = phrase[i];
    const next = phrase[i + 1];
    // 相邻紧密音节做轻度连奏延展（+5% 时值），让快速中文咬字元音更饱满、不发干发短
    let fullDur = dur;
    if (next && next[0] - (offset + dur) <= 0.05 && dur <= 0.75) {
      fullDur = dur + 0.03;
    }
    collector.add(b(barStart, offset), fullDur, pitch + transpose, Math.min(0.98, vel + 0.04), {
      lyric,
      open: 1.0,
      ...(dur >= 1.25 ? { vib: 0.65 } : {}),
      ...extra
    });
  }
}

// 为人声旋律自动生成三度/六度/八度和声（按调内自然小调音阶匹配）
const D_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10]; // D E F G A Bb C (relative to D=2)
function diatonicThird(pitch, keyRoot = 2, direction = 1) {
  // keyRoot: 2 = D minor, 4 = E minor
  const rel = ((pitch - keyRoot) % 12 + 12) % 12;
  const oct = Math.floor((pitch - keyRoot) / 12);
  let idx = D_MINOR_SCALE.indexOf(rel);
  if (idx === -1) {
    // 临近调内音
    idx = D_MINOR_SCALE.reduce((best, s, i) => (Math.abs(s - rel) < Math.abs(D_MINOR_SCALE[best] - rel) ? i : best), 0);
  }
  const targetIdx = idx + (direction > 0 ? 2 : -2);
  const octShift = Math.floor(targetIdx / 7);
  const normIdx = ((targetIdx % 7) + 7) % 7;
  return (oct + octShift) * 12 + keyRoot + D_MINOR_SCALE[normIdx];
}

// ============================================================================
// 和声进行定义（D 小调为主，第 80 小节起转 E 小调 +2 半音）
// 每个小节：{ root, bass, triad: [p1,p2,p3], ext: [p1..p4], power: [r, r+7, r+12] }
// ============================================================================
function chordDef(name, tr = 0) {
  const map = {
    Dm:   { bass: 38, triad: [62, 65, 69], ext: [62, 65, 69, 72], power: [50, 57, 62] },
    Dm9:  { bass: 38, triad: [62, 65, 69], ext: [62, 64, 65, 69, 72], power: [50, 57, 62] },
    Bb:   { bass: 34, triad: [58, 62, 65], ext: [58, 62, 65, 69], power: [46, 53, 58] },
    C:    { bass: 36, triad: [60, 64, 67], ext: [60, 64, 67, 72], power: [48, 55, 60] },
    C7:   { bass: 36, triad: [60, 64, 67], ext: [58, 60, 64, 67], power: [48, 55, 60] },
    Am:   { bass: 33, triad: [57, 60, 64], ext: [57, 60, 64, 67], power: [45, 52, 57] },
    A7:   { bass: 33, triad: [57, 61, 64], ext: [57, 61, 64, 67], power: [45, 52, 57] },
    Asus: { bass: 33, triad: [57, 62, 64], ext: [57, 62, 64, 69], power: [45, 52, 57] },
    F:    { bass: 41, triad: [65, 69, 72], ext: [60, 65, 69, 72], power: [53, 60, 65] },
    Fmaj7:{ bass: 41, triad: [65, 69, 72], ext: [64, 65, 69, 72], power: [53, 60, 65] },
    Gm:   { bass: 43, triad: [55, 58, 62], ext: [55, 58, 62, 65], power: [43, 50, 55] },
    Gm7:  { bass: 43, triad: [55, 58, 62], ext: [55, 58, 62, 65], power: [43, 50, 55] },
    E7:   { bass: 40, triad: [56, 59, 64], ext: [56, 59, 62, 64], power: [40, 47, 52] },
    B7:   { bass: 35, triad: [59, 63, 66], ext: [57, 59, 63, 66], power: [47, 54, 59] } // 转调枢纽和弦 (V7/Em)
  };
  const c = map[name] || map.Dm;
  return {
    name,
    bass: c.bass + tr,
    triad: c.triad.map((p) => p + tr),
    ext: c.ext.map((p) => p + tr),
    power: c.power.map((p) => p + tr)
  };
}

function buildBarChords() {
  const list = [];
  const push = (names, tr = 0) => {
    for (const n of names) list.push({ ...chordDef(n, tr), tr });
  };
  // 0..3 Intro A (Guofeng Atmospheric)
  push(['Dm', 'Bb', 'C', 'Dm'], 0);
  // 4..7 Intro B (Full Band + ZUNpet Fanfare)
  push(['Bb', 'C', 'Am', 'Dm'], 0);
  // 8..15 Verse 1A
  push(['Dm', 'Bb', 'C', 'Am', 'Bb', 'C', 'Dm', 'A7'], 0);
  // 16..23 Verse 1B
  push(['Dm', 'Bb', 'C', 'F', 'Gm', 'Am', 'Bb', 'C'], 0);
  // 24..31 Pre-Chorus 1
  push(['Gm7', 'C7', 'Fmaj7', 'Dm', 'Gm7', 'Bb', 'Asus', 'A7'], 0);
  // 32..47 Chorus 1 (16 bars)
  push(['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'A7'], 0);
  push(['Bb', 'C', 'Am', 'Dm', 'Gm', 'Am', 'Bb', 'C'], 0);
  // 48..55 Touhou ZUNpet × Guofeng Interlude (8 bars)
  push(['Dm', 'Bb', 'C', 'Am', 'Bb', 'C', 'Gm', 'A7'], 0);
  // 56..63 Verse 2 (8 bars - crisp narrative)
  push(['Dm', 'Bb', 'C', 'F', 'Gm', 'Am', 'Bb', 'C'], 0);
  // 64..71 Pre-Chorus 2 (8 bars)
  push(['Gm7', 'C7', 'Fmaj7', 'Dm', 'Gm7', 'Bb', 'Asus', 'A7'], 0);
  // 72..79 Dramatic Half-Time Bridge + Modulation Pivot to E minor!
  push(['Bb', 'C', 'Dm', 'F', 'Gm', 'Dm', 'E7', 'B7'], 0);
  // 80..95 Final Climactic Chorus (+2 semitones: E minor / G major!)
  push(['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'A7'], 2);
  push(['Bb', 'C', 'Am', 'Dm', 'Gm', 'Am', 'Bb', 'C'], 2);
  // 96..107 Grand Outro (+2 semitones: E minor!)
  push(['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'Dm', 'Dm'], 2);
  push(['Bb', 'C', 'Dm9', 'Dm9'], 2);
  if (list.length !== BARS) throw new Error(`Chord map length mismatch: ${list.length} !== ${BARS}`);
  return list;
}

// ============================================================================
// 旋律与歌词设计（黄金年代中文术力口：五声化 + 流行抓耳大跳 + 自然气口）
// 音高参考：D4=62, E4=64, F4=65, G4=67, A4=69, Bb4=70, C5=72, D5=74, E5=76, F5=77, G5=79
// ============================================================================

// 主歌 A1 (8 bars: bars 8..15)
const VERSE_1A = [
  // Bar 8-9: 长安夜色千灯照亮 (Dm -> Bb)
  [0, 0.5, 69, '长', 0.84], [0.5, 0.5, 69, '安', 0.80], [1.0, 0.5, 72, '夜', 0.86], [1.5, 0.5, 69, '色', 0.82],
  [2.0, 0.5, 67, '千', 0.85], [2.5, 0.5, 65, '灯', 0.82], [3.0, 1.0, 62, '照', 0.86], [4.0, 1.5, 65, '亮', 0.88],
  // Bar 10-11: 少年背起青锋剑鞘 (C -> Am)
  [8.0, 0.5, 67, '少', 0.84], [8.5, 0.5, 67, '年', 0.80], [9.0, 0.5, 69, '背', 0.86], [9.5, 0.5, 72, '起', 0.88],
  [10.0, 0.5, 74, '青', 0.90], [10.5, 0.5, 72, '锋', 0.84], [11.0, 1.0, 69, '剑', 0.86], [12.0, 1.5, 67, '鞘', 0.84],
  // Bar 12-13: 酒馆鼓声敲醒月亮 (Bb -> C)
  [16.0, 0.5, 65, '酒', 0.84], [16.5, 0.5, 65, '馆', 0.80], [17.0, 0.5, 67, '鼓', 0.86], [17.5, 0.5, 69, '声', 0.88],
  [18.0, 0.5, 70, '敲', 0.86], [18.5, 0.5, 69, '醒', 0.84], [19.0, 1.0, 67, '月', 0.86], [20.0, 1.5, 72, '亮', 0.90],
  // Bar 14-15: 今夜要闯九重云霄 (Dm -> A7)
  [24.0, 0.5, 74, '今', 0.90], [24.5, 0.5, 72, '夜', 0.86], [25.0, 0.5, 69, '要', 0.88], [25.5, 0.5, 67, '闯', 0.84],
  [26.0, 1.0, 69, '九', 0.90], [27.0, 1.0, 72, '重', 0.88], [28.0, 2.0, 69, '云', 0.86], [30.0, 1.5, 64, '霄', 0.84]
];

// 主歌 A2 (8 bars: bars 16..23)
const VERSE_1B = [
  // Bar 16-17: 折扇轻摇清风开道 (Dm -> Bb)
  [0, 0.5, 69, '折', 0.85], [0.5, 0.5, 69, '扇', 0.82], [1.0, 0.5, 74, '轻', 0.88], [1.5, 0.5, 72, '摇', 0.84],
  [2.0, 0.5, 69, '清', 0.86], [2.5, 0.5, 67, '风', 0.82], [3.0, 1.0, 65, '开', 0.86], [4.0, 1.5, 62, '道', 0.84],
  // Bar 18-19: 漫天星雨化作仙谣 (C -> F)
  [8.0, 0.5, 67, '漫', 0.86], [8.5, 0.5, 69, '天', 0.86], [9.0, 0.5, 72, '星', 0.90], [9.5, 0.5, 74, '雨', 0.88],
  [10.0, 0.5, 72, '化', 0.86], [10.5, 0.5, 69, '作', 0.84], [11.0, 1.0, 67, '仙', 0.86], [12.0, 1.5, 69, '谣', 0.88],
  // Bar 20-21: 红月高悬铜号吹响 (Gm -> Am)
  [16.0, 0.5, 70, '红', 0.88], [16.5, 0.5, 70, '月', 0.86], [17.0, 0.5, 69, '高', 0.86], [17.5, 0.5, 67, '悬', 0.84],
  [18.0, 0.5, 69, '铜', 0.88], [18.5, 0.5, 72, '号', 0.90], [19.0, 1.0, 74, '吹', 0.90], [20.0, 1.5, 72, '响', 0.88],
  // Bar 22-23: 谁在云端笑着招手 (Bb -> C)
  [24.0, 0.5, 69, '谁', 0.86], [24.5, 0.5, 67, '在', 0.82], [25.0, 0.5, 65, '云', 0.84], [25.5, 0.5, 67, '端', 0.86],
  [26.0, 0.75, 69, '笑', 0.88], [26.75, 0.75, 72, '着', 0.86], [27.5, 0.5, 74, '招', 0.90], [28.0, 2.5, 72, '手', 0.90]
];

// 导歌 A (8 bars: bars 24..31) — 情绪拉升，切分推进
const PRECHORUS_1 = [
  // Bar 24-25: 就算前路风雪飘摇 (Gm7 -> C7)
  [0, 0.5, 70, '就', 0.86], [0.5, 0.5, 70, '算', 0.84], [1.0, 0.75, 72, '前', 0.88], [1.75, 0.75, 74, '路', 0.90],
  [2.5, 0.5, 72, '风', 0.86], [3.0, 0.5, 70, '雪', 0.86], [3.5, 0.5, 69, '飘', 0.88], [4.0, 2.0, 67, '摇', 0.88],
  // Bar 26-27: 心底火焰从未熄灭 (Fmaj7 -> Dm)
  [8.0, 0.5, 69, '心', 0.88], [8.5, 0.5, 69, '底', 0.84], [9.0, 0.75, 72, '火', 0.90], [9.75, 0.75, 74, '焰', 0.92],
  [10.5, 0.5, 76, '从', 0.92], [11.0, 0.5, 74, '未', 0.88], [11.5, 0.5, 72, '熄', 0.88], [12.0, 2.0, 69, '灭', 0.90],
  // Bar 28-29: 拉起你手奔向星河 (Gm7 -> Bb)
  [16.0, 0.5, 70, '拉', 0.88], [16.5, 0.5, 72, '起', 0.88], [17.0, 0.5, 74, '你', 0.92], [17.5, 0.5, 72, '手', 0.88],
  [18.0, 0.75, 70, '奔', 0.90], [18.75, 0.75, 69, '向', 0.88], [19.5, 0.5, 70, '星', 0.90], [20.0, 2.0, 74, '河', 0.92],
  // Bar 30-31: 听这天地共鸣 (Asus -> A7, 半拍气口后炸进副歌！)
  [24.0, 0.75, 74, '听', 0.92], [24.75, 0.75, 76, '这', 0.92], [25.5, 0.5, 74, '天', 0.92], [26.0, 1.0, 72, '地', 0.90],
  [27.0, 1.0, 73, '共', 0.94], [28.0, 2.5, 76, '鸣', 0.96]
];

// 副歌核心旋律 (16 bars: bars 32..47 & bars 80..95) — 商业级洗脑抓耳副歌！
function buildChorusLyrics(isFinal = false) {
  return [
    // Phrase 1 (Bars 0-1: Bb -> C): 燃起千灯斩破这长夜
    [0, 0.5, 74, '燃', 0.94], [0.5, 0.5, 77, '起', 0.96], [1.0, 0.5, 76, '千', 0.92], [1.5, 0.5, 74, '灯', 0.90],
    [2.0, 0.5, 72, '斩', 0.92], [2.5, 0.5, 74, '破', 0.94], [3.0, 0.5, 72, '这', 0.88], [3.5, 0.5, 69, '长', 0.90], [4.0, 2.5, 72, '夜', 0.94],
    // Phrase 2 (Bars 2-3: Am -> Dm): 剑指苍穹化漫天星雪
    [8.0, 0.5, 72, '剑', 0.92], [8.5, 0.5, 74, '指', 0.94], [9.0, 0.5, 76, '苍', 0.94], [9.5, 0.5, 77, '穹', 0.96],
    [10.0, 0.5, 76, '化', 0.92], [10.5, 0.5, 74, '漫', 0.90], [11.0, 0.5, 72, '天', 0.90], [11.5, 0.5, 69, '星', 0.90], [12.0, 2.5, 74, '雪', 0.94],
    // Phrase 3 (Bars 4-5: Bb -> C): 与你勾指起誓永不灭
    [16.0, 0.5, 74, '与', 0.92], [16.5, 0.5, 77, '你', 0.96], [17.0, 0.5, 79, '勾', 0.98], [17.5, 0.5, 77, '指', 0.94],
    [18.0, 0.5, 76, '起', 0.94], [18.5, 0.5, 74, '誓', 0.94], [19.0, 0.5, 72, '永', 0.92], [19.5, 0.5, 74, '不', 0.92], [20.0, 2.5, 76, '灭', 0.96],
    // Phrase 4 (Bars 6-7: F -> A7): 纵身跃入幻想世界
    [24.0, 0.5, 77, '纵', 0.94], [24.5, 0.5, 76, '身', 0.92], [25.0, 0.5, 74, '跃', 0.94], [25.5, 0.5, 72, '入', 0.90],
    [26.0, 0.75, 74, '幻', 0.94], [26.75, 0.75, 76, '想', 0.94], [27.5, 0.5, 74, '世', 0.92], [28.0, 2.5, 73, '界', 0.94],
    // Phrase 5 (Bars 8-9: Bb -> C): 琴弦翻涌九重山海间
    [32.0, 0.5, 74, '琴', 0.94], [32.5, 0.5, 77, '弦', 0.96], [33.0, 0.5, 76, '翻', 0.92], [33.5, 0.5, 74, '涌', 0.90],
    [34.0, 0.5, 72, '九', 0.92], [34.5, 0.5, 74, '重', 0.94], [35.0, 0.5, 72, '山', 0.90], [35.5, 0.5, 69, '海', 0.90], [36.0, 2.5, 72, '间', 0.94],
    // Phrase 6 (Bars 10-11: Am -> Dm): 金号长鸣照亮这少年
    [40.0, 0.5, 72, '金', 0.94], [40.5, 0.5, 74, '号', 0.94], [41.0, 0.5, 76, '长', 0.94], [41.5, 0.5, 77, '鸣', 0.96],
    [42.0, 0.5, 79, '照', 0.98], [42.5, 0.5, 77, '亮', 0.94], [43.0, 0.5, 76, '这', 0.92], [43.5, 0.5, 74, '少', 0.92], [44.0, 2.5, 74, '年', 0.94],
    // Phrase 7 (Bars 12-13: Gm -> Am): 就算千年光阴再流转
    [48.0, 0.5, 70, '就', 0.90], [48.5, 0.5, 72, '算', 0.90], [49.0, 0.5, 74, '千', 0.94], [49.5, 0.5, 70, '年', 0.90],
    [50.0, 0.5, 69, '光', 0.90], [50.5, 0.5, 72, '阴', 0.92], [51.0, 0.5, 74, '再', 0.94], [51.5, 0.5, 72, '流', 0.92], [52.0, 2.0, 69, '转', 0.92],
    // Phrase 8 (Bars 14-15: Bb -> C): 破晓之歌永不完结 / 破晓之歌直冲云天
    [56.0, 0.5, 70, '破', 0.94], [56.5, 0.5, 72, '晓', 0.94], [57.0, 0.75, 74, '之', 0.96], [57.75, 0.75, 76, '歌', 0.96],
    [58.5, 0.5, 74, isFinal ? '直' : '永', 0.96], [59.0, 0.5, 72, isFinal ? '冲' : '不', 0.94],
    [59.5, 0.5, 74, isFinal ? '云' : '完', 0.96], [60.0, 3.25, isFinal ? 79 : 76, isFinal ? '天' : '结', 0.98]
  ];
}

// 主歌 B (8 bars: bars 56..63) — 达拉崩吧式轻快叙事推进
const VERSE_2 = [
  // Bar 56-57: 翻过东海三千青浪 (Dm -> Bb)
  [0, 0.5, 74, '翻', 0.88], [0.5, 0.5, 74, '过', 0.84], [1.0, 0.5, 72, '东', 0.88], [1.5, 0.5, 69, '海', 0.86],
  [2.0, 0.5, 67, '三', 0.86], [2.5, 0.5, 69, '千', 0.88], [3.0, 1.0, 65, '青', 0.86], [4.0, 1.5, 62, '浪', 0.86],
  // Bar 58-59: 蓬莱仙阁飞檐流光 (C -> F)
  [8.0, 0.5, 67, '蓬', 0.86], [8.5, 0.5, 69, '莱', 0.88], [9.0, 0.5, 72, '仙', 0.90], [9.5, 0.5, 74, '阁', 0.88],
  [10.0, 0.5, 76, '飞', 0.92], [10.5, 0.5, 74, '檐', 0.88], [11.0, 1.0, 72, '流', 0.88], [12.0, 1.5, 69, '光', 0.88],
  // Bar 60-61: 古筝拨乱银铃声响 (Gm -> Am)
  [16.0, 0.5, 70, '古', 0.88], [16.5, 0.5, 70, '筝', 0.86], [17.0, 0.5, 69, '拨', 0.86], [17.5, 0.5, 67, '乱', 0.84],
  [18.0, 0.5, 69, '银', 0.88], [18.5, 0.5, 72, '铃', 0.90], [19.0, 1.0, 74, '声', 0.90], [20.0, 1.5, 72, '响', 0.88],
  // Bar 62-63: 一曲高歌惊动八荒 (Bb -> C)
  [24.0, 0.5, 74, '一', 0.90], [24.5, 0.5, 72, '曲', 0.88], [25.0, 0.5, 69, '高', 0.90], [25.5, 0.5, 67, '歌', 0.86],
  [26.0, 0.75, 69, '惊', 0.90], [26.75, 0.75, 72, '动', 0.90], [27.5, 0.5, 74, '八', 0.92], [28.0, 2.5, 72, '荒', 0.92]
];

// 导歌 B (8 bars: bars 64..71)
const PRECHORUS_2 = [
  // Bar 64-65: 管他妖魔还是迷雾
  [0, 0.5, 70, '管', 0.88], [0.5, 0.5, 70, '他', 0.86], [1.0, 0.75, 72, '妖', 0.90], [1.75, 0.75, 74, '魔', 0.90],
  [2.5, 0.5, 72, '还', 0.86], [3.0, 0.5, 70, '是', 0.86], [3.5, 0.5, 69, '迷', 0.88], [4.0, 2.0, 67, '雾', 0.88],
  // Bar 66-67: 并肩同行无所畏惧
  [8.0, 0.5, 69, '并', 0.88], [8.5, 0.5, 69, '肩', 0.86], [9.0, 0.75, 72, '同', 0.90], [9.75, 0.75, 74, '行', 0.92],
  [10.5, 0.5, 76, '无', 0.92], [11.0, 0.5, 74, '所', 0.88], [11.5, 0.5, 72, '畏', 0.88], [12.0, 2.0, 69, '惧', 0.90],
  // Bar 68-69: 把这誓言刻在心间
  [16.0, 0.5, 70, '把', 0.88], [16.5, 0.5, 72, '这', 0.88], [17.0, 0.5, 74, '誓', 0.92], [17.5, 0.5, 72, '言', 0.88],
  [18.0, 0.75, 70, '刻', 0.90], [18.75, 0.75, 69, '在', 0.88], [19.5, 0.5, 70, '心', 0.90], [20.0, 2.0, 74, '间', 0.92],
  // Bar 70-71: 此刻星火燎原
  [24.0, 0.75, 74, '此', 0.92], [24.75, 0.75, 76, '刻', 0.92], [25.5, 0.5, 74, '星', 0.92], [26.0, 1.0, 72, '火', 0.90],
  [27.0, 1.0, 73, '燎', 0.94], [28.0, 2.5, 76, '原', 0.94]
];

// 桥段 (8 bars: bars 72..79) — 抒情半速深情蓄力，最后在 B7 拉向 E 小调升调高潮！
const BRIDGE = [
  // Bar 72-73: 灯火阑珊回首望去 (Bb -> C)
  [0, 1.0, 69, '灯', 0.80], [1.0, 1.0, 70, '火', 0.82], [2.0, 1.0, 74, '阑', 0.86], [3.0, 1.0, 72, '珊', 0.84],
  [4.0, 0.75, 70, '回', 0.82], [4.75, 0.75, 69, '首', 0.84], [5.5, 0.5, 67, '望', 0.82], [6.0, 1.75, 72, '去', 0.86],
  // Bar 74-75: 那年微风吹过指尖 (Dm -> F)
  [8.0, 1.0, 74, '那', 0.84], [9.0, 1.0, 72, '年', 0.82], [10.0, 1.0, 69, '微', 0.84], [11.0, 1.0, 67, '风', 0.82],
  [12.0, 0.75, 69, '吹', 0.86], [12.75, 0.75, 72, '过', 0.88], [13.5, 0.5, 74, '指', 0.88], [14.0, 1.75, 77, '尖', 0.90],
  // Bar 76-77: 所有泪光都化作羽翼 (Gm -> Dm)
  [16.0, 0.5, 74, '所', 0.86], [16.5, 0.5, 76, '有', 0.88], [17.0, 0.75, 77, '泪', 0.92], [17.75, 0.75, 74, '光', 0.90],
  [18.5, 0.5, 72, '都', 0.88], [19.0, 0.5, 74, '化', 0.90], [19.5, 0.5, 76, '作', 0.92], [20.0, 1.0, 77, '羽', 0.94], [21.0, 2.0, 74, '翼', 0.92],
  // Bar 78-79: 冲破黑夜迎接黎明 (E7 -> B7 升调拉爆！)
  [24.0, 0.5, 76, '冲', 0.94], [24.5, 0.5, 76, '破', 0.94], [25.0, 0.75, 74, '黑', 0.92], [25.75, 0.75, 76, '夜', 0.94],
  [26.5, 0.5, 74, '迎', 0.94], [27.0, 1.0, 75, '接', 0.96], [28.0, 1.0, 78, '黎', 0.98], [29.0, 2.5, 79, '明', 0.98]
];

// ============================================================================
// 东方 ZUN号 标志性主奏 / 复调 / 间奏独奏
// ============================================================================
function addZunpetFanfare(col, barStart, tr = 0) {
  // 4 小节东方风格华丽 ZUN号主题 (Bb -> C -> Am -> Dm)
  const motif = [
    // Bar 0 (Bb)
    [0, 0.5, 74], [0.5, 0.25, 77], [0.75, 0.25, 76], [1.0, 0.5, 74], [1.5, 0.5, 72],
    [2.0, 0.5, 74], [2.5, 0.5, 77], [3.0, 1.0, 81],
    // Bar 1 (C)
    [4.0, 0.5, 79], [4.5, 0.25, 77], [4.75, 0.25, 76], [5.0, 0.5, 74], [5.5, 0.5, 72],
    [6.0, 0.5, 74], [6.5, 0.5, 76], [7.0, 1.0, 79],
    // Bar 2 (Am)
    [8.0, 0.5, 81], [8.5, 0.25, 79], [8.75, 0.25, 77], [9.0, 0.5, 76], [9.5, 0.5, 72],
    [10.0, 0.5, 74], [10.5, 0.5, 76], [11.0, 0.5, 77], [11.5, 0.5, 76],
    // Bar 3 (Dm)
    [12.0, 1.5, 74], [13.5, 0.5, 72], [14.0, 0.5, 74], [14.5, 0.5, 77], [15.0, 1.0, 81]
  ];
  for (const [off, dur, p] of motif) {
    col.add(b(barStart, off), dur * 0.94, p + tr, 0.88);
  }
}

function addZunpetChorusCounter(col, barStart, tr = 0, climax = false) {
  // 副歌 16 小节期间：在人声换气隙间织入高燃东方 ZUN号应答与副旋律，不与人声打架！
  const vel = climax ? 0.88 : 0.78;
  const phrases = [
    // Bar 1 tail (beats 5.5..8)
    [5.5, 0.25, 76], [5.75, 0.25, 77], [6.0, 0.5, 79], [6.5, 0.5, 77], [7.0, 0.75, 76],
    // Bar 3 tail (beats 13.5..16)
    [13.5, 0.25, 74], [13.75, 0.25, 76], [14.0, 0.5, 77], [14.5, 0.5, 81], [15.0, 0.75, 79],
    // Bar 5 tail (beats 21.5..24)
    [21.5, 0.25, 79], [21.75, 0.25, 81], [22.0, 0.5, 84], [22.5, 0.5, 81], [23.0, 0.75, 79],
    // Bar 7 tail (beats 29.5..32) — 东方经典高八度呼应
    [29.5, 0.5, 76], [30.0, 0.5, 79], [30.5, 0.5, 81], [31.0, 0.5, 84], [31.5, 0.5, 81],
    // Bar 9 tail
    [37.5, 0.25, 76], [37.75, 0.25, 77], [38.0, 0.5, 79], [38.5, 0.5, 81], [39.0, 0.75, 79],
    // Bar 11 tail
    [45.5, 0.5, 81], [46.0, 0.5, 79], [46.5, 0.5, 77], [47.0, 0.75, 74],
    // Bar 13-15 终句大齐奏推进
    [53.5, 0.5, 74], [54.0, 0.5, 76], [54.5, 0.5, 77], [55.0, 1.0, 79],
    [60.0, 0.5, 81], [60.5, 0.5, 79], [61.0, 0.5, 77], [61.5, 0.5, 79], [62.0, 1.8, climax ? 86 : 84]
  ];
  for (const [off, dur, p] of phrases) {
    col.add(b(barStart, off), dur * 0.92, p + tr, vel);
  }
  // 终章副歌仅在每四小节换气间隙加高八度点睛，绝不在人声演唱时抢 800Hz-2.6kHz 频段
  if (climax) {
    const descant = [
      [6.5, 0.75, 84], [14.5, 0.75, 86], [22.5, 0.75, 88], [38.5, 0.75, 84], [46.5, 0.75, 86]
    ];
    for (const [off, dur, p] of descant) {
      col.add(b(barStart, off), dur * 0.9, p + tr, 0.78);
    }
  }
}

function addZunpetInterludeSolo(col, barStart) {
  // 8 小节东方弾幕风格 ZUN号高速炫技独奏（Bars 48..55）
  const solo = [
    // Bar 48 (Dm): 急促巴洛克切分
    [0, 0.5, 74], [0.5, 0.25, 76], [0.75, 0.25, 77], [1.0, 0.5, 81], [1.5, 0.5, 79],
    [2.0, 0.25, 77], [2.25, 0.25, 76], [2.5, 0.5, 74], [3.0, 0.5, 72], [3.5, 0.5, 74],
    // Bar 49 (Bb)
    [4.0, 0.5, 77], [4.5, 0.25, 79], [4.75, 0.25, 81], [5.0, 0.5, 82], [5.5, 0.5, 81],
    [6.0, 0.5, 79], [6.5, 0.5, 77], [7.0, 1.0, 74],
    // Bar 50 (C)
    [8.0, 0.5, 76], [8.5, 0.25, 77], [8.75, 0.25, 79], [9.0, 0.5, 84], [9.5, 0.5, 81],
    [10.0, 0.5, 79], [10.5, 0.25, 77], [10.75, 0.25, 76], [11.0, 1.0, 79],
    // Bar 51 (Am)
    [12.0, 0.75, 81], [12.75, 0.75, 79], [13.5, 0.5, 76], [14.0, 0.5, 72], [14.5, 0.5, 74], [15.0, 1.0, 76],
    // Bar 52 (Bb): 与竹笛对飙
    [16.0, 0.5, 82], [16.5, 0.5, 81], [17.0, 0.5, 79], [17.5, 0.5, 77],
    [18.0, 0.5, 74], [18.5, 0.5, 77], [19.0, 1.0, 81],
    // Bar 53 (C)
    [20.0, 0.5, 84], [20.5, 0.25, 81], [20.75, 0.25, 79], [21.0, 0.5, 76], [21.5, 0.5, 79],
    [22.0, 0.5, 81], [22.5, 0.5, 84], [23.0, 1.0, 86],
    // Bar 54 (Gm)
    [24.0, 0.5, 82], [24.5, 0.5, 79], [25.0, 0.5, 77], [25.5, 0.5, 74],
    [26.0, 0.5, 77], [26.5, 0.5, 79], [27.0, 1.0, 82],
    // Bar 55 (A7): 华丽收尾导入主歌B
    [28.0, 0.5, 81], [28.5, 0.25, 79], [28.75, 0.25, 76], [29.0, 0.5, 73], [29.5, 0.5, 76],
    [30.0, 0.5, 79], [30.5, 0.5, 81], [31.0, 1.0, 85]
  ];
  for (const [off, dur, p] of solo) {
    col.add(b(barStart, off), dur * 0.93, p, 0.92);
  }
}

// ============================================================================
// 构建完整 11 轨商业成品工程
// ============================================================================
export function buildDemoSongCn() {
  const chords = buildBarChords();

  // 1. 创建轨道
  const vocalLead = createVocalTrack('主唱 · 重音 Teto（中文）', TOTAL_BEATS);
  vocalLead.id = DEMO_CN_VOCAL_ID;
  vocalLead.color = '#f0749c';
  vocalLead.gain = 1.58;
  vocalLead.pan = 0;
  vocalLead.vocal.engine = 'utau';
  vocalLead.vocal.language = 'zh';
  vocalLead.vocal.style = {
    ...presetStyleFor('hyperpop'),
    portamento: 0.020,
    attack: 0.005,
    release: 0.042,
    vibratoRate: 5.7,
    vibratoDepth: 0.17,
    vibratoDelay: 0.24,
    openBias: 0.14,
    tensionBoost: 1.8,
    autoVibrato: true,
    autoBreath: true,
    autoOpen: true,
    autoScoop: false
  };
  vocalLead.mix = {
    ...vocalLead.mix,
    send: 0.12,
    eq: [
      EQ('cn-vl-eq0', 'lowcut', 105, 0, 0.75),
      EQ('cn-vl-eq1', 'bell', 280, 2.4, 0.9),
      EQ('cn-vl-eq2', 'bell', 1100, -1.0, 0.9),
      EQ('cn-vl-eq3', 'bell', 3400, 3.6, 0.85),
      EQ('cn-vl-eq4', 'highshelf', 7000, 2.8, 0.7)
    ],
    compThreshold: -22,
    compRatio: 3.3,
    compAttack: 0.007,
    compRelease: 0.085,
    compKnee: 6,
    compMix: 0.88
  };
  vocalLead.pedals = {
    delay: { on: false, time: 0.185, feedback: 0.14, mix: 0.06 },
    goodizer: { on: true, mode: 'A', amount: 0.36 }
  };

  const vocalHarm = createVocalTrack('和声 · 澄空 Sora（叠唱）', TOTAL_BEATS);
  vocalHarm.id = 'qiandeng-sora-harm';
  vocalHarm.color = '#5fd4ff';
  vocalHarm.gain = 0.30;
  vocalHarm.pan = 0.42;
  vocalHarm.vocal.engine = 'builtin';
  vocalHarm.vocal.builtinSinger = 'harmonia-sora';
  vocalHarm.vocal.language = 'zh';
  vocalHarm.vocal.style = presetStyleFor('ethereal');
  vocalHarm.mix = {
    ...vocalHarm.mix,
    send: 0.26,
    eq: [
      EQ('cn-vh-eq0', 'lowcut', 260, 0, 0.75),
      EQ('cn-vh-eq1', 'bell', 1400, -4.5, 0.75),
      EQ('cn-vh-eq2', 'highshelf', 6800, 2.5, 0.7)
    ],
    compThreshold: -20,
    compRatio: 2.5,
    compMix: 0.75
  };
  vocalHarm.pedals = {
    chorus: { on: true, rate: 0.9, depth: 0.35, mix: 0.38 }
  };

  const makeInstTrack = (id, name, instId, { gain, pan, send, color, eq = [], comp = null, pedals = null }) => {
    const inst = getInstrument(instId);
    const kind = inst.category === 'drums' ? 'drums' : inst.category === 'bass' ? 'bass' : inst.category === 'strings' ? 'pad' : 'keys';
    const track = createTrack(name, kind, TOTAL_BEATS);
    track.id = id;
    track.voice = voiceFor(inst);
    track.color = color || inst.color;
    track.gain = gain;
    track.pan = pan;
    track.mix = {
      ...track.mix,
      send,
      eq: eq.map((band, idx) => ({ id: `${id}-eq${idx}`, ...band })),
      ...(comp || {})
    };
    if (pedals) track.pedals = pedals;
    return track;
  };

  const trZunpet = makeInstTrack('cn-zunpet', '东方 ZUN号 · 幻想铜管', 'zun-trumpet', {
    gain: 0.42, pan: 0.28, send: 0.20, color: '#f2b84b',
    eq: [
      { type: 'lowcut', freq: 240, gain: 0, q: 0.75 },
      { type: 'bell', freq: 1500, gain: -4.2, q: 0.75 },
      { type: 'highshelf', freq: 5200, gain: 2.6, q: 0.7 }
    ],
    comp: { compThreshold: -19, compRatio: 2.2, compMix: 0.7 }
  });

  const trKoto = makeInstTrack('cn-koto', '国风古筝 · 疾走弹拨', 'koto', {
    gain: 0.40, pan: -0.44, send: 0.16, color: '#e6b88a',
    eq: [
      { type: 'lowcut', freq: 260, gain: 0, q: 0.75 },
      { type: 'bell', freq: 1350, gain: -5.5, q: 0.7 },
      { type: 'highshelf', freq: 5600, gain: 3.8, q: 0.7 }
    ]
  });

  const trFlute = makeInstTrack('cn-flute', '竹笛 · 苍岚吹奏', 'flute', {
    gain: 0.38, pan: -0.28, send: 0.24, color: '#8fd4b8',
    eq: [
      { type: 'lowcut', freq: 280, gain: 0, q: 0.75 },
      { type: 'bell', freq: 1450, gain: -3.8, q: 0.75 },
      { type: 'highshelf', freq: 6500, gain: 2.8, q: 0.7 }
    ]
  });

  const trGtrL = makeInstTrack('cn-guitar-l', '失真吉他 · 左声道', 'distortion-guitar', {
    gain: 0.30, pan: -0.68, send: 0.06, color: '#d97864',
    eq: [
      { type: 'lowcut', freq: 160, gain: 0, q: 0.8 },
      { type: 'bell', freq: 340, gain: -2.4, q: 1.0 },
      { type: 'bell', freq: 1450, gain: -6.5, q: 0.65 },
      { type: 'highshelf', freq: 5600, gain: 1.8, q: 0.7 }
    ],
    pedals: {
      amp: { on: true, drive: 0.32, bass: -2, mid: -2, treble: 2.5, level: 0.66, cab: 'closed' }
    }
  });

  const trGtrR = makeInstTrack('cn-guitar-r', '过载吉他 · 右声道', 'overdrive-guitar', {
    gain: 0.29, pan: 0.66, send: 0.07, color: '#e0935e',
    eq: [
      { type: 'lowcut', freq: 165, gain: 0, q: 0.8 },
      { type: 'bell', freq: 360, gain: -2.4, q: 1.0 },
      { type: 'bell', freq: 1550, gain: -6.2, q: 0.65 },
      { type: 'highshelf', freq: 5800, gain: 1.8, q: 0.7 }
    ],
    pedals: {
      amp: { on: true, drive: 0.28, bass: -2, mid: -2, treble: 2.2, level: 0.66, cab: 'open' }
    }
  });

  const trPiano = makeInstTrack('cn-piano', '巴洛克钢琴 · 琶音织体', 'bright-piano', {
    gain: 0.31, pan: -0.26, send: 0.15, color: '#c4dc9e',
    eq: [
      { type: 'lowcut', freq: 140, gain: 0, q: 0.75 },
      { type: 'bell', freq: 1500, gain: -6.0, q: 0.65 },
      { type: 'highshelf', freq: 6400, gain: 2.4, q: 0.7 }
    ]
  });

  const trStrings = makeInstTrack('cn-strings', '交响弦乐 · 史诗铺底', 'strings', {
    gain: 0.27, pan: 0.26, send: 0.26, color: '#b3abd8',
    eq: [
      { type: 'lowcut', freq: 190, gain: 0, q: 0.75 },
      { type: 'bell', freq: 1400, gain: -7.0, q: 0.6 },
      { type: 'highshelf', freq: 7200, gain: 3.6, q: 0.7 }
    ]
  });

  const trBass = makeInstTrack('cn-bass', '疾走拨片贝斯', 'picked-bass', {
    gain: 0.52, pan: 0, send: 0.01, color: '#cfa68a',
    eq: [
      { type: 'lowcut', freq: 36, gain: 0, q: 0.75 },
      { type: 'lowshelf', freq: 80, gain: 2.2, q: 0.7 },
      { type: 'bell', freq: 1100, gain: -5.0, q: 0.75 },
      { type: 'bell', freq: 3200, gain: 1.6, q: 1.1 }
    ],
    comp: { compThreshold: -17, compRatio: 3.0, compAttack: 0.012, compRelease: 0.10, compMix: 0.78 }
  });

  const trDrums = makeInstTrack('cn-drums', '摇滚双踩鼓组', 'rock-room-kit', {
    gain: 0.58, pan: 0, send: 0.06, color: '#78b8d6',
    eq: [
      { type: 'lowshelf', freq: 68, gain: 2.2, q: 0.7 },
      { type: 'bell', freq: 420, gain: -3.0, q: 1.0 },
      { type: 'bell', freq: 1500, gain: -3.6, q: 0.75 },
      { type: 'highshelf', freq: 6800, gain: 3.8, q: 0.7 }
    ],
    comp: { compThreshold: -16, compRatio: 2.6, compAttack: 0.010, compRelease: 0.09, compMix: 0.55 }
  });

  const cLead = makeTrackCollector(vocalLead);
  const cHarm = makeTrackCollector(vocalHarm);
  const cZun = makeTrackCollector(trZunpet);
  const cKoto = makeTrackCollector(trKoto);
  const cFlute = makeTrackCollector(trFlute);
  const cGtrL = makeTrackCollector(trGtrL);
  const cGtrR = makeTrackCollector(trGtrR);
  const cPiano = makeTrackCollector(trPiano);
  const cStrings = makeTrackCollector(trStrings);
  const cBass = makeTrackCollector(trBass);
  const cDrums = makeTrackCollector(trDrums);

  // ============================================================================
  // 2. 写入主唱人声 & 和声叠唱
  // ============================================================================
  addVocalPhrase(cLead, 8, VERSE_1A, 0);
  addVocalPhrase(cLead, 16, VERSE_1B, 0);
  addVocalPhrase(cLead, 24, PRECHORUS_1, 0);
  const chorus1 = buildChorusLyrics(false);
  addVocalPhrase(cLead, 32, chorus1, 0);
  addVocalPhrase(cLead, 56, VERSE_2, 0);
  addVocalPhrase(cLead, 64, PRECHORUS_2, 0);
  addVocalPhrase(cLead, 72, BRIDGE, 0);
  const chorusFinal = buildChorusLyrics(true);
  addVocalPhrase(cLead, 80, chorusFinal, 2); // 升大二度！

  // 和声叠唱：导歌尾句 + 副歌 1 + 桥段后半 + 升调终章副歌全段
  const addHarmonyFor = (barStart, phrase, tr, keyRoot, minOffset = 0) => {
    for (const item of phrase) {
      const [offset, dur, pitch, lyric, vel = 0.86] = item;
      if (offset < minOffset) continue;
      const harmPitch = diatonicThird(pitch + tr, keyRoot, -1); // 下三度和声，温暖厚实且不抢高频主唱
      cHarm.add(b(barStart, offset), dur, harmPitch, Math.min(0.84, vel * 0.88), {
        lyric,
        ...(dur >= 1.25 ? { vib: 0.5 } : {})
      });
    }
  };
  // 和声叠唱仅在副歌 1 与升调终章副歌加入，确保主歌/导歌/桥段主唱吐字 100% 干净无干扰
  addHarmonyFor(32, chorus1, 0, 2, 0);
  addHarmonyFor(80, chorusFinal, 2, 4, 0);

  // ============================================================================
  // 3. 写入东方 ZUN号（引子 / 副歌1 / 间奏炫技独奏 / 升调终章副歌 / 尾声）
  // ============================================================================
  addZunpetFanfare(cZun, 4, 0);
  addZunpetChorusCounter(cZun, 32, 0, false);
  addZunpetInterludeSolo(cZun, 48);
  addZunpetChorusCounter(cZun, 80, 2, true);
  addZunpetFanfare(cZun, 96, 2);
  addZunpetFanfare(cZun, 100, 2);
  // 尾声最终英雄五度长音
  cZun.add(b(104, 0), 1.5, 76, 0.86);
  cZun.add(b(104, 1.5), 0.5, 79, 0.84);
  cZun.add(b(104, 2.0), 2.0, 81, 0.88);
  cZun.add(b(105, 0), 3.5, 83, 0.90);
  cZun.add(b(106, 0), 6.5, 88, 0.92);

  // ============================================================================
  // 4. 写入竹笛（国风开篇、主歌应答、间奏对飙、桥段抒情、尾声收束）
  // ============================================================================
  // Intro A (bars 0..3): 空灵五声竹笛开篇
  const introFlute = [
    [0, 1.5, 74], [1.5, 0.5, 77], [2.0, 1.0, 81], [3.0, 1.0, 79],
    [4.0, 1.5, 77], [5.5, 0.5, 74], [6.0, 2.0, 72],
    [8.0, 1.0, 74], [9.0, 0.5, 76], [9.5, 0.5, 77], [10.0, 1.0, 79], [11.0, 1.0, 81],
    [12.0, 3.5, 86]
  ];
  for (const [off, dur, p] of introFlute) cFlute.add(b(0, off), dur * 0.95, p, 0.82);

  // Verse 1B & Verse 2 竹笛花腔应答（仅在人声停顿处）
  const verseFluteFills = [
    [17, [[2.0, 0.5, 77], [2.5, 0.5, 79], [3.0, 0.5, 81], [3.5, 0.5, 77]]],
    [19, [[2.0, 0.5, 81], [2.5, 0.5, 79], [3.0, 1.0, 77]]],
    [21, [[2.0, 0.5, 84], [2.5, 0.5, 81], [3.0, 1.0, 79]]],
    [57, [[2.0, 0.5, 77], [2.5, 0.5, 79], [3.0, 0.5, 81], [3.5, 0.5, 86]]],
    [59, [[2.0, 0.5, 84], [2.5, 0.5, 81], [3.0, 1.0, 79]]],
    [61, [[2.0, 0.5, 79], [2.5, 0.5, 81], [3.0, 1.0, 84]]]
  ];
  for (const [barIdx, notes] of verseFluteFills) {
    for (const [off, dur, p] of notes) cFlute.add(b(barIdx, off), dur * 0.92, p, 0.78);
  }

  // Interlude (bars 52..55): 竹笛与 ZUN号高八度齐奏/对答
  const interFlute = [
    [0, 0.5, 86], [0.5, 0.5, 84], [1.0, 0.5, 81], [1.5, 0.5, 79], [2.0, 1.0, 81], [3.0, 1.0, 86],
    [4.0, 0.5, 88], [4.5, 0.5, 86], [5.0, 0.5, 84], [5.5, 0.5, 81], [6.0, 2.0, 84],
    [8.0, 0.5, 86], [8.5, 0.5, 84], [9.0, 0.5, 81], [9.5, 0.5, 79], [10.0, 1.0, 82], [11.0, 1.0, 86],
    [12.0, 1.5, 85], [13.5, 0.5, 81], [14.0, 2.0, 88]
  ];
  for (const [off, dur, p] of interFlute) cFlute.add(b(52, off), dur * 0.92, p, 0.80);

  // Bridge (bars 72..77): 悠扬抒情竹笛伴奏
  const bridgeFlute = [
    [2.0, 1.5, 81], [3.5, 0.5, 79], [6.0, 1.8, 76],
    [10.0, 1.5, 81], [11.5, 0.5, 84], [14.0, 1.8, 86],
    [18.0, 1.5, 82], [19.5, 0.5, 81], [22.0, 1.8, 79]
  ];
  for (const [off, dur, p] of bridgeFlute) cFlute.add(b(72, off), dur * 0.94, p, 0.72);

  // Outro (bars 104..107): 竹笛国风收尾
  cFlute.add(b(104, 0), 2.0, 83, 0.78);
  cFlute.add(b(104, 2.0), 2.0, 86, 0.80);
  cFlute.add(b(105, 0), 3.5, 88, 0.82);
  cFlute.add(b(106, 0), 6.0, 91, 0.78);

  // ============================================================================
  // 5. 逐小节编写编曲织体：古筝 / 钢琴 / 弦乐 / 左右吉他 / 贝斯 / 鼓组
  // ============================================================================
  const PENT_D = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84]; // D minor pentatonic

  for (let bar = 0; bar < BARS; bar++) {
    const ch = chords[bar];
    const tr = ch.tr;
    const t0 = b(bar, 0);

    const isIntroA = bar < 4;
    const isIntroB = bar >= 4 && bar < 8;
    const isVerse1 = bar >= 8 && bar < 24;
    const isPre1 = bar >= 24 && bar < 32;
    const isChorus1 = bar >= 32 && bar < 48;
    const isInterlude = bar >= 48 && bar < 56;
    const isVerse2 = bar >= 56 && bar < 64;
    const isPre2 = bar >= 64 && bar < 72;
    const isBridge = bar >= 72 && bar < 80;
    const isFinalChorus = bar >= 80 && bar < 96;
    const isOutroRock = bar >= 96 && bar < 104;
    const isOutroEnd = bar >= 104;

    const isChorus = isChorus1 || isFinalChorus;
    const isPre = isPre1 || isPre2;
    const isVerse = isVerse1 || isVerse2;
    const isHighEnergy = isIntroB || isChorus || isInterlude || isOutroRock;

    // ------------------------------------------------------------------------
    // A. 国风古筝 (Koto)：16分五声轮指 + 扫弦琶音，九九八十一标志性国风质感
    // ------------------------------------------------------------------------
    if (isIntroA) {
      // 典雅流水 16 分五声分解
      const arp = [ch.triad[0], ch.triad[1], ch.triad[2], ch.triad[0] + 12, ch.triad[2], ch.triad[1], ch.triad[0] + 12, ch.triad[1] + 12];
      for (let i = 0; i < 16; i++) {
        const p = arp[i % arp.length];
        cKoto.add(t0 + i * 0.25, 0.32, p, 0.68 + (i % 4 === 0 ? 0.14 : 0));
      }
    } else if (isIntroB || isInterlude || isOutroRock) {
      // 疾走八分/十六分国风点缀
      const pat = [ch.triad[0] + 12, ch.triad[2], ch.triad[1] + 12, ch.triad[2], ch.triad[0] + 12, ch.triad[2] + 12, ch.triad[1] + 12, ch.triad[2]];
      for (let i = 0; i < 8; i++) {
        cKoto.add(t0 + i * 0.5, 0.42, pat[i], 0.76 + (i % 2 === 0 ? 0.08 : 0));
      }
    } else if (isVerse) {
      // 主歌稀疏高频星光点缀，避免 800-2600Hz 与人声打架
      cKoto.add(t0 + 0, 0.35, ch.triad[2] + 12, 0.70);
      cKoto.add(t0 + 2.0, 0.35, ch.triad[0] + 12, 0.66);
      cKoto.add(t0 + 3.25, 0.32, ch.triad[1] + 12, 0.64);
    } else if (isPre) {
      // 导歌稀疏高八度推进
      for (let i = 0; i < 4; i++) {
        cKoto.add(t0 + i * 1.0, 0.38, ch.ext[i % ch.ext.length] + 12, 0.68 + i * 0.02);
      }
    } else if (isChorus) {
      // 副歌每两小节头加入华丽五声刮奏，其余留白给人声
      if (bar % 2 === 0) {
        for (let k = 0; k < 5; k++) {
          cKoto.add(t0 + k * 0.125, 0.40, PENT_D[k + 4] + tr, 0.64 + k * 0.03);
        }
      } else {
        cKoto.add(t0 + 2.0, 0.42, ch.triad[2] + 12, 0.68);
        cKoto.add(t0 + 3.0, 0.42, ch.triad[0] + 12, 0.66);
      }
    } else if (isBridge) {
      // 抒情稀疏古筝泛音感点缀
      cKoto.add(t0 + 0, 1.2, ch.triad[0] + 12, 0.68);
      cKoto.add(t0 + 1.5, 0.8, ch.triad[1] + 12, 0.64);
      cKoto.add(t0 + 2.5, 1.2, ch.triad[2] + 12, 0.66);
    } else if (isOutroEnd) {
      if (bar === 104 || bar === 105) {
        for (let i = 0; i < 8; i++) {
          cKoto.add(t0 + i * 0.5, 0.6, ch.ext[i % ch.ext.length] + (i >= 4 ? 12 : 0), 0.72);
        }
      } else if (bar === 106) {
        // 最终五声流水扫弦收尾
        for (let k = 0; k < PENT_D.length; k++) {
          cKoto.add(t0 + k * 0.18, 2.5, PENT_D[k] + tr, 0.68 + k * 0.02);
        }
      }
    }

    // ------------------------------------------------------------------------
    // B. 巴洛克钢琴 (Bright Piano)：东方 Project 灵动琶音 + 勾指起誓和弦织体
    // ------------------------------------------------------------------------
    if (isIntroA) {
      // 左手八度根音 + 右手柱式琶音
      cPiano.add(t0, 3.6, ch.bass + 12, 0.66);
      for (let i = 0; i < 4; i++) {
        cPiano.add(t0 + i, 0.85, ch.triad[i % 3], 0.64);
      }
    } else if (isBridge) {
      // 桥段深情钢琴大分解和弦
      cPiano.add(t0, 3.8, ch.bass + 12, 0.74);
      const seq = [ch.triad[0], ch.triad[1], ch.triad[2], ch.triad[0] + 12, ch.triad[2], ch.triad[1], ch.triad[0] + 12, ch.triad[2]];
      for (let i = 0; i < 8; i++) {
        cPiano.add(t0 + i * 0.5, 0.72, seq[i], 0.66 + (i === 0 ? 0.1 : 0));
      }
    } else if (isChorus || isIntroB || isOutroRock) {
      // 钢琴降八度沉稳托底（C3-G4）+ 轻盈高位八度星光，避开 800-2600Hz 人声区！
      for (let i = 0; i < 4; i++) {
        const beatPos = t0 + i;
        cPiano.add(beatPos, 0.85, ch.triad[0] - 12, 0.66);
        cPiano.add(beatPos, 0.85, ch.triad[2] - 12, 0.64);
        if (i % 2 === 1) cPiano.add(beatPos + 0.5, 0.35, ch.triad[1] + 12, 0.58);
      }
    } else if (isPre) {
      // 导歌切分节奏柱式和弦（降八度让位人声）
      const sync = [0, 1.5, 2.5, 3.5];
      for (const s of sync) {
        if (bar === 31 && s >= 3.0) continue; // 进副歌前停顿留白
        for (const p of ch.triad) cPiano.add(t0 + s, 0.45, p - 12, 0.68);
      }
    } else if (isVerse) {
      // 主歌轻快反拍低中音钢琴律动（降八度）
      for (let beat = 0; beat < 4; beat++) {
        const off = beat + 0.5;
        cPiano.add(t0 + off, 0.35, ch.triad[0] - 12, 0.58);
        cPiano.add(t0 + off, 0.35, ch.triad[1] - 12, 0.56);
      }
    } else if (isOutroEnd) {
      if (bar < 106) {
        cPiano.add(t0, 3.6, ch.bass + 12, 0.70);
        for (const p of ch.ext) cPiano.add(t0, 3.5, p, 0.68);
      } else if (bar === 106) {
        cPiano.add(t0, 6.5, ch.bass + 12, 0.76);
        ch.ext.forEach((p, idx) => cPiano.add(t0 + idx * 0.12, 6.0, p, 0.74));
      }
    }

    // ------------------------------------------------------------------------
    // C. 交响弦乐铺底 (Strings)：推高史诗感与副歌情绪张力
    // ------------------------------------------------------------------------
    if (isIntroA && bar >= 2) {
      for (const p of ch.triad) cStrings.add(t0, 3.9, p + 12, 0.58 + (bar - 2) * 0.1);
    } else if (isPre || isChorus || isBridge || isOutroRock) {
      const vel = isFinalChorus ? 0.80 : isChorus ? 0.74 : isBridge ? 0.70 : 0.66;
      const dur = (bar === 31 || bar === 71) ? 2.5 : 3.9;
      cStrings.add(t0, dur, ch.triad[0] + 12, vel);
      cStrings.add(t0, dur, ch.triad[2] + 12, vel * 0.92);
      cStrings.add(t0, dur, ch.triad[1], vel * 0.84);
    } else if (isOutroEnd && bar <= 106) {
      const dur = bar === 106 ? 6.5 : 3.9;
      for (const p of ch.triad) cStrings.add(t0, dur, p + 12, 0.74);
    }

    // ------------------------------------------------------------------------
    // D. 失真吉他 L & 过载吉他 R（宽立体声双轨摇滚护航）
    // ------------------------------------------------------------------------
    const stopBar = (bar === 31 || bar === 71); // 进副歌前的经典骤停蓄力
    if (isHighEnergy) {
      // 全开强力和弦 + 八分疾走切分 (L = 强力和弦, R = 错位八度/切分增加宽度)
      const hitsL = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5];
      for (const h of hitsL) {
        const accent = (h === 0 || h === 1.5 || h === 3.0) ? 0.86 : 0.68;
        cGtrL.add(t0 + h, 0.44, ch.power[0], accent);
        cGtrL.add(t0 + h, 0.44, ch.power[1], accent * 0.92);
        if (isFinalChorus && (h === 0 || h === 2.0)) {
          cGtrL.add(t0 + h, 0.9, ch.power[2], 0.80);
        }
      }
      // 右声道：开放强力和弦长音 + 切分，形成双吉他宽广声场
      const hitsR = [0, 1.5, 2.0, 3.0];
      for (let i = 0; i < hitsR.length; i++) {
        const h = hitsR[i];
        const nextH = hitsR[i + 1] ?? 4.0;
        const d = Math.max(0.4, nextH - h - 0.06);
        cGtrR.add(t0 + h, d, ch.power[0], 0.82);
        cGtrR.add(t0 + h, d, ch.power[1], 0.78);
        cGtrR.add(t0 + h, d, ch.power[2], 0.74);
      }
    } else if (isVerse) {
      // 主歌闷音切分 Chug（让出空间给人声和古筝）
      const chug = [0, 0.5, 1.5, 2.0, 2.5, 3.5];
      for (const h of chug) {
        cGtrL.add(t0 + h, 0.28, ch.power[0], 0.66);
        cGtrL.add(t0 + h, 0.28, ch.power[1], 0.58);
      }
      // 右声道点缀干净分解
      cGtrR.add(t0 + 0, 0.4, ch.triad[0], 0.62);
      cGtrR.add(t0 + 1.0, 0.4, ch.triad[2], 0.60);
      cGtrR.add(t0 + 2.0, 0.4, ch.triad[1], 0.62);
      cGtrR.add(t0 + 3.0, 0.4, ch.triad[2], 0.60);
    } else if (isPre) {
      // 导歌渐强推力
      const endBeat = stopBar ? 2.5 : 4.0;
      for (let h = 0; h < endBeat; h += 0.5) {
        const v = 0.68 + (h / 4) * 0.18;
        cGtrL.add(t0 + h, 0.42, ch.power[0], v);
        cGtrL.add(t0 + h, 0.42, ch.power[1], v * 0.9);
        cGtrR.add(t0 + h, 0.42, ch.power[0], v * 0.95);
        cGtrR.add(t0 + h, 0.42, ch.power[2], v * 0.85);
      }
    } else if (isBridge && bar >= 76) {
      // 桥段后半段电吉他渐入拉向转调高潮
      const vel = 0.62 + (bar - 76) * 0.08;
      if (bar === 79) {
        for (let h = 0; h < 4; h += 0.5) {
          cGtrL.add(t0 + h, 0.42, ch.power[0], 0.86);
          cGtrL.add(t0 + h, 0.42, ch.power[1], 0.82);
          cGtrR.add(t0 + h, 0.42, ch.power[0], 0.84);
          cGtrR.add(t0 + h, 0.42, ch.power[2], 0.78);
        }
      } else {
        cGtrL.add(t0, 3.8, ch.power[0], vel);
        cGtrL.add(t0, 3.8, ch.power[1], vel * 0.9);
        cGtrR.add(t0, 3.8, ch.power[0], vel);
        cGtrR.add(t0, 3.8, ch.power[2], vel * 0.85);
      }
    } else if (isOutroEnd && bar <= 106) {
      const dur = bar === 106 ? 6.0 : 3.6;
      cGtrL.add(t0, dur, ch.power[0], 0.82);
      cGtrL.add(t0, dur, ch.power[1], 0.78);
      cGtrR.add(t0, dur, ch.power[0], 0.80);
      cGtrR.add(t0, dur, ch.power[2], 0.74);
    }

    // ------------------------------------------------------------------------
    // E. 疾走拨片贝斯 (Picked Bass)：根音-八度-五度跑动，紧锁底鼓
    // ------------------------------------------------------------------------
    if (isIntroA && bar >= 2) {
      cBass.add(t0, 3.6, ch.bass, 0.76);
    } else if (isHighEnergy) {
      // 经典日系摇滚/术力口 8 分根音+八度疾走贝斯
      for (let i = 0; i < 8; i++) {
        const octUp = (i === 3 || i === 7) ? 12 : 0;
        const passNote = (i === 7 && bar < BARS - 1) ? Math.round((ch.bass + chords[bar + 1].bass) / 2) : ch.bass + octUp;
        cBass.add(t0 + i * 0.5, 0.44, passNote, i % 2 === 0 ? 0.88 : 0.76);
      }
    } else if (isVerse) {
      // 弹性跳跃贝斯（达拉崩吧律动）
      const pattern = [[0, 0.65, 0], [0.75, 0.5, 12], [1.5, 0.45, 7], [2.0, 0.65, 0], [2.75, 0.5, 12], [3.5, 0.45, 7]];
      for (const [h, d, semi] of pattern) {
        cBass.add(t0 + h, d, ch.bass + semi, h === 0 || h === 2 ? 0.86 : 0.74);
      }
    } else if (isPre) {
      const lim = stopBar ? 5 : 8;
      for (let i = 0; i < lim; i++) {
        cBass.add(t0 + i * 0.5, 0.44, ch.bass + (i % 4 === 3 ? 12 : 0), 0.82 + i * 0.015);
      }
    } else if (isBridge) {
      if (bar < 78) {
        cBass.add(t0, 1.85, ch.bass, 0.78);
        cBass.add(t0 + 2.0, 1.85, ch.bass + 7, 0.74);
      } else {
        for (let i = 0; i < 8; i++) cBass.add(t0 + i * 0.5, 0.44, ch.bass, 0.82 + i * 0.02);
      }
    } else if (isOutroEnd && bar <= 106) {
      cBass.add(t0, bar === 106 ? 6.5 : 3.8, ch.bass, 0.86);
    }

    // ------------------------------------------------------------------------
    // F. 摇滚双踩鼓组 (Rock Room Kit)
    // GM Drum Map: 36=Kick, 38=Snare, 42=Closed HH, 46=Open HH, 49=Crash, 51=Ride, 48/47/45/43=Toms
    // ------------------------------------------------------------------------
    const sectionStart = [4, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96, 100, 104, 106].includes(bar);
    const fillBar = [3, 7, 15, 23, 39, 47, 55, 63, 79, 87, 95, 103].includes(bar);

    if (sectionStart) {
      cDrums.add(t0, 1.0, 49, 0.90); // 段落爆发吊镲 Crash
    }

    if (isIntroA) {
      if (bar === 2) {
        // 蓄力通鼓滚奏进入
        cDrums.add(t0, 0.5, 36, 0.70);
        cDrums.add(t0 + 2.0, 0.5, 36, 0.74);
      } else if (bar === 3) {
        // 32 分/16 分军鼓+通鼓爆发加花导入全乐队！
        for (let i = 0; i < 8; i++) cDrums.add(t0 + i * 0.25, 0.2, 38, 0.58 + i * 0.04);
        cDrums.add(t0 + 2.0, 0.25, 48, 0.84);
        cDrums.add(t0 + 2.5, 0.25, 47, 0.86);
        cDrums.add(t0 + 3.0, 0.25, 45, 0.88);
        cDrums.add(t0 + 3.5, 0.25, 43, 0.92);
        cDrums.add(t0 + 3.75, 0.25, 36, 0.90);
      }
    } else if (stopBar) {
      // 第 31 & 71 小节：前两拍强击 + 第 3-4 拍经典术力口军鼓加速切入副歌！
      cDrums.add(t0, 0.5, 36, 0.92);
      cDrums.add(t0, 0.5, 49, 0.85);
      cDrums.add(t0 + 1.0, 0.5, 38, 0.90);
      cDrums.add(t0 + 2.0, 0.5, 36, 0.92);
      cDrums.add(t0 + 2.5, 0.25, 38, 0.82);
      cDrums.add(t0 + 2.75, 0.25, 38, 0.84);
      cDrums.add(t0 + 3.0, 0.25, 38, 0.88);
      cDrums.add(t0 + 3.25, 0.25, 48, 0.88);
      cDrums.add(t0 + 3.5, 0.25, 45, 0.92);
      cDrums.add(t0 + 3.75, 0.25, 38, 0.95);
    } else if (isHighEnergy) {
      // 高能东方×摇滚疾走双踩鼓型！
      const cymbal = isFinalChorus ? 49 : (isChorus || isOutroRock) ? 46 : 51;
      for (let i = 0; i < 8; i++) {
        // 副歌/尾声开镲/叮叮镲八分狂飙
        if (i === 0 && sectionStart) continue;
        cDrums.add(t0 + i * 0.5, 0.35, (isFinalChorus && i % 2 === 1) ? 46 : cymbal, i % 2 === 0 ? 0.72 : 0.58);
      }
      // 军鼓 2, 4 拍强击
      cDrums.add(t0 + 1.0, 0.3, 38, 0.94);
      cDrums.add(t0 + 3.0, 0.3, 38, 0.96);
      // 底鼓：升调终章副歌 & 间奏加入东方疾走双踩！
      if (isFinalChorus || isInterlude) {
        const kicks = [0, 0.25, 0.5, 1.5, 2.0, 2.25, 2.5, 3.5];
        for (const k of kicks) cDrums.add(t0 + k, 0.22, 36, (k === 0 || k === 2.0) ? 0.94 : 0.80);
      } else {
        const kicks = [0, 0.75, 1.5, 2.0, 2.5, 3.5];
        for (const k of kicks) cDrums.add(t0 + k, 0.25, 36, (k === 0 || k === 2.0) ? 0.92 : 0.82);
      }
      if (fillBar) {
        cDrums.add(t0 + 2.5, 0.25, 38, 0.86);
        cDrums.add(t0 + 3.0, 0.25, 48, 0.86);
        cDrums.add(t0 + 3.25, 0.25, 47, 0.88);
        cDrums.add(t0 + 3.5, 0.25, 45, 0.90);
        cDrums.add(t0 + 3.75, 0.25, 38, 0.94);
      }
    } else if (isVerse) {
      // 主歌轻快蹦跳摇滚鼓（紧闭踩镲 + 反拍微开镲）
      for (let i = 0; i < 8; i++) {
        cDrums.add(t0 + i * 0.5, 0.25, i === 7 ? 46 : 42, i % 2 === 0 ? 0.68 : 0.50);
      }
      cDrums.add(t0 + 0, 0.3, 36, 0.88);
      cDrums.add(t0 + 1.5, 0.3, 36, 0.76);
      cDrums.add(t0 + 2.0, 0.3, 36, 0.86);
      cDrums.add(t0 + 1.0, 0.3, 38, 0.88);
      cDrums.add(t0 + 3.0, 0.3, 38, 0.90);
      if (fillBar) {
        cDrums.add(t0 + 3.25, 0.25, 38, 0.82);
        cDrums.add(t0 + 3.5, 0.25, 47, 0.84);
        cDrums.add(t0 + 3.75, 0.25, 45, 0.88);
      }
    } else if (isPre) {
      // 导歌四分通鼓/底鼓推进
      for (let i = 0; i < 4; i++) {
        cDrums.add(t0 + i, 0.3, 36, 0.88);
        cDrums.add(t0 + i + 0.5, 0.25, 46, 0.62);
      }
      cDrums.add(t0 + 1.0, 0.3, 38, 0.90);
      cDrums.add(t0 + 3.0, 0.3, 38, 0.92);
    } else if (isBridge) {
      if (bar < 76) {
        // 半速抒情鼓（3 拍大军鼓）
        cDrums.add(t0, 0.4, 36, 0.82);
        cDrums.add(t0 + 2.0, 0.4, 38, 0.84);
        for (let i = 0; i < 4; i++) cDrums.add(t0 + i, 0.3, 51, 0.54);
      } else if (bar < 79) {
        // 情绪抬升
        cDrums.add(t0, 0.3, 36, 0.86);
        cDrums.add(t0 + 1.5, 0.3, 36, 0.80);
        cDrums.add(t0 + 2.0, 0.3, 38, 0.90);
        for (let i = 0; i < 8; i++) cDrums.add(t0 + i * 0.5, 0.25, 51, 0.62);
      } else {
        // 第 79 小节：16 分军鼓渐强炸进升调终章副歌！！
        for (let i = 0; i < 16; i++) {
          cDrums.add(t0 + i * 0.25, 0.2, i >= 12 ? 38 : (i % 2 === 0 ? 38 : 45), 0.56 + i * 0.026);
          if (i % 4 === 0) cDrums.add(t0 + i * 0.25, 0.25, 36, 0.86);
        }
      }
    } else if (isOutroEnd) {
      if (bar === 104 || bar === 105) {
        cDrums.add(t0, 0.5, 36, 0.92);
        cDrums.add(t0 + 2.0, 0.5, 38, 0.92);
        cDrums.add(t0 + 2.0, 0.8, 49, 0.78);
      } else if (bar === 106) {
        cDrums.add(t0, 0.6, 36, 0.96);
        cDrums.add(t0, 1.5, 49, 0.96);
      }
    }
  }

  // 把音符写回每条轨道的唯一主 Pattern & Clip
  const pairs = [
    [vocalLead, cLead.notes, '主唱 · 千灯破晓录'],
    [vocalHarm, cHarm.notes, '和声 · 副歌叠唱'],
    [trZunpet, cZun.notes, '东方 ZUN号 · 幻想铜管'],
    [trKoto, cKoto.notes, '国风古筝 · 疾走弹拨'],
    [trFlute, cFlute.notes, '竹笛 · 苍岚吹奏'],
    [trGtrL, cGtrL.notes, '失真吉他 · 左'],
    [trGtrR, cGtrR.notes, '过载吉他 · 右'],
    [trPiano, cPiano.notes, '巴洛克钢琴'],
    [trStrings, cStrings.notes, '交响弦乐'],
    [trBass, cBass.notes, '疾走拨片贝斯'],
    [trDrums, cDrums.notes, '摇滚双踩鼓组']
  ];
  for (const [track, notes, patName] of pairs) {
    notes.sort((a, b2) => a.start - b2.start || a.pitch - b2.pitch);
    track.patterns[0].name = patName;
    track.patterns[0].length = TOTAL_BEATS;
    track.patterns[0].notes = notes;
    track.clips[0].start = 0;
    track.clips[0].length = TOTAL_BEATS;
  }

  const project = {
    format: 'museline',
    version: FORMAT_VERSION,
    name: DEMO_CN_PROJECT_NAME,
    bpm: BPM,
    bars: BARS,
    meter: [4, 4],
    masterGain: 0.84,
    soundfont: true,
    root: 2,
    scale: 'minor',
    reverb: {
      model: 'plate',
      size: 'medium',
      seconds: 2.0,
      decay: 2.6,
      damping: 0.45,
      predelay: 0.022,
      width: 0.86,
      level: 0.62
    },
    markers: [
      { bar: 0, name: '引子 · 千灯初燃', color: '#e6b88a' },
      { bar: 4, name: '东方ZUN号开篇', color: '#f2b84b' },
      { bar: 8, name: '主歌A · 长安夜行', color: '#78b8d6' },
      { bar: 24, name: '导歌A · 破云欲出', color: '#a89fd1' },
      { bar: 32, name: '副歌1 · 千灯破晓', color: '#f0749c' },
      { bar: 48, name: '东方ZUN号间奏', color: '#f2b84b' },
      { bar: 56, name: '主歌B · 剑指蓬莱', color: '#78b8d6' },
      { bar: 64, name: '导歌B · 勾指为誓', color: '#a89fd1' },
      { bar: 72, name: '桥段 · 星河誓约', color: '#8fd4b8' },
      { bar: 80, name: '升调终章副歌 (+2st)', color: '#ff6f9c' },
      { bar: 96, name: '尾声 · 幻夜长明', color: '#e6b88a' }
    ],
    tracks: pairs.map(([t]) => t)
  };

  return validateProject(normalizeProject(project));
}

// 直接运行时生成 app/src/demo-song-cn.mjs 与 app/assets/demos/QianDengPoXiaoLu-Teto-ZUN-CN.teamo
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const proj = buildDemoSongCn();
  const totalNotes = proj.tracks.reduce((sum, t) => sum + t.patterns[0].notes.length, 0);
  const vocalNotes = proj.tracks[0].patterns[0].notes;
  const uniqueHanzi = [...new Set(vocalNotes.map((n) => n.lyric).filter(Boolean))];

  const rawJson = JSON.stringify(proj);
  const modSource = `// 内置示例曲 2：《千灯破晓录 · 九重幻夜》
// 原创黄金年代中文术力口 × 东方 Project ZUN号疾走摇滚（由 scripts/build-demo-song-cn.mjs 生成）
// 切勿手动编辑压缩 JSON，请修改 scripts/build-demo-song-cn.mjs 后重新生成。

export const DEMO_CN_VOCAL_ID = ${JSON.stringify(DEMO_CN_VOCAL_ID)};

export const DEMO_CN_META = Object.freeze(${JSON.stringify({
  name: proj.name,
  bars: proj.bars,
  bpm: proj.bpm,
  tracks: proj.tracks.length,
  notes: totalNotes,
  vocalNotes: vocalNotes.length,
  durationSeconds: Math.round((proj.bars * 4 * 60) / proj.bpm)
}, null, 2)});

const RAW = ${JSON.stringify(rawJson)};

let cache = null;

export function demoSongCn() {
  if (!cache) cache = JSON.parse(RAW);
  return structuredClone(cache);
}
`;

  const outMod = path.join(root, 'src', 'demo-song-cn.mjs');
  const outTeamo = path.join(root, 'assets', 'demos', `${DEMO_CN_FILE_BASE}.teamo`);
  fs.mkdirSync(path.dirname(outTeamo), { recursive: true });
  fs.writeFileSync(outMod, modSource, 'utf8');
  fs.writeFileSync(outTeamo, JSON.stringify(proj, null, 2), 'utf8');

  console.log(JSON.stringify({
    ok: true,
    name: proj.name,
    bars: proj.bars,
    bpm: proj.bpm,
    durationSec: Math.round((proj.bars * 4 * 60) / proj.bpm),
    tracks: proj.tracks.length,
    totalNotes,
    vocalLeadNotes: vocalNotes.length,
    uniqueHanziCount: uniqueHanzi.length,
    uniqueHanzi: uniqueHanzi.join(''),
    outMod: path.relative(root, outMod),
    outTeamo: path.relative(root, outTeamo),
    teamoBytes: fs.statSync(outTeamo).size
  }, null, 2));
}
