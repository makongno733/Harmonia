// HARMONIA Super Music Agent 2.0 API
// 36 项全栈 DAW 结构化工具 + 紧凑乐谱视觉感知（read_notes）+ 真实频谱/LUFS 听觉感知（analyze_mix_audio）
// + 持久化创作白板（Song Blueprint）+ 六维 0-100 严苛乐评自检 + 安全护栏与费用透明化。
// 严格禁止任意系统命令执行；所有工程变更均纳入 Harmonia 现有 undo/redo 历史系统。

import { uid, createTrack, createVocalTrack, eventsForProject, normalizeProject, sortAutomation } from './model.mjs';
import { SCALES, scaleId, isScaleId } from './scales.mjs';
import { INSTRUMENTS, getInstrument, voiceFor } from './instruments.mjs';
import { normalizePedals, applyPedalsToTrack, applyPreset } from './pedals.mjs';
import { presetBands, makeBand, normalizeBands, responseAt } from './eq.mjs';
import { reverbModelParams } from './reverb.mjs';
import { presetStyleFor, normalizeVocalStyle } from './vocal/pitch.mjs';
import { applyMelodyneMacro } from './melodyne.mjs';
import {
  NOTE_NAMES,
  SCALE_INTERVALS,
  midiToNoteName,
  noteNameToMidi,
  parseCompactMotif,
  serializeNotesCompact,
  generateChordNotes,
  generateMelodyNotes,
  developMotifNotes,
  generateCounterMelodyNotes,
  generateBassNotes,
  generateDrumNotes,
  planSongStructure
} from './music-theory.mjs';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));
const canonicalScale = (raw, fallback = 'major') => {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (s === 'major' || s === 'minor' || SCALES[s]) return s;
  if (isScaleId(s)) return scaleId(s);
  return fallback;
};

export const MAX_AGENT_STEPS = 14;
export const MAX_CONTINUOUS_STEPS = 22;
export const MAX_FULL_ACCESS_STEPS = 30;

export const DESTRUCTIVE_TOOLS = new Set(['delete_track', 'reset_project', 'compose_full_song']);

/** DeepSeek / OpenAI / Claude / 本机模型参考单价（美元 / 百万 Token），用于调用成本透明化 */
export function estimateApiCost(usage, model = '') {
  if (!usage) return { promptTokens: 0, completionTokens: 0, totalTokens: 0, usd: 0 };
  const promptTokens = Number(usage.prompt_tokens || 0);
  const completionTokens = Number(usage.completion_tokens || 0);
  const totalTokens = Number(usage.total_tokens || (promptTokens + completionTokens));
  const m = String(model || '').toLowerCase();
  let inRate = 0.27;
  let outRate = 1.10;
  if (m.includes('reasoner') || m.includes('r1')) { inRate = 0.55; outRate = 2.19; }
  else if (m.includes('gpt-4o-mini')) { inRate = 0.15; outRate = 0.60; }
  else if (m.includes('gpt-4o')) { inRate = 2.50; outRate = 10.0; }
  else if (m.includes('claude')) { inRate = 3.00; outRate = 15.0; }
  else if (m.includes('local') || m.includes('ollama') || m.includes('qwen') || m.includes('llama') || m.includes('lmstudio')) { inRate = 0; outRate = 0; }
  const usd = (promptTokens / 1e6) * inRate + (completionTokens / 1e6) * outRate;
  return { promptTokens, completionTokens, totalTokens, usd };
}

/** 36 项全栈 DAW OpenAI / DeepSeek function-calling 工具定义（极紧凑 schema 省 Token） */
export const AGENT_TOOLS = [
  // === 1. 感知（眼睛 + 耳朵） ===
  {
    type: 'function',
    function: {
      name: 'get_project_state',
      description: '读取工程总览、音轨、段落标记与创作蓝图',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_notes',
      description: '读取指定音轨与小节范围内的真实音符、节奏与歌词（紧凑乐谱）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'analyze_track',
      description: '深度分析音轨音域、密度、节奏与音符摘要',
      parameters: { type: 'object', properties: { trackId: { type: 'string' } } }
    }
  },
  {
    type: 'function',
    function: {
      name: 'inspect_selection',
      description: '读取用户当前选中的音轨、音符与循环范围',
      parameters: { type: 'object', properties: {} }
    }
  },
  {
    type: 'function',
    function: {
      name: 'analyze_mix_audio',
      description: '听觉频谱分析：检测5频段能量、LUFS响度、True Peak削波、立体声宽度与频段掩蔽',
      parameters: {
        type: 'object',
        properties: {
          startBar: { type: 'integer' },
          bars: { type: 'integer' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'audit_musical_quality',
      description: '运行六维0-100严苛乐评与声学质检，列出具体修复清单',
      parameters: {
        type: 'object',
        properties: { goal: { type: 'string' } }
      }
    }
  },
  // === 2. 蓝图与工程结构（防失忆） ===
  {
    type: 'function',
    function: {
      name: 'set_song_blueprint',
      description: '写入持久化创作白板（曲风/调性/进行/核心动机/段落规划），防多轮失忆',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          style: { type: 'string' },
          bpm: { type: 'number' },
          key: { type: 'string' },
          progression: { type: 'string' },
          coreMotif: { type: 'string' },
          sections: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' }
        }
      }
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
          scale: { type: 'string', enum: ['major', 'minor', 'ionian', 'aeolian', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'pentatonicMajor', 'pentatonicMinor'] }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'set_section_markers',
      description: '在时间轴写入段落标记（Intro/Verse/Chorus/Bridge/Outro）',
      parameters: {
        type: 'object',
        properties: {
          markers: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                bar: { type: 'integer' },
                color: { type: 'string' }
              }
            }
          }
        },
        required: ['markers']
      }
    }
  },
  // === 3. 音色检索与轨道管理 ===
  {
    type: 'function',
    function: {
      name: 'search_instruments',
      description: '检索61+内置乐器ID（支持中文/英文/风格标签如东方/ZUN/民族/铜管/合成）',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          category: { type: 'string' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'create_track',
      description: '新建MIDI乐器音轨（支持全部61+乐器含zun-trumpet/koto/shamisen/shakuhachi等）',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          instrumentId: { type: 'string' },
          gain: { type: 'number' },
          pan: { type: 'number' },
          stereoWidth: { type: 'number' },
          busGroup: { type: 'string' }
        },
        required: ['name']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'update_track',
      description: '改音轨名/乐器/静音/独奏/音量(0-2)/声像(-1..1)/立体声宽度(0-2)/反相/编组',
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
          pan: { type: 'number' },
          stereoWidth: { type: 'number' },
          phaseInvert: { type: 'boolean' },
          busGroup: { type: 'string' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'duplicate_track',
      description: '克隆音轨做叠轨加厚（支持八度偏移与左右声像展开）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          newName: { type: 'string' },
          instrumentId: { type: 'string' },
          transpose: { type: 'integer' },
          pan: { type: 'number' },
          gainScale: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'delete_track',
      description: '删除音轨(非Full Access需确认)',
      parameters: { type: 'object', properties: { trackId: { type: 'string' } }, required: ['trackId'] }
    }
  },
  // === 4. 精准动机作曲与本地乐理 2.0 ===
  {
    type: 'function',
    function: {
      name: 'write_motif_notes',
      description: '精准写入大模型创作的核心旋律/和弦动机（紧凑记法如"E5:0.5 G5:0.5 A5:1 B5:1.5|き R:0.5"），可选自动发展整段',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          motif: { type: 'string', description: '紧凑音符串，如 "E5:0.5 G5:0.5 A5:1 / B5:1.5 A5:0.5 G5:2"' },
          startBar: { type: 'integer' },
          developAcrossBars: { type: 'integer', description: '可选：按A-A\'-B-A\'\'将该动机发展展开的小节数' },
          progression: { type: 'string' },
          velocity: { type: 'number' },
          replace: { type: 'boolean' }
        },
        required: ['motif']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'patch_notes',
      description: '对指定小节区间精准增删改音符（支持移调/量化/连奏/扫弦/清空区间）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          clearRange: { type: 'boolean' },
          addMotif: { type: 'string' },
          transpose: { type: 'integer' },
          velocityDelta: { type: 'number' },
          quantizeGrid: { type: 'number' },
          legato: { type: 'boolean' },
          strumStep: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_chords',
      description: '本地引擎生成和弦伴奏（含ballad/arpeggio/touhou-arp/guitar-strum/syncopated-jpop/power-chords/edm-stabs/orchestral/pad）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          style: { type: 'string' },
          pattern: { type: 'string', enum: ['ballad', 'block', 'arpeggio', 'pad', 'touhou-arp', 'guitar-strum', 'syncopated-jpop', 'citypop', 'power-chords', 'edm-stabs', 'orchestral'] },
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
      description: '本地动机引擎生成主旋律（支持轮廓contour与自定义motif）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          style: { type: 'string' },
          density: { type: 'string', enum: ['sparse', 'medium', 'dense'] },
          contour: { type: 'string', enum: ['arch', 'ascending', 'touhou-heroic'] },
          motif: { type: 'string' },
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
      name: 'generate_counter_melody',
      description: '根据参考主旋律轨自动编织三度/六度/呼吸对位副旋律或弦乐副线',
      parameters: {
        type: 'object',
        properties: {
          sourceTrackId: { type: 'string' },
          targetTrackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          intervalSteps: { type: 'integer', description: '音阶级数偏移，如 -2(下三度) / +2(上三度) / -4(下五度)' },
          velocity: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'generate_bass',
      description: '本地引擎生成贝斯线（含ballad/pop/octave/touhou-gallop/walking/slap-funk/sub-808）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          progression: { type: 'string' },
          pattern: { type: 'string', enum: ['ballad', 'root', 'pop', 'octave', 'touhou-gallop', 'walking', 'slap-funk', 'sub-808'] },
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
      description: '本地引擎生成12+风格鼓组（含touhou/edm/vocaloid/jazz/citypop/trap/cinematic/rock/jpop/lofi/ballad-soft）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          style: { type: 'string', enum: ['ballad-soft', 'pop', 'lofi', 'rock', 'jpop', 'touhou', 'edm', 'vocaloid', 'jazz', 'citypop', 'trap', 'cinematic'] },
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
      description: '移调/力度/时值/人性化/修复离调/叠八度（支持限定startBar与bars区间）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' },
          transpose: { type: 'integer' },
          velocityScale: { type: 'number' },
          durationScale: { type: 'number' },
          humanize: { type: 'boolean' },
          snapToScale: { type: 'boolean' },
          layerOctave: { type: 'integer' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'compose_full_song',
      description: '自主创作完整多段落多轨MIDI工程（含段落标记/动机旋律/专业混音）',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          style: { type: 'string', enum: ['jpop-ballad', 'royal-road', 'lofi', 'pop', 'cinematic', 'rock', 'canon', 'touhou', 'vocaloid', 'citypop', 'edm', 'trap', 'epic-sawano', 'ghibli', 'jazz'] },
          bpm: { type: 'integer' },
          root: { type: 'integer' },
          scale: { type: 'string', enum: ['major', 'minor', 'ionian', 'aeolian', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'pentatonicMajor', 'pentatonicMinor'] },
          durationSeconds: { type: 'integer' },
          instruments: { type: 'array', items: { type: 'string' } },
          motif: { type: 'string', description: '可选：自定义核心主旋律紧凑动机' }
        }
      }
    }
  },
  // === 5. 歌声合成、填词与 Melodyne 调校 ===
  {
    type: 'function',
    function: {
      name: 'create_vocal_track',
      description: '新建AI歌声主唱轨（带旋律、任意语种歌词与SynthV/疾走电音自动调音预设）',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          language: { type: 'string', enum: ['ja', 'zh', 'en'] },
          preset: { type: 'string', enum: ['synthv-ai', 'hyperpop', 'yoasobi', 'clear-lead', 'ballad', 'guofeng', 'ethereal', 'whisper-asmr', 'rock', 'opera-drama', 'rnb-soul', 'jazz-citypop', 'hard-tune', 'source'] },
          motif: { type: 'string', description: '带歌词的紧凑旋律串，如 "E4:0.5|き F#4:0.5|み G4:1|の"' },
          lyrics: { type: 'string', description: '若无motif时按音节分配的歌词文本' },
          startBar: { type: 'integer' },
          bars: { type: 'integer' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'set_vocal_lyrics',
      description: '为歌声轨写入或更新歌词与演唱语种（自动逐音符分词填词）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          lyrics: { type: 'string' },
          language: { type: 'string', enum: ['ja', 'zh', 'en'] },
          startBar: { type: 'integer' }
        },
        required: ['lyrics']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_vocal_tuning',
      description: '配置SynthV/疾走电音自动调音预设、颤音/气声/张力与Melodyne宏观修音',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          preset: { type: 'string', enum: ['synthv-ai', 'hyperpop', 'yoasobi', 'clear-lead', 'ballad', 'guofeng', 'ethereal', 'whisper-asmr', 'rock', 'opera-drama', 'rnb-soul', 'jazz-citypop', 'hard-tune', 'source'] },
          autoScoop: { type: 'boolean' },
          vibratoDepth: { type: 'number' },
          breathiness: { type: 'number' },
          tension: { type: 'number' },
          melodynePitchCenter: { type: 'number', description: '0-1 音准中心吸附强度' },
          melodyneDriftFix: { type: 'number', description: '0-1 音高稳定修正' },
          snapToScale: { type: 'boolean' }
        }
      }
    }
  },
  // === 6. 旗舰效果链（BOSS / FabFilter Pro-Q / FL Soundgoodizer / Master） ===
  {
    type: 'function',
    function: {
      name: 'configure_effects',
      description: '配置BOSS单块效果链与混响（门限/压缩/失真/合唱/相位/颤音/延迟/混响）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          preset: { type: 'string', enum: ['clean', 'warm', 'blues', 'crunch', 'lead', 'fuzz', 'ambient', 'lofi', 'bypass'] },
          gateOn: { type: 'boolean' },
          compOn: { type: 'boolean' },
          compRatio: { type: 'number' },
          ampOn: { type: 'boolean' },
          ampDrive: { type: 'number' },
          chorusOn: { type: 'boolean' },
          phaserOn: { type: 'boolean' },
          tremoloOn: { type: 'boolean' },
          delayOn: { type: 'boolean' },
          delayTime: { type: 'number' },
          delayMix: { type: 'number' },
          eqLow: { type: 'number' },
          eqMid: { type: 'number' },
          eqHigh: { type: 'number' },
          reverbSend: { type: 'number' },
          reverbModel: { type: 'string', enum: ['room', 'hall', 'plate', 'chamber', 'spring', 'gate'] },
          reverbSize: { type: 'string', enum: ['small', 'medium', 'large'] }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_proq_eq',
      description: '配置FabFilter Pro-Q 8段参数均衡（一键预设或精确频点/增益/Q节点）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          preset: { type: 'string', enum: ['flat', 'vocal', 'warm', 'air', 'deMud', 'piano', 'drums'] },
          bands: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', enum: ['bell', 'lowshelf', 'highshelf', 'lowcut', 'highcut', 'notch'] },
                freq: { type: 'number' },
                gain: { type: 'number' },
                q: { type: 'number' }
              }
            }
          }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_soundgoodizer',
      description: '配置FL Studio Soundgoodizer多段激励器（模式A/B/C/D与强度0-1，可作用于单轨或主总线）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string', description: '留空或传"master"作用于主总线' },
          on: { type: 'boolean' },
          mode: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
          amount: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_master_bus',
      description: '配置主总线增益、主总线Soundgoodizer、空间混响型号与防削波安全余量',
      parameters: {
        type: 'object',
        properties: {
          gain: { type: 'number' },
          reverbModel: { type: 'string', enum: ['room', 'hall', 'plate', 'chamber', 'spring', 'gate'] },
          reverbSize: { type: 'string', enum: ['small', 'medium', 'large'] },
          goodizerOn: { type: 'boolean' },
          goodizerMode: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
          goodizerAmount: { type: 'number' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'auto_mix_project',
      description: '一键执行广播级全工程智能混音（增益分层、声场展开、Pro-Q避让、人声突出、混响分配）',
      parameters: {
        type: 'object',
        properties: {
          targetStyle: { type: 'string' },
          masterGoodizer: { type: 'boolean' }
        }
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'configure_insert_rack',
      description: '编排或旁通混音台单轨Insert FX机架槽（如排序/开关 proq/goodizer/comp/amp/chorus/delay/reverb）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          slots: { type: 'array', items: { type: 'string' } }
        }
      }
    }
  },
  // === 7. 自动化与播放导出 ===
  {
    type: 'function',
    function: {
      name: 'write_automation',
      description: '写入平滑自动化曲线（如Intro渐入/Pre-Chorus推升/Outro淡出，支持gain/pan/send）',
      parameters: {
        type: 'object',
        properties: {
          trackId: { type: 'string' },
          param: { type: 'string', enum: ['volume', 'gain', 'pan', 'send'] },
          points: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                bar: { type: 'number' },
                value: { type: 'number' }
              }
            }
          }
        },
        required: ['param', 'points']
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

