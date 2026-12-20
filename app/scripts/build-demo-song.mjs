// 由 assets/demo/alice-maestra.mid 生成内置示例曲（src/demo-song.mjs）。
// 只做一次，生成结果随仓库走；运行时不解析 MIDI，也不依赖网络。
import fs from 'node:fs/promises';
import { importMidi } from '../src/midi.mjs';
import { validateProject } from '../src/model.mjs';
import { addAliceVocal } from '../src/demo-vocal.mjs';

const SOURCE = 'assets/demo/alice-maestra.mid';
const bytes = await fs.readFile(SOURCE);
const project = importMidi(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), 'Alice Maestra');

const PLAN = [
  { match: 0, name: '贝斯', voice: '指弹贝斯', kind: 'bass', program: 33, color: '#c9a668', gain: 0.82 },
  { match: 1, name: '羽管键琴 A', voice: '尼龙弦吉他', kind: 'keys', program: 24, color: '#d8b26a', gain: 0.62 },
  { match: 2, name: '羽管键琴 B', voice: '尼龙弦吉他', kind: 'keys', program: 24, color: '#c2a45f', gain: 0.56 },
  { match: 3, name: '钢琴 A', voice: '大钢琴', kind: 'keys', program: 0, color: '#e2c48d', gain: 0.7 },
  { match: 4, name: '钢琴 B', voice: '大钢琴', kind: 'keys', program: 0, color: '#d5b681', gain: 0.6 },
  { match: 5, name: '方波主音', voice: '方波主音', kind: 'keys', program: 80, color: '#e8b06a', gain: 0.55 },
  { match: 6, name: '弦乐铺底', voice: '弦乐', kind: 'pad', program: 48, color: '#b9a06a', gain: 0.52 },
  { match: 7, name: '反向镲', voice: '标准鼓组', kind: 'drums', program: 0, bank: 128, color: '#a89060', gain: 0.5 },
  { match: 8, name: '鼓组', voice: '标准鼓组', kind: 'drums', program: 0, bank: 128, color: '#b59763', gain: 0.78 }
];

project.name = 'Alice Maestra · 爱丽丝的魔法';
project.tracks.forEach((track, index) => {
  const plan = PLAN[index];
  if (!plan) return;
  track.name = plan.name;
  track.instrument = plan.kind;
  track.color = plan.color;
  track.gain = plan.gain;
  track.pan = 0;
  track.mute = false;
  track.solo = false;
  track.locked = false;
  track.voice = {
    instrumentId: null,
    bank: plan.bank ?? 0,
    program: plan.program,
    name: plan.voice || plan.name,
    libraryId: 'core'
  };
  track.mix = { ...(track.mix || {}), send: plan.kind === 'pad' ? 0.22 : 0.06 };
  for (const pattern of track.patterns) pattern.name = 'Pattern A';
});

const valid = validateProject(project);
const arranged = validateProject(addAliceVocal(structuredClone(valid)));
const notes = arranged.tracks.reduce((sum, track) => sum + track.patterns.reduce((count, pattern) => count + pattern.notes.length, 0), 0);
const json = JSON.stringify(valid);
const source = `// 内置示例曲：ZUN「Alice Maestra」的 SC-88 Pro 版 MIDI 导入结果。
// 由 scripts/build-demo-song.mjs 从 assets/demo/alice-maestra.mid 生成，请勿手改。
// 音乐版权归原作者；这里只作为本地演示工程的初始内容。
import { addAliceVocal } from './demo-vocal.mjs';

const RAW = ${JSON.stringify(json)};
let cache = null;

export function demoSong() {
  if (!cache) cache = addAliceVocal(JSON.parse(RAW));
  return typeof structuredClone === 'function' ? structuredClone(cache) : JSON.parse(RAW);
}

export const DEMO_SONG_META = ${JSON.stringify({ bars: valid.bars, bpm: valid.bpm, tracks: arranged.tracks.length, notes }, null, 1)};
`;
await fs.writeFile('src/demo-song.mjs', source);
console.log(JSON.stringify({ bars: valid.bars, bpm: valid.bpm, tracks: arranged.tracks.length, notes, bytes: source.length }));
