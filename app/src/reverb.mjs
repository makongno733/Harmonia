// 混响总线：用固定种子生成冲激响应，保证实时试听与离线导出得到同一混响。
// 不依赖任何外部音频素材，也不引入原生依赖。

function seededRandom(seed) {
  let state = seed | 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    return (state >>> 0) / 2147483648 - 1;
  };
}

// 指数衰减噪声 + 一阶低通（让高频比低频衰减更快，接近真实房间）。
export function buildImpulseResponse(ctx, { seconds = 2.4, decay = 3.1, damping = 0.35, seed = 11, predelay = 0.006, width = 1, metallic = 0, gate = 0 } = {}) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.round(seconds * rate));
  const impulse = ctx.createBuffer(2, length, rate);
  // damping = 0 → 明亮无低通 (alpha = 1)；damping = 1 → 强低通暗沉 (alpha = 0.12，绝不静音)
  // 同时按一阶低通噪声方差归一化，保持不同阻尼档位响度稳定且留足早期反射/金属尖峰动态余量
  const damp = Math.max(0, Math.min(1, Number.isFinite(damping) ? damping : 0.35));
  const alpha = 1 - damp * 0.88;
  const norm = Math.min(1, 0.46 / Math.sqrt(alpha / (2 - alpha)));
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    const random = seededRandom(seed + channel * 977);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const t = i / rate;
      const envelope = Math.exp(-decay * t);
      const noise = random();
      previous = previous * (1 - alpha) + noise * alpha;
      data[i] = previous * norm * envelope * (channel === 0 ? 1 : (0.35 + 0.65 * width));
    }
    // 金属感：叠加几根稀疏的早期反射（弹簧、板式、箱体的“金属味”）
    if (metallic > 0) {
      const taps = 9;
      let tapSeed = seededRandom(seed + 601 + channel * 71);
      for (let tap = 0; tap < taps; tap += 1) {
        const at = Math.round((0.002 + Math.abs(tapSeed()) * 0.055 + tap * 0.003) * rate);
        const amount = metallic * (1.05 - tap * 0.07) * (0.75 + 0.25 * Math.abs(tapSeed()));
        if (at >= 0 && at < length && amount > 0) data[at] += amount;
      }
    }
    // 门限：在指定长度处快速收掉尾巴（80 年代门限混响）
    if (gate > 0) {
      const cut = Math.round(length * Math.max(0.08, 1 - gate * 0.55));
      const fade = Math.min(cut, Math.max(1, Math.round(rate * 0.06)));
      for (let i = cut - fade; i < cut; i += 1) data[i] *= (cut - i) / fade;
      data.fill(0, cut);
    }
    // 前 6 ms 预延迟，避免混响盖住起音
    const preDelay = Math.round(Math.max(0, predelay) * rate);
    if (preDelay < length) {
      for (let i = length - 1; i >= preDelay; i--) data[i] = data[i - preDelay];
      for (let i = 0; i < preDelay; i++) data[i] = 0;
    }
  }
  return impulse;
}

// 六种单块混响：房间 / 大厅 / 板式 / 箱体 / 弹簧 / 门限。
// 每种给一套“起来就能用”的参数，尺寸再乘上小/中/大的系数。
export const REVERB_MODELS = Object.freeze([
  { id: 'room', name: '房间', en: 'Room', best: '鼓组 / 键盘 / 贝斯', seconds: 1.1, decay: 4.2, damping: 0.45, predelay: 0.008, width: 0.85, level: 0.85, metallic: 0, gate: 0 },
  { id: 'hall', name: '大厅', en: 'Hall', best: '人声 / 弦乐', seconds: 3.2, decay: 2.3, damping: 0.3, predelay: 0.028, width: 1, level: 0.8, metallic: 0, gate: 0 },
  { id: 'plate', name: '板式', en: 'Plate', best: '人声 / 钢琴', seconds: 2.4, decay: 2.6, damping: 0.15, predelay: 0.002, width: 1, level: 0.8, metallic: 0.25, gate: 0 },
  { id: 'chamber', name: '箱体', en: 'Chamber', best: '吉他 / 木管', seconds: 1.4, decay: 3.2, damping: 0.5, predelay: 0.014, width: 0.9, level: 0.8, metallic: 0.15, gate: 0 },
  { id: 'spring', name: '弹簧', en: 'Spring', best: '吉他 / 复古键盘', seconds: 1.6, decay: 3.4, damping: 0.25, predelay: 0.004, width: 0.8, level: 0.75, metallic: 0.8, gate: 0 },
  { id: 'gate', name: '门限', en: 'Gated', best: '鼓组 / 合成', seconds: 0.55, decay: 6, damping: 0.35, predelay: 0.006, width: 0.95, level: 0.9, metallic: 0.1, gate: 1 }
]);

