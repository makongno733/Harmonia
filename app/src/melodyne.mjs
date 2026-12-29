// Celemony Melodyne 旗舰歌声修音工作台（Harmonia Flagship）
// 支持底部无缝对接（ARA / VariAudio 体验）与弹窗全屏双模式；
// 真实驱动 pitch / start / duration / pit / pitCurve / vib / open / breath / velocity；
// 升级：有机声学振幅波形轮廓泡泡（支持读取真实 DiffSinger/UTAU 音频波形）、6 大修音工具（含刀片切分 Split 与自由音高画笔 Freehand Pitch Draw）、
// 零原生浏览器表单控件的精密宏控制条、以及可擦洗时间轴播放头。

import { planPitchCurve, pitchOffsetAt, normalizeVocalStyle } from './vocal/pitch.mjs';
import { isInScale, nearestScalePitch, scaleInfo, ROOT_NOTE_NAMES } from './scales.mjs';
import { noteName, clamp, snap, uid } from './model.mjs';

export const MELODYNE_TOOLS = Object.freeze([
  { id: 'main', key: '1', name: '音高 / 时值', en: 'Main Pitch', hint: '上下拖改音高（Alt 微调音分）· 左右移时值 · 拖右边缘缩放 · 双击改词' },
  { id: 'vibrato', key: '2', name: '颤音幅度', en: 'Pitch Mod', hint: '上下拖泡泡调节颤音深浅（拉平/绽放）· 双击快速拉平或还原' },
  { id: 'drift', key: '3', name: '滑音 / 弯音', en: 'Pitch Drift', hint: '上下拖泡泡塑造音尾弯音与滑音偏移（PIT ±2 半音）· 双击归零' },
  { id: 'split', key: '4', name: '刀片切分', en: 'Note Separation', hint: '单击泡泡任意位置一刀切分为前后两段相连音符（支持连音转音精细修音）' },
  { id: 'pencil', key: '5', name: '音高画笔', en: 'Pitch Pencil', hint: '按住并在泡泡内自由手绘连续音高曲线（PIT Curve ±2 半音）· 双击清空手绘线' },
  { id: 'formant', key: '6', name: '共振峰 / 气声', en: 'Formant & Air', hint: '上下拖调声道共振峰/张口度（OPE）· 按住 Shift 调气声（BRE）· 按住 Alt 调响度（DYN）' }
]);

/**
 * Celemony Melodyne 音准宏观修正（Correct Pitch Macro）
 */
export function applyMelodyneMacro(notes, {
  pitchCenter = 1.0,
  pitchDrift = 0.5,
  snapToScale = false,
  root = 0,
  scale = 'major',
  selectedIds = null
} = {}) {
  const center = clamp(Number(pitchCenter) || 0, 0, 1);
  const drift = clamp(Number(pitchDrift) || 0, 0, 1);
  let changed = 0;
  const result = (notes || []).map((note) => {
    if (selectedIds && selectedIds.size > 0 && !selectedIds.has(note.id)) return { ...note };
    const next = { ...note };
    let touched = false;
    if (snapToScale && !isInScale(next.pitch, root, scale)) {
      const target = nearestScalePitch(next.pitch, root, scale);
      if (target !== next.pitch) { next.pitch = target; touched = true; }
    }
    if (center > 0) {
      const keep = 1 - center;
      if (Number.isFinite(next.pit) && Math.abs(next.pit) > 1e-4) {
        next.pit = Math.abs(next.pit * keep) < 0.02 ? 0 : +(next.pit * keep).toFixed(3);
        touched = true;
      }
      if (Array.isArray(next.pitCurve) && next.pitCurve.length) {
        if (center >= 0.98) {
          delete next.pitCurve;
        } else {
          next.pitCurve = next.pitCurve.map((pt) => ({ ...pt, value: +(pt.value * keep).toFixed(3) }));
        }
        touched = true;
      }
    }
    if (drift > 0) {
      const curVib = Number.isFinite(next.vib) ? next.vib : 1;
      const targetVib = Math.max(0.15, +(curVib * (1 - drift * 0.65)).toFixed(2));
      if (Math.abs(targetVib - curVib) > 0.01) {
        next.vib = targetVib;
        touched = true;
      }
      if (Array.isArray(next.vibCurve) && next.vibCurve.length && drift >= 0.8) {
        delete next.vibCurve;
        touched = true;
      }
    }
    if (touched) changed += 1;
    return next;
  });
  return { changed, notes: result };
}

