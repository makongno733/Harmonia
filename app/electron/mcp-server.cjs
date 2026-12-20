#!/usr/bin/env node
// HARMONIA · 和律 — 内置零依赖 MCP Server（Model Context Protocol, stdio JSON-RPC 2.0）
// 借鉴 ai-daw / synkopa / tonefold 的外部 Agent 互联能力：
// 可直接接入 Claude Desktop / Cursor / Antigravity 等 MCP 客户端，
// 生成可编辑的 .teamo 多轨 MIDI 工程或对现有工程运行 Cadenza 级质量评估。

const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const { pathToFileURL } = require('node:url');

const loadSrc = (rel) => import(pathToFileURL(path.resolve(__dirname, '..', 'src', rel)).href);

let modulesPromise = null;
function getModules() {
  if (!modulesPromise) {
    modulesPromise = Promise.all([
      loadSrc('model.mjs'),
      loadSrc('agent-api.mjs'),
      loadSrc('ai-skills.mjs')
    ]).then(([model, agent, skills]) => ({ model, agent, skills }));
  }
  return modulesPromise;
}

const MCP_TOOLS = [
  {
    name: 'harmonia_compose_song',
    description: '使用 Harmonia 乐理引擎生成完整可编辑的多轨 .teamo MIDI 工程文件',
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', description: '输出 .teamo 文件的绝对路径' },
        title: { type: 'string' },
        style: { type: 'string', enum: ['jpop-ballad', 'royal-road', 'lofi', 'pop', 'cinematic', 'rock', 'canon'] },
        bpm: { type: 'number' },
        root: { type: 'integer', description: '0=C, 2=D, 4=E, ... 11=B' },
        scale: { type: 'string', enum: ['major', 'minor', 'dorian', 'phrygian', 'lydian'] },
        durationSeconds: { type: 'integer' },
        instruments: { type: 'array', items: { type: 'string' } }
      },
      required: ['outputPath']
    }
  },
  {
    name: 'harmonia_audit_project',
    description: '读取 .teamo / .museline 工程并运行 Cadenza 级音乐与混音质量评估（调式贴合度、动态范围、低中频冲突、效果链完整度）',
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: { type: 'string', description: '.teamo 或 .museline 工程文件路径' },
        prompt: { type: 'string', description: '可选：原始创作目标描述' }
      },
      required: ['projectPath']
    }
  },
  {
    name: 'harmonia_list_skills',
    description: '列出 Harmonia 内置的全部专业编曲与混音 AI Skills 技能配方',
    inputSchema: { type: 'object', properties: {} }
  }
];

async function handleToolCall(name, args = {}) {
  const { model, agent, skills } = await getModules();
  if (name === 'harmonia_list_skills') {
    return {
      skills: skills.AI_SKILLS.map((s) => ({ id: s.id, name: s.name, short: s.short, desc: s.desc }))
    };
  }
  if (name === 'harmonia_audit_project') {
    const raw = await fs.readFile(path.resolve(String(args.projectPath || '')), 'utf8');
    const proj = model.validateProject(model.normalizeProject(JSON.parse(raw)));
    return agent.auditProjectForAgent(proj, String(args.prompt || ''));
  }
  if (name === 'harmonia_compose_song') {
    let project = model.demoProject();
    const state = { trackId: project.tracks[0]?.id, notes: new Set() };
    const ctx = {
      project,
      state,
      mutate: (_label, fn) => fn(),
      chooseClip: (tid, cid) => { state.trackId = tid; state.clipId = cid; }
    };
    const res = await agent.executeAgentTool('compose_full_song', {
      title: args.title || 'Harmonia MCP Composition',
      style: args.style || 'jpop-ballad',
      bpm: args.bpm || 96,
      root: args.root ?? 0,
      scale: args.scale || 'major',
      durationSeconds: args.durationSeconds || 120,
      instruments: Array.isArray(args.instruments) && args.instruments.length
        ? args.instruments
        : ['grand-piano', 'strings', 'fingered-bass', 'standard-kit']
    }, ctx);
    const outPath = path.resolve(String(args.outputPath));
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, JSON.stringify(project, null, 2), 'utf8');
    return { ...res, outputPath: outPath, audit: agent.auditProjectForAgent(project, args.title || '') };
  }
  throw new Error(`Unknown MCP tool: ${name}`);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try { req = JSON.parse(trimmed); } catch { return; }
  const { id, method, params } = req;
  try {
    if (method === 'initialize') {
      return send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'harmonia-mcp', version: '1.2.6' }
        }
      });
    }
    if (method === 'notifications/initialized') return;
    if (method === 'tools/list') {
      return send({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    }
    if (method === 'tools/call') {
      const data = await handleToolCall(params?.name, params?.arguments || {});
      return send({
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
      });
    }
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    if (id !== undefined) {
      send({ jsonrpc: '2.0', id, error: { code: -32000, message: String(err?.message || err) } });
    }
  }
});