export const REVERB_SIZES = Object.freeze([
  { id: 'small', name: '小', seconds: 0.62, decay: 1.18 },
  { id: 'medium', name: '中', seconds: 1, decay: 1 },
  { id: 'large', name: '大', seconds: 1.62, decay: 0.84 }
]);

/** 按型号 + 尺寸算出一套参数（编辑器用它填初始值）。 */
export function reverbModelParams(modelId = 'plate', sizeId = 'medium') {
  const model = REVERB_MODELS.find((item) => item.id === modelId) || REVERB_MODELS[2];
  const size = REVERB_SIZES.find((item) => item.id === sizeId) || REVERB_SIZES[1];
  return {
    model: model.id,
    size: size.id,
    seconds: Math.min(6, +(model.seconds * size.seconds).toFixed(2)),
    decay: Math.min(8, +(model.decay * size.decay).toFixed(2)),
    damping: model.damping,
    predelay: model.predelay,
    width: model.width,
    level: model.level,
    metallic: model.metallic,
    gate: model.gate,
    ...(model.id === 'room' || model.id === 'hall' ? { reflectionModel: 'image' } : {}),
    ...(model.id === 'plate' ? { plateModel: 'fdn' } : {})
  };
}

export const REVERB_PRESETS = Object.freeze({
  small: { name: '小房间', seconds: 0.8, decay: 5.0, damping: 0.5, predelay: 0.004, width: 0.8, level: 0.85 },
  studio: { name: '录音室', seconds: 1.6, decay: 3.8, damping: 0.4, predelay: 0.012, width: 0.9, level: 0.85 },
  plate: { name: '板式', seconds: 2.2, decay: 2.6, damping: 0.18, predelay: 0.002, width: 1, level: 0.8 },
  hall: { name: '大厅', seconds: 3.4, decay: 2.2, damping: 0.3, predelay: 0.03, width: 1, level: 0.8 }
});

/**
 * 弹簧混响：真的靠“色散”发声，不是拿一段噪声卷积。
 *
 * 结构是经典弹簧模型：几条延迟线 + 每条线串一挂全通滤波器（不同频率跑得快慢不同，
 * 于是敲一下会听到“boing”的金属色散），再经阻尼低通回到自己的输入端。
 * 反馈量按 RT60 反推：g = 10^(-3 * 延迟 / 秒数)。
 */
export function createSpringReverb(ctx, destination, options = {}) {
  const seconds = Math.max(0.2, Math.min(6, Number(options.seconds) || 1.6));
  const level = Number.isFinite(options.level) ? options.level : 0.8;
  const damping = Math.max(0, Math.min(1, Number(options.damping) ?? 0.25));
  const input = ctx.createGain();
  input.gain.value = 1;
  const returnGain = ctx.createGain();
  returnGain.gain.value = level;
  const nodes = [input, returnGain];
  const lines = [0.0371, 0.0417, 0.0473, 0.0539];
  const sizeScale = Math.max(0.55, Math.min(1.8, seconds / 1.6));
  for (const base of lines) {
    const delaySeconds = base * sizeScale;
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = delaySeconds;
    const feedback = ctx.createGain();
    // 反馈量按 RT60 反推，再乘 0.8 保底：弹簧模型在高反馈下容易自激
    feedback.gain.value = Math.min(0.86, (10 ** ((-3 * delaySeconds) / seconds)) * 0.8);
    // 色散：一串全通，中心频率错开，模拟弹簧里不同频率的传播速度差
    let tail = delay;
    for (let index = 0; index < 8; index += 1) {
      const allpass = ctx.createBiquadFilter();
      allpass.type = 'allpass';
      allpass.frequency.value = 620 * 1.28 ** index;
      allpass.Q.value = 0.5 + index * 0.02;
      tail.connect(allpass);
      tail = allpass;
      nodes.push(allpass);
    }
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 5200 - damping * 3600;
    damp.Q.value = 0.5;
    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 180;
    rumble.Q.value = 0.5;
    tail.connect(damp);
    damp.connect(rumble);
    rumble.connect(feedback);
    feedback.connect(delay);
    input.connect(delay);
    rumble.connect(returnGain);
    nodes.push(delay, feedback, damp, rumble);
  }
  returnGain.connect(destination);
  return {
    input,
    returnGain,
    algorithmic: 'spring',
    dispose() {
      for (const node of nodes) {
        try { node.disconnect(); } catch {}
      }
    }
  };
}

