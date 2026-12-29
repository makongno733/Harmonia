// HARMONIA Pro Sampler & EDM Glitch Slicer Workstation（底部无缝对接工作区）
// 1) 下载采样极速剪采：拖拽/导入 WAV/MP3/FLAC/M4A/OGG、可视 IN/OUT 裁切幕帘、淡入淡出曲线、缩放波形、零交叉吸附、归一化、整体倒放、一键裁剪保留选区。
// 2) 多段分割与电音切片引擎：瞬态自动切片、4/8/16/32 等分切片、节拍网格切片、波形双击刀片切分、拖动微调切片线、从工程音频轨一键抓取。
// 3) 16 打击垫可拖拽互换槽位 + 单片独立横拉增益/音高/声像/倒放/切断 + 滤波器 + 6 大电音随机切片/Glitch 故障重排生成器。

import { uid, clamp, createSamplerTrack } from './model.mjs';
import { encodeWav } from './audio.mjs';
import {
  EDM_CHOP_STYLES,
  equalSlices,
  autoSlices,
  gridSlices,
  splitSliceAt,
  trimSlicesToRange,
  snapZeroCrossing,
  generateEdmChopPattern,
  normalizeAudioBuffer,
  buildSyntheticEdmSample
} from './sampler.mjs';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 通用硬件横拉调节条（左右拖直接调参数、双击复位、零原生丑滑块） */
function bindHorizontalBar(el, { min, max, value, defaultVal, format, onInput, onCommit }) {
  if (!el) return;
  const fill = el.querySelector('.hbar-fill');
  const read = el.querySelector('.hbar-val');
  let cur = clamp(Number(value ?? defaultVal), min, max);

  const paint = (v) => {
    cur = clamp(v, min, max);
    const pct = ((cur - min) / Math.max(1e-6, max - min)) * 100;
    if (fill) fill.style.width = `${pct.toFixed(1)}%`;
    if (read) read.textContent = format(cur);
  };
  paint(cur);

  el.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    const rect = el.getBoundingClientRect();
    const updateFromX = (clientX) => {
      const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
      const next = min + ratio * (max - min);
      paint(next);
      onInput?.(cur);
    };
    updateFromX(e.clientX);
    const onMove = (ev) => updateFromX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onCommit?.(cur);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  el.ondblclick = (e) => {
    e.preventDefault();
    paint(defaultVal);
    onInput?.(cur);
    onCommit?.(cur);
  };
}