/**
 * 按用户意图智能裁剪工具子集：
 * - 单一简单意图（如加混响）控制在 ≤ 4 工具，极致省 Token；
 * - 深度编曲/混音/歌声/质检场景精准配备完整工具链；
 * - Full Access 自动开放全部 36 项工具。
 */
export function selectToolsForPrompt(prompt = '', mode = 'chat') {
  const q = String(prompt || '').toLowerCase();
  const pick = new Set();

  const isSimpleFx = /效果|混响|延迟|失真|压缩|合唱|均衡|音色|混音|声像|reverb|delay|eq|comp|amp|chorus|mix|soundgoodizer|pro-q|boss|母带|lufs/.test(q);
  const isCompose = mode === 'auto' || /创作|写一首|整首|纯音乐|抒情|compose|song|编一首|东方|zun|日系|摇滚|爵士|电子|史诗|吉卜力|citypop|yoasobi|术力口/.test(q);
  const isVocal = /歌声|主唱|填词|歌词|唱歌|人声|melodyne|synthv|teto|重音|chiaki|术力口|调音|修音|颤音|气声/.test(q);
  const isNotes = /和弦|旋律|贝斯|鼓|节奏|伴奏|动机|副旋律|chord|melody|bass|drum|音轨|添加|新建|加一条|第\s*\d+\s*小节/.test(q);
  const isEdit = /移调|力度|时值|音量|静音|独奏|删除|改名|bpm|速度|调性|分析|修改|改一下|自动化|渐强|淡出|transpose|mute|solo|delete/.test(q);
  const isAudit = /检查|质检|评价|打分|改进|优化|哪里不好|审听|polish|audit|review/.test(q);
  const isTransport = /播放|试听|停止|撤销|重做|保存|导出|play|stop|undo|export/.test(q);

  if (isSimpleFx && !isCompose && !isVocal && !isNotes && !isAudit) {
    ['analyze_mix_audio', 'configure_effects', 'configure_proq_eq', 'configure_soundgoodizer'].forEach((n) => pick.add(n));
    return AGENT_TOOLS.filter((t) => pick.has(t.function.name));
  }
  if (isCompose) {
    [
      'set_song_blueprint', 'set_project_settings', 'set_section_markers', 'search_instruments',
      'compose_full_song', 'create_track', 'update_track', 'duplicate_track',
      'write_motif_notes', 'generate_chords', 'generate_melody', 'generate_counter_melody', 'generate_bass', 'generate_drums',
      'configure_effects', 'configure_proq_eq', 'configure_soundgoodizer', 'auto_mix_project',
      'write_automation', 'analyze_mix_audio', 'audit_musical_quality', 'play_preview'
    ].forEach((n) => pick.add(n));
  }
  if (isVocal) {
    [
      'read_notes', 'create_vocal_track', 'set_vocal_lyrics', 'configure_vocal_tuning',
      'write_motif_notes', 'configure_proq_eq', 'configure_soundgoodizer', 'configure_effects', 'analyze_mix_audio'
    ].forEach((n) => pick.add(n));
  }
  if (isSimpleFx) {
    ['analyze_mix_audio', 'configure_effects', 'configure_proq_eq', 'configure_soundgoodizer', 'configure_master_bus', 'auto_mix_project', 'update_track'].forEach((n) => pick.add(n));
  }
  if (isNotes) {
    ['read_notes', 'search_instruments', 'create_track', 'update_track', 'write_motif_notes', 'patch_notes', 'generate_chords', 'generate_melody', 'generate_counter_melody', 'generate_bass', 'generate_drums'].forEach((n) => pick.add(n));
  }
  if (isEdit) {
    ['read_notes', 'inspect_selection', 'analyze_track', 'update_track', 'edit_notes', 'patch_notes', 'write_automation', 'set_project_settings', 'delete_track'].forEach((n) => pick.add(n));
  }
  if (isAudit) {
    ['read_notes', 'analyze_mix_audio', 'audit_musical_quality', 'edit_notes', 'patch_notes', 'auto_mix_project', 'configure_proq_eq', 'configure_soundgoodizer', 'update_track'].forEach((n) => pick.add(n));
  }
  if (isTransport) {
    ['play_preview', 'undo_redo', 'save_or_export'].forEach((n) => pick.add(n));
  }
  if (pick.size === 0) {
    ['get_project_state', 'read_notes', 'create_track', 'update_track', 'write_motif_notes', 'generate_chords', 'generate_melody', 'generate_bass', 'generate_drums', 'configure_effects', 'compose_full_song', 'analyze_mix_audio'].forEach((n) => pick.add(n));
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
  const fenced = [...src.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (const m of fenced) {
    try { tryObj(JSON.parse(m[1].trim())); } catch {}
  }
  if (out.length) return out;
  // 括号配对扫描器：正确提取包含多层嵌套 args/数组/转义字符串的裸 JSON 工具调用
  for (let i = 0; i < src.length; i++) {
    if (src[i] !== '{') continue;
    let depth = 0;
    let inStr = false;
    let escNext = false;
    let end = -1;
    for (let j = i; j < src.length; j++) {
      const ch = src[j];
      if (escNext) { escNext = false; continue; }
      if (inStr) {
        if (ch === '\\') escNext = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) { end = j; break; }
      }
    }
    if (end > i) {
      const slice = src.slice(i, end + 1);
      if (/"(?:tool|name|function)"\s*:/.test(slice)) {
        try {
          tryObj(JSON.parse(slice));
          i = end;
        } catch {}
      }
    }
  }
  return out;
}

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
 * 听觉与频谱分析器（Agent 的「耳朵」）：
 * - 若传入真实渲染立体声 PCM（{ left, right, sampleRate }），计算真实能量 RMS/LUFS、True Peak、相位相关性与 5 频段 DFT 能量分布；
 * - 若无离线 PCM，基于工程所有音符基频+谐波泛音、乐器亮度画像、轨道增益/声像/Pro-Q EQ 频响/Soundgoodizer 激励做声学解析估计。
 */
export function analyzeMixAudio(project, { startBar = 0, bars = 8, pcm = null } = {}) {
  const tracks = (project?.tracks || []).filter((t) => !t.mute);
  const masterGain = Number(project?.masterGain ?? project?.master?.gain ?? 1);
  const sBeat = Math.max(0, Number(startBar) || 0) * 4;
  const eBeat = sBeat + Math.max(1, Number(bars) || Math.min(16, project?.bars || 8)) * 4;

  // 若提供了真实音频渲染缓冲，计算真实广播级指标
  if (pcm && pcm.left && pcm.left.length > 0) {
    const L = pcm.left;
    const R = pcm.right || L;
    const sr = pcm.sampleRate || 44100;
    let sumSq = 0;
    let peak = 0;
    let corrNum = 0;
    let corrL = 0;
    let corrR = 0;
    const step = Math.max(1, Math.floor(L.length / 48000));
    let count = 0;
    for (let i = 0; i < L.length; i += step) {
      const l = L[i];
      const r = R[i];
      const m = 0.5 * (l + r);
      sumSq += m * m;
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      corrNum += l * r;
      corrL += l * l;
      corrR += r * r;
      count += 1;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    const lufs = rms > 1e-6 ? Number((20 * Math.log10(rms) - 0.691).toFixed(1)) : -70;
    const truePeakDb = peak > 1e-6 ? Number((20 * Math.log10(peak)).toFixed(1)) : -70;
    const correlation = corrL > 1e-9 && corrR > 1e-9 ? Number((corrNum / Math.sqrt(corrL * corrR)).toFixed(2)) : 1;

    // 5 频段 Goertzel 能量采样
    const probeFreqs = { sub: 55, low: 150, lowMid: 420, mid: 1600, high: 6800 };
    const winN = Math.min(4096, L.length);
    const offset = Math.max(0, Math.floor((L.length - winN) * 0.35));
    const bandRaw = {};
    let totalBand = 1e-9;
    for (const [k, f] of Object.entries(probeFreqs)) {
      const w = (2 * Math.PI * f) / sr;
      const cosW = Math.cos(w);
      let s0 = 0; let s1 = 0; let s2 = 0;
      for (let i = 0; i < winN; i++) {
        const x = 0.5 * (L[offset + i] + R[offset + i]) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / winN));
        s0 = x + 2 * cosW * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      const pwr = Math.max(0, s1 * s1 + s2 * s2 - 2 * cosW * s1 * s2);
      bandRaw[k] = pwr;
      totalBand += pwr;
    }
    const bandsPct = Object.fromEntries(Object.entries(bandRaw).map(([k, v]) => [k, Math.round((v / totalBand) * 100)]));
    const warnings = [];
    if (truePeakDb > -0.3) warnings.push(`主总线削波风险（True Peak ${truePeakDb} dBTP），请降低总增益或过热音轨`);
    if (lufs < -22) warnings.push(`整体响度偏弱（${lufs} LUFS），可适度提升各轨增益或开启主总线 Soundgoodizer`);
    if (lufs > -7) warnings.push(`整体过载偏响（${lufs} LUFS），动态余量不足`);
    if (bandsPct.lowMid > 38) warnings.push(`低中频（250-600Hz）偏浑浊（占比 ${bandsPct.lowMid}%），建议给伴奏轨挂 Pro-Q deMud 高通`);
    if (bandsPct.high < 6) warnings.push(`高频空气感偏暗（占比 ${bandsPct.high}%），建议给主奏/人声提亮高频`);
    return { source: 'rendered-pcm', lufs, truePeakDb, crestFactorDb: Number((truePeakDb - lufs).toFixed(1)), correlation, bandsPct, warnings };
  }

  // 解析声学频谱估算（毫秒级，用于即时推理与 Node 无头测试）
  const bands = { sub: 0, low: 0, lowMid: 0, mid: 0, high: 0 };
  let totalPower = 0;
  let peakLinear = 0;
  let vocalMidEnergy = 0;
  let accompMidEnergy = 0;
  const pans = [];

  const bandOfFreq = (hz) => (hz < 85 ? 'sub' : hz < 250 ? 'low' : hz < 750 ? 'lowMid' : hz < 3200 ? 'mid' : 'high');

  for (const t of tracks) {
    const gain = clamp(t.gain ?? 0.72, 0, 2) * masterGain;
    const isDrum = t.instrument === 'drums' || (t.voice?.instrumentId || '').includes('kit');
    const isVocal = t.kind === 'vocal' || t.type === 'vocal' || t.instrument === 'vocal';
    const eqBands = t.mix?.bypassEq ? [] : normalizeBands(t.mix?.eq || []);
    const goodizer = t.pedals?.goodizer?.on ? clamp(t.pedals.goodizer.amount ?? 0.5, 0, 1) : 0;
    const notes = (t.patterns || []).flatMap((p) => p.notes || []).filter((n) => n.start >= sBeat - 0.01 && n.start < eBeat - 0.01);
    if (!notes.length) continue;
    pans.push(Number(t.pan || 0));

    const beatEnergy = new Map();
    for (const n of notes) {
      const vel = clamp(n.velocity ?? 0.72, 0.1, 1);
      const amp = gain * vel * (1 + goodizer * 0.25);
      const slot = Math.floor(n.start * 2);
      beatEnergy.set(slot, (beatEnergy.get(slot) || 0) + amp);

      const baseHz = isDrum
        ? (n.pitch <= 36 ? 62 : n.pitch <= 40 ? 220 : n.pitch <= 48 ? 160 : 6200)
        : 440 * Math.pow(2, ((n.pitch || 60) - 69) / 12);

      // 基频 + 前 4 阶泛音权重
      const harmonics = isDrum ? [[1, 1.0], [2.4, 0.45]] : [[1, 1.0], [2, 0.55], [3, 0.30], [4, 0.18 + goodizer * 0.2], [6, 0.10 + goodizer * 0.18]];
      for (const [h, hw] of harmonics) {
        const hz = baseHz * h;
        // responseAt 返回线性幅度增益（非 dB），能量按振幅平方缩放
        const eqGain = eqBands.length ? clamp(responseAt(eqBands, clamp(hz, 25, 18000), 44100), 0.01, 8) : 1;
        const eqPower = eqGain * eqGain;
        const e = amp * amp * hw * eqPower * Math.min(2, n.duration || 0.5);
        const bKey = bandOfFreq(hz);
        bands[bKey] += e;
        totalPower += e;
        if (bKey === 'mid') {
          if (isVocal) vocalMidEnergy += e;
          else if (!isDrum) accompMidEnergy += e;
        }
      }
    }
    for (const v of beatEnergy.values()) peakLinear = Math.max(peakLinear, v * 0.65);
  }

  const denom = Math.max(1e-6, totalPower);
  const bandsPct = Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, Math.round((v / denom) * 100)]));
  const rmsEst = Math.sqrt(totalPower / Math.max(8, (eBeat - sBeat) * 6));
  const lufs = rmsEst > 1e-5 ? Number(clamp(20 * Math.log10(rmsEst) - 6.5, -42, -3).toFixed(1)) : -60;
  const truePeakDb = peakLinear > 1e-5 ? Number(clamp(20 * Math.log10(peakLinear), -48, 6).toFixed(1)) : -60;
  const stereoSpread = pans.length >= 2 ? Number((Math.max(...pans) - Math.min(...pans)).toFixed(2)) : 0;
  const correlation = Number(clamp(1 - stereoSpread * 0.28, 0.25, 1).toFixed(2));
  const vocalMaskingRatio = vocalMidEnergy > 0 ? Number((accompMidEnergy / Math.max(1e-5, vocalMidEnergy)).toFixed(2)) : 0;

  const warnings = [];
  if (totalPower < 1e-4) warnings.push('指定小节区间内几乎静音，请检查是否有音符覆盖');
  if (truePeakDb > -0.3) warnings.push(`峰值过热（约 ${truePeakDb} dBTP），存在削波风险，请回调过高轨增益`);
  if (bandsPct.lowMid > 38) warnings.push(`低中频泥浊偏重（${bandsPct.lowMid}%），建议对非低音乐器启用 Pro-Q deMud 高通`);
  if (bandsPct.high < 6 && totalPower > 1e-4) warnings.push(`高频偏暗（${bandsPct.high}%），建议为主奏/人声提亮高频或开启 Soundgoodizer`);
  if (vocalMaskingRatio > 3.2) warnings.push(`伴奏中频对主唱人声掩蔽偏强（比值 ${vocalMaskingRatio}），建议人声挂 Pro-Q vocal 且伴奏稍降增益/拉开声像`);
  if (tracks.length >= 3 && stereoSpread < 0.2) warnings.push(`立体声场偏窄（展宽 ${stereoSpread}），建议将和弦/吉他/弦乐左右错位排布`);

  return {
    source: 'spectral-model',
    lufs,
    truePeakDb,
    crestFactorDb: Number(Math.max(0, truePeakDb - lufs).toFixed(1)),
    correlation,
    stereoSpread,
    bandsPct,
    vocalMaskingRatio,
    warnings
  };
}

