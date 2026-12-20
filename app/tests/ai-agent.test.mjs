import test from 'node:test';
import assert from 'node:assert/strict';
import { demoProject, validateProject } from '../src/model.mjs';
import {
  parseRomanChord,
  voiceLeadChord,
  generateChordNotes,
  generateMelodyNotes,
  generateBassNotes,
  generateDrumNotes,
  planSongStructure
} from '../src/music-theory.mjs';
import {
  AGENT_TOOLS,
  DESTRUCTIVE_TOOLS,
  estimateApiCost,
  executeAgentTool,
  parseLocalIntent,
  selectToolsForPrompt,
  compactProjectContext,
  extractTextToolCalls,
  auditProjectForAgent,
  analyzeMusicalQuality
} from '../src/agent-api.mjs';
import { AI_SKILLS, resolveActiveSkills } from '../src/ai-skills.mjs';

test('music-theory parses roman chords and voice-leads smoothly', () => {
  const iv = parseRomanChord('IVmaj7', 0, 'major');
  assert.equal(iv.rootPc, 5);
  assert.deepEqual(iv.intervals, [0, 4, 7, 11]);
  const v = parseRomanChord('V7', 0, 'major');
  const first = voiceLeadChord(iv, 4, null);
  const second = voiceLeadChord(v, 4, first.reduce((a, b) => a + b, 0) / first.length);
  assert.equal(first.length, 4);
  assert.equal(second.length, 4);
});

test('music-theory generates chords, melody, bass, drums, and 3-minute song structure', () => {
  const chords = generateChordNotes({ root: 0, scale: 'major', bars: 8, pattern: 'ballad' });
  const melody = generateMelodyNotes({ root: 0, scale: 'major', bars: 8, density: 'medium' });
  const bass = generateBassNotes({ root: 0, scale: 'major', bars: 8, pattern: 'ballad' });
  const drums = generateDrumNotes({ bars: 8, style: 'ballad-soft' });
  assert.ok(chords.length >= 40);
  assert.ok(melody.length >= 20);
  assert.ok(bass.length >= 16);
  assert.ok(drums.length >= 80);

  const plan = planSongStructure({ bpm: 76, durationSeconds: 180, style: 'jpop-ballad' });
  assert.ok(plan.totalBars >= 48 && plan.totalBars <= 72);
  assert.ok(plan.sections.length >= 6);
  assert.equal(plan.sections[0].name, 'Intro');
});

test('Harmonia Agent API executes structured DAW tools with validation and full song composition', async () => {
  const project = demoProject();
  const state = { trackId: project.tracks[0].id, clipId: project.tracks[0].clips[0].id, notes: new Set() };
  const undoLog = [];
  const ctx = {
    project,
    state,
    mutate: (label, fn) => { undoLog.push(label); fn(); },
    chooseClip: (tid, cid) => { state.trackId = tid; state.clipId = cid; }
  };

  assert.ok(AGENT_TOOLS.length >= 14);
  assert.ok(DESTRUCTIVE_TOOLS.has('delete_track'));

  const info = await executeAgentTool('get_project_state', {}, ctx);
  assert.equal(info.ok, true);
  assert.equal(info.data.tracks.length, project.tracks.length);

  const created = await executeAgentTool('create_track', { name: '小提琴独奏', instrumentId: 'violin' }, ctx);
  assert.equal(created.ok, true);
  assert.equal(created.data.instrumentId, 'violin');

  const fx = await executeAgentTool('configure_effects', { trackId: created.data.trackId, reverbModel: 'hall', reverbSend: 0.35, chorusOn: true }, ctx);
  assert.equal(fx.ok, true);
  const violinTrack = project.tracks.find((t) => t.id === created.data.trackId);
  assert.equal(violinTrack.pedals.chorus.on, true);
  assert.equal(violinTrack.mix.send, 0.35);

  const composed = await executeAgentTool('compose_full_song', {
    title: '樱风微光',
    style: 'jpop-ballad',
    bpm: 76,
    durationSeconds: 180,
    instruments: ['grand-piano', 'strings', 'fingered-bass', 'standard-kit']
  }, ctx);
  assert.equal(composed.ok, true);
  assert.equal(project.tracks.length, 4);
  assert.ok(project.tracks.every((t) => typeof t.name === 'string' && !t.name.includes('[object') && t.patterns[0].notes.length > 0));
  validateProject(project);
  assert.ok(undoLog.length >= 3);
});

