// HARMONIA · 歌姬舞台 (Vocal Studio) — 极简、高自动化、创新交互的虚拟歌姬工作站
// 1. 多歌姬全明星画廊：统一整合本机重音 Teto、Chiaki AI、中文/英文/日文开源声库与 4 位开箱即唱原创歌姬（零路径/别名噪音）。
// 2. 14 款大师级调音风格磁贴墙：自带实时音高轮廓曲线 SVG，一键切换全套声学调教。
// 3. 创新「声线情绪 XY 调音盘」：直观拖拽柔和↔张力 × 清澈↔气声，彻底告别晦涩参数表。
// 4. 高自动化魔术工具：智能中/日/英免空格自动分词填词 + 一键大师调校 + 一键智能和声叠轨 + 流式歌词音符胶囊。

import {
  VOCAL_STYLE_PRESETS,
  VOCAL_STYLE_CATEGORIES,
  presetStyleFor,
  normalizeVocalStyle,
  tokenizeSmartLyrics
} from './vocal/pitch.mjs';
import {
  BUILTIN_SINGERS,
  getBuiltinSinger,
  renderBuiltinSingerPhrase,
  buildHarmonyNotes,
  singerPixelAvatarSvg
} from './vocal/builtin-singers.mjs';
import { noteName, clamp, uid, createVocalTrack } from './model.mjs';
import { isInScale, nearestScalePitch } from './scales.mjs';
import { presetBands } from './eq.mjs';
import { normalizePostFx, applyPostFxScene } from './post-fx.mjs';
import { buildVocaloidVpr } from './vocal/vpr.mjs';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 把扫描出的本地 VOCALOID / UTAU / DiffSinger 声库列表洗净为优雅、去重、无内部噪音的歌姬名片 */
export function normalizeDiscoveredSingers(rawBanks = [], vocaloidBanks = []) {
  const bestByKey = new Map();
  for (const vb of vocaloidBanks || []) {
    if (!vb || !vb.compID) continue;
    const key = `vocaloid:${vb.compID}`;
    const priority = /wan|婉/i.test(vb.name || vb.fileStem || '') ? 118
      : /ning|凝/i.test(vb.name || vb.fileStem || '') ? 116
      : /meng|萌/i.test(vb.name || vb.fileStem || '') ? 114
      : 110;
    bestByKey.set(key, {
      id: key,
      compID: vb.compID,
      fileStem: vb.fileStem || vb.name,
      name: vb.name || 'VOCALOID 声库',
      engine: 'vocaloid',
      path: vb.path || '',
      aliases: 9999,
      language: vb.language || 'zh',
      langID: vb.langID ?? 4,
      langs: vb.language === 'zh' ? ['中', 'V5'] : ['日', 'V5'],
      voiceType: vb.voiceType || 'VOCALOID5 声库',
      tagline: `本机 VOCALOID 真声库${vb.sizeMB ? ` · ${(vb.sizeMB / 1024).toFixed(1)} GB` : ''}`,
      accent: vb.accent || '#66ccff',
      priority,
      isLocal: true,
      isVocaloid: true
    });
  }
  for (const bank of rawBanks || []) {
    if (!bank || !bank.path) continue;
    const raw = `${bank.name || ''} ${bank.folder || ''} ${bank.path || ''}`;
    const isExtra = /エクストラ|extra/i.test(raw);
    if (isExtra && (bank.aliases || 0) < 80) continue;

    let key = bank.path;
    let displayName = bank.name || bank.folder || '本地歌姬';
    let voiceType = bank.engine === 'diffsinger' ? 'AI 神经歌声' : '原生采样歌姬';
    let language = 'ja';
    let langs = ['日', '跨语种'];
    let tagline = '本机真实声库 · 一键切换';
    let accent = '#f5b84b';
    let priority = 50;

    if (/teto|テト|重音/i.test(raw)) {
      key = 'local:teto';
      displayName = '重音 Teto';
      voiceType = '标志性燃系女声';
      language = 'ja';
      langs = ['日', '中', '英'];
      tagline = '经典双马尾传奇声线 · 跨语种增强';
      accent = '#ff5e7d';
      priority = 100;
    } else if (/chiaki|千秋/i.test(raw)) {
      key = 'local:chiaki';
      displayName = '千秋 Chiaki';
      voiceType = 'DiffSinger AI 歌姬';
      language = 'ja';
      langs = ['日', 'AI'];
      tagline = '深度神经网络真人质感歌声';
      accent = '#68b5ff';
      priority = 95;
    } else if (/kumi|hitsuboku|久美|chn|chinese/i.test(raw)) {
      key = 'local:kumi-zh';
      displayName = '笔墨久美 Kumi';
      voiceType = '中文甜美声库';
      language = 'zh';
      langs = ['中', '多音高'];
      tagline = '原生中文咬字 · 国风与流行佳选';
      accent = '#f7a959';
      priority = 90;
    } else if (/matteo/i.test(raw)) {
      key = 'local:matteo';
      displayName = 'Matteo';
      voiceType = '英文磁性男声';
      language = 'en';
      langs = ['英', '多语'];
      tagline = '欧系通透男声 · 流行 / R&B / 摇滚';
      accent = '#6dc8ff';
      priority = 85;
    } else if (/minato/i.test(raw)) {
      key = 'local:minato';
      displayName = 'Minato';
      voiceType = '清爽日系声库';
      language = 'ja';
      langs = ['日', '清澈'];
      tagline = '少年感透明日系声线';
      accent = '#4be3d6';
      priority = 80;
    } else if (/ponbo/i.test(raw)) {
      key = 'local:ponbo';
      displayName = 'Ponbo';
      voiceType = '柔和治愈声库';
      language = 'ja';
      langs = ['日', '治愈'];
      tagline = '温暖细腻 · 抒情与慢歌首选';
      accent = '#b78cff';
      priority = 75;
    } else {
      // 通用本地导入声库：清洗目录前缀，绝不暴露路径与别名数
      displayName = String(bank.name || bank.folder || '本地声库').replace(/[_-]+/g, ' ').trim().slice(0, 22);
      key = `local:${displayName.toLowerCase()}:${bank.engine || 'utau'}`;
    }

    const candidate = {
      id: key,
      name: displayName,
      engine: bank.engine === 'diffsinger' ? 'diffsinger' : 'utau',
      path: bank.path,
      aliases: bank.aliases || 0,
      language,
      langs,
      voiceType,
      tagline,
      accent,
      priority,
      isLocal: true
    };
    const prev = bestByKey.get(key);
    if (!prev || candidate.aliases > prev.aliases) {
      bestByKey.set(key, candidate);
    }
  }
  const locals = [...bestByKey.values()].sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name, 'zh-Hans-CN'));
  const builtins = BUILTIN_SINGERS.map((s) => ({ ...s, isLocal: false }));
  return [...locals, ...builtins];
}

