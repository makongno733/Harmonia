// HARMONIA 旗舰生产力中心：全局命令面板 (⌘K)、5 套专业工程模板画廊、Web MIDI 硬件键盘接入

import { executeAgentTool } from './agent-api.mjs';
import { newProject, demoProject } from './model.mjs';

export const PROJECT_TEMPLATES = Object.freeze([
  {
    id: 'blank',
    name: '空白专业工程',
    en: 'Blank Studio',
    bpm: 120,
    tag: '自由起步',
    accent: '#8fa4c8',
    desc: '纯净四轨基础骨架，零预设负担，自由搭建你的编曲'
  },
  {
    id: 'touhou-boss',
    name: '东方 Project · 弹幕 Boss 曲',
    en: 'Touhou ZUNpet',
    bpm: 164,
    tag: 'ZUN号 · 164 BPM',
    accent: '#e07a5f',
    desc: '震撼 ZUN 号主奏 + 16 分巴洛克钢琴琶音 + 疾走贝斯 + 东方双踩鼓组'
  },
  {
    id: 'jrock-vocal',
    name: '术力口疾走电音摇滚',
    en: 'Vocaloid Rock',
    bpm: 156,
    tag: 'AI 主唱 · 156 BPM',
    accent: '#f282a8',
    desc: '预置 AI 歌声主唱轨（疾走电音预设）+ 失真吉他强力和弦 + 摇滚鼓'
  },
  {
    id: 'acg-ballad',
    name: '日系 ACG 治愈抒情',
    en: 'J-Pop Ballad',
    bpm: 78,
    tag: '王道进行 · 78 BPM',
    accent: '#5fd4ff',
    desc: '澄澈大钢琴分解 + 温暖弦乐铺底 + 指弹贝斯 + 轻柔抒情鼓'
  },
  {
    id: 'citypop-groove',
    name: 'CityPop / 都市复古律动',
    en: 'CityPop Groove',
    bpm: 116,
    tag: 'Slap 贝斯 · 116 BPM',
    accent: '#f5b84b',
    desc: '电钢琴切分七九和弦 + 合唱清音吉他 + Slap 贝斯 + 16 分迪斯科鼓'
  }
]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 根据模板 ID 创建可立即编辑与播放的工程 */
export async function buildTemplateProject(templateId) {
  if (templateId === 'blank') return newProject();
  const project = demoProject();
  const state = { trackId: project.tracks[0]?.id, notes: new Set() };
  const ctx = {
    project,
    state,
    mutate: (_l, fn) => fn(),
    chooseClip: (tid, cid) => { state.trackId = tid; state.clipId = cid; }
  };

  if (templateId === 'touhou-boss') {
    await executeAgentTool('compose_full_song', {
      title: '幻想红莲夜 · 东方 Boss 模板',
      style: 'touhou',
      bpm: 164,
      root: 9,
      scale: 'minor',
      durationSeconds: 75,
      instruments: ['zun-trumpet', 'grand-piano', 'fingered-bass', 'standard-kit'],
      motif: 'E5:0.5 G5:0.5 A5:0.5 B5:0.5 C6:1.0 B5:0.5 A5:0.5 / G5:0.5 A5:0.5 B5:1.0 E5:2.0'
    }, ctx);
    return project;
  }
  if (templateId === 'jrock-vocal') {
    await executeAgentTool('compose_full_song', {
      title: '星光疾走 · 术力口电音模板',
      style: 'vocaloid',
      bpm: 156,
      root: 0,
      scale: 'major',
      durationSeconds: 64,
      instruments: ['distortion-guitar', 'grand-piano', 'picked-bass', 'standard-kit']
    }, ctx);
    await executeAgentTool('create_vocal_track', {
      name: 'AI 主唱 · 疾走电音',
      language: 'ja',
      preset: 'hyperpop',
      startBar: 4,
      bars: 8,
      motif: 'E4:0.5|き F#4:0.5|み G4:0.5|の A4:0.5|こ B4:1.0|え A4:0.5|が G4:0.5|そ / A4:1.0|ら G4:0.5|に E4:0.5|ひ D4:1.0|び E4:1.0|く'
    }, ctx);
    return project;
  }
  if (templateId === 'citypop-groove') {
    await executeAgentTool('compose_full_song', {
      title: '午夜霓虹 · CityPop 模板',
      style: 'citypop',
      bpm: 116,
      root: 5,
      scale: 'major',
      durationSeconds: 72,
      instruments: ['electric-piano', 'clean-guitar', 'fingered-bass', 'standard-kit']
    }, ctx);
    return project;
  }
  // acg-ballad
  await executeAgentTool('compose_full_song', {
    title: '樱风微光 · 日系抒情模板',
    style: 'jpop-ballad',
    bpm: 78,
    root: 0,
    scale: 'major',
    durationSeconds: 90,
    instruments: ['grand-piano', 'strings', 'fingered-bass', 'standard-kit']
  }, ctx);
  return project;
}

/**
 * Web MIDI API 外接硬件 MIDI 键盘接入控制器（自动识别插拔，支持低延迟实时演奏与录制）
 */
export function initWebMidi({ onNoteOn, onNoteOff, onControlChange, onPitchBend, onDevicesChange }) {
  if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
    onDevicesChange?.([]);
    return { supported: false, dispose: () => {} };
  }
  let access = null;
  const attach = () => {
    if (!access) return;
    const names = [];
    for (const input of access.inputs.values()) {
      names.push(input.name || input.id);
      input.onmidimessage = (evt) => {
        const [status, d1, d2] = evt.data || [];
        const cmd = status & 0xf0;
        const channel = status & 0x0f;
        if (cmd === 0x90 && d2 > 0) {
          onNoteOn?.(d1, clamp(d2 / 127, 0.08, 1));
        } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
          onNoteOff?.(d1);
        } else if (cmd === 0xb0) {
          onControlChange?.({ channel, cc: d1, value: d2, normalized: clamp(d2 / 127, 0, 1) });
        } else if (cmd === 0xe0) {
          const bend14 = ((d2 << 7) | d1) - 8192;
          onPitchBend?.({ channel, value: clamp(bend14 / 8192, -1, 1) });
        }
      };
    }
    onDevicesChange?.(names);
  };
  navigator.requestMIDIAccess({ sysex: false }).then((acc) => {
    access = acc;
    attach();
    acc.onstatechange = () => attach();
  }).catch(() => onDevicesChange?.([]));
  return {
    supported: true,
    dispose: () => {
      if (!access) return;
      for (const input of access.inputs.values()) input.onmidimessage = null;
    }
  };
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/**
 * 全局命令面板（⌘K / Ctrl+K）：零延迟模糊搜索所有工作站动作、视图切换、效果器、模板与 AI 技能
 */
