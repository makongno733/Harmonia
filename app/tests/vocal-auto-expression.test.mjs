import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyAutoVocalExpression, normalizeVocalStyle } from '../src/vocal/pitch.mjs';
import { validateProject } from '../src/model.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

test('自动颤音：短音纯净、长音自然绽放且带 vibCurve', () => {
  const notes = [
    { start: 0, duration: 0.25, pitch: 64, velocity: 0.7 },
    { start: 0.3, duration: 1.5, pitch: 72, velocity: 0.9 }
  ];
  const out = applyAutoVocalExpression(notes, normalizeVocalStyle());
  assert.ok(out[0].vib < 0.2, '短音颤音应极弱以保持音准');
  assert.ok(out[1].vib >= 1.0, '长音应自然增强颤音');
  assert.ok(Array.isArray(out[1].vibCurve) && out[1].vibCurve.length >= 4, '长音应生成平滑颤音曲线');
});

test('自动呼气：乐句起头与长尾气口自动添加呼吸感', () => {
  const notes = [
    { start: 0.0, duration: 0.4, pitch: 64, velocity: 0.7 },
    { start: 0.42, duration: 0.4, pitch: 65, velocity: 0.75 },
    { start: 0.84, duration: 1.0, pitch: 67, velocity: 0.72 },
    { start: 3.0, duration: 0.8, pitch: 69, velocity: 0.8 }
  ];
  const out = applyAutoVocalExpression(notes, normalizeVocalStyle());
  assert.ok(out[0].breath >= 0.22, '乐句首个音符应自动带入起音呼气');
  assert.ok(out[2].breath >= 0.20, '休止前的长音尾音应自动呼气');
  assert.ok(out[3].breath >= 0.22, '休止后新乐句起头应自动呼气');
});

test('自动开阔度：高音强音更开阔明亮，低音轻音更柔和', () => {
  const notes = [
    { start: 0, duration: 0.6, pitch: 52, velocity: 0.4 },
    { start: 1, duration: 0.6, pitch: 74, velocity: 0.95 }
  ];
  const out = applyAutoVocalExpression(notes, normalizeVocalStyle());
  assert.ok(out[1].open > out[0].open + 0.25, '高音强音的开阔度应显著高于低音轻音');
});

test('手动指定表情参数不会被自动模式覆盖', () => {
  const notes = [{ start: 0, duration: 1.4, pitch: 72, velocity: 0.9, vib: 0, breath: 0, open: 0.3 }];
  const out = applyAutoVocalExpression(notes, normalizeVocalStyle());
  assert.equal(out[0].vib, 0);
  assert.equal(out[0].breath, 0);
  assert.equal(out[0].open, 0.3);
});

test('语音测试.teamo 工程文件结构合法且包含歌姬轨', () => {
  const file = path.join(APP_ROOT, 'test', '语音测试.teamo');
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const valid = validateProject(raw);
  const vocal = valid.tracks.find((t) => t.kind === 'vocal');
  assert.ok(vocal, '缺少歌姬轨');
  assert.equal(vocal.vocal.style.autoVibrato, true);
  assert.equal(vocal.vocal.style.autoBreath, true);
  assert.equal(vocal.vocal.style.autoOpen, true);
  assert.ok(vocal.patterns[0].notes.length >= 16);
});
