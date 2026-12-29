// HARMONIA · 声音后期处理引擎（智能降噪 + 电话亭 / 收音机 / 对讲机 / 扩音器等场景声学模拟 + 离线 FFT 频谱减法降噪）
// 1. 实时/离线一致 Web Audio DSP 链：直接嵌入 mix.mjs 轨道通道，保证试听、导出 WAV/FLAC/M4A、分轨导出完全一致。
// 2. 离线真实 FFT 频谱减法降噪：对录音/导入音频片段执行 STFT 噪声谱估计与维纳滤波抑制，一键生成干净无损新 Take。

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(Number(v)) ? Number(v) : lo));

export const HUM_MODES = Object.freeze(['off', '50hz', '60hz']);

export const POST_FX_SCENES = Object.freeze([
  Object.freeze({
    id: 'off', name: '原声直出', en: 'Clean Bypass', category: 'clean', badge: '原声', accent: '#8fa4c8',
    hint: '关闭场景染色，保留纯净原始音色',
    scene: { on: false, hpFreq: 20, lpFreq: 20000, midFreq: 1450, midGain: 0, midQ: 1.8, drive: 0, space: 0, texture: 0, mix: 1 }
  }),
  Object.freeze({
    id: 'studio-clean', name: '录音棚降噪净化', en: 'Studio Clean', category: 'denoise', badge: '降噪', accent: '#6de09f',
    hint: '85Hz 去喷麦 + 50Hz 去电流声 + 底噪抑制 + 人声齿音柔化与通透提亮',
    denoise: { on: true, amount: 0.62, rumbleHz: 85, humMode: '50hz', deEss: 0.35, hissCut: 0.24 },
    scene: { on: true, hpFreq: 85, lpFreq: 17500, midFreq: 3400, midGain: 2.4, midQ: 1.1, drive: 0.05, space: 0.06, texture: 0, mix: 0.85 }
  }),
  Object.freeze({
    id: 'voice-iso', name: '深度人声降噪', en: 'Voice Isolation', category: 'denoise', badge: '强降噪', accent: '#4be3d6',
    hint: '强效环境底噪压制 + 110Hz 轰鸣切除 + 高频嘶声削减，适合嘈杂录音拯救',
    denoise: { on: true, amount: 0.86, rumbleHz: 110, humMode: '50hz', deEss: 0.42, hissCut: 0.48 },
    scene: { on: true, hpFreq: 120, lpFreq: 11500, midFreq: 2800, midGain: 3.0, midQ: 1.2, drive: 0.04, space: 0, texture: 0, mix: 0.92 }
  }),
  Object.freeze({
    id: 'telephone', name: '电话亭', en: 'Telephone Booth', category: 'retro', badge: '经典', accent: '#f5b84b',
    hint: '320Hz–3.3kHz 陡峭电话带宽 + 碳粒话筒鼻音共振 + 窄小玻璃电话亭早期反射',
    scene: { on: true, hpFreq: 320, lpFreq: 3300, midFreq: 1480, midGain: 6.8, midQ: 1.9, drive: 0.38, space: 0.38, texture: 0.14, mix: 1.0 }
  }),
  Object.freeze({
    id: 'radio', name: '老式收音机', en: 'Vintage Radio', category: 'retro', badge: 'AM/FM', accent: '#ff9f54',
    hint: '230Hz–4.2kHz 复古电子管收音机带宽 + 温暖偶次饱和与柔和静电质感',
    scene: { on: true, hpFreq: 230, lpFreq: 4200, midFreq: 1250, midGain: 4.5, midQ: 1.4, drive: 0.34, space: 0.12, texture: 0.18, mix: 1.0 }
  }),
  Object.freeze({
    id: 'walkie', name: '无线对讲机', en: 'Walkie-Talkie', category: 'retro', badge: '通信', accent: '#f27c66',
    hint: '480Hz–2.75kHz 极窄对讲频段 + 1.85kHz 穿透峰 + 紧凑削波失真',
    scene: { on: true, hpFreq: 480, lpFreq: 2750, midFreq: 1850, midGain: 7.5, midQ: 2.4, drive: 0.62, space: 0.08, texture: 0.22, mix: 1.0 }
  }),
  Object.freeze({
    id: 'megaphone', name: '街头扩音器', en: 'Megaphone PA', category: 'retro', badge: '大喇叭', accent: '#ff6b8b',
    hint: '560Hz–3.85kHz 号角尖峰 + 高增益过载 + 户外短回声反射',
    scene: { on: true, hpFreq: 560, lpFreq: 3850, midFreq: 1950, midGain: 9.0, midQ: 2.1, drive: 0.72, space: 0.44, texture: 0.10, mix: 1.0 }
  }),
  Object.freeze({
    id: 'station', name: '车站 / 地铁广播', en: 'Station PA', category: 'space', badge: '广播', accent: '#68b5ff',
    hint: '公共广播喇叭滤波 + 宏大候车厅多重墙面反射回声',
    scene: { on: true, hpFreq: 380, lpFreq: 4500, midFreq: 1750, midGain: 5.5, midQ: 1.6, drive: 0.28, space: 0.80, texture: 0.08, mix: 0.95 }
  }),
  Object.freeze({
    id: 'tape-lofi', name: '复古磁带 / 黑胶', en: 'Lo-Fi Tape', category: 'retro', badge: 'Lo-Fi', accent: '#d9a4ff',
    hint: '95Hz–6.2kHz 模拟磁带温润滚降 + 柔和磁饱和与暖厚中低频',
    scene: { on: true, hpFreq: 95, lpFreq: 6200, midFreq: 650, midGain: 2.4, midQ: 0.9, drive: 0.32, space: 0.14, texture: 0.20, mix: 0.90 }
  }),
  Object.freeze({
    id: 'underwater', name: '水下 / 隔墙闷声', en: 'Underwater', category: 'space', badge: '沉浸', accent: '#48b8f0',
    hint: '440Hz 陡峭深低通 + 柔和包裹式空间余韵，适合情绪过渡与氛围铺垫',
    scene: { on: true, hpFreq: 55, lpFreq: 440, midFreq: 220, midGain: 3.5, midQ: 1.1, drive: 0.06, space: 0.56, texture: 0, mix: 1.0 }
  }),
  Object.freeze({
    id: 'cathedral', name: '空灵教堂', en: 'Ethereal Hall', category: 'space', badge: '空间', accent: '#b78cff',
    hint: '空气高频提亮 + 宽阔长反射殿堂声场',
    scene: { on: true, hpFreq: 110, lpFreq: 14500, midFreq: 4800, midGain: 2.8, midQ: 0.9, drive: 0.04, space: 0.92, texture: 0, mix: 0.82 }
  }),
  Object.freeze({
    id: 'cyber', name: '赛博电子通信', en: 'Cyber Comms', category: 'retro', badge: '科幻', accent: '#5be09d',
    hint: '高 Q 金属共振峰 + 紧凑反射染色 + 电子过载颗粒感',
    scene: { on: true, hpFreq: 340, lpFreq: 5400, midFreq: 2400, midGain: 8.2, midQ: 3.6, drive: 0.58, space: 0.34, texture: 0.12, mix: 0.92 }
  })
]);

