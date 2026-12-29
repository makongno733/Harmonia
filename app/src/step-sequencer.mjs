// FL Studio 2024 风格 Channel Rack 步进音序器（Harmonia 底部无缝对接工作区）
// 1) 每行乐器槽均可拖拽上下排序（rackOrder 持久化，支持撤销）。
// 2) 每个乐器名称正下方的发光色条可直接左右拖拽调节该部件真实增益/力度（双击复位 100%），并支持单行静音 LED 与点击试听。
// 3) 支持 16 步按住拖刷连续点亮/擦除、右键划擦、小节切换（M1–M8）与 7 种一键风格律动模板（零整页 DOM 重建）。

import { uid, clamp } from './model.mjs';
import { generateDrumNotes } from './music-theory.mjs';
import { pieceForPitch, normalizeDrums } from './drums.mjs';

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
  { id: 'vocaloid', name: '疾走摇滚' },
  { id: 'edm', name: 'EDM 四拍' },
  { id: 'citypop', name: 'CityPop' },
  { id: 'lofi', name: 'Lo-Fi' },
  { id: 'trap', name: 'Trap 808' },
  { id: 'jazz', name: 'Jazz Swing' }
]);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 挂载 FL Studio Channel Rack 步进音序器到目标容器（全部点击/拖拉操作零全页 render） */
export function mountStepSequencer({
  container, track, pattern, project, audio, state, mutate, clone, markChanged, toast
}) {
  if (!container || !track || !pattern) return () => {};
  const totalBars = Math.max(1, Math.ceil((pattern.length || 16) / 4));
  const ui = (state && typeof state === 'object') ? (state.rackUi ||= { activeBar: 0 }) : { activeBar: 0 };
  let activeBar = Math.max(0, Math.min(totalBars - 1, Number(ui.activeBar) || 0));

  const isDrum = track.instrument === 'drums' || (track.voice?.instrumentId || '').includes('kit');
  const root = (project.root || 0) % 12;
  const baseRows = isDrum
    ? RACK_DRUM_ROWS.map((r) => ({ ...r }))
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

  // 按用户拖拽保存的行顺序排列（可自由上下拖动每个步进槽）
  const orderedRows = () => {
    const order = Array.isArray(track.rackOrder) ? track.rackOrder : [];
    if (!order.length) return baseRows;
    const byPitch = new Map(baseRows.map((r) => [r.pitch, r]));
    const out = [];
    for (const p of order) { if (byPitch.has(p)) { out.push(byPitch.get(p)); byPitch.delete(p); } }
    for (const rest of byPitch.values()) out.push(rest);
    return out;
  };

  // 读取/写入每个步进乐器行的增益（鼓组直通真实 track.drums.pieces[id].gain + 实时声道，旋律行直通该行力度倍率）
  const getRowGain = (pitch) => {
    if (isDrum) {
      const pieceId = pieceForPitch(pitch);
      const drums = normalizeDrums(track.drums);
      return clamp(drums.pieces[pieceId]?.gain ?? 1, 0, 1.8);
    }
    return clamp(track.rackRowGains?.[pitch] ?? 1, 0, 1.6);
  };

  const setRowGainLive = (pitch, val) => {
    const clamped = clamp(val, 0, isDrum ? 1.8 : 1.6);
    if (isDrum) {
      if (!track.drums) track.drums = normalizeDrums();
      const pieceId = pieceForPitch(pitch);
      if (!track.drums.pieces[pieceId]) track.drums.pieces[pieceId] = { gain: 1, pan: 0, low: 0, mid: 0, high: 0 };
      track.drums.pieces[pieceId].gain = +clamped.toFixed(3);
      audio.updateTrackLive?.(track);
    } else {
      if (!track.rackRowGains) track.rackRowGains = {};
      track.rackRowGains[pitch] = +clamped.toFixed(3);
      const targetVel = clamp(0.82 * clamped, 0.12, 1);
      for (const n of pattern.notes) {
        if (Math.round(n.pitch) === pitch) n.velocity = +targetVel.toFixed(3);
      }
    }
    return clamped;
  };

  const stepStart = (bar, step) => bar * 4 + step * 0.25;
  const findStepNote = (pitch, bar, step) => {
    const s = stepStart(bar, step);
    return pattern.notes.find((n) => Math.round(n.pitch) === pitch && Math.abs(n.start - s) < 0.06);
  };

  const toggleStepCell = (btn, forceState = null) => {
    const pitch = Number(btn.dataset.rackPitch);
    const step = Number(btn.dataset.rackStep);
    const existing = findStepNote(pitch, activeBar, step);
    const wantOn = forceState === null ? !existing : forceState;
    if (wantOn === Boolean(existing)) return false;
    if (wantOn) {
      const g = getRowGain(pitch);
      const vel = clamp((step % 4 === 0 ? 0.92 : 0.78) * (isDrum ? 1 : g), 0.15, 1);
      pattern.notes.push({
        id: uid(),
        start: stepStart(activeBar, step),
        duration: 0.24,
        pitch,
        velocity: +vel.toFixed(3)
      });
      pattern.notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      audio.preview({ pitch, velocity: clamp(0.82 * g, 0.15, 1), duration: 0.2 }, track).catch(() => {});
    } else if (existing) {
      pattern.notes = pattern.notes.filter((n) => n.id !== existing.id);
    }
    btn.classList.toggle('on', wantOn);
    btn.setAttribute('aria-pressed', String(wantOn));
    return true;
  };

  const paintRack = () => {
    const rows = orderedRows();
    const barBtns = Array.from({ length: Math.min(8, totalBars) }, (_, i) =>
      `<button type="button" class="rack-bar-btn ${i === activeBar ? 'active' : ''}" data-rack-bar="${i}">M${i + 1}</button>`
    ).join('');

    const rowsHtml = rows.map((r) => {
      const rowGain = getRowGain(r.pitch);
      const maxG = isDrum ? 1.8 : 1.6;
      const pct = Math.round(clamp(rowGain / maxG, 0, 1) * 100);
      const gainPctTxt = `${Math.round(rowGain * 100)}%`;
      const isMutedRow = rowGain < 0.02;
      const rowNotes = pattern.notes.filter((n) => Math.round(n.pitch) === r.pitch);
      const isRowSelected = rowNotes.length > 0 && state?.notes && rowNotes.every((n) => state.notes.has(n.id));
      const cells = Array.from({ length: 16 }, (_, step) => {
        const hit = findStepNote(r.pitch, activeBar, step);
        const grp = Math.floor(step / 4) % 2 === 0 ? 'g-a' : 'g-b';
        return `<button type="button" class="rack-step ${grp} ${hit ? 'on' : ''}" data-rack-pitch="${r.pitch}" data-rack-step="${step}" style="--step-col:${r.color}" aria-pressed="${Boolean(hit)}" title="${r.name} · 第 ${activeBar + 1} 小节 第 ${step + 1} 步（点击/拖刷写入，右键擦除）"></button>`;
      }).join('');

      return `<div class="rack-row ${isMutedRow ? 'is-row-muted' : ''} ${rowNotes.length ? 'has-written' : ''} ${isRowSelected ? 'is-row-selected' : ''}" draggable="true" data-rack-row-pitch="${r.pitch}">
        <div class="rack-lane-slot" style="--step-col:${r.color}">
          <div class="rack-lane-top">
            <span class="slot-grip rack-grip" title="按住上下拖动调换乐器槽顺序" aria-hidden="true">⋮⋮</span>
            <button type="button" class="rack-lane-label" data-rack-audition="${r.pitch}" title="点击试听 ${r.name}">
              <i></i><b>${esc(r.short)}</b><span>${esc(r.name)}</span>
            </button>
            ${rowNotes.length ? `<button type="button" class="rack-select-row-btn ${isRowSelected ? 'active' : ''}" data-rack-select-row="${r.pitch}" title="点一下立刻选中本行全部 ${rowNotes.length} 个步进音符">选行 ${rowNotes.length}</button>` : ''}
            <span class="rack-gain-val" data-rack-gain-val="${r.pitch}">${gainPctTxt}</span>
          </div>
          <div class="rack-gain-strip" data-rack-gain-pitch="${r.pitch}" title="左右拖动直接调节 ${r.name} 增益（0–${Math.round(maxG * 100)}%，双击复位 100%）" role="slider" aria-label="${r.name} 增益" aria-valuemin="0" aria-valuemax="${Math.round(maxG * 100)}" aria-valuenow="${Math.round(rowGain * 100)}">
            <div class="rack-gain-fill" style="width:${pct}%"></div>
            <div class="rack-gain-thumb" style="left:${pct}%"></div>
          </div>
        </div>
        <div class="rack-steps">${cells}</div>
      </div>`;
    }).join('');

    container.innerHTML = `<div class="fl-rack-studio">
      <div class="rack-toolbar">
        <div class="rack-title"><b>FL CHANNEL RACK</b><span>${esc(track.name)} · 16 步步进音序器（拖 ⋮⋮ 排序 · 拖色条调增益）</span></div>
        <div class="rack-bars">${barBtns}</div>
        ${isDrum ? `<div class="rack-grooves">${RACK_GROOVES.map((g) => `<button type="button" class="rack-groove-btn" data-rack-groove="${g.id}">${g.name}</button>`).join('')}</div>` : ''}
        <button type="button" class="rack-clear-btn" id="rack-clear-bar" title="清空当前小节步进">清本小节</button>
      </div>
      <div class="rack-grid">${rowsHtml}</div>
    </div>`;

    // 小节切换
    container.querySelectorAll('[data-rack-bar]').forEach((b) => {
      b.onclick = () => { activeBar = Number(b.dataset.rackBar); ui.activeBar = activeBar; paintRack(); };
    });

    // 乐器试听
    container.querySelectorAll('[data-rack-audition]').forEach((b) => {
      b.onclick = () => {
        const pitch = Number(b.dataset.rackAudition);
        audio.preview({ pitch, velocity: clamp(0.85 * getRowGain(pitch), 0.15, 1), duration: 0.25 }, track).catch(() => {});
      };
    });

    // ★ 一键选中已写好的步进行全部音符 ★
    container.querySelectorAll('[data-rack-select-row]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const pitch = Number(b.dataset.rackSelectRow);
        const hits = pattern.notes.filter((n) => Math.round(n.pitch) === pitch);
        if (!hits.length) return;
        if (state) {
          const next = e.shiftKey ? new Set(state.notes) : new Set();
          for (const n of hits) next.add(n.id);
          state.notes = next;
        }
        audio.preview({ pitch, velocity: clamp(0.82 * getRowGain(pitch), 0.15, 1), duration: 0.22 }, track).catch(() => {});
        toast?.(`已立刻选中该行全部 ${hits.length} 个音符`);
        paintRack();
      };
    });

    // ★ 每个乐器下方的水平发光色条：直接左右拖拽调节增益 + 双击复位 100% + 滚轮微调（零全页重绘）★
    container.querySelectorAll('.rack-gain-strip[data-rack-gain-pitch]').forEach((strip) => {
      const pitch = Number(strip.dataset.rackGainPitch);
      const maxG = isDrum ? 1.8 : 1.6;
      const fill = strip.querySelector('.rack-gain-fill');
      const thumb = strip.querySelector('.rack-gain-thumb');
      const rowEl = strip.closest('.rack-row');
      const valEl = rowEl?.querySelector(`[data-rack-gain-val="${pitch}"]`);

      const paintGainUI = (v) => {
        const pct = clamp(v / maxG, 0, 1) * 100;
        if (fill) fill.style.width = `${pct.toFixed(1)}%`;
        if (thumb) thumb.style.left = `${pct.toFixed(1)}%`;
        if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
        strip.setAttribute('aria-valuenow', String(Math.round(v * 100)));
        rowEl?.classList.toggle('is-row-muted', v < 0.02);
      };

      // 防止在色条拖动时触发外层行拖拽
      strip.onmousedown = (e) => e.stopPropagation();
      strip.onpointerdown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        strip.setPointerCapture?.(e.pointerId);
        const before = clone(project);
        const rect = strip.getBoundingClientRect();
        const applyX = (clientX) => {
          const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
          let next = ratio * maxG;
          // 100% 附近磁吸手感
          if (Math.abs(next - 1) < 0.04) next = 1;
          const v = setRowGainLive(pitch, next);
          paintGainUI(v);
        };
        applyX(e.clientX);
        const onMove = (ev) => applyX(ev.clientX);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          markChanged(before, '调节步进乐器增益');
          audio.preview({ pitch, velocity: clamp(0.82 * getRowGain(pitch), 0.12, 1), duration: 0.18 }, track).catch(() => {});
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };

      strip.ondblclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const before = clone(project);
        const v = setRowGainLive(pitch, 1.0);
        paintGainUI(v);
        markChanged(before, '复位步进乐器增益 100%');
      };

      strip.onwheel = (e) => {
        e.preventDefault();
        const before = clone(project);
        const delta = (e.deltaY < 0 ? 0.06 : -0.06);
        const v = setRowGainLive(pitch, getRowGain(pitch) + delta);
        paintGainUI(v);
        markChanged(before, '滚轮微调步进增益');
      };
    });

    // ★ 步进器每个乐器槽上下拖拽排序 ★
    let dragPitch = null;
    container.querySelectorAll('.rack-row[data-rack-row-pitch]').forEach((rowEl) => {
      const p = Number(rowEl.dataset.rackRowPitch);
      rowEl.ondragstart = (e) => {
        if (e.target.closest('.rack-gain-strip, .rack-step')) { e.preventDefault(); return; }
        dragPitch = p;
        rowEl.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(p));
      };
      rowEl.ondragend = () => {
        rowEl.classList.remove('is-dragging');
        container.querySelectorAll('.rack-row.drop-before, .rack-row.drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
        dragPitch = null;
      };
      rowEl.ondragover = (e) => {
        if (dragPitch === null || dragPitch === p) return;
        e.preventDefault();
        const rect = rowEl.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        rowEl.classList.toggle('drop-before', !after);
        rowEl.classList.toggle('drop-after', after);
      };
      rowEl.ondragleave = () => rowEl.classList.remove('drop-before', 'drop-after');
      rowEl.ondrop = (e) => {
        e.preventDefault();
        const after = rowEl.classList.contains('drop-after');
        rowEl.classList.remove('drop-before', 'drop-after');
        if (dragPitch === null || dragPitch === p) return;
        const curOrder = orderedRows().map((r) => r.pitch);
        const fromIdx = curOrder.indexOf(dragPitch);
        if (fromIdx < 0) return;
        curOrder.splice(fromIdx, 1);
        let toIdx = curOrder.indexOf(p);
        if (toIdx < 0) return;
        if (after) toIdx += 1;
        curOrder.splice(toIdx, 0, dragPitch);
        const before = clone(project);
        track.rackOrder = curOrder;
        markChanged(before, '调整步进乐器槽顺序');
        paintRack();
      };
    });

    // ★ 16 步按住拖刷写入 / 右键擦除（FL Studio 极速手感，零全页重绘）★
    let paintMode = null; // true = paint on, false = erase
    let paintBefore = null;
    let paintDirty = false;
    const stopPaint = () => {
      if (paintDirty && paintBefore) markChanged(paintBefore, paintMode ? '步进写入' : '步进清除');
      paintMode = null; paintBefore = null; paintDirty = false;
      window.removeEventListener('pointerup', stopPaint);
    };

    container.querySelectorAll('[data-rack-step]').forEach((btn) => {
      btn.oncontextmenu = (e) => e.preventDefault();
      btn.onpointerdown = (e) => {
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();
        e.stopPropagation();
        const pitch = Number(btn.dataset.rackPitch);
        const step = Number(btn.dataset.rackStep);
        const exists = Boolean(findStepNote(pitch, activeBar, step));
        paintMode = e.button === 2 ? false : !exists;
        paintBefore = clone(project);
        paintDirty = toggleStepCell(btn, paintMode);
        window.addEventListener('pointerup', stopPaint);
      };
      btn.onpointerenter = () => {
        if (paintMode === null) return;
        if (toggleStepCell(btn, paintMode)) paintDirty = true;
      };
    });

    // 风格律动一键写入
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
  return () => { ui.activeBar = activeBar; };
}
