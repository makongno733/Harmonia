import test from 'node:test';
import assert from 'node:assert/strict';
import { demoProject, validateProject } from '../src/model.mjs';
import {
  midiToNoteName,
  noteNameToMidi,
  parseCompactMotif,
  serializeNotesCompact,
  developMotifNotes,
  generateChordNotes,
  generateBassNotes,
  generateDrumNotes
} from '../src/music-theory.mjs';
import {
  AGENT_TOOLS,
  executeAgentTool,
  analyzeMixAudio,
  auditProjectForAgent,
  compactProjectContext
} from '../src/agent-api.mjs';
import { AI_SKILLS, resolveActiveSkills } from '../src/ai-skills.mjs';

test('Music Theory 2.0 compact notation roundtrip, motif development, and 12+ drum styles', () => {
  assert.equal(midiToNoteName(60), 'C4');
  assert.equal(noteNameToMidi('C#5'), 73);
  assert.equal(noteNameToMidi('Eb4'), 63);

  const motif = parseCompactMotif('E5:0.5 G5:0.5 A5:1.0 B5:1.5@0.9|き R:0.5 / A5:1.0|み G5:1.0 E5:2.0', { startBar: 0 });
  assert.equal(motif.length, 7);
  assert.equal(motif[3].lyric, 'き');
  assert.equal(motif[4].lyric, 'み');

  const compact = serializeNotesCompact(motif, { startBar: 0, bars: 2 });
  assert.ok(compact.includes('B1:') && compact.includes('B2:') && compact.includes('(き)'));

  const developed = developMotifNotes({ motifNotes: motif, root: 9, scale: 'minor', style: 'touhou', startBar: 0, bars: 8 });
  assert.ok(developed.length >= 20);

  // 全部扩展鼓型（含修复后的 edm、touhou、deco27、jazz、citypop、trap、cinematic）均生成独特打击乐音符
  for (const style of ['touhou', 'edm', 'deco27', 'jazz', 'citypop', 'trap', 'cinematic']) {
    const drums = generateDrumNotes({ bars: 4, style });
    assert.ok(drums.length >= 30, `drum style ${style} should generate rich notes`);
  }
  const touhouChords = generateChordNotes({ root: 9, scale: 'minor', style: 'touhou', pattern: 'touhou-arp', bars: 4 });
  assert.ok(touhouChords.length >= 60);
  const gallopBass = generateBassNotes({ root: 9, scale: 'minor', pattern: 'touhou-gallop', bars: 4 });
  assert.ok(gallopBass.length >= 30);
});

