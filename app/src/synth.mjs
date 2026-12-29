// Kithara's independent graph adapter over the platform Web Audio nodes.
// Reface files are data inputs, not recovered or ported Reface engine code.
const limits = {
  oscillator: { level: [0, 1], transpose: [-48, 48], detune: [-100, 100] },
  noise: { level: [0, 1] }, filter: { frequency: [20, 20000], q: [.1, 18] },
  amplifier: { gain: [0, 1] }, mixer: { gain: [0, 1] }, output: { gain: [0, 1] },
  envelope: { attack: [.001, 3], decay: [.001, 4], sustain: [0, 1], release: [.005, 6] },
  lfo: { rate: [.05, 20], depth: [0, 1200] }
};
export const SYNTH_MODULES = Object.freeze({ oscillator: '振荡器', noise: '噪声', filter: '滤波器', amplifier: '放大器', envelope: '包络', lfo: 'LFO', mixer: '混合', output: '输出' });
export const SYNTH_LIMITS = limits;
const defaults = {
  oscillator: { wave: 'sawtooth', level: .6, transpose: 0, detune: 0 }, noise: { level: .15 },
  filter: { frequency: 3000, q: .7, mode: 'lowpass' }, amplifier: { gain: .8 }, mixer: { gain: .7 }, output: { gain: .65 },
  envelope: { attack: .02, decay: .25, sustain: .7, release: .3 }, lfo: { rate: 4, depth: 40, wave: 'sine' }
};
export function synthNode(type, id) {
  if (!defaults[type]) throw new Error('不支持的合成模块：' + type);
  return { id, type, ...defaults[type] };
}
export function defaultSynth(preset = 'warm') {
  const nodes = [synthNode('oscillator', 'OSC1'), synthNode('filter', 'FILTER1'), synthNode('amplifier', 'AMP1'), synthNode('envelope', 'ENV1'), synthNode('output', 'OUT1')];
  if (preset === 'pluck') { Object.assign(nodes[0], { wave: 'triangle' }); Object.assign(nodes[3], { attack: .003, decay: .18, sustain: .12, release: .12 }); }
  if (preset === 'bass') { Object.assign(nodes[0], { wave: 'square', transpose: -12 }); Object.assign(nodes[1], { frequency: 650 }); }
  return { schema: 'kithara.synth', version: 1, name: ({ warm: '青铜弦', pluck: '拨弦', bass: '深石贝斯' })[preset] || '自定义合成器', voiceLimit: 8, nodes,
    cables: [{ from: 'OSC1', to: 'FILTER1', port: 'audio', gain: 1 }, { from: 'FILTER1', to: 'AMP1', port: 'audio', gain: 1 }, { from: 'ENV1', to: 'AMP1', port: 'envelope', gain: 1 }, { from: 'AMP1', to: 'OUT1', port: 'audio', gain: 1 }] };
}
export function validateSynth(design) {
  if (!design || design.schema !== 'kithara.synth' || design.version !== 1 || typeof design.name !== 'string' || design.name.length > 100) throw new Error('合成器设计格式无效。');
  if (!Number.isInteger(design.voiceLimit) || design.voiceLimit < 1 || design.voiceLimit > 16) throw new Error('复音数必须为 1—16。');
  if (!Array.isArray(design.nodes) || design.nodes.length < 2 || design.nodes.length > 24 || !Array.isArray(design.cables) || design.cables.length > 64) throw new Error('模块或连接数量无效。');
  const nodes = new Map();
  for (const node of design.nodes) {
    if (!/^[\w-]{1,60}$/.test(node.id) || nodes.has(node.id) || !limits[node.type]) throw new Error('合成器模块标识重复或类型不支持。');
    for (const [key, [lo, hi]] of Object.entries(limits[node.type])) if (!Number.isFinite(node[key]) || node[key] < lo || node[key] > hi) throw new Error(`${node.id} 的 ${key} 超出范围。`);
    if (node.wave && !['sine', 'triangle', 'sawtooth', 'square'].includes(node.wave)) throw new Error('波形不支持。');
    if (node.mode && !['lowpass', 'highpass', 'bandpass', 'notch'].includes(node.mode)) throw new Error('滤波模式不支持。');
    nodes.set(node.id, node);
  }
  if (!design.nodes.some(n => n.type === 'output')) throw new Error('合成器需要输出模块。');
  const adjacency = new Map(design.nodes.map(n => [n.id, []])), seen = new Set();
  for (const cable of design.cables) {
    const a = nodes.get(cable.from), b = nodes.get(cable.to), key = `${cable.from}:${cable.to}:${cable.port}`;
    if (!a || !b || seen.has(key) || !Number.isFinite(cable.gain) || Math.abs(cable.gain) > 1) throw new Error('合成器连接无效或重复。');
    if (cable.port === 'audio') {
      if (['envelope', 'lfo', 'output'].includes(a.type) || !['filter', 'amplifier', 'mixer', 'output'].includes(b.type)) throw new Error('音频端口类型不匹配。');
    } else if (cable.port === 'envelope') {
      if (a.type !== 'envelope' || b.type !== 'amplifier' || cable.gain < 0) throw new Error('包络只能连接放大器。');
    } else if (cable.port === 'pitch') {
      if (a.type !== 'lfo' || b.type !== 'oscillator') throw new Error('音高调制只能从 LFO 到振荡器。');
    } else if (cable.port === 'cutoff') {
      if (a.type !== 'lfo' || b.type !== 'filter') throw new Error('截止调制只能从 LFO 到滤波器。');
    } else throw new Error('不支持的连接端口。');
    seen.add(key); adjacency.get(a.id).push(b.id);
  }
  const visiting = new Set(), done = new Set();
  const visit = id => { if (visiting.has(id)) throw new Error('当前合成器不支持反馈回路。'); if (done.has(id)) return; visiting.add(id); for (const next of adjacency.get(id)) visit(next); visiting.delete(id); done.add(id); };
  for (const id of nodes.keys()) visit(id);
  const reachesOutput = id => nodes.get(id).type === 'output' || design.cables.some(c => c.port === 'audio' && c.from === id && reachesOutput(c.to));
  if (!design.nodes.some(n => ['oscillator', 'noise'].includes(n.type) && reachesOutput(n.id))) throw new Error('需要从振荡器或噪声到输出的完整音频路径。');
  return structuredClone(design);
}