const AIR_SPEED = 343;
const CHAMBER_DIMENSIONS = [3.2, 2.35, 1.8];
const CHAMBER_MODES = [
  [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1],
  [2, 0, 0], [0, 2, 0], [0, 0, 2], [2, 1, 0], [1, 2, 1], [2, 2, 1]
];

/**
 * 箱体：矩形腔体的驻波模态 + 墙面反射。
 *
 * 做法是把腔体的物理量**直接算成一条冲激响应**，再用卷积实现：
 *   1. 轴向/切向/斜向驻波：f = (c/2)·|(nx/Lx, ny/Ly, nz/Lz)|，每个模态是一条指数衰减正弦；
 *   2. 墙面反射：按腔体尺寸算出往返时间，叠几个逐渐变暗的早期反射；
 *   3. 尺寸变大 → 驻波频率整体下移、模态更密、衰减更长。
 * 这样既没有反馈网络的稳定性风险，又能保证大小档位真的改变共鸣峰位置。
 */
export function buildChamberImpulse(ctx, {
  seconds = 1.4, damping = 0.5, metallic = 0.15, width = 0.9, predelay = 0.014, decay = 3.2
} = {}) {
  const rate = ctx.sampleRate;
  const scale = Math.cbrt(Math.max(0.2, seconds) / 1.4);
  const dimensions = CHAMBER_DIMENSIONS.map(length => length * scale);
  const length = Math.max(1, Math.round(seconds * rate));
  const impulse = ctx.createBuffer(2, length, rate);
  const base = Math.min(seconds, 6.91 / Math.max(0.5, decay));
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    // ① 驻波模态
    for (const [index, mode] of CHAMBER_MODES.entries()) {
      const hz = AIR_SPEED / 2 * Math.hypot(...mode.map((order, axis) => order / dimensions[axis]));
      if (hz > rate * 0.45) continue;
      const axial = mode.filter(Boolean).length === 1;
      const amplitude = (axial ? 0.5 : 0.26) / (1 + index * 0.16) * (0.85 + 0.3 * metallic);
      const tau = base * (1 - 0.55 * damping * Math.min(1, hz / 2600)) * (width > 0.5 ? 1 : 0.92);
      const phase = channel === 0 ? index * 0.7 : index * 0.7 + Math.PI * (1.1 - width);
      const fade = Math.round(rate * 0.002);
      for (let i = 0; i < length; i += 1) {
        const t = i / rate;
        const envelope = Math.exp(-t / Math.max(0.02, tau)) * (i < fade ? i / fade : 1);
        data[i] += amplitude * envelope * Math.sin(2 * Math.PI * hz * t + phase);
      }
    }
    // ② 墙面反射：按尺寸算往返时间，越远越暗
    for (const [axis, size] of dimensions.entries()) {
      for (let bounce = 1; bounce <= 3; bounce += 1) {
        const at = Math.round(((1.15 + 0.17 * axis) * bounce * size) / AIR_SPEED * rate + predelay * rate);
        if (at < 1 || at >= length) continue;
        const gain = (0.34 / bounce) * (1 - 0.28 * damping) * (channel === 0 ? (axis === 2 ? 0.7 : 1) : (axis === 0 ? 0.7 : 1));
        data[at] += gain;
        if (at + 1 < length) data[at + 1] += gain * 0.45;
      }
    }
    // ③ 弱噪声底，让反射之间不显得“干净得像电子音”
    let seed = 7 + channel * 131;
    for (let i = 0; i < length; i += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      data[i] += ((seed >>> 0) / 2147483648 - 1) * 0.012 * Math.exp(-i / rate / Math.max(0.05, base * 0.35));
    }
  }
  return impulse;
}