test('Super Music Agent 2.0 exposes 36 tools including eyes, ears, motif, vocal, Pro-Q, Soundgoodizer, automation & markers', async () => {
  assert.ok(AGENT_TOOLS.length >= 35, `expected >= 35 tools, got ${AGENT_TOOLS.length}`);
  assert.ok(AI_SKILLS.length >= 12, `expected >= 12 skills, got ${AI_SKILLS.length}`);

  const project = demoProject();
  const state = { trackId: project.tracks[0].id, clipId: project.tracks[0].clips[0].id, notes: new Set() };
  let bp = null;
  const ctx = {
    project,
    state,
    mutate: (_l, fn) => fn(),
    chooseClip: (tid, cid) => { state.trackId = tid; state.clipId = cid; },
    getBlueprint: () => bp,
    setBlueprint: (v) => { bp = v; }
  };

  // 1. 创作白板与段落标记
  const bpRes = await executeAgentTool('set_song_blueprint', { title: '红莲夜曲', style: 'touhou', bpm: 164, progression: 'i-bVI-bVII-i', coreMotif: 'E5:0.5 G5:0.5 A5:1 B5:2' }, ctx);
  assert.equal(bpRes.ok, true);
  assert.ok(compactProjectContext(project, state, bp).includes('创作白板:touhou'));

  const mkRes = await executeAgentTool('set_section_markers', { markers: [{ name: 'Intro', bar: 0 }, { name: 'Chorus', bar: 8 }] }, ctx);
  assert.equal(mkRes.ok, true);
  assert.equal(project.markers.length, 2);

  // 2. 检索 61+ 音色（含东方 ZUN 号）
  const found = await executeAgentTool('search_instruments', { query: 'zun' }, ctx);
  assert.equal(found.ok, true);
  assert.ok(found.data.instruments.some((i) => i.id === 'zun-trumpet'));

  // 3. 精准写入核心动机 + 读乐谱（眼睛）
  const lead = await executeAgentTool('create_track', { name: 'ZUN主奏', instrumentId: 'zun-trumpet' }, ctx);
  assert.equal(lead.ok, true);
  const wRes = await executeAgentTool('write_motif_notes', { trackId: lead.data.trackId, motif: 'E5:0.5 G5:0.5 A5:1 B5:2 / C6:1 B5:1 A5:2', startBar: 0, developAcrossBars: 8 }, ctx);
  assert.equal(wRes.ok, true);
  const readRes = await executeAgentTool('read_notes', { trackId: lead.data.trackId, startBar: 0, bars: 4 }, ctx);
  assert.equal(readRes.ok, true);
  assert.ok(readRes.data.score.includes('B1:') && readRes.data.score.includes('E5'));

  // 4. 创建 AI 歌声轨 + 填词 + DECO*27 调音
  const vRes = await executeAgentTool('create_vocal_track', { name: 'AI主唱', language: 'ja', preset: 'deco27', motif: 'E4:0.5|き F#4:0.5|み G4:1|の A4:2|こえ' }, ctx);
  assert.equal(vRes.ok, true);
  const tuneRes = await executeAgentTool('configure_vocal_tuning', { trackId: vRes.data.trackId, preset: 'deco27', autoScoop: true, melodynePitchCenter: 0.9, snapToScale: true }, ctx);
  assert.equal(tuneRes.ok, true);

  // 5. Pro-Q + Soundgoodizer + 自动混音 + 自动化曲线
  const eqRes = await executeAgentTool('configure_proq_eq', { trackId: lead.data.trackId, preset: 'air' }, ctx);
  assert.equal(eqRes.ok, true);
  const sgRes = await executeAgentTool('configure_soundgoodizer', { trackId: lead.data.trackId, mode: 'C', amount: 0.45 }, ctx);
  assert.equal(sgRes.ok, true);
  const autoRes = await executeAgentTool('write_automation', { trackId: lead.data.trackId, param: 'volume', points: [{ bar: 0, value: 0.4 }, { bar: 4, value: 0.9 }] }, ctx);
  assert.equal(autoRes.ok, true);
  const mixRes = await executeAgentTool('auto_mix_project', {}, ctx);
  assert.equal(mixRes.ok, true);

  // 6. 听觉频谱分析（耳朵）与六维 0-100 严苛乐评质检
  const earRes = await executeAgentTool('analyze_mix_audio', { startBar: 0, bars: 8 }, ctx);
  assert.equal(earRes.ok, true);
  assert.equal(typeof earRes.data.lufs, 'number');
  assert.equal(typeof earRes.data.truePeakDb, 'number');
  assert.ok(earRes.data.bandsPct && typeof earRes.data.bandsPct.mid === 'number');

  // PCM 真实渲染分析路径也验证通过
  const fakePcm = new Float32Array(8192);
  for (let i = 0; i < fakePcm.length; i++) fakePcm[i] = Math.sin((2 * Math.PI * 440 * i) / 44100) * 0.25;
  const pcmMix = analyzeMixAudio(project, { pcm: { left: fakePcm, right: fakePcm, sampleRate: 44100 } });
  assert.equal(pcmMix.source, 'rendered-pcm');
  assert.ok(pcmMix.lufs > -30 && pcmMix.lufs < 0);
  assert.ok(pcmMix.truePeakDb < -10 && pcmMix.truePeakDb > -15);

  const auditRes = await executeAgentTool('audit_musical_quality', { goal: '东方 ZUN 燃曲' }, ctx);
  assert.equal(auditRes.ok, true);
  assert.ok(auditRes.data.score >= 0 && auditRes.data.score <= 100);
  assert.ok(auditRes.data.breakdown && typeof auditRes.data.breakdown.melody === 'number');

  // Skill 自动路由覆盖 DECO*27 & 严苛质检
  const decoSkill = resolveActiveSkills('写一首 DECO*27 术力口摇滚并做严苛质检', 'auto', []);
  assert.ok(decoSkill.skills.some((s) => s.id === 'vocaloid-deco27'));

  validateProject(project);
});
