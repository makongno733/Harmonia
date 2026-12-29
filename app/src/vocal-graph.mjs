// 歌声节点工坊的数据模型：节点、端口类型、连线校验、环路检测、拓扑排序。
// 只有类型匹配、且不会形成环的连线才会被接受；执行顺序由拓扑排序决定。

export const VOCAL_PORT_TYPES = ['lyrics', 'phonemes', 'pitch', 'voice', 'audio'];

export const VOCAL_NODE_TYPES = {
  lyrics: { title: '歌词', inputs: [], outputs: [['text', 'lyrics']], params: { text: '' } },
  language: { title: '语言/音素', inputs: [['text', 'lyrics']], outputs: [['phonemes', 'phonemes']], params: { language: 'ja' } },
  voicebank: { title: '声库 / 引擎', inputs: [], outputs: [['voice', 'voice']], params: { engine: 'track' } },
  pitch: { title: '音高/表情', inputs: [], outputs: [['pitch', 'pitch']], params: { portamento: 0.06, vibrato: 0.22, vibratoRate: 5.4 } },
  render: { title: '歌声渲染', inputs: [['phonemes', 'phonemes'], ['pitch', 'pitch'], ['voice', 'voice']], outputs: [['audio', 'audio']], params: {} },
  output: { title: '输出/试听', inputs: [['audio', 'audio']], outputs: [], params: {} }
};

let counter = 0;
const nextId = (type) => `${type}-${Date.now().toString(36)}-${(counter += 1)}`;

export function createNode(type, params = {}) {
  const spec = VOCAL_NODE_TYPES[type];
  if (!spec) throw new Error('未知节点类型：' + type);
  return { id: nextId(type), type, params: { ...spec.params, ...params } };
}

export function defaultWorkflow() {
  const lyrics = createNode('lyrics');
  const language = createNode('language');
  const voice = createNode('voicebank');
  const pitch = createNode('pitch');
  const render = createNode('render');
  const output = createNode('output');
  return {
    version: 1,
    nodes: [lyrics, language, voice, pitch, render, output],
    edges: [
      { from: lyrics.id, fromPort: 'text', to: language.id, toPort: 'text' },
      { from: language.id, fromPort: 'phonemes', to: render.id, toPort: 'phonemes' },
      { from: voice.id, fromPort: 'voice', to: render.id, toPort: 'voice' },
      { from: pitch.id, fromPort: 'pitch', to: render.id, toPort: 'pitch' },
      { from: render.id, fromPort: 'audio', to: output.id, toPort: 'audio' }
    ]
  };
}

export function portType(node, port, direction) {
  const spec = VOCAL_NODE_TYPES[node?.type];
  if (!spec) return null;
  const list = direction === 'out' ? spec.outputs : spec.inputs;
  return list.find(([name]) => name === port)?.[1] || null;
}

export function validateWorkflow(workflow) {
  const errors = [];
  if (!workflow || !Array.isArray(workflow.nodes) || !Array.isArray(workflow.edges)) {
    return { ok: false, errors: ['工作流结构无效'] };
  }
  const byId = new Map(workflow.nodes.map((node) => [node.id, node]));
  for (const node of workflow.nodes) {
    if (!VOCAL_NODE_TYPES[node.type]) errors.push(`未知节点类型：${node.type}`);
  }
  for (const edge of workflow.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) { errors.push('连线指向不存在的节点'); continue; }
    const outType = portType(from, edge.fromPort, 'out');
    const inType = portType(to, edge.toPort, 'in');
    if (!outType || !inType) { errors.push('连线端口不存在'); continue; }
    if (outType !== inType) errors.push(`端口类型不匹配：${outType} → ${inType}`);
  }
  const order = topoOrder(workflow);
  if (order.length !== workflow.nodes.length) errors.push('工作流里存在环路');
  return { ok: errors.length === 0, errors, order };
}

export function canConnect(workflow, { from, fromPort, to, toPort }) {
  const byId = new Map(workflow.nodes.map((node) => [node.id, node]));
  const source = byId.get(from);
  const target = byId.get(to);
  if (!source || !target) return { ok: false, error: '节点不存在' };
  if (from === to) return { ok: false, error: '不能连到自己' };
  const outType = portType(source, fromPort, 'out');
  const inType = portType(target, toPort, 'in');
  if (!outType) return { ok: false, error: '输出端口不存在' };
  if (!inType) return { ok: false, error: '输入端口不存在' };
  if (outType !== inType) return { ok: false, error: `类型不匹配：${outType} 不能接到 ${inType}` };
  const edges = [...workflow.edges.filter((edge) => !(edge.to === to && edge.toPort === toPort)), { from, fromPort, to, toPort }];
  const order = topoOrder({ nodes: workflow.nodes, edges });
  if (order.length !== workflow.nodes.length) return { ok: false, error: '这条连线会形成环路' };
  return { ok: true, edges };
}

