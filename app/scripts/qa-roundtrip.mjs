// 工程保存/重开/恢复的闭环验收：使用与主进程完全相同的校验与原子写入逻辑。
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { validateProject, normalizeProject, demoProject, createSamplerTrack } from '../src/model.mjs';
import { defaultSynth } from '../src/synth.mjs';

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kithara-qa-'));
const file = path.join(dir, 'qa.museline');
const recovery = path.join(dir, 'recovery.json');

// 与主进程 atomicWrite 相同：写 .tmp 再 rename
async function atomicWrite(target, data) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target + '.tmp', data);
  await fs.rename(target + '.tmp', target);
}

function buildProject() {
  const project = demoProject();
  project.name = 'QA 闭环';
  // 合成器轨（真实 defaultSynth）
  project.tracks.push({
    id: 'tsynth', name: '合成器', instrument: 'keys', kind: 'midi', color: '#c9a668',
    gain: 0.8, pan: -0.3, mute: false, solo: false, locked: false,
    voice: { instrumentId: null, bank: 0, program: 0, name: '拨弦', libraryId: 'core' },
    synth: defaultSynth('pluck'),
    patterns: [{ id: 'psyn', name: 'A', length: 8, notes: [{ id: 'sn1', pitch: 69, start: 0, duration: 2, velocity: 0.9 }] }],
    clips: [{ id: 'csyn', patternId: 'psyn', start: 0, length: 8 }]
  });
  // 用户音色库轨
  project.tracks[0].voice = { instrumentId: null, bank: 0, program: 48, name: '用户弦乐', libraryId: 'abc12345' };
  // 采样轨 + 自动化 + 表情
  const sampler = createSamplerTrack('采样', { mode: 'slice', sampleId: 'abc123def456', slices: [{ id: 's1', start: 0, end: 0.4 }], baseNote: 60 });
  project.tracks.push(sampler);
  project.tracks[1].automation = { volume: [{ beat: 0, value: 0.4 }, { beat: 8, value: 1 }] };
  project.tracks[2].patterns[0].cc = { '64': [{ beat: 0, value: 127 }, { beat: 4, value: 0 }] };
  project.tracks[2].patterns[0].pitchBend = [{ beat: 0, value: 0 }, { beat: 2, value: 0.5 }];
  return validateProject(normalizeProject(project));
}

const original = buildProject();
await atomicWrite(file, JSON.stringify(original, null, 2));

// 重开：走与主进程相同的读取 + 校验
const reopened = validateProject(JSON.parse(await fs.readFile(file, 'utf8')));
const synth = reopened.tracks.find((track) => track.id === 'tsynth');
const sampler = reopened.tracks.find((track) => track.kind === 'sampler');
const checks = {
  '合成器设计保留': synth?.synth?.schema === 'kithara.synth' && synth.synth.cables.length === 4,
  '合成器名称保留': synth?.synth?.name === defaultSynth('pluck').name,
  '用户音色库 libraryId 保留': reopened.tracks[0].voice.libraryId === 'abc12345' && reopened.tracks[0].voice.program === 48,
  '采样切片保留': sampler?.sampler.slices.length === 1 && sampler.sampler.sampleId === 'abc123def456',
  '自动化保留': reopened.tracks[1].automation.volume[1].value === 1,
  'CC 与弯音保留': reopened.tracks[2].patterns[0].cc['64'][0].value === 127 && Math.abs(reopened.tracks[2].patterns[0].pitchBend[1].value - 0.5) < 1e-9,
  '整体深比较一致': JSON.stringify(reopened) === JSON.stringify(original)
};

// 恢复副本：写入后按主进程逻辑校验读取
await atomicWrite(recovery, JSON.stringify({ project: original, path: file, savedAt: Date.now() }));
const restored = JSON.parse(await fs.readFile(recovery, 'utf8'));
validateProject(restored.project);

// 旧工程兼容：去掉 voice / synth 后仍应能打开
const legacy = JSON.parse(JSON.stringify(original));
for (const track of legacy.tracks) { delete track.voice; delete track.synth; delete track.automation; }
for (const track of legacy.tracks) for (const pattern of track.patterns) { delete pattern.cc; delete pattern.pitchBend; }
const migrated = validateProject(normalizeProject(legacy));

// 损坏文件必须被拒绝，而不是静默加载
let corruptRejected = false;
try { validateProject({ format: 'museline', version: 1, id: 'x', name: 'bad' }); } catch { corruptRejected = true; }

checks['恢复副本可校验'] = Boolean(restored.project?.tracks?.length);
checks['旧工程可迁移打开'] = migrated.tracks.length === original.tracks.length && migrated.tracks[0].voice.libraryId === 'core';
checks['损坏工程被拒绝'] = corruptRejected;

const failed = Object.entries(checks).filter(([, ok]) => !ok);
console.log('===RESULT===');
console.log(JSON.stringify({ ok: failed.length === 0, checks, failed: failed.map(([name]) => name), dir }, null, 1));
await fs.rm(dir, { recursive: true, force: true });
process.exit(failed.length === 0 ? 0 : 1);
