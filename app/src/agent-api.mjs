// HARMONIA AI 音乐创作 Agent API（结构化工具定义、参数校验、安全护栏、费用透明化与执行器）
// 严格禁止任意系统命令执行；所有工程变更均纳入 Harmonia 现有 undo/redo 历史系统。

import { uid, createTrack, eventsForProject, normalizeProject } from './model.mjs';
import { INSTRUMENTS, getInstrument, voiceFor } from './instruments.mjs';
import { normalizePedals, applyPedalsToTrack, applyPreset } from './pedals.mjs';
import { reverbModelParams } from './reverb.mjs';
import {
  NOTE_NAMES,
  generateChordNotes,
  generateMelodyNotes,
  generateBassNotes,
  generateDrumNotes,
  planSongStructure
} from './music-theory.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));

export const MAX_AGENT_STEPS = 12;
export const MAX_CONTINUOUS_STEPS = 18;
export const MAX_FULL_ACCESS_STEPS = 24;

export const DESTRUCTIVE_TOOLS = new Set(['delete_track', 'reset_project']);

/** DeepSeek / OpenAI 兼容模型参考单价（美元 / 百万 Token），用于调用成本透明化提示 */
export function estimateApiCost(usage, model = '') {
  if (!usage) return { promptTokens: 0, completionTokens: 0, totalTokens: 0, usd: 0 };
  const promptTokens = Number(usage.prompt_tokens || 0);
  const completionTokens = Number(usage.completion_tokens || 0);
  const totalTokens = Number(usage.total_tokens || (promptTokens + completionTokens));
  const m = String(model || '').toLowerCase();
  let inRate = 0.27;  // deepseek-chat 默认参考价 $/1M
  let outRate = 1.10;
  if (m.includes('reasoner') || m.includes('r1')) { inRate = 0.55; outRate = 2.19; }
  else if (m.includes('gpt-4o-mini')) { inRate = 0.15; outRate = 0.60; }
  else if (m.includes('gpt-4o')) { inRate = 2.50; outRate = 10.0; }
  else if (m.includes('local') || m.includes('ollama') || m.includes('qwen') || m.includes('llama')) { inRate = 0; outRate = 0; }
  const usd = (promptTokens / 1e6) * inRate + (completionTokens / 1e6) * outRate;
  return { promptTokens, completionTokens, totalTokens, usd };
}