export function connect(workflow, edge) {
  const result = canConnect(workflow, edge);
  if (!result.ok) return result;
  return { ok: true, workflow: { ...workflow, edges: result.edges } };
}

export function disconnect(workflow, { to, toPort }) {
  return { ...workflow, edges: workflow.edges.filter((edge) => !(edge.to === to && edge.toPort === toPort)) };
}

export function topoOrder(workflow) {
  const indegree = new Map(workflow.nodes.map((node) => [node.id, 0]));
  const outgoing = new Map(workflow.nodes.map((node) => [node.id, []]));
  for (const edge of workflow.edges) {
    if (!indegree.has(edge.to) || !outgoing.has(edge.from)) continue;
    indegree.set(edge.to, indegree.get(edge.to) + 1);
    outgoing.get(edge.from).push(edge.to);
  }
  const queue = workflow.nodes.filter((node) => indegree.get(node.id) === 0).map((node) => node.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const next of outgoing.get(id) || []) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  return order;
}

/** 收集某个节点输入端口连了谁（用于执行时取参数）。 */
export function inputSource(workflow, nodeId, port) {
  const edge = workflow.edges.find((item) => item.to === nodeId && item.toPort === port);
  if (!edge) return null;
  const node = workflow.nodes.find((item) => item.id === edge.from);
  return node ? { node, port: edge.fromPort } : null;
}

/** 从输出节点回溯，得到执行时真正用到的节点集合。 */
export function reachableFromOutput(workflow) {
  const output = workflow.nodes.find((node) => node.type === 'output');
  if (!output) return new Set();
  const seen = new Set();
  const walk = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const edge of workflow.edges) if (edge.to === id) walk(edge.from);
  };
  walk(output.id);
  return seen;
}

/** 执行：沿拓扑顺序收集参数（纯函数，不碰音频）。 */
export function resolveWorkflowParams(workflow) {
  const reachable = reachableFromOutput(workflow);
  const order = topoOrder(workflow);
  const result = { language: 'ja', text: '', style: { portamento: 0.06, vibrato: 0.22, vibratoRate: 5.4 }, nodes: [] };
  for (const id of order) {
    const node = workflow.nodes.find((item) => item.id === id);
    if (!node || !reachable.has(id)) continue;
    result.nodes.push(node.type);
    if (node.type === 'lyrics') result.text = String(node.params.text || '');
    if (node.type === 'language') result.language = node.params.language || 'ja';
    if (node.type === 'pitch') {
      result.style = {
        portamento: Number(node.params.portamento ?? 0.06),
        vibrato: Number(node.params.vibrato ?? 0.22),
        vibratoRate: Number(node.params.vibratoRate ?? 5.4)
      };
    }
  }
  return result;
}

// Resolve the connected chain. Structural validation also allows unfinished graphs to be edited.
export function resolveWorkshopRender(workflow, trackEngine = 'utau') {
  const check = validateWorkflow(workflow);
  if (!check.ok) throw new Error(check.errors[0]);
  const output = workflow.nodes.find(node => node.type === 'output');
  const render = inputSource(workflow, output?.id, 'audio')?.node;
  const voice = inputSource(workflow, render?.id, 'voice')?.node;
  const language = inputSource(workflow, render?.id, 'phonemes')?.node;
  const lyrics = inputSource(workflow, language?.id, 'text')?.node;
  if (!render || !voice || !language || !lyrics) {
    throw new Error('请连接歌词 → 语言 → 歌声渲染 → 输出，并将声库接到渲染节点。');
  }
  const selected = voice.params?.engine;
  const engine = selected && selected !== 'track' ? selected : trackEngine;
  if (!['utau', 'diffsinger', 'builtin', 'vocaloid'].includes(engine)) throw new Error('歌声引擎无效。');
  return { ...resolveWorkflowParams(workflow), engine };
}

export function workshopNotes(pattern, text) {
  const notes = [...pattern.notes].sort((a, b) => a.start - b.start);
  if (!notes.length) throw new Error('当前 Pattern 没有音符');
  const tokens = text.trim().split(/[\s,，、]+/).filter(Boolean);
  if (tokens.length && tokens.length !== notes.length) {
    throw new Error(`请按音符顺序用空格分隔歌词：当前有 ${notes.length} 个音符，输入了 ${tokens.length} 项歌词。`);
  }
  return notes.map((note, i) => ({ ...note, lyric: tokens[i] || note.lyric || 'a' }));
}