export const DEFAULT_POST_FX = Object.freeze({
  denoise: Object.freeze({
    on: false,
    amount: 0.55,
    rumbleHz: 85,
    humMode: 'off',
    deEss: 0.25,
    hissCut: 0.30
  }),
  scene: Object.freeze({
    on: false,
    preset: 'off',
    hpFreq: 20,
    lpFreq: 20000,
    midFreq: 1450,
    midGain: 0,
    midQ: 1.8,
    drive: 0,
    space: 0,
    texture: 0,
    mix: 1.0
  })
});

export function getPostFxScene(presetId) {
  return POST_FX_SCENES.find((s) => s.id === presetId) || POST_FX_SCENES[0];
}

export function normalizePostFx(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const d = src.denoise && typeof src.denoise === 'object' ? src.denoise : {};
  const s = src.scene && typeof src.scene === 'object' ? src.scene : {};
  const preset = POST_FX_SCENES.some((item) => item.id === s.preset) ? s.preset : 'off';
  return {
    denoise: {
      on: d.on === true,
      amount: clamp(d.amount ?? DEFAULT_POST_FX.denoise.amount, 0, 1),
      rumbleHz: clamp(d.rumbleHz ?? DEFAULT_POST_FX.denoise.rumbleHz, 20, 260),
      humMode: HUM_MODES.includes(d.humMode) ? d.humMode : 'off',
      deEss: clamp(d.deEss ?? DEFAULT_POST_FX.denoise.deEss, 0, 1),
      hissCut: clamp(d.hissCut ?? DEFAULT_POST_FX.denoise.hissCut, 0, 1)
    },
    scene: {
      on: s.on === true,
      preset,
      hpFreq: clamp(s.hpFreq ?? DEFAULT_POST_FX.scene.hpFreq, 20, 4000),
      lpFreq: clamp(s.lpFreq ?? DEFAULT_POST_FX.scene.lpFreq, 260, 20000),
      midFreq: clamp(s.midFreq ?? DEFAULT_POST_FX.scene.midFreq, 180, 8000),
      midGain: clamp(s.midGain ?? DEFAULT_POST_FX.scene.midGain, -15, 15),
      midQ: clamp(s.midQ ?? DEFAULT_POST_FX.scene.midQ, 0.4, 8),
      drive: clamp(s.drive ?? DEFAULT_POST_FX.scene.drive, 0, 1),
      space: clamp(s.space ?? DEFAULT_POST_FX.scene.space, 0, 1),
      texture: clamp(s.texture ?? DEFAULT_POST_FX.scene.texture, 0, 1),
      mix: clamp(s.mix ?? DEFAULT_POST_FX.scene.mix, 0, 1)
    }
  };
}