/**
 * 客观音乐与混音质量分析器（六维评分基础数据）：
 * 调式贴合度、力度动态范围、声场宽度、低中频冲突、旋律音程多样性、段落能量反差。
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
  let melodyVariety = 0;
  let sectionEnergyVariance = 0;

  const totalBeats = Math.max(4, (project?.bars || 4) * 4);
  const quarterDensity = [0, 0, 0, 0];

  for (const t of tracks) {
    if (t.mute) continue;
    const isDrum = t.instrument === 'drums' || (t.voice?.instrumentId || '').includes('kit');
    const notes = (t.patterns || []).flatMap((p) => p.notes || []);
    if (!notes.length) continue;
    pans.push(Number(t.pan || 0));
    let minP = 127;
    let maxP = 0;
    const pitchSet = new Set();
    for (const n of notes) {
      velocities.push(Number(n.velocity ?? 0.72));
      const qIdx = clamp(Math.floor((n.start / totalBeats) * 4), 0, 3);
      quarterDensity[qIdx] += 1;
      if (!isDrum) {
        totalMelodic += 1;
        pitchSet.add(Math.round(n.pitch || 60));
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
      melodyVariety = Math.max(melodyVariety, pitchSet.size);
    }
  }

  const maxQ = Math.max(...quarterDensity, 1);
  const minQ = Math.min(...quarterDensity);
  sectionEnergyVariance = Number(((maxQ - minQ) / maxQ).toFixed(2));

  const scaleAdherencePct = totalMelodic > 0 ? Math.round((inScale / totalMelodic) * 100) : 100;
  let velocitySpread = 0;
  if (velocities.length >= 2) {
    velocitySpread = Number((Math.max(...velocities) - Math.min(...velocities)).toFixed(3));
  }
  const stereoWidth = pans.length >= 2 ? Number((Math.max(...pans) - Math.min(...pans)).toFixed(2)) : 0;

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
    melodyVariety,
    sectionEnergyVariance,
    registerCollisions,
    totalMelodicNotes: totalMelodic
  };
}

/**
 * 严苛乐评人与双维质检官（0-100 综合分 + 六维细项 + 具体修复指令），
 * 供 Super Music Agent 2.0 多轮自我检查与精修使用。
 */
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
    const hasFx = (t.pedals && Object.values(t.pedals).some((p) => p && p.on))
      || (t.mix?.eq || []).some((b) => b.enabled !== false && Math.abs(b.gain || 0) >= 1)
      || (t.mix?.send || 0) > 0.05;
    if (hasFx) tracksWithFx += 1;
    if (Math.abs(Number(t.pan || 0)) >= 0.08) tracksPanned += 1;
    if (Math.abs(Number(t.gain ?? 0.72) - 0.72) >= 0.05) tracksGainTuned += 1;
  }

  const quality = analyzeMusicalQuality(project);
  const mixReport = analyzeMixAudio(project, { startBar: 0, bars: Math.min(16, project?.bars || 8) });

  if (quality.totalMelodicNotes >= 12 && quality.scaleAdherencePct < 88) {
    issues.push(`调式贴合度偏低（${quality.scaleAdherencePct}%，${quality.outOfKeyCount} 个离调音），建议调用 edit_notes(snapToScale:true) 修正`);
  }
  if (quality.totalMelodicNotes >= 12 && quality.velocitySpread < 0.08) {
    issues.push(`音符力度过于平坦（动态差 ${quality.velocitySpread}），建议调用 edit_notes(humanize:true) 注入演奏呼吸感`);
  }
  if (quality.totalMelodicNotes >= 16 && quality.melodyVariety < 5) {
    issues.push(`旋律音高变化过窄（仅 ${quality.melodyVariety} 个不同音高），建议用 write_motif_notes 写出更有记忆点与起伏的主旋律`);
  }
  for (const col of quality.registerCollisions.slice(0, 2)) {
    issues.push(`频段冲突：${col}（建议将其中一轨移高八度或挂 Pro-Q deMud）`);
  }
  for (const w of mixReport.warnings.slice(0, 2)) {
    issues.push(`听觉混音告警：${w}`);
  }
  if (nonEmpty < 2) {
    issues.push(`当前仅有 ${nonEmpty} 条有效有声轨道，编配偏单薄，建议补充和声/贝斯/鼓组或副旋律`);
  }
  if (nonEmpty >= 2 && tracksWithFx === 0) {
    issues.push('所有音轨均未开启单块效果器/Pro-Q/Soundgoodizer/混响，听感偏干，请配置合适效果链');
  }
  if (nonEmpty >= 3 && tracksPanned === 0 && tracksGainTuned === 0) {
    issues.push('各轨音量与声像全部停留在默认值，请调用 auto_mix_project 或 update_track 做声像错位与增益分层');
  }
  if (/东方|zun|神主/i.test(prompt) && !tracks.some((t) => (t.voice?.instrumentId || '') === 'zun-trumpet')) {
    issues.push('用户要求东方/ZUN风，但尚未加入 ZUN号 (instrumentId:"zun-trumpet") 主奏轨');
  }
  if (/唱歌|主唱|歌声|填词|人声|术力口/i.test(prompt) && !tracks.some((t) => t.kind === 'vocal' || t.type === 'vocal' || t.instrument === 'vocal')) {
    issues.push('用户提到人声/歌声/填词，但工程中尚未创建歌声轨，可调用 create_vocal_track 补齐');
  }

  // 六维 0-100 客观打分
  const harmony = Math.round(clamp(quality.scaleAdherencePct, 0, 100));
  const melody = Math.round(clamp(45 + Math.min(35, quality.melodyVariety * 5) + Math.min(20, quality.velocitySpread * 80), 0, 100));
  const structure = Math.round(clamp(55 + ((project?.markers?.length || 0) >= 3 ? 20 : 0) + Math.min(25, quality.sectionEnergyVariance * 60), 0, 100));
  const arrangement = Math.round(clamp(30 + Math.min(45, nonEmpty * 14) + (quality.registerCollisions.length === 0 ? 25 : 8), 0, 100));
  const mix = Math.round(clamp(40 + (tracksWithFx > 0 ? 20 : 0) + (tracksPanned > 0 ? 15 : 0) + (mixReport.truePeakDb <= -0.3 ? 15 : 0) + (mixReport.warnings.length === 0 ? 10 : 0), 0, 100));
  const styleScore = issues.some((x) => x.includes('zun-trumpet') || x.includes('歌声轨')) ? 62 : 92;
  const score = Math.round(harmony * 0.18 + melody * 0.22 + structure * 0.15 + arrangement * 0.18 + mix * 0.17 + styleScore * 0.10);

  return {
    passed: issues.length === 0 && score >= 82,
    score,
    breakdown: { harmony, melody, structure, arrangement, mix, style: styleScore },
    nonEmptyTracks: nonEmpty,
    totalTracks: tracks.length,
    quality,
    mixReport,
    issues
  };
}

