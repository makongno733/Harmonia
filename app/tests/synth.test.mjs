import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { defaultSynth, validateSynth, importSynth, synthNode } from '../src/synth.mjs';
import { newProject, eventsForProject, validateProject } from '../src/model.mjs';
import { parameterRatio, parameterValue } from '../src/parameter-controls.mjs';

test('synth graph survives project persistence and reaches the shared event path', () => {
  const p = newProject(); p.tracks[0].synth = defaultSynth();
  p.tracks[0].patterns[0].notes.push({ id:'probe',pitch:69,start:0,duration:1,velocity:.8 });
  const restored = validateProject(JSON.parse(JSON.stringify(p)));
  assert.equal(eventsForProject(restored)[0].synth.name, '青铜弦');
  assert.deepEqual(restored.tracks[0].synth, p.tracks[0].synth);
});
test('synth rejects feedback, disconnected outputs, duplicate identifiers and invalid modulation', () => {
  const d = defaultSynth();
  d.cables.push({ from:'AMP1',to:'FILTER1',port:'audio',gain:1 }); assert.throws(()=>validateSynth(d),/反馈/);
  const silent = defaultSynth(); silent.cables=[]; assert.throws(()=>validateSynth(silent),/路径/);
  const duplicate = defaultSynth(); duplicate.nodes.push(duplicate.nodes[0]); assert.throws(()=>validateSynth(duplicate),/重复/);
  const bad = defaultSynth(); bad.cables.push({from:'OSC1',to:'FILTER1',port:'cutoff',gain:1}); assert.throws(()=>validateSynth(bad),/LFO/);
});
test('Reface basic example imports with explicit conversion warning; Juno DCO is rejected', () => {
  const file = new URL('../../incoming/reface-studio/reference/docs/example-design.json',import.meta.url);
  const r = importSynth(JSON.parse(fs.readFileSync(file,'utf8')));
  assert.equal(r.design.nodes.length,5); assert.ok(r.warnings.length); validateSynth(r.design);
  const d = JSON.parse(fs.readFileSync(new URL('../../incoming/reface-studio/reference/examples/Juno60.reface.synth.design',import.meta.url),'utf8'));
  assert.throws(()=>importSynth(d),/dco/);
});
test('LFO routes and polyphony bounds are validated independently of UI', () => {
  const d = defaultSynth(); d.nodes.push(synthNode('lfo','LFO1'));
  d.cables.push({from:'LFO1',to:'FILTER1',port:'cutoff',gain:.5}); validateSynth(d);
  d.voiceLimit=0; assert.throws(()=>validateSynth(d),/复音/);
});
test('rotary logarithmic mapping round trips frequency and clamp endpoints', () => {
  for(const v of [20,100,1000,20000]) assert.ok(Math.abs(parameterValue(parameterRatio(v,20,20000,true),20,20000,true)-v)<1e-6);
  assert.equal(parameterValue(-1,-1,1),-1);assert.equal(parameterValue(2,-1,1),1);
});
