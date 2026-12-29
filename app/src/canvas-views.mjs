// HARMONIA · 高分屏 Canvas 2D 虚拟视口渲染引擎（v2.3.0）
// 将大工程编排区剪辑预览（数千个 SVG rect / 波形路径）与钢琴窗幽灵音符 + 多拍号网格
// 卸载到单一视口级 High-DPI Canvas 2D 离屏管线，消除 DOM 节点爆炸，60-120fps 丝滑滚动缩放。

import { buildBarTable, hasCustomMeter, normalizeTempoMap, hasDynamicTempo } from './tempo-map.mjs';

const waveformPeakCache = new Map();

function getWaveformPeaks(buffer, assetId, buckets = 128) {
  if (!buffer || typeof buffer.getChannelData !== 'function') return null;
  const key = `${assetId}:${buffer.length}:${buckets}`;
  let cached = waveformPeakCache.get(key);
  if (cached) return cached;
  const data = buffer.getChannelData(0);
  const total = data.length;
  const out = new Float32Array(buckets);
  const step = Math.max(1, Math.floor(total / buckets));
  const stride = Math.max(1, Math.floor(step / 24));
  for (let i = 0; i < buckets; i++) {
    const start = i * step;
    const end = Math.min(total, start + step);
    let peak = 0;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    out[i] = Math.min(1, peak);
  }
  if (waveformPeakCache.size >= 128) {
    const first = waveformPeakCache.keys().next().value;
    if (first !== undefined) waveformPeakCache.delete(first);
  }
  waveformPeakCache.set(key, out);
  return out;
}

/** 计算编排区当前可见视口裁剪窗口（纯函数，可用于单元测试与渲染器复用）。 */
export function computeArrangeWindow({ scrollLeft = 0, scrollTop = 0, viewWidth = 1000, viewHeight = 320, timelineBeat = 28, rowHeight = 78, trackCount = 0 }) {
  const bw = Math.max(4, Number(timelineBeat) || 28);
  const rh = Math.max(24, Number(rowHeight) || 78);
  const padX = Math.max(bw * 2, 48);
  const fromBeat = Math.max(0, (scrollLeft - padX) / bw);
  const toBeat = Math.max(fromBeat + 1, (scrollLeft + viewWidth + padX) / bw);
  const fromRow = Math.max(0, Math.floor(scrollTop / rh) - 1);
  const toRow = Math.min(Math.max(0, trackCount - 1), Math.ceil((scrollTop + viewHeight) / rh) + 1);
  return { fromBeat, toBeat, fromRow, toRow };
}

/** 计算钢琴窗当前视口内的可见幽灵音符（纯函数）。 */
export function filterVisibleGhostNotes(ghostEvents, { trackId, clipOffset = 0, patternLength = 16, fromBeat = 0, toBeat = 32, fromPitch = 0, toPitch = 127 }) {
  const out = [];
  if (!Array.isArray(ghostEvents)) return out;
  for (let i = 0; i < ghostEvents.length; i++) {
    const ev = ghostEvents[i];
    if (ev.trackId === trackId) continue;
    const start = ev.start - clipOffset;
    if (start < 0 || start >= patternLength) continue;
    if (start + ev.duration < fromBeat || start > toBeat) continue;
    if (ev.pitch < fromPitch || ev.pitch > toPitch) continue;
    out.push({ start, duration: ev.duration, pitch: ev.pitch, trackId: ev.trackId });
  }
  return out;
}

function sizeCanvasHiDpi(canvas, cssWidth, cssHeight) {
  const w = Math.max(1, Math.ceil(cssWidth));
  const h = Math.max(1, Math.ceil(cssHeight));
  const dpr = Math.min(3, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, width: w, height: h, dpr };
}

/**
 * 在单一视口级 High-DPI Canvas 上绘制编排区所有可见内容：
 * 1) 多拍号小节纵线与变速标记线；
 * 2) 所有可见 MIDI / Vocal 片段的迷你音符条；
 * 3) 所有可见 Audio 片段的波形包络与交叉淡化斜坡。
 */