/** 为每种调音风格生成直观的音高轮廓曲线 SVG（一眼看出滑音/过冲/颤音/转音/电音阶梯形态） */
export function styleContourSvg(preset) {
  const accent = preset.accent || '#5fd4ff';
  let d = '';
  if (preset.hardTune) {
    // 阶梯机械锁音曲线
    d = 'M 2 21 L 14 21 L 14 10 L 34 10 L 34 16 L 54 16 L 54 8 L 70 8';
  } else if (preset.melisma === 'rnb') {
    // R&B 优雅三连转音波纹
    d = 'M 2 22 C 8 22, 10 11, 18 11 L 34 11 C 39 11, 41 5, 45 8 C 49 11, 51 15, 55 11 C 60 8, 64 16, 70 19';
  } else if (preset.melisma === 'guofeng') {
    // 国风戏腔上挑拖腔
    d = 'M 2 23 C 10 23, 12 9, 20 11 C 28 13, 34 11, 40 7 C 46 4, 52 13, 58 10 C 63 8, 66 6, 70 5';
  } else {
    const scoopDrop = Math.min(12, Math.abs(preset.scoopSemis || 0) * 4.5);
    const overshootLift = Math.min(6, (preset.overshoot || 0) * 14);
    const vibAmp = Math.min(5.5, (preset.vibratoDepth || 0) * 12);
    const fallDrop = clamp(-(preset.fallSemis || 0) * 8, -4, 7);
    const startY = 12 + scoopDrop;
    const peakY = 12 - overshootLift;
    const pts = [];
    for (let i = 0; i <= 28; i += 1) {
      const u = i / 28;
      const x = 2 + u * 66;
      let y = 12;
      if (u < 0.22) {
        const t = u / 0.22;
        y = startY + (peakY - startY) * (1 - Math.pow(1 - t, 2.2));
      } else if (u < 0.34) {
        const t = (u - 0.22) / 0.12;
        y = peakY + (12 - peakY) * t;
      } else if (u < 0.84) {
        const t = (u - 0.34) / 0.50;
        const cycles = Math.max(1.5, (preset.vibratoRate || 5) * 0.45);
        y = 12 + Math.sin(t * Math.PI * 2 * cycles) * vibAmp * Math.min(1, t * 2);
      } else {
        const t = (u - 0.84) / 0.16;
        y = 12 + fallDrop * t * t;
      }
      pts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${clamp(y, 2.5, 23.5).toFixed(1)}`);
    }
    d = pts.join(' ');
  }
  return `<svg class="vs-style-curve" viewBox="0 0 72 26" preserveAspectRatio="none" aria-hidden="true">
    <line x1="2" y1="12" x2="70" y2="12" stroke="rgba(255,255,255,0.1)" stroke-width="0.9" stroke-dasharray="2 2"/>
    <path d="${d}" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

/** 情绪 XY 盘自然语言氛围描述 */
export function describeVocalMood(energy = 0.5, air = 0.5) {
  if (energy < 0.36 && air > 0.64) return '空灵耳语 · 空气轻柔';
  if (energy > 0.66 && air < 0.36) return '燃系穿透 · 贴脸爆发';
  if (energy > 0.64 && air > 0.62) return '戏剧张力 · 宽广抒情';
  if (energy < 0.38 && air < 0.38) return '清澈纯真 · 干脆贴耳';
  return '均衡自然 · 全能平衡';
}

/**
 * 挂载底部无缝停靠的「歌姬舞台 (Vocal Studio)」工作区。
 * 全程细粒度局部刷新（0 整页重建、0 原生丑控件、高自动化）。
 */
export function mountVocalStudio({
  container,
  track,
  pattern,
  project,
  state,
  icon,
  audio,
  bridge,
  mutate,
  clone,
  markChanged,
  render,
  toast,
  auditionClip,
  loadVoicebankPath,
  chooseVoicebank,
  switchLowerTab,
  chooseClip,
  openPluginHub,
  openPedals
}) {
  if (!container) return () => {};
  const ui = (state && typeof state === 'object') ? (state.vocalUi ||= { activeCat: 'all', lastVprLaunchAt: 0 }) : { activeCat: 'all', lastVprLaunchAt: 0 };
  let disposed = false;
  let activeDragCleanup = null;
  let activeCat = ui.activeCat || 'all';
  let discoveredBanks = Array.isArray(state.cachedVoicebankLibrary) ? state.cachedVoicebankLibrary : [];
  let pluginScan = state.cachedPluginScan || null;
  let diffProbeInfo = state.cachedDiffProbe || null;
  let auditioningSingerId = '';
  let lastVprLaunchAt = ui.lastVprLaunchAt || 0;

  const refreshDiffProbe = async () => {
    if (!bridge?.diffProbe) return;
    try {
      const res = await bridge.diffProbe();
      diffProbeInfo = res?.ok ? res : (res || null);
      if (state) state.cachedDiffProbe = diffProbeInfo;
      paint();
    } catch {}
  };

  const getTrack = () => project.tracks.find((t) => t.id === state.trackId) || track;
  const getPattern = () => {
    const t = getTrack();
    return t?.patterns?.find((p) => p.id === state.patternId) || t?.patterns?.[0] || pattern;
  };

  const inferTrackLanguage = (t, fallbackLang = 'ja') => {
    let hanzi = 0; let kana = 0; let hangul = 0; let cyrillic = 0; let latin = 0;
    for (const pat of t?.patterns || []) {
      for (const n of pat?.notes || []) {
        const ly = String(n?.lyric || '').trim();
        if (!ly || /^(息|br|breath|-|R)$/i.test(ly)) continue;
        if (/[\u3400-\u9fff]/.test(ly)) hanzi += 1;
        if (/[\u3040-\u30ff]/.test(ly)) kana += 1;
        if (/[\uac00-\ud7af]/.test(ly)) hangul += 1;
        if (/[\u0400-\u04ff]/.test(ly)) cyrillic += 1;
        if (/[A-Za-z]/.test(ly)) latin += 1;
      }
    }
    if (kana > 0 && kana >= hanzi) return 'ja';
    if (hanzi > 0) return 'zh';
    if (hangul > 0) return 'ko';
    if (cyrillic > 0) return 'ru';
    if (latin > 0) return t?.vocal?.language || fallbackLang || 'en';
    return t?.vocal?.language || fallbackLang || 'ja';
  };

  const resolveActiveSinger = (t, roster) => {
    const engine = t?.vocal?.engine || 'utau';
    if (engine === 'vocaloid') {
      const compID = t?.vocal?.compID || '';
      const found = roster.find((item) => item.isVocaloid && item.compID === compID) || roster.find((item) => item.isVocaloid);
      if (found) return found;
      return {
        id: `vocaloid:${compID || 'luo'}`, compID, name: t?.vocal?.singerName || '洛天依',
        engine: 'vocaloid', voiceType: 'VOCALOID5 中文声库', langs: ['中', 'V5'], accent: '#66ccff', isLocal: true, isVocaloid: true
      };
    }
    if (engine === 'builtin') {
      const s = getBuiltinSinger(t?.vocal?.singerId || t?.vocal?.builtinSinger || 'harmonia-sora');
      return roster.find((item) => item.id === s.id) || { ...s, isLocal: false };
    }
    if (engine === 'diffsinger') {
      return roster.find((item) => item.engine === 'diffsinger') || {
        id: 'local:diffsinger', name: 'AI 神经歌姬', engine: 'diffsinger', voiceType: 'DiffSinger AI', langs: ['AI'], accent: '#68b5ff'
      };
    }
    const curPath = t?.vocal?.voicebankPath || state.voicebank?.path || '';
    if (curPath) {
      const match = roster.find((item) => item.isLocal && item.path === curPath);
      if (match) return match;
      const rawName = t?.vocal?.singerName || state.voicebank?.name || curPath;
      const cleanName = /teto|テト|重音/i.test(rawName) ? '重音 Teto' : (rawName || '本地歌姬');
      return { id: curPath, name: cleanName, engine: 'utau', voiceType: '已加载歌姬', langs: ['跨语种'], accent: '#ff5e7d', isLocal: true };
    }
    // 尚未加载外部声库时默认高亮首个可用歌姬（优先 Teto 或 Sora）
    return roster[0] || { ...BUILTIN_SINGERS[0], isLocal: false };
  };

  const createDemoVocalTrack = () => {
    let ok = false;
    mutate('新建歌姬主唱轨', () => {
      if (project.bars < 2) project.bars = 2;
      const demoNotes = [
        { id: uid(), start: 0, pitch: 69, duration: 0.75, velocity: 0.84, lyric: 'きら' },
        { id: uid(), start: 0.75, pitch: 71, duration: 0.75, velocity: 0.86, lyric: 'めく' },
        { id: uid(), start: 1.5, pitch: 72, duration: 1.0, velocity: 0.90, lyric: 'そら' },
        { id: uid(), start: 2.5, pitch: 76, duration: 1.25, velocity: 0.92, lyric: 'へ' },
        { id: uid(), start: 4.0, pitch: 74, duration: 0.75, velocity: 0.84, lyric: 'ゆめ' },
        { id: uid(), start: 4.75, pitch: 72, duration: 0.75, velocity: 0.82, lyric: 'をの' },
        { id: uid(), start: 5.5, pitch: 71, duration: 1.0, velocity: 0.86, lyric: 'せて' },
        { id: uid(), start: 6.5, pitch: 69, duration: 1.25, velocity: 0.80, lyric: 'うた' }
      ];
      const vTrack = createVocalTrack('主唱歌姬', Math.max(8, project.bars * 4), demoNotes);
      const useBuiltin = !state.voicebank;
      vTrack.vocal = {
        engine: useBuiltin ? 'builtin' : 'utau',
        singerId: useBuiltin ? 'harmonia-sora' : undefined,
        language: 'ja',
        bankPitch: 57,
        style: presetStyleFor('synthv-ai')
      };
      vTrack.mix = { ...(vTrack.mix || {}), eq: presetBands('vocal'), send: 0.22, compRatio: 3.0, compThreshold: -18 };
      project.tracks.push(vTrack);
      chooseClip(vTrack.id, vTrack.clips[0].id);
      ok = true;
    });
    if (ok) toast('已新建歌姬主唱轨并写入示例旋律 · 点击即可试听');
  };

  const convertCurrentTrackToVocal = () => {
    const t = getTrack();
    if (!t) return;
    let ok = false;
    mutate('转为歌姬声部', () => {
      t.kind = 'vocal';
      delete t.synth;
      delete t.sampler;
      delete t.voice;
      const totalBeats = Math.max(4, project.bars * 4);
      if (!Array.isArray(t.patterns) || !t.patterns.length) {
        t.patterns = [{ id: uid(), name: 'A', length: totalBeats, notes: [] }];
      }
      const validPatIds = new Set(t.patterns.map((p) => p.id));
      if (!Array.isArray(t.clips) || !t.clips.length || t.clips.some((c) => !validPatIds.has(c.patternId))) {
        t.clips = [{ id: uid(), patternId: t.patterns[0].id, start: 0, length: Math.min(t.patterns[0].length || totalBeats, totalBeats) }];
      }
      const useBuiltin = !state.voicebank;
      t.vocal = {
        ...(t.vocal || {}),
        engine: useBuiltin ? 'builtin' : 'utau',
        singerId: useBuiltin ? 'harmonia-sora' : undefined,
        language: t.vocal?.language || 'ja',
        bankPitch: 57,
        style: t.vocal?.style || presetStyleFor('synthv-ai')
      };
      const defaultLyrics = ['あ', 'い', 'う', 'え', 'お', 'か', 'き', 'く'];
      let idx = 0;
      for (const pat of t.patterns || []) {
        for (const n of pat.notes || []) {
          if (!n.lyric) n.lyric = defaultLyrics[idx++ % defaultLyrics.length];
        }
      }
      ok = true;
    });
    if (ok) toast('已将当前声部升级为歌姬主唱轨');
  };

  const auditionSingerQuick = async (singer) => {
    if (auditioningSingerId) return;
    auditioningSingerId = singer.id;
    paint();
    try {
      const ctx = await audio.ensure();
      const sampleNotes = singer.language === 'zh'
        ? [
          { start: 0, duration: 0.36, pitch: 64, velocity: 0.85, lyric: '星' },
          { start: 0.38, duration: 0.36, pitch: 67, velocity: 0.88, lyric: '光' },
          { start: 0.76, duration: 0.36, pitch: 69, velocity: 0.90, lyric: '闪' },
          { start: 1.14, duration: 0.65, pitch: 72, velocity: 0.86, lyric: '耀' }
        ]
        : [
          { start: 0, duration: 0.32, pitch: 64, velocity: 0.84, lyric: 'ら' },
          { start: 0.34, duration: 0.32, pitch: 67, velocity: 0.88, lyric: 'ら' },
          { start: 0.68, duration: 0.32, pitch: 69, velocity: 0.90, lyric: 'ら' },
          { start: 1.02, duration: 0.65, pitch: 72, velocity: 0.86, lyric: 'あ' }
        ];
      const t = getTrack();
      const style = t?.vocal?.style || presetStyleFor(singer.defaultPreset || 'synthv-ai');

      let buffer = null;
      if (singer.engine === 'builtin') {
        const res = renderBuiltinSingerPhrase({
          notes: sampleNotes,
          singerId: singer.id,
          sampleRate: 44100,
          lengthSeconds: 1.95,
          style,
          language: singer.language || 'ja'
        });
        buffer = ctx.createBuffer(1, res.samples.length, 44100);
        buffer.getChannelData(0).set(res.samples);
      } else if (singer.engine === 'utau' && singer.path) {
        // 试听其他 UTAU 歌姬时绝不篡改全局 state.voicebank，避免劫持工程里其他主唱轨
        let auditionBank = state.voicebank?.path === singer.path ? state.voicebank : null;
        const prevBankPath = state.voicebank?.path || '';
        const switchedProtocol = !auditionBank && Boolean(bridge?.voicebankLoad);
        try {
          if (!auditionBank && bridge?.voicebankLoad) {
            const loaded = await bridge.voicebankLoad(singer.path);
            if (loaded?.ok) {
              const { Voicebank } = await import('./vocal/index.mjs');
              auditionBank = Voicebank.fromIndex(loaded);
            }
          }
          if (auditionBank) {
            const { renderVocalClip } = await import('./vocal/index.mjs');
            const res = await renderVocalClip({
              voicebank: auditionBank,
              notes: sampleNotes.map((n) => ({ ...n, start: n.start * 2, duration: n.duration * 2 })),
              patternLength: 4,
              clipStart: 0,
              clipLength: 4,
              bpm: 120,
              lengthSeconds: 2.1,
              decodeContext: ctx,
              language: singer.language || 'ja',
              style
            });
            buffer = res.buffer;
          }
        } finally {
          if (switchedProtocol && prevBankPath && prevBankPath !== singer.path) {
            await bridge.voicebankLoad(prevBankPath).catch(() => {});
          }
        }
      } else if (singer.engine === 'vocaloid') {
        const previewId = /萌|meng/i.test(singer.name || '') ? 'harmonia-sora' : 'harmonia-lumi';
        const res = renderBuiltinSingerPhrase({
          notes: sampleNotes,
          singerId: previewId,
          sampleRate: 44100,
          lengthSeconds: 1.95,
          style,
          language: singer.language || 'zh'
        });
        buffer = ctx.createBuffer(1, res.samples.length, 44100);
        buffer.getChannelData(0).set(res.samples);
      } else if (singer.engine === 'diffsinger') {
        const res = renderBuiltinSingerPhrase({
          notes: sampleNotes,
          singerId: 'harmonia-lumi',
          sampleRate: 44100,
          lengthSeconds: 1.95,
          style,
          language: 'ja'
        });
        buffer = ctx.createBuffer(1, res.samples.length, 44100);
        buffer.getChannelData(0).set(res.samples);
      }
      if (buffer) {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const g = ctx.createGain();
        g.gain.value = 0.85;
        src.connect(g).connect(ctx.destination);
        src.start();
        toast(`试听歌姬：${singer.name}`);
      }
    } catch (err) {
      toast('试听失败：' + (err?.message || err), 'warn');
    } finally {
      auditioningSingerId = '';
      if (!disposed) paint();
    }
  };

  const selectSinger = async (singer) => {
    const t = getTrack();
    if (!t || t.kind !== 'vocal') return;
    const preservedLang = inferTrackLanguage(t, singer.language || t.vocal?.language || 'ja');
    if (singer.engine === 'vocaloid') {
      mutate(`切换 VOCALOID 歌姬：${singer.name}`, () => {
        const nextVocal = {
          ...(t.vocal || {}),
          engine: 'vocaloid',
          singerId: singer.id,
          compID: singer.compID,
          fileStem: singer.fileStem,
          singerName: singer.name,
          langID: singer.langID ?? 4,
          language: preservedLang,
          style: t.vocal?.style?.preset ? t.vocal.style : presetStyleFor('ballad')
        };
        delete nextVocal.voicebankPath;
        t.vocal = nextVocal;
      });
      toast(`已切换至本机 VOCALOID 声库：${singer.name}（支持一键发送 VOCALOID6 渲染并自动回轨）`);
    } else if (singer.engine === 'builtin') {
      mutate(`切换歌姬：${singer.name}`, () => {
        const nextVocal = {
          ...(t.vocal || {}),
          engine: 'builtin',
          singerId: singer.id,
          builtinSinger: singer.id,
          singerName: singer.name,
          language: preservedLang,
          style: t.vocal?.style?.preset ? t.vocal.style : presetStyleFor(singer.defaultPreset || 'synthv-ai')
        };
        delete nextVocal.voicebankPath;
        t.vocal = nextVocal;
      });
      toast(`已切换至内置歌姬：${singer.name}（开箱即唱）`);
    } else if (singer.engine === 'diffsinger') {
      if (bridge?.diffSetVoicebank && singer.path) {
        await bridge.diffSetVoicebank(singer.path).catch(() => {});
      }
      mutate(`切换 AI 歌姬：${singer.name}`, () => {
        const nextVocal = {
          ...(t.vocal || {}),
          engine: 'diffsinger',
          singerId: singer.id,
          singerName: singer.name,
          language: preservedLang
        };
        delete nextVocal.voicebankPath;
        t.vocal = nextVocal;
      });
      toast(`已切换至 AI 神经歌姬：${singer.name}`);
    } else if (singer.path) {
      await loadVoicebankPath(singer.path, false);
      mutate(`切换歌姬：${singer.name}`, () => {
        t.vocal = {
          ...(t.vocal || {}),
          engine: 'utau',
          singerId: singer.id,
          singerName: singer.name,
          voicebankPath: singer.path,
          language: preservedLang
        };
      });
      toast(`已切换歌姬：${singer.name}`);
    }
    paint();
  };

  const runMasterAutoTune = () => {
    const t = getTrack();
    const p = getPattern();
    if (!t || !p || !p.notes?.length) {
      toast('先在钢琴窗画几个旋律音符，再点一键大师调校');
      return;
    }
    const root = project.root ?? 0;
    const scale = project.scale || 'major';
    mutate('一键大师自动调校', () => {
      const style = normalizeVocalStyle(t.vocal?.style || presetStyleFor('synthv-ai'));
      t.vocal = { ...(t.vocal || {}), style: { ...style, autoScoop: true, autoVibrato: true, autoBreath: true, autoOpen: true } };
      const sorted = [...p.notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      sorted.forEach((n, idx) => {
        const prev = idx > 0 ? sorted[idx - 1] : null;
        const next = idx + 1 < sorted.length ? sorted[idx + 1] : null;
        const gapBefore = prev ? n.start - (prev.start + prev.duration) : 9;
        const gapAfter = next ? next.start - (n.start + n.duration) : 9;
        // 清理杂乱手绘偏差，让风格曲线干净发挥，同时把轻微跑调自动拉回调内
        if (!isInScale(n.pitch, root, scale)) {
          const snapped = nearestScalePitch(n.pitch, root, scale);
          if (Math.abs(snapped - n.pitch) <= 1) n.pitch = snapped;
        }
        delete n.pit;
        delete n.pitCurve;
        delete n.vib;
        delete n.vibCurve;
        // 乐句强弱呼吸弧度：句首起势、高音饱满、句尾渐柔
        const pitchLift = clamp((n.pitch - 60) / 24, -0.1, 0.14);
        let vel = 0.80 + pitchLift;
        if (gapBefore > 0.5) vel -= 0.05;
        if (gapAfter > 0.5 && n.duration >= 0.75) vel -= 0.06;
        n.velocity = Number(clamp(vel, 0.62, 0.96).toFixed(2));
        if (!String(n.lyric || '').trim()) n.lyric = t.vocal?.language === 'zh' ? '啊' : 'あ';
      });
      // 给歌声轨自动挂上通透流行人声 EQ 与轻度混响
      if (!t.mix?.eq?.length) {
        t.mix = { ...(t.mix || {}), eq: presetBands('vocal'), bypassEq: false, compRatio: Math.max(2.6, t.mix?.compRatio || 0), compThreshold: -18, send: Math.max(0.18, t.mix?.send || 0) };
      }
    });
    toast('✨ 已完成大师全自动调校（音准吸附 + 呼吸动态 + 滑音颤音 + 人声润色）');
    paint();
  };

  const generateAutoHarmony = () => {
    const t = getTrack();
    const p = getPattern();
    if (!t || !p || !p.notes?.length) {
      toast('当前主唱轨还没有音符，无法生成和声');
      return;
    }
    const root = project.root ?? 0;
    const scale = project.scale || 'major';
    const harmonyName = `${t.name} · 和声`;
    mutate('一键生成智能和声轨', () => {
      const maxBeats = Math.max(4, project.bars * 4);
      const hNotes = buildHarmonyNotes(p.notes, { mode: 'third-up', root, scale });
      let hTrack = project.tracks.find((tr) => tr.kind === 'vocal' && tr.name === harmonyName);
      if (!hTrack) {
        const patLen = Math.min(p.length || maxBeats, maxBeats);
        hTrack = createVocalTrack(harmonyName, patLen, hNotes);
        // 与主唱轨的 clip 时间轴对齐（不再强制落回第 0 拍）
        const activeClip = (t.clips || []).find((c) => c.patternId === p.id) || t.clips?.[0];
        if (activeClip) {
          hTrack.clips[0].start = clamp(activeClip.start || 0, 0, Math.max(0, maxBeats - 0.25));
          hTrack.clips[0].length = Math.min(activeClip.length || patLen, maxBeats - hTrack.clips[0].start);
        }
        hTrack.gain = 0.62;
        hTrack.pan = 0.28;
        // 干净构建和声轨 vocal 配置，不复制主唱的 syncedAssetId / compID / voicebankPath
        hTrack.vocal = {
          engine: 'builtin',
          singerId: t.vocal?.singerId === 'harmonia-lumi' ? 'harmonia-sora' : 'harmonia-lumi',
          language: t.vocal?.language || 'ja',
          style: presetStyleFor('ethereal')
        };
        hTrack.mix = { ...(hTrack.mix || {}), eq: presetBands('air'), send: 0.34, stereoWidth: 1.35 };
        project.tracks.push(hTrack);
      } else {
        const hp = hTrack.patterns[0];
        if (hp) hp.notes = hNotes;
      }
    });
    toast(`🎤 已自动生成「${harmonyName}」（智能调内三度和声 + 空灵气声 + 立体声展宽）`);
    paint();
  };

  const launchToVocaloidEditor = async () => {
    const t = getTrack();
    const p = getPattern();
    if (!t || !p) return;
    if (!bridge?.vocaloidLaunchVpr) {
      toast('VOCALOID 桥接需要在 Harmonia 桌面应用中运行。', 'warn');
      return;
    }
    // 展开整条歌姬轨的全部 clips 与真实起拍偏移，确保多段工程同步回轨对齐不错拍
    const maxBeats = Math.max(4, (project.bars || 16) * 4);
    const expanded = [];
    for (const clip of t.clips || []) {
      const pat = t.patterns?.find((item) => item.id === clip.patternId);
      if (!pat?.notes?.length) continue;
      const pLen = Math.max(0.25, pat.length || 4);
      const cLen = Math.max(0, clip.length || pLen);
      for (let off = 0; off < cLen - 1e-6; off += pLen) {
        for (const n of pat.notes) {
          const start = (clip.start || 0) + off + (n.start || 0);
          const duration = Math.min(n.duration || 0.5, cLen - off - (n.start || 0), maxBeats - start);
          if (duration > 0 && start < maxBeats) expanded.push({ ...n, start, duration });
        }
      }
    }
    const notes = expanded.length ? expanded : ((p.notes || []).length ? p.notes : [
      { start: 0, duration: 0.75, pitch: 69, velocity: 0.85, lyric: '星' },
      { start: 0.75, duration: 0.75, pitch: 71, velocity: 0.85, lyric: '光' },
      { start: 1.5, duration: 1.0, pitch: 72, velocity: 0.88, lyric: '闪' },
      { start: 2.5, duration: 1.25, pitch: 76, velocity: 0.90, lyric: '耀' }
    ]);
    const compID = t.vocal?.compID || 'BL8CEAM5N4XN3LFK';
    const voiceName = t.vocal?.fileStem || 'Luo_Tianyi_Wan';
    const langID = t.vocal?.langID ?? 4;
    const built = buildVocaloidVpr({
      title: `${project.name || 'Harmonia'} - ${t.name}`,
      bpm: project.bpm || 120,
      bars: Math.max(4, project.bars || Math.ceil((p.length || 16) / 4)),
      compID,
      voiceName,
      langID,
      notes
    });
    lastVprLaunchAt = Date.now() - 2000;
    ui.lastVprLaunchAt = lastVprLaunchAt;
    const safeFile = `${(project.name || 'Harmonia').replace(/[\\/:*?"<>|]/g, '-')}_${voiceName}.vpr`;
    const res = await bridge.vocaloidLaunchVpr({ vprBytes: built.zipBytes, fileName: safeFile, openInEditor: true });
    if (!res?.ok) {
      toast('发送至 VOCALOID6 失败：' + (res?.error || '未知错误'), 'warn');
      return;
    }
    toast(res.launched
      ? `已将 ${built.noteCount} 个音符与中文音素载入 ${t.vocal?.singerName || '洛天依'} 并打开 VOCALOID6 · 播放或导出 WAV 后点「同步真声回轨」`
      : `已生成 VOCALOID 工程：${res.path}（请用 VOCALOID6 打开并导出 WAV）`);
  };

  const syncVocaloidWavBack = async ({ pickManually = false } = {}) => {
    const t = getTrack();
    if (!t || t.kind !== 'vocal') return;
    if (!bridge) { toast('需要在桌面应用中同步 VOCALOID 音频。', 'warn'); return; }
    try {
      const res = pickManually
        ? await bridge.vocaloidPickWav()
        : await bridge.vocaloidSyncWav({ sinceMs: lastVprLaunchAt });
      if (!res?.ok) { toast(res?.error || '同步失败', 'warn'); return; }
      if (res.canceled) return;
      if (!pickManually && !res.found) {
        toast('未在 VOCALOID6 缓存或导出目录找到新音频：请在 VOCALOID6 里先播放一遍或导出 WAV，或点「选 WAV 绑定」。', 'warn');
        return;
      }
      const asset = res.asset;
      if (!asset?.assetId) return;
      mutate('同步 VOCALOID 洛天依真声回轨', () => {
        t.vocal = {
          ...(t.vocal || {}),
          engine: 'vocaloid',
          syncedAssetId: asset.assetId,
          syncedAssetName: asset.name,
          syncedStartBeat: 0,
          syncedAt: Date.now()
        };
      });
      audio.setProject(project);
      toast(`✨ 已成功同步洛天依真声 WAV（${asset.name}）回本轨！现在可直接播放、混音、加降噪与电话亭后期`);
      paint();
    } catch (err) {
      toast('同步 VOCALOID 真声失败：' + (err?.message || err), 'warn');
    }
  };

  const paint = () => {
    if (disposed || !container.isConnected) return;
    const t = getTrack();
    const isVocal = t?.kind === 'vocal';
    const roster = normalizeDiscoveredSingers(discoveredBanks, pluginScan?.vocaloidBanks || []);

    if (!isVocal) {
      container.innerHTML = `<div class="vocal-studio vs-empty-stage">
        <div class="vs-empty-card">
          <div class="vs-empty-avatars">
            ${roster.slice(0, 5).map((s) => `<span class="vs-mini-av" style="--vs-col:${s.accent}" title="${esc(s.name)}">${singerPixelAvatarSvg(s)}</span>`).join('')}
          </div>
          <h3>HARMONIA · 歌姬舞台</h3>
          <p>当前轨道是「${esc(t?.name || '乐器轨')}」。一键新建或转换歌姬轨，即可自由切换 <b>${roster.length} 位歌姬</b>、<b>14 款大师调音风格</b>、情绪 XY 调音盘与智能分词填词。</p>
          <div class="vs-empty-actions">
            <button type="button" class="vs-btn primary" id="vs-new-vocal">${icon('plus')}新建歌姬主唱轨</button>
            <button type="button" class="vs-btn" id="vs-convert-vocal">${icon('music')}将当前轨转为歌姬轨</button>
          </div>
        </div>
      </div>`;
      container.querySelector('#vs-new-vocal')?.addEventListener('click', createDemoVocalTrack);
      container.querySelector('#vs-convert-vocal')?.addEventListener('click', convertCurrentTrackToVocal);
      return;
    }

    const p = getPattern();
    const style = normalizeVocalStyle(t.vocal?.style);
    const activePresetId = style.preset && VOCAL_STYLE_PRESETS[style.preset] ? style.preset : 'synthv-ai';
    const activePreset = VOCAL_STYLE_PRESETS[activePresetId] || VOCAL_STYLE_PRESETS['synthv-ai'];
    const activeSinger = resolveActiveSinger(t, roster);
    const presets = Object.values(VOCAL_STYLE_PRESETS).filter((pr) => activeCat === 'all' || pr.category === activeCat);
    const sortedNotes = [...(p?.notes || [])].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    const moodX = clamp(style.moodEnergy ?? 0.5, 0, 1);
    const moodY = clamp(style.moodAir ?? 0.5, 0, 1);
    const pf = normalizePostFx(t.postFx);
    const activeSceneId = pf.scene.on ? pf.scene.preset : 'off';
    const auCount = pluginScan?.audioUnits?.length || 0;
    const vstCount = pluginScan?.vst3Plugins?.length || 0;
    const isVocaloidActive = activeSinger.engine === 'vocaloid' || t.vocal?.engine === 'vocaloid';
    const isDiffSingerActive = activeSinger.engine === 'diffsinger' || t.vocal?.engine === 'diffsinger';
    if (isDiffSingerActive && diffProbeInfo === null && bridge?.diffProbe) {
      diffProbeInfo = { loading: true };
      refreshDiffProbe();
    }
    const diffsingerBridgeHtml = isDiffSingerActive ? `<div class="vs-vocaloid-bridge vs-diffsinger-bridge" role="region" aria-label="DiffSinger AI 神经歌声运行时">
      <div class="vs-vb-info">
        <span class="vs-vb-dot ${diffProbeInfo?.available ? 'synced' : ''}"></span>
        <b>DiffSinger AI 神经歌声 · ${diffProbeInfo?.loading ? '探测中…' : (diffProbeInfo?.available ? (diffProbeInfo?.engineMode === 'native-onnx' ? '内置 ONNX 引擎就绪（免 Python）' : '本地 Python 运行时就绪') : '尚未配置完整')}</b>
        <small>${diffProbeInfo?.available ? esc(diffProbeInfo.voicebank || '声库已就绪') : esc((diffProbeInfo?.problems || ['请指定 DiffSinger 声库目录（含 acoustic.onnx）与运行时']).join('；'))}</small>
      </div>
      <div class="vs-vb-actions">
        <button type="button" class="vs-btn primary compact" id="vs-ds-choose-vb" title="选择 DiffSinger 声库目录（内含 acoustic.onnx / dsconfig.yaml）">选声库目录</button>
        <button type="button" class="vs-btn compact" id="vs-ds-choose-py" title="可选：手动指定 Python 虚拟环境可执行文件（ds-env/bin/python 或 python.exe）">选 Python 环境</button>
        <button type="button" class="vs-btn subtle compact" id="vs-ds-reprobe" title="重新扫描本机 DiffSinger 声库与运行时">重新探测</button>
      </div>
    </div>` : '';
    const vocaloidBridgeHtml = isVocaloidActive ? `<div class="vs-vocaloid-bridge" role="region" aria-label="VOCALOID 洛天依真声库桥接">
      <div class="vs-vb-info">
        <span class="vs-vb-dot ${t.vocal?.syncedAssetId ? 'synced' : ''}"></span>
        <b>${esc(activeSinger.name)} · VOCALOID 宿主桥接</b>
        <small>${t.vocal?.syncedAssetId ? `已绑定真声：${esc(t.vocal.syncedAssetName || 'VOCALOID WAV')}（可叠加降噪/电话亭后期）` : 'Harmonia 实时预览就绪 · 一键发往本机 VOCALOID6 渲染正版洛天依真声并自动回轨'}</small>
      </div>
      <div class="vs-vb-actions">
        <button type="button" class="vs-btn primary compact" id="vs-vpr-launch" title="生成含洛天依 compID 与中文 X-SAMPA 音素的 .vpr 并直接用 VOCALOID6 打开">发往 VOCALOID6 渲染</button>
        <button type="button" class="vs-btn compact" id="vs-vau-open" title="通过 Harmonia 原生 macOS Audio Unit 宿主打开 VOCALOID AU 插件窗口">打开 VOCALOID AU</button>
        <button type="button" class="vs-btn compact" id="vs-vpr-sync" title="自动读取 VOCALOID6 最新合成缓存 WAV 并绑定回本歌姬轨">自动同步真声</button>
        <button type="button" class="vs-btn subtle compact" id="vs-vpr-pick" title="手动挑选 VOCALOID6 导出的 WAV 文件绑定到本轨">选 WAV</button>
        ${t.vocal?.syncedAssetId ? `<button type="button" class="vs-btn subtle compact" id="vs-vpr-clear" title="清除已绑定真声，切回实时旋律改词预览">解绑</button>` : ''}
      </div>
    </div>` : '';

    container.innerHTML = `<div class="vocal-studio" style="--vs-accent:${activeSinger.accent || '#5fd4ff'}">
      <div class="vs-topbar">
        <div class="vs-now-playing">
          <div class="vs-hero-avatar">${singerPixelAvatarSvg(activeSinger)}</div>
          <div class="vs-hero-meta">
            <div class="vs-hero-row">
              <b>${esc(activeSinger.name)}</b>
              <span class="vs-pill">${esc(activeSinger.voiceType || '虚拟歌姬')}</span>
              <span class="vs-pill style-pill" style="--st-col:${activePreset.accent}">${esc(activePreset.shortName || activePreset.badge)}</span>
            </div>
            <small>${esc(activePreset.hint)}</small>
          </div>
        </div>
        <div class="vs-top-actions">
          <button type="button" class="vs-btn magic" id="vs-master-tune" title="自动分析旋律音程与乐句结构，一键完成全自动专业调校">${icon('spark')}一键大师调校</button>
          <button type="button" class="vs-btn" id="vs-auto-harmony" title="自动创建配对三度空灵和声叠唱轨">${icon('layers')}一键和声</button>
          <button type="button" class="vs-btn primary" id="vs-audition-clip" title="立即试听当前歌姬段落">${icon('play')}试听本段</button>
          <button type="button" class="vs-btn subtle" id="vs-jump-melodyne" title="切换到音高泡泡逐音精修">音高精修 →</button>
        </div>
      </div>
      ${vocaloidBridgeHtml}
      ${diffsingerBridgeHtml}

      <div class="vs-workspace">
        <!-- 左栏：多歌姬全明星画廊 -->
        <section class="vs-col vs-roster-col" aria-label="多歌姬切换画廊">
          <header class="vs-col-head">
            <b>歌姬阵容</b>
            <span>${roster.length} 位可用</span>
          </header>
          <div class="vs-singer-list">
            ${roster.map((s) => {
              const isSelected = activeSinger.id === s.id;
              const isPlaying = auditioningSingerId === s.id;
              return `<div class="vs-singer-card ${isSelected ? 'active' : ''}" data-pick-singer="${esc(s.id)}" style="--card-col:${s.accent}" role="button" tabindex="0">
                <div class="vs-card-avatar">${singerPixelAvatarSvg(s)}</div>
                <div class="vs-card-info">
                  <div class="vs-card-name"><b>${esc(s.name)}</b>${s.isVocaloid ? '<i class="vs-tag-vocaloid">V5</i>' : (s.isLocal ? '<i class="vs-tag-local">本机</i>' : '<i class="vs-tag-builtin">内置</i>')}</div>
                  <div class="vs-card-sub">${esc(s.voiceType)}</div>
                  <div class="vs-card-langs">${(s.langs || ['跨语种']).map((l) => `<em>${esc(l)}</em>`).join('')}</div>
                </div>
                <button type="button" class="vs-audition-dot ${isPlaying ? 'playing' : ''}" data-audition-singer="${esc(s.id)}" title="试听 ${esc(s.name)} 声线" aria-label="试听 ${esc(s.name)}">${isPlaying ? '■' : '▶'}</button>
              </div>`;
            }).join('')}
          </div>
          <div class="vs-roster-footer">
            <button type="button" class="vs-import-bank vs-plugin-hub-btn" id="vs-open-plugins" title="管理与扩展第三方歌姬/乐器/效果插件（AU / VST3 / VOCALOID / 外部目录）">${icon('workshop')}第三方插件接口${auCount || vstCount ? ` (${auCount} AU)` : ''}</button>
            <button type="button" class="vs-import-bank" id="vs-import-bank">${icon('folder')}导入外部声库…</button>
          </div>
        </section>

        <!-- 中栏：14 款大师调音风格磁贴墙 -->
        <section class="vs-col vs-styles-col" aria-label="14 款大师调音风格">
          <header class="vs-col-head">
            <b>大师调音风格</b>
            <div class="vs-cats" role="tablist">
              ${VOCAL_STYLE_CATEGORIES.map((c) => `<button type="button" class="vs-cat-btn ${activeCat === c.id ? 'active' : ''}" data-vs-cat="${c.id}">${c.name}</button>`).join('')}
            </div>
          </header>
          <div class="vs-style-grid">
            ${presets.map((pr) => `<button type="button" class="vs-style-tile ${activePresetId === pr.preset ? 'active' : ''}" data-vs-preset="${pr.preset}" style="--tile-col:${pr.accent}" title="${esc(pr.hint)}">
              <div class="vs-tile-top">
                <b>${esc(pr.shortName || pr.label)}</b>
                <span>${esc(pr.badge || '')}</span>
              </div>
              ${styleContourSvg(pr)}
            </button>`).join('')}
          </div>
        </section>

        <!-- 右栏：创新情绪 XY 调音盘 + 智能流式歌词胶囊 -->
        <section class="vs-col vs-express-col" aria-label="情绪 XY 调音盘与智能歌词">
          <div class="vs-mood-box">
            <header class="vs-col-head">
              <b>声线情绪盘</b>
              <span id="vs-mood-readout">${esc(describeVocalMood(moodX, moodY))}</span>
            </header>
            <div class="vs-xy-pad" id="vs-xy-pad" role="slider" tabindex="0" aria-label="声线情绪 XY 调音盘（左右张力，上下气声）" title="拖动调整情绪：左右=柔和↔张力，上下=清澈↔气声 · 双击复位">
              <span class="xy-lbl xy-tl">空灵耳语</span>
              <span class="xy-lbl xy-tr">戏剧张力</span>
              <span class="xy-lbl xy-bl">清澈贴脸</span>
              <span class="xy-lbl xy-br">燃系爆发</span>
              <div class="xy-cross-h" style="top:${((1 - moodY) * 100).toFixed(1)}%"></div>
              <div class="xy-cross-v" style="left:${(moodX * 100).toFixed(1)}%"></div>
              <div class="xy-puck" id="vs-xy-puck" style="left:${(moodX * 100).toFixed(1)}%;top:${((1 - moodY) * 100).toFixed(1)}%"></div>
            </div>
            <div class="vs-auto-switches">
              <button type="button" class="vs-switch-pill ${style.autoScoop !== false ? 'on' : ''}" id="vs-toggle-scoop" aria-pressed="${style.autoScoop !== false}"><i></i><span>AI 自动滑音换气</span></button>
              <button type="button" class="vs-switch-pill ${style.autoVibrato !== false ? 'on' : ''}" id="vs-toggle-vib" aria-pressed="${style.autoVibrato !== false}"><i></i><span>长音自动颤音</span></button>
              <span class="vs-xy-nums" id="vs-xy-nums">张力 ${Math.round(moodX * 100)}% · 气声 ${Math.round(moodY * 100)}%</span>
            </div>
            <div class="vs-postfx-strip" role="group" aria-label="歌姬后期降噪与场景音效">
              <span class="vs-pf-lbl">后期</span>
              ${[['off', '原声'], ['studio-clean', '棚录降噪'], ['telephone', '电话亭'], ['radio', '收音机'], ['megaphone', '扩音器']].map(([id, lbl]) => `<button type="button" class="vs-pf-chip ${activeSceneId === id ? 'active' : ''}" data-vs-postfx="${id}">${lbl}</button>`).join('')}
              <button type="button" class="vs-pf-chip more" id="vs-open-postfx" title="打开完整声音后期实验室（智能降噪 + 12 款场景音效 + 第三方 AU）">更多…</button>
            </div>
          </div>

          <div class="vs-lyrics-box">
            <header class="vs-col-head">
              <b>智能填词</b>
              <span>${sortedNotes.length} 音 · 自动中/日/英分词</span>
            </header>
            <div class="vs-lyric-input-row">
              <input id="vs-smart-lyric-input" class="vs-smart-input" type="text" placeholder="直接粘贴整句歌词（如：星光闪烁在夜空 / つきのまど）无需加空格…" spellcheck="false">
              <button type="button" class="vs-btn primary compact" id="vs-smart-lyric-apply">填入</button>
              <button type="button" class="vs-btn compact" id="vs-insert-breath" title="在选中音符前插入自然换气气口">+ 换气</button>
            </div>
            <div class="vs-capsule-ribbon" id="vs-capsule-ribbon">
              ${sortedNotes.length
                ? sortedNotes.slice(0, 64).map((n) => {
                  const sel = state.notes.has(n.id);
                  const isBr = /^(息|br|breath)$/i.test(String(n.lyric || '').trim());
                  return `<button type="button" class="vs-capsule ${sel ? 'selected' : ''} ${isBr ? 'is-breath' : ''}" data-vs-note="${n.id}" title="单击选中 · 双击改词 · ${noteName(n.pitch)}">
                    <small>${noteName(n.pitch)}</small>
                    <b>${esc(n.lyric || '·')}</b>
                  </button>`;
                }).join('')
                : '<div class="vs-capsule-empty">在钢琴窗画几个音符，或点上方自动填充歌词</div>'}
            </div>
          </div>
        </section>
      </div>
    </div>`;

    // 绑定事件（全局部刷新，绝不触发整页重绘）
    container.querySelector('#vs-master-tune')?.addEventListener('click', runMasterAutoTune);
    container.querySelector('#vs-auto-harmony')?.addEventListener('click', generateAutoHarmony);
    container.querySelector('#vs-audition-clip')?.addEventListener('click', async () => {
      try { await auditionClip(); } catch (err) { toast(err?.message || String(err), 'warn'); }
    });
    container.querySelector('#vs-jump-melodyne')?.addEventListener('click', () => switchLowerTab?.('melodyne'));
    container.querySelector('#vs-import-bank')?.addEventListener('click', async () => {
      await chooseVoicebank?.();
      refreshLibrary();
    });
    container.querySelector('#vs-open-plugins')?.addEventListener('click', () => openPluginHub?.({ tab: 'vocal' }));
    container.querySelector('#vs-ds-choose-vb')?.addEventListener('click', async () => {
      if (!bridge?.diffChooseVoicebank) { toast('请在桌面应用中使用 DiffSinger 声库配置。', 'warn'); return; }
      try {
        const res = await bridge.diffChooseVoicebank();
        if (res?.ok && !res.canceled) {
          diffProbeInfo = res.probe || null;
          if (state) state.cachedDiffProbe = diffProbeInfo;
          toast(res.probe?.available ? 'DiffSinger 声库配置成功，已就绪！' : '已保存声库路径：' + (res.probe?.problems?.join('；') || res.path));
          paint();
        }
      } catch (err) { toast('选择 DiffSinger 声库失败：' + (err?.message || err), 'warn'); }
    });
    container.querySelector('#vs-ds-choose-py')?.addEventListener('click', async () => {
      if (!bridge?.diffChoosePython) { toast('请在桌面应用中使用 Python 环境配置。', 'warn'); return; }
      try {
        const res = await bridge.diffChoosePython();
        if (res?.ok && !res.canceled) {
          diffProbeInfo = res.probe || null;
          if (state) state.cachedDiffProbe = diffProbeInfo;
          toast(res.probe?.available ? 'DiffSinger Python 环境配置成功，已就绪！' : '已保存 Python 路径：' + (res.probe?.problems?.join('；') || res.path));
          paint();
        }
      } catch (err) { toast('选择 Python 环境失败：' + (err?.message || err), 'warn'); }
    });
    container.querySelector('#vs-ds-reprobe')?.addEventListener('click', () => {
      diffProbeInfo = { loading: true };
      paint();
      refreshDiffProbe();
    });
    container.querySelector('#vs-vpr-launch')?.addEventListener('click', launchToVocaloidEditor);
    container.querySelector('#vs-vpr-sync')?.addEventListener('click', () => syncVocaloidWavBack({ pickManually: false }));
    container.querySelector('#vs-vpr-pick')?.addEventListener('click', () => syncVocaloidWavBack({ pickManually: true }));
    container.querySelector('#vs-vpr-clear')?.addEventListener('click', () => {
      mutate('解绑 VOCALOID 真声', () => {
        if (t.vocal) { delete t.vocal.syncedAssetId; delete t.vocal.syncedAssetName; delete t.vocal.syncedAt; }
      });
      audio.setProject(project);
      toast('已切回实时旋律改词预览模式');
      paint();
    });
    container.querySelector('#vs-vau-open')?.addEventListener('click', async () => {
      if (!bridge?.pluginOpenUi) { toast('原生 Audio Unit 宿主需要在桌面应用内运行。', 'warn'); return; }
      toast('正在启动本机 VOCALOID AU 原生插件窗口…');
      const res = await bridge.pluginOpenUi({ type: 'aumu', subtype: 'vlri', mfrCode: 'Yamh', stateBase64: t.vocal?.auState || '', title: `HARMONIA · VOCALOID AU (${activeSinger.name})` });
      if (!res?.ok) { toast('启动 VOCALOID AU 失败：' + (res?.error || '未安装或不可用'), 'warn'); return; }
      if (res.stateBase64) {
        mutate('保存 VOCALOID AU 状态', () => { t.vocal = { ...(t.vocal || {}), auState: res.stateBase64 }; });
      }
    });
    container.querySelectorAll('[data-vs-postfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.vsPostfx;
        const before = clone(project);
        applyPostFxScene(t, sid);
        audio.updateTrackLive(t);
        markChanged(before, `歌姬后期场景：${btn.textContent}`);
        toast(`已应用声音后期：${btn.textContent}`);
        paint();
      });
    });
    container.querySelector('#vs-open-postfx')?.addEventListener('click', () => openPedals?.());

    container.querySelectorAll('[data-pick-singer]').forEach((card) => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-audition-singer]')) return;
        const found = roster.find((s) => s.id === card.dataset.pickSinger);
        if (found) Promise.resolve(selectSinger(found)).catch((err) => toast?.(`切换歌姬失败：${err?.message || err}`));
      });
    });
    container.querySelectorAll('[data-audition-singer]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = roster.find((s) => s.id === btn.dataset.auditionSinger);
        if (found) Promise.resolve(auditionSingerQuick(found)).catch((err) => toast?.(`试听失败：${err?.message || err}`));
      });
    });

    container.querySelectorAll('[data-vs-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.vsCat || 'all';
        ui.activeCat = activeCat;
        paint();
      });
    });

    container.querySelectorAll('[data-vs-preset]').forEach((tile) => {
      tile.addEventListener('click', () => {
        const pid = tile.dataset.vsPreset;
        const cur = normalizeVocalStyle(t.vocal?.style);
        const nextStyle = { ...presetStyleFor(pid), moodEnergy: cur.moodEnergy, moodAir: cur.moodAir };
        const before = clone(project);
        t.vocal = { ...(t.vocal || {}), style: nextStyle };
        markChanged(before, `切换调音风格：${VOCAL_STYLE_PRESETS[pid]?.shortName || pid}`);
        audio.setProject(project);
        paint();
      });
    });

    // 声线情绪 XY 调音盘（丝滑 60fps 拖拽，松手记一条撤销）
    const xyPad = container.querySelector('#vs-xy-pad');
    if (xyPad) {
      const puck = container.querySelector('#vs-xy-puck');
      const ch = xyPad.querySelector('.xy-cross-h');
      const cv = xyPad.querySelector('.xy-cross-v');
      const read = container.querySelector('#vs-mood-readout');
      const nums = container.querySelector('#vs-xy-nums');
      const applyXY = (x, y) => {
        const nx = Number(clamp(x, 0, 1).toFixed(2));
        const ny = Number(clamp(y, 0, 1).toFixed(2));
        const nextStyle = normalizeVocalStyle({ ...(t.vocal?.style || presetStyleFor('synthv-ai')), moodEnergy: nx, moodAir: ny });
        t.vocal = { ...(t.vocal || {}), style: nextStyle };
        if (puck) { puck.style.left = `${(nx * 100).toFixed(1)}%`; puck.style.top = `${((1 - ny) * 100).toFixed(1)}%`; }
        if (ch) ch.style.top = `${((1 - ny) * 100).toFixed(1)}%`;
        if (cv) cv.style.left = `${(nx * 100).toFixed(1)}%`;
        if (read) read.textContent = describeVocalMood(nx, ny);
        if (nums) nums.textContent = `张力 ${Math.round(nx * 100)}% · 气声 ${Math.round(ny * 100)}%`;
        audio.setProject(project);
      };
      xyPad.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        xyPad.setPointerCapture?.(e.pointerId);
        xyPad.classList.add('dragging');
        const before = clone(project);
        const rect = xyPad.getBoundingClientRect();
        const update = (ev) => {
          const x = (ev.clientX - rect.left) / Math.max(1, rect.width);
          const y = 1 - (ev.clientY - rect.top) / Math.max(1, rect.height);
          applyXY(x, y);
        };
        update(e);
        const onMove = (ev) => update(ev);
        const onUp = () => {
          xyPad.classList.remove('dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (activeDragCleanup === onUp) activeDragCleanup = null;
          markChanged(before, '调整声线情绪盘');
        };
        activeDragCleanup = onUp;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
      xyPad.addEventListener('dblclick', () => {
        const before = clone(project);
        applyXY(0.5, 0.5);
        markChanged(before, '复位声线情绪盘');
      });
    }

    container.querySelector('#vs-toggle-scoop')?.addEventListener('click', () => {
      const before = clone(project);
      const cur = normalizeVocalStyle(t.vocal?.style);
      t.vocal = { ...(t.vocal || {}), style: { ...cur, autoScoop: !cur.autoScoop } };
      markChanged(before, '切换 AI 自动滑音与换气');
      audio.setProject(project);
      paint();
    });
    container.querySelector('#vs-toggle-vib')?.addEventListener('click', () => {
      const before = clone(project);
      const cur = normalizeVocalStyle(t.vocal?.style);
      t.vocal = { ...(t.vocal || {}), style: { ...cur, autoVibrato: !cur.autoVibrato } };
      markChanged(before, '切换长音自动颤音');
      audio.setProject(project);
      paint();
    });

    // 智能分词填词
    const applySmartLyrics = () => {
      const field = container.querySelector('#vs-smart-lyric-input');
      const { tokens, language } = tokenizeSmartLyrics(field?.value || '');
      if (!tokens.length) { toast('先输入或粘贴一句歌词吧'); return; }
      const before = clone(project);
      const notes = [...(p?.notes || [])].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      notes.forEach((n, i) => { if (i < tokens.length) n.lyric = tokens[i]; });
      t.vocal = { ...(t.vocal || {}), language };
      markChanged(before, '智能分词填词');
      audio.setProject(project);
      toast(`已自动分词填入 ${Math.min(tokens.length, notes.length)} 个音节（识别为${language === 'zh' ? '中文' : language === 'en' ? '英语' : '日语'}）`);
      paint();
    };
    container.querySelector('#vs-smart-lyric-apply')?.addEventListener('click', applySmartLyrics);
    container.querySelector('#vs-smart-lyric-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); applySmartLyrics(); }
    });
    container.querySelector('#vs-insert-breath')?.addEventListener('click', () => {
      const notes = [...(p?.notes || [])].sort((a, b) => a.start - b.start);
      const anchor = notes.find((n) => state.notes.has(n.id)) || notes[0];
      if (!anchor) { toast('请先添加音符'); return; }
      const gap = Math.max(0.125, Math.min(0.5, state.grid || 0.25));
      const before = clone(project);
      p.notes.push({ id: uid(), start: Math.max(0, anchor.start - gap), pitch: clamp(anchor.pitch - 2, 24, 108), duration: gap, velocity: 0.44, lyric: '息', breath: 0.85, open: 0.5 });
      markChanged(before, '插入换气气口');
      toast('已自动在音前插入自然换气「息」');
      paint();
    });

    // 歌词胶囊单击选中 + 双击原地改词
    container.querySelectorAll('[data-vs-note]').forEach((cap) => {
      const nid = cap.dataset.vsNote;
      cap.addEventListener('click', () => {
        state.notes = new Set([nid]);
        container.querySelectorAll('.vs-capsule').forEach((c) => c.classList.toggle('selected', c.dataset.vsNote === nid));
        const note = p?.notes?.find((n) => n.id === nid);
        if (note) {
          audio.preview({ pitch: note.pitch, duration: Math.min(0.45, note.duration), velocity: note.velocity ?? 0.8 }, t).catch(() => {});
        }
      });
      cap.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const note = p?.notes?.find((n) => n.id === nid);
        if (!note) return;
        const inp = document.createElement('input');
        inp.className = 'vs-capsule-inline-edit';
        inp.value = note.lyric || '';
        inp.maxLength = 24;
        cap.replaceWith(inp);
        inp.focus();
        inp.select();
        const commit = () => {
          const val = inp.value.trim();
          if (val !== (note.lyric || '')) {
            const before = clone(project);
            note.lyric = val || 'あ';
            markChanged(before, '修改歌词');
            audio.setProject(project);
          }
          paint();
        };
        inp.addEventListener('blur', commit);
        inp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); }
          else if (ev.key === 'Escape') { inp.value = note.lyric || ''; inp.blur(); }
        });
      });
    });
  };

  const refreshLibrary = async () => {
    try {
      const [lib, plug] = await Promise.all([
        bridge?.voicebankLibrary?.().catch(() => null),
        bridge?.pluginScan?.().catch(() => null)
      ]);
      let changed = false;
      if (Array.isArray(lib?.banks) && lib.banks.length) {
        discoveredBanks = lib.banks;
        state.cachedVoicebankLibrary = lib.banks;
        changed = true;
      }
      if (plug?.ok) {
        pluginScan = plug;
        state.cachedPluginScan = plug;
        changed = true;
      }
      if (changed && !disposed) paint();
    } catch {}
  };

  paint();
  refreshLibrary();

  return () => {
    disposed = true;
    try { activeDragCleanup?.(); } catch {}
    activeDragCleanup = null;
  };
}