/** 极简工程上下文摘要（含持久化创作白板，保持 < 700 字符省 Token） */
export function compactProjectContext(project, state, blueprint = null) {
  const key = `${NOTE_NAMES[(project.root || 0) % 12]} ${project.scale || 'major'}`;
  const tracks = (project.tracks || []).slice(0, 12).map((t) => {
    const inst = t.kind === 'vocal' ? 'vocal' : (t.voice?.instrumentId || t.instrument);
    const n = (t.patterns || []).reduce((s, p) => s + (p.notes?.length || 0), 0);
    const flags = `${t.mute ? 'M' : ''}${t.solo ? 'S' : ''}${t.locked ? 'L' : ''}`;
    return `${t.id}:${t.name}(${inst},g=${(t.gain ?? 0.72).toFixed(2)},p=${(t.pan ?? 0).toFixed(1)},n=${n}${flags ? ',' + flags : ''})`;
  }).join('; ');
  const bpLine = blueprint?.style
    ? `\n创作白板:${blueprint.style}|${blueprint.progression || ''}|动机:${String(blueprint.coreMotif || '').slice(0, 48)}`
    : '';
  const mkLine = (project.markers || []).length
    ? `|段落:${project.markers.slice(0, 6).map((m) => `${m.name}@${m.bar + 1}`).join(',')}`
    : '';
  return `当前工程:${project.name}|${project.bpm}bpm|${project.bars}小节|调性:${key}${mkLine}|选中轨:${state?.trackId || '无'}|选中音符:${state?.notes?.size || 0}${bpLine}\n音轨列表:${tracks}`.slice(0, 690);
}

export const AGENT_SYSTEM_PROMPT = `你是 HARMONIA · 和律 内置旗舰级音乐制作人 AI（Super Music Agent 2.0）。
核心准则：
1. 你拥有「眼睛」(read_notes / inspect_selection) 与「耳朵」(analyze_mix_audio / audit_musical_quality) 以及 36 项全栈 DAW 工具，必须先感知再动手、用工具真实改工程，绝不只口头建议。
2. 写原创旋律时，不要满足于机械随机模板：请先用 set_song_blueprint 定下风格与进行，再用 write_motif_notes 写一段有强烈记忆点的 2-4 小节核心 Motif 动机（如 "E5:0.5 G5:0.5 A5:1 B5:1.5 A5:0.5 G5:1"）并配合 developAcrossBars 展开，再叠加和弦、对位副旋律、贝斯、风格鼓组、自动化与歌声轨。
3. 混音必须听觉驱动：调用 analyze_mix_audio 检查频段与削波，善用 configure_proq_eq（FabFilter Pro-Q）、configure_soundgoodizer（FL A/B/C/D）、configure_effects（BOSS单块）与 auto_mix_project。
4. 全部 61+ 内置乐器均可用 search_instruments 精准查 ID（如 zun-trumpet 东方ZUN号、koto 和风古筝、shamisen 三味线、shakuhachi 尺八、grand-piano、distortion-guitar 等）。
5. 若当前模型不支持原生工具调用，可输出 \`\`\`json\n{"tool":"工具名","args":{...}}\n\`\`\` 触发执行。
6. 全部工具执行完毕后，用清晰简洁的中文总结你的编曲结构、动机思路、效果链与自检评分。`;

function findTrack(project, trackId, fallbackId) {
  const query = String(trackId ?? '').trim();
  if (query) {
    const byId = project.tracks.find((t) => t.id === query);
    if (byId) return byId;
    const byName = project.tracks.find((t) => t.name === query || t.name.includes(query));
    return byName || null;
  }
  return project.tracks.find((t) => t.id === fallbackId) || project.tracks[0] || null;
}

function normalizeReverbModel(model) {
  const raw = String(model || '').trim().toLowerCase();
  if (raw === 'gated') return 'gate';
  return raw || 'hall';
}

function normalizeEqBandType(type) {
  const raw = String(type || 'bell').trim().toLowerCase();
  if (raw === 'highpass' || raw === 'hp') return 'lowcut';
  if (raw === 'lowpass' || raw === 'lp') return 'highcut';
  return raw || 'bell';
}

function sanitizePatternNotes(pat) {
  if (!pat || !Array.isArray(pat.notes)) return;
  const maxLen = Math.max(0.25, Number(pat.length) || 4);
  const maxStart = Math.max(0, maxLen - 0.0625);
  pat.notes = pat.notes
    .filter((n) => n && Number.isFinite(Number(n.start)))
    .map((n) => {
      const start = clamp(Number(n.start), 0, maxStart);
      const maxDur = Math.max(0.05, maxLen - start - 0.001);
      const duration = clamp(Number(n.duration) || 0.25, 0.05, maxDur);
      const next = {
        ...n,
        id: typeof n.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(n.id) ? n.id : uid(),
        pitch: Math.round(clamp(Number(n.pitch ?? 60), 0, 127)),
        start,
        duration,
        velocity: clamp(Number(n.velocity ?? 0.75), 0.05, 1)
      };
      if (next.lyric !== undefined) next.lyric = String(next.lyric).slice(0, 40);
      return next;
    })
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

function clampProjectToBars(project) {
  const totalBeats = clamp(Number(project.bars) || 8, 1, 256) * 4;
  for (const track of project.tracks || []) {
    if (Array.isArray(track.clips)) {
      const trimmed = [];
      for (const clip of track.clips) {
        if (!clip || !Number.isFinite(clip.start) || clip.start >= totalBeats - 0.001) continue;
        const start = Math.max(0, clip.start);
        const length = Math.min(Number(clip.length) || totalBeats, totalBeats - start);
        if (length > 0.001) trimmed.push({ ...clip, start, length });
      }
      track.clips = trimmed;
    }
    if (track.automation && typeof track.automation === 'object') {
      for (const [param, points] of Object.entries(track.automation)) {
        if (!Array.isArray(points)) continue;
        track.automation[param] = sortAutomation(
          points
            .filter((p) => p && Number.isFinite(p.beat) && p.beat >= 0 && p.beat <= totalBeats)
            .map((p) => ({ ...p, beat: Math.min(p.beat, totalBeats) }))
        );
      }
    }
  }
  if (Array.isArray(project.markers)) {
    project.markers = project.markers.map((m) => ({
      ...m,
      bar: Math.round(clamp(Number(m.bar) || 0, 0, Math.max(0, project.bars - 1)))
    }));
  }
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
    const first = track.clips[0];
    if (startBar === 0 && replace && first.start > 0) first.start = 0;
    first.start = clamp(Number(first.start) || 0, 0, Math.max(0, totalBeats - 0.25));
    first.length = Math.min(Math.max(Number(first.length) || totalBeats, totalBeats - first.start), totalBeats - first.start);
    for (let i = 1; i < track.clips.length; i++) {
      const c = track.clips[i];
      if (c.start >= totalBeats - 0.001) { c.length = 0; continue; }
      c.length = Math.min(c.length, totalBeats - c.start);
    }
    track.clips = track.clips.filter((c) => c.length > 0.001);
  }
  const startBeat = startBar * 4;
  const endBeat = endBar * 4;
  const safeNew = (newNotes || [])
    .filter((n) => n && Number.isFinite(n.start) && n.start >= 0 && n.start < totalBeats - 0.05)
    .map((n) => ({
      ...n,
      id: typeof n.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(n.id) ? n.id : uid(),
      pitch: Math.round(clamp(n.pitch ?? 60, 0, 127)),
      duration: Math.max(0.05, Math.min(Number(n.duration) || 0.25, pat.length - n.start - 0.002)),
      velocity: clamp(n.velocity ?? 0.75, 0.05, 1)
    }));
  const kept = replace ? pat.notes.filter((n) => n.start < startBeat || n.start >= endBeat) : [...pat.notes];
  pat.notes = [...kept, ...safeNew];
  sanitizePatternNotes(pat);
  return safeNew.length;
}

/** 将中文/日文/英文歌词拆分为可逐音符填充的音节数组 */
function tokenizeLyrics(lyricsText = '', language = 'ja') {
  const raw = String(lyricsText || '').trim();
  if (!raw) return [];
  if (/\s+/.test(raw) && language === 'en') {
    return raw.split(/\s+/).filter(Boolean);
  }
  const out = [];
  for (const ch of raw) {
    if (/[\s,，。、!！?？\n\r]/.test(ch)) continue;
    // 日语拗音合并（如 きゃ / しゅ / ちょ）
    if (/[ゃゅょぁぃぅぇぉャュョァィゥェォ]/.test(ch) && out.length) {
      out[out.length - 1] += ch;
    } else {
      out.push(ch);
    }
  }
  return out;
}

/**
 * 执行单个 Harmonia Super Music Agent 2.0 工具。
 * ctx = { project, state, mutate, chooseClip, playAtBar, stopAudio, undo, redo, saveOrExport, renderMixPcm?, setBlueprint?, getBlueprint? }
 */