export function paintArrangeCanvas({
  canvas,
  scrollEl,
  lanesEl,
  project,
  timelineBeat = 28,
  rowHeight = 78,
  audioBuffers = null
}) {
  if (!canvas || !scrollEl || !lanesEl || !project) return { drawnClips: 0, drawnNotes: 0 };
  const scrollLeft = scrollEl.scrollLeft || 0;
  const scrollTop = Math.max(0, (scrollEl.scrollTop || 0));
  const totalW = Math.max(1, lanesEl.clientWidth || scrollEl.clientWidth || 800);
  const totalH = Math.max(rowHeight, project.tracks.length * rowHeight);
  const viewW = Math.min(totalW, Math.max(300, scrollEl.clientWidth || 1000));
  const viewH = Math.min(totalH, Math.max(rowHeight, scrollEl.clientHeight || 360));
  const offsetX = Math.max(0, Math.min(Math.max(0, totalW - viewW), scrollLeft));
  const offsetY = Math.max(0, Math.min(Math.max(0, totalH - viewH), scrollTop));

  canvas.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
  const sized = sizeCanvasHiDpi(canvas, viewW, viewH);
  if (!sized) return { drawnClips: 0, drawnNotes: 0 };
  const { ctx, width, height } = sized;
  ctx.clearRect(0, 0, width, height);

  const win = computeArrangeWindow({
    scrollLeft: offsetX,
    scrollTop: offsetY,
    viewWidth: width,
    viewHeight: height,
    timelineBeat,
    rowHeight,
    trackCount: project.tracks.length
  });

  // 1) 多拍号小节纵线（含变拍高亮线）
  const { bars } = buildBarTable(project);
  ctx.lineWidth = 1;
  let prevSig = '';
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const sigKey = `${bar.num}/${bar.den}`;
    const isMeterChange = i > 0 && sigKey !== prevSig;
    prevSig = sigKey;
    if (bar.startBeat < win.fromBeat - 4 || bar.startBeat > win.toBeat + 4) continue;
    const x = Math.round(bar.startBeat * timelineBeat - offsetX) + 0.5;
    if (x < -1 || x > width + 1) continue;
    ctx.strokeStyle = isMeterChange ? 'rgba(245, 184, 75, 0.32)' : 'rgba(255, 255, 255, 0.055)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }

  // 1b) 变速标记虚线
  if (hasDynamicTempo(project)) {
    const tmap = normalizeTempoMap(project.tempoMap, project.bpm);
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(95, 212, 255, 0.28)';
    for (let i = 1; i < tmap.length; i++) {
      const pt = tmap[i];
      if (pt.beat < win.fromBeat || pt.beat > win.toBeat) continue;
      const x = Math.round(pt.beat * timelineBeat - offsetX) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 2) 可见片段内容渲染（按行和拍范围双维视口裁剪）
  let drawnClips = 0;
  let drawnNotes = 0;
  const clipTopPad = 5;
  const clipBodyTop = 21;
  const clipBodyH = Math.max(14, rowHeight - clipTopPad * 2 - 22);

  for (let row = win.fromRow; row <= win.toRow; row++) {
    const track = project.tracks[row];
    if (!track || !Array.isArray(track.clips)) continue;
    const rowY = row * rowHeight - offsetY;
    const color = track.color || '#e5a952';

    for (let c = 0; c < track.clips.length; c++) {
      const clip = track.clips[c];
      if (clip.start + clip.length < win.fromBeat || clip.start > win.toBeat) continue;
      const cx = clip.start * timelineBeat - offsetX;
      const cw = Math.max(5, clip.length * timelineBeat);
      if (cx + cw < 0 || cx > width) continue;
      drawnClips++;

      const bodyX = cx + 4;
      const bodyW = Math.max(2, cw - 8);
      const bodyY = rowY + clipTopPad + clipBodyTop;

      if (track.kind === 'audio') {
        const entry = audioBuffers?.get(clip.assetId);
        const buf = entry?.buffer;
        if (buf) {
          const buckets = Math.max(16, Math.min(256, Math.round(bodyW / 2)));
          const peaks = getWaveformPeaks(buf, clip.assetId, buckets);
          if (peaks) {
            const bpm = project.bpm || 120;
            const totalSec = buf.duration || 1;
            const startFrac = Math.max(0, Math.min(1, (clip.sourceOffset || 0) / totalSec));
            const spanSec = Math.max(0.01, clip.length * (60 / bpm));
            const endFrac = Math.max(startFrac + 0.001, Math.min(1, ((clip.sourceOffset || 0) + spanSec) / totalSec));
            const midY = bodyY + clipBodyH * 0.5;
            ctx.fillStyle = color;
            ctx.globalAlpha = 0.58;
            ctx.beginPath();
            ctx.moveTo(bodyX, midY);
            for (let i = 0; i < buckets; i++) {
              const frac = startFrac + (i / Math.max(1, buckets - 1)) * (endFrac - startFrac);
              const idx = Math.min(peaks.length - 1, Math.floor(frac * peaks.length));
              const amp = Math.max(0.06, peaks[idx]) * (clipBodyH * 0.48);
              const px = bodyX + (i / Math.max(1, buckets - 1)) * bodyW;
              ctx.lineTo(px, midY - amp);
            }
            for (let i = buckets - 1; i >= 0; i--) {
              const frac = startFrac + (i / Math.max(1, buckets - 1)) * (endFrac - startFrac);
              const idx = Math.min(peaks.length - 1, Math.floor(frac * peaks.length));
              const amp = Math.max(0.06, peaks[idx]) * (clipBodyH * 0.48);
              const px = bodyX + (i / Math.max(1, buckets - 1)) * bodyW;
              ctx.lineTo(px, midY + amp);
            }
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
        // 如果存在多轨划选 Comp 区块，绘制分区边界线
        if (Array.isArray(clip.compRegions) && clip.compRegions.length > 1) {
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 1;
          for (const reg of clip.compRegions) {
            const rx = cx + (reg.startBeat || 0) * timelineBeat;
            if (rx > cx + 2 && rx < cx + cw - 2) {
              ctx.beginPath();
              ctx.moveTo(rx, bodyY);
              ctx.lineTo(rx, bodyY + clipBodyH);
              ctx.stroke();
            }
          }
        }
        continue;
      }

      const pattern = track.patterns?.find(p => p.id === clip.patternId);
      const notes = pattern?.notes;
      if (!notes || !notes.length || !(pattern.length > 0)) continue;

      let low = 48, high = 72;
      for (let i = 0; i < notes.length; i++) {
        const p = notes[i].pitch;
        if (p < low) low = p;
        if (p > high) high = p;
      }
      const pitchSpan = Math.max(1, high - low + 1);
      const noteH = Math.max(2, Math.min(3.4, clipBodyH / Math.max(6, pitchSpan * 0.55)));
      const patLen = pattern.length;
      const reps = Math.max(1, Math.ceil(clip.length / patLen));

      ctx.fillStyle = color;
      ctx.globalAlpha = 0.78;
      for (let r = 0; r < reps; r++) {
        const repBeat = r * patLen;
        if (clip.start + repBeat > win.toBeat) break;
        if (clip.start + repBeat + patLen < win.fromBeat) continue;
        for (let i = 0; i < notes.length; i++) {
          const n = notes[i];
          const localStart = repBeat + n.start;
          if (localStart >= clip.length) continue;
          const absStart = clip.start + localStart;
          const dur = Math.min(n.duration, clip.length - localStart);
          if (absStart + dur < win.fromBeat || absStart > win.toBeat) continue;
          const nx = Math.max(bodyX, cx + localStart * timelineBeat);
          const nw = Math.max(1.5, Math.min(bodyX + bodyW - nx, dur * timelineBeat));
          if (nw <= 0) continue;
          const ny = bodyY + ((high - n.pitch) / pitchSpan) * (clipBodyH - noteH);
          ctx.fillRect(nx, ny, nw, noteH);
          drawnNotes++;
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  return { drawnClips, drawnNotes };
}

/**
 * 在单一视口级 High-DPI Canvas 上绘制钢琴窗底层：
 * 1) 基于 buildBarTable 的精确多拍号小节线 / 拍线 / 变拍高亮线；
 * 2) 全部其他轨道的幽灵音符（零 DOM 节点，不受 1500 节点上限截断）。
 */
export function paintPianoCanvas({
  canvas,
  scrollEl,
  gridEl,
  project,
  beatWidth = 52,
  keyWidth = 98,
  patternLength = 16,
  clipOffset = 0,
  trackId = '',
  showGhost = false,
  ghostEvents = []
}) {
  if (!canvas || !scrollEl || !gridEl || !project) return { drawnGhosts: 0, drawnBars: 0 };
  const scrollLeft = Math.max(0, (scrollEl.scrollLeft || 0));
  const scrollTop = Math.max(0, (scrollEl.scrollTop || 0));
  const gridW = Math.max(1, gridEl.clientWidth || Math.ceil(patternLength * beatWidth));
  const gridH = 128 * 18;
  const viewW = Math.min(gridW, Math.max(300, (scrollEl.clientWidth || 1000)));
  const viewH = Math.min(gridH, Math.max(240, (scrollEl.clientHeight || 560)));
  const offsetX = Math.max(0, Math.min(Math.max(0, gridW - viewW), Math.max(0, scrollLeft - keyWidth)));
  const offsetY = Math.max(0, Math.min(Math.max(0, gridH - viewH), scrollTop));

  canvas.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
  const sized = sizeCanvasHiDpi(canvas, viewW, viewH);
  if (!sized) return { drawnGhosts: 0, drawnBars: 0 };
  const { ctx, width, height } = sized;
  ctx.clearRect(0, 0, width, height);

  const fromBeat = Math.max(0, offsetX / beatWidth - 1);
  const toBeat = (offsetX + width) / beatWidth + 1;
  const fromPitch = Math.max(0, 127 - Math.ceil((offsetY + height) / 18) - 1);
  const toPitch = Math.min(127, 127 - Math.floor(offsetY / 18) + 1);

  // 1) 多拍号小节线（当工程启用 3/4、6/8、5/4、7/8 或曲中变拍时，绘制精准变拍纵线）
  let drawnBars = 0;
  if (hasCustomMeter(project)) {
    const { bars } = buildBarTable(project);
    ctx.lineWidth = 1;
    let prevSig = '';
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i];
      const sig = `${bar.num}/${bar.den}`;
      const meterChanged = i > 0 && sig !== prevSig;
      prevSig = sig;
      const localBarStart = bar.startBeat - clipOffset;
      const localBarEnd = bar.endBeat - clipOffset;
      if (localBarEnd < fromBeat || localBarStart > toBeat) continue;
      const x = Math.round(localBarStart * beatWidth - offsetX) + 0.5;
      if (x >= 0 && x <= width) {
        ctx.strokeStyle = meterChanged ? 'rgba(245, 184, 75, 0.45)' : 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
        drawnBars++;
      }
      // 小节内部细拍线
      const pulse = 4 / bar.den;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      for (let p = 1; p < bar.num; p++) {
        const px = Math.round((localBarStart + p * pulse) * beatWidth - offsetX) + 0.5;
        if (px >= 0 && px <= width) {
          ctx.beginPath();
          ctx.moveTo(px, 0);
          ctx.lineTo(px, height);
          ctx.stroke();
        }
      }
    }
  }

  // 2) 全部其他声部的幽灵音符（零 DOM 节点 GPU 绘制）
  let drawnGhosts = 0;
  if (showGhost && Array.isArray(ghostEvents) && ghostEvents.length) {
    const trackColors = new Map(project.tracks.map(t => [t.id, t.color || '#9c8560']));
    const visible = filterVisibleGhostNotes(ghostEvents, {
      trackId,
      clipOffset,
      patternLength,
      fromBeat,
      toBeat,
      fromPitch,
      toPitch
    });
    ctx.lineWidth = 1;
    for (let i = 0; i < visible.length; i++) {
      const g = visible[i];
      const x = g.start * beatWidth - offsetX;
      const w = Math.max(4, g.duration * beatWidth - 1);
      const y = (127 - g.pitch) * 18 + 1 - offsetY;
      const h = 16;
      const col = trackColors.get(g.trackId) || '#9c8560';
      ctx.save();
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.58;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), h - 1);
      ctx.restore();
      drawnGhosts++;
    }
  }

  return { drawnGhosts, drawnBars };
}
