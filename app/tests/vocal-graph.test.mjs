import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultWorkflow, validateWorkflow, connect, canConnect, topoOrder, createNode, resolveWorkflowParams, disconnect, reachableFromOutput, VOCAL_NODE_TYPES } from '../src/vocal-graph.mjs';

test('默认工作流合法且拓扑有序', () => {
  const workflow = defaultWorkflow();
  const result = validateWorkflow(workflow);
  assert.equal(result.ok, true, result.errors.join(','));
  assert.equal(workflow.nodes.length, 6);
  const order = topoOrder(workflow);
  assert.equal(order.length, 6);
  assert.ok(order.indexOf(workflow.nodes[0].id) < order.indexOf(workflow.nodes[5].id));
});

test('类型不匹配的连线会被拒绝', () => {
  const workflow = defaultWorkflow();
  const render = workflow.nodes.find((node) => node.type === 'render');
  const pitch = workflow.nodes.find((node) => node.type === 'pitch');
  const result = canConnect(workflow, { from: pitch.id, fromPort: 'pitch', to: render.id, toPort: 'voice' });
  assert.equal(result.ok, false);
  assert.match(result.error, /类型/);
});

test('环路会被拒绝', () => {
  const workflow = defaultWorkflow();
  const language = workflow.nodes.find((node) => node.type === 'language');
  const lyrics = workflow.nodes.find((node) => node.type === 'lyrics');
  // language 已有 lyrics→language，再造 language→lyrics 会成环
  const patched = { ...workflow, nodes: workflow.nodes.map((node) => node.type === 'lyrics' ? { ...node, type: 'lyrics' } : node) };
  const cyclic = { nodes: [...patched.nodes, { id: 'fake-lyrics-in', type: 'lyrics', params: {} }], edges: [...patched.edges] };
  // 直接构造一个两节点环
  const a = { id: 'a', type: 'language', params: {} };
  const b = { id: 'b', type: 'language', params: {} };
  const loop = { nodes: [a, b], edges: [{ from: 'a', fromPort: 'phonemes', to: 'b', toPort: 'text' }, { from: 'b', fromPort: 'phonemes', to: 'a', toPort: 'text' }] };
  const result = validateWorkflow(loop);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /环路/.test(error)));
  assert.equal(topoOrder(loop).length < loop.nodes.length, true);
});

test('连接会替换同一输入口的旧连线', () => {
  const workflow = defaultWorkflow();
  const render = workflow.nodes.find((node) => node.type === 'render');
  const language = workflow.nodes.find((node) => node.type === 'language');
  const lyrics = workflow.nodes.find((node) => node.type === 'lyrics');
  const result = connect(workflow, { from: lyrics.id, fromPort: 'text', to: render.id, toPort: 'phonemes' });
  // lyrics 输出是 lyrics 类型，render 的 phonemes 需要 phonemes 类型 → 拒绝
  assert.equal(result.ok, false);
  const ok = connect(workflow, { from: language.id, fromPort: 'phonemes', to: render.id, toPort: 'phonemes' });
  assert.equal(ok.ok, true);
  assert.equal(ok.workflow.edges.filter((edge) => edge.to === render.id && edge.toPort === 'phonemes').length, 1);
});

test('断开连线后输出不再可达', () => {
  const workflow = defaultWorkflow();
  const render = workflow.nodes.find((node) => node.type === 'render');
  const output = workflow.nodes.find((node) => node.type === 'output');
  const cut = disconnect(workflow, { to: output.id, toPort: 'audio' });
  const reachable = reachableFromOutput(cut);
  assert.equal(reachable.has(render.id), false);
});

test('参数解析：语言与表情从节点来', () => {
  const workflow = defaultWorkflow();
  workflow.nodes.find((node) => node.type === 'language').params.language = 'zh';
  workflow.nodes.find((node) => node.type === 'pitch').params.vibrato = 0.5;
  workflow.nodes.find((node) => node.type === 'lyrics').params.text = 'nǐ hǎo';
  const params = resolveWorkflowParams(workflow);
  assert.equal(params.language, 'zh');
  assert.equal(params.style.vibrato, 0.5);
  assert.equal(params.text, 'nǐ hǎo');
  assert.equal(params.nodes.length, 6);
  assert.equal(params.nodes[params.nodes.length - 1], 'output');
  assert.equal(params.nodes[0], 'lyrics');
});

test('工坊从已连接声库节点取引擎，输出断开时不能渲染', async () => {
  const { resolveWorkshopRender } = await import('../src/vocal-graph.mjs');
  const workflow = defaultWorkflow();
  const bank = workflow.nodes.find(node => node.type === 'voicebank');
  assert.equal(resolveWorkshopRender(workflow, 'diffsinger').engine, 'diffsinger');
  bank.params.engine = 'utau';
  assert.equal(resolveWorkshopRender(workflow, 'diffsinger').engine, 'utau');
  const output = workflow.nodes.find(node => node.type === 'output');
  assert.throws(() => resolveWorkshopRender(disconnect(workflow, { to: output.id, toPort: 'audio' })), /请连接/);
});

test('工坊歌词按时间顺序覆盖音符，但不改写工程中的原歌词', async () => {
  const { workshopNotes } = await import('../src/vocal-graph.mjs');
  const pattern = { notes: [{ start: 1, lyric: 'か' }, { start: 0, lyric: 'あ' }] };
  assert.deepEqual(workshopNotes(pattern, 'hello world').map(n => n.lyric), ['hello', 'world']);
  assert.deepEqual(workshopNotes(pattern, '').map(n => n.lyric), ['あ', 'か']);
  assert.throws(() => workshopNotes(pattern, 'hello'), /2 个音符/);
});