/** 刀片切分单个歌声泡泡为前后两段相连音符（纯函数便于单测） */
export function splitMelodyneNote(notes, noteId, splitBeat) {
  const list = Array.isArray(notes) ? notes : [];
  const idx = list.findIndex((n) => n.id === noteId);
  if (idx < 0) return { ok: false, notes: list };
  const target = list[idx];
  const minSplit = target.start + 0.125;
  const maxSplit = target.start + target.duration - 0.125;
  if (maxSplit <= minSplit) return { ok: false, notes: list };
  const cut = clamp(splitBeat, minSplit, maxSplit);
  const firstDur = Number((cut - target.start).toFixed(4));
  const secondDur = Number((target.start + target.duration - cut).toFixed(4));
  const first = { ...target, duration: firstDur };
  const second = {
    ...target,
    id: uid(),
    start: Number(cut.toFixed(4)),
    duration: secondDur,
    lyric: target.lyric ? '-' : ''
  };
  delete second.pitCurve;
  const next = [...list.slice(0, idx), first, second, ...list.slice(idx + 1)];
  return { ok: true, notes: next, firstId: first.id, secondId: second.id };
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 提取音符区间内的真实或拟真声学振幅包络（用于绘出真正的 Celemony 有机波形泡泡） */
function sampleBlobEnvelope(note, samples, vocalSegments, secondsPerBeat) {
  const startSec = note.start * secondsPerBeat;
  const durSec = Math.max(0.05, note.duration * secondsPerBeat);
  const env = new Float32Array(samples);
  let matched = false;
  if (Array.isArray(vocalSegments) && vocalSegments.length) {
    for (const seg of vocalSegments) {
      if (!seg?.buffer) continue;
      const segStart = seg.startSeconds ?? (seg.startBeat != null ? seg.startBeat * secondsPerBeat : 0);
      const segEnd = segStart + seg.buffer.duration;
      if (startSec >= segStart - 0.05 && startSec < segEnd) {
        const ch = seg.buffer.getChannelData(0);
        const sr = seg.buffer.sampleRate || 44100;
        let maxAmp = 0.05;
        for (let i = 0; i < samples; i++) {
          const t0 = startSec + (i / samples) * durSec - segStart;
          const t1 = startSec + ((i + 1) / samples) * durSec - segStart;
          const i0 = clamp(Math.floor(t0 * sr), 0, ch.length - 1);
          const i1 = clamp(Math.ceil(t1 * sr), i0 + 1, ch.length);
          let pk = 0;
          const stride = Math.max(1, Math.floor((i1 - i0) / 32));
          for (let k = i0; k < i1; k += stride) {
            const a = Math.abs(ch[k]);
            if (a > pk) pk = a;
          }
          env[i] = pk;
          if (pk > maxAmp) maxAmp = pk;
        }
        for (let i = 0; i < samples; i++) env[i] = clamp(0.18 + (env[i] / maxAmp) * 0.82, 0.16, 1);
        matched = true;
        break;
      }
    }
  }
  if (!matched) {
    const seed = ((note.pitch || 60) * 13 + Math.round((note.start || 0) * 7)) % 17;
    for (let i = 0; i < samples; i++) {
      const u = i / Math.max(1, samples - 1);
      // 辅音起头窄峰 → 元音饱满中腹 → 尾音微颤收束
      const attack = Math.min(1, u / 0.12);
      const release = Math.min(1, (1 - u) / 0.16);
      const ripple = 0.82 + 0.16 * Math.sin(u * Math.PI * (3 + (seed % 3)) + seed) * Math.sin(u * Math.PI);
      env[i] = clamp(0.22 + 0.78 * Math.pow(attack, 0.7) * Math.pow(release, 0.65) * ripple, 0.18, 1);
    }
  }
  return env;
}

/**
 * 挂载 Melodyne 工作台到任意容器（支持底部无缝对接模式 docked:true 与独立弹窗模式 docked:false）
 */
export function mountMelodyneStudio({
  container, track, pattern, project, state, icon, audio,
  mutate, clone, markChanged, render, toast, auditionClip, openLyric,
  docked = false, onOpenFull = null, isActive = () => true
}) {
  if (!container || !track || !pattern) return () => {};
  const ui = (state && typeof state === 'object')
    ? (state.melodyneUi ||= { activeTool: 'main', scaleSnap: true, macroOpen: !docked, macroCenter: 85, macroDrift: 45, macroSnapScale: true, beatW: docked ? 76 : 86 })
    : { activeTool: 'main', scaleSnap: true, macroOpen: !docked, macroCenter: 85, macroDrift: 45, macroSnapScale: true, beatW: docked ? 76 : 86 };
  let activeTool = ui.activeTool || 'main';
  let scaleSnap = ui.scaleSnap ?? true;
  let macroOpen = docked ? Boolean(ui.macroOpen) : true;
  let macroCenter = ui.macroCenter ?? 85;
  let macroDrift = ui.macroDrift ?? 45;
  let macroSnapScale = ui.macroSnapScale ?? true;
  let beatW = ui.beatW ?? (docked ? 76 : 86);
  const saveUi = () => {
    ui.activeTool = activeTool;
    ui.scaleSnap = scaleSnap;
    ui.macroOpen = macroOpen;
    ui.macroCenter = macroCenter;
    ui.macroDrift = macroDrift;
    ui.macroSnapScale = macroSnapScale;
    ui.beatW = beatW;
  };
  const rowH = docked ? 22 : 24;
  const keyW = 54;
  const rulerH = 18;
  let selectedId = [...state.notes][0] || pattern.notes[0]?.id || null;
  let hoverId = null;

  const pitches = pattern.notes.map((n) => n.pitch);
  const minPitch = clamp((pitches.length ? Math.min(...pitches) : 60) - 6, 24, 96);
  const maxPitch = clamp((pitches.length ? Math.max(...pitches) : 72) + 6, minPitch + 15, 108);
  const pitchRows = maxPitch - minPitch + 1;
  const totalBeats = Math.max(8, pattern.length);

  const scaleTitle = `${ROOT_NOTE_NAMES[project.root % 12]} ${scaleInfo(project.scale).name}`;
  container.innerHTML = `<div class="melodyne-studio ${docked ? 'is-docked' : ''}">
    <div class="mel-toolbar">
      <div class="mel-tools" role="group" aria-label="Melodyne 修音工具">
        ${MELODYNE_TOOLS.map((t) => `<button type="button" class="mel-tool-btn ${t.id === activeTool ? 'active' : ''}" data-mel-tool="${t.id}" title="${t.name} (${t.en}) · 快捷键 ${t.key} · ${t.hint}"><kbd>${t.key}</kbd><span>${t.name}</span></button>`).join('')}
      </div>
      <div class="mel-actions">
        <button type="button" class="mel-pill ${scaleSnap ? 'active' : ''}" id="mel-scale-snap" title="拖动音高时吸附到当前调式：${esc(scaleTitle)}">调式吸附 · ${esc(scaleTitle)}</button>
        <button type="button" class="mel-pill mel-macro-toggle ${macroOpen ? 'active' : ''}" id="mel-macro-toggle" title="Celemony 风格一键音准宏观修正">音准宏观修正</button>
        <button type="button" class="mel-pill mel-play" id="mel-audition" title="渲染并试听当前歌声段落">${icon('play')}试听歌声</button>
        ${docked && onOpenFull ? `<button type="button" class="mel-pill" id="mel-popout" title="全屏精修窗口">独立窗</button>` : ''}
      </div>
    </div>
    <div class="mel-macro-bar ${macroOpen ? '' : 'hidden'}" id="mel-macro-bar">
      <div class="mel-ctrl" data-mel-drag="center" title="左右拖动或点击调节音准中心修正强度">
        <span>音准中心</span>
        <div class="mel-track"><i class="mel-fill" id="mel-center-fill" style="width:${macroCenter}%"></i></div>
        <output id="mel-macro-center-val">${macroCenter}%</output>
      </div>
      <div class="mel-ctrl" data-mel-drag="drift" title="左右拖动或点击调节音高飘移与颤音平滑度">
        <span>音高稳定</span>
        <div class="mel-track"><i class="mel-fill" id="mel-drift-fill" style="width:${macroDrift}%"></i></div>
        <output id="mel-macro-drift-val">${macroDrift}%</output>
      </div>
      <button type="button" class="mel-toggle-pill ${macroSnapScale ? 'on' : ''}" id="mel-macro-scale" aria-pressed="${macroSnapScale}"><i></i><span>吸附至 ${esc(scaleTitle)}</span></button>
      <button type="button" class="primary small-btn" id="mel-macro-apply">一键修音</button>
    </div>
    <div class="mel-workspace">
      <div class="mel-scroll" id="mel-scroll">
        <canvas id="melodyne-canvas" class="melodyne-canvas"></canvas>
      </div>
    </div>
    <div class="mel-status-bar">
      <span class="mel-tool-desc" id="mel-tool-desc">${esc(MELODYNE_TOOLS[0].hint)}</span>
      <span class="mel-blob-readout" id="mel-blob-readout">选中音符查看精细参数</span>
    </div>
  </div>`;

  const canvas = container.querySelector('#melodyne-canvas');
  const scroll = container.querySelector('#mel-scroll');
  const readoutEl = container.querySelector('#mel-blob-readout');
  const descEl = container.querySelector('#mel-tool-desc');

  const stageW = Math.max(820, Math.round(keyW + totalBeats * beatW + 40));
  const stageH = Math.max(280, rulerH + pitchRows * rowH);
  const secondsPerBeat = 60 / Math.max(30, project.bpm || 120);

  const pitchToY = (midi) => rulerH + (maxPitch - midi) * rowH + rowH * 0.5;
  const yToPitch = (y) => clamp(Math.round(maxPitch - (y - rulerH - rowH * 0.5) / rowH), minPitch, maxPitch);
  const beatToX = (beat) => keyW + beat * beatW;
  const xToBeat = (x) => clamp((x - keyW) / beatW, 0, totalBeats);

  const updateReadout = () => {
    const n = pattern.notes.find((item) => item.id === selectedId);
    if (!n) {
      readoutEl.textContent = `共 ${pattern.notes.length} 个歌声泡泡 · 1-6 切换修音工具`;
      return;
    }
    const vibPct = Math.round((n.vib ?? 1) * 100);
    const pitCents = Math.round((n.pit ?? 0) * 100);
    const opePct = Math.round((n.open ?? 0.8) * 100);
    const brePct = Math.round((n.breath ?? 0) * 100);
    const dyn = Math.round((n.velocity ?? 0.8) * 127);
    const curveTag = Array.isArray(n.pitCurve) && n.pitCurve.length ? ` · 手绘线(${n.pitCurve.length})` : '';
    readoutEl.innerHTML = `<b>「${esc(n.lyric || 'あ')}」</b> ${noteName(n.pitch)} · 弯音 ${pitCents >= 0 ? '+' : ''}${pitCents}¢ · 颤音 ${vibPct}% · 共振峰 ${opePct}% · 气声 ${brePct}% · 力度 ${dyn}${curveTag}`;
  };

  let raf = 0;
  const paint = () => {
    raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.style.width = `${stageW}px`;
    canvas.style.height = `${stageH}px`;
    if (canvas.width !== Math.round(stageW * dpr) || canvas.height !== Math.round(stageH * dpr)) {
      canvas.width = Math.round(stageW * dpr);
      canvas.height = Math.round(stageH * dpr);
    }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 深石材底色 + 顶部标尺条
    g.fillStyle = '#11141a';
    g.fillRect(0, 0, stageW, stageH);
    g.fillStyle = '#181c25';
    g.fillRect(0, 0, stageW, rulerH);
    g.strokeStyle = 'rgba(255,255,255,0.09)';
    g.beginPath(); g.moveTo(0, rulerH + 0.5); g.lineTo(stageW, rulerH + 0.5); g.stroke();

    // 音高行网格与调内高亮
    for (let midi = minPitch; midi <= maxPitch; midi++) {
      const y = rulerH + (maxPitch - midi) * rowH;
      const inSc = isInScale(midi, project.root, project.scale);
      const isBlack = [1, 3, 6, 8, 10].includes(midi % 12);
      g.fillStyle = inSc ? (midi % 12 === project.root % 12 ? 'rgba(245,184,75,0.085)' : 'rgba(255,255,255,0.022)') : (isBlack ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.14)');
      g.fillRect(keyW, y, stageW - keyW, rowH);
      g.strokeStyle = midi % 12 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.038)';
      g.beginPath(); g.moveTo(keyW, y + 0.5); g.lineTo(stageW, y + 0.5); g.stroke();

      g.fillStyle = isBlack ? '#171b22' : '#232934';
      g.fillRect(0, y, keyW - 1, rowH - 1);
      if (inSc) {
        g.fillStyle = midi % 12 === project.root % 12 ? '#f5b84b' : 'rgba(95,212,255,0.58)';
        g.fillRect(keyW - 4, y + 2, 3, rowH - 4);
      }
      g.fillStyle = inSc ? '#e8eef8' : '#6c7688';
      g.font = `${midi % 12 === project.root % 12 ? '700' : '500'} 10px "SF Mono",Consolas,Menlo,monospace`;
      g.fillText(noteName(midi), 6, y + rowH * 0.68);
    }

    // 拍线与小节标尺
    for (let beat = 0; beat <= totalBeats; beat += 0.5) {
      const x = Math.round(beatToX(beat)) + 0.5;
      const isBar = beat % 4 === 0;
      const isBeat = beat % 1 === 0;
      g.strokeStyle = isBar ? 'rgba(255,255,255,0.16)' : isBeat ? 'rgba(255,255,255,0.065)' : 'rgba(255,255,255,0.026)';
      g.beginPath(); g.moveTo(x, rulerH); g.lineTo(x, stageH); g.stroke();
      if (isBar && beat < totalBeats) {
        g.fillStyle = '#9aa6ba';
        g.font = '700 10px "SF Mono",Consolas,Menlo,monospace';
        g.fillText(`M${beat / 4 + 1}`, x + 4, 13);
      }
    }

    // 计算真实连续音高曲线
    const sorted = [...pattern.notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    const secNotes = sorted.map((n) => ({ ...n, start: n.start * secondsPerBeat, duration: n.duration * secondsPerBeat }));
    const style = normalizeVocalStyle(track.vocal?.style);
    const plans = planPitchCurve(secNotes, style);
    const vocalSegs = Array.isArray(audio?.vocalSegments)
      ? audio.vocalSegments.filter((seg) => seg && seg.trackId === track.id)
      : (audio?.vocalSegments?.get?.(track.id) || []);

    // 1) 音符间平滑过渡丝线 + 切分分隔竖标
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const gapBeats = cur.start - (prev.start + prev.duration);
      if (gapBeats >= -0.05 && gapBeats <= 0.4) {
        const x1 = beatToX(prev.start + prev.duration);
        const y1 = pitchToY(prev.pitch + (prev.pit || 0));
        const x2 = beatToX(cur.start);
        const y2 = pitchToY(cur.pitch);
        g.strokeStyle = 'rgba(255, 204, 128, 0.56)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x1, y1);
        g.bezierCurveTo((x1 + x2) / 2, y1, (x1 + x2) / 2, y2, x2, y2);
        g.stroke();
        if (Math.abs(gapBeats) < 0.04) {
          g.strokeStyle = 'rgba(255, 232, 180, 0.45)';
          g.setLineDash([2, 2]);
          g.beginPath(); g.moveTo(x2, Math.min(y1, y2) - 10); g.lineTo(x2, Math.max(y1, y2) + 10); g.stroke();
          g.setLineDash([]);
        }
      }
    }

    // 2) 绘制真正 Celemony 风格「有机振幅波形轮廓泡泡（Sculpted Waveform Blob）」+ 实时连续音高轨迹
    sorted.forEach((n, idx) => {
      const plan = plans[idx];
      const x = beatToX(n.start);
      const w = Math.max(16, n.duration * beatW);
      const cy = pitchToY(n.pitch);
      const vel = clamp(n.velocity ?? 0.8, 0.15, 1);
      const maxHalfH = Math.max(6, Math.min(rowH * 0.56, 5.5 + vel * (rowH * 0.34)));
      const isSel = n.id === selectedId || state.notes.has(n.id);
      const isHov = n.id === hoverId;
      const openVal = clamp(n.open ?? 0.8, 0.1, 1);
      const breathVal = clamp(n.breath ?? 0, 0, 1);
      const segCount = Math.max(14, Math.min(56, Math.round(w / 3.5)));
      const env = sampleBlobEnvelope(n, segCount, vocalSegs, secondsPerBeat);

      // 音准中心参考虚框（显示半音偏移标尺）
      if (isSel || isHov) {
        g.strokeStyle = 'rgba(255,212,128,0.22)';
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, cy - rowH * 0.44, w - 1, rowH * 0.88);
      }

      // 气声光晕（BRE）
      if (breathVal > 0.08) {
        g.save();
        g.fillStyle = `rgba(95, 212, 255, ${(breathVal * 0.24).toFixed(2)})`;
        g.beginPath();
        g.roundRect(x - 2, cy - maxHalfH * 1.18, w + 4, maxHalfH * 2.36, maxHalfH);
        g.fill();
        g.restore();
      }

      // 有机波形轮廓封闭路径（上包络 → 下包络镜像，呈现真 Melodyne 声学泡泡造型！）
      const grad = g.createLinearGradient(x, cy - maxHalfH, x, cy + maxHalfH);
      if (isSel) {
        grad.addColorStop(0, '#ffdc8a');
        grad.addColorStop(0.45, '#f2952c');
        grad.addColorStop(1, '#ba4f0b');
      } else {
        grad.addColorStop(0, isHov ? '#ffc970' : '#ee9e3e');
        grad.addColorStop(0.5, isHov ? '#dd7d22' : '#c66718');
        grad.addColorStop(1, '#8c3b09');
      }
      g.save();
      g.beginPath();
      for (let i = 0; i < segCount; i++) {
        const px = x + (i / (segCount - 1)) * w;
        const hh = Math.max(3, env[i] * maxHalfH);
        if (i === 0) g.moveTo(px, cy - hh);
        else g.lineTo(px, cy - hh);
      }
      for (let i = segCount - 1; i >= 0; i--) {
        const px = x + (i / (segCount - 1)) * w;
        const hh = Math.max(3, env[i] * maxHalfH);
        g.lineTo(px, cy + hh);
      }
      g.closePath();
      g.fillStyle = grad;
      g.fill();

      // 内部精密振幅竖纹（真实波形细节质感）
      g.strokeStyle = isSel ? 'rgba(56, 24, 4, 0.28)' : 'rgba(42, 16, 2, 0.24)';
      g.lineWidth = 1;
      for (let i = 2; i < segCount - 2; i += 2) {
        const px = Math.round(x + (i / (segCount - 1)) * w) + 0.5;
        const wh = env[i] * maxHalfH * 0.72;
        g.beginPath(); g.moveTo(px, cy - wh); g.lineTo(px, cy + wh); g.stroke();
      }

      // 共振峰顶缘描边（OPE）
      g.strokeStyle = isSel ? '#fff5d6' : `rgba(255, 224, 168, ${(0.32 + openVal * 0.55).toFixed(2)})`;
      g.lineWidth = isSel ? 1.6 : 1.0;
      g.stroke();

      // 实时连续音高中心线（真实起音滑音 しゃくり / 颤音 / 手绘 pitCurve / 尾音）
      const steps = Math.max(14, Math.min(80, Math.round(w / 2.8)));
      g.beginPath();
      for (let s = 0; s <= steps; s++) {
        const frac = s / steps;
        const px = x + frac * w;
        const tSec = plan.start + frac * (plan.end - plan.start);
        const offsetSemi = pitchOffsetAt(plan, tSec);
        const py = pitchToY(n.pitch + offsetSemi);
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokeStyle = isSel ? '#ffffff' : 'rgba(255, 246, 224, 0.92)';
      g.lineWidth = isSel ? 2.1 : 1.5;
      g.shadowColor = 'rgba(0,0,0,0.68)';
      g.shadowBlur = 3;
      g.stroke();
      g.restore();

      // 歌词标签
      if (w >= 18) {
        g.fillStyle = '#1c0f04';
        g.font = '700 10.5px -apple-system, "PingFang SC", sans-serif';
        g.fillText(String(n.lyric || 'あ').slice(0, 6), x + 5, cy + 3.5);
      }
    });

    // 3) 实时播放头竖线（与主走带同步）
    const playBeat = Number(typeof audio?.currentPosition === 'function' ? audio.currentPosition() : (audio?.position || 0));
    if (playBeat >= 0 && playBeat <= totalBeats) {
      const px = Math.round(beatToX(playBeat)) + 0.5;
      g.strokeStyle = '#ffcb6b';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(px, 0); g.lineTo(px, stageH); g.stroke();
      g.fillStyle = '#ffcb6b';
      g.beginPath(); g.moveTo(px - 5, 0); g.lineTo(px + 5, 0); g.lineTo(px, 8); g.closePath(); g.fill();
    }
    updateReadout();
    if (audio?.running && isActive() && canvas.isConnected) raf = requestAnimationFrame(paint);
  };

  const schedulePaint = () => { if (!raf) raf = requestAnimationFrame(paint); };
  const syncPlayTimer = setInterval(() => {
    if (!canvas.isConnected) { clearInterval(syncPlayTimer); return; }
    if (audio?.running && isActive() && !raf) schedulePaint();
  }, 160);

  const hitBlob = (mx, my) => {
    for (let i = pattern.notes.length - 1; i >= 0; i--) {
      const n = pattern.notes[i];
      const x = beatToX(n.start);
      const w = Math.max(16, n.duration * beatW);
      const cy = pitchToY(n.pitch);
      if (mx >= x - 2 && mx <= x + w + 2 && Math.abs(my - cy) <= rowH * 0.65) {
        return { note: n, edge: mx >= x + w - 7 ? 'right' : 'body' };
      }
    }
    return null;
  };

  const setTool = (toolId) => {
    const meta = MELODYNE_TOOLS.find((t) => t.id === toolId);
    if (!meta) return;
    activeTool = toolId;
    container.querySelectorAll('[data-mel-tool]').forEach((b) => b.classList.toggle('active', b.dataset.melTool === toolId));
    if (descEl) descEl.textContent = meta.hint;
  };

  container.querySelectorAll('[data-mel-tool]').forEach((btn) => { btn.onclick = () => setTool(btn.dataset.melTool); });
  container.querySelector('#mel-scale-snap').onclick = (e) => { scaleSnap = !scaleSnap; e.currentTarget.classList.toggle('active', scaleSnap); };
  container.querySelector('#mel-macro-toggle').onclick = (e) => {
    macroOpen = !macroOpen;
    e.currentTarget.classList.toggle('active', macroOpen);
    container.querySelector('#mel-macro-bar').classList.toggle('hidden', !macroOpen);
  };
  if (container.querySelector('#mel-popout')) {
    container.querySelector('#mel-popout').onclick = () => onOpenFull?.();
  }

  // 自绘精密拖动宏控制条（彻底消灭浏览器原生白色 range 滑块！）
  container.querySelectorAll('[data-mel-drag]').forEach((ctrl) => {
    const kind = ctrl.dataset.melDrag;
    const trackEl = ctrl.querySelector('.mel-track');
    const applyAt = (clientX) => {
      const r = trackEl.getBoundingClientRect();
      const pct = Math.round(clamp(((clientX - r.left) / Math.max(1, r.width)) * 100, 0, 100));
      if (kind === 'center') {
        macroCenter = pct;
        container.querySelector('#mel-center-fill').style.width = `${pct}%`;
        container.querySelector('#mel-macro-center-val').textContent = `${pct}%`;
      } else {
        macroDrift = pct;
        container.querySelector('#mel-drift-fill').style.width = `${pct}%`;
        container.querySelector('#mel-macro-drift-val').textContent = `${pct}%`;
      }
    };
    ctrl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      applyAt(e.clientX);
      const move = (ev) => applyAt(ev.clientX);
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  });

  // 自绘精密开关胶囊（彻底消灭系统蓝 checkbox！）
  container.querySelector('#mel-macro-scale').onclick = (e) => {
    macroSnapScale = !macroSnapScale;
    e.currentTarget.classList.toggle('on', macroSnapScale);
    e.currentTarget.setAttribute('aria-pressed', String(macroSnapScale));
  };

  container.querySelector('#mel-macro-apply').onclick = () => {
    const res = applyMelodyneMacro(pattern.notes, {
      pitchCenter: macroCenter / 100,
      pitchDrift: macroDrift / 100,
      snapToScale: macroSnapScale,
      root: project.root,
      scale: project.scale
    });
    if (!res.changed) { toast('当前歌声已非常贴合音准，无需额外修正'); return; }
    mutate('Melodyne 音准宏观修正', () => { pattern.notes = res.notes; });
    schedulePaint();
    toast(`已完成音准宏观修正 · 优化 ${res.changed} 个音高泡泡`);
  };
  container.querySelector('#mel-audition').onclick = async () => {
    try { await auditionClip?.(); schedulePaint(); } catch (err) { toast(err?.message || '试听失败', 'error'); }
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    // 顶部时间标尺擦洗播放头
    if (my < rulerH && mx >= keyW) {
      audio?.seek?.(xToBeat(mx));
      schedulePaint();
      return;
    }
    if (mx < keyW) {
      const midi = yToPitch(my);
      audio.preview({ pitch: midi, velocity: 0.75, duration: 0.45 }, track).catch(() => {});
      return;
    }
    const hit = hitBlob(mx, my);
    if (!hit) { selectedId = null; schedulePaint(); return; }
    const note = hit.note;
    selectedId = note.id;
    state.notes = new Set([note.id]);

    // 4. 刀片切分工具（Note Separation）
    if (activeTool === 'split') {
      const cutBeat = snap(xToBeat(mx), e.altKey ? 0 : (state.grid || 0.25));
      const res = splitMelodyneNote(pattern.notes, note.id, cutBeat);
      if (res.ok) {
        saveUi();
        mutate('Melodyne 刀片切分歌声', () => { pattern.notes = res.notes; });
        selectedId = res.secondId;
        toast('已一刀切分为前后相连的两段歌声泡泡');
        schedulePaint();
      } else {
        toast('音符过短，无法在此位置切分', 'warn');
      }
      return;
    }

    const before = clone(project);
    const startX = e.clientX, startY = e.clientY;
    const orig = { ...note };
    let changed = false;
    try { canvas.setPointerCapture(e.pointerId); } catch {}

    // 5. 自由音高画笔（Freehand Pitch Draw）
    if (activeTool === 'pencil') {
      const painted = [];
      const recordPt = (clientX, clientY) => {
        const r = canvas.getBoundingClientRect();
        const bx = clientX - r.left;
        const by = clientY - r.top;
        const at = clamp((xToBeat(bx) - note.start) / Math.max(0.05, note.duration), 0, 1);
        const targetPitch = maxPitch - (by - rulerH - rowH * 0.5) / rowH;
        const offset = +clamp(targetPitch - note.pitch, -2, 2).toFixed(3);
        painted.push({ at: +at.toFixed(3), value: offset });
        // 去重排序并压缩到最多 24 个平滑控制点
        const sortedPts = [...painted].sort((a, b) => a.at - b.at);
        const dedup = [];
        for (const pt of sortedPts) {
          if (!dedup.length || Math.abs(pt.at - dedup[dedup.length - 1].at) >= 0.03) dedup.push(pt);
          else dedup[dedup.length - 1] = pt;
        }
        note.pitCurve = dedup.slice(0, 24);
        changed = true;
        schedulePaint();
      };
      recordPt(e.clientX, e.clientY);
      const onMove = (ev) => recordPt(ev.clientX, ev.clientY);
      const onUp = () => {
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        if (changed) markChanged(before, 'Melodyne 自由手绘音高曲线');
        schedulePaint();
      };
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);
      return;
    }

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = startY - ev.clientY;
      if (activeTool === 'main') {
        if (hit.edge === 'right') {
          const dBeat = dx / beatW;
          const nextDur = clamp(snap(orig.duration + dBeat, ev.altKey ? 0 : (state.grid || 0.25)), 0.125, totalBeats - orig.start);
          if (Math.abs(nextDur - note.duration) > 1e-4) { note.duration = nextDur; changed = true; }
        } else if (ev.altKey) {
          note.pit = +clamp((orig.pit || 0) + dy / 42, -2, 2).toFixed(3);
          changed = true;
        } else {
          const dSemi = Math.round(dy / rowH);
          let nextPitch = clamp(orig.pitch + dSemi, 24, 108);
          if (scaleSnap) nextPitch = nearestScalePitch(nextPitch, project.root, project.scale);
          const dBeat = dx / beatW;
          const nextStart = clamp(snap(orig.start + dBeat, state.grid || 0.25), 0, totalBeats - note.duration);
          if (nextPitch !== note.pitch) {
            note.pitch = nextPitch;
            changed = true;
            audio.preview({ pitch: nextPitch, velocity: 0.72, duration: 0.25 }, track).catch(() => {});
          }
          if (Math.abs(nextStart - note.start) > 1e-4) { note.start = nextStart; changed = true; }
        }
      } else if (activeTool === 'vibrato') {
        note.vib = +clamp((orig.vib ?? 1) + dy / 75, 0, 2).toFixed(2);
        changed = true;
      } else if (activeTool === 'drift') {
        note.pit = +clamp((orig.pit ?? 0) + dy / 48, -2, 2).toFixed(3);
        changed = true;
      } else if (activeTool === 'formant') {
        if (ev.shiftKey) note.breath = +clamp((orig.breath ?? 0) + dy / 110, 0, 0.9).toFixed(2);
        else if (ev.altKey) note.velocity = +clamp((orig.velocity ?? 0.8) + dy / 110, 0.12, 1).toFixed(2);
        else note.open = +clamp((orig.open ?? 0.8) + dy / 110, 0.15, 1).toFixed(2);
        changed = true;
      }
      schedulePaint();
    };
    const onUp = () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (changed) markChanged(before, `Melodyne ${MELODYNE_TOOLS.find((t) => t.id === activeTool)?.name || '修音'}`);
      schedulePaint();
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    schedulePaint();
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const hit = hitBlob(mx, my);
    const nextHover = hit?.note.id || null;
    if (nextHover !== hoverId) { hoverId = nextHover; schedulePaint(); }
    if (my < rulerH) canvas.style.cursor = 'col-resize';
    else if (!hit) canvas.style.cursor = 'default';
    else if (activeTool === 'split') canvas.style.cursor = 'crosshair';
    else if (activeTool === 'pencil') canvas.style.cursor = 'cell';
    else canvas.style.cursor = activeTool === 'main' && hit.edge === 'right' ? 'ew-resize' : 'ns-resize';
  });

  canvas.addEventListener('dblclick', (e) => {
    const rect = canvas.getBoundingClientRect();
    const hit = hitBlob(e.clientX - rect.left, e.clientY - rect.top);
    if (!hit) return;
    const note = hit.note;
    if (activeTool === 'vibrato') {
      mutate('Melodyne 拉平/还原颤音', () => { note.vib = (note.vib ?? 1) > 0.05 ? 0 : 1; });
      schedulePaint();
    } else if (activeTool === 'drift' || activeTool === 'pencil') {
      mutate('Melodyne 弯音与手绘曲线归零', () => { note.pit = 0; delete note.pitCurve; });
      schedulePaint();
    } else if (activeTool === 'main' && openLyric) {
      openLyric(note);
    }
  });

  const onKey = (e) => {
    if (!isActive() || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    const hitTool = MELODYNE_TOOLS.find((t) => t.key === e.key);
    if (hitTool) { e.preventDefault(); setTool(hitTool.id); }
  };
  document.addEventListener('keydown', onKey);

  requestAnimationFrame(() => {
    paint();
    if (scroll && pitches.length) {
      const mid = (Math.min(...pitches) + Math.max(...pitches)) / 2;
      scroll.scrollTop = Math.max(0, pitchToY(mid) - scroll.clientHeight / 2);
    }
  });

  return () => {
    saveUi();
    clearInterval(syncPlayTimer);
    document.removeEventListener('keydown', onKey);
    if (raf) cancelAnimationFrame(raf);
  };
}

export function openMelodyneStudio(opts) {
  const { openModal, track, pattern } = opts;
  if (!track || !pattern) return null;
  const dialog = openModal(`CELEMONY MELODYNE · 歌声修音工作台 · ${track.name}`, '<div class="mel-modal-host"></div>', '', true);
  dialog.classList.add('melodyne-dialog');
  const host = dialog.querySelector('.mel-modal-host');
  const cleanup = mountMelodyneStudio({
    ...opts,
    container: host,
    docked: false,
    isActive: () => dialog.open,
    openLyric: opts.openLyric ? (n) => { dialog.close(); opts.openLyric(n); } : null
  });
  dialog.addEventListener('close', cleanup, { once: true });
  return dialog;
}