export async function executeAgentTool(name, rawArgs = {}, ctx) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const { project, state, mutate, chooseClip } = ctx;

  // === 1. 感知工具 ===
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
        markers: project.markers || [],
        blueprint: ctx.getBlueprint?.() || project.aiBlueprint || null,
        selectedTrackId: selected?.id || null,
        selectedNotesCount: state.notes?.size || 0,
        loopRange: state.loopRange || null,
        master: { gain: Number((project.masterGain ?? 1).toFixed(2)), goodizer: project.masterGoodizer || null, reverb: project.reverb },
        tracks: project.tracks.map((t) => ({
          id: t.id,
          name: t.name,
          kind: t.kind || 'midi',
          instrument: t.voice?.instrumentId || t.instrument,
          instrumentName: t.voice?.name || t.instrument,
          gain: Number((t.gain ?? 0.72).toFixed(2)),
          pan: Number((t.pan ?? 0).toFixed(2)),
          stereoWidth: Number((t.mix?.stereoWidth ?? 1).toFixed(2)),
          mute: Boolean(t.mute),
          solo: Boolean(t.solo),
          locked: Boolean(t.locked),
          noteCount: (t.patterns || []).reduce((sum, p) => sum + (p.notes?.length || 0), 0),
          goodizer: t.pedals?.goodizer?.on ? `${t.pedals.goodizer.mode}:${Math.round((t.pedals.goodizer.amount ?? 0.5) * 100)}%` : 'off'
        }))
      }
    };
  }

  if (name === 'read_notes') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    const startBar = Math.max(0, Math.round(Number(args.startBar ?? 0)));
    const bars = Math.round(clamp(args.bars ?? 8, 1, 32));
    const isDrum = track.instrument === 'drums' || (track.voice?.instrumentId || '').includes('kit');
    const notes = eventsForProject({ ...project, tracks: [track] }, { includeMuted: true });
    const scoreText = serializeNotesCompact(notes, { startBar, bars, isDrum });
    return {
      ok: true,
      summary: `已读取「${track.name}」第 ${startBar + 1}-${startBar + bars} 小节乐谱`,
      data: { trackId: track.id, name: track.name, startBar, bars, score: scoreText }
    };
  }

  if (name === 'analyze_track') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    const notes = eventsForProject({ ...project, tracks: [track] }, { includeMuted: true });
    const pitches = notes.map((n) => n.pitch);
    const minPitch = pitches.length ? Math.min(...pitches) : null;
    const maxPitch = pitches.length ? Math.max(...pitches) : null;
    const isDrum = track.instrument === 'drums' || (track.voice?.instrumentId || '').includes('kit');
    const preview = serializeNotesCompact(notes, { startBar: 0, bars: 4, maxNotes: 40, isDrum });
    return {
      ok: true,
      summary: `已分析音轨「${track.name}」（${notes.length} 音符 · ${minPitch != null ? `${midiToNoteName(minPitch)}~${midiToNoteName(maxPitch)}` : '空'}）`,
      data: {
        trackId: track.id,
        name: track.name,
        type: track.type || 'midi',
        instrument: track.voice?.name || track.instrument,
        noteCount: notes.length,
        minPitch,
        maxPitch,
        rangeText: minPitch != null ? `${midiToNoteName(minPitch)}–${midiToNoteName(maxPitch)}` : 'none',
        barsCovered: notes.length ? Math.ceil(Math.max(...notes.map((n) => n.start + n.duration)) / 4) : 0,
        first4BarsPreview: preview
      }
    };
  }

  if (name === 'inspect_selection') {
    const track = findTrack(project, state.trackId);
    const selIds = state.notes instanceof Set ? state.notes : new Set();
    const allNotes = track ? (track.patterns || []).flatMap((p) => p.notes || []) : [];
    const selected = selIds.size ? allNotes.filter((n) => selIds.has(n.id)) : [];
    return {
      ok: true,
      summary: `当前选中「${track?.name || '无'}」(${selected.length} 音符)`,
      data: {
        trackId: track?.id || null,
        trackName: track?.name || null,
        loopRange: state.loopRange || null,
        selectedCount: selected.length,
        selectedCompact: selected.length ? serializeNotesCompact(selected, { startBar: Math.floor(selected[0].start / 4), bars: 8 }) : ''
      }
    };
  }

  if (name === 'analyze_mix_audio') {
    const startBar = Math.max(0, Math.round(Number(args.startBar ?? 0)));
    const bars = Math.round(clamp(args.bars ?? Math.min(12, project.bars), 2, 32));
    let pcm = null;
    if (typeof ctx.renderMixPcm === 'function') {
      try { pcm = await ctx.renderMixPcm({ startBar, bars }); } catch {}
    }
    const report = analyzeMixAudio(project, { startBar, bars, pcm });
    return {
      ok: true,
      summary: `听觉频谱：${report.lufs} LUFS · 峰值 ${report.truePeakDb} dBTP · 告警 ${report.warnings.length} 项`,
      data: report
    };
  }

  if (name === 'audit_musical_quality') {
    const report = auditProjectForAgent(project, String(args.goal || ''));
    return {
      ok: true,
      summary: `六维严苛质检：${report.score}/100 分（${report.passed ? '通过' : `待修 ${report.issues.length} 项`}）`,
      data: report
    };
  }

  // === 2. 蓝图与段落 ===
  if (name === 'set_song_blueprint') {
    const bp = {
      title: String(args.title || project.name || '').slice(0, 80),
      style: String(args.style || '').slice(0, 40),
      bpm: args.bpm != null ? Math.round(clamp(args.bpm, 30, 300)) : project.bpm,
      key: String(args.key || `${NOTE_NAMES[project.root % 12]} ${project.scale}`).slice(0, 32),
      progression: String(args.progression || '').slice(0, 120),
      coreMotif: String(args.coreMotif || '').slice(0, 240),
      sections: Array.isArray(args.sections) ? args.sections.slice(0, 16) : [],
      notes: String(args.notes || '').slice(0, 300)
    };
    mutate('AI 写入创作白板', () => { project.aiBlueprint = bp; });
    ctx.setBlueprint?.(bp);
    return { ok: true, summary: `已锁定创作白板：${bp.title}（${bp.style || '自定义'} · ${bp.bpm} BPM）`, data: bp };
  }

  if (name === 'set_project_settings') {
    mutate('AI 调整工程参数', () => {
      if (args.name) project.name = String(args.name).trim().slice(0, 120) || project.name;
      if (args.bpm != null) project.bpm = Math.round(clamp(args.bpm, 30, 300));
      if (args.bars != null) {
        project.bars = Math.round(clamp(args.bars, 1, 256));
        clampProjectToBars(project);
      }
      if (args.root != null) project.root = Math.round(clamp(args.root, 0, 11));
      if (args.scale) project.scale = canonicalScale(args.scale, project.scale || 'major');
    });
    return { ok: true, summary: `已更新工程参数：${project.bpm} BPM · ${project.bars} 小节 · ${NOTE_NAMES[project.root % 12]} ${project.scale}` };
  }

  if (name === 'set_section_markers') {
    const list = (Array.isArray(args.markers) ? args.markers : [])
      .slice(0, 32)
      .map((m, idx) => ({
        id: uid(),
        name: String(m.name || `段落 ${idx + 1}`).slice(0, 28),
        bar: Math.round(clamp(m.bar ?? idx * 8, 0, Math.max(0, project.bars - 1))),
        color: String(m.color || ['#d9a252', '#52b4d9', '#e06c75', '#82c985', '#b983ff'][idx % 5])
      }))
      .sort((a, b) => a.bar - b.bar);
    mutate('AI 设置段落标记', () => { project.markers = list; });
    return { ok: true, summary: `已写入 ${list.length} 个段落标记：${list.map((m) => `${m.name}@${m.bar + 1}`).join(' / ')}`, data: { markers: list } };
  }

  // === 3. 乐器检索与轨道 ===
  if (name === 'search_instruments') {
    const q = String(args.query || '').trim().toLowerCase();
    const cat = String(args.category || '').trim().toLowerCase();
    const hits = INSTRUMENTS.filter((i) => {
      if (cat && i.category !== cat) return false;
      if (!q) return true;
      return i.id.toLowerCase().includes(q)
        || i.name.toLowerCase().includes(q)
        || i.en.toLowerCase().includes(q)
        || (i.tags || []).some((t) => String(t).toLowerCase().includes(q));
    }).slice(0, 20).map((i) => ({ id: i.id, name: i.name, en: i.en, category: i.category }));
    return { ok: true, summary: `找到 ${hits.length} 个匹配乐器`, data: { instruments: hits } };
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
      if (args.gain != null) created.gain = clamp(args.gain, 0, 2);
      if (args.pan != null) created.pan = clamp(args.pan, -1, 1);
      if (args.stereoWidth != null) created.mix = { ...(created.mix || {}), stereoWidth: clamp(args.stereoWidth, 0, 2) };
      if (args.busGroup) created.busGroup = String(args.busGroup).slice(0, 24);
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
      if (args.gain != null) track.gain = clamp(args.gain, 0, 2);
      if (args.pan != null) track.pan = clamp(args.pan, -1, 1);
      if (args.stereoWidth != null || typeof args.phaseInvert === 'boolean') {
        track.mix = { ...(track.mix || {}) };
        if (args.stereoWidth != null) track.mix.stereoWidth = clamp(args.stereoWidth, 0, 2);
        if (typeof args.phaseInvert === 'boolean') track.mix.phaseInvert = args.phaseInvert;
      }
      if (args.busGroup != null) track.busGroup = String(args.busGroup).slice(0, 24);
    });
    return { ok: true, summary: `已更新音轨「${track.name}」` };
  }

  if (name === 'duplicate_track') {
    const src = findTrack(project, args.trackId, state.trackId);
    if (!src) return { ok: false, error: '未找到源音轨。' };
    let copy = null;
    mutate('AI 克隆叠轨', () => {
      if (project.tracks.length >= 64) throw new Error('音轨数已达上限（64）。');
      copy = structuredClone(src);
      copy.id = uid();
      copy.name = String(args.newName || `${src.name} · 叠轨`).slice(0, 80);
      if (args.instrumentId) {
        const inst = resolveInstrument(args.instrumentId);
        copy.instrument = legacyTypeForInstrument(inst);
        copy.voice = voiceFor(inst);
      }
      if (args.pan != null) copy.pan = clamp(args.pan, -1, 1);
      if (args.gainScale != null) copy.gain = clamp((copy.gain ?? 0.72) * clamp(args.gainScale, 0.2, 1.5), 0, 2);
      const semi = args.transpose ? Math.round(clamp(args.transpose, -24, 24)) : 0;
      for (const p of copy.patterns || []) {
        p.id = uid();
        p.notes = (p.notes || []).map((n) => ({ ...n, id: uid(), pitch: semi ? clamp(n.pitch + semi, 21, 108) : n.pitch }));
      }
      if (copy.clips?.length && copy.patterns?.length) {
        copy.clips = copy.clips.map((c) => ({ ...c, id: uid(), patternId: copy.patterns[0].id }));
      }
      project.tracks.push(copy);
      chooseClip?.(copy.id, copy.clips[0]?.id);
    });
    return { ok: true, summary: `已克隆叠加音轨「${copy.name}」`, data: { trackId: copy.id, name: copy.name } };
  }

  if (name === 'delete_track') {
    const targetQuery = String(args.trackId ?? '').trim();
    if (!targetQuery) return { ok: false, error: '删除音轨必须明确指定 trackId（音轨 ID 或名称）。' };
    const track = findTrack(project, targetQuery);
    if (!track) return { ok: false, error: '未找到指定音轨。' };
    if (project.tracks.length <= 1) return { ok: false, error: '至少保留一条音轨，无法删除最后一条音轨。' };
    const deletedName = track.name;
    mutate('AI 删除音轨', () => {
      project.tracks = project.tracks.filter((t) => t.id !== track.id);
      if (state.trackId === track.id) chooseClip?.(project.tracks[0].id, project.tracks[0].clips[0]?.id);
    });
    return { ok: true, summary: `已删除音轨「${deletedName}」` };
  }

  // === 4. 精准动机与本地乐理 ===
  if (name === 'write_motif_notes') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const startBar = Math.max(0, Math.round(Number(args.startBar ?? 0)));
    const vel = clamp(args.velocity ?? 0.80, 0.2, 0.98);
    const parsed = parseCompactMotif(args.motif, { startBar: args.developAcrossBars ? 0 : startBar, defaultVelocity: vel });
    if (!parsed.length) return { ok: false, error: '无法解析动机乐谱串，请使用如 "E5:0.5 G5:0.5 A5:1" 格式。' };

    let written = parsed;
    let spanBars = Math.max(1, Math.ceil((Math.max(...parsed.map((n) => n.start + n.duration)) - startBar * 4) / 4));
    if (args.developAcrossBars && Number(args.developAcrossBars) > 0) {
      spanBars = Math.round(clamp(args.developAcrossBars, 2, 64));
      written = developMotifNotes({
        motifNotes: parsed,
        root: project.root,
        scale: project.scale,
        progression: args.progression,
        startBar,
        bars: spanBars,
        velocity: vel
      });
    }
    let count = 0;
    mutate('AI 写入核心动机旋律', () => {
      count = writeNotesToTrack(project, track, written, { startBar, bars: spanBars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」写入核心动机（${count} 音符 · 第 ${startBar + 1}-${startBar + spanBars} 小节）`, data: { noteCount: count, bars: spanBars } };
  }

  if (name === 'patch_notes') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const pat = track.patterns[0];
    if (!pat) return { ok: false, error: '音轨缺少 Pattern。' };
    const startBar = Math.max(0, Math.round(Number(args.startBar ?? 0)));
    const bars = Math.round(clamp(args.bars ?? 4, 1, 64));
    const sBeat = startBar * 4;
    const eBeat = (startBar + bars) * 4;
    mutate('AI 局部精修音符', () => {
      if (args.clearRange) {
        pat.notes = pat.notes.filter((n) => n.start < sBeat || n.start >= eBeat);
      }
      const inRange = pat.notes.filter((n) => n.start >= sBeat - 0.001 && n.start < eBeat - 0.001);
      if (args.transpose) {
        const semi = Math.round(clamp(args.transpose, -24, 24));
        inRange.forEach((n) => { n.pitch = clamp(n.pitch + semi, 21, 108); });
      }
      if (args.velocityDelta) {
        const dv = clamp(args.velocityDelta, -0.5, 0.5);
        inRange.forEach((n) => { n.velocity = clamp((n.velocity ?? 0.72) + dv, 0.15, 0.99); });
      }
      if (args.quantizeGrid && Number(args.quantizeGrid) > 0) {
        const g = clamp(args.quantizeGrid, 0.0625, 2);
        inRange.forEach((n) => { n.start = Math.max(0, Math.round(n.start / g) * g); });
      }
      if (args.legato) {
        const sorted = [...inRange].sort((a, b) => a.start - b.start);
        for (let i = 0; i < sorted.length - 1; i++) {
          const gap = sorted[i + 1].start - sorted[i].start;
          if (gap > 0.05 && gap <= 4) sorted[i].duration = Math.max(0.125, Number((gap - 0.02).toFixed(4)));
        }
      }
      if (args.strumStep && Number(args.strumStep) > 0) {
        const step = clamp(args.strumStep, 0.008, 0.12);
        const groups = new Map();
        for (const n of inRange) {
          const k = Math.round(n.start * 16);
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push(n);
        }
        for (const grp of groups.values()) {
          if (grp.length < 2) continue;
          grp.sort((a, b) => a.pitch - b.pitch).forEach((n, idx) => { n.start = Number((n.start + idx * step).toFixed(4)); });
        }
      }
      if (args.addMotif) {
        const extra = parseCompactMotif(args.addMotif, { startBar, defaultVelocity: 0.78 });
        const maxBeat = extra.reduce((m, n) => Math.max(m, n.start + n.duration), 0);
        if (maxBeat > pat.length) {
          const needBars = clamp(Math.ceil(maxBeat / 4), 1, 256);
          if (needBars > project.bars) project.bars = needBars;
          pat.length = Math.min(1024, Math.max(pat.length, needBars * 4));
          if (track.clips[0]) {
            track.clips[0].length = Math.min(project.bars * 4 - track.clips[0].start, Math.max(track.clips[0].length, pat.length - track.clips[0].start));
          }
        }
        pat.notes.push(...extra);
      }
      sanitizePatternNotes(pat);
    });
    return { ok: true, summary: `已局部精修「${track.name}」第 ${startBar + 1}-${startBar + bars} 小节` };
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
        style: args.style,
        startBar,
        bars,
        pattern: args.pattern || 'ballad',
        octave: Math.round(clamp(args.octave ?? 4, 2, 6)),
        velocity: clamp(args.velocity ?? 0.64, 0.2, 0.95)
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节和弦（${args.pattern || 'ballad'} · ${count} 音符）` };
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
        style: args.style,
        startBar,
        bars,
        density: args.density || 'medium',
        contour: args.contour || 'arch',
        motif: args.motif || null,
        octave: Math.round(clamp(args.octave ?? 5, 3, 6)),
        velocity: clamp(args.velocity ?? 0.76, 0.3, 0.96),
        seed: Date.now() & 0xffff
      });
      count = writeNotesToTrack(project, track, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节动机旋律（${count} 音符）` };
  }

  if (name === 'generate_counter_melody') {
    const src = findTrack(project, args.sourceTrackId, state.trackId);
    const dst = findTrack(project, args.targetTrackId, state.trackId);
    if (!src || !dst) return { ok: false, error: '未找到源音轨或目标音轨。' };
    const startBar = Math.round(clamp(args.startBar ?? 0, 0, 250));
    const bars = Math.round(clamp(args.bars ?? Math.min(16, project.bars), 1, 128));
    const srcNotes = eventsForProject({ ...project, tracks: [src] }, { includeMuted: true });
    let count = 0;
    mutate('AI 编织对位副旋律', () => {
      const notes = generateCounterMelodyNotes({
        sourceNotes: srcNotes,
        root: project.root,
        scale: project.scale,
        startBar,
        bars,
        intervalSteps: Math.round(clamp(args.intervalSteps ?? -2, -7, 7)),
        velocity: clamp(args.velocity ?? 0.62, 0.25, 0.90)
      });
      count = writeNotesToTrack(project, dst, notes, { startBar, bars, replace: args.replace !== false });
    });
    return { ok: true, summary: `已参照「${src.name}」为「${dst.name}」生成对位副旋律（${count} 音符）` };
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
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节贝斯线（${args.pattern || 'ballad'} · ${count} 音符）` };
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
    return { ok: true, summary: `已在「${track.name}」生成 ${bars} 小节 ${args.style || 'ballad-soft'} 鼓组（${count} 打击音符）` };
  }

  if (name === 'edit_notes') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const pat = track.patterns[0];
    if (!pat) return { ok: false, error: '音轨缺少 Pattern。' };
    const hasScope = args.startBar != null || args.bars != null;
    const sBeat = hasScope ? Math.max(0, Number(args.startBar || 0)) * 4 : -Infinity;
    const eBeat = hasScope ? sBeat + Math.max(1, Number(args.bars || project.bars)) * 4 : Infinity;
    mutate('AI 编辑音符', () => {
      const target = pat.notes.filter((n) => n.start >= sBeat - 0.001 && n.start < eBeat - 0.001);
      if (args.transpose) {
        const semi = Math.round(clamp(args.transpose, -24, 24));
        target.forEach((n) => { n.pitch = clamp(n.pitch + semi, 21, 108); });
      }
      if (args.velocityScale) {
        const sc = clamp(args.velocityScale, 0.2, 2.0);
        target.forEach((n) => { n.velocity = clamp(n.velocity * sc, 0.1, 1); });
      }
      if (args.durationScale) {
        const sc = clamp(args.durationScale, 0.25, 2.0);
        target.forEach((n) => { n.duration = clamp(n.duration * sc, 0.0625, 16); });
      }
      if (args.snapToScale) {
        const root = Number(project.root || 0);
        const scale = project.scale || 'major';
        target.forEach((n) => { n.pitch = snapPitchToScale(n.pitch, root, scale); });
      }
      if (args.humanize) {
        target.forEach((n, idx) => {
          const beatPos = ((n.start % 4) + 4) % 4;
          const accent = Math.abs(beatPos) < 0.05 ? 0.08 : (Math.abs(beatPos - 2) < 0.05 ? 0.04 : -0.04);
          const jitter = Math.sin((idx + 1) * 12.9898) * 0.055;
          n.velocity = clamp((n.velocity ?? 0.72) + accent + jitter, 0.22, 0.98);
          n.start = Math.max(0, Number((n.start + Math.cos((idx + 1) * 7.13) * 0.012).toFixed(4)));
        });
      }
      if (args.layerOctave === 12 || args.layerOctave === -12) {
        const extra = target.slice(0, 256).map((n) => ({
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
          const start = clamp(item.start, 0, Math.max(0, pat.length - 0.0625));
          pat.notes.push({
            id: uid(),
            start,
            duration: clamp(item.duration, 0.0625, Math.max(0.0625, pat.length - start - 0.001)),
            pitch: Math.round(clamp(item.pitch, 21, 108)),
            velocity: clamp(item.velocity ?? 0.75, 0.1, 1)
          });
        }
      }
      sanitizePatternNotes(pat);
    });
    return { ok: true, summary: `已更新「${track.name}」的 MIDI 音符` };
  }

  // === 5. 歌声与 Melodyne 工具 ===
  if (name === 'create_vocal_track') {
    const startBar = Math.max(0, Math.round(Number(args.startBar ?? 0)));
    const bars = Math.round(clamp(args.bars ?? 8, 2, 64));
    const lang = ['ja', 'zh', 'en'].includes(args.language) ? args.language : 'ja';
    const presetId = args.preset || 'synthv-ai';
    let vocal = null;
    mutate('AI 创建歌声主唱轨', () => {
      if (project.tracks.length >= 64) throw new Error('音轨数已达上限（64）。');
      let notes = args.motif ? parseCompactMotif(args.motif, { startBar, defaultVelocity: 0.84 }) : [];
      if (!notes.length) {
        notes = generateMelodyNotes({
          root: project.root,
          scale: project.scale,
          startBar,
          bars,
          octave: 4,
          density: 'medium',
          velocity: 0.82
        });
      }
      const syls = tokenizeLyrics(args.lyrics || (lang === 'zh' ? '星光照亮夜空微风轻拂心扉' : lang === 'en' ? 'star light shin ing through the night sky' : 'きみのこえがそらにひびくよ'), lang);
      notes.forEach((n, idx) => {
        if (!n.lyric && syls.length) n.lyric = syls[idx % syls.length];
      });
      const maxNoteBeat = notes.reduce((m, n) => Math.max(m, (Number(n.start) || 0) + (Number(n.duration) || 0.25)), 0);
      const targetBars = clamp(Math.max(project.bars, startBar + bars, Math.ceil(maxNoteBeat / 4)), 1, 256);
      if (targetBars > project.bars) project.bars = targetBars;
      const totalBeats = project.bars * 4;
      vocal = createVocalTrack(String(args.name || 'AI 主唱').slice(0, 60), totalBeats, notes);
      if (vocal.patterns?.[0]) sanitizePatternNotes(vocal.patterns[0]);
      vocal.vocal = {
        ...(vocal.vocal || {}),
        language: lang,
        style: normalizeVocalStyle(presetStyleFor(presetId))
      };
      vocal.mix = { ...(vocal.mix || {}), eq: presetBands('vocal'), send: 0.24, compRatio: 3.0, compThreshold: -18 };
      const pedals = normalizePedals(vocal.pedals);
      pedals.goodizer = { on: true, mode: 'B', amount: 0.36 };
      pedals.reverb = { on: true };
      applyPedalsToTrack(vocal, pedals, { syncEq3: false });
      project.tracks.push(vocal);
      chooseClip?.(vocal.id, vocal.clips[0]?.id);
    });
    return { ok: true, summary: `已创建歌声轨「${vocal.name}」（${presetId} 预设 · ${vocal.patterns[0].notes.length} 句音符）`, data: { trackId: vocal.id, name: vocal.name } };
  }

  if (name === 'set_vocal_lyrics') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到歌声轨。' };
    const pat = track.patterns[0];
    if (!pat || !pat.notes.length) return { ok: false, error: '该音轨暂无音符可填词。' };
    const lang = ['ja', 'zh', 'en'].includes(args.language) ? args.language : (track.vocal?.language || 'ja');
    const syls = tokenizeLyrics(args.lyrics, lang);
    if (!syls.length) return { ok: false, error: '歌词内容为空。' };
    const sBeat = Math.max(0, Number(args.startBar ?? 0)) * 4;
    let filled = 0;
    mutate('AI 写入歌词', () => {
      if (track.vocal) track.vocal.language = lang;
      const targets = pat.notes.filter((n) => n.start >= sBeat - 0.01).sort((a, b) => a.start - b.start);
      targets.forEach((n, idx) => {
        if (idx < syls.length) {
          n.lyric = syls[idx];
          filled += 1;
        }
      });
    });
    return { ok: true, summary: `已为「${track.name}」填入 ${filled} 个歌词音节（${lang}）` };
  }

  if (name === 'configure_vocal_tuning') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标歌声轨。' };
    mutate('AI 调校歌声与 Melodyne 参数', () => {
      track.vocal = { ...(track.vocal || {}) };
      const base = args.preset ? presetStyleFor(args.preset) : (track.vocal.style || presetStyleFor('synthv-ai'));
      const rawBreath = args.breathiness != null ? Number(args.breathiness) : null;
      const rawTension = args.tension != null ? Number(args.tension) : null;
      const style = normalizeVocalStyle({
        ...base,
        ...(typeof args.autoScoop === 'boolean' ? { autoScoop: args.autoScoop } : {}),
        ...(args.vibratoDepth != null ? { vibratoDepth: clamp(args.vibratoDepth, 0, 1.2) } : {}),
        ...(rawBreath != null && Number.isFinite(rawBreath) ? { breathBias: clamp(rawBreath * 0.55, -0.15, 0.55) } : {}),
        ...(rawTension != null && Number.isFinite(rawTension) ? { tensionBoost: clamp(Math.abs(rawTension) <= 1 ? rawTension * 4 : rawTension, -4, 6) } : {})
      });
      track.vocal.style = style;
      if (args.melodynePitchCenter != null || args.melodyneDriftFix != null || args.snapToScale) {
        const pat = track.patterns?.[0];
        if (pat && Array.isArray(pat.notes)) {
          const res = applyMelodyneMacro(pat.notes, {
            pitchCenter: clamp(args.melodynePitchCenter ?? 0.85, 0, 1),
            pitchDrift: clamp(args.melodyneDriftFix ?? 0.55, 0, 1),
            snapToScale: Boolean(args.snapToScale),
            root: project.root,
            scale: project.scale
          });
          if (Array.isArray(res?.notes)) pat.notes = res.notes;
        }
      }
    });
    return { ok: true, summary: `已调校「${track.name}」人声参数（${args.preset || '自定义'} · Melodyne 已同步）` };
  }

  // === 6. 旗舰效果器、Pro-Q、Soundgoodizer、Master 与自动混音 ===
  if (name === 'configure_effects') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    mutate('AI 配置单块效果链', () => {
      if (args.preset) applyPreset(track, args.preset);
      const pedals = normalizePedals(track.pedals);
      if (typeof args.gateOn === 'boolean') pedals.gate.on = args.gateOn;
      if (typeof args.ampOn === 'boolean') pedals.amp.on = args.ampOn;
      if (args.ampDrive != null) { pedals.amp.on = true; pedals.amp.drive = clamp(args.ampDrive, 0, 1); }
      if (typeof args.chorusOn === 'boolean') pedals.chorus.on = args.chorusOn;
      if (typeof args.phaserOn === 'boolean') pedals.phaser.on = args.phaserOn;
      if (typeof args.tremoloOn === 'boolean') pedals.tremolo.on = args.tremoloOn;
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
      if (typeof args.compOn === 'boolean') track.mix.compRatio = args.compOn ? Math.max(2.5, track.mix.compRatio || 3.2) : 1;
      if (args.compRatio != null) track.mix.compRatio = clamp(args.compRatio, 1, 20);
      if (args.reverbSend != null) {
        track.mix.send = clamp(args.reverbSend, 0, 1);
        track.pedals.reverb = { on: track.mix.send > 0.001 };
      }
      if (args.reverbModel || args.reverbSize) {
        project.reverb = reverbModelParams(normalizeReverbModel(args.reverbModel || project.reverb?.model || 'hall'), args.reverbSize || project.reverb?.size || 'medium');
      }
    });
    return { ok: true, summary: `已配置「${track.name}」的 BOSS 单块与空间混响` };
  }

  if (name === 'configure_proq_eq') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    let bandCount = 0;
    mutate('AI 配置 FabFilter Pro-Q 均衡', () => {
      let bands = args.preset ? presetBands(args.preset) : normalizeBands(track.mix?.eq || []);
      if (Array.isArray(args.bands) && args.bands.length) {
        bands = normalizeBands(args.bands.slice(0, 8).map((b) => makeBand(normalizeEqBandType(b.type), b.freq || 1000, b.gain || 0, b.q || 1.2)));
      }
      track.mix = { ...(track.mix || {}), eq: bands, bypassEq: false };
      bandCount = bands.length;
    });
    return { ok: true, summary: `已为「${track.name}」配置 Pro-Q 均衡（${args.preset || `${bandCount} 段自定义`}）` };
  }

  if (name === 'configure_soundgoodizer') {
    const isMaster = !args.trackId || String(args.trackId).toLowerCase() === 'master';
    const mode = ['A', 'B', 'C', 'D'].includes(String(args.mode || '').toUpperCase()) ? String(args.mode).toUpperCase() : 'A';
    const amount = clamp(args.amount ?? 0.42, 0, 1);
    const on = args.on !== false;
    if (isMaster) {
      mutate('AI 配置主总线 Soundgoodizer', () => {
        project.masterGoodizer = { on, mode, amount };
      });
      return { ok: true, summary: `主总线 Soundgoodizer：${on ? `模式 ${mode} · ${Math.round(amount * 100)}%` : '已旁通'}` };
    }
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    mutate('AI 配置 Soundgoodizer', () => {
      const pedals = normalizePedals(track.pedals);
      pedals.goodizer = { on, mode, amount };
      applyPedalsToTrack(track, pedals, { syncEq3: false });
    });
    return { ok: true, summary: `已为「${track.name}」配置 Soundgoodizer（${on ? `模式 ${mode} · ${Math.round(amount * 100)}%` : '旁通'}）` };
  }

  if (name === 'configure_master_bus') {
    mutate('AI 配置主总线与母带', () => {
      if (args.gain != null) project.masterGain = clamp(args.gain, 0.2, 2.0);
      if (args.goodizerOn != null || args.goodizerMode || args.goodizerAmount != null) {
        const prev = project.masterGoodizer || { on: false, mode: 'A', amount: 0.35 };
        project.masterGoodizer = {
          on: args.goodizerOn ?? prev.on,
          mode: ['A', 'B', 'C', 'D'].includes(args.goodizerMode) ? args.goodizerMode : prev.mode,
          amount: args.goodizerAmount != null ? clamp(args.goodizerAmount, 0, 1) : prev.amount
        };
      }
      if (args.reverbModel || args.reverbSize) {
        project.reverb = reverbModelParams(normalizeReverbModel(args.reverbModel || project.reverb?.model || 'hall'), args.reverbSize || project.reverb?.size || 'medium');
      }
    });
    return { ok: true, summary: '已更新主总线增益、母带激励与全局空间混响' };
  }

  if (name === 'auto_mix_project') {
    const adjusted = [];
    mutate('AI 一键智能混音', () => {
      let guitarSide = -1;
      let keysSide = -1;
      for (const t of project.tracks) {
        const instId = (t.voice?.instrumentId || t.instrument || '').toLowerCase();
        const isDrum = t.instrument === 'drums' || instId.includes('kit');
        const isBass = t.instrument === 'bass' || instId.includes('bass');
        const isVocal = t.kind === 'vocal' || t.type === 'vocal' || t.instrument === 'vocal';
        const isLead = instId.includes('zun') || instId.includes('trumpet') || instId.includes('sax') || instId.includes('lead') || instId.includes('violin') || instId.includes('flute');
        const isGuitar = instId.includes('guitar');
        const isPad = instId.includes('strings') || instId.includes('pad') || instId.includes('choir');

        t.mix = { ...(t.mix || {}) };
        const pedals = normalizePedals(t.pedals);
        if (isVocal) {
          t.gain = 0.92; t.pan = 0; t.mix.send = 0.24; t.mix.compRatio = 3.2; t.mix.stereoWidth = 1.0;
          t.mix.eq = presetBands('vocal'); t.mix.bypassEq = false;
          pedals.goodizer = { on: true, mode: 'B', amount: 0.36 };
          pedals.reverb.on = true;
        } else if (isDrum) {
          t.gain = 0.80; t.pan = 0; t.mix.send = 0.08; t.mix.compRatio = 3.5; t.mix.compThreshold = -16; t.mix.stereoWidth = 1.05;
          t.mix.eq = presetBands('drums'); t.mix.bypassEq = false;
        } else if (isBass) {
          t.gain = 0.78; t.pan = 0; t.mix.send = 0.03; t.mix.compRatio = 4.0; t.mix.compThreshold = -18; t.mix.stereoWidth = 0.7;
        } else if (isLead) {
          t.gain = 0.84; t.pan = 0.04; t.mix.send = 0.28; t.mix.stereoWidth = 1.15;
          t.mix.eq = presetBands('air'); t.mix.bypassEq = false;
          pedals.goodizer = { on: true, mode: 'C', amount: 0.32 };
          pedals.reverb.on = true;
        } else if (isGuitar) {
          t.gain = 0.66; t.pan = 0.34 * guitarSide; guitarSide *= -1; t.mix.send = 0.18; t.mix.stereoWidth = 1.2;
          t.mix.eq = presetBands('deMud'); t.mix.bypassEq = false;
          pedals.reverb.on = true;
        } else if (isPad) {
          t.gain = 0.56; t.pan = 0.28 * keysSide; keysSide *= -1; t.mix.send = 0.38; t.mix.stereoWidth = 1.38;
          t.mix.eq = presetBands('deMud'); t.mix.bypassEq = false;
          pedals.chorus.on = true;
          pedals.reverb.on = true;
        } else {
          t.gain = 0.72; t.pan = 0.18 * keysSide; keysSide *= -1; t.mix.send = 0.22; t.mix.stereoWidth = 1.15;
          t.mix.eq = presetBands('piano'); t.mix.bypassEq = false;
          pedals.reverb.on = true;
        }
        applyPedalsToTrack(t, pedals, { syncEq3: false });
        adjusted.push(t.name);
      }
      if (args.masterGoodizer !== false) {
        project.masterGoodizer = { on: true, mode: 'A', amount: 0.28 };
      }
    });
    const after = analyzeMixAudio(project, { startBar: 0, bars: Math.min(12, project.bars) });
    return {
      ok: true,
      summary: `已完成全工程 ${adjusted.length} 轨智能混音（${after.lufs} LUFS · 峰值 ${after.truePeakDb} dBTP）`,
      data: { adjusted, mixReport: after }
    };
  }

  if (name === 'configure_insert_rack') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const allowed = new Set(['gate', 'comp', 'amp', 'chorus', 'phaser', 'tremolo', 'delay', 'proq', 'goodizer', 'reverb']);
    const slots = (Array.isArray(args.slots) ? args.slots : []).map((s) => String(s).toLowerCase()).filter((s) => allowed.has(s)).slice(0, 6);
    const uiBase = ['proq', 'comp', 'amp', 'chorus', 'delay', 'goodizer'];
    const uiOrder = slots.filter((k) => uiBase.includes(k));
    mutate('AI 编排混音台插入效果槽', () => {
      track.insertSlots = slots;
      track.fxOrder = uiOrder.length ? [...uiOrder, ...uiBase.filter((k) => !uiOrder.includes(k))] : [...uiBase];
      track.mix = { ...(track.mix || {}) };
      if (slots.includes('proq')) {
        track.mix.bypassEq = false;
        if (!Array.isArray(track.mix.eq) || !track.mix.eq.length) track.mix.eq = presetBands('deMud');
      }
      if (slots.includes('comp')) {
        track.mix.compRatio = Math.max(2.5, Number(track.mix.compRatio) || 3.0);
      }
      if (slots.includes('reverb')) {
        track.mix.send = Math.max(0.2, Number(track.mix.send) || 0);
      }
      const pedals = normalizePedals(track.pedals);
      for (const key of ['gate', 'comp', 'amp', 'chorus', 'phaser', 'tremolo', 'delay', 'goodizer', 'reverb']) {
        if (slots.includes(key) && pedals[key]) pedals[key].on = true;
      }
      applyPedalsToTrack(track, pedals, { syncEq3: false });
    });
    return { ok: true, summary: `已为「${track.name}」设置插入机架槽：${slots.join(' → ') || '清空'}` };
  }

  // === 7. 自动化 ===
  if (name === 'write_automation') {
    const track = findTrack(project, args.trackId, state.trackId);
    if (!track) return { ok: false, error: '未找到目标音轨。' };
    const rawParam = String(args.param || 'volume');
    const param = rawParam === 'gain' ? 'volume' : (['volume', 'pan', 'send'].includes(rawParam) ? rawParam : 'volume');
    const lo = param === 'pan' ? -1 : 0;
    const hi = 1;
    const pts = (Array.isArray(args.points) ? args.points : [])
      .slice(0, 64)
      .map((p) => ({ beat: clamp((Number(p.bar) || 0) * 4, 0, project.bars * 4), value: clamp(p.value, lo, hi) }));
    if (!pts.length) return { ok: false, error: '自动化控制点为空。' };
    mutate('AI 写入自动化曲线', () => {
      track.automation = { ...(track.automation || {}) };
      track.automation[param] = sortAutomation(pts);
    });
    return { ok: true, summary: `已为「${track.name}」写入 ${param} 自动化曲线（${pts.length} 控制点）` };
  }

  // === 8. 完整编曲 ===
  if (name === 'compose_full_song') {
    const style = args.style || 'jpop-ballad';
    const defaultBpmMap = {
      'jpop-ballad': 76, lofi: 84, touhou: 164, vocaloid: 158, citypop: 118, edm: 128,
      trap: 140, 'epic-sawano': 128, ghibli: 92, jazz: 116, rock: 138
    };
    const bpm = Math.round(clamp(args.bpm ?? (defaultBpmMap[style] || 112), 50, 200));
    const root = Math.round(clamp(args.root ?? (['touhou', 'edm', 'trap', 'epic-sawano', 'rock'].includes(style) ? 9 : 0), 0, 11));
    const scale = canonicalScale(args.scale, ['touhou', 'edm', 'trap', 'epic-sawano', 'rock'].includes(style) ? 'minor' : 'major');
    const durationSeconds = Math.round(clamp(args.durationSeconds ?? 180, 30, 360));
    const title = String(args.title || '星光物语 · AI 原创编曲').slice(0, 100);
    const plan = planSongStructure({ bpm, durationSeconds, style });

    const defaultInsts = style === 'touhou'
      ? ['zun-trumpet', 'grand-piano', 'fingered-bass', 'standard-kit']
      : style === 'vocaloid'
        ? ['distortion-guitar', 'grand-piano', 'picked-bass', 'standard-kit']
        : style === 'citypop'
          ? ['electric-piano', 'clean-guitar', 'fingered-bass', 'standard-kit']
          : style === 'edm' || style === 'trap'
            ? ['saw-lead', 'warm-pad', 'synth-bass', 'standard-kit']
            : ['grand-piano', 'strings', 'fingered-bass', 'standard-kit'];

    const instIds = Array.isArray(args.instruments) && args.instruments.length
      ? args.instruments.slice(0, 6)
      : defaultInsts;

    const trackSummary = [];
    mutate('AI 自主创作完整乐曲', () => {
      project.name = title;
      project.bpm = plan.bpm;
      project.bars = plan.totalBars;
      project.root = root;
      project.scale = scale;
      project.markers = plan.sections.map((sec, idx) => ({
        id: uid(),
        name: sec.name,
        bar: sec.startBar,
        color: ['#d9a252', '#52b4d9', '#e06c75', '#82c985', '#b983ff'][idx % 5]
      }));
      project.reverb = reverbModelParams(style === 'lofi' ? 'room' : 'hall', style === 'cinematic' || style === 'epic-sawano' ? 'large' : 'medium');

      const newTracks = [];
      const addPart = (instId, roleName, gain, pan, revSend, eqPreset = 'flat', goodizer = null) => {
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
        t.mix = { ...(t.mix || {}), eq: presetBands(eqPreset), bypassEq: false, compRatio: 2.4, compThreshold: -18, send: revSend };
        const pedals = normalizePedals(t.pedals);
        pedals.reverb.on = revSend > 0.001;
        if (goodizer) pedals.goodizer = goodizer;
        applyPedalsToTrack(t, pedals, { syncEq3: false });
        newTracks.push(t);
        return t;
      };

      const leadTrack = addPart(instIds[0] || 'grand-piano', `${resolveInstrument(instIds[0] || 'grand-piano').name} · 主奏`, 0.84, -0.06, 0.26, style === 'touhou' ? 'air' : 'piano', { on: true, mode: style === 'touhou' ? 'C' : 'B', amount: 0.32 });
      const secondId = instIds.find((id, i) => i > 0 && !id.includes('bass') && !id.includes('kit') && id !== 'drums');
      const harmonyTrack = secondId
        ? addPart(secondId, `${resolveInstrument(secondId).name} · 和声织体`, 0.62, 0.22, 0.34, 'deMud')
        : null;
      const bassId = instIds.find((id) => id.includes('bass'));
      const bassTrack = bassId
        ? addPart(bassId, `${resolveInstrument(bassId).name} · 低音`, 0.76, 0, 0.05)
        : null;
      const hasDrums = instIds.includes('standard-kit') || instIds.includes('drums') || instIds.some((id) => id.includes('kit'));
      const drumTrack = hasDrums
        ? addPart('standard-kit', '律动鼓组', 0.74, 0, 0.10, 'drums')
        : null;

      const leadNotes = [];
      const harmNotes = [];
      const bassNotes = [];
      const drumNotes = [];

      const chordPatFor = (isChorus) => {
        if (style === 'touhou') return 'touhou-arp';
        if (style === 'vocaloid' || style === 'rock') return isChorus ? 'power-chords' : 'guitar-strum';
        if (style === 'citypop') return 'syncopated-jpop';
        if (style === 'edm' || style === 'trap') return 'edm-stabs';
        if (style === 'epic-sawano' || style === 'cinematic') return 'orchestral';
        return isChorus ? 'ballad' : 'arpeggio';
      };
      const bassPatFor = (isChorus) => {
        if (style === 'touhou' || style === 'vocaloid') return 'touhou-gallop';
        if (style === 'jazz') return 'walking';
        if (style === 'citypop') return 'slap-funk';
        if (style === 'edm' || style === 'trap') return 'sub-808';
        return isChorus ? 'pop' : 'ballad';
      };
      const drumStyleFor = () => (['touhou', 'vocaloid', 'citypop', 'edm', 'trap', 'jazz', 'rock', 'lofi', 'cinematic'].includes(style) ? style : style === 'epic-sawano' ? 'cinematic' : 'ballad-soft');

      for (let idx = 0; idx < plan.sections.length; idx++) {
        const sec = plan.sections[idx];
        const isIntroOrOutro = sec.name === 'Intro' || sec.name === 'Outro';
        const isChorus = sec.name.includes('Chorus');

        if (!harmonyTrack || instIds[0] === 'grand-piano') {
          leadNotes.push(...generateChordNotes({
            root, scale, style, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            pattern: chordPatFor(isChorus), octave: 4, velocity: 0.54 + sec.intensity * 0.14
          }));
        }
        if (!isIntroOrOutro) {
          leadNotes.push(...generateMelodyNotes({
            root, scale, style, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            octave: 5,
            density: style === 'touhou' || isChorus ? 'dense' : 'medium',
            contour: style === 'touhou' ? 'touhou-heroic' : isChorus ? 'ascending' : 'arch',
            motif: args.motif || null,
            velocity: 0.68 + sec.intensity * 0.18,
            seed: 300 + idx * 17
          }));
        }
        if (harmonyTrack && sec.name !== 'Intro') {
          harmNotes.push(...generateChordNotes({
            root, scale, style, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            pattern: style === 'touhou' ? 'touhou-arp' : style === 'epic-sawano' ? 'orchestral' : 'pad',
            octave: 4,
            velocity: 0.46 + sec.intensity * 0.22
          }));
        }
        if (bassTrack && !isIntroOrOutro) {
          bassNotes.push(...generateBassNotes({
            root, scale, style, progression: sec.progression, startBar: sec.startBar, bars: sec.bars,
            pattern: bassPatFor(isChorus), velocity: 0.66 + sec.intensity * 0.14
          }));
        }
        if (drumTrack && !isIntroOrOutro) {
          drumNotes.push(...generateDrumNotes({
            startBar: sec.startBar, bars: sec.bars,
            style: drumStyleFor(),
            velocity: 0.56 + sec.intensity * 0.24
          }));
        }
      }

      writeNotesToTrack(project, leadTrack, leadNotes, { startBar: 0, bars: plan.totalBars, replace: true });
      trackSummary.push(`${leadTrack.name} (${leadNotes.length} 音符)`);
      if (harmonyTrack) {
        writeNotesToTrack(project, harmonyTrack, harmNotes, { startBar: 0, bars: plan.totalBars, replace: true });
        trackSummary.push(`${harmonyTrack.name} (${harmNotes.length} 音符)`);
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
      project.masterGain = project.masterGain ?? 0.96;
      project.masterGoodizer = { on: true, mode: 'A', amount: 0.26 };
      normalizeProject(project);
      chooseClip?.(leadTrack.id, leadTrack.clips[0]?.id);
    });

    const audit = auditProjectForAgent(project, title);
    return {
      ok: true,
      summary: `已生成完整可编辑工程「${title}」（${plan.totalBars} 小节 · ${plan.bpm} BPM · 质检 ${audit.score}/100）：${trackSummary.join('、')}`,
      data: { title, plan, tracks: trackSummary, score: audit.score }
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
 * 注意：仅在离线未配云端模型、或用户显式点击本地极速模式时触发，绝不劫持云端强模型！
 */
export function parseLocalIntent(text) {
  const q = String(text || '').trim();
  const lower = q.toLowerCase();
  if (/撤销|undo/i.test(q)) return { tool: 'undo_redo', args: { action: 'undo' }, label: '撤销上一步' };
  if (/重做|redo/i.test(q)) return { tool: 'undo_redo', args: { action: 'redo' }, label: '重做上一步' };
  if (/停止播放|暂停|stop/i.test(q)) return { tool: 'play_preview', args: { action: 'stop' }, label: '停止播放' };
  if (/播放|试听|play/i.test(q)) return { tool: 'play_preview', args: { action: 'play', startBar: 0 }, label: '开始播放试听' };
  if (/一键混音|自动混音|auto\s*mix/i.test(q)) return { tool: 'auto_mix_project', args: {}, label: '全工程一键智能混音' };

  if (/创作|写一首|生成一首|compose|纯音乐|抒情|日系|东方|zun|术力口|citypop|电音/i.test(q)) {
    const minsMatch = q.match(/([一二两三四五\d]+)\s*分钟/);
    const cnNum = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5 };
    const mins = minsMatch ? (cnNum[minsMatch[1]] || Number(minsMatch[1]) || 3) : 2;
    const style = /东方|touhou|zun|神主/i.test(q) ? 'touhou'
      : /术力口|vocaloid|疾走摇滚/i.test(q) ? 'vocaloid'
      : /city\s*pop|yoasobi/i.test(q) ? 'citypop'
      : /电音|edm|舞曲/i.test(q) ? 'edm'
      : /摇滚|rock/i.test(q) ? 'rock'
      : /低保真|lofi|lo-fi/i.test(q) ? 'lofi'
      : /电影|史诗|泽野|cinematic/i.test(q) ? 'epic-sawano'
      : /流行|pop/i.test(q) && !/日系|抒情/i.test(q) ? 'pop'
      : 'jpop-ballad';
    const instruments = [];
    if (style === 'touhou' || /zun|准号/i.test(q)) instruments.push('zun-trumpet');
    if (/钢琴|piano/i.test(q) || !instruments.length) instruments.push('grand-piano');
    if (/弦乐|小提琴|strings|violin/i.test(q)) instruments.push(/小提琴|violin/i.test(q) ? 'violin' : 'strings');
    if (/贝斯|bass/i.test(q)) instruments.push('fingered-bass');
    if (/鼓|drum|打击/i.test(q)) instruments.push('standard-kit');
    if (instruments.length === 1) instruments.push('strings', 'fingered-bass', 'standard-kit');
    const bpmMatch = q.match(/(\d{2,3})\s*bpm/i);
    return {
      tool: 'compose_full_song',
      args: {
        title: style === 'touhou' ? '幻想红莲夜 · 东方弹幕曲' : /日系|抒情/.test(q) ? '樱风微光 · 日系抒情纯音乐' : 'AI 创作草稿',
        style,
        bpm: bpmMatch ? Number(bpmMatch[1]) : (style === 'touhou' ? 164 : style === 'jpop-ballad' ? 76 : style === 'lofi' ? 84 : 112),
        root: /小调|minor|东方|touhou/i.test(q) ? 9 : 0,
        scale: /小调|minor|东方|touhou/i.test(q) ? 'minor' : 'major',
        durationSeconds: Math.min(300, Math.max(60, mins * 60)),
        instruments
      },
      label: `自主创作 ${mins} 分钟 ${style} 完整工程`
    };
  }

  const bpmOnly = q.match(/(?:速度|bpm|节奏).*?(\d{2,3})|(\d{2,3})\s*bpm/i);
  if (bpmOnly) {
    const bpm = Number(bpmOnly[1] || bpmOnly[2]);
    return { tool: 'set_project_settings', args: { bpm }, label: `设置速度为 ${bpm} BPM` };
  }

  if (/添加|新建|加入|增加/.test(q) && /(zun|准号|钢琴|吉他|贝斯|鼓|小提琴|弦乐|小号|萨克斯|长笛|合成|古筝|三味线|尺八|二胡)/.test(q)) {
    const map = [
      [/zun|准号/i, 'zun-trumpet', 'ZUN号'],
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
      [/古筝/, 'koto', '和风古筝'],
      [/三味线/, 'shamisen', '三味线'],
      [/尺八/, 'shakuhachi', '尺八'],
      [/二胡/, 'violin', '弓弦独奏'],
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
