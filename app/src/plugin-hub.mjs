// HARMONIA · 第三方插件与歌姬外部接口中心（macOS Audio Unit / VST3 / VOCALOID5 & 6 洛天依 / 扩展插件目录）
// 提供可扩展的统一第三方音频与歌姬插件管理、原生插件窗口宿主持久化与离线渲染回轨能力。

import { createVocalTrack, createAudioTrack, audioClip, uid } from './model.mjs';
import { presetStyleFor } from './vocal/pitch.mjs';
import { recordTakeToClip } from './recording-pro.mjs';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * 打开「第三方插件与歌姬接口中心」模态窗口。
 */
export async function openThirdPartyPluginHub({
  openModal,
  bridge,
  project,
  state,
  audio,
  mutate,
  clone,
  markChanged,
  chooseClip,
  switchLowerTab,
  encodeAudioBufferToWav,
  toast,
  initialTab = 'all'
}) {
  const dialog = openModal('第三方插件与歌姬接口中心 · AU / CLAP / VST3 / VOCALOID', `
    <div class="plugin-hub" id="plugin-hub">
      <div class="ph-toolbar">
        <div class="ph-tabs" role="tablist">
          <button type="button" class="ph-tab ${initialTab === 'all' ? 'active' : ''}" data-ph-tab="all">全部</button>
          <button type="button" class="ph-tab ${initialTab === 'clap' ? 'active' : ''}" data-ph-tab="clap">CLAP 原生</button>
          <button type="button" class="ph-tab ${initialTab === 'vocal' ? 'active' : ''}" data-ph-tab="vocal">歌姬 / VOCALOID</button>
          <button type="button" class="ph-tab ${initialTab === 'instrument' ? 'active' : ''}" data-ph-tab="instrument">乐器插件</button>
          <button type="button" class="ph-tab ${initialTab === 'effect' ? 'active' : ''}" data-ph-tab="effect">效果插件</button>
          <button type="button" class="ph-tab ${initialTab === 'vst3' ? 'active' : ''}" data-ph-tab="vst3">VST3 目录</button>
        </div>
        <div class="ph-tools">
          <input type="search" id="ph-search" class="ph-search" placeholder="搜索插件或声库（如 洛天依 / FabFilter / Serum）…" spellcheck="false">
          <button type="button" class="small-btn" id="ph-add-dir" title="添加自定义第三方插件或声库扫描目录">+ 添加目录</button>
          <button type="button" class="small-btn" id="ph-rescan" title="重新扫描系统已安装的第三方 AU / VST3 与 VOCALOID 声库">重新扫描</button>
        </div>
      </div>
      <div class="ph-summary" id="ph-summary">正在扫描本机已安装的第三方插件与声库…</div>
      <div class="ph-list" id="ph-list"><div class="ph-loading">扫描中…</div></div>
    </div>
  `, '<button id="ph-close">关闭</button>');
  dialog.classList.add('plugin-hub-dialog');
  dialog.querySelector('#ph-close').onclick = () => dialog.close();

  let activeTab = initialTab || 'all';
  let query = '';
  let scanData = state.cachedPluginScan || null;

  const currentTrack = () => project.tracks.find((t) => t.id === state.trackId) || project.tracks[0];
  const currentPattern = () => {
    const t = currentTrack();
    return t?.patterns?.find((p) => p.id === state.patternId) || t?.patterns?.[0] || null;
  };

  const getTrackAuState = (track, pluginId) => {
    const list = Array.isArray(track?.auPlugins) ? track.auPlugins : [];
    return list.find((p) => p.id === pluginId)?.stateBase64 || '';
  };

  const saveTrackAuState = (track, plugin, stateBase64) => {
    if (!track) return;
    mutate(`保存第三方插件状态：${plugin.name}`, () => {
      if (!Array.isArray(track.auPlugins)) track.auPlugins = [];
      const existing = track.auPlugins.find((p) => p.id === plugin.id);
      if (existing) {
        existing.stateBase64 = stateBase64;
        existing.updatedAt = Date.now();
      } else {
        track.auPlugins.push({
          id: plugin.id,
          name: plugin.name,
          manufacturer: plugin.manufacturer,
          type: plugin.type,
          subtype: plugin.subtype,
          mfrCode: plugin.mfrCode,
          category: plugin.category,
          stateBase64,
          updatedAt: Date.now()
        });
      }
    });
  };

  const bindVocaloidSinger = (vb) => {
    let t = currentTrack();
    if (!t || t.kind !== 'vocal') {
      mutate(`新建洛天依歌姬轨：${vb.name}`, () => {
        const notes = [
          { id: uid(), start: 0, pitch: 69, duration: 0.75, velocity: 0.86, lyric: '星' },
          { id: uid(), start: 0.75, pitch: 71, duration: 0.75, velocity: 0.86, lyric: '光' },
          { id: uid(), start: 1.5, pitch: 72, duration: 1.0, velocity: 0.90, lyric: '闪' },
          { id: uid(), start: 2.5, pitch: 76, duration: 1.25, velocity: 0.92, lyric: '耀' }
        ];
        t = createVocalTrack(vb.name, Math.max(8, project.bars * 4), notes);
        t.vocal = {
          engine: 'vocaloid',
          singerId: vb.id,
          compID: vb.compID,
          fileStem: vb.fileStem,
          singerName: vb.name,
          langID: vb.langID ?? 4,
          language: vb.language || 'zh',
          style: presetStyleFor('ballad')
        };
        project.tracks.push(t);
        chooseClip(t.id, t.clips[0].id);
      });
    } else {
      mutate(`切换歌姬：${vb.name}`, () => {
        t.vocal = {
          ...(t.vocal || {}),
          engine: 'vocaloid',
          singerId: vb.id,
          compID: vb.compID,
          fileStem: vb.fileStem,
          singerName: vb.name,
          langID: vb.langID ?? 4,
          language: vb.language || 'zh'
        };
      });
    }
    dialog.close();
    switchLowerTab?.('vocal');
    toast(`已载入本机 VOCALOID 声库：${vb.name} · 可直接发送 VOCALOID6 渲染并同步真声回轨`);
  };

  const handleOpenAuUi = async (plugin) => {
    if (!bridge?.pluginOpenUi) {
      toast('打开第三方原生插件窗口需要在 Harmonia 桌面应用内运行。', 'warn');
      return;
    }
    const t = currentTrack();
    const prevState = getTrackAuState(t, plugin.id);
    toast(`正在启动 ${plugin.name} 原生 ${plugin.format === 'CLAP' ? 'CLAP' : 'Audio Unit'} 窗口…`);
    try {
      const res = await bridge.pluginOpenUi({
        format: plugin.format || 'AU',
        path: plugin.path || '',
        clapId: plugin.clapId || '',
        type: plugin.type,
        subtype: plugin.subtype,
        mfrCode: plugin.mfrCode,
        stateBase64: prevState,
        title: `HARMONIA · ${plugin.name} (${plugin.manufacturer || plugin.format || 'AU'})`
      });
      if (!res?.ok) {
        toast(`打开 ${plugin.name} 失败：${res?.error || '插件不可用'}`, 'warn');
        return;
      }
      if (res.stateBase64) {
        saveTrackAuState(t, plugin, res.stateBase64);
        toast(`已保存 ${plugin.name} 预设状态至轨道「${t?.name || ''}」`);
        paint();
      }
    } catch (err) {
      toast(`打开 ${plugin.name} 异常：${err?.message || err}`, 'warn');
    }
  };

  const handleRenderAuInstrument = async (plugin) => {
    if (!bridge?.pluginRenderInst) {
      toast('AU 离线渲染需要在 Harmonia 桌面应用内运行。', 'warn');
      return;
    }
    const t = currentTrack();
    const p = currentPattern();
    if (!t || !p || !p.notes?.length) {
      toast('当前轨道没有音符，先在钢琴窗写几个音符再通过第三方 AU 乐器渲染。', 'warn');
      return;
    }
    const spb = 60 / Math.max(30, project.bpm || 120);
    const notes = p.notes.map((n) => ({
      start: n.start,
      duration: Math.max(0.05, n.duration),
      startSec: Number((n.start * spb).toFixed(4)),
      durationSec: Number(Math.max(0.05, n.duration * spb).toFixed(4)),
      pitch: n.pitch,
      velocity: n.velocity ?? 0.8
    }));
    const durSec = Math.max(1.5, Math.min(120, (p.length || 16) * spb));
    toast(`正在用第三方插件 ${plugin.name} 渲染 ${notes.length} 个音符…`);
    try {
      const res = await bridge.pluginRenderInst({
        format: plugin.format || 'AU',
        path: plugin.path || '',
        clapId: plugin.clapId || '',
        type: plugin.type,
        subtype: plugin.subtype,
        mfrCode: plugin.mfrCode,
        stateBase64: getTrackAuState(t, plugin.id),
        spec: { bpm: project.bpm || 120, sampleRate: 44100, durationSec: durSec, durationSeconds: durSec, notes }
      });
      if (!res?.ok || !res.wavBytes?.length) {
        toast(`渲染失败：${res?.error || '插件未返回音频'}`, 'warn');
        return;
      }
      if ((res.peak || 0) < 1e-5) {
        toast(`${plugin.name} 渲染完成但输出静音：请先点「打开界面」选择音色/工程后再试。`, 'warn');
        return;
      }
      const stored = await bridge.storeAudio({ name: `${plugin.name}-${t.name}.wav`, bytes: res.wavBytes });
      if (!stored?.ok) throw new Error(stored?.error || '保存渲染音频失败');
      const clipBeats = Math.max(0.5, Math.min(project.bars * 4, durSec / spb));
      mutate(`AU 乐器渲染：${plugin.name}`, () => {
        const audioTrack = createAudioTrack(`${t.name} · ${plugin.name}`, Math.max(16, project.bars * 4));
        const clip = audioClip({ assetId: stored.asset.assetId, start: 0, length: clipBeats, name: `${plugin.name}.wav` });
        clip.takes = [{ id: 'take-1', name: 'Take 1', assetId: stored.asset.assetId, fileName: clip.name, duration: durSec, sourceOffset: 0 }];
        clip.activeTakeId = 'take-1';
        audioTrack.clips.push(clip);
        project.tracks.push(audioTrack);
        chooseClip(audioTrack.id, clip.id);
      });
      audio.setProject(project);
      toast(`✨ 已通过 ${plugin.name} 渲染出真实音轨（峰值 ${(res.peak * 100).toFixed(0)}%）！`);
      dialog.close();
    } catch (err) {
      toast(`AU 渲染异常：${err?.message || err}`, 'warn');
    }
  };

  const handleRenderAuEffect = async (plugin) => {
    if (!bridge?.pluginRenderFx) {
      toast('AU 效果渲染需要在 Harmonia 桌面应用内运行。', 'warn');
      return;
    }
    const t = currentTrack();
    const clip = t?.kind === 'audio' ? (t.clips.find((c) => c.id === state.clipId) || t.clips[0]) : null;
    if (!clip?.assetId) {
      toast('请先选中一条带有音频片段的「音频轨」，再点击应用第三方 AU 效果渲染为新 Take。', 'warn');
      return;
    }
    toast(`正在通过 ${plugin.name} 处理音频片段…`);
    try {
      const ctx = await audio.ensure();
      let entry = audio.audioLibrary.buffers.get(clip.assetId);
      if (!entry?.buffer) {
        const resp = await fetch(`museline://audio/${encodeURIComponent(clip.assetId)}`);
        if (!resp.ok) throw new Error('无法读取音频片段原始素材');
        const decoded = await ctx.decodeAudioData(await resp.arrayBuffer());
        entry = { buffer: decoded, duration: decoded.duration };
      }
      const wavIn = encodeAudioBufferToWav(entry.buffer);
      const res = await bridge.pluginRenderFx({
        format: plugin.format || 'AU',
        path: plugin.path || '',
        clapId: plugin.clapId || '',
        type: plugin.type,
        subtype: plugin.subtype,
        mfrCode: plugin.mfrCode,
        stateBase64: getTrackAuState(t, plugin.id),
        wavBytes: wavIn
      });
      if (!res?.ok || !res.wavBytes?.length) throw new Error(res?.error || 'AU 处理失败');
      const stored = await bridge.storeAudio({ name: `${clip.name || '音频'}-${plugin.name}.wav`, bytes: res.wavBytes });
      if (!stored?.ok) throw new Error(stored?.error || '保存处理后音频失败');
      const decodedOut = await ctx.decodeAudioData(res.wavBytes.slice().buffer);
      mutate(`应用第三方 AU 效果：${plugin.name}`, () => {
        recordTakeToClip(clip, {
          assetId: stored.asset.assetId,
          name: `${plugin.name} 处理`,
          duration: decodedOut.duration,
          sourceOffset: clip.sourceOffset || 0
        });
      });
      audio.setProject(project);
      toast(`✨ 已通过 ${plugin.name} 处理并保存为新 Take（可在检查器与原声自由 A/B 切换）`);
      dialog.close();
    } catch (err) {
      toast(`AU 效果处理失败：${err?.message || err}`, 'warn');
    }
  };

  const paint = () => {
    const sumEl = dialog.querySelector('#ph-summary');
    const listEl = dialog.querySelector('#ph-list');
    if (!sumEl || !listEl) return;
    if (!scanData) {
      sumEl.textContent = bridge?.pluginScan ? '正在扫描…' : '第三方原生插件宿主仅在桌面端 Harmonia 中可用。';
      listEl.innerHTML = '<div class="ph-empty">暂无扫描数据</div>';
      return;
    }

    const aus = scanData.audioUnits || [];
    const claps = scanData.clapPlugins || [];
    const vst3s = scanData.vst3Plugins || [];
    const vbanks = scanData.vocaloidBanks || [];
    const allHosted = [...claps, ...aus];
    const q = query.trim().toLowerCase();
    const t = currentTrack();

    const hostLabel = scanData.auHostAvailable && scanData.clapHostAvailable
      ? '原生 AU + CLAP 双宿主已就绪'
      : (scanData.clapHostAvailable ? '跨平台 CLAP 原生宿主已就绪' : (scanData.auHostAvailable ? 'macOS AU 原生宿主已就绪' : '插件目录模式'));
    sumEl.innerHTML = `<span class="ph-dot ${(scanData.auHostAvailable || scanData.clapHostAvailable) ? 'ok' : ''}"></span>
      <b>${hostLabel}</b>
      <span>· ${claps.length} 个 CLAP 原生</span>
      <span>· ${aus.length} 个 AU</span>
      <span>· ${vbanks.length} 个 VOCALOID 声库</span>
      <span>· ${vst3s.length} 个 VST3 目录</span>
      ${scanData.customDirs?.length ? `<span>· ${scanData.customDirs.length} 个自定义扩展目录</span>` : ''}`;

    const rows = [];

    // 1. VOCALOID Voicebanks (洛天依 婉 / 凝 / 萌 等)
    if (activeTab === 'all' || activeTab === 'vocal') {
      for (const vb of vbanks) {
        const hay = `${vb.name} ${vb.fileStem} ${vb.compID} vocaloid 洛天依`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        rows.push(`<div class="ph-row is-vocaloid">
          <div class="ph-meta">
            <div class="ph-name"><b>${esc(vb.name)}</b><span class="ph-badge v5">VOCALOID5 声库</span><span class="ph-badge dim">${vb.sizeMB ? (vb.sizeMB / 1024).toFixed(1) + ' GB' : '本机已安装'}</span></div>
            <small>${esc(vb.voiceType)} · compID: <code>${esc(vb.compID)}</code> · 支持一键编译 .vpr 发往 VOCALOID6 渲染并自动同步真声回轨</small>
          </div>
          <div class="ph-actions">
            <button type="button" class="small-btn primary" data-ph-use-vb="${esc(vb.compID)}">在歌姬舞台启用</button>
          </div>
        </div>`);
      }
    }

    // 1.5 Native CLAP Plugins (macOS & Windows cross-platform C++ host)
    if (activeTab === 'all' || activeTab === 'clap' || activeTab === 'instrument' || activeTab === 'effect') {
      for (const p of claps) {
        if (activeTab === 'instrument' && p.category !== 'instrument') continue;
        if (activeTab === 'effect' && p.category !== 'effect') continue;
        const hay = `${p.name} ${p.manufacturer} ${p.id} ${p.category} clap`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const saved = Boolean(getTrackAuState(t, p.id));
        const catBadge = p.category === 'instrument' ? '<span class="ph-badge inst">CLAP 乐器</span>' : '<span class="ph-badge fx">CLAP 效果</span>';
        rows.push(`<div class="ph-row is-clap ${saved ? 'has-state' : ''}">
          <div class="ph-meta">
            <div class="ph-name"><b>${esc(p.name)}</b>${catBadge}<span class="ph-badge third">原生 CLAP</span>${saved ? '<span class="ph-badge saved">已存预设</span>' : ''}</div>
            <small>${esc(p.manufacturer || 'CLAP')} · <code>${esc(p.clapId)}</code>${p.version ? ` · v${esc(p.version)}` : ''}</small>
          </div>
          <div class="ph-actions">
            <button type="button" class="small-btn" data-ph-open-au="${esc(p.id)}">打开界面</button>
            ${p.category === 'instrument' ? `<button type="button" class="small-btn primary" data-ph-render-inst="${esc(p.id)}" title="通过原生 CLAP 合成器渲染当前轨音符为真实音频轨">渲染本轨</button>` : ''}
            ${p.category === 'effect' ? `<button type="button" class="small-btn primary" data-ph-render-fx="${esc(p.id)}" title="通过原生 CLAP 效果器处理当前音频轨并存为新 Take">处理音频轨</button>` : ''}
          </div>
        </div>`);
      }
    }

    // 2. Audio Unit Plugins (third-party prioritized over Apple built-ins)
    if (activeTab !== 'vst3' && activeTab !== 'clap') {
      for (const p of aus) {
        if (activeTab === 'vocal' && p.category !== 'vocal') continue;
        if (activeTab === 'instrument' && p.category !== 'instrument') continue;
        if (activeTab === 'effect' && p.category !== 'effect') continue;
        const hay = `${p.name} ${p.manufacturer} ${p.id} ${p.category} au`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const saved = Boolean(getTrackAuState(t, p.id));
        const catBadge = p.category === 'vocal' ? '<span class="ph-badge vocal">歌姬插件</span>'
          : p.category === 'instrument' ? '<span class="ph-badge inst">AU 乐器</span>'
          : '<span class="ph-badge fx">AU 效果</span>';
        rows.push(`<div class="ph-row ${p.isApple ? 'is-apple' : ''} ${saved ? 'has-state' : ''}">
          <div class="ph-meta">
            <div class="ph-name"><b>${esc(p.name)}</b>${catBadge}${p.isApple ? '<span class="ph-badge dim">系统</span>' : '<span class="ph-badge third">第三方</span>'}${saved ? '<span class="ph-badge saved">已存预设</span>' : ''}</div>
            <small>${esc(p.manufacturer)} · <code>${esc(p.id)}</code>${p.version ? ` · v${esc(p.version)}` : ''}</small>
          </div>
          <div class="ph-actions">
            <button type="button" class="small-btn" data-ph-open-au="${esc(p.id)}">打开界面</button>
            ${p.category === 'instrument' ? `<button type="button" class="small-btn primary" data-ph-render-inst="${esc(p.id)}" title="将当前轨音符通过此 AU 乐器离线渲染为真实音频轨">渲染本轨</button>` : ''}
            ${p.category === 'effect' ? `<button type="button" class="small-btn primary" data-ph-render-fx="${esc(p.id)}" title="将当前音频轨片段通过此 AU 效果渲染为新 Take">处理音频轨</button>` : ''}
          </div>
        </div>`);
      }
    }

    // 3. VST3 Bundles
    if (activeTab === 'vst3' || (activeTab === 'all' && q)) {
      for (const v of vst3s) {
        const hay = `${v.name} ${v.path} vst3`.toLowerCase();
        if (q && !hay.includes(q)) continue;
        const matchingAu = aus.find((a) => a.name.toLowerCase().includes(v.name.toLowerCase().slice(0, 6)) || v.name.toLowerCase().includes(a.name.toLowerCase().slice(0, 6)));
        rows.push(`<div class="ph-row is-vst3">
          <div class="ph-meta">
            <div class="ph-name"><b>${esc(v.name)}</b><span class="ph-badge vst3">VST3</span>${matchingAu ? `<span class="ph-badge saved">已配对原生 AU：${esc(matchingAu.name)}</span>` : ''}</div>
            <small>${esc(v.path)}</small>
          </div>
          <div class="ph-actions">
            ${matchingAu ? `<button type="button" class="small-btn primary" data-ph-open-au="${esc(matchingAu.id)}">通过 AU 宿主启动</button>` : '<span class="ph-hint-chip">已登记索引</span>'}
          </div>
        </div>`);
      }
    }

    listEl.innerHTML = rows.length ? rows.join('') : '<div class="ph-empty">当前筛选下没有匹配的插件，可点上方「+ 添加目录」或「重新扫描」扩展第三方插件。</div>';

    listEl.querySelectorAll('[data-ph-use-vb]').forEach((btn) => {
      btn.onclick = () => {
        const vb = vbanks.find((x) => x.compID === btn.dataset.phUseVb);
        if (vb) bindVocaloidSinger(vb);
      };
    });
    listEl.querySelectorAll('[data-ph-open-au]').forEach((btn) => {
      btn.onclick = () => {
        const p = allHosted.find((x) => x.id === btn.dataset.phOpenAu);
        if (p) handleOpenAuUi(p);
      };
    });
    listEl.querySelectorAll('[data-ph-render-inst]').forEach((btn) => {
      btn.onclick = () => {
        const p = allHosted.find((x) => x.id === btn.dataset.phRenderInst);
        if (p) handleRenderAuInstrument(p);
      };
    });
    listEl.querySelectorAll('[data-ph-render-fx]').forEach((btn) => {
      btn.onclick = () => {
        const p = allHosted.find((x) => x.id === btn.dataset.phRenderFx);
        if (p) handleRenderAuEffect(p);
      };
    });
  };

  const doScan = async () => {
    if (!bridge?.pluginScan) { paint(); return; }
    const res = await bridge.pluginScan().catch(() => null);
    if (res?.ok) {
      scanData = res;
      state.cachedPluginScan = res;
    }
    paint();
  };

  dialog.querySelectorAll('[data-ph-tab]').forEach((btn) => {
    btn.onclick = () => {
      activeTab = btn.dataset.phTab;
      dialog.querySelectorAll('[data-ph-tab]').forEach((b) => b.classList.toggle('active', b.dataset.phTab === activeTab));
      paint();
    };
  });
  dialog.querySelector('#ph-search').oninput = (e) => { query = e.target.value; paint(); };
  dialog.querySelector('#ph-rescan').onclick = () => { toast('正在重新扫描第三方插件与 VOCALOID 声库…'); doScan(); };
  dialog.querySelector('#ph-add-dir').onclick = async () => {
    if (!bridge?.pluginAddDir) return;
    const res = await bridge.pluginAddDir();
    if (res?.ok && !res.canceled) {
      scanData = res;
      state.cachedPluginScan = res;
      toast('已添加自定义第三方插件目录并完成扫描');
      paint();
    }
  };

  paint();
  if (!scanData) doScan();
  return dialog;
}