export function createChamberReverb(ctx, destination, options = {}) {
  const input = ctx.createGain();
  const returnGain = ctx.createGain();
  returnGain.gain.value = options.level ?? 0.8;
  const impulse = buildChamberImpulse(ctx, options);
  // 自己归一化到固定峰值，然后关掉 ConvolverNode 的自动归一化：
  // 否则长 IR 会被压得几乎听不见（实测峰值只有 0.002）。
  let peak = 0;
  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
  }
  if (peak > 1e-6) {
    const scale = 0.85 / peak;
    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < data.length; i += 1) data[i] *= scale;
    }
  }
  const convolver = ctx.createConvolver();
  convolver.normalize = false;
  convolver.buffer = impulse;
  input.connect(convolver);
  convolver.connect(returnGain);
  returnGain.connect(destination);
  return {
    input, returnGain, algorithmic: 'chamber',
    dispose() { for (const node of [input, convolver, returnGain]) { try { node.disconnect(); } catch {} } }
  };
}

const SPACE_DIMENSIONS = { room: [5.4, 4.2, 2.9], hall: [24, 16, 9.5] };
const SPACE_SCALES = { small: 0.72, medium: 1, large: 1.38 };

export function buildSpaceImpulse(ctx, options) {
  const { model, size, width, damping, predelay } = options;
  const rate = ctx.sampleRate;
  const dimensions = SPACE_DIMENSIONS[model].map(length => length * (SPACE_SCALES[size] || 1));
  const source = dimensions.map((length, i) => length * [0.29, 0.35, 0.43][i]);
  const mixTime = (model === 'hall' ? 0.064 : 0.026) * (SPACE_SCALES[size] || 1);
  const impulse = buildImpulseResponse(ctx, { ...options, metallic: 0, gate: 0 });
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    const listener = dimensions.map((length, i) => length * [0.64, 0.59 + (channel ? 1 : -1) * width * 0.045, 0.51][i]);
    const directDistance = Math.hypot(...source.map((value,i) => value - listener[i]));
    const lateStart = Math.round((predelay + mixTime) * rate);
    const fadeLength = Math.max(1, Math.round(mixTime * rate));
    for (let i = 0; i < data.length; i += 1) {
      data[i] *= Math.min(1, Math.max(0, (i - lateStart) / fadeLength)) * 0.35;
    }
    for (const [axis, span] of dimensions.entries()) {
      for (const mirror of [-source[axis], 2 * span - source[axis]]) {
        const distance = Math.hypot(...source.map((value, i) => (i === axis ? mirror : value) - listener[i]));
        const offset = (predelay + (distance - directDistance) / AIR_SPEED) * rate;
        const at = Math.floor(offset);
        if (at < 0 || at + 1 >= data.length) continue;
        const fraction = offset - at;
        const gain = (0.42 - 0.23 * damping) * directDistance / distance;
        data[at] += gain * (1 - fraction);
        data[at + 1] += gain * fraction;
      }
    }
  }
  return impulse;
}

/**
 * 板式：全通扩散 + 阻尼梳状滤波器组（非卷积），实时试听与导出共用同一套节点。
 *
 * 为什么不用 Hadamard FDN：实测在 WebAudio 里 4 线互相反馈即使按 H/2 归一化也会
 * 逐圈放大（4 秒内峰值冲到 1e10）。这里换成互相独立的阻尼梳状滤波器：
 * 每条线自己的反馈量都 < 1（按 RT60 反推），互不耦合 → 绝对稳定，RT60 可精确预测。
 * 梳状之间用不同延迟与左右交叉混合来制造密度与立体声，前面的 3 级全通负责扩散。
 */
// 互质的延迟（ms）越多，梳状峰越密、越接近板式的“平滑金属感”
const PLATE_COMBS = [0.0237, 0.0298, 0.0329, 0.0373, 0.0411, 0.0469, 0.0533, 0.0597, 0.0671, 0.0739];

