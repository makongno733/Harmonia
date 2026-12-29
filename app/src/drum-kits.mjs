// 独立 Web Audio DSP 风格鼓组引擎
// 为 metal-kit / djent-metal-kit / fusion-kit / rock-room-kit / jazz-brush-kit / electronic-kit / tr808-kit
// 提供真正风格各异的瞬态、鼓腔共振、镲片金属谐波与房间感（不依赖额外大型 SF2 文件）。
// standard-kit 继续走内置 SF2 采样，保证现有工程声音不变。

export const CUSTOM_DRUM_KIT_IDS = Object.freeze([
  'metal-kit',
  'djent-metal-kit',
  'fusion-kit',
  'rock-room-kit',
  'jazz-brush-kit',
  'electronic-kit',
  'tr808-kit'
]);

const CUSTOM_KIT_SET = new Set(CUSTOM_DRUM_KIT_IDS);

export function isCustomDrumKit(voiceId) {
  return CUSTOM_KIT_SET.has(voiceId);
}

// Per-kit acoustic / DSP character presets
export const DRUM_KIT_PROFILES = Object.freeze({
  'metal-kit': {
    label: '金属双踩鼓组',
    drive: 1.8,
    kick:  { fStart: 210, fMid: 68, fEnd: 46, pitchDec: 0.055, bodyDec: 0.24, clickFreq: 3800, clickGain: 0.92, clickDec: 0.018, level: 0.98 },
    snare: { tone: 205, toneEnd: 138, toneDec: 0.11, toneGain: 0.56, noiseFreq: 3400, noiseQ: 1.1, noiseDec: 0.20, noiseGain: 0.92, ringFreq: 690, ringGain: 0.12, level: 0.96 },
    rim:   { freq: 1120, dec: 0.04, level: 0.72 },
    clap:  { freq: 1650, dec: 0.16, level: 0.78 },
    hat:   { hp: 8200, bp: 10800, closedDec: 0.042, openDec: 0.34, level: 0.54 },
    tom:   { baseScale: 0.88, pitchDrop: 0.56, dec: 0.32, clickGain: 0.42, level: 0.86 },
    ride:  { base: 520, hp: 6400, dec: 0.78, bellGain: 0.56, level: 0.56 },
    crash: { hp: 4200, bp: 7600, dec: 1.15, chinaBoost: 1.15, level: 0.68 },
    perc:  { level: 0.56 }
  },
  'djent-metal-kit': {
    label: '现代重金属鼓',
    drive: 2.3,
    kick:  { fStart: 260, fMid: 74, fEnd: 50, pitchDec: 0.036, bodyDec: 0.16, clickFreq: 4900, clickGain: 1.05, clickDec: 0.012, level: 1.0 },
    snare: { tone: 245, toneEnd: 162, toneDec: 0.085, toneGain: 0.62, noiseFreq: 4200, noiseQ: 1.35, noiseDec: 0.155, noiseGain: 0.96, ringFreq: 860, ringGain: 0.18, level: 0.98 },
    rim:   { freq: 1380, dec: 0.032, level: 0.78 },
    clap:  { freq: 1900, dec: 0.13, level: 0.82 },
    hat:   { hp: 9200, bp: 11800, closedDec: 0.032, openDec: 0.25, level: 0.50 },
    tom:   { baseScale: 0.94, pitchDrop: 0.62, dec: 0.22, clickGain: 0.58, level: 0.88 },
    ride:  { base: 590, hp: 7200, dec: 0.62, bellGain: 0.72, level: 0.56 },
    crash: { hp: 4800, bp: 8500, dec: 0.78, chinaBoost: 1.28, level: 0.66 },
    perc:  { level: 0.56 }
  },
  'fusion-kit': {
    label: '融合爵士鼓组',
    drive: 1.08,
    kick:  { fStart: 162, fMid: 76, fEnd: 52, pitchDec: 0.075, bodyDec: 0.26, clickFreq: 2100, clickGain: 0.34, clickDec: 0.022, level: 0.88 },
    snare: { tone: 232, toneEnd: 168, toneDec: 0.10, toneGain: 0.58, noiseFreq: 2950, noiseQ: 0.85, noiseDec: 0.19, noiseGain: 0.74, ringFreq: 540, ringGain: 0.15, level: 0.88 },
    rim:   { freq: 1260, dec: 0.048, level: 0.76 },
    clap:  { freq: 1450, dec: 0.14, level: 0.65 },
    hat:   { hp: 7400, bp: 9800, closedDec: 0.052, openDec: 0.38, level: 0.50 },
    tom:   { baseScale: 1.18, pitchDrop: 0.34, dec: 0.38, clickGain: 0.24, level: 0.84 },
    ride:  { base: 465, hp: 5600, dec: 1.05, bellGain: 0.78, level: 0.62 },
    crash: { hp: 3800, bp: 6800, dec: 1.35, chinaBoost: 0.9, level: 0.58 },
    perc:  { level: 0.62 }
  },
  'rock-room-kit': {
    label: '摇滚房间鼓组',
    drive: 1.4,
    kick:  { fStart: 175, fMid: 66, fEnd: 45, pitchDec: 0.07, bodyDec: 0.36, clickFreq: 2700, clickGain: 0.52, clickDec: 0.024, level: 0.96 },
    snare: { tone: 185, toneEnd: 128, toneDec: 0.14, toneGain: 0.58, noiseFreq: 2500, noiseQ: 0.75, noiseDec: 0.34, noiseGain: 0.86, ringFreq: 480, ringGain: 0.10, level: 0.94 },
    rim:   { freq: 980, dec: 0.055, level: 0.70 },
    clap:  { freq: 1380, dec: 0.22, level: 0.75 },
    hat:   { hp: 6800, bp: 9200, closedDec: 0.058, openDec: 0.44, level: 0.52 },
    tom:   { baseScale: 0.84, pitchDrop: 0.46, dec: 0.42, clickGain: 0.28, level: 0.86 },
    ride:  { base: 440, hp: 5200, dec: 0.95, bellGain: 0.48, level: 0.54 },
    crash: { hp: 3600, bp: 6600, dec: 1.55, chinaBoost: 1.0, level: 0.66 },
    perc:  { level: 0.56 }
  },
  'jazz-brush-kit': {
    label: '爵士刷鼓',
    drive: 1.0,
    kick:  { fStart: 128, fMid: 64, fEnd: 48, pitchDec: 0.09, bodyDec: 0.34, clickFreq: 1400, clickGain: 0.14, clickDec: 0.028, level: 0.74 },
    snare: { tone: 196, toneEnd: 152, toneDec: 0.09, toneGain: 0.22, noiseFreq: 2200, noiseQ: 0.55, noiseDec: 0.36, noiseGain: 0.62, ringFreq: 420, ringGain: 0.04, level: 0.76, brush: true },
    rim:   { freq: 1080, dec: 0.045, level: 0.58 },
    clap:  { freq: 1250, dec: 0.12, level: 0.46 },
    hat:   { hp: 6200, bp: 8600, closedDec: 0.068, openDec: 0.42, level: 0.40 },
    tom:   { baseScale: 1.12, pitchDrop: 0.28, dec: 0.44, clickGain: 0.12, level: 0.68 },
    ride:  { base: 410, hp: 4800, dec: 1.35, bellGain: 0.44, level: 0.58 },
    crash: { hp: 3400, bp: 6000, dec: 1.45, chinaBoost: 0.72, level: 0.48 },
    perc:  { level: 0.48 }
  },
  'electronic-kit': {
    label: '电子鼓组',
    drive: 1.45,
    kick:  { fStart: 220, fMid: 62, fEnd: 42, pitchDec: 0.065, bodyDec: 0.30, clickFreq: 3200, clickGain: 0.62, clickDec: 0.015, level: 0.98 },
    snare: { tone: 220, toneEnd: 120, toneDec: 0.10, toneGain: 0.65, noiseFreq: 3600, noiseQ: 1.2, noiseDec: 0.18, noiseGain: 0.88, ringFreq: 610, ringGain: 0.08, level: 0.92 },
    rim:   { freq: 1520, dec: 0.028, level: 0.74 },
    clap:  { freq: 1850, dec: 0.20, level: 0.88 },
    hat:   { hp: 8600, bp: 11200, closedDec: 0.045, openDec: 0.36, level: 0.52 },
    tom:   { baseScale: 1.05, pitchDrop: 0.68, dec: 0.26, clickGain: 0.32, level: 0.84 },
    ride:  { base: 640, hp: 7000, dec: 0.72, bellGain: 0.62, level: 0.48 },
    crash: { hp: 5000, bp: 8200, dec: 0.95, chinaBoost: 0.95, level: 0.56 },
    perc:  { level: 0.62 }
  },
  'tr808-kit': {
    label: 'TR-808 鼓机',
    drive: 1.32,
    kick:  { fStart: 165, fMid: 56, fEnd: 38, pitchDec: 0.085, bodyDec: 0.78, clickFreq: 1800, clickGain: 0.28, clickDec: 0.014, level: 1.0, sub808: true },
    snare: { tone: 192, toneEnd: 135, toneDec: 0.14, toneGain: 0.68, noiseFreq: 2800, noiseQ: 0.9, noiseDec: 0.21, noiseGain: 0.78, ringFreq: 330, ringGain: 0.12, level: 0.90 },
    rim:   { freq: 1680, dec: 0.024, level: 0.72 },
    clap:  { freq: 1620, dec: 0.24, level: 0.94 },
    hat:   { hp: 9000, bp: 11500, closedDec: 0.048, openDec: 0.46, level: 0.48 },
    tom:   { baseScale: 0.92, pitchDrop: 0.52, dec: 0.40, clickGain: 0.18, level: 0.86 },
    ride:  { base: 540, hp: 6800, dec: 0.68, bellGain: 0.52, level: 0.44 },
    crash: { hp: 5200, bp: 8400, dec: 1.05, chinaBoost: 0.9, level: 0.52 },
    perc:  { level: 0.68 }
  }
});

