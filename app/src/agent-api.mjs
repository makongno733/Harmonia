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

export const MAX_AGENT_STEPS = 10;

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

/** 供 OpenAI / DeepSeek function-calling 使用的标准工具定义 */
export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_project_state',
      description: '读取当前 Harmonia 音乐工程状态（作品名、BPM、小节数、调性、全部音轨、选中音轨与选中音符数量）。',
      parameters: { type: 'object', properties: {}, required: [] }
    }
  },
  {
    type: 'function',
    function: {
      name: 'analyze_track',
      description: '分析指定音轨的 MIDI 音符范围、数量与分布。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string', description: '音轨 ID（省略则分析当前选中音轨）' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'set_project_settings',
      description: '修改工程的基础参数：作品名称、速度 BPM（30-300）、总小节数（1-256）、主音 root（0=C..11=B）和音阶 scale。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          bpm: { type: 'number', minimum: 30, maximum: 300 },
          bars: { type: 'integer', minimum: 1, maximum: 256 },
          root: { type: 'integer', minimum: 0, maximum: 11 },
          scale: { type: 'string', enum: ['major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'pentatonic', 'minor-pentatonic'] }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_track',
      description: '创建一条新的 MIDI 乐器音轨并自动匹配像素乐器与音源。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '音轨名称，如“原声钢琴”“弦乐合奏”' },
          instrumentId: {
            type: 'string',
            description: '内置乐器 ID：grand-piano, electric-piano, drawbar-organ, nylon-guitar, steel-guitar, clean-guitar, distortion-guitar, fingered-bass, synth-bass, violin, strings, trumpet, alto-sax, flute, square-lead, saw-lead, warm-pad, polysynth, standard-kit'
          },
          gain: { type: 'number', minimum: 0, maximum: 1 },
          pan: { type: 'number', minimum: -1, maximum: 1 }
        },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_track',
      description: '修改指定音轨的名称、MIDI 乐器、静音、独奏、保护锁定、音量或声像。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          name: { type: 'string' },
          instrumentId: { type: 'string' },
          mute: { type: 'boolean' },
          solo: { type: 'boolean' },
          locked: { type: 'boolean' },
          gain: { type: 'number', minimum: 0, maximum: 1 },
          pan: { type: 'number', minimum: -1, maximum: 1 }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'delete_track',
      description: '删除指定音轨（破坏性操作，执行前会弹窗/在面板请求用户确认）。',
      parameters: {
        type: 'object',
        properties: { trackId: { type: 'string' } },
        required: ['trackId']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_chords',
      description: '使用本地乐理引擎在指定音轨生成声部进行优化的和弦伴奏（柱式、分解、抒情钢琴或铺底）。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer', minimum: 0 },
          bars: { type: 'integer', minimum: 1, maximum: 128 },
          progression: { type: 'string', description: '罗马数字和弦进行，如 IVmaj7-V7-iiim7-vim7 或风格名 jpop-ballad / royal-road / canon / lofi / pop' },
          pattern: { type: 'string', enum: ['ballad', 'block', 'arpeggio', 'pad'] },
          octave: { type: 'integer', minimum: 2, maximum: 6 },
          velocity: { type: 'number', minimum: 0.2, maximum: 0.95 },
          replace: { type: 'boolean', description: '是否替换该小节范围内已有音符' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_melody',
      description: '使用本地乐理引擎在指定音轨生成带乐句呼吸与和弦音锚定的主旋律。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer', minimum: 0 },
          bars: { type: 'integer', minimum: 1, maximum: 128 },
          progression: { type: 'string' },
          density: { type: 'string', enum: ['sparse', 'medium', 'dense'] },
          octave: { type: 'integer', minimum: 3, maximum: 6 },
          velocity: { type: 'number', minimum: 0.3, maximum: 0.96 },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_bass',
      description: '使用本地乐理引擎在指定音轨生成贝斯线。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer', minimum: 0 },
          bars: { type: 'integer', minimum: 1, maximum: 128 },
          progression: { type: 'string' },
          pattern: { type: 'string', enum: ['ballad', 'root', 'pop', 'octave'] },
          velocity: { type: 'number', minimum: 0.3, maximum: 0.96 },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_drums',
      description: '使用本地鼓组引擎在鼓轨生成带每 4 小节加花的 GM 打击乐节奏型。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer', minimum: 0 },
          bars: { type: 'integer', minimum: 1, maximum: 128 },
          style: { type: 'string', enum: ['ballad-soft', 'pop', 'lofi', 'rock', 'jpop'] },
          velocity: { type: 'number', minimum: 0.25, maximum: 0.96 },
          replace: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'edit_notes',
      description: '对指定音轨的音符进行移调、力度缩放或时值缩放，或直接添加若干音符。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          transpose: { type: 'integer', minimum: -24, maximum: 24 },
          velocityScale: { type: 'number', minimum: 0.2, maximum: 2.0 },
          durationScale: { type: 'number', minimum: 0.25, maximum: 2.0 },
          addNotes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                start: { type: 'number', minimum: 0 },
                duration: { type: 'number', minimum: 0.0625 },
                pitch: { type: 'integer', minimum: 21, maximum: 108 },
                velocity: { type: 'number', minimum: 0.1, maximum: 1 }
              },
              required: ['start', 'duration', 'pitch']
            }
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_effects',
      description: '配置指定音轨的单块效果器链（支持 preset、comp、amp、chorus、phaser、tremolo、delay、eq3、reverb send/model/size）。',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          preset: { type: 'string', enum: ['clean', 'warm', 'blues', 'crunch', 'lead', 'fuzz', 'ambient', 'lofi', 'bypass'] },
          reverbSend: { type: 'number', minimum: 0, maximum: 1 },
          reverbModel: { type: 'string', enum: ['room', 'hall', 'plate', 'chamber', 'spring', 'gated'] },
          reverbSize: { type: 'string', enum: ['small', 'medium', 'large'] },
          chorusOn: { type: 'boolean' },
          delayOn: { type: 'boolean' },
          delayTime: { type: 'number', minimum: 0.02, maximum: 1.2 },
          delayMix: { type: 'number', minimum: 0, maximum: 1 },
          eqLow: { type: 'number', minimum: -18, maximum: 18 },
          eqMid: { type: 'number', minimum: -18, maximum: 18 },
          eqHigh: { type: 'number', minimum: -18, maximum: 18 },
          compRatio: { type: 'number', minimum: 1, maximum: 20 }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'compose_full_song',
      description: '自主创作完整多段落、多轨可编辑 MIDI 工程（自动规划 Intro/Verse/Chorus/Bridge/Outro，创建钢琴/弦乐/贝斯/鼓组等声部并配置效果与初步混音）。',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: '作品名称' },
          style: { type: 'string', enum: ['jpop-ballad', 'royal-road', 'lofi', 'pop', 'cinematic', 'rock', 'canon'] },
          bpm: { type: 'integer', minimum: 50, maximum: 180 },
          root: { type: 'integer', minimum: 0, maximum: 11 },
          scale: { type: 'string', enum: ['major', 'minor', 'dorian', 'lydian'] },
          durationSeconds: { type: 'integer', minimum: 30, maximum: 360 },
          instruments: {
            type: 'array',
            items: { type: 'string' },
            description: '需要的乐器 ID 列表，例如 ["grand-piano", "strings", "fingered-bass", "standard-kit"]'
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'play_preview',
      description: '控制 Harmonia 播放或暂停试听指定小节。',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['play', 'stop'] },
          startBar: { type: 'integer', minimum: 0 }
        },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'undo_redo',
      description: '执行一次撤销（undo）或重做（redo）。',
      parameters: {
        type: 'object',
        properties: { action: { type: 'string', enum: ['undo', 'redo'] } },
        required: ['action']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'save_or_export',
      description: '触发工程保存或打开 MIDI/WAV 导出对话框。',
      parameters: {
        type: 'object',
        properties: { format: { type: 'string', enum: ['project', 'midi', 'wav'] } },
        required: ['format']
      }
    }
  }
];

export const AGENT_SYSTEM_PROMPT = `你是 Harmonia（和律）音乐工作站内置的 AI 音乐创作与操作 Agent。
你的职责是理解用户的自然语言或语音创作需求，通过调用 Harmonia 提供的结构化工具完成真实工程编辑、编曲、混音与自主创作。

核心原则：
1. 不要手写大量原始 MIDI 音符，优先调用 generate_chords / generate_melody / generate_bass / generate_drums / compose_full_song 等本地乐理引擎工具。
2. 当用户要求创作完整乐曲（例如“创作一首三分钟的日系抒情纯音乐，以钢琴为主，加入弦乐、贝斯和轻柔鼓组”）时，优先调用 compose_full_song，然后根据需要微调效果器或播放试听。
3. 在修改现有工程前，先调用 get_project_state 了解当前音轨、调性、速度和选区。
4. 保持回答简洁清晰（中文），向用户说明已完成的具体操作、乐理思路，并提醒随时可以按 ⌘Z / Ctrl+Z 撤销或继续提出修改意见。`;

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