export function openCommandPalette({ openModal, actions = [] }) {
  const dialog = openModal('⌘K 全局命令面板 · HARMONIA', `
    <div class="cmd-palette">
      <input id="cmd-search" class="cmd-search" placeholder="输入命令、视图、效果器、乐器、模板或 AI 动作…" autocomplete="off" spellcheck="false">
      <div class="cmd-list" id="cmd-list"></div>
    </div>
  `, '');
  dialog.classList.add('cmd-palette-dialog');

  const input = dialog.querySelector('#cmd-search');
  const listEl = dialog.querySelector('#cmd-list');
  let activeIdx = 0;

  const getFiltered = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) =>
      a.label.toLowerCase().includes(q)
      || (a.category || '').toLowerCase().includes(q)
      || (a.keywords || '').toLowerCase().includes(q)
    );
  };

  const paintList = () => {
    const items = getFiltered();
    activeIdx = Math.min(activeIdx, Math.max(0, items.length - 1));
    listEl.innerHTML = items.length
      ? items.map((a, idx) => `<button type="button" class="cmd-item ${idx === activeIdx ? 'active' : ''}" data-cmd-idx="${idx}">
          <span class="cmd-cat">${esc(a.category || '命令')}</span>
          <b class="cmd-lbl">${esc(a.label)}</b>
          ${a.shortcut ? `<kbd class="cmd-kbd">${esc(a.shortcut)}</kbd>` : ''}
        </button>`).join('')
      : '<div class="cmd-empty">没有匹配的命令，换个关键词试试</div>';

    listEl.querySelectorAll('[data-cmd-idx]').forEach((btn) => {
      btn.onclick = () => {
        const item = items[Number(btn.dataset.cmdIdx)];
        dialog.close();
        item?.run?.();
      };
    });
  };

  input.oninput = () => { activeIdx = 0; paintList(); };
  input.onkeydown = (e) => {
    const items = getFiltered();
    if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = (activeIdx + 1) % Math.max(1, items.length); paintList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = (activeIdx - 1 + Math.max(1, items.length)) % Math.max(1, items.length); paintList(); }
    else if (e.key === 'Enter' && items[activeIdx]) { e.preventDefault(); const it = items[activeIdx]; dialog.close(); it.run?.(); }
  };

  paintList();
  requestAnimationFrame(() => input.focus());
  return dialog;
}