/** 挂载 Pro Sampler & EDM Slicer 工作站到下区容器 */
export function mountSamplerStudio({
  container,
  track,
  project,
  audio,
  sampleBuffers,
  ensureSampleBuffer,
  openSampleBrowser,
  mutate,
  clone,
  markChanged,
  chooseClip,
  toast
}) {
  if (!container || !project) return () => {};

  // 找当前采样轨或自动定位/一键新建采样轨；交互状态持久化在 state.samplerUi，避免 mutate() 重绘后重置
  const ui = (state && typeof state === 'object')
    ? (state.samplerUi ||= { selectedSliceIdx: 0, zoom: 1, scrollRatio: 0, edmStyle: 'future-bass', edmSeed: 42, edmBars: 2, edmGlitch: 0.36, sensitivity: 0.55 })
    : { selectedSliceIdx: 0, zoom: 1, scrollRatio: 0, edmStyle: 'future-bass', edmSeed: 42, edmBars: 2, edmGlitch: 0.36, sensitivity: 0.55 };
  let samplerTrack = track?.kind === 'sampler' ? track : project.tracks.find((t) => t.kind === 'sampler') || null;
  let selectedSliceIdx = ui.selectedSliceIdx ?? 0;
  let zoom = ui.zoom ?? 1;
  let scrollRatio = ui.scrollRatio ?? 0;
  let edmStyle = ui.edmStyle || 'future-bass';
  let edmSeed = ui.edmSeed ?? 42;
  let edmBars = ui.edmBars ?? 2;
  let edmGlitch = ui.edmGlitch ?? 0.36;
  let sensitivity = ui.sensitivity ?? 0.55;
  const saveUi = () => {
    ui.selectedSliceIdx = selectedSliceIdx;
    ui.zoom = zoom;
    ui.scrollRatio = scrollRatio;
    ui.edmStyle = edmStyle;
    ui.edmSeed = edmSeed;
    ui.edmBars = edmBars;
    ui.edmGlitch = edmGlitch;
    ui.sensitivity = sensitivity;
  };
  let draggingHandle = null; // { kind: 'trimStart' | 'trimEnd' | 'slice', idx? }
  let activeAudition = null;
  let disposed = false;

  const ensureSamplerTrack = (label = '电音采样切片机') => {
    if (samplerTrack && project.tracks.some((t) => t.id === samplerTrack.id)) return samplerTrack;
    let created = null;
    mutate('新建采样切片轨', () => {
      created = createSamplerTrack(label, { mode: 'slice', sampleId: '', slices: [], baseNote: 60 });
      created.sampler.trimStart = 0;
      created.sampler.trimEnd = 0;
      created.sampler.fadeIn = 0.003;
      created.sampler.fadeOut = 0.006;
      created.sampler.filterCutoff = 18000;
      created.sampler.filterQ = 1.1;
      created.sampler.zeroCross = true;
      project.tracks.push(created);
    });
    samplerTrack = created;
    if (created) chooseClip?.(created.id, created.clips[0]?.id);
    return created;
  };

  const getEntry = () => {
    const sid = samplerTrack?.sampler?.sampleId;
    if (!sid) return null;
    return sampleBuffers.get(sid) || audio.samplerBuffers?.get(sid) || null;
  };

  const previewSlice = async (slice, overrideBuf = null) => {
    const entry = overrideBuf || getEntry();
    if (!entry?.buffer) return;
    const ctx = audio.context || await audio.ensure();
    try { activeAudition?.stop(); } catch {}
    const sampler = samplerTrack?.sampler || {};
    const rev = Boolean(slice?.reverse) !== Boolean(sampler.reverse);
    let useBuf = entry.buffer;
    if (rev) {
      const { createReversedBuffer } = await import('./sampler.mjs');
      useBuf = createReversedBuffer(ctx, entry.buffer) || entry.buffer;
    }
    const src = ctx.createBufferSource();
    src.buffer = useBuf;
    const semi = (sampler.tune || 0) + (slice?.pitch || 0);
    src.playbackRate.value = 2 ** (semi / 12);
    const gain = ctx.createGain();
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp(slice?.pan || 0, -1, 1);
    const cutoff = sampler.filterCutoff ?? 18000;
    if (cutoff < 17500) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = clamp(cutoff, 140, 18000);
      flt.Q.value = clamp(sampler.filterQ ?? 1.1, 0.5, 14);
      src.connect(flt); flt.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(pan); pan.connect(ctx.destination);
    const startSec = clamp(slice ? slice.start : (sampler.trimStart || 0), 0, entry.duration);
    const endSec = clamp(slice ? slice.end : (sampler.trimEnd > startSec ? sampler.trimEnd : entry.duration), startSec + 0.015, entry.duration);
    const dur = Math.max(0.02, endSec - startSec);
    const level = clamp((slice?.gain ?? 1) * 0.85, 0.05, 1.3);
    const fi = Math.min(sampler.fadeIn ?? 0.003, dur * 0.35);
    const fo = Math.min(sampler.fadeOut ?? 0.006, dur * 0.35);
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(fi > 0 ? 0.0001 : level, now);
    if (fi > 0) gain.gain.linearRampToValueAtTime(level, now + fi);
    if (fo > 0 && dur > fo) {
      gain.gain.setValueAtTime(level, now + dur - fo);
      gain.gain.linearRampToValueAtTime(0.0001, now + dur);
    }
    const playOff = rev ? Math.max(0, useBuf.duration - endSec) : startSec;
    src.start(now, playOff, dur);
    activeAudition = src;
  };

  const loadDecodedBuffer = (sampleId, buffer, displayName) => {
    const t = ensureSamplerTrack(displayName ? `采样 · ${displayName.slice(0, 14)}` : '电音采样切片机');
    const entry = { buffer, duration: buffer.duration, name: displayName || sampleId };
    sampleBuffers.set(sampleId, entry);
    audio.registerSampleBuffer(sampleId, entry);
    const ch0 = buffer.getChannelData(0);
    const slices = autoSlices(ch0, buffer.sampleRate, { sensitivity, minLength: 0.06, zeroCross: true });
    mutate(`载入采样 ${displayName || ''}`, () => {
      t.sampler.sampleId = sampleId;
      t.sampler.sampleName = displayName || sampleId;
      t.sampler.mode = 'slice';
      t.sampler.trimStart = 0;
      t.sampler.trimEnd = +buffer.duration.toFixed(6);
      t.sampler.slices = slices.length >= 2 ? slices : equalSlices(buffer.duration, 8, { samples: ch0, sampleRate: buffer.sampleRate, zeroCross: true });
      t.sampler.filterCutoff = t.sampler.filterCutoff ?? 18000;
      t.sampler.filterQ = t.sampler.filterQ ?? 1.1;
      t.sampler.fadeIn = t.sampler.fadeIn ?? 0.003;
      t.sampler.fadeOut = t.sampler.fadeOut ?? 0.006;
    });
    selectedSliceIdx = 0;
    zoom = 1;
    scrollRatio = 0;
    renderStudio();
    toast?.(`已载入「${displayName}」（${buffer.duration.toFixed(2)}s · 自动切出 ${t.sampler.slices.length} 片）`);
  };

  const persistSampleBuffer = async (fallbackId, buffer, displayName) => {
    const storeAudio = globalThis.window?.museline?.storeAudio;
    if (typeof storeAudio === 'function' && buffer) {
      try {
        const bytes = encodeWav(buffer);
        const safeName = `${String(displayName || fallbackId).replace(/[\\/:*?"<>|]/g, '-').slice(0, 60)}.wav`;
        const stored = await storeAudio({ name: safeName, bytes });
        if (stored?.ok && stored.asset?.assetId) return stored.asset.assetId;
      } catch {}
    }
    return fallbackId;
  };

  const importLocalFile = async (file) => {
    if (!file) return;
    try {
      const ctx = audio.context || await audio.ensure();
      const arr = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arr.slice(0));
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      const fallbackId = `drop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const sid = await persistSampleBuffer(fallbackId, decoded, cleanName);
      loadDecodedBuffer(sid, decoded, cleanName);
    } catch (err) {
      toast?.(`音频解码失败：${err?.message || '不支持的格式'}`);
    }
  };

  const grabFromAudioTrack = async () => {
    try {
      const audioTrack = (track?.kind === 'audio' && track.clips?.length ? track : null)
        || project.tracks.find((t) => t.kind === 'audio' && t.clips?.length);
      if (!audioTrack) {
        toast?.('当前工程还没有音频轨片段，可先录音/导入音频或直接拖入下载的 WAV/MP3 文件。');
        return;
      }
      const clip = audioTrack.clips.find((c) => c.id === state?.clipId) || audioTrack.clips[0];
      let entry = audio.audioLibrary?.buffers?.get(clip.assetId) || sampleBuffers.get(clip.assetId);
      if (!entry?.buffer && audio.audioLibrary?.load) {
        try {
          const ctx = audio.context || await audio.ensure();
          entry = await audio.audioLibrary.load(clip.assetId, ctx);
        } catch {}
      }
      if (!entry?.buffer) {
        toast?.('音频轨素材仍在加载中，请稍候再试。');
        return;
      }
      // 直接复用持久化的 clip.assetId，保存后重新打开工程可直接从音频库恢复采样
      loadDecodedBuffer(clip.assetId, entry.buffer, clip.name || audioTrack.name);
    } catch (err) {
      toast?.(`抓取音频轨失败：${err?.message || err}`);
    }
  };

  const loadBuiltInDemo = async (kind) => {
    try {
      const ctx = audio.context || await audio.ensure();
      const built = buildSyntheticEdmSample(ctx, kind, project.bpm || 128);
      const fallbackId = `builtin-${kind}-${project.bpm || 128}`;
      const sid = await persistSampleBuffer(fallbackId, built.buffer, built.name);
      loadDecodedBuffer(sid, built.buffer, built.name);
    } catch (err) {
      toast?.(`内置采样加载失败：${err?.message || err}`);
    }
  };

  const drawWaveform = () => {
    const canvas = container.querySelector('#smp-wave-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 720));
    const h = Math.max(96, Math.round(rect.height || 132));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 暗黑工作室示波背景 + 网格
    g.fillStyle = '#0c0f15';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.045)';
    g.lineWidth = 1;
    for (let i = 1; i < 8; i++) {
      const gx = Math.round((w * i) / 8) + 0.5;
      g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.beginPath(); g.moveTo(0, h / 2 + 0.5); g.lineTo(w, h / 2 + 0.5); g.stroke();

    const entry = getEntry();
    const sampler = samplerTrack?.sampler;
    if (!entry?.buffer || !sampler) {
      g.fillStyle = 'rgba(218, 226, 238, 0.55)';
      g.font = '600 12px -apple-system, BlinkMacSystemFont, sans-serif';
      g.textAlign = 'center';
      g.fillText('把网上下载的 WAV / MP3 / FLAC 拖到这里，或点上方「导入采样 / 抓取音频轨 / 内置电音素材」开始剪采切片', w / 2, h / 2 + 4);
      return;
    }

    const dur = entry.duration || 1;
    const viewDur = dur / zoom;
    const viewStart = clamp(scrollRatio * Math.max(0, dur - viewDur), 0, Math.max(0, dur - viewDur));
    const viewEnd = viewStart + viewDur;
    const secToX = (sec) => ((sec - viewStart) / viewDur) * w;

    const slices = sampler.slices || [];
    const trimStart = clamp(sampler.trimStart || 0, 0, dur);
    const trimEnd = clamp(sampler.trimEnd > trimStart ? sampler.trimEnd : dur, trimStart, dur);

    // 1) 绘制选中切片高亮底色与交替切片色带
    slices.forEach((sl, idx) => {
      const x1 = secToX(sl.start);
      const x2 = secToX(sl.end);
      if (x2 < 0 || x1 > w) return;
      g.fillStyle = idx === selectedSliceIdx
        ? 'rgba(245, 184, 75, 0.17)'
        : idx % 2 === 0 ? 'rgba(95, 212, 255, 0.045)' : 'rgba(185, 131, 255, 0.045)';
      g.fillRect(Math.max(0, x1), 0, Math.max(1, Math.min(w, x2) - Math.max(0, x1)), h);
      // 切片编号徽章
      if (x2 - x1 > 18) {
        g.fillStyle = idx === selectedSliceIdx ? '#ffd97d' : 'rgba(200, 212, 228, 0.55)';
        g.font = '700 9.5px ui-monospace, Menlo, monospace';
        g.textAlign = 'left';
        g.fillText(`${sl.reverse ? '⇄' : ''}S${idx + 1}`, Math.max(3, x1 + 4), 12);
      }
    });

    // 2) 绘制高精度梯度填充波形（峰值 + RMS 双层质感）
    const data = entry.buffer.getChannelData(0);
    const sr = entry.buffer.sampleRate;
    const waveGrad = g.createLinearGradient(0, 8, 0, h - 8);
    waveGrad.addColorStop(0, '#5fd4ff');
    waveGrad.addColorStop(0.5, '#f5b84b');
    waveGrad.addColorStop(1, '#5fd4ff');
    g.fillStyle = waveGrad;
    for (let x = 0; x < w; x++) {
      const s0 = Math.floor(((viewStart + (x / w) * viewDur) * sr));
      const s1 = Math.min(data.length, Math.max(s0 + 1, Math.floor(((viewStart + ((x + 1) / w) * viewDur) * sr))));
      let maxV = 0, sumSq = 0, cnt = 0;
      const stride = Math.max(1, Math.floor((s1 - s0) / 36));
      for (let i = s0; i < s1; i += stride) {
        const v = Math.abs(data[i] || 0);
        if (v > maxV) maxV = v;
        sumSq += v * v;
        cnt++;
      }
      const pkH = maxV * (h * 0.44);
      const rmsH = Math.sqrt(sumSq / Math.max(1, cnt)) * (h * 0.44);
      g.globalAlpha = 0.42;
      g.fillRect(x, h / 2 - pkH, 1, Math.max(1, pkH * 2));
      g.globalAlpha = 0.92;
      g.fillRect(x, h / 2 - rmsH, 1, Math.max(1, rmsH * 2));
    }
    g.globalAlpha = 1;

    // 3) 裁切区外暗幕 (Trim IN / OUT Curtains) + 淡入淡出斜线
    const xIn = secToX(trimStart);
    const xOut = secToX(trimEnd);
    g.fillStyle = 'rgba(6, 8, 12, 0.72)';
    if (xIn > 0) g.fillRect(0, 0, xIn, h);
    if (xOut < w) g.fillRect(xOut, 0, w - xOut, h);

    // 淡入/淡出视觉曲线
    const fiX = secToX(trimStart + (sampler.fadeIn || 0));
    const foX = secToX(trimEnd - (sampler.fadeOut || 0));
    g.strokeStyle = 'rgba(109, 224, 159, 0.85)';
    g.lineWidth = 1.5;
    if (fiX > xIn + 1) {
      g.beginPath(); g.moveTo(xIn, h - 6); g.lineTo(fiX, 6); g.stroke();
    }
    if (foX < xOut - 1) {
      g.beginPath(); g.moveTo(foX, 6); g.lineTo(xOut, h - 6); g.stroke();
    }

    // 4) 切片边界线（可拖拽微调）
    slices.forEach((sl, idx) => {
      if (idx === 0) return;
      const sx = Math.round(secToX(sl.start)) + 0.5;
      if (sx < 0 || sx > w) return;
      g.strokeStyle = idx === selectedSliceIdx ? '#ffd97d' : 'rgba(245, 184, 75, 0.78)';
      g.lineWidth = idx === selectedSliceIdx ? 2 : 1;
      g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx, h); g.stroke();
      // 顶部三角形抓手
      g.fillStyle = '#f5b84b';
      g.beginPath(); g.moveTo(sx - 4, 0); g.lineTo(sx + 4, 0); g.lineTo(sx, 7); g.closePath(); g.fill();
    });

    // 5) 左右 IN / OUT 裁切手柄
    const drawTrimHandle = (x, label, isLeft) => {
      if (x < -8 || x > w + 8) return;
      g.strokeStyle = '#6de09f';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
      g.fillStyle = '#6de09f';
      const bx = isLeft ? x : x - 24;
      g.fillRect(bx, h - 16, 24, 15);
      g.fillStyle = '#08120c';
      g.font = '800 9px ui-monospace, Menlo, monospace';
      g.textAlign = 'center';
      g.fillText(label, bx + 12, h - 5);
    };
    drawTrimHandle(xIn, 'IN', true);
    drawTrimHandle(xOut, 'OUT', false);
  };

  const renderStudio = () => {
    if (disposed) return;
    const entry = getEntry();
    const sampler = samplerTrack?.sampler;
    const slices = sampler?.slices || [];
    if (selectedSliceIdx >= slices.length) selectedSliceIdx = Math.max(0, slices.length - 1);
    const activeSlice = slices[selectedSliceIdx] || null;

    const padsHtml = Array.from({ length: 16 }, (_, idx) => {
      const sl = slices[idx];
      if (!sl) {
        return `<div class="smp-pad empty" data-smp-pad="${idx}"><span>P${String(idx + 1).padStart(2, '0')}</span><em>空槽</em></div>`;
      }
      const ms = Math.round((sl.end - sl.start) * 1000);
      return `<div class="smp-pad ${idx === selectedSliceIdx ? 'active' : ''} ${sl.reverse ? 'is-rev' : ''}" draggable="true" data-smp-pad="${idx}" title="点击试听并选中 · 拖拽与其他垫互换槽位">
        <div class="smp-pad-top"><b>S${idx + 1}</b><span>${sl.pitch ? `${sl.pitch > 0 ? '+' : ''}${sl.pitch}st` : `${ms}ms`}</span></div>
        <div class="smp-pad-meta">${sl.reverse ? '⇄倒放' : ''}${sl.choke === 'cut' ? ' CUT' : ''}</div>
        <div class="smp-pad-bar"><i style="width:${Math.round(clamp((sl.gain ?? 1) / 1.5, 0, 1) * 100)}%"></i></div>
      </div>`;
    }).join('');

    container.innerHTML = `<div class="sampler-studio" id="sampler-studio-root">
      <div class="smp-topbar">
        <div class="smp-brand">
          <b>PRO SAMPLER &amp; SLICER</b>
          <span>${esc(sampler?.sampleName || (entry ? '已加载采样' : '拖入下载音频或一键试玩'))}${entry ? ` · ${entry.duration.toFixed(2)}s · ${slices.length} 片` : ''}</span>
        </div>
        <div class="smp-io-group">
          <label class="smp-btn primary" title="导入电脑里下载的 WAV / MP3 / FLAC / M4A / OGG 采样">
            <input type="file" id="smp-file-input" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a,.aiff" hidden>
            导入采样
          </label>
          <button type="button" class="smp-btn" id="smp-browser-btn" title="打开本地采样库文件夹">采样库</button>
          <button type="button" class="smp-btn" id="smp-grab-audio" title="把工程音频轨素材一键抓入切片机">抓音频轨</button>
          <span class="smp-sep"></span>
          <button type="button" class="smp-btn subtle" data-smp-demo="breakbeat" title="现场合成 2 小节电音碎拍素材">电音碎拍</button>
          <button type="button" class="smp-btn subtle" data-smp-demo="vocal-chop" title="现场合成电音人声和声切片素材">人声切片</button>
          <button type="button" class="smp-btn subtle" data-smp-demo="synth-chord" title="现场合成 Future Bass 和弦素材">电音和弦</button>
        </div>
      </div>

      <div class="smp-wave-deck" id="smp-drop-zone">
        <div class="smp-chop-tools">
          <div class="smp-tool-grp">
            <button type="button" class="smp-chip" id="smp-auto-slice" title="按起音瞬态自动寻找切片点">瞬态切片</button>
            <button type="button" class="smp-chip" data-smp-eq="4">4等分</button>
            <button type="button" class="smp-chip" data-smp-eq="8">8等分</button>
            <button type="button" class="smp-chip" data-smp-eq="16">16等分</button>
            <button type="button" class="smp-chip" id="smp-grid-slice" title="按工程 BPM 半拍网格切片">节拍切片</button>
          </div>
          <div class="smp-tool-grp">
            <button type="button" class="smp-chip" id="smp-crop-trim" title="只保留 IN–OUT 裁切选区并重算切片">裁切选区</button>
            ${entry && ((sampler?.trimStart || 0) > 0.005 || ((sampler?.trimEnd || 0) > 0 && sampler.trimEnd < (entry.duration || 0) - 0.005)) ? `<button type="button" class="smp-chip" id="smp-reset-trim" title="取消首尾裁切，恢复完整采样长度">复位裁切</button>` : ''}
            <button type="button" class="smp-chip ${sampler?.zeroCross !== false ? 'active' : ''}" id="smp-zerocross" title="切片与裁切自动吸附波形过零点，防爆音">零交叉</button>
            <button type="button" class="smp-chip" id="smp-normalize" title="峰值归一化至 -0.5 dBFS">归一化</button>
            <button type="button" class="smp-chip ${sampler?.reverse ? 'active' : ''}" id="smp-rev-all" title="整条采样倒放">⇄ 全倒放</button>
            <button type="button" class="smp-chip" id="smp-zoom-out" title="缩小波形">−</button>
            <span class="smp-zoom-tag">${zoom}×</span>
            <button type="button" class="smp-chip" id="smp-zoom-in" title="放大波形细节">+</button>
          </div>
        </div>
        <div class="smp-canvas-wrap">
          <canvas id="smp-wave-canvas" class="smp-wave-canvas"></canvas>
          <div class="smp-wave-hint">单击试听切片 · 双击波形刀片切分 · 拖 IN/OUT 裁切首尾 · 拖切片线微调 · 右键删除边界</div>
        </div>
      </div>

      <div class="smp-lower-grid">
        <div class="smp-pads-panel">
          <div class="smp-subhead"><span>16 切片打击垫（可拖拽互换槽位）</span><em>基准音 C4 (${sampler?.baseNote ?? 60})</em></div>
          <div class="smp-pad-grid">${padsHtml}</div>
        </div>

        <div class="smp-controls-panel">
          <div class="smp-slice-inspector">
            <div class="smp-subhead">
              <span>${activeSlice ? `切片 S${selectedSliceIdx + 1} 精调` : '全局采样参数'}</span>
              <div class="smp-inline-toggles">
                <button type="button" class="smp-mini-btn ${activeSlice?.reverse ? 'active' : ''}" id="smp-slice-rev" ${activeSlice ? '' : 'disabled'}>⇄ 单片倒放</button>
                <button type="button" class="smp-mini-btn ${activeSlice?.choke === 'cut' ? 'active' : ''}" id="smp-slice-choke" ${activeSlice ? '' : 'disabled'}>✂ 切断</button>
                <button type="button" class="smp-mini-btn" id="smp-slice-play" ${entry ? '' : 'disabled'}>▶ 试听</button>
              </div>
            </div>
            <div class="smp-bars-grid">
              <div class="hbar" id="smp-bar-gain" title="左右拖动调节当前切片增益（双击复位 100%）"><span class="hbar-lbl">增益</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">100%</b></div>
              <div class="hbar" id="smp-bar-pitch" title="左右拖动调节当前切片音高（-24..+24 半音，双击归零）"><span class="hbar-lbl">音高</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">0 st</b></div>
              <div class="hbar" id="smp-bar-pan" title="左右拖动调节当前切片声像（双击居中）"><span class="hbar-lbl">声像</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">C</b></div>
              <div class="hbar" id="smp-bar-cutoff" title="左右拖动调节采样低通滤波器截止频率（双击全开）"><span class="hbar-lbl">滤波</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">18kHz</b></div>
              <div class="hbar" id="smp-bar-fadein" title="左右拖动调节起音淡入防爆音（0..120ms）"><span class="hbar-lbl">淡入</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">3ms</b></div>
              <div class="hbar" id="smp-bar-fadeout" title="左右拖动调节收尾淡出（0..200ms）"><span class="hbar-lbl">淡出</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">6ms</b></div>
            </div>
          </div>

          <div class="smp-edm-engine">
            <div class="smp-subhead"><span>⚡ 电音随机切片 / GLITCH 重排引擎</span><em>种子 #${edmSeed}</em></div>
            <div class="smp-edm-styles">${EDM_CHOP_STYLES.map((st) => `<button type="button" class="smp-style-pill ${st.id === edmStyle ? 'active' : ''}" data-edm-style="${st.id}" title="${esc(st.desc)}">${esc(st.name)}</button>`).join('')}</div>
            <div class="smp-edm-actions">
              <div class="hbar compact" id="smp-bar-glitch" title="左右拖动调节电音故障卡顿 / 1/32 鬼畜率"><span class="hbar-lbl">故障率</span><div class="hbar-track"><div class="hbar-fill"></div></div><b class="hbar-val">${Math.round(edmGlitch * 100)}%</b></div>
              <div class="smp-bar-segs">${[1, 2, 4].map((b) => `<button type="button" class="smp-mini-btn ${edmBars === b ? 'active' : ''}" data-edm-bars="${b}">${b}小节</button>`).join('')}</div>
              <button type="button" class="smp-btn subtle" id="smp-edm-dice" title="换新随机种子并立刻生成电音切片">🎲 换一组</button>
              <button type="button" class="smp-btn accent" id="smp-edm-generate" title="按当前电音风格生成切片 MIDI 序列写入音轨">⚡ 生成电音切片</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;

    bindStudioEvents();
    requestAnimationFrame(drawWaveform);
  };

  const applyEdmGeneration = () => {
    const entry = getEntry();
    if (!entry?.buffer || !samplerTrack?.sampler?.slices?.length) {
      toast?.('请先拖入或点击「电音碎拍 / 人声切片」加载素材并切片。');
      return;
    }
    const sampler = samplerTrack.sampler;
    const pat = samplerTrack.patterns[0];
    if (!pat) return;
    const generated = generateEdmChopPattern(sampler.slices, {
      baseNote: sampler.baseNote ?? 60,
      style: edmStyle,
      bars: edmBars,
      seed: edmSeed,
      glitchAmount: edmGlitch
    });
    // 同时对高故障率模式随机给少量切片加上倒放/微音高彩蛋，电音味拉满！
    mutate(`电音随机切片 · ${edmStyle}`, () => {
      const targetBeats = edmBars * 4;
      pat.notes = [
        ...pat.notes.filter((n) => n.start >= targetBeats),
        ...generated.map((n) => ({ id: uid(), ...n }))
      ].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    });
    const styleName = EDM_CHOP_STYLES.find((s) => s.id === edmStyle)?.name || edmStyle;
    toast?.(`⚡ 已生成 ${edmBars} 小节「${styleName}」（${generated.length} 个电音切片触发 · 种子 #${edmSeed}），按空格试听！`);
  };

  const bindStudioEvents = () => {
    const entry = getEntry();
    const sampler = samplerTrack?.sampler;
    const slices = sampler?.slices || [];
    const activeSlice = slices[selectedSliceIdx] || null;

    // 文件导入 + 拖拽下载音频进采样器
    const fileInput = container.querySelector('#smp-file-input');
    if (fileInput) fileInput.onchange = (e) => importLocalFile(e.target.files?.[0]);

    const dropZone = container.querySelector('#smp-drop-zone');
    if (dropZone) {
      dropZone.ondragover = (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); };
      dropZone.ondragleave = () => dropZone.classList.remove('drag-over');
      dropZone.ondrop = (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        const file = e.dataTransfer?.files?.[0];
        if (file) importLocalFile(file);
      };
    }

    const browserBtn = container.querySelector('#smp-browser-btn');
    if (browserBtn) browserBtn.onclick = () => { ensureSamplerTrack(); openSampleBrowser?.(); };
    const grabBtn = container.querySelector('#smp-grab-audio');
    if (grabBtn) grabBtn.onclick = () => grabFromAudioTrack();
    container.querySelectorAll('[data-smp-demo]').forEach((btn) => {
      btn.onclick = () => loadBuiltInDemo(btn.dataset.smpDemo);
    });

    // 切片工具栏
    const autoBtn = container.querySelector('#smp-auto-slice');
    if (autoBtn) autoBtn.onclick = () => {
      if (!entry?.buffer || !sampler) return;
      const ch0 = entry.buffer.getChannelData(0);
      mutate('瞬态自动切片', () => {
        sampler.slices = autoSlices(ch0, entry.buffer.sampleRate, {
          sensitivity, minLength: 0.05, trimStart: sampler.trimStart || 0,
          trimEnd: sampler.trimEnd || entry.duration, zeroCross: sampler.zeroCross !== false
        });
      });
      renderStudio();
    };
    container.querySelectorAll('[data-smp-eq]').forEach((btn) => {
      btn.onclick = () => {
        if (!entry?.buffer || !sampler) return;
        const cnt = Number(btn.dataset.smpEq);
        mutate(`${cnt} 等分切片`, () => {
          sampler.slices = equalSlices(entry.duration, cnt, {
            trimStart: sampler.trimStart || 0, trimEnd: sampler.trimEnd || entry.duration,
            samples: entry.buffer.getChannelData(0), sampleRate: entry.buffer.sampleRate,
            zeroCross: sampler.zeroCross !== false
          });
        });
        renderStudio();
      };
    });
    const gridBtn = container.querySelector('#smp-grid-slice');
    if (gridBtn) gridBtn.onclick = () => {
      if (!entry?.buffer || !sampler) return;
      mutate('按节拍网格切片', () => {
        sampler.slices = gridSlices(entry.duration, project.bpm || 120, 0.5, {
          trimStart: sampler.trimStart || 0, trimEnd: sampler.trimEnd || entry.duration
        });
      });
      renderStudio();
    };
    const cropBtn = container.querySelector('#smp-crop-trim');
    if (cropBtn) cropBtn.onclick = () => {
      if (!entry?.buffer || !sampler) return;
      mutate('裁切选区保留', () => {
        sampler.slices = trimSlicesToRange(sampler.slices, sampler.trimStart || 0, sampler.trimEnd || entry.duration, entry.duration);
      });
      renderStudio();
      toast?.('已按 IN–OUT 选区完成无损裁切');
    };
    const zcBtn = container.querySelector('#smp-zerocross');
    if (zcBtn) zcBtn.onclick = () => {
      if (!sampler) return;
      sampler.zeroCross = sampler.zeroCross === false;
      zcBtn.classList.toggle('active', sampler.zeroCross !== false);
    };
    const normBtn = container.querySelector('#smp-normalize');
    if (normBtn) normBtn.onclick = async () => {
      if (!entry?.buffer || !sampler) return;
      const ctx = audio.context || await audio.ensure();
      const normBuf = normalizeAudioBuffer(ctx, entry.buffer, 0.94);
      const updated = { ...entry, buffer: normBuf };
      sampleBuffers.set(sampler.sampleId, updated);
      audio.registerSampleBuffer(sampler.sampleId, updated);
      drawWaveform();
      toast?.('采样已峰值归一化至 -0.5 dBFS');
    };
    const revAllBtn = container.querySelector('#smp-rev-all');
    if (revAllBtn) revAllBtn.onclick = () => {
      if (!sampler) return;
      mutate('切换整条采样倒放', () => { sampler.reverse = !sampler.reverse; });
      renderStudio();
    };
    const zIn = container.querySelector('#smp-zoom-in');
    if (zIn) zIn.onclick = () => { zoom = Math.min(16, zoom * 2); renderStudio(); };
    const zOut = container.querySelector('#smp-zoom-out');
    if (zOut) zOut.onclick = () => { zoom = Math.max(1, zoom / 2); if (zoom === 1) scrollRatio = 0; renderStudio(); };

    const resetTrimBtn = container.querySelector('#smp-reset-trim');
    if (resetTrimBtn && entry?.buffer && sampler) {
      resetTrimBtn.onclick = () => {
        mutate('复位采样裁切范围', () => {
          sampler.trimStart = 0;
          sampler.trimEnd = entry.duration;
        });
        toast?.('已取消首尾裁切，恢复完整采样范围');
        renderStudio();
      };
    }

    // 波形交互：拖 IN/OUT 裁切柄、拖切片边界、单击选中试听、双击刀片分割、右键删除边界、滚轮横滚
    const canvas = container.querySelector('#smp-wave-canvas');
    if (canvas && entry?.buffer && sampler) {
      const dur = entry.duration || 1;
      const viewDur = dur / zoom;
      const viewStart = clamp(scrollRatio * Math.max(0, dur - viewDur), 0, Math.max(0, dur - viewDur));
      const xToSec = (clientX) => {
        const rect = canvas.getBoundingClientRect();
        return clamp(viewStart + ((clientX - rect.left) / Math.max(1, rect.width)) * viewDur, 0, dur);
      };
      const secToPxDist = (secA, secB) => {
        const rect = canvas.getBoundingClientRect();
        return Math.abs(((secA - secB) / viewDur) * Math.max(1, rect.width));
      };

      canvas.onpointerdown = (e) => {
        if (e.button !== 0) return;
        const sec = xToSec(e.clientX);
        const trimStart = sampler.trimStart || 0;
        const trimEnd = sampler.trimEnd > trimStart ? sampler.trimEnd : dur;

        // 优先命中 IN / OUT 裁切手柄
        if (secToPxDist(sec, trimStart) < 10) {
          draggingHandle = { kind: 'trimStart' };
        } else if (secToPxDist(sec, trimEnd) < 10) {
          draggingHandle = { kind: 'trimEnd' };
        } else {
          // 命中内部切片边界线
          let hitEdge = -1;
          for (let i = 1; i < slices.length; i++) {
            if (secToPxDist(sec, slices[i].start) < 7) { hitEdge = i; break; }
          }
          if (hitEdge > 0) {
            draggingHandle = { kind: 'slice', idx: hitEdge };
          } else {
            // 单击切片区域 -> 选中并立即试听
            const idx = slices.findIndex((s) => sec >= s.start && sec <= s.end);
            if (idx >= 0) {
              selectedSliceIdx = idx;
              previewSlice(slices[idx]);
              renderStudio();
            }
            return;
          }
        }

        const before = clone(project);
        canvas.setPointerCapture?.(e.pointerId);
        const ch0 = entry.buffer.getChannelData(0);
        const sr = entry.buffer.sampleRate;

        const onMove = (ev) => {
          let nextSec = xToSec(ev.clientX);
          if (sampler.zeroCross !== false) nextSec = snapZeroCrossing(ch0, sr, nextSec);
          if (draggingHandle.kind === 'trimStart') {
            sampler.trimStart = clamp(nextSec, 0, (sampler.trimEnd || dur) - 0.04);
          } else if (draggingHandle.kind === 'trimEnd') {
            sampler.trimEnd = clamp(nextSec, (sampler.trimStart || 0) + 0.04, dur);
          } else if (draggingHandle.kind === 'slice') {
            const i = draggingHandle.idx;
            const prevS = slices[i - 1], curS = slices[i];
            if (prevS && curS) {
              const clamped = clamp(nextSec, prevS.start + 0.025, curS.end - 0.025);
              prevS.end = +clamped.toFixed(6);
              curS.start = +clamped.toFixed(6);
            }
          }
          drawWaveform();
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          draggingHandle = null;
          markChanged(before, '微调采样裁切/切片边界');
          renderStudio();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      };

      canvas.ondblclick = (e) => {
        const sec = xToSec(e.clientX);
        mutate('刀片分割采样切片', () => {
          sampler.slices = splitSliceAt(sampler.slices, sec, dur, {
            samples: entry.buffer.getChannelData(0), sampleRate: entry.buffer.sampleRate,
            zeroCross: sampler.zeroCross !== false
          });
        });
        renderStudio();
      };

      canvas.oncontextmenu = (e) => {
        e.preventDefault();
        const sec = xToSec(e.clientX);
        if (slices.length <= 1) return;
        let best = -1, bestDist = Infinity;
        for (let i = 1; i < slices.length; i++) {
          const d = Math.abs(slices[i].start - sec);
          if (d < bestDist) { bestDist = d; best = i; }
        }
        if (best > 0) {
          mutate('合并采样切片', () => {
            slices[best - 1].end = slices[best].end;
            sampler.slices.splice(best, 1);
          });
          renderStudio();
        }
      };

      canvas.onwheel = (e) => {
        if (zoom <= 1) return;
        e.preventDefault();
        scrollRatio = clamp(scrollRatio + (e.deltaX + e.deltaY) * 0.0008, 0, 1);
        drawWaveform();
      };
    }

    // 16 打击垫：点击试听 + 拖拽互换槽位！（所有槽均可移动！）
    let dragPadIdx = -1;
    container.querySelectorAll('.smp-pad[data-smp-pad]').forEach((padEl) => {
      const idx = Number(padEl.dataset.smpPad);
      padEl.onclick = () => {
        if (!slices[idx]) return;
        selectedSliceIdx = idx;
        previewSlice(slices[idx]);
        renderStudio();
      };
      padEl.ondragstart = (e) => {
        if (!slices[idx]) { e.preventDefault(); return; }
        dragPadIdx = idx;
        padEl.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
      };
      padEl.ondragend = () => {
        padEl.classList.remove('is-dragging');
        container.querySelectorAll('.smp-pad.drop-target').forEach((el) => el.classList.remove('drop-target'));
      };
      padEl.ondragover = (e) => {
        if (dragPadIdx < 0 || dragPadIdx === idx || !slices[idx]) return;
        e.preventDefault();
        padEl.classList.add('drop-target');
      };
      padEl.ondragleave = () => padEl.classList.remove('drop-target');
      padEl.ondrop = (e) => {
        e.preventDefault();
        padEl.classList.remove('drop-target');
        if (dragPadIdx < 0 || dragPadIdx === idx || !slices[idx] || !sampler) return;
        mutate(`调换采样垫 S${dragPadIdx + 1} ⇄ S${idx + 1}`, () => {
          const tmp = sampler.slices[dragPadIdx];
          sampler.slices[dragPadIdx] = sampler.slices[idx];
          sampler.slices[idx] = tmp;
        });
        selectedSliceIdx = idx;
        dragPadIdx = -1;
        renderStudio();
      };
    });

    // 单片精调横拉条（增益 / 音高 / 声像 / 滤波 / 淡入 / 淡出）
    const beforeMutate = () => clone(project);
    let snapBefore = null;
    if (activeSlice) {
      bindHorizontalBar(container.querySelector('#smp-bar-gain'), {
        min: 0, max: 1.5, value: activeSlice.gain ?? 1, defaultVal: 1,
        format: (v) => `${Math.round(v * 100)}%`,
        onInput: (v) => {
          if (!snapBefore) snapBefore = beforeMutate();
          activeSlice.gain = +v.toFixed(3);
          const padBar = container.querySelector(`.smp-pad[data-smp-pad="${selectedSliceIdx}"] .smp-pad-bar i`);
          if (padBar) padBar.style.width = `${Math.round(clamp(v / 1.5, 0, 1) * 100)}%`;
        },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节切片增益'); snapBefore = null; } }
      });
      bindHorizontalBar(container.querySelector('#smp-bar-pitch'), {
        min: -24, max: 24, value: activeSlice.pitch ?? 0, defaultVal: 0,
        format: (v) => `${Math.round(v) > 0 ? '+' : ''}${Math.round(v)} st`,
        onInput: (v) => { if (!snapBefore) snapBefore = beforeMutate(); activeSlice.pitch = Math.round(v); },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节切片音高'); snapBefore = null; } previewSlice(activeSlice); }
      });
      bindHorizontalBar(container.querySelector('#smp-bar-pan'), {
        min: -1, max: 1, value: activeSlice.pan ?? 0, defaultVal: 0,
        format: (v) => Math.abs(v) < 0.04 ? 'C' : (v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`),
        onInput: (v) => { if (!snapBefore) snapBefore = beforeMutate(); activeSlice.pan = Math.abs(v) < 0.04 ? 0 : +v.toFixed(2); },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节切片声像'); snapBefore = null; } }
      });
    }
    if (sampler) {
      bindHorizontalBar(container.querySelector('#smp-bar-cutoff'), {
        min: 200, max: 18000, value: sampler.filterCutoff ?? 18000, defaultVal: 18000,
        format: (v) => v >= 1000 ? `${(v / 1000).toFixed(1)}kHz` : `${Math.round(v)}Hz`,
        onInput: (v) => { if (!snapBefore) snapBefore = beforeMutate(); sampler.filterCutoff = Math.round(v); },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节采样低通滤波'); snapBefore = null; } }
      });
      bindHorizontalBar(container.querySelector('#smp-bar-fadein'), {
        min: 0, max: 0.12, value: sampler.fadeIn ?? 0.003, defaultVal: 0.003,
        format: (v) => `${Math.round(v * 1000)}ms`,
        onInput: (v) => { if (!snapBefore) snapBefore = beforeMutate(); sampler.fadeIn = +v.toFixed(4); drawWaveform(); },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节采样淡入'); snapBefore = null; } }
      });
      bindHorizontalBar(container.querySelector('#smp-bar-fadeout'), {
        min: 0, max: 0.2, value: sampler.fadeOut ?? 0.006, defaultVal: 0.006,
        format: (v) => `${Math.round(v * 1000)}ms`,
        onInput: (v) => { if (!snapBefore) snapBefore = beforeMutate(); sampler.fadeOut = +v.toFixed(4); drawWaveform(); },
        onCommit: () => { if (snapBefore) { markChanged(snapBefore, '调节采样淡出'); snapBefore = null; } }
      });
    }

    const revBtn = container.querySelector('#smp-slice-rev');
    if (revBtn && activeSlice) revBtn.onclick = () => {
      mutate('切换切片倒放', () => { activeSlice.reverse = !activeSlice.reverse; });
      previewSlice(activeSlice);
      renderStudio();
    };
    const chokeBtn = container.querySelector('#smp-slice-choke');
    if (chokeBtn && activeSlice) chokeBtn.onclick = () => {
      mutate('切换切片切断组', () => { activeSlice.choke = activeSlice.choke === 'cut' ? null : 'cut'; });
      renderStudio();
    };
    const playBtn = container.querySelector('#smp-slice-play');
    if (playBtn) playBtn.onclick = () => previewSlice(activeSlice);

    // 电音随机切片引擎
    container.querySelectorAll('[data-edm-style]').forEach((btn) => {
      btn.onclick = () => { edmStyle = btn.dataset.edmStyle; renderStudio(); };
    });
    container.querySelectorAll('[data-edm-bars]').forEach((btn) => {
      btn.onclick = () => { edmBars = Number(btn.dataset.edmBars); renderStudio(); };
    });
    bindHorizontalBar(container.querySelector('#smp-bar-glitch'), {
      min: 0, max: 1, value: edmGlitch, defaultVal: 0.36,
      format: (v) => `${Math.round(v * 100)}%`,
      onInput: (v) => { edmGlitch = +v.toFixed(2); },
      onCommit: () => {}
    });
    const diceBtn = container.querySelector('#smp-edm-dice');
    if (diceBtn) diceBtn.onclick = () => {
      edmSeed = ((edmSeed * 1664525 + 1013904223) >>> 0) % 9999 + 1;
      saveUi();
      applyEdmGeneration();
      renderStudio();
    };
    const genBtn = container.querySelector('#smp-edm-generate');
    if (genBtn) genBtn.onclick = () => { saveUi(); applyEdmGeneration(); };
  };

  // 如果采样轨已有 sampleId 但尚未解码，异步加载完后自动刷新波形
  if (samplerTrack?.sampler?.sampleId && !getEntry() && ensureSampleBuffer) {
    ensureSampleBuffer(samplerTrack.sampler.sampleId).then((loaded) => {
      if (loaded?.buffer) {
        audio.registerSampleBuffer(samplerTrack.sampler.sampleId, loaded);
        drawWaveform();
      }
    }).catch(() => {});
  }

  renderStudio();
  return () => {
    saveUi();
    disposed = true;
    try { activeAudition?.stop(); } catch {}
  };
}
