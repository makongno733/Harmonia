// FL Studio 2024 风格 Channel Rack 步进音序器（Harmonia 底部无缝对接工作区）
// 支持 16 步（4 拍 × 4 组色块）零整页重绘点亮/清除、力度预览、小节切换与 7 种一键风格律动模板。

import { uid, clamp } from './model.mjs';
import { generateDrumNotes } from './music-theory.mjs';

export const RACK_DRUM_ROWS = Object.freeze([
  { pitch: 36, name: '底鼓 Kick', short: 'BD', color: '#e07a5f' },
  { pitch: 38, name: '军鼓 Snare', short: 'SD', color: '#f2b84b' },
  { pitch: 39, name: '拍手 Clap', short: 'CP', color: '#e082b4' },
  { pitch: 42, name: '闭镲 Closed HH', short: 'CH', color: '#5fd4ff' },
  { pitch: 46, name: '开镲 Open HH', short: 'OH', color: '#6de09f' },
  { pitch: 48, name: '高通 Hi Tom', short: 'HT', color: '#b983ff' },
  { pitch: 45, name: '中通 Mid Tom', short: 'MT', color: '#9c89ff' },
  { pitch: 49, name: '吊镲 Crash', short: 'CR', color: '#ffd97d' }
]);

const RACK_GROOVES = Object.freeze([
  { id: 'touhou', name: '东方疾走' },
  { id: 'deco27', name: 'DECO*27' },
  { id: 'edm', name: 'EDM 四拍' },
  { id: 'citypop', name: 'CityPop' },
  { id: 'lofi', name: 'Lo-Fi' },
  { id: 'trap', name: 'Trap 808' },
  { id: 'jazz', name: 'Jazz Swing' }
]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 挂载 FL Studio Channel Rack 步进音序器到目标容器（全部点击操作零全页 render） */
export function mountStepSequencer({
  container, track, pattern, project, audio, mutate, clone, markChanged, toast
}) {
  if (!container || !track || !pattern) return () => {};
  const totalBars = Math.max(1, Math.ceil((pattern.length || 16) / 4));
  let activeBar = 0;

  // 若为鼓轨展示 8 大标准鼓件；若为旋律/和弦轨展示当前调式内 8 个和弦/音阶步进轨
  const isDrum = track.instrument === 'drums' || (track.voice?.instrumentId || '').includes('kit');
  const root = (project.root || 0) % 12;
  const rows = isDrum
    ? RACK_DRUM_ROWS
    : [0, 2, 4, 5, 7, 9, 11, 12].reverse().map((iv, idx) => {
        const midi = 60 + root + iv;
        const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
        return {
          pitch: midi,
          name: `${names[midi % 12]}${Math.floor(midi / 12) - 1} 旋律步进`,
          short: `${names[midi % 12]}${Math.floor(midi / 12) - 1}`,
          color: ['#f5b84b', '#5fd4ff', '#6de09f', '#ff9f54', '#b983ff', '#e07a5f', '#68e8d8', '#ffd97d'][idx % 8]
        };
      });

  const stepStart = (bar, step) => bar * 4 + step * 0.25;
  const findStepNote = (pitch, bar, step) => {
    const s = stepStart(bar, step);
    return pattern.notes.find((n) => Math.round(n.pitch) === pitch && Math.abs(n.start - s) < 0.06);
  };

  const paintRack = () => {
    const barBtns = Array.from({ length: Math.min(8, totalBars) }, (_, i) =>
      `<button type="button" class="rack-bar-btn ${i === activeBar ? 'active' : ''}" data-rack-bar="${i}">M${i + 1}</button>`
    ).join('');

    const rowsHtml = rows.map((r) => {
      const cells = Array.from({ length: 16 }, (_, step) => {
        const hit = findStepNote(r.pitch, activeBar, step);
        const grp = Math.floor(step / 4) % 2 === 0 ? 'g-a' : 'g-b';
        return `<button type="button" class="rack-step ${grp} ${hit ? 'on' : ''}" data-rack-pitch="${r.pitch}" data-rack-step="${step}" style="--step-col:${r.color}" aria-pressed="${Boolean(hit)}" title="${r.name} · 第 ${activeBar + 1} 小节 第 ${step + 1} 步（点击开关）"></button>`;
      }).join('');
      return `<div class="rack-row">
        <button type="button" class="rack-lane-label" data-rack-audition="${r.pitch}" style="--step-col:${r.color}" title="点击试听 ${r.name}">
          <i></i><b>${esc(r.short)}</b><span>${esc(r.name)}</span>
        </button>
        <div class="rack-steps">${cells}</div>
      </div>`;
    }).join('');

    container.innerHTML = `<div class="fl-rack-studio">
      <div class="rack-toolbar">
        <div class="rack-title"><b>FL CHANNEL RACK</b><span>${esc(track.name)} · 16 步步进音序器</span></div>
        <div class="rack-bars">${barBtns}</div>
        ${isDrum ? `<div class="rack-grooves">${RACK_GROOVES.map((g) => `<button type="button" class="rack-groove-btn" data-rack-groove="${g.id}">${g.name}</button>`).join('')}</div>` : ''}
        <button type="button" class="rack-clear-btn" id="rack-clear-bar" title="清空当前小节步进">清本小节</button>
      </div>
      <div class="rack-grid">${rowsHtml}</div>
    </div>`;

    container.querySelectorAll('[data-rack-bar]').forEach((b) => {
      b.onclick = () => { activeBar = Number(b.dataset.rackBar); paintRack(); };
    });
    container.querySelectorAll('[data-rack-audition]').forEach((b) => {
      b.onclick = () => audio.preview({ pitch: Number(b.dataset.rackAudition), velocity: 0.85, duration: 0.25 }, track).catch(() => {});
    });
    container.querySelectorAll('[data-rack-step]').forEach((btn) => {
      btn.onclick = () => {
        const pitch = Number(btn.dataset.rackPitch);
        const step = Number(btn.dataset.rackStep);
        const existing = findStepNote(pitch, activeBar, step);
        const before = clone(project);
        let nowOn = false;
        if (existing) {
          pattern.notes = pattern.notes.filter((n) => n.id !== existing.id);
          nowOn = false;
        } else {
          pattern.notes.push({
            id: uid(),
            start: stepStart(activeBar, step),
            duration: 0.24,
            pitch,
            velocity: step % 4 === 0 ? 0.92 : 0.78
          });
          pattern.notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
          nowOn = true;
          audio.preview({ pitch, velocity: 0.82, duration: 0.2 }, track).catch(() => {});
        }
        btn.classList.toggle('on', nowOn);
        btn.setAttribute('aria-pressed', String(nowOn));
        markChanged(before, nowOn ? '步进写入' : '步进清除');
      };
    });
    container.querySelectorAll('[data-rack-groove]').forEach((btn) => {
      btn.onclick = () => {
        const style = btn.dataset.rackGroove;
        const sBeat = activeBar * 4, eBeat = sBeat + 4;
        const fresh = generateDrumNotes({ startBar: activeBar, bars: 1, style, velocity: 0.82 });
        mutate(`套用 ${btn.textContent} 步进律动`, () => {
          pattern.notes = [...pattern.notes.filter((n) => n.start < sBeat || n.start >= eBeat), ...fresh].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
        });
        paintRack();
        toast(`已为第 ${activeBar + 1} 小节写入「${btn.textContent}」步进鼓组`);
      };
    });
    const clr = container.querySelector('#rack-clear-bar');
    if (clr) {
      clr.onclick = () => {
        const sBeat = activeBar * 4, eBeat = sBeat + 4;
        mutate('清空步进小节', () => {
          pattern.notes = pattern.notes.filter((n) => n.start < sBeat || n.start >= eBeat);
        });
        paintRack();
      };
    }
  };

  paintRack();
  return () => {};
}
