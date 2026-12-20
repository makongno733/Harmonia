// 混音参数与工程校验的自动测试（不依赖 Web Audio）。
import test from 'node:test';
import assert from 'node:assert';
import { DEFAULT_TRACK_MIX, normalizeMix, clampMixValue, MIX_LIMITS } from '../src/mix.mjs';
import { demoProject, validateProject } from '../src/model.mjs';

test('混音参数缺省与越界都会被整理成有效值', () => {
  const empty = normalizeMix(undefined);
  for (const [key, value] of Object.entries(DEFAULT_TRACK_MIX)) assert.equal(empty[key], value);
  assert.deepEqual(empty.eq, []);
  assert.equal(empty.bypassEq, false);
  // 旧三段 EQ 会迁移成参数频段，并被夹到 ±24 dB
  const legacyHigh = normalizeMix({ highGain: 99 });
  assert.equal(legacyHigh.eq.length, 1);
  assert.equal(legacyHigh.eq[0].gain, 24);
  assert.equal(legacyHigh.eq[0].type, 'highshelf');
  assert.equal(normalizeMix({ compMakeup: 99 }).compMakeup, MIX_LIMITS.compMakeup[1]);
  assert.equal(normalizeMix({ compAttack: 0 }).compAttack, MIX_LIMITS.compAttack[0]);
  assert.equal(normalizeMix({ send: Number.NaN }).send, DEFAULT_TRACK_MIX.send);
  assert.equal(normalizeMix({ compRatio: 0 }).compRatio, 1);
});

test('工程可以保存每轨混音参数并通过校验', () => {
  const project = demoProject();
  project.tracks[0].mix = { lowGain: 3, midGain: -2, highGain: 4.5, compThreshold: -22, compRatio: 4, send: 0.3 };
  project.masterGain = 0.9;
  const validated = validateProject(project);
  assert.equal(validated.tracks[0].mix.highGain, 4.5);
  assert.equal(validated.masterGain, 0.9);
});

test('越界的混音参数与总线音量会被拒绝', () => {
  const project = demoProject();
  project.tracks[0].mix = { compThreshold: 12 };
  assert.throws(() => validateProject(project), /超出范围/);
  const second = demoProject();
  second.masterGain = 4;
  assert.throws(() => validateProject(second), /总线音量无效/);
  const third = demoProject();
  third.tracks[0].mix = { lowGain: 0, midGain: 0, highGain: 0, compThreshold: 0, compRatio: 0, send: 0 };
  assert.throws(() => validateProject(third), /超出范围/);
});

test('clampMixValue 未知键回退默认值', () => {
  assert.equal(clampMixValue('unknown', 5), DEFAULT_TRACK_MIX.unknown ?? undefined);
});

test('音频轨片段需要合法 assetId 与淡入淡出范围', async () => {
  const { demoProject: demo, createAudioTrack, audioClip, validateProject: validate } = await import('../src/model.mjs');
  const project = demo();
  const track = createAudioTrack('音频', 16);
  track.clips.push(audioClip({ assetId: 'abc12345', start: 0, length: 4, sourceOffset: 0.5, fadeIn: 0.2, fadeOut: 0.3 }));
  project.tracks.push(track);
  const validated = validate(project);
  assert.equal(validated.tracks[4].clips[0].sourceOffset, 0.5);
  assert.equal(validated.tracks[4].clips[0].fadeIn, 0.2);

  const bad = demo();
  const badTrack = createAudioTrack('音频', 16);
  // 直接构造越界对象：audioClip 会把参数夹到合法范围
  badTrack.clips.push({ id: 'badclip', assetId: 'abc12345', start: 0, length: 4, sourceOffset: 0, fadeIn: 99, fadeOut: 0 });
  bad.tracks.push(badTrack);
  assert.throws(() => validate(bad), /淡入淡出|无效/);

  const noAsset = demo();
  const noAssetTrack = createAudioTrack('音频', 16);
  noAssetTrack.clips.push({ id: 'clipx', start: 0, length: 4, sourceOffset: 0, fadeIn: 0, fadeOut: 0 });
  noAsset.tracks.push(noAssetTrack);
  assert.throws(() => validate(noAsset), /素材标识/);
});

test('自动化取值线性插值并有端点保护', async () => {
  const { automationValueAt, sortAutomation } = await import('../src/model.mjs');
  const points = [{ beat: 0, value: 0.2 }, { beat: 4, value: 1 }];
  assert.equal(automationValueAt(points, -1), 0.2);
  assert.equal(automationValueAt(points, 0), 0.2);
  assert.ok(Math.abs(automationValueAt(points, 2) - 0.6) < 1e-9);
  assert.equal(automationValueAt(points, 4), 1);
  assert.equal(automationValueAt(points, 99), 1);
  assert.equal(automationValueAt([], 1), null);
  assert.deepEqual(sortAutomation([{ beat: 4, value: 1 }, { beat: 0, value: 0 }]).map((p) => p.beat), [0, 4]);
});

test('自动化校验：范围、顺序与未知参数', async () => {
  const { demoProject: demo, validateProject: validate, AUTOMATION_MAX_POINTS } = await import('../src/model.mjs');
  const project = demo();
  project.tracks[0].automation = { volume: [{ beat: 0, value: 0.2 }, { beat: 8, value: 1 }] };
  validate(project);

  const reversed = demo();
  reversed.tracks[0].automation = { volume: [{ beat: 4, value: 0.5 }, { beat: 2, value: 0.5 }] };
  assert.throws(() => validate(reversed), /按时间排序/);

  const outOfRange = demo();
  outOfRange.tracks[0].automation = { pan: [{ beat: 0, value: 5 }] };
  assert.throws(() => validate(outOfRange), /超出范围/);

  const unknown = demo();
  unknown.tracks[0].automation = { tone: [{ beat: 0, value: 1 }] };
  assert.throws(() => validate(unknown), /自动化参数无效/);

  const tooMany = demo();
  tooMany.tracks[0].automation = { volume: Array.from({ length: AUTOMATION_MAX_POINTS + 1 }, (_, i) => ({ beat: i, value: 0.5 })) };
  assert.throws(() => validate(tooMany), /控制点过多/);
});
