#!/usr/bin/env node
// HARMONIA · 和律 — Live + Offline 双模 MCP Server v2.1.0（Model Context Protocol, stdio JSON-RPC 2.0）
// 当桌面端 Harmonia 运行中时，自动通过本地回环 Live Bridge 直连正在编辑的 DAW 窗口实时执行全部 36 项工具；
// 当桌面端未运行时，无缝回退到离线模式读写 .teamo / .museline 工程并运行六维乐评与乐理引擎。

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const { pathToFileURL } = require('node:url');

const loadSrc = (rel) => import(pathToFileURL(path.resolve(__dirname, '..', 'src', rel)).href);

let SERVER_VERSION = '2.3.0';
try {
  const pkg = require('../package.json');
  if (pkg?.version) SERVER_VERSION = String(pkg.version);
} catch {}

let modulesLoader = () => Promise.all([
  loadSrc('model.mjs'),
  loadSrc('agent-api.mjs'),
  loadSrc('ai-skills.mjs')
]).then(([model, agent, skills]) => ({ model, agent, skills }));
let modulesPromise = null;
function getModules() {
  if (!modulesPromise) {
    modulesPromise = modulesLoader();
  }
  return modulesPromise;
}

/** 查找正在运行的 Harmonia 本地回环 MCP Bridge */
async function discoverLiveBridge() {
  const candidates = [];
  if (process.env.HARMONIA_MCP_BRIDGE) candidates.push(process.env.HARMONIA_MCP_BRIDGE);
  const home = os.homedir();
  if (process.platform === 'darwin') {
    candidates.push(
      path.join(home, 'Library', 'Application Support', 'Museline', 'mcp-bridge.json'),
      path.join(home, 'Library', 'Application Support', 'KITHARA', 'mcp-bridge.json')
    );
  } else if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    candidates.push(
      path.join(appData, 'Museline', 'mcp-bridge.json'),
      path.join(appData, 'KITHARA', 'mcp-bridge.json')
    );
  } else {
    candidates.push(
      path.join(home, '.config', 'Museline', 'mcp-bridge.json'),
      path.join(home, '.config', 'KITHARA', 'mcp-bridge.json')
    );
  }
  for (const file of candidates) {
    try {
      const cfg = JSON.parse(await fs.readFile(file, 'utf8'));
      if (!cfg?.port || !cfg?.token) continue;
      const res = await fetch(`http://127.0.0.1:${cfg.port}/health`, {
        headers: { Authorization: `Bearer ${cfg.token}` },
        signal: AbortSignal.timeout(1200)
      });
      if (res.ok) {
        const health = await res.json();
        if (health?.ok && health?.connected) return { ...cfg, health };
      }
    } catch {}
  }
  return null;
}