// Cache noise buffer per AudioContext
const _noiseCache = new WeakMap();
function getNoiseBuffer(ctx, seed = 42) {
  let map = _noiseCache.get(ctx);
  if (!map) { map = new Map(); _noiseCache.set(ctx, map); }
  const key = seed & 0xff;
  let buf = map.get(key);
  if (!buf) {
    const len = Math.ceil(ctx.sampleRate * 1.8);
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let s = (seed * 1664525 + 1013904223) | 0;
    for (let i = 0; i < len; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      data[i] = (s >>> 0) / 2147483648 - 1;
    }
    map.set(key, buf);
  }
  return buf;
}

const _driveCurves = new Map();
function getDriveCurve(amount) {
  const key = Math.round(amount * 20);
  let curve = _driveCurves.get(key);
  if (!curve) {
    const n = 256;
    curve = new Float32Array(n);
    const k = Math.max(1, amount);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * k) / Math.tanh(k);
    }
    _driveCurves.set(key, curve);
  }
  return curve;
}

function tomFreqForPitch(pitch, scale) {
  const base = { 41: 86, 43: 102, 45: 122, 47: 146, 48: 172, 50: 204 }[pitch] || 130;
  return base * scale;
}

const _drumDriveBusCache = new WeakMap();
function getSharedDrumDriveBus(ctx, destination, drive) {
  if (!destination || drive <= 1.05 || typeof ctx?.createWaveShaper !== 'function') return destination;
  let byDrive = _drumDriveBusCache.get(destination);
  if (!byDrive) {
    byDrive = new Map();
    _drumDriveBusCache.set(destination, byDrive);
  }
  const key = Math.round(drive * 20);
  let bus = byDrive.get(key);
  if (!bus) {
    bus = ctx.createWaveShaper();
    bus.curve = getDriveCurve(drive);
    bus.oversample = 'none';
    bus.connect(destination);
    byDrive.set(key, bus);
  }
  return bus;
}