/** 精简版 OpenAI / DeepSeek function-calling 工具定义（大幅压缩 schema Token） */
export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_project_state',
      description: '读取工程与音轨状态',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'analyze_track',
      description: '分析音轨音符分布',
      parameters: { type: 'object', properties: { trackId: { type: 'string' } } }
    }
  },
  {
    type: 'function',
    function: {
      name: 'set_project_settings',
      description: '改名/BPM(30-300)/小节(1-256)/调性(root 0-11,scale)',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          bpm: { type: 'number' },
          bars: { type: 'integer' },
          root: { type: 'integer' },
          scale: { type: 'string', enum: ['major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'pentatonic', 'minor-pentatonic'] }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_track',
      description: '新建MIDI乐器音轨',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          instrumentId: { type: 'string', description: 'grand-piano|electric-piano|nylon-guitar|clean-guitar|distortion-guitar|fingered-bass|violin|strings|trumpet|alto-sax|flute|square-lead|warm-pad|standard-kit' },
          gain: { type: 'number' },
          pan: { type: 'number' }
        },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_track',
      description: '改音轨名/乐器/静音/独奏/音量/声像',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          name: { type: 'string' },
          instrumentId: { type: 'string' },
          mute: { type: 'boolean' },
          solo: { type: 'boolean' },
          locked: { type: 'boolean' },
          gain: { type: 'number' },
          pan: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'delete_track',
      description: '删除音轨(需确认)',
      parameters: { type: 'object', properties: { trackId: { type: 'string' } }, required: ['trackId'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_chords',
      description: '本地引擎生成和弦伴奏',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          pattern: { type: 'string', enum: ['ballad', 'block', 'arpeggio', 'pad'] },
          octave: { type: 'integer' },
          velocity: { type: 'number' },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_melody',
      description: '本地引擎生成主旋律',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          density: { type: 'string', enum: ['sparse', 'medium', 'dense'] },
          octave: { type: 'integer' },
          velocity: { type: 'number' },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_bass',
      description: '本地引擎生成贝斯线',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          pattern: { type: 'string', enum: ['ballad', 'root', 'pop', 'octave'] },
          velocity: { type: 'number' },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_drums',
      description: '本地引擎生成鼓组',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          style: { type: 'string', enum: ['ballad-soft', 'pop', 'lofi', 'rock', 'jpop'] },
          velocity: { type: 'number' },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_notes',
      description: '移调/力度/时值微调/人性化/修复离调/叠八度',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          transpose: { type: 'integer' },
          velocityScale: { type: 'number' },
          durationScale: { type: 'number' },
          humanize: { type: 'boolean', description: '人性化微调力度与轻微摇摆' },
          snapToScale: { type: 'boolean', description: '自动修复离调音符到当前调式' },
          layerOctave: { type: 'integer', description: '叠加八度声部(12或-12)' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_effects',
      description: '配置单块效果器与混响',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          preset: { type: 'string', enum: ['clean', 'warm', 'blues', 'crunch', 'lead', 'fuzz', 'ambient', 'lofi', 'bypass'] },
          reverbSend: { type: 'number' },
          reverbModel: { type: 'string', enum: ['room', 'hall', 'plate', 'chamber', 'spring', 'gated'] },
          reverbSize: { type: 'string', enum: ['small', 'medium', 'large'] },
          chorusOn: { type: 'boolean' },
          delayOn: { type: 'boolean' },
          eqLow: { type: 'number' },
          eqMid: { type: 'number' },
          eqHigh: { type: 'number' },
          compRatio: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'compose_full_song',
      description: '自主创作多段落多轨完整MIDI工程',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          style: { type: 'string', enum: ['jpop-ballad', 'royal-road', 'lofi', 'pop', 'cinematic', 'rock', 'canon'] },
          bpm: { type: 'integer' },
          root: { type: 'integer' },
          scale: { type: 'string', enum: ['major', 'minor', 'dorian', 'lydian'] },
          durationSeconds: { type: 'integer' },
          instruments: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'play_preview',
      description: '播放或停止试听',
      parameters: { type: 'object', properties: { action: { type: 'string', enum: ['play', 'stop'] }, startBar: { type: 'integer' } }, required: ['action'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'undo_redo',
      description: '撤销或重做',
      parameters: { type: 'object', properties: { action: { type: 'string', enum: ['undo', 'redo'] } }, required: ['action'] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_or_export',
      description: '保存或导出MIDI/WAV',
      parameters: { type: 'object', properties: { format: { type: 'string', enum: ['project', 'midi', 'wav'] } }, required: ['format'] }
    }
  }
];

/** 按用户意图动态裁剪工具子集（在省 Token 的同时保证自动/持续编曲有完整工具链） */
export function selectToolsForPrompt(prompt = '', mode = 'chat') {
  const q = String(prompt || '').toLowerCase();
  const pick = new Set();
  if (mode === 'auto' || /创作|写一首|整首|纯音乐|抒情|compose|song|编一首|东方|zun|日系|摇滚|爵士|电子/.test(q)) {
    ['compose_full_song', 'set_project_settings', 'create_track', 'update_track', 'generate_chords', 'generate_melody', 'generate_bass', 'generate_drums', 'configure_effects', 'play_preview'].forEach((n) => pick.add(n));
  }
  if (/效果|混响|延迟|失真|压缩|合唱|均衡|音色|混音|声像|reverb|delay|eq|comp|amp|chorus|mix/.test(q)) {
    ['analyze_track', 'configure_effects', 'update_track'].forEach((n) => pick.add(n));
  }
  if (/和弦|旋律|贝斯|鼓|节奏|伴奏|chord|melody|bass|drum|音轨|添加|新建|加一条/.test(q)) {
    ['create_track', 'update_track', 'generate_chords', 'generate_melody', 'generate_bass', 'generate_drums'].forEach((n) => pick.add(n));
  }
  if (/移调|力度|时值|音量|静音|独奏|删除|改名|bpm|速度|调性|分析|transpose|mute|solo|delete/.test(q)) {
    ['analyze_track', 'update_track', 'edit_notes', 'set_project_settings', 'delete_track'].forEach((n) => pick.add(n));
  }
  if (/播放|试听|停止|撤销|重做|保存|导出|play|stop|undo|export/.test(q)) {
    ['play_preview', 'undo_redo', 'save_or_export'].forEach((n) => pick.add(n));
  }
  if (pick.size === 0) {
    ['create_track', 'update_track', 'generate_chords', 'generate_melody', 'generate_bass', 'generate_drums', 'configure_effects', 'compose_full_song', 'set_project_settings'].forEach((n) => pick.add(n));
  }
  return AGENT_TOOLS.filter((t) => pick.has(t.function.name));
}

/** 从纯文本回复中提取 JSON 工具调用（当本机/代理模型不支持原生 tools 参数时仍可连续执行） */
export function extractTextToolCalls(text = '') {
  const src = String(text || '');
  const validNames = new Set(AGENT_TOOLS.map((t) => t.function.name));
  const out = [];
  const tryObj = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) { obj.forEach(tryObj); return; }
    const name = obj.tool || obj.name || obj.function?.name;
    const args = obj.args || obj.arguments || obj.parameters || obj.function?.arguments || {};
    if (typeof name === 'string' && validNames.has(name)) {
      out.push({
        id: `txt_call_${out.length + 1}`,
        function: {
          name,
          arguments: typeof args === 'string' ? args : JSON.stringify(args || {})
        }
      });
    }
  };
  // 1. 优先解析 ```json ... ``` 代码块
  const fenced = [...src.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const m of fenced) {
    try { tryObj(JSON.parse(m[1].trim())); } catch {}
  }
  if (out.length) return out;
  // 2. 兜底扫描内联 {"tool":"...","args":{...}} 对象
  for (const m of src.matchAll(/\{[^{}]*"tool"\s*:\s*"([a-z_]+)"[\s\S]*?\}/g)) {
    try { tryObj(JSON.parse(m[0])); } catch {}
  }
  return out;
}

/**
 * 对当前工程做客观质检（空轨、长度覆盖、声像/音量平坦度、单块效果链、配器完整度），
 * 供 AI 多轮自我检查与自动精修使用。
 */
const SCALE_INTERVALS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  pentatonic: [0, 2, 4, 7, 9],
  'minor-pentatonic': [0, 3, 5, 7, 10]
};

function snapPitchToScale(pitch, root = 0, scale = 'major') {
  const intervals = SCALE_INTERVALS[scale] || SCALE_INTERVALS.major;
  const pc = ((Math.round(pitch) - (root % 12)) % 12 + 12) % 12;
  if (intervals.includes(pc)) return Math.round(pitch);
  let best = 0;
  let bestDist = 99;
  for (const delta of [-1, 1, -2, 2]) {
    const npc = ((pc + delta) % 12 + 12) % 12;
    if (intervals.includes(npc) && Math.abs(delta) < bestDist) {
      bestDist = Math.abs(delta);
      best = delta;
    }
  }
  return clamp(Math.round(pitch) + best, 21, 108);
}

/**
 * 客观音乐与混音质量分析器（借鉴 Cadenza 质量评估思路）：
 * 统计调式贴合度、力度动态范围、声场宽度与声部频段打架情况。
 */
export function analyzeMusicalQuality(project) {
  const tracks = project?.tracks || [];
  const root = Number(project?.root || 0) % 12;
  const scale = project?.scale || 'major';
  const intervals = new Set(SCALE_INTERVALS[scale] || SCALE_INTERVALS.major);
  let totalMelodic = 0;
  let inScale = 0;
  let outOfKey = 0;
  const velocities = [];
  const ranges = [];
  const pans = [];

  for (const t of tracks) {
    if (t.mute) continue;
    const isDrum = t.instrument === 'drums' || (t.voice?.instrumentId || '').includes('kit');
    const notes = (t.patterns || []).flatMap((p) => p.notes || []);
    if (!notes.length) continue;
    pans.push(Number(t.pan || 0));
    let minP = 127;
    let maxP = 0;
    for (const n of notes) {
      velocities.push(Number(n.velocity ?? 0.72));
      if (!isDrum) {
        totalMelodic += 1;
        const pc = ((Math.round(n.pitch || 60) - root) % 12 + 12) % 12;
        if (intervals.has(pc)) inScale += 1;
        else outOfKey += 1;
        minP = Math.min(minP, n.pitch || 60);
        maxP = Math.max(maxP, n.pitch || 60);
      }
    }
    if (!isDrum && minP <= maxP) {
      const avg = notes.reduce((s, n) => s + (n.pitch || 60), 0) / notes.length;
      ranges.push({ id: t.id, name: t.name, minP, maxP, avg });
    }
  }

  const scaleAdherencePct = totalMelodic > 0 ? Math.round((inScale / totalMelodic) * 100) : 100;
  let velocitySpread = 0;
  if (velocities.length >= 2) {
    const minV = Math.min(...velocities);
    const maxV = Math.max(...velocities);
    velocitySpread = Number((maxV - minV).toFixed(3));
  }
  const stereoWidth = pans.length >= 2
    ? Number((Math.max(...pans) - Math.min(...pans)).toFixed(2))
    : 0;

  const registerCollisions = [];
  for (let i = 0; i < ranges.length; i += 1) {
    for (let j = i + 1; j < ranges.length; j += 1) {
      const a = ranges[i];
      const b = ranges[j];
      if (a.avg < 56 && b.avg < 56 && Math.abs(a.avg - b.avg) < 4) {
        registerCollisions.push(`${a.name} 与 ${b.name} 在低中频段重叠（均音高 ${Math.round(a.avg)}/${Math.round(b.avg)}），易浑浊`);
      }
    }
  }

  return {
    scaleAdherencePct,
    outOfKeyCount: outOfKey,
    velocitySpread,
    stereoWidth,
    registerCollisions,
    totalMelodicNotes: totalMelodic
  };
}

export function auditProjectForAgent(project, prompt = '') {
  const tracks = project?.tracks || [];
  const totalBeats = Math.max(4, (project?.bars || 4) * 4);
  const issues = [];
  let nonEmpty = 0;
  let tracksWithFx = 0;
  let tracksPanned = 0;
  let tracksGainTuned = 0;

  for (const t of tracks) {
    const notes = (t.patterns || []).flatMap((p) => p.notes || []);
    if (notes.length === 0) {
      issues.push(`音轨「${t.name}」(${t.id}) 音符数为 0（空轨），需要补写旋律/和弦/伴奏或清理`);
      continue;
    }
    nonEmpty += 1;
    const maxEnd = notes.reduce((m, n) => Math.max(m, (n.start || 0) + (n.duration || 0)), 0);
    if (totalBeats >= 16 && maxEnd < totalBeats * 0.6) {
      issues.push(`音轨「${t.name}」(${t.id}) 仅覆盖到第 ${Math.ceil(maxEnd / 4)}/${project.bars} 小节，后半段空白`);
    }
    const hasFx = (t.pedals || []).some((p) => p && !p.bypass) || (t.reverb?.mix || 0) > 0.05;
    if (hasFx) tracksWithFx += 1;
    if (Math.abs(Number(t.pan || 0)) >= 0.08) tracksPanned += 1;
    if (Math.abs(Number(t.gain ?? 0.72) - 0.72) >= 0.05) tracksGainTuned += 1;
  }

  const quality = analyzeMusicalQuality(project);
  if (quality.totalMelodicNotes >= 12 && quality.scaleAdherencePct < 88) {
    issues.push(`调式贴合度偏低（${quality.scaleAdherencePct}%，${quality.outOfKeyCount} 个离调音），建议调用 edit_notes(snapToScale:true) 修正`);
  }
  if (quality.totalMelodicNotes >= 12 && quality.velocitySpread < 0.08) {
    issues.push(`音符力度过于平坦（动态差 ${quality.velocitySpread}），建议调用 edit_notes(humanize:true) 注入演奏呼吸感`);
  }
  for (const col of quality.registerCollisions.slice(0, 2)) {
    issues.push(`频段冲突：${col}（建议将其中一轨移高八度或拉开声像）`);
  }

  if (nonEmpty < 2) {
    issues.push(`当前仅有 ${nonEmpty} 条有效有声轨道，编配偏单薄，建议补充和声/贝斯/鼓组或副旋律`);
  }
  if (nonEmpty >= 2 && tracksWithFx === 0) {
    issues.push('所有音轨均未开启单块效果器/混响，听感偏干，请调用 configure_effects 为主奏或铺底配置合适效果链');
  }
  if (nonEmpty >= 3 && tracksPanned === 0 && tracksGainTuned === 0) {
    issues.push('各轨音量与声像全部停留在默认值，请调用 update_track 做立体声声像错位与增益分层');
  }
  if (/东方|zun|神主/i.test(prompt) && !tracks.some((t) => (t.voice?.instrumentId || '') === 'zun-trumpet')) {
    issues.push('用户要求东方/ZUN风，但尚未加入 ZUN号 (instrumentId:"zun-trumpet") 主奏轨');
  }

  return {
    passed: issues.length === 0,
    nonEmptyTracks: nonEmpty,
    totalTracks: tracks.length,
    quality,
    issues
  };
}

/** 极简工程上下文摘要（相比完整 JSON 节省约 65% 上下文 Token） */
export function compactProjectContext(project, state) {
  const key = `${NOTE_NAMES[(project.root || 0) % 12]} ${project.scale || 'major'}`;
  const tracks = (project.tracks || []).slice(0, 12).map((t) => {
    const inst = t.voice?.instrumentId || t.instrument;
    const n = (t.patterns || []).reduce((s, p) => s + (p.notes?.length || 0), 0);
    const flags = `${t.mute ? 'M' : ''}${t.solo ? 'S' : ''}${t.locked ? 'L' : ''}`;
    return `${t.id}:${t.name}(${inst},g=${(t.gain ?? 0.72).toFixed(2)},n=${n}${flags ? ',' + flags : ''})`;
  }).join('; ');
  return `当前工程:${project.name}|${project.bpm}bpm|${project.bars}小节|调性:${key}|选中轨:${state?.trackId || '无'}|选中音符:${state?.notes?.size || 0}\n音轨列表:${tracks}`;
}

export const AGENT_SYSTEM_PROMPT = `你是 Harmonia DAW 内置专业音乐制作人 AI。
核心准则：
1. 必须优先调用工具真实修改工程（绝不手写大量 MIDI 音符，也不要只给口头建议而不执行）。
2. 支持连续多步工作：复杂创作请按「设定调性速度 → 搭建多轨编配 → 补充特色主奏/和声 → 配置单块效果链与声像音量 → 试听」逐步调用工具，直到全部完成。
3. 可用热门音色包括：grand-piano, electric-piano, nylon-guitar, clean-guitar, distortion-guitar, fingered-bass, picked-bass, synth-bass, violin, strings, trumpet, zun-trumpet(东方ZUN号), alto-sax, flute, square-lead, saw-lead, warm-pad, guzheng, erhu, standard-kit 等。
4. 若当前模型不支持原生工具调用，可输出 \`\`\`json\n{"tool":"工具名","args":{...}}\n\`\`\` 触发执行。
5. 全部工具执行完毕后，用清晰简洁的中文分点总结你的编曲与混音改动。`;

function findTrack(project, trackId, fallbackId) {
  if (trackId) {
    const byId = project.tracks.find((t) => t.id === trackId);
    if (byId) return byId;
    const byName = project.tracks.find((t) => t.name === trackId || t.name.includes(trackId));
    if (byName) return byName;
  }
  return project.tracks.find((t) => t.id === fallbackId) || project.tracks[0] || null;
}

function resolveInstrument(instrumentId) {
  if (!instrumentId) return getInstrument('grand-piano');
  const exact = getInstrument(instrumentId);
  if (exact) return exact;
  const q = String(instrumentId).toLowerCase();
  return INSTRUMENTS.find((i) => i.id.includes(q) || i.name.includes(instrumentId) || i.en.toLowerCase().includes(q) || (i.tags || []).some((t) => t.toLowerCase().includes(q))) || getInstrument('grand-piano');
}

function legacyTypeForInstrument(inst) {
  if (!inst) return 'keys';
  if (inst.category === 'drums') return 'drums';
  if (inst.category === 'bass') return 'bass';
  if (inst.category === 'strings' || inst.category === 'synth') return 'pad';
  return 'keys';
}

function writeNotesToTrack(project, track, newNotes, { startBar = 0, bars = 8, replace = true } = {}) {
  const endBar = startBar + bars;
  if (endBar > project.bars) project.bars = clamp(endBar, 1, 256);
  const totalBeats = project.bars * 4;
  let pat = track.patterns[0];
  if (!pat) {
    pat = { id: uid(), name: 'Pattern A', length: totalBeats, notes: [] };
    track.patterns = [pat];
  }
  if (pat.length < totalBeats) pat.length = totalBeats;
  if (!track.clips.length) {
    track.clips = [{ id: uid(), patternId: pat.id, start: 0, length: totalBeats }];
  } else {
    track.clips[0].length = Math.max(track.clips[0].length, totalBeats);
  }
  const startBeat = startBar * 4;
  const endBeat = endBar * 4;
  const kept = replace ? pat.notes.filter((n) => n.start < startBeat || n.start >= endBeat) : [...pat.notes];
  pat.notes = [...kept, ...newNotes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return newNotes.length;
}

/**
 * 执行单个 Harmonia Agent 工具。
 * ctx = { project, state, mutate, chooseClip, playAtBar, stopAudio, undo, redo, saveOrExport }
 */
export async function executeAgentTool(name, rawArgs = {}, ctx) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const { project, state, mutate, chooseClip } = ctx;

  if (name === 'get_project_state') {
    const selected = findTrack(project, state.trackId);
    return {
      ok: true,
      summary: `已读取工程「${project.name}」（${project.bpm} BPM · ${project.bars} 小节 · ${project.tracks.length} 条音轨）`,
      data: {
        name: project.name,
        bpm: project.bpm,
        bars: project.bars,
        root: project.root,
        keyName: NOTE_NAMES[project.root % 12],
        scale: project.scale,
        selectedTrackId: selected?.id || null,
        selectedNotesCount: state.notes?.size || 0,
        loopRange: state.loopRange || null,
        tracks: project.tracks.map((t) => ({
          id: t.id,
          name: t.name,
          instrument: t.voice?.instrumentId || t.instrument,
          instrumentName: t.voice?.name || t.instrument,
          gain: Number((t.gain ?? 0.72).toFixed(2)),
          pan: Number((t.pan ?? 0).toFixed(2)),
          mute: Boolean(t.mute),
          solo: Boolean(t.solo),
          locked: Boolean(t.locked),
          noteCount: t.patterns.reduce((sum, p) => sum + p.notes.length, 0)
        }))
      }
    };
  }

  if (name === 'analyze_track') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    const notes = eventsForProject({ ...project, tracks: [track] }, { includeMuted: true });
    const pitches = notes.map((n) => n.pitch);
    const minPitch = pitches.length ? Math.min(...pitches) : null;
    const maxPitch = pitches.length ? Math.max(...pitches) : null;
    return {
      ok: true,
      summary: `已分析音轨「${track.name}」（${notes.length} 音符）`,
      data: {
        trackId: track.id,
        name: track.name,
        instrument: track.voice?.name || track.instrument,
        noteCount: notes.length,
        minPitch,
        maxPitch,
        barsCovered: notes.length ? Math.ceil(Math.max(...notes.map((n) => n.start + n.duration)) / 4) : 0
      }
    };
  }

  if (name === 'set_project_settings') {
    mutate('AI 调整工程参数', () => {
      if (args.name) project.name = String(args.name).trim().slice(0, 120) || project.name;
      if (args.bpm != null) project.bpm = Math.round(clamp(args.bpm, 30, 300));
      if (args.bars != null) project.bars = Math.round(clamp(args.bars, 1, 256));
      if (args.root != null) project.root = Math.round(clamp(args.root, 0, 11));
      if (args.scale) project.scale = String(args.scale);
    });
    return { ok: true, summary: `已更新工程参数：${project.bpm} BPM · ${project.bars} 小节 · ${NOTE_NAMES[project.root % 12]} ${project.scale}` };
  }

  if (name === 'create_track') {
    const inst = resolveInstrument(args.instrumentId);
    let created = null;
    mutate('AI 创建音轨', () => {
      if (project.tracks.length >= 64) throw new Error('音轨数已达上限（64）。');
      created = createTrack(
        String(args.name || inst.name).slice(0, 80),
        legacyTypeForInstrument(inst),
        project.bars * 4
      );
      created.color = inst.color;
      created.voice = voiceFor(inst);
      if (args.gain != null) created.gain = clamp(args.gain, 0, 1);
      if (args.pan != null) created.pan = clamp(args.pan, -1, 1);
      project.tracks.push(created);
      chooseClip?.(created.id, created.clips[0]?.id);
    });
    return { ok: true, summary: `已创建音轨「${created.name}」（${inst.name}）`, data: { trackId: created.id, name: created.name, instrumentId: inst.id } };
  }

  if (name === 'update_track') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    mutate('AI 修改音轨', () => {
      if (args.name) track.name = String(args.name).trim().slice(0, 80);
      if (args.instrumentId) {
        const inst = resolveInstrument(args.instrumentId);
        track.instrument = legacyTypeForInstrument(inst);
        track.voice = voiceFor(inst);
        if (inst.category === 'drums') track.instrument = 'drums';
      }
      if (typeof args.mute === 'boolean') track.mute = args.mute;
      if (typeof args.solo === 'boolean') track.solo = args.solo;
      if (typeof args.locked === 'boolean') track.locked = args.locked;
      if (args.gain != null) track.gain = clamp(args.gain, 0, 1);
      if (args.pan != null) track.pan = clamp(args.pan, -1, 1);
    });
    return { ok: true, summary: `已更新音轨「${track.name}」` };
  }

  if (name === 'delete_track') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    if (project.tracks.length <= 1) return { ok: false, error: '至少保留一条音轨，无法删除最后一条音轨。' };
    const deletedName = track.name;
    mutate('AI 删除音轨', () => {
      project.tracks = project.tracks.filter((t) => t.id !== track.id);
      if (state.trackId === track.id) chooseClip?.(project.tracks[0].id, project.tracks[0].clips[0]?.id);
    });
    return { ok: true, summary: `已删除音轨「${deletedName}」` };
  }

  if (name === 'generate_chords') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const startBar = Math.round(clamp(args.startBar ?? 0, 0, 250));
    const bars = Math.round(clamp(args.bars ?? Math.min(8, project.bars), 1, 128));
    let count = 0;
    mutate('AI 生成和弦进行', () => {
      const notes = generateChordNotes({
        root: project.root,
        scale: project.scale,
        progression: args.progression,
        startBar,
        bars,
        pattern: args.pattern || 'ballad',
        octave: Math.round(clamp(args.octave ?? 4, 2, 6)),
        velocity: clamp(args.velocity ?? 0.64, 0.2, 0.95)
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节和弦（${count} 音符）` };
  }

  if (name === 'generate_melody') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const startBar = Math.round(clamp(args.startBar ?? 0, 0, 250));
    const bars = Math.round(clamp(args.bars ?? Math.min(8, project.bars), 1, 128));
    let count = 0;
    mutate('AI 生成主旋律', () => {
      const notes = generateMelodyNotes({
        root: project.root,
        scale: project.scale,
        progression: args.progression,
        startBar,
        bars,
        density: args.density || 'medium',
        octave: Math.round(clamp(args.octave ?? 5, 3, 6)),
        velocity: clamp(args.velocity ?? 0.76, 0.3, 0.96),
        seed: Date.now() & 0xffff
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节旋律（${count} 音符）` };
  }

  if (name === 'generate_bass') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const startBar = Math.round(clamp(args.startBar ?? 0, 0, 250));
    const bars = Math.round(clamp(args.bars ?? Math.min(8, project.bars), 1, 128));
    let count = 0;
    mutate('AI 生成贝斯线', () => {
      const notes = generateBassNotes({
        root: project.root,
        scale: project.scale,
        progression: args.progression,
        startBar,
        bars,
        pattern: args.pattern || 'ballad',
        velocity: clamp(args.velocity ?? 0.74, 0.3, 0.96)
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节贝斯线（${count} 音符）` };
  }

  if (name === 'generate_drums') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标鼓轨。' };
    const startBar = Math.round(clamp(args.startBar ?? 0, 0, 250));
    const bars = Math.round(clamp(args.bars ?? Math.min(8, project.bars), 1, 128));
    let count = 0;
    mutate('AI 生成鼓组节奏', () => {
      const notes = generateDrumNotes({
        startBar,
        bars,
        style: args.style || 'ballad-soft',
        velocity: clamp(args.velocity ?? 0.72, 0.25, 0.96)
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节鼓组（${count} 打击音符）` };
  }

  if (name === 'edit_notes') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const pat = track.patterns[0];
    if (!pat) return { ok: false, error: '音轨缺少 Pattern。' };
    mutate('AI 编辑音符', () => {
      if (args.transpose) {
        const semi = Math.round(clamp(args.transpose, -24, 24));
        pat.notes.forEach((n) => { n.pitch = clamp(n.pitch + semi, 21, 108); });
      }
      if (args.velocityScale) {
        const sc = clamp(args.velocityScale, 0.2, 2.0);
        pat.notes.forEach((n) => { n.velocity = clamp(n.velocity * sc, 0.1, 1); });
      }
      if (args.durationScale) {
        const sc = clamp(args.durationScale, 0.25, 2.0);
        pat.notes.forEach((n) => { n.duration = clamp(n.duration * sc, 0.0625, 16); });
      }
      if (args.snapToScale) {
        const root = Number(project.root || 0);
        const scale = project.scale || 'major';
        pat.notes.forEach((n) => { n.pitch = snapPitchToScale(n.pitch, root, scale); });
      }
      if (args.humanize) {
        // KGStudio 式演奏人性化：按拍位强弱赋予自然呼吸感与微小偏移
        pat.notes.forEach((n, idx) => {
          const beatPos = ((n.start % 4) + 4) % 4;
          const accent = Math.abs(beatPos) < 0.05 ? 0.08 : (Math.abs(beatPos - 2) < 0.05 ? 0.04 : -0.04);
          const jitter = Math.sin((idx + 1) * 12.9898) * 0.055;
          n.velocity = clamp((n.velocity ?? 0.72) + accent + jitter, 0.22, 0.98);
          n.start = Math.max(0, Number((n.start + Math.cos((idx + 1) * 7.13) * 0.012).toFixed(4)));
        });
      }
      if (args.layerOctave === 12 || args.layerOctave === -12) {
        const extra = pat.notes.slice(0, 256).map((n) => ({
          id: uid(),
          start: n.start,
          pitch: clamp(n.pitch + args.layerOctave, 21, 108),
          duration: n.duration,
          velocity: clamp((n.velocity ?? 0.72) * 0.78, 0.18, 0.95)
        }));
        pat.notes.push(...extra);
      }
      if (Array.isArray(args.addNotes) && args.addNotes.length) {
        for (const item of args.addNotes.slice(0, 256)) {
          pat.notes.push({
            id: uid(),
            start: clamp(item.start, 0, project.bars * 4 - 0.0625),
            duration: clamp(item.duration, 0.0625, 16),
            pitch: Math.round(clamp(item.pitch, 21, 108)),
            velocity: clamp(item.velocity ?? 0.75, 0.1, 1)
          });
        }
        pat.notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      }
    });
    return { ok: true, summary: `已更新「${track.name}」的 MIDI 音符` };
  }

  if (name === 'configure_effects') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    mutate('AI 配置效果链', () => {
      if (args.preset) applyPreset(track, args.preset);
      const pedals = normalizePedals(track.pedals);
      if (typeof args.chorusOn === 'boolean') pedals.chorus.on = args.chorusOn;
      if (typeof args.delayOn === 'boolean') pedals.delay.on = args.delayOn;
      if (args.delayTime != null) pedals.delay.time = clamp(args.delayTime, 0.02, 1.2);
      if (args.delayMix != null) pedals.delay.mix = clamp(args.delayMix, 0, 1);
      if (args.eqLow != null || args.eqMid != null || args.eqHigh != null) {
        pedals.eq3.on = true;
        if (args.eqLow != null) pedals.eq3.low = clamp(args.eqLow, -18, 18);
        if (args.eqMid != null) pedals.eq3.mid = clamp(args.eqMid, -18, 18);
        if (args.eqHigh != null) pedals.eq3.high = clamp(args.eqHigh, -18, 18);
        applyPedalsToTrack(track, pedals, { syncEq3: true });
      } else {
        applyPedalsToTrack(track, pedals, { syncEq3: false });
      }
      track.mix = { ...(track.mix || {}) };
      if (args.compRatio != null) track.mix.compRatio = clamp(args.compRatio, 1, 20);
      if (args.reverbSend != null) {
        track.mix.send = clamp(args.reverbSend, 0, 1);
        track.pedals.reverb = { on: track.mix.send > 0.001 };
      }
      if (args.reverbModel || args.reverbSize) {
        project.reverb = reverbModelParams(args.reverbModel || project.reverb?.model || 'hall', args.reverbSize || project.reverb?.size || 'medium');
      }
    });
    return { ok: true, summary: `已配置「${track.name}」的效果器与空间混响` };
  }

  if (name === 'compose_full_song') {
    const style = args.style || 'jpop-ballad';
    const bpm = Math.round(clamp(args.bpm ?? (style === 'jpop-ballad' ? 76 : style === 'lofi' ? 84 : 112), 50, 180));
    const root = Math.round(clamp(args.root ?? 0, 0, 11));
    const scale = args.scale || 'major';
    const durationSeconds = Math.round(clamp(args.durationSeconds ?? 180, 30, 360));
    const title = String(args.title || '星光物语 · AI 原创编曲').slice(0, 100);
    const plan = planSongStructure({ bpm, durationSeconds, style });

    const instIds = Array.isArray(args.instruments) && args.instruments.length
      ? args.instruments.slice(0, 6)
      : ['grand-piano', 'strings', 'fingered-bass', 'standard-kit'];

    const trackSummary = [];
    mutate('AI 自主创作完整乐曲', () => {
      project.name = title;
      project.bpm = plan.bpm;
      project.bars = plan.totalBars;
      project.root = root;
      project.scale = scale;
      project.reverb = reverbModelParams(style === 'lofi' ? 'room' : 'hall', style === 'cinematic' ? 'large' : 'medium');

      const newTracks = [];
      const addPart = (instId, roleName, gain, pan, revSend) => {
        const inst = resolveInstrument(instId);
        const t = createTrack(
          roleName || inst.name,
          legacyTypeForInstrument(inst),
          plan.totalBars * 4
        );
        t.color = inst.color;
        t.voice = voiceFor(inst);
        t.gain = gain;
        t.pan = pan;
        t.mix = { ...(t.mix || {}), compRatio: 2.2, compThreshold: -18, send: revSend };
        const pedals = normalizePedals(t.pedals);
        pedals.reverb.on = revSend > 0.001;
        applyPedalsToTrack(t, pedals, { syncEq3: false });
        newTracks.push(t);
        return t;
      };

      const pianoTrack = addPart(instIds[0] || 'grand-piano', '原声钢琴 · 主旋律与和声', 0.82, -0.08, 0.24);
      const stringsTrack = instIds.includes('strings') || instIds.includes('violin')
        ? addPart(instIds.includes('violin') ? 'violin' : 'strings', '弦乐合奏 · 铺底', 0.62, 0.14, 0.34)
        : null;
      const bassTrack = instIds.includes('fingered-bass') || instIds.includes('synth-bass')
        ? addPart(instIds.includes('synth-bass') ? 'synth-bass' : 'fingered-bass', '指弹贝斯 · 低音', 0.72, 0, 0.06)
        : null;
      const drumTrack = instIds.includes('standard-kit') || instIds.includes('drums')
        ? addPart('standard-kit', '轻柔鼓组 · 律动', 0.68, 0, 0.10)
        : null;

      // 逐段落生成可编辑 MIDI 音符
      const pianoNotes = [];
      const stringsNotes = [];
      const bassNotes = [];
      const drumNotes = [];

      for (let idx = 0; idx < plan.sections.length; idx++) {
        const sec = plan.sections[idx];
        const isIntroOrOutro = sec.name === 'Intro' || sec.name === 'Outro';
        const isChorus = sec.name.includes('Chorus');

        // 钢琴左手伴奏 + 右手主旋律
        pianoNotes.push(...generateChordNotes({
          root, scale, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
          pattern: isChorus ? 'ballad' : 'arpeggio', octave: 4, velocity: 0.56 + sec.intensity * 0.14
        }));
        if (!isIntroOrOutro) {
          pianoNotes.push(...generateMelodyNotes({
            root, scale, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            octave: 5, density: isChorus ? 'medium' : 'sparse', velocity: 0.68 + sec.intensity * 0.16, seed: 300 + idx * 17
          }));
        }

        if (stringsTrack && sec.name !== 'Intro') {
          stringsNotes.push(...generateChordNotes({
            root, scale, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            pattern: 'pad', octave: 4, velocity: 0.45 + sec.intensity * 0.22
          }));
        }

        if (bassTrack && !isIntroOrOutro) {
          bassNotes.push(...generateBassNotes({
            root, scale, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            pattern: isChorus ? 'pop' : 'ballad', velocity: 0.64 + sec.intensity * 0.14
          }));
        }

        if (drumTrack && !isIntroOrOutro) {
          drumNotes.push(...generateDrumNotes({
            startBar: sec.startBar, bars: sec.bars,
            style: style === 'rock' ? 'rock' : style === 'lofi' ? 'lofi' : 'ballad-soft',
            velocity: 0.52 + sec.intensity * 0.22
          }));
        }
      }

      writeNotesToTrack(project, pianoTrack, pianoNotes, { startBar: 0, bars: plan.totalBars, replace: true });
      trackSummary.push(`${pianoTrack.name} (${pianoNotes.length} 音符)`);
      if (stringsTrack) {
        writeNotesToTrack(project, stringsTrack, stringsNotes, { startBar: 0, bars: plan.totalBars, replace: true });
        trackSummary.push(`${stringsTrack.name} (${stringsNotes.length} 音符)`);
      }
      if (bassTrack) {
        writeNotesToTrack(project, bassTrack, bassNotes, { startBar: 0, bars: plan.totalBars, replace: true });
        trackSummary.push(`${bassTrack.name} (${bassNotes.length} 音符)`);
      }
      if (drumTrack) {
        writeNotesToTrack(project, drumTrack, drumNotes, { startBar: 0, bars: plan.totalBars, replace: true });
        trackSummary.push(`${drumTrack.name} (${drumNotes.length} 音符)`);
      }

      project.tracks = newTracks;
      normalizeProject(project);
      chooseClip?.(pianoTrack.id, pianoTrack.clips[0]?.id);
    });

    return {
      ok: true,
      summary: `已生成完整可编辑工程「${title}」（${plan.totalBars} 小节 · 约 ${Math.round(plan.estimatedSeconds / 60 * 10) / 10} 分钟 · ${plan.bpm} BPM）：${trackSummary.join('、')}`,
      data: { title, plan, tracks: trackSummary }
    };
  }

  if (name === 'play_preview') {
    if (args.action === 'stop') {
      ctx.stopAudio?.();
      return { ok: true, summary: '已停止播放' };
    }
    const bar = Math.round(clamp(args.startBar ?? 0, 0, Math.max(0, project.bars - 1)));
    await ctx.playAtBar?.(bar);
    return { ok: true, summary: `已从第 ${bar + 1} 小节开始播放试听` };
  }

  if (name === 'undo_redo') {
    if (args.action === 'redo') { ctx.redo?.(); return { ok: true, summary: '已执行重做' }; }
    ctx.undo?.();
    return { ok: true, summary: '已执行撤销' };
  }

  if (name === 'save_or_export') {
    await ctx.saveOrExport?.(args.format || 'project');
    return { ok: true, summary: `已触发 ${args.format || 'project'} 保存/导出` };
  }

  return { ok: false, error: `未知工具：${name}` };
}

/**
 * 本地意图解析器（免 API 快速体验模式 / 离线自主创作兜底）
 * 让用户即使暂未配置 DeepSeek API Key，也能测试自然语言/语音驱动本地乐理引擎创作。
 */
export function parseLocalIntent(text) {
  const q = String(text || '').trim();
  const lower = q.toLowerCase();
  if (/撤销|undo/i.test(q)) return { tool: 'undo_redo', args: { action: 'undo' }, label: '撤销上一步' };
  if (/重做|redo/i.test(q)) return { tool: 'undo_redo', args: { action: 'redo' }, label: '重做上一步' };
  if (/停止播放|暂停|stop/i.test(q)) return { tool: 'play_preview', args: { action: 'stop' }, label: '停止播放' };
  if (/播放|试听|play/i.test(q)) return { tool: 'play_preview', args: { action: 'play', startBar: 0 }, label: '开始播放试听' };

  // 自动创作整首乐曲
  if (/创作|写一首|生成一首|compose|纯音乐|抒情|日系/i.test(q)) {
    const minsMatch = q.match(/([一二两三四五\d]+)\s*分钟/);
    const cnNum = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 };
    const mins = minsMatch ? (cnNum[minsMatch[1]] || Number(minsMatch[1]) || 3) : 2;
    const style = /摇滚|rock/i.test(q) ? 'rock' : /低保真|lofi|lo-fi/i.test(q) ? 'lofi' : /电影|史诗|cinematic/i.test(q) ? 'cinematic' : /流行|pop/i.test(q) && !/日系|抒情/i.test(q) ? 'pop' : 'jpop-ballad';
    const instruments = [];
    if (/钢琴|piano/i.test(q) || !instruments.length) instruments.push('grand-piano');
    if (/弦乐|小提琴|strings|violin/i.test(q)) instruments.push(/小提琴|violin/i.test(q) ? 'violin' : 'strings');
    if (/贝斯|bass/i.test(q)) instruments.push('fingered-bass');
    if (/鼓|drum|打击/i.test(q)) instruments.push('standard-kit');
    if (instruments.length === 1) instruments.push('strings', 'fingered-bass', 'standard-kit');
    const bpmMatch = q.match(/(\d{2,3})\s*bpm/i);
    return {
      tool: 'compose_full_song',
      args: {
        title: /日系|抒情/.test(q) ? '樱风微光 · 日系抒情纯音乐' : 'AI 创作草稿',
        style,
        bpm: bpmMatch ? Number(bpmMatch[1]) : (style === 'jpop-ballad' ? 76 : style === 'lofi' ? 84 : 110),
        root: /小调|minor/i.test(q) ? 9 : 0,
        scale: /小调|minor/i.test(q) ? 'minor' : 'major',
        durationSeconds: Math.min(300, Math.max(60, mins * 60)),
        instruments
      },
      label: `自主创作 ${mins} 分钟 ${style} 完整工程`
    };
  }

  // 修改 BPM
  const bpmOnly = q.match(/(?:速度|bpm|节奏).*?(\d{2,3})|(\d{2,3})\s*bpm/i);
  if (bpmOnly) {
    const bpm = Number(bpmOnly[1] || bpmOnly[2]);
    return { tool: 'set_project_settings', args: { bpm }, label: `设置速度为 ${bpm} BPM` };
  }

  // 添加乐器音轨
  if (/添加|新建|加入|增加/.test(q) && /(钢琴|吉他|贝斯|鼓|小提琴|弦乐|小号|萨克斯|长笛|合成)/.test(q)) {
    const map = [
      [/电钢琴/, 'electric-piano', '电钢琴'],
      [/钢琴/, 'grand-piano', '原声钢琴'],
      [/失真吉他/, 'distortion-guitar', '失真吉他'],
      [/吉他/, 'clean-guitar', '电吉他'],
      [/贝斯/, 'fingered-bass', '指弹贝斯'],
      [/鼓/, 'standard-kit', '标准鼓组'],
      [/小提琴/, 'violin', '小提琴'],
      [/弦乐/, 'strings', '弦乐合奏'],
      [/小号/, 'trumpet', '小号'],
      [/萨克斯/, 'alto-sax', '中音萨克斯'],
      [/长笛/, 'flute', '长笛'],
      [/合成/, 'saw-lead', '合成主音']
    ];
    const hit = map.find(([re]) => re.test(q));
    if (hit) return { tool: 'create_track', args: { instrumentId: hit[1], name: hit[2] }, label: `添加音轨：${hit[2]}` };
  }

  if (lower.includes('reverb') || /混响/.test(q)) {
    return { tool: 'configure_effects', args: { reverbModel: /大厅|hall/i.test(q) ? 'hall' : 'plate', reverbSend: 0.32 }, label: '开启空间混响' };
  }
  return null;
}