test('Agent cost estimation and local natural-language intent parser work accurately', () => {
  const cost = estimateApiCost({ prompt_tokens: 1000, completion_tokens: 500 }, 'deepseek-chat');
  assert.equal(cost.totalTokens, 1500);
  assert.ok(cost.usd > 0 && cost.usd < 0.01);

  const local = parseLocalIntent('创作一首三分钟的日系抒情纯音乐，以钢琴为主，加入弦乐、贝斯和轻柔鼓组。');
  assert.equal(local.tool, 'compose_full_song');
  assert.equal(local.args.durationSeconds, 180);
  assert.ok(local.args.instruments.includes('grand-piano'));
  assert.ok(local.args.instruments.includes('strings'));
  assert.ok(local.args.instruments.includes('fingered-bass'));
  assert.ok(local.args.instruments.includes('standard-kit'));

  // Token-saving & multi-step checks: dynamic tool pruning & compact context
  const fxTools = selectToolsForPrompt('给钢琴加一点大厅混响', 'chat');
  assert.ok(fxTools.length <= 4 && fxTools.some((t) => t.function.name === 'configure_effects'));
  const composeTools = selectToolsForPrompt('创作一首日系抒情曲', 'auto');
  assert.ok(composeTools.length >= 6 && composeTools.some((t) => t.function.name === 'compose_full_song') && composeTools.some((t) => t.function.name === 'create_track'));
  const compact = compactProjectContext(demoProject(), { trackId: 't1', notes: new Set() });
  assert.ok(compact.includes('当前工程:') && compact.includes('\n音轨列表:') && compact.length < 700);
});

test('AI Skills auto-routing and text JSON tool-call fallback work', () => {
  assert.ok(AI_SKILLS.length >= 6);
  const touhou = resolveActiveSkills('写一首东方 ZUN 风燃曲，加混响', 'auto', []);
  assert.ok(touhou.skills.some((s) => s.id === 'touhou-zun'));
  assert.ok(touhou.skills.some((s) => s.id === 'auto-composer'));
  assert.ok(touhou.promptBlock.includes('zun-trumpet'));

  const pinned = resolveActiveSkills('随便聊聊', 'chat', ['jazz-lofi']);
  assert.ok(pinned.skills.some((s) => s.id === 'jazz-lofi'));

  const parsed = extractTextToolCalls('我将先调整速度：\n```json\n{"tool":"set_project_settings","args":{"bpm":164}}\n```');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].function.name, 'set_project_settings');
  assert.deepEqual(JSON.parse(parsed[0].function.arguments), { bpm: 164 });

  // Self-check project auditor detects missing ZUN trumpet / empty tracks
  const p = demoProject();
  const auditTouhou = auditProjectForAgent(p, '写一首东方 ZUN 风燃曲');
  assert.equal(auditTouhou.passed, false);
  assert.ok(auditTouhou.issues.some((x) => x.includes('zun-trumpet')));

  // Cadenza-style musical quality metrics
  const q = analyzeMusicalQuality(p);
  assert.ok(q.scaleAdherencePct >= 0 && q.scaleAdherencePct <= 100);
  assert.equal(typeof q.velocitySpread, 'number');
  assert.equal(typeof q.stereoWidth, 'number');
  assert.ok(Array.isArray(q.registerCollisions));
});

test('KGStudio-style edit_notes supports humanize, snapToScale, and layerOctave', async () => {
  const project = demoProject();
  const track = project.tracks.find((t) => t.instrument !== 'drums') || project.tracks[0];
  track.patterns[0].notes = [
    { id: 'n1', start: 0, pitch: 61, duration: 1, velocity: 0.7 }, // C#4 (out of C major)
    { id: 'n2', start: 1, pitch: 64, duration: 1, velocity: 0.7 }
  ];
  project.root = 0;
  project.scale = 'major';
  const ctx = { project, state: { trackId: track.id, notes: new Set() }, mutate: (_l, fn) => fn(), chooseClip: () => {} };
  const res = await executeAgentTool('edit_notes', { trackId: track.id, snapToScale: true, humanize: true, layerOctave: 12 }, ctx);
  assert.equal(res.ok, true);
  assert.equal(track.patterns[0].notes.length, 4);
  assert.ok([60, 62].includes(track.patterns[0].notes[0].pitch)); // snapped into C major
});