export function importSynth(input) {
  if (input?.schema === 'kithara.synth') return { design: validateSynth(input), warnings: [] };
  if (input?.schema !== 'reface.synth.design' || !Array.isArray(input.engine?.modules) || input.engine.modules.length > 24) throw new Error('请选择 Harmonia 或 Reface 设计 JSON。');
  const warnings = ['这是独立 Web Audio 引擎的基础格式转换，不是 Reface 音色的精确复刻。高级滤波结构、PWM、Unison、UI 布局不在兼容范围。'];
  const original = input.engine.modules, ids = new Set();
  for (const m of original) { if (ids.has(m.id)) throw new Error('Reface 模块标识重复。'); ids.add(m.id); if (m.type !== 'gate' && !defaults[m.type]) throw new Error(`暂不支持 Reface 模块 ${m.type}，未导入；可使用内置设计。`); }
  const value = (m, suffix, fallback = .5) => {
    const param = m.params?.find(p => p.id === `${m.id}_${suffix}`); if (!param) return fallback;
    const bound = input.ui?.items?.find(u => u.engineTarget === param.id);
    const n = bound?.value ?? param.default; if (!Number.isFinite(n)) throw new Error('Reface 参数不是数值。'); return Math.max(0, Math.min(1, n));
  };
  const nodes = original.filter(m => m.type !== 'gate').map(m => {
    const node = synthNode(m.type, m.id);
    if (m.type === 'oscillator') Object.assign(node, { wave: ['sine', 'triangle', 'sawtooth', 'square'][Math.round(value(m, 'WAVE') * 3)], level: value(m, 'LEVEL', .6), detune: (value(m, 'FINE') - .5) * 200, transpose: Math.round((value(m, 'OCTAVE') - .5) * 4) * 12 + Math.round((value(m, 'SEMITONE') - .5) * 24) });
    if (m.type === 'filter') Object.assign(node, { frequency: 20 * 1000 ** value(m, 'CUT'), q: .1 + value(m, 'RES') * 12, mode: ['lowpass', 'highpass', 'bandpass', 'notch'][Math.round(value(m, 'TYPE', 0) * 3)] });
    if (['amplifier', 'mixer', 'output'].includes(m.type)) node.gain = value(m, m.type === 'output' ? 'VOLUME' : 'GAIN', .7);
    if (m.type === 'noise') node.level = value(m, 'LEVEL', .15);
    if (m.type === 'envelope') Object.assign(node, { attack: .001 + 2.999 * value(m, 'ATTACK') ** 2, decay: .001 + 3.999 * value(m, 'DECAY') ** 2, sustain: value(m, 'SUSTAIN', .7), release: .005 + 5.995 * value(m, 'RELEASE') ** 2 });
    if (m.type === 'lfo') Object.assign(node, { rate: .05 * 400 ** value(m, 'RATE'), depth: value(m, 'DEPTH') * 100 });
    return node;
  });
  const cables = [];
  for (const c of input.engine.connections || []) {
    const [from, sourcePort] = String(c.from).split('.'), [to, port] = String(c.to).split('.');
    if (!ids.has(from) || !ids.has(to)) throw new Error('Reface 连接引用了不存在的模块。');
    const a = original.find(m => m.id === from), b = original.find(m => m.id === to);
    if (a.type === 'gate' && ((sourcePort === 'pitch' && b.type === 'oscillator') || (sourcePort === 'gate' && b.type === 'envelope'))) continue;
    if (c.kind === 'audio') cables.push({ from, to, port: 'audio', gain: c.gain ?? 1 });
    else if (a.type === 'envelope' && b.type === 'amplifier' && port === 'mod') cables.push({ from, to, port: 'envelope', gain: c.gain ?? 1 });
    else if (a.type === 'lfo' && b.type === 'oscillator' && port === 'pitchmod') cables.push({ from, to, port: 'pitch', gain: c.gain ?? 1 });
    else if (a.type === 'lfo' && b.type === 'filter' && port === 'mod') cables.push({ from, to, port: 'cutoff', gain: c.gain ?? 1 });
    else throw new Error(`暂不支持 Reface 连接 ${c.from} → ${c.to}，没有静默忽略。`);
  }
  return { design: validateSynth({ schema: 'kithara.synth', version: 1, name: String(input.name || '导入设计').slice(0, 100), voiceLimit: Math.max(1, Math.min(16, Math.round(input.voiceLimit || 8))), nodes, cables }), warnings };
}