/** 将场景预设一键应用到轨道（保留或同步降噪开关）。 */
export function applyPostFxScene(track, presetId) {
  const meta = getPostFxScene(presetId);
  const cur = normalizePostFx(track?.postFx);
  const next = {
    denoise: meta.denoise ? { ...cur.denoise, ...meta.denoise } : cur.denoise,
    scene: { ...cur.scene, ...meta.scene, preset: meta.id }
  };
  if (meta.id === 'off') {
    next.scene.on = false;
  }
  if (track) track.postFx = normalizePostFx(next);
  return normalizePostFx(next);
}

/** 结合人工门限与智能降噪，计算轨道压限器 Worklet 实际使用的动态门限参数。 */
export function effectiveGateForTrack(gate, postFx) {
  const pf = normalizePostFx(postFx);
  const gOn = gate?.on === true;
  if (!pf.denoise.on || pf.denoise.amount <= 0.04) {
    return { on: gOn, threshold: gate?.threshold ?? -55, release: gate?.release ?? 0.12 };
  }
  const denoiseThresh = -66 + pf.denoise.amount * 28; // 0.55 -> -50.6 dB, 0.85 -> -42.2 dB
  const denoiseRelease = 0.16 - pf.denoise.amount * 0.05;
  if (!gOn) {
    return { on: true, threshold: denoiseThresh, release: denoiseRelease };
  }
  return {
    on: true,
    threshold: Math.max(gate.threshold ?? -55, denoiseThresh),
    release: Math.min(gate.release ?? 0.12, denoiseRelease)
  };
}

export function postFxSummary(postFx) {
  const pf = normalizePostFx(postFx);
  const parts = [];
  if (pf.denoise.on) parts.push(`降噪 ${Math.round(pf.denoise.amount * 100)}%`);
  if (pf.scene.on && pf.scene.preset !== 'off') {
    parts.push(getPostFxScene(pf.scene.preset).name);
  } else if (pf.scene.on) {
    parts.push('自定义场景');
  }
  return parts.length ? parts.join(' · ') : '未开启';
}

function makeAnalogDriveCurve(amount) {
  const n = 1024;
  const curve = new Float32Array(n);
  const amt = clamp(amount, 0, 1);
  if (amt <= 0.005) {
    for (let i = 0; i < n; i++) curve[i] = (i / (n - 1)) * 2 - 1;
    return curve;
  }
  const k = 1.2 + amt * 9.5;
  const asym = amt * 0.14;
  const norm = Math.tanh(k) || 1;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k + asym * x * x) / norm;
  }
  return curve;
}

