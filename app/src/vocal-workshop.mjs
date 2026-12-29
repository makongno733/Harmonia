// 歌声节点工坊的界面层：节点卡片、端口、连线、工具栏。
// 真正的声音由主程序用同一套 renderVocalClip 渲染，这里只负责“看得见、连得上”。
import { VOCAL_NODE_TYPES, VOCAL_PORT_TYPES } from './vocal-graph.mjs';

const NODE_W = 168;

export function nodeHeight(node) {
  const spec = VOCAL_NODE_TYPES[node?.type];
  if (!spec) return 80;
  const rows = Math.max(spec.inputs.length, spec.outputs.length);
  const params = Object.keys(node.params || {}).length;
  const paramRows = node.params?.text ? 1 : params;
  return 44 + rows * 18 + paramRows * 30;
}

export function edgePath(fromNode, fromPort, toNode, toPort) {
  const fromSpec = VOCAL_NODE_TYPES[fromNode?.type];
  const toSpec = VOCAL_NODE_TYPES[toNode?.type];
  if (!fromSpec || !toSpec) return '';
  const outIndex = fromSpec.outputs.findIndex(([name]) => name === fromPort);
  const inIndex = toSpec.inputs.findIndex(([name]) => name === toPort);
  const x1 = (Number.isFinite(Number(fromNode.x)) ? Number(fromNode.x) : 20) + NODE_W;
  const y1 = (Number.isFinite(Number(fromNode.y)) ? Number(fromNode.y) : 20) + 40 + Math.max(0, outIndex) * 18;
  const x2 = Number.isFinite(Number(toNode.x)) ? Number(toNode.x) : 20;
  const y2 = (Number.isFinite(Number(toNode.y)) ? Number(toNode.y) : 20) + 40 + Math.max(0, inIndex) * 18;
  const dx = Math.max(30, Math.abs(x2 - x1) * 0.45);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

export function workshopMarkup({ workflow, icon, selected, status, running }) {
  const nodes = (workflow?.nodes || []).map((node) => {
    const spec = VOCAL_NODE_TYPES[node?.type];
    if (!spec) return '';
    const safeId = escapeHtml(String(node.id ?? ''));
    const safeTitle = escapeHtml(String(spec.title));
    const nx = Number.isFinite(Number(node.x)) ? Number(node.x) : 20;
    const ny = Number.isFinite(Number(node.y)) ? Number(node.y) : 20;
    const inputs = spec.inputs.map(([port, type], index) => {
      const safePort = escapeHtml(String(port));
      const safeType = escapeHtml(String(type));
      return `<button class="vw-port in ${selected?.to === node.id && selected?.toPort === port ? 'pending' : ''}" data-input="${safeId}:${safePort}" style="top:${34 + index * 18}px" title="输入：${safeType}"></button>
      <span class="vw-port-label in" style="top:${34 + index * 18}px">${safeType}</span>`;
    }).join('');
    const outputs = spec.outputs.map(([port, type], index) => {
      const safePort = escapeHtml(String(port));
      const safeType = escapeHtml(String(type));
      return `<button class="vw-port out ${selected?.from === node.id && selected?.fromPort === port ? 'pending' : ''}" data-output="${safeId}:${safePort}" style="top:${34 + index * 18}px" title="输出：${safeType}"></button>
      <span class="vw-port-label out" style="top:${34 + index * 18}px">${safeType}</span>`;
    }).join('');
    const params = Object.entries(node.params || {}).map(([key, value]) => {
      const safeKey = escapeHtml(String(key));
      if (key === 'text') return `<input class="vw-text" data-param="${safeId}:${safeKey}" value="${escapeHtml(String(value ?? ''))}" aria-label="歌词" placeholder="留空沿用音符歌词">`;
      if (key === 'engine') return `<select class="vw-select" data-param="${safeId}:${safeKey}" aria-label="歌声引擎"><option value="track" ${value === 'track' ? 'selected' : ''}>沿用轨道</option><option value="utau" ${value === 'utau' ? 'selected' : ''}>UTAU</option><option value="diffsinger" ${value === 'diffsinger' ? 'selected' : ''}>DiffSinger</option></select>`;
      if (key === 'language') return `<select class="vw-select" data-param="${safeId}:${safeKey}" aria-label="语言"><option value="ja" ${value === 'ja' ? 'selected' : ''}>日语</option><option value="zh" ${value === 'zh' ? 'selected' : ''}>中文</option><option value="en" ${value === 'en' ? 'selected' : ''}>英语</option><option value="fr" ${value === 'fr' ? 'selected' : ''}>法语</option></select>`;
      const name = escapeHtml(String({ portamento: '滑音', vibrato: '颤音', vibratoRate: '速率' }[key] || key));
      const numVal = Number.isFinite(Number(value)) ? Number(value) : 0;
      return `<label class="vw-param"><span>${name}</span><input type="number" data-param="${safeId}:${safeKey}" value="${numVal}" step="0.01" aria-label="${name}"></label>`;
    }).join('');
    return `<div class="vw-node" data-node="${safeId}" style="left:${nx}px;top:${ny}px">
      <header data-drag="${safeId}"><b>${safeTitle}</b><button class="vw-remove" data-remove="${safeId}" aria-label="删除节点">×</button></header>
      ${inputs}${outputs}
      <div class="vw-params">${params}</div>
    </div>`;
  }).join('');
  const edges = (workflow?.edges || []).map((edge) => {
    const from = (workflow?.nodes || []).find((node) => node.id === edge.from);
    const to = (workflow?.nodes || []).find((node) => node.id === edge.to);
    if (!from || !to || !VOCAL_NODE_TYPES[from.type] || !VOCAL_NODE_TYPES[to.type]) return '';
    const d = edgePath(from, edge.fromPort, to, edge.toPort);
    if (!d) return '';
    return `<path class="vw-edge" d="${d}" data-edge="${escapeHtml(String(edge.to ?? ''))}:${escapeHtml(String(edge.toPort ?? ''))}"></path>`;
  }).join('');
  const palette = Object.entries(VOCAL_NODE_TYPES).map(([type, spec]) => `<button class="vw-add" data-add="${escapeHtml(String(type))}">${escapeHtml(String(spec.title))}</button>`).join('');
  return `<div class="vocal-workshop">
    <div class="vw-toolbar">
      <div class="vw-palette">${palette}</div>
      <div class="vw-presets"><button data-style="soft">轻声</button><button data-style="standard">标准</button><button data-style="drama">戏剧</button></div>
      <div class="vw-actions"><button id="vw-run" class="primary" ${running ? 'disabled' : ''}>${icon('play')}试听</button><button id="vw-export" ${running ? 'disabled' : ''}>${icon('export')}导出 WAV</button><button id="vw-bank">${icon('folder')}选择 DiffSinger 声库</button><button id="vw-cancel" ${running ? '' : 'disabled'}>${icon('stop')}取消</button><button id="vw-save">${icon('save')}保存</button><button id="vw-apply" class="primary">${icon('check')}应用到片段</button></div>
    </div>
    <div class="vw-canvas" id="vw-canvas">
      <svg class="vw-wires" width="100%" height="100%">${edges}</svg>
      ${nodes}
      ${workflow.nodes.length ? '' : '<p class="vw-empty">从上面的按钮添加节点</p>'}
    </div>
    <div class="vw-status ${status?.error ? 'error' : ''}" id="vw-status">${escapeHtml(status?.text || '')}</div>
  </div>`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export function bindWorkshop({ dialog, icon, initialStatus, getWorkflow, setWorkflow, onChange, onRun, onCancel, onSave, onChooseBank, onApply, setStatus }) {
  let pendingOutput = null;

  let lastStatus = initialStatus;
  let running = false;
  const isRunning = () => running;
  const applyStatus = (value) => { lastStatus = value; setStatus(value); };
  const refresh = () => {
    const workflow = getWorkflow();
    dialog.querySelector('.vocal-workshop').outerHTML = workshopMarkup({ workflow, icon, selected: pendingOutput, status: lastStatus, running: isRunning() });
    bind();
  };
  const bind = () => {
    const root = dialog.querySelector('.vocal-workshop');
    if (!root) return;
    const canvas = root.querySelector('#vw-canvas');
    root.querySelectorAll('[data-add]').forEach((button) => {
      button.onclick = () => { onChange(addNode(getWorkflow(), button.dataset.add)); };
    });
    root.querySelectorAll('[data-remove]').forEach((button) => {
      button.onclick = () => { onChange(removeNode(getWorkflow(), button.dataset.remove)); };
    });
    root.querySelectorAll('[data-param]').forEach((input) => {
      input.onchange = () => {
        const [nodeId, key] = input.dataset.param.split(':');
        const workflow = getWorkflow();
        const node = workflow.nodes.find((item) => item.id === nodeId);
        if (!node) return;
        node.params[key] = ['text', 'language', 'engine'].includes(key) ? input.value : Number(input.value);
        setWorkflow(workflow);
        applyStatus({ text: '已更新 ' + key });
      };
    });
    root.querySelectorAll('[data-output]').forEach((button) => {
      button.onclick = (event) => {
        event.stopPropagation();
        const [nodeId, port] = button.dataset.output.split(':');
        pendingOutput = pendingOutput && pendingOutput.from === nodeId && pendingOutput.fromPort === port ? null : { from: nodeId, fromPort: port };
        root.querySelectorAll('[data-output]').forEach((item) => {
          const active = pendingOutput && item.dataset.output === pendingOutput.from + ':' + pendingOutput.fromPort;
          item.classList.toggle('pending', Boolean(active));
        });
        applyStatus({ text: pendingOutput ? '再点一个输入端口完成连接' : '' });
      };
    });
    root.querySelectorAll('[data-input]').forEach((button) => {
      button.onclick = (event) => {
        event.stopPropagation();
        if (!pendingOutput) { applyStatus({ text: '先点一个输出端口', error: true }); return; }
        const [nodeId, port] = button.dataset.input.split(':');
        const result = connect(getWorkflow(), { ...pendingOutput, to: nodeId, toPort: port });
        if (!result.ok) { applyStatus({ text: result.error, error: true }); pendingOutput = null; return; }
        pendingOutput = null;
        onChange(result.workflow);
      };
    });
    root.querySelectorAll('[data-drag]').forEach((header) => {
      header.onpointerdown = (event) => {
        if (event.target.closest('[data-remove]')) return;
        event.preventDefault();
        const id = header.dataset.drag;
        const node = getWorkflow().nodes.find((item) => item.id === id);
        if (!node) return;
        const startX = event.clientX, startY = event.clientY, originX = node.x, originY = node.y;
        const element = Array.from(root.querySelectorAll('[data-node]')).find((el) => el.dataset.node === id);
        if (!element) return;
        const move = (moveEvent) => {
          const x = Math.max(0, Math.min(canvas.clientWidth - NODE_W - 4, originX + moveEvent.clientX - startX));
          const y = Math.max(0, Math.min(Math.max(20, canvas.clientHeight - element.offsetHeight - 4), originY + moveEvent.clientY - startY));
          node.x = x; node.y = y;
          element.style.left = x + 'px'; element.style.top = y + 'px';
          redrawWires();
        };
        const up = () => {
          document.removeEventListener('pointermove', move);
          document.removeEventListener('pointerup', up);
          document.removeEventListener('pointercancel', up);
          setWorkflow(getWorkflow());
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        document.addEventListener('pointercancel', up);
        dialog.addEventListener('close', up, { once: true });
      };
    });
    let activeRequest = 0;
    const run = async (mode) => {
      if (running) return;
      const request = ++activeRequest;
      const current = () => request === activeRequest && dialog.open && root.isConnected;
      running = true;
      for (const control of root.querySelectorAll('button, input, select')) control.disabled = true;
      root.querySelector('#vw-run').disabled = true;
      root.querySelector('#vw-export').disabled = true;
      root.querySelector('#vw-bank').disabled = true;
      root.querySelector('#vw-cancel').disabled = false;
      applyStatus({ text: '正在渲染…' });
      try {
        const result = await onRun(structuredClone(getWorkflow()), mode, current);
        if (current()) applyStatus({ text: result });
      } catch (error) {
        if (current()) applyStatus({ text: String(error.message || error), error: true });
      } finally {
        running = false;
        if (root.isConnected) {
          for (const control of root.querySelectorAll('button, input, select')) control.disabled = false;
          root.querySelector('#vw-cancel').disabled = mode !== 'preview' || request !== activeRequest;
        }
      }
    };
    root.querySelector('#vw-run').onclick = () => run('preview');
    root.querySelector('#vw-export').onclick = () => run('export');
    root.querySelector('#vw-cancel').onclick = () => { activeRequest++; onCancel(); applyStatus({ text: '已停止试听，将忽略待返回的渲染结果。' }); };
    root.querySelector('#vw-bank').onclick = async () => {
      try {
        const result = await onChooseBank?.();
        if (result && root.isConnected && dialog.open) { applyStatus({ text: result }); refresh(); }
      } catch (error) { if (root.isConnected) applyStatus({ text: error.message, error: true }); }
    };
    root.querySelector('#vw-save').onclick = () => { onSave(getWorkflow()); applyStatus({ text: '已保存到工程' }); };
    root.querySelector('#vw-apply').onclick = () => {
      try {
        const text = onApply(getWorkflow());
        applyStatus({ text });
      } catch (error) {
        applyStatus({ text: String(error.message || error), error: true });
      }
    };
    root.querySelectorAll('[data-style]').forEach((button) => {
      button.onclick = () => {
        const style = { soft: { portamento: 0.09, vibrato: 0.12, vibratoRate: 4.6 }, standard: { portamento: 0.06, vibrato: 0.22, vibratoRate: 5.4 }, drama: { portamento: 0.14, vibrato: 0.42, vibratoRate: 6.2 } }[button.dataset.style];
        const workflow = getWorkflow();
        const pitch = workflow.nodes.find((node) => node.type === 'pitch');
        if (pitch) Object.assign(pitch.params, style);
        onChange(workflow);
      };
    });
  };

  function redrawWires() {
    const workflow = getWorkflow();
    dialog.querySelectorAll('.vw-edge').forEach((path) => {
      const [toId, toPort] = path.dataset.edge.split(':');
      const to = workflow.nodes.find((node) => node.id === toId);
      const edge = workflow.edges.find((item) => item.to === toId && item.toPort === toPort);
      const from = edge && workflow.nodes.find((node) => node.id === edge.from);
      if (from && to) path.setAttribute('d', edgePath(from, edge.fromPort, to, edge.toPort));
    });
  }

  bind();
  return { refresh };
}

import { connect, createNode, defaultWorkflow } from './vocal-graph.mjs';

export function addNode(workflow, type) {
  const count = workflow.nodes.length;
  const node = createNode(type);
  node.x = 20 + (count % 3) * 196;
  node.y = 14 + Math.floor(count / 3) * 150;
  return { ...workflow, nodes: [...workflow.nodes, node] };
}

export function removeNode(workflow, id) {
  return { nodes: workflow.nodes.filter((node) => node.id !== id), edges: workflow.edges.filter((edge) => edge.from !== id && edge.to !== id) };
}

export function ensureWorkflow(workflow) {
  if (!workflow || !Array.isArray(workflow.nodes) || !workflow.nodes.length) {
    const base = defaultWorkflow();
    base.nodes.forEach((node, index) => { node.x = 20 + (index % 3) * 196; node.y = 14 + Math.floor(index / 3) * 150; });
    return base;
  }
  workflow = structuredClone(workflow);
  workflow.nodes = workflow.nodes.filter((node) => node && typeof node === 'object' && VOCAL_NODE_TYPES[node.type]);
  const validIds = new Set(workflow.nodes.map((node) => node.id));
  workflow.edges = Array.isArray(workflow.edges)
    ? workflow.edges.filter((edge) => edge && validIds.has(edge.from) && validIds.has(edge.to))
    : [];
  for (const node of workflow.nodes) {
    const spec = VOCAL_NODE_TYPES[node.type];
    const allowedKeys = Object.keys(spec.params || {});
    const cleanParams = {};
    for (const key of allowedKeys) {
      cleanParams[key] = node.params?.[key] !== undefined ? node.params[key] : spec.params[key];
    }
    node.params = cleanParams;
    if (node.type === 'voicebank') node.params = { engine: 'track', ...node.params };
    if (!Number.isFinite(node.x)) node.x = 30;
    if (!Number.isFinite(node.y)) node.y = 20;
  }
  return workflow;
}

export const WORKSHOP_PORTS = VOCAL_PORT_TYPES;
