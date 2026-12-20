// 表情与控制器：CC64 延音、CC11 表情、弯音曲线。
//
// 数据存在 Pattern 上（拍为单位）：pattern.cc = { "64": [{beat,value}] }，
// pattern.pitchBend = [{beat, value}]（-1..1，对应标准 MIDI ±2 半音）。
// 这里把 Pattern 数据展开到工程时间轴，供播放与导出共用同一份曲线。

export const SUSTAIN_CC = 64;
export const EXPRESSION_CC = 11;
export const MODULATION_CC = 1;
export const BEND_RANGE_SEMITONES = 2;

export const CONTROLLER_LANES = Object.freeze([
  { id: 'velocity', name: '力度', en: 'Velocity', min: 0, max: 127, step: 1 },
  { id: 'pitchBend', name: '弯音', en: 'Pitch Bend', min: -1, max: 1, step: 0.01 },
  { id: 'cc64', name: '延音踏板', en: 'CC64 Sustain', min: 0, max: 127, step: 1, cc: SUSTAIN_CC },
  { id: 'cc11', name: '表情', en: 'CC11 Expression', min: 0, max: 127, step: 1, cc: EXPRESSION_CC },
  { id: 'cc1', name: '调制', en: 'CC1 Modulation', min: 0, max: 127, step: 1, cc: MODULATION_CC }
]);

/** 把某个 Pattern 的 CC 曲线按片段重复展开到工程拍。 */
export function expandControl(project, track, ccNumber) {
  const points = [];
  for (const clip of track.clips) {
    const pattern = track.patterns.find((item) => item.id === clip.patternId);
    const lane = pattern?.cc?.[String(ccNumber)] || [];
    if (!lane.length) continue;
    for (let offset = 0; offset < clip.length - 1e-6; offset += pattern.length) {
      for (const point of lane) {
        const beat = clip.start + offset + point.beat;
        if (beat > clip.start + clip.length) continue;
        points.push({ beat, value: point.value });
      }
    }
  }
  return points.sort((a, b) => a.beat - b.beat);
}

export function expandPitchBend(project, track) {
  const points = [];
  for (const clip of track.clips) {
    const pattern = track.patterns.find((item) => item.id === clip.patternId);
    const lane = pattern?.pitchBend || [];
    if (!lane.length) continue;
    for (let offset = 0; offset < clip.length - 1e-6; offset += pattern.length) {
      for (const point of lane) {
        const beat = clip.start + offset + point.beat;
        if (beat > clip.start + clip.length) continue;
        points.push({ beat, value: point.value });
      }
    }
  }
  return points.sort((a, b) => a.beat - b.beat);
}

/** 曲线在某拍的取值（线性插值，端点外取端点值；没有点时返回 fallback）。 */
export function valueAt(points, beat, fallback = null) {
  if (!points?.length) return fallback;
  if (beat <= points[0].beat) return points[0].value;
  const last = points[points.length - 1];
  if (beat >= last.beat) return last.value;
  for (let i = 1; i < points.length; i++) {
    if (beat <= points[i].beat) {
      const previous = points[i - 1];
      const span = points[i].beat - previous.beat;
      if (span <= 0) return points[i].value;
      return previous.value + (points[i].value - previous.value) * ((beat - previous.beat) / span);
    }
  }
  return last.value;
}

/** CC64 生效时把音符延长到踏板抬起（或音符原本就结束在抬起之后）。 */
export function sustainEnd(points, startBeat, endBeat, projectBeats) {
  if (!points?.length) return endBeat;
  const pedalAtEnd = valueAt(points, endBeat, 0);
  if (pedalAtEnd < 64) return endBeat;
  const release = points.find((point) => point.beat > endBeat && point.value < 64);
  const limit = release ? release.beat : (projectBeats ?? endBeat);
  return Math.max(endBeat, limit);
}

/** 生成一个音符的表情数据：延音后的时值、弯音曲线、表情曲线（均相对音符起点，拍为单位）。 */
export function decorateEvent(event, controls, projectBeats) {
  const endBeat = sustainEnd(controls.cc64, event.start, event.start + event.duration, projectBeats);
  const bend = [];
  const expression = [];
  for (const point of controls.bend || []) {
    if (point.beat < event.start - 1e-6 || point.beat > endBeat + 1e-6) continue;
    bend.push({ offset: point.beat - event.start, value: point.value });
  }
  for (const point of controls.cc11 || []) {
    if (point.beat < event.start - 1e-6 || point.beat > endBeat + 1e-6) continue;
    expression.push({ offset: point.beat - event.start, value: point.value / 127 });
  }
  const startBend = valueAt(controls.bend, event.start, 0);
  const startExpression = valueAt(controls.cc11, event.start, 127) / 127;
  return {
    duration: Math.max(0.015, endBeat - event.start),
    bendStart: startBend,
    bendPoints: [{ offset: 0, value: startBend }, ...bend],
    expressionStart: startExpression,
    expressionPoints: [{ offset: 0, value: startExpression }, ...expression]
  };
}

/** 给整条轨道的控制曲线打包，避免每个音符重复展开。 */
export function buildTrackControls(project, track) {
  return {
    cc64: expandControl(project, track, SUSTAIN_CC),
    cc11: expandControl(project, track, EXPRESSION_CC),
    cc1: expandControl(project, track, MODULATION_CC),
    bend: expandPitchBend(project, track)
  };
}