export function createPlateReverb(ctx, destination, options) {
  const { seconds = 2.4, decay = 2.6, damping = 0.15, width = 1, level = 0.8, predelay = 0.002 } = options;
  const nodes = [];
  const gain = value => {
    const node = ctx.createGain();
    node.gain.value = value;
    nodes.push(node);
    return node;
  };
  const delay = value => {
    const node = ctx.createDelay(0.25);
    node.delayTime.value = Math.max(128 / ctx.sampleRate, value);
    nodes.push(node);
    return node;
  };

  const input = gain(1);
  const pre = delay(Math.max(0, predelay));
  input.connect(pre);
  let diffuser = pre;
  // 三级 Schroeder 全通：只扩散瞬态，不决定衰减时间
  for (const [time, coefficient] of [[0.0061, 0.62], [0.0089, -0.57], [0.0127, 0.54]]) {
    const memory = delay(time);
    const sum = gain(1);
    diffuser.connect(memory);
    const feedback = gain(-coefficient);
    memory.connect(feedback);
    feedback.connect(memory);
    const direct = gain(coefficient);
    diffuser.connect(direct);
    direct.connect(sum);
    const delayed = gain(1 - coefficient * coefficient);
    memory.connect(delayed);
    delayed.connect(sum);
    diffuser = sum;
  }

  // 环路里的阻尼低通会把能量拖长，实测后按 0.68 折算，让 RT60 落在秒数附近
  const rt60 = Math.max(0.3, Math.min(seconds * 1.1, 6.9 / Math.max(0.5, decay))) * 0.69;
  const scale = Math.min(1.4, Math.max(0.75, Math.sqrt(seconds / 2.4)));
  const merger = ctx.createChannelMerger(2);
  nodes.push(merger);
  let index = 0;
  for (const base of PLATE_COMBS) {
    const period = base * scale;
    const memory = delay(period);
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = Math.min(ctx.sampleRate * 0.42, 16000 - 13000 * damping);
    damp.Q.value = Math.SQRT1_2; // Butterworth（Q 是质量因数，不是 dB）
    nodes.push(damp);
    // 反馈量按 RT60 反推并留 4% 余量，保证每个环都 < 1
    const feedback = gain(Math.min(0.985, 10 ** (-3 * period / rt60) * 0.96));
    memory.connect(damp);
    damp.connect(feedback);
    feedback.connect(memory);
    const drive = gain(0.42 / Math.sqrt(PLATE_COMBS.length));
    diffuser.connect(drive);
    drive.connect(memory);
    // 左右取用同一批梳状但比例不同；只翻转少数几条来制造宽度，
    // 避免整批反相（反相会让单声道折叠时把混响抵消掉）。
    const flip = index % 5 === 0 ? -1 : 1;
    // 左声道权重按 0.10..0.13 分组；右声道在 width=0 时与左完全相同（严格单声道），
    // width=1 时换成另一条随梳状编号变化的曲线（真正去相关，而不是只改音量）。
    const shared = flip * (0.10 + 0.015 * (index % 3));
    const side = flip * (0.16 - 0.012 * (index % 4));
    const left = gain(4.5 * shared);
    const right = gain(4.5 * (shared * (1 - width) + side * width));
    damp.connect(left);
    left.connect(merger, 0, 0);
    damp.connect(right);
    right.connect(merger, 0, 1);
    index += 1;
  }
  const returnGain = gain(level);
  merger.connect(returnGain);
  returnGain.connect(destination);
  return {
    input, returnGain, algorithmic: 'plate-fdn',
    dispose() { for (const node of nodes) { try { node.disconnect(); } catch {} } }
  };
}

export function createReverbBus(ctx, destination, options = {}) {
  if (options.algorithmic !== false) {
    if (options.model === 'spring') return createSpringReverb(ctx, destination, options);
    if (options.model === 'chamber') return createChamberReverb(ctx, destination, options);
    if (options.model === 'plate' && options.plateModel === 'fdn') return createPlateReverb(ctx, destination, options);
  }
  const input = ctx.createGain();
  input.gain.value = 1;

  const convolver = ctx.createConvolver();
  const geometric = options.reflectionModel === 'image' && Object.hasOwn(SPACE_DIMENSIONS, options.model);
  convolver.buffer = geometric ? buildSpaceImpulse(ctx, options) : buildImpulseResponse(ctx, options);
  convolver.normalize = true;

  const returnGain = ctx.createGain();
  returnGain.gain.value = Number.isFinite(options.level) ? options.level : 0.85;

  input.connect(convolver);
  convolver.connect(returnGain);
  returnGain.connect(destination);

  return {
    input, returnGain, ...(geometric ? { algorithmic: 'image-source' } : {}),
    dispose() {
      for (const node of [input, convolver, returnGain]) {
        try { node.disconnect(); } catch {}
      }
    }
  };
}