/**
 * 构建轨道实时/离线一致的后处理 DSP 链：
 * input → [智能降噪：24dB/oct 低切 → 50/60Hz 陷波 → 去齿音 → 去高频嘶声]
 *       → [场景声学模拟：干湿并联（24dB/oct 高通 + 24dB/oct 低通 + 鼻音/号角共振峰 + 碳粒/电子管饱和 + 4 抽头电话亭/广播室早期反射 + 线路质感）]
 *       → output
 */
export function createPostFxChain(ctx, initialPostFx) {
  const input = ctx.createGain();
  const output = ctx.createGain();

  // —— 1) 智能降噪预处理链 ——
  const rumble1 = ctx.createBiquadFilter(); rumble1.type = 'highpass'; rumble1.Q.value = 0.707;
  const rumble2 = ctx.createBiquadFilter(); rumble2.type = 'highpass'; rumble2.Q.value = 0.707;
  const hum1 = ctx.createBiquadFilter(); hum1.type = 'notch'; hum1.Q.value = 16;
  const hum2 = ctx.createBiquadFilter(); hum2.type = 'notch'; hum2.Q.value = 16;
  const deEssNode = ctx.createBiquadFilter(); deEssNode.type = 'peaking'; deEssNode.frequency.value = 7200; deEssNode.Q.value = 2.2;
  const hissShelf = ctx.createBiquadFilter(); hissShelf.type = 'highshelf'; hissShelf.frequency.value = 8800;
  const hissLpf = ctx.createBiquadFilter(); hissLpf.type = 'lowpass'; hissLpf.Q.value = 0.707;

  input.connect(rumble1);
  rumble1.connect(rumble2);
  rumble2.connect(hum1);
  hum1.connect(hum2);
  hum2.connect(deEssNode);
  deEssNode.connect(hissShelf);
  hissShelf.connect(hissLpf);

  // —— 2) 场景声学模拟链（电话亭 / 收音机 / 对讲机 / 扩音器 / 车站广播 / 磁带 / 水下…） ——
  const sceneIn = hissLpf;
  const sceneDry = ctx.createGain();
  const sceneWet = ctx.createGain();

  const hp1 = ctx.createBiquadFilter(); hp1.type = 'highpass'; hp1.Q.value = 0.707;
  const hp2 = ctx.createBiquadFilter(); hp2.type = 'highpass'; hp2.Q.value = 0.707;
  const lp1 = ctx.createBiquadFilter(); lp1.type = 'lowpass'; lp1.Q.value = 0.707;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.Q.value = 0.707;
  const formant = ctx.createBiquadFilter(); formant.type = 'peaking';
  const drivePre = ctx.createGain();
  const shaper = ctx.createWaveShaper();
  shaper.oversample = '2x';
  const driveTrim = ctx.createGain();
  // 线路质感 / 复古碳粒颗粒支路（由 scene.texture 0..1 驱动，关闭时为 0 零底噪）
  const textureBand = ctx.createBiquadFilter(); textureBand.type = 'bandpass'; textureBand.frequency.value = 2600; textureBand.Q.value = 1.4;
  const textureShaper = ctx.createWaveShaper();
  const textureCurve = new Float32Array(512);
  for (let i = 0; i < 512; i++) {
    const x = (i / 511) * 2 - 1;
    // 温和偶次谐波与微量化台阶，营造电话/黑胶/磁带质感
    textureCurve[i] = Math.tanh(x * 3.4 + 0.28 * x * x * Math.sign(x)) * 0.85;
  }
  textureShaper.curve = textureCurve;
  const textureWet = ctx.createGain();
  textureWet.gain.value = 0;

  // 4 抽头物理早期反射网（极短 12–44ms 营造狭小电话亭玻璃反射；大值 38–165ms 营造车站/教堂大厅反射）
  const spaceDirect = ctx.createGain();
  const spaceWet = ctx.createGain();
  const spaceTone = ctx.createBiquadFilter(); spaceTone.type = 'lowpass'; spaceTone.frequency.value = 3400;
  const taps = [0.013, 0.023, 0.037, 0.059].map((t) => {
    const d = ctx.createDelay(0.45);
    d.delayTime.value = t;
    const g = ctx.createGain();
    g.gain.value = 0.26;
    return { d, g };
  });
  const spaceFb = ctx.createGain();
  spaceFb.gain.value = 0;

  sceneIn.connect(sceneDry);
  sceneDry.connect(output);

  sceneIn.connect(hp1);
  hp1.connect(hp2);
  hp2.connect(lp1);
  lp1.connect(lp2);
  lp2.connect(formant);
  formant.connect(drivePre);
  drivePre.connect(shaper);
  shaper.connect(driveTrim);

  driveTrim.connect(spaceDirect);
  spaceDirect.connect(sceneWet);
  driveTrim.connect(textureBand);
  textureBand.connect(textureShaper);
  textureShaper.connect(textureWet);
  textureWet.connect(sceneWet);
  for (const tap of taps) {
    driveTrim.connect(tap.d);
    tap.d.connect(tap.g);
    tap.g.connect(spaceTone);
  }
  spaceTone.connect(spaceWet);
  spaceWet.connect(sceneWet);
  // 适度反馈形成广播/教堂尾音（严格限幅 <= 0.58 防止自激）
  spaceTone.connect(spaceFb);
  spaceFb.connect(taps[taps.length - 1].d);

  sceneWet.connect(output);

  let lastDrive = -1;
  const allNodes = [
    input, output, rumble1, rumble2, hum1, hum2, deEssNode, hissShelf, hissLpf,
    sceneDry, sceneWet, hp1, hp2, lp1, lp2, formant, drivePre, shaper, driveTrim,
    textureBand, textureShaper, textureWet,
    spaceDirect, spaceWet, spaceTone, spaceFb,
    ...taps.flatMap((t) => [t.d, t.g])
  ];

  const apply = (rawPostFx) => {
    const pf = normalizePostFx(rawPostFx);
    const dn = pf.denoise;
    const sc = pf.scene;

    // 1) 降噪参数
    if (dn.on) {
      const rHz = clamp(dn.rumbleHz, 20, 260);
      rumble1.frequency.value = rHz;
      rumble2.frequency.value = rHz;
      if (dn.humMode === '50hz' || dn.humMode === '60hz') {
        const base = dn.humMode === '60hz' ? 60 : 50;
        hum1.type = 'notch'; hum1.frequency.value = base; hum1.Q.value = 16;
        hum2.type = 'notch'; hum2.frequency.value = base * 2; hum2.Q.value = 14;
      } else {
        hum1.type = 'peaking'; hum1.gain.value = 0;
        hum2.type = 'peaking'; hum2.gain.value = 0;
      }
      deEssNode.gain.value = -(dn.deEss * 10.5);
      hissShelf.gain.value = -(dn.hissCut * 12.0 * (0.4 + dn.amount * 0.6));
      hissLpf.frequency.value = 20000 - dn.hissCut * 8500;
    } else {
      rumble1.frequency.value = 16;
      rumble2.frequency.value = 16;
      hum1.type = 'peaking'; hum1.gain.value = 0;
      hum2.type = 'peaking'; hum2.gain.value = 0;
      deEssNode.gain.value = 0;
      hissShelf.gain.value = 0;
      hissLpf.frequency.value = 20000;
    }

    // 2) 场景声学模拟参数
    if (sc.on) {
      const mix = clamp(sc.mix, 0, 1);
      sceneDry.gain.value = 1 - mix;
      sceneWet.gain.value = mix;
      const hp = clamp(sc.hpFreq, 20, 4000);
      const lp = clamp(Math.max(hp + 120, sc.lpFreq), 260, 20000);
      hp1.frequency.value = hp;
      hp2.frequency.value = hp;
      lp1.frequency.value = lp;
      lp2.frequency.value = lp;
      formant.frequency.value = clamp(sc.midFreq, 180, 8000);
      formant.gain.value = clamp(sc.midGain, -15, 15);
      formant.Q.value = clamp(sc.midQ, 0.4, 8);

      const drv = clamp(sc.drive, 0, 1);
      if (Math.abs(drv - lastDrive) > 0.005) {
        shaper.curve = makeAnalogDriveCurve(drv);
        lastDrive = drv;
      }
      const pre = 1 + drv * 4.5;
      drivePre.gain.value = pre;
      // 电话/对讲机窄带滤波损失部分能量，适当做响度补偿保持混音一致
      const bandRatio = Math.max(0.22, Math.min(1, Math.log2(lp / Math.max(20, hp)) / 9));
      const bandMakeup = 1 + (1 - bandRatio) * 0.55;
      driveTrim.gain.value = Math.min(1.6, bandMakeup / Math.pow(pre, 0.48));

      const sp = clamp(sc.space, 0, 1);
      const isHall = sp > 0.58;
      const times = isHall
        ? [0.038, 0.073, 0.119, 0.174]
        : (sc.preset === 'cyber' ? [0.007, 0.011, 0.017, 0.023] : [0.011, 0.019, 0.031, 0.044]);
      taps.forEach((tap, idx) => {
        tap.d.delayTime.value = times[idx];
        tap.g.gain.value = [0.34, 0.28, 0.22, 0.17][idx];
      });
      spaceTone.frequency.value = isHall ? 4200 : Math.min(3600, lp);
      spaceDirect.gain.value = 1 - sp * 0.22;
      spaceWet.gain.value = sp * (isHall ? 0.62 : 0.48);
      spaceFb.gain.value = isHall ? Math.min(0.52, (sp - 0.5) * 0.95) : sp * 0.24;
      const tex = clamp(sc.texture, 0, 1);
      textureBand.frequency.value = clamp(sc.midFreq * 1.35, 900, Math.min(6200, lp));
      textureWet.gain.value = tex > 0.001 ? tex * 0.32 : 0;
    } else {
      sceneDry.gain.value = 1;
      sceneWet.gain.value = 0;
      hp1.frequency.value = 20; hp2.frequency.value = 20;
      lp1.frequency.value = 20000; lp2.frequency.value = 20000;
      formant.gain.value = 0;
      drivePre.gain.value = 1; driveTrim.gain.value = 1;
      textureWet.gain.value = 0;
      spaceDirect.gain.value = 1; spaceWet.gain.value = 0; spaceFb.gain.value = 0;
    }
  };

  apply(initialPostFx);

  return {
    input,
    output,
    apply,
    dispose() {
      for (const n of allNodes) {
        try { n.disconnect(); } catch {}
      }
    }
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 离线真实 FFT 频谱减法降噪（用于音频轨录音/导入片段的“一键频谱降噪”精修）
// ═══════════════════════════════════════════════════════════════════════════

function fftRadix2(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wRe = Math.cos(ang), wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j], uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

function biquadFilterOffline(samples, sampleRate, type, freq, q = 0.707) {
  const out = new Float32Array(samples.length);
  const w0 = (2 * Math.PI * clamp(freq, 15, sampleRate * 0.45)) / sampleRate;
  const cos = Math.cos(w0), sin = Math.sin(w0);
  const alpha = sin / (2 * Math.max(0.2, q));
  let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
  if (type === 'highpass') {
    b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  } else if (type === 'notch') {
    b0 = 1; b1 = -2 * cos; b2 = 1;
    a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
  }
  const nb0 = b0 / a0, nb1 = b1 / a0, nb2 = b2 / a0, na1 = a1 / a0, na2 = a2 / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x0 = samples[i];
    const y0 = nb0 * x0 + nb1 * x1 + nb2 * x2 - na1 * y1 - na2 * y2;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0;
    out[i] = y0;
  }
  return out;
}

/**
 * 对单声道 PCM Float32Array 执行 STFT 频谱减法 + 维纳平滑降噪（纯 JS，实时/测试通用）。
 */
export function spectralDenoiseMono(inputSamples, sampleRate = 44100, options = {}) {
  const amount = clamp(options.amount ?? 0.65, 0, 1);
  const rumbleHz = clamp(options.rumbleHz ?? 80, 0, 260);
  const humMode = HUM_MODES.includes(options.humMode) ? options.humMode : 'off';
  const N = inputSamples.length;
  if (N < 1024 || amount <= 0.01) return new Float32Array(inputSamples);

  let pre = new Float32Array(inputSamples);
  if (rumbleHz > 22) pre = biquadFilterOffline(pre, sampleRate, 'highpass', rumbleHz, 0.707);
  if (humMode === '50hz' || humMode === '60hz') {
    const f0 = humMode === '60hz' ? 60 : 50;
    pre = biquadFilterOffline(pre, sampleRate, 'notch', f0, 16);
    pre = biquadFilterOffline(pre, sampleRate, 'notch', f0 * 2, 14);
  }

  const fftSize = 1024;
  const hop = 256;
  const bins = fftSize / 2 + 1;
  const win = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / fftSize));

  const frameStarts = [];
  for (let pos = 0; pos + fftSize <= N; pos += hop) frameStarts.push(pos);
  if (!frameStarts.length) return pre;

  // 第 1 遍：计算所有帧幅度谱并找出最安静 15% 帧作为底噪谱估计
  const energies = new Float32Array(frameStarts.length);
  const frameMags = new Array(frameStarts.length);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);

  for (let f = 0; f < frameStarts.length; f++) {
    const start = frameStarts[f];
    let e = 0;
    for (let i = 0; i < fftSize; i++) {
      const v = pre[start + i] * win[i];
      re[i] = v; im[i] = 0; e += v * v;
    }
    energies[f] = e;
    fftRadix2(re, im, false);
    const mag = new Float32Array(bins);
    for (let k = 0; k < bins; k++) mag[k] = Math.hypot(re[k], im[k]);
    frameMags[f] = mag;
  }

  const order = Array.from({ length: frameStarts.length }, (_, i) => i).sort((a, b) => energies[a] - energies[b]);
  const noiseCount = Math.max(1, Math.min(frameStarts.length, Math.ceil(frameStarts.length * 0.16)));
  const noiseProfile = new Float32Array(bins);
  for (let idx = 0; idx < noiseCount; idx++) {
    const mag = frameMags[order[idx]];
    for (let k = 0; k < bins; k++) noiseProfile[k] += mag[k];
  }
  for (let k = 0; k < bins; k++) noiseProfile[k] /= noiseCount;

  // 第 2 遍：维纳频谱增益 + 时间平滑（消除“音乐噪声”） + COLA 重叠相加
  const out = new Float32Array(N);
  const norm = new Float32Array(N);
  const prevGain = new Float32Array(bins).fill(1);
  const overSub = 1.0 + amount * 2.2;
  const gainFloor = Math.max(0.04, 0.30 - amount * 0.24);
  const smoothAlpha = 0.55;

  for (let f = 0; f < frameStarts.length; f++) {
    const start = frameStarts[f];
    for (let i = 0; i < fftSize; i++) { re[i] = pre[start + i] * win[i]; im[i] = 0; }
    fftRadix2(re, im, false);

    for (let k = 0; k < bins; k++) {
      const mag = Math.hypot(re[k], im[k]);
      const nMag = noiseProfile[k] * overSub;
      const snrPow = Math.max(0, (mag * mag - nMag * nMag) / (mag * mag + 1e-12));
      const rawG = Math.max(gainFloor, snrPow);
      const g = smoothAlpha * prevGain[k] + (1 - smoothAlpha) * rawG;
      prevGain[k] = g;
      re[k] *= g;
      im[k] *= g;
      if (k > 0 && k < fftSize / 2) {
        re[fftSize - k] *= g;
        im[fftSize - k] *= g;
      }
    }

    fftRadix2(re, im, true);
    for (let i = 0; i < fftSize; i++) {
      const w = win[i];
      out[start + i] += re[i] * w;
      norm[start + i] += w * w;
    }
  }

  for (let i = 0; i < N; i++) {
    if (norm[i] > 1e-5) out[i] /= norm[i];
    else out[i] = pre[i];
    if (out[i] > 0.995) out[i] = 0.995;
    else if (out[i] < -0.995) out[i] = -0.995;
  }
  return out;
}

/** 对 Web Audio AudioBuffer 执行多声道离线频谱降噪，返回新 AudioBuffer。 */
export function denoiseAudioBuffer(ctx, buffer, options = {}) {
  const chCount = buffer.numberOfChannels;
  const outBuf = ctx.createBuffer(chCount, buffer.length, buffer.sampleRate);
  for (let c = 0; c < chCount; c++) {
    const cleaned = spectralDenoiseMono(buffer.getChannelData(c), buffer.sampleRate, options);
    outBuf.getChannelData(c).set(cleaned);
  }
  return outBuf;
}