async function execLiveTool(tool, args = {}) {
  const live = await discoverLiveBridge();
  if (!live) return null;
  const res = await fetch(`http://127.0.0.1:${live.port}/exec`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${live.token}`
    },
    body: JSON.stringify({ tool, args }),
    signal: AbortSignal.timeout(30000)
  });
  const text = await res.text();
  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) {
    throw new Error(parsed?.error || `Harmonia Live Bridge HTTP ${res.status}`);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Harmonia Live Bridge 返回了非 JSON 响应。');
  }
  return parsed;
}

const MCP_TOOLS = [
  {
    name: 'harmonia_live_status',
    description: '检测桌面端 HARMONIA · 和律 是否正在运行以及实时 Live MCP 桥接状态',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'harmonia_live_tool',
    description: '直接在运行中的 Harmonia DAW 窗口实时执行全部 36 项 Super Music Agent 工具（如 read_notes / write_motif_notes / create_vocal_track / configure_proq_eq / configure_soundgoodizer / auto_mix_project / analyze_mix_audio / play_preview 等）',
    inputSchema: {
      type: 'object',
      properties: {
        tool: { type: 'string', description: 'Harmonia Agent 工具名，如 get_project_state / read_notes / write_motif_notes / analyze_mix_audio / auto_mix_project' },
        args: { type: 'object', description: '传给该工具的结构化参数' }
      },
      required: ['tool']
    }
  },
  {
    name: 'harmonia_get_live_state',
    description: '实时读取当前打开的 Harmonia 工程总览、音轨、段落标记与创作蓝图',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'harmonia_read_notes',
    description: '实时读取运行中 Harmonia 工程指定音轨与小节的真实音符与歌词（紧凑乐谱）',
    inputSchema: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        startBar: { type: 'integer' },
        bars: { type: 'integer' }
      }
    }
  },
  {
    name: 'harmonia_write_motif',
    description: '向运行中的 Harmonia 工程写入精准紧凑动机乐谱（可选按 A-A\'-B-A\'\' 自动发展展开）',
    inputSchema: {
      type: 'object',
      properties: {
        trackId: { type: 'string' },
        motif: { type: 'string' },
        startBar: { type: 'integer' },
        developAcrossBars: { type: 'integer' },
        progression: { type: 'string' }
      },
      required: ['motif']
    }
  },
  {
    name: 'harmonia_analyze_mix',
    description: '实时对当前运行中的 Harmonia 工程运行 5 频段频谱、LUFS、True Peak 与六维乐评质检',
    inputSchema: {
      type: 'object',
      properties: {
        startBar: { type: 'integer' },
        bars: { type: 'integer' },
        goal: { type: 'string' }
      }
    }
  },
  {
    name: 'harmonia_compose_song',
    description: '生成完整可编辑的多轨 .teamo MIDI 工程（支持 15+ 曲风含 touhou/vocaloid/citypop/edm/epic-sawano；不传 outputPath 时直接写入运行中的桌面窗口）',
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', description: '可选：输出 .teamo 文件的绝对路径；留空时直连桌面端实时写入' },
        title: { type: 'string' },
        style: { type: 'string', enum: ['jpop-ballad', 'royal-road', 'lofi', 'pop', 'cinematic', 'rock', 'canon', 'touhou', 'vocaloid', 'citypop', 'edm', 'trap', 'epic-sawano', 'ghibli', 'jazz'] },
        bpm: { type: 'number' },
        root: { type: 'integer', description: '0=C, 2=D, 4=E, ... 11=B' },
        scale: { type: 'string', enum: ['major', 'minor', 'ionian', 'aeolian', 'harmonicMinor', 'melodicMinor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'pentatonicMajor', 'pentatonicMinor'] },
        durationSeconds: { type: 'integer' },
        instruments: { type: 'array', items: { type: 'string' } },
        motif: { type: 'string' }
      }
    }
  },
  {
    name: 'harmonia_audit_project',
    description: '对运行中的工程或指定 .teamo / .museline 文件运行六维 0-100 严苛音乐与声学质检',
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: { type: 'string', description: '可选：.teamo 或 .museline 文件路径；留空时质检当前实时窗口工程' },
        prompt: { type: 'string', description: '可选：原始创作目标描述' }
      }
    }
  },
  {
    name: 'harmonia_list_skills',
    description: '列出 Harmonia 内置的 12+ 大师编曲/调音/混音 AI Skills 技能配方与全部 36 项工具列表',
    inputSchema: { type: 'object', properties: {} }
  }
];

async function handleToolCall(name, args = {}) {
  const { model, agent, skills } = await getModules();

  if (name === 'harmonia_live_status') {
    const live = await discoverLiveBridge();
    return live
      ? { connected: true, port: live.port, version: live.version, pid: live.pid, toolsCount: agent.AGENT_TOOLS.length }
      : { connected: false, hint: '未检测到运行中的 Harmonia 桌面窗口，仍可使用离线 .teamo 编曲与质检工具。' };
  }

  if (name === 'harmonia_list_skills') {
    return {
      skills: skills.AI_SKILLS.map((s) => ({ id: s.id, name: s.name, short: s.short, category: s.category, desc: s.desc })),
      tools: agent.AGENT_TOOLS.map((t) => ({ name: t.function.name, description: t.function.description }))
    };
  }

  if (name === 'harmonia_live_tool') {
    const liveRes = await execLiveTool(args.tool, args.args || {});
    if (!liveRes) throw new Error('Harmonia 桌面端未运行，无法执行实时工具。请先打开 Harmonia 应用。');
    return liveRes;
  }

  if (name === 'harmonia_get_live_state') {
    const liveRes = await execLiveTool('get_project_state', {});
    if (!liveRes) throw new Error('Harmonia 桌面端未运行。');
    return liveRes;
  }

  if (name === 'harmonia_read_notes') {
    const liveRes = await execLiveTool('read_notes', args);
    if (!liveRes) throw new Error('Harmonia 桌面端未运行。');
    return liveRes;
  }

  if (name === 'harmonia_write_motif') {
    const liveRes = await execLiveTool('write_motif_notes', args);
    if (!liveRes) throw new Error('Harmonia 桌面端未运行。');
    return liveRes;
  }

  if (name === 'harmonia_analyze_mix') {
    const [mix, audit] = await Promise.all([
      execLiveTool('analyze_mix_audio', { startBar: args.startBar, bars: args.bars }),
      execLiveTool('audit_musical_quality', { goal: args.goal || '' })
    ]);
    if (!mix || !audit) throw new Error('Harmonia 桌面端未运行。');
    if (mix.ok === false) throw new Error(mix.error || '频谱分析失败。');
    if (audit.ok === false) throw new Error(audit.error || '乐评质检失败。');
    return { mix: mix.data, audit: audit.data };
  }

  if (name === 'harmonia_audit_project') {
    if (!args.projectPath) {
      const liveRes = await execLiveTool('audit_musical_quality', { goal: String(args.prompt || '') });
      if (liveRes) return liveRes.data || liveRes;
      throw new Error('未传入 projectPath 且桌面端 Harmonia 未运行。');
    }
    const raw = await fs.readFile(path.resolve(String(args.projectPath || '')), 'utf8');
    const proj = model.validateProject(model.normalizeProject(JSON.parse(raw)));
    return agent.auditProjectForAgent(proj, String(args.prompt || ''));
  }

  if (name === 'harmonia_compose_song') {
    if (!args.outputPath) {
      const liveRes = await execLiveTool('compose_full_song', args);
      if (liveRes) return liveRes;
      throw new Error('未传入 outputPath 且桌面端 Harmonia 未运行。');
    }
    const project = model.demoProject();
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
      motif: args.motif || undefined,
      instruments: Array.isArray(args.instruments) && args.instruments.length
        ? args.instruments
        : undefined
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

function startMcpServer(loadModulesOverride = null) {
  if (typeof loadModulesOverride === 'function') {
    modulesLoader = loadModulesOverride;
    modulesPromise = null;
  }
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      return;
    }
    const { id, method, params } = req;
    try {
      if (method === 'initialize') {
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: '2024-11-05',
            capabilities: { tools: {} },
            serverInfo: { name: 'harmonia-mcp', version: SERVER_VERSION }
          }
        });
      }
      if (method === 'ping') {
        return send({ jsonrpc: '2.0', id, result: {} });
      }
      if (method === 'notifications/initialized') return;
      if (method === 'tools/list') {
        return send({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
      }
      if (method === 'tools/call') {
        const data = await handleToolCall(params?.name, params?.arguments || {});
        const isError = Boolean(data && typeof data === 'object' && data.ok === false);
        return send({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
            ...(isError ? { isError: true } : {})
          }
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
}

if (require.main === module) {
  startMcpServer();
}

module.exports = { startMcpServer, handleToolCall, MCP_TOOLS };