const voices = new WeakMap(), noiseBuffers = new WeakMap();
function noiseBuffer(ctx) {
  if (noiseBuffers.has(ctx)) return noiseBuffers.get(ctx);
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buffer.getChannelData(0);
  let seed = 1777;
  for (let i = 0; i < data.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; data[i] = (seed >>> 0) / 2147483648 - 1; }
  noiseBuffers.set(ctx, buffer); return buffer;
}
export function spawnSynthVoice(ctx, design, event, when, duration, destination, expression = {}) {
  // Designs are validated when edited/imported, not once per audio sample.
  const nodes = new Map(), resources = [], sources = [], release = Math.max(.03, ...design.nodes.filter(n => n.type === 'envelope').map(n => n.release));
  const end = when + duration + release + .02;
  const make = node => { resources.push(node); return node; };
  const envelopeAt = (param, spec, peak = 1) => {
    const attack = Math.min(spec.attack, duration), decay = Math.min(spec.decay, Math.max(0, duration - attack));
    param.setValueAtTime(0, when); param.linearRampToValueAtTime(peak, when + attack);
    param.linearRampToValueAtTime(peak * spec.sustain, when + attack + decay);
    param.setValueAtTime(peak * spec.sustain, when + duration); param.linearRampToValueAtTime(0, when + duration + spec.release);
  };
  for (const spec of design.nodes) {
    let node, input;
    if (spec.type === 'oscillator' || spec.type === 'lfo') {
      const osc = make(ctx.createOscillator()); osc.type = spec.wave;
      osc.frequency.value = spec.type === 'lfo' ? spec.rate : 440 * 2 ** ((event.pitch - 69 + spec.transpose) / 12);
      if (spec.type === 'oscillator') {
        const baseDetune = spec.detune + (Number(event.pitchBend) || 0) * 200;
        osc.detune.value = baseDetune;
        const bendList = Array.isArray(expression.bend)
          ? expression.bend
          : (Array.isArray(expression.bend?.points) ? expression.bend.points : []);
        const bendRange = Number.isFinite(expression.bend?.range) ? expression.bend.range : 2;
        if (bendList.length) {
          const first = bendList[0];
          const firstSec = Math.max(0, first.seconds ?? first.offset ?? 0);
          osc.detune.setValueAtTime(firstSec <= 0.001 ? spec.detune + first.value * bendRange * 100 : baseDetune, when);
          for (const point of bendList) {
            const sec = Math.max(0, point.seconds ?? point.offset ?? 0);
            const targetDetune = spec.detune + point.value * bendRange * 100;
            if (sec <= 0.001) osc.detune.setValueAtTime(targetDetune, when);
            else osc.detune.linearRampToValueAtTime(targetDetune, when + sec);
          }
        }
      }
      const gain = make(ctx.createGain()); gain.gain.value = spec.type === 'lfo' ? spec.depth : spec.level; osc.connect(gain);
      sources.push(osc); node = gain; nodes.set(spec.id, { node, osc, spec }); continue;
    }
    if (spec.type === 'envelope') {
      node = make(ctx.createConstantSource()); envelopeAt(node.offset, spec); sources.push(node);
    } else if (spec.type === 'noise') {
      const source = make(ctx.createBufferSource());
      source.buffer = noiseBuffer(ctx); source.loop = true; node = make(ctx.createGain()); node.gain.value = spec.level; source.connect(node); sources.push(source);
    } else if (spec.type === 'filter') {
      node = make(ctx.createBiquadFilter()); node.type = spec.mode; node.frequency.value = Math.min(spec.frequency, ctx.sampleRate * .45); node.Q.value = spec.q;
    } else { node = make(ctx.createGain()); node.gain.value = spec.gain; }
    input = node; nodes.set(spec.id, { node, input, spec });
  }
  const output = make(ctx.createGain());
  const level = Math.max(0, Math.min(1, event.velocity ?? .7)) * .35 / Math.sqrt(design.voiceLimit);
  // A short safety envelope also releases graphs without an explicit envelope module.
  output.gain.setValueAtTime(0, when); output.gain.linearRampToValueAtTime(level, when + .003);
  output.gain.setValueAtTime(level, when + duration); output.gain.linearRampToValueAtTime(0, end);
  const controller = make(ctx.createGain()); controller.gain.value = 1;
  const exprPoints = Array.isArray(expression.expression) ? expression.expression : [];
  if (exprPoints.length) {
    const first = exprPoints[0];
    const firstSec = Math.max(0, first.seconds ?? 0);
    controller.gain.setValueAtTime(firstSec <= 0.001 ? Math.max(0.0001, first.value ?? 1) : 1, when);
    for (const point of exprPoints) {
      const sec = Math.max(0, point.seconds ?? 0);
      const val = Math.max(0.0001, point.value ?? 1);
      if (sec <= 0.001) controller.gain.setValueAtTime(val, when);
      else controller.gain.linearRampToValueAtTime(val, when + sec);
    }
  }
  output.connect(controller); controller.connect(destination);
  for (const cable of design.cables) {
    const a = nodes.get(cable.from), b = nodes.get(cable.to), gain = make(ctx.createGain()); gain.gain.value = cable.gain; a.node.connect(gain);
    if (cable.port === 'audio') gain.connect(b.input);
    if (cable.port === 'envelope') { b.node.gain.value = 0; gain.gain.value *= b.spec.gain; gain.connect(b.node.gain); }
    if (cable.port === 'pitch') gain.connect(b.osc.detune);
    if (cable.port === 'cutoff') gain.connect(b.node.detune);
  }
  for (const spec of design.nodes) if (spec.type === 'output') nodes.get(spec.id).node.connect(output);
  for (const source of sources) { source.start(when); source.stop(end); }
  let stopped = false;
  const handle = { end, stop(at = ctx.currentTime) {
    if (stopped) return; stopped = true;
    const time = Math.max(ctx.currentTime, at); output.gain.cancelScheduledValues(time); output.gain.setTargetAtTime(0, time, .002);
    for (const source of sources) { try { source.stop(time + .015); } catch {} } handle.end = time + .015;
  } };
  let tracks = voices.get(ctx); if (!tracks) { tracks = new Map(); voices.set(ctx, tracks); }
  const key = event.trackId || 'preview', active = (tracks.get(key) || []).filter(v => v.end > when);
  while (active.length >= design.voiceLimit) active.shift().stop(when);
  active.push(handle); tracks.set(key, active);
  if (sources[0]) sources[0].onended = () => { for (const node of resources) { try { node.disconnect(); } catch {} } };
  return handle;
}
