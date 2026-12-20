// 表情与控制器逻辑测试。
import test from 'node:test';
import assert from 'node:assert';
import { valueAt, expandControl, expandPitchBend, sustainEnd, decorateEvent, buildTrackControls, CONTROLLER_LANES } from '../src/expression.mjs';

const project = {
  bpm: 120, bars: 4,
  tracks: [{
    id: 't1', kind: 'midi',
    patterns: [{ id: 'p1', length: 4, notes: [], cc: { '64': [{ beat: 0, value: 127 }, { beat: 3, value: 0 }], '11': [{ beat: 0, value: 64 }] }, pitchBend: [{ beat: 0, value: 0 }, { beat: 2, value: 1 }] }],
    clips: [{ id: 'c1', patternId: 'p1', start: 0, length: 8 }]
  }]
};

test('曲线取值：插值、端点外钳制、空曲线回退', () => {
  const points = [{ beat: 0, value: 0 }, { beat: 2, value: 100 }];
  assert.equal(valueAt(points, -1), 0);
  assert.equal(valueAt(points, 1), 50);
  assert.equal(valueAt(points, 5), 100);
  assert.equal(valueAt([], 3, 7), 7);
});

test('控制器随片段重复展开', () => {
  const track = project.tracks[0];
  const cc64 = expandControl(project, track, 64);
  // 片段长 8 拍、Pattern 长 4 拍 → 重复 2 次
  assert.deepEqual(cc64.map((point) => point.beat), [0, 3, 4, 7]);
  const bend = expandPitchBend(project, track);
  assert.deepEqual(bend.map((point) => point.beat), [0, 2, 4, 6]);
});

test('延音踏板把音符延长到抬起', () => {
  const points = [{ beat: 0, value: 127 }, { beat: 3, value: 0 }];
  assert.equal(sustainEnd(points, 0, 1, 8), 3);
  assert.equal(sustainEnd(points, 0, 4, 8), 4, '音符已经在抬起之后就不再延长');
  assert.equal(sustainEnd([], 0, 1, 8), 1);
  // 一直踩着不放：延长到工程结束
  assert.equal(sustainEnd([{ beat: 0, value: 127 }], 0, 1, 8), 8);
});

test('decorateEvent 给出相对偏移的弯音与表情曲线', () => {
  const controls = buildTrackControls(project, project.tracks[0]);
  const event = { trackId: 't1', start: 0.5, duration: 1, pitch: 60 };
  const decorated = decorateEvent(event, controls, 8);
  assert.ok(decorated.duration >= event.duration);
  assert.equal(decorated.bendPoints[0].offset, 0);
  assert.ok(decorated.bendPoints.every((point) => point.offset >= -1e-9));
  assert.ok(decorated.expressionPoints[0].value > 0 && decorated.expressionPoints[0].value <= 1);
  // 弯音在第 0.5 拍处已从 0 插值到 0.25
  assert.ok(Math.abs(decorated.bendStart - 0.25) < 1e-9);
});

test('通道定义覆盖力度、弯音、踏板、表情与调制', () => {
  const ids = CONTROLLER_LANES.map((lane) => lane.id);
  assert.deepEqual(ids, ['velocity', 'pitchBend', 'cc64', 'cc11', 'cc1']);
});
