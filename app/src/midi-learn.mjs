// HARMONIA · 硬件 MIDI Learn 控制器映射系统
// 支持任意外接 MIDI 键盘/控制器的 CC 旋钮/推子绑定到音轨音量、声像、混响发送、压缩阈值、立体声宽度、主音量或速度。

export const MIDI_LEARN_PARAMS = Object.freeze({
  gain: { label: '轨道音量', min: 0, max: 1.5, scope: 'track' },
  pan: { label: '轨道声像', min: -1, max: 1, scope: 'track' },
  send: { label: '混响发送', min: 0, max: 1, scope: 'track' },
  compThreshold: { label: '压缩阈值 (dB)', min: -60, max: 0, scope: 'track' },
  compRatio: { label: '压缩比', min: 1, max: 20, scope: 'track' },
  stereoWidth: { label: '立体声宽度', min: 0, max: 2, scope: 'track' },
  masterGain: { label: '主总线音量', min: 0, max: 1.5, scope: 'master' },
  bpm: { label: '工程速度 BPM', min: 40, max: 240, scope: 'master' }
});

export function mapCcToRange(ccValue, min, max) {
  const norm = Math.max(0, Math.min(1, Number(ccValue) / 127));
  return min + norm * (max - min);
}

export function normalizeMidiMapping(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cc = Number.isInteger(raw.cc) ? Math.max(0, Math.min(127, raw.cc)) : null;
  const spec = MIDI_LEARN_PARAMS[raw.param];
  if (cc === null || !spec) return null;
  const channel = Number.isInteger(raw.channel) ? Math.max(-1, Math.min(15, raw.channel)) : -1;
  return {
    id: String(raw.id || `ml-${cc}-${raw.param}-${raw.trackId || 'master'}`),
    cc,
    channel, // -1 表示任意 MIDI 通道（Omni）
    param: raw.param,
    trackId: spec.scope === 'track' ? String(raw.trackId || '') : '',
    label: String(raw.label || spec.label),
    min: Number.isFinite(raw.min) ? raw.min : spec.min,
    max: Number.isFinite(raw.max) ? raw.max : spec.max
  };
}

export function applyMidiMappingToProject(project, mapping, ccValue) {
  const spec = MIDI_LEARN_PARAMS[mapping?.param];
  if (!project || !spec) return null;
  const value = mapCcToRange(ccValue, mapping.min ?? spec.min, mapping.max ?? spec.max);
  if (mapping.param === 'masterGain') {
    project.masterGain = +value.toFixed(3);
    return { scope: 'master', param: 'masterGain', value: project.masterGain };
  }
  if (mapping.param === 'bpm') {
    project.bpm = Math.round(value);
    return { scope: 'master', param: 'bpm', value: project.bpm };
  }
  const track = (project.tracks || []).find((t) => t.id === mapping.trackId);
  if (!track) return null;
  if (mapping.param === 'gain') {
    track.gain = +value.toFixed(3);
  } else if (mapping.param === 'pan') {
    track.pan = +value.toFixed(3);
  } else {
    track.mix = { ...(track.mix || {}), [mapping.param]: +value.toFixed(3) };
  }
  return { scope: 'track', track, param: mapping.param, value };
}

export class MidiLearnController {
  constructor({ getProject, onBind, onApply, onStateChange } = {}) {
    this.getProject = getProject;
    this.onBind = onBind;
    this.onApply = onApply;
    this.onStateChange = onStateChange;
    this.pending = null;
  }

  startLearn({ trackId = '', param, label = '' }) {
    const spec = MIDI_LEARN_PARAMS[param];
    if (!spec) throw new Error('不支持的 MIDI Learn 参数：' + param);
    this.pending = { trackId: spec.scope === 'track' ? trackId : '', param, label: label || spec.label, min: spec.min, max: spec.max };
    this.onStateChange?.(this.pending);
    return this.pending;
  }

  cancelLearn() {
    this.pending = null;
    this.onStateChange?.(null);
  }

  handleCc({ channel = 0, cc, value }) {
    const project = this.getProject?.();
    if (!project || !Number.isInteger(cc) || cc < 0 || cc > 127) return false;
    if (this.pending) {
      const target = this.pending;
      this.pending = null;
      const mapping = normalizeMidiMapping({
        id: `ml-${Date.now().toString(36)}-${cc}`,
        cc,
        channel,
        param: target.param,
        trackId: target.trackId,
        label: target.label,
        min: target.min,
        max: target.max
      });
      this.onStateChange?.(null);
      if (mapping) this.onBind?.(mapping);
      return true;
    }
    const list = Array.isArray(project.midiMappings) ? project.midiMappings : [];
    let matched = false;
    for (const raw of list) {
      if (raw.cc !== cc) continue;
      if (Number.isInteger(raw.channel) && raw.channel >= 0 && raw.channel !== channel) continue;
      const applied = applyMidiMappingToProject(project, raw, value);
      if (applied) {
        matched = true;
        this.onApply?.(raw, applied);
      }
    }
    return matched;
  }
}