export function spawnDrumKitVoice(ctx, kitId, event, when, _duration, destination) {
  const profile = DRUM_KIT_PROFILES[kitId];
  if (!profile) return null;

  const now = Math.max(when, ctx.currentTime);
  const pitch = Math.round(Number(event.pitch ?? 36));
  const vel = Math.max(0.08, Math.min(1.0, Number(event.velocity ?? 0.8)));
  const trim = Number(event.trim ?? 1);
  const sources = [];
  const nodes = [];

  const out = ctx.createGain();
  out.gain.value = Math.max(0.0001, vel * trim * 0.82);
  nodes.push(out);

  const targetBus = getSharedDrumDriveBus(ctx, destination, profile.drive);
  out.connect(targetBus);
  const bus = out;

  const mkOsc = (type, freq) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    sources.push(o);
    return o;
  };
  const mkNoise = (seedOffset = 0) => {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx, pitch * 17 + seedOffset);
    sources.push(src);
    return src;
  };
  const mkFilter = (type, freq, Q = 1) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, now);
    f.Q.setValueAtTime(Q, now);
    nodes.push(f);
    return f;
  };
  const mkGain = (val = 0.0001) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(val, now);
    nodes.push(g);
    return g;
  };

  let end = now + 0.35;

  if (pitch === 35 || pitch === 36) {
    // ── KICK ──
    const k = profile.kick;
    const altShift = pitch === 35 ? 0.92 : 1.0;
    const osc = mkOsc('sine', k.fStart * altShift);
    osc.frequency.exponentialRampToValueAtTime(k.fMid * altShift, now + k.pitchDec * 0.55);
    osc.frequency.exponentialRampToValueAtTime(k.fEnd * altShift, now + k.bodyDec * 0.72);
    const bodyG = mkGain(0.0001);
    bodyG.gain.linearRampToValueAtTime(k.level, now + 0.003);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, now + k.bodyDec);
    osc.connect(bodyG);
    bodyG.connect(bus);

    if (k.sub808) {
      const sub = mkOsc('triangle', k.fEnd * altShift * 1.02);
      const subLp = mkFilter('lowpass', 180, 0.7);
      const subG = mkGain(0.0001);
      subG.gain.linearRampToValueAtTime(0.45, now + 0.008);
      subG.gain.exponentialRampToValueAtTime(0.0001, now + k.bodyDec * 1.15);
      sub.connect(subLp);
      subLp.connect(subG);
      subG.connect(bus);
    }

    // Beater click transient
    const click = mkNoise(3);
    const clickBp = mkFilter('bandpass', k.clickFreq, 2.2);
    const clickG = mkGain(0.0001);
    clickG.gain.linearRampToValueAtTime(k.clickGain * (0.55 + 0.45 * vel), now + 0.001);
    clickG.gain.exponentialRampToValueAtTime(0.0001, now + k.clickDec);
    click.connect(clickBp);
    clickBp.connect(clickG);
    clickG.connect(bus);

    end = now + Math.max(k.bodyDec, k.sub808 ? k.bodyDec * 1.18 : 0.25) + 0.04;
  } else if (pitch === 38 || pitch === 40) {
    // ── SNARE ──
    const s = profile.snare;
    const tight = pitch === 40 ? 1.14 : 1.0;

    // Shell body tone
    const body = mkOsc('triangle', s.tone * tight);
    body.frequency.exponentialRampToValueAtTime(s.toneEnd * tight, now + s.toneDec);
    const bodyG = mkGain(0.0001);
    bodyG.gain.linearRampToValueAtTime(s.toneGain * s.level, now + 0.002);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, now + s.toneDec + 0.02);
    body.connect(bodyG);
    bodyG.connect(bus);

    // Metallic shell overtone ring (important for metal & fusion snares)
    if (s.ringGain > 0.02) {
      const ring = mkOsc('sine', s.ringFreq * tight);
      const ringG = mkGain(0.0001);
      ringG.gain.linearRampToValueAtTime(s.ringGain * s.level, now + 0.003);
      ringG.gain.exponentialRampToValueAtTime(0.0001, now + s.toneDec * 1.45);
      ring.connect(ringG);
      ringG.connect(bus);
    }

    // Snare wires / brush sweep
    const nSrc = mkNoise(11);
    const nFilter = mkFilter(s.brush ? 'bandpass' : 'highpass', s.noiseFreq * (s.brush ? 1 : 0.55), s.noiseQ);
    const nPeak = mkFilter('bandpass', s.noiseFreq * tight, s.brush ? 0.6 : 0.9);
    const nG = mkGain(0.0001);
    if (s.brush) {
      nG.gain.linearRampToValueAtTime(s.noiseGain * s.level * 0.75, now + 0.022);
      nG.gain.exponentialRampToValueAtTime(0.0001, now + s.noiseDec);
    } else {
      nG.gain.linearRampToValueAtTime(s.noiseGain * s.level, now + 0.002);
      nG.gain.exponentialRampToValueAtTime(0.0001, now + s.noiseDec);
    }
    nSrc.connect(nFilter);
    nFilter.connect(nPeak);
    nPeak.connect(nG);
    nG.connect(bus);

    end = now + Math.max(s.noiseDec, s.toneDec * 1.5) + 0.05;
  } else if (pitch === 37) {
    // ── RIMSHOT / SIDE STICK ──
    const r = profile.rim;
    const o1 = mkOsc('triangle', r.freq);
    o1.frequency.exponentialRampToValueAtTime(r.freq * 0.62, now + r.dec);
    const g1 = mkGain(0.0001);
    g1.gain.linearRampToValueAtTime(r.level * 0.75, now + 0.001);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + r.dec);
    o1.connect(g1);
    g1.connect(bus);

    const n = mkNoise(19);
    const f = mkFilter('bandpass', r.freq * 2.1, 2.4);
    const g2 = mkGain(0.0001);
    g2.gain.linearRampToValueAtTime(r.level * 0.65, now + 0.001);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + r.dec * 0.8);
    n.connect(f);
    f.connect(g2);
    g2.connect(bus);

    end = now + r.dec + 0.04;
  } else if (pitch === 39) {
    // ── CLAP (multi-burst) ──
    const c = profile.clap;
    const n = mkNoise(23);
    const f = mkFilter('bandpass', c.freq, 1.5);
    const g = mkGain(0.0001);
    const offsets = [0, 0.011, 0.022, 0.032];
    offsets.forEach((off, idx) => {
      const peak = idx === 3 ? c.level * 0.92 : c.level * 0.56;
      const decayEnd = idx === 3
        ? now + off + Math.max(0.02, c.dec)
        : Math.min(now + off + 0.018, now + offsets[idx + 1] - 0.001);
      g.gain.setValueAtTime(0.0001, now + off);
      g.gain.linearRampToValueAtTime(peak, now + off + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, Math.max(now + off + 0.003, decayEnd));
    });
    n.connect(f);
    f.connect(g);
    g.connect(bus);

    end = now + 0.04 + c.dec + 0.04;
  } else if (pitch === 42 || pitch === 44 || pitch === 46) {
    // ── HI-HAT (Closed / Pedal / Open) ──
    const h = profile.hat;
    const isOpen = pitch === 46;
    const dec = pitch === 44 ? h.closedDec * 1.45 : isOpen ? h.openDec : h.closedDec;
    const src = mkNoise(pitch);
    const hp = mkFilter('highpass', h.hp, 0.8);
    const bp = mkFilter('bandpass', h.bp, 1.15);
    const g = mkGain(0.0001);
    g.gain.linearRampToValueAtTime(h.level * (isOpen ? 0.92 : 0.85), now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dec);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(bus);

    // Subtle metallic sheen harmonic
    const metal = mkOsc('square', h.bp * 0.31);
    const mHp = mkFilter('highpass', h.hp * 0.85, 1.2);
    const mG = mkGain(0.0001);
    mG.gain.linearRampToValueAtTime(h.level * 0.12, now + 0.001);
    mG.gain.exponentialRampToValueAtTime(0.0001, now + dec * 0.8);
    metal.connect(mHp);
    mHp.connect(mG);
    mG.connect(bus);

    end = now + dec + 0.05;
  } else if ([41, 43, 45, 47, 48, 50].includes(pitch)) {
    // ── TOMS ──
    const t = profile.tom;
    const f0 = tomFreqForPitch(pitch, t.baseScale);
    const osc = mkOsc('sine', f0 * (1 + t.pitchDrop));
    osc.frequency.exponentialRampToValueAtTime(f0, now + t.dec * 0.42);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.84, now + t.dec);
    const g = mkGain(0.0001);
    g.gain.linearRampToValueAtTime(t.level * 0.9, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t.dec);
    osc.connect(g);
    g.connect(bus);

    // Stick attack
    const atk = mkNoise(pitch + 31);
    const atkF = mkFilter('bandpass', f0 * 6.5, 1.6);
    const atkG = mkGain(0.0001);
    atkG.gain.linearRampToValueAtTime(t.clickGain * t.level, now + 0.001);
    atkG.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    atk.connect(atkF);
    atkF.connect(atkG);
    atkG.connect(bus);

    end = now + t.dec + 0.05;
  } else if (pitch === 51 || pitch === 53 || pitch === 59) {
    // ── RIDE / RIDE BELL ──
    const r = profile.ride;
    const isBell = pitch === 53;
    const dec = isBell ? r.dec * 0.72 : r.dec * (pitch === 59 ? 1.15 : 1.0);
    const src = mkNoise(pitch + 7);
    const hp = mkFilter('highpass', r.hp, 0.9);
    const bp = mkFilter('bandpass', isBell ? 4200 : 7800, isBell ? 2.8 : 1.1);
    const g = mkGain(0.0001);
    g.gain.linearRampToValueAtTime(r.level * (isBell ? 0.55 : 0.72), now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dec);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(bus);

    // Ping / bell partials
    [1, 1.48, 2.71].forEach((ratio, idx) => {
      const pOsc = mkOsc('triangle', r.base * ratio * (isBell ? 1.65 : 1.25));
      const pG = mkGain(0.0001);
      const amp = r.level * r.bellGain * (isBell ? 0.42 : 0.16) / (idx + 1);
      pG.gain.linearRampToValueAtTime(amp, now + 0.001);
      pG.gain.exponentialRampToValueAtTime(0.0001, now + dec * (0.45 + idx * 0.1));
      pOsc.connect(pG);
      pG.connect(bus);
    });

    end = now + dec + 0.06;
  } else if (pitch === 49 || pitch === 52 || pitch === 55 || pitch === 57) {
    // ── CRASH / CHINA / SPLASH ──
    const c = profile.crash;
    const isChina = pitch === 52;
    const isSplash = pitch === 55;
    const dec = isSplash ? c.dec * 0.48 : isChina ? c.dec * 0.85 : c.dec * (pitch === 57 ? 1.12 : 1.0);
    const src = mkNoise(pitch + 13);
    const hp = mkFilter('highpass', isChina ? c.hp * 0.78 : c.hp, 0.7);
    const bp = mkFilter('bandpass', isChina ? 2900 : c.bp, isChina ? 2.1 : 0.7);
    const g = mkGain(0.0001);
    const lvl = c.level * (isChina ? c.chinaBoost : isSplash ? 0.82 : 1.0);
    g.gain.linearRampToValueAtTime(Math.min(1.0, lvl), now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dec);
    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(bus);

    if (isChina) {
      // Trashy metallic china resonance
      const ch = mkOsc('sawtooth', 392);
      const chF = mkFilter('bandpass', 2400, 3.2);
      const chG = mkGain(0.0001);
      chG.gain.linearRampToValueAtTime(lvl * 0.22, now + 0.002);
      chG.gain.exponentialRampToValueAtTime(0.0001, now + dec * 0.65);
      ch.connect(chF);
      chF.connect(chG);
      chG.connect(bus);
    }

    end = now + dec + 0.08;
  } else if (pitch === 56) {
    // ── COWBELL ──
    const lvl = profile.perc.level * 0.72;
    const bp = mkFilter('bandpass', 920, 3.4);
    const g = mkGain(0.0001);
    g.gain.linearRampToValueAtTime(lvl, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    bp.connect(g);
    g.connect(bus);
    [545, 818].forEach((freq) => {
      const o = mkOsc('square', freq);
      o.connect(bp);
    });
    end = now + 0.28;
  } else {
    // ── PERCUSSION / TAMBOURINE ──
    const lvl = profile.perc.level * 0.66;
    const src = mkNoise(pitch + 47);
    const bp = mkFilter('bandpass', 3200 + ((pitch * 211) % 3400), 1.8);
    const g = mkGain(0.0001);
    g.gain.linearRampToValueAtTime(lvl, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    src.connect(bp);
    bp.connect(g);
    g.connect(bus);
    end = now + 0.18;
  }

  for (const src of sources) {
    try { src.start(now); src.stop(end + 0.02); } catch {}
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const s of sources) { try { s.stop(); } catch {} try { s.disconnect(); } catch {} }
    for (const n of nodes) { try { n.disconnect(); } catch {} }
  };
  if (sources[0]) sources[0].onended = dispose;

  return {
    stop() {
      if (disposed) return;
      try {
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setTargetAtTime(0.0001, t, 0.01);
        for (const s of sources) { try { s.stop(t + 0.04); } catch {} }
      } catch {}
    },
    end
  };
}
