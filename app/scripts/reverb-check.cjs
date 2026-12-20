// 混响验收：弹簧走算法（色散）而不是卷积；卷积型号的 IR 带金属/门限塑形；两条都不能爆。
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true, contextIsolation: true } });
  await win.loadFile(path.join(root, 'index.html'));
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const result = await run(`(async () => {
    const { createReverbBus, createSpringReverb, buildImpulseResponse, REVERB_MODELS, reverbModelParams } = await import('./build/reverb-check-bundle.js');
    const RATE = 44100;
    const out = {};

    const impulse = async (makeBus, seconds) => {
      const offline = new OfflineAudioContext(2, Math.round(RATE * seconds), RATE);
      // 只听湿声：干信号不接 destination，否则测到的是原始脉冲
      const bus = makeBus(offline);
      if (bus.returnGain) bus.returnGain.connect(offline.destination);
      const src = offline.createBufferSource();
      const buffer = offline.createBuffer(1, RATE * 0.02, RATE);
      buffer.getChannelData(0)[0] = 0.8;
      src.buffer = buffer;
      src.connect(bus.input);
      src.start(0);
      const rendered = await offline.startRendering();
      const data = rendered.getChannelData(0);
      let peak = 0, energy = 0;
      for (const value of data) { peak = Math.max(peak, Math.abs(value)); energy += value * value; }
      // 能量包络：按 50 ms 一格看尾巴多长
      const buckets = [];
      for (let start = 0; start < data.length; start += Math.round(RATE * 0.05)) {
        let sum = 0;
        for (let i = start; i < Math.min(data.length, start + Math.round(RATE * 0.05)); i += 1) sum += data[i] * data[i];
        buckets.push(Math.sqrt(sum / Math.round(RATE * 0.05)));
      }
      const quarter = Math.max(1, Math.floor(buckets.length / 4));
      const headEnergy = buckets.slice(0, quarter).reduce((a, b) => a + b, 0);
      const tailEnergy = buckets.slice(-quarter).reduce((a, b) => a + b, 0);
      const head = buckets.slice(0, 4).reduce((a, b) => a + b, 0) / 4;
      let tailIndex = buckets.findIndex((value) => value < head * 0.1);
      return {
        peak: +peak.toFixed(3), energy: +energy.toFixed(4),
        rt60ish: +((tailIndex < 0 ? buckets.length : tailIndex) * 0.05).toFixed(2),
        decay: +(tailEnergy / Math.max(1e-9, headEnergy)).toFixed(2),
        buckets: buckets.slice(0, 14).map((v) => +v.toFixed(3))
      };
    };

    // 弹簧：算法混响（湿声要有尾巴，而且尾巴确实在衰减）
    const spring = reverbModelParams('spring', 'medium');
    out.springParams = { seconds: spring.seconds, model: spring.model };
    const springBus = await impulse((ctx) => createSpringReverb(ctx, ctx.destination, spring), 3.2);
    out.spring = springBus;
    out.springFinite = springBus.buckets.every((v) => Number.isFinite(v)) && springBus.peak < 1.6;

    // 卷积型号：门限尾巴必须短于大厅
    const gate = await impulse((ctx) => createReverbBus(ctx, ctx.destination, reverbModelParams('gate', 'medium')), 2.4);
    const hall = await impulse((ctx) => createReverbBus(ctx, ctx.destination, reverbModelParams('hall', 'large')), 4.5);
    out.gate = gate;
    out.hall = hall;
    out.gateShorter = gate.rt60ish < hall.rt60ish;

    // IR 塑形：金属感会带来离散尖峰
    const plain = buildImpulseResponse(new OfflineAudioContext(2, 1, RATE), { seconds: 1.2, decay: 3, damping: .4, metallic: 0 });
    const metal = buildImpulseResponse(new OfflineAudioContext(2, 1, RATE), { seconds: 1.2, decay: 3, damping: .4, metallic: 0.9 });
    // 金属感 = 前 150 ms 里明显高出本底的离散尖峰（早期反射）
    const spikes = (buffer) => {
      const data = buffer.getChannelData(0);
      const limit = Math.min(data.length, Math.round(RATE * 0.15));
      let sum = 0;
      for (let i = 0; i < limit; i += 1) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / limit) || 1e-9;
      let count = 0;
      for (let i = 0; i < limit; i += 1) if (Math.abs(data[i]) > 0.75) count += 1;
      return { rms: +rms.toFixed(3), spikes: count };
    };
    out.irPlain = spikes(plain);
    out.irMetal = spikes(metal);
    out.metalBrighter = out.irMetal.spikes >= 3 && out.irMetal.spikes > out.irPlain.spikes * 2;
    out.models = REVERB_MODELS.length;
    const plateCheck = await import('./test/plate-reverb-check.mjs');
    out.plate = await plateCheck.run();
    return out;
  })()`);
  const checks = [
    ['弹簧是算法混响（有尾巴）', result.spring.energy > 0 && result.spring.buckets[0] > 0],
    ['弹簧尾巴在衰减', result.spring.decay < 0.5],
    ['弹簧不爆表', result.springFinite],
    ['门限比大厅收得快', result.gateShorter],
    ['金属塑形真的改变 IR', result.metalBrighter],
    ['板式延迟网络与旧卷积 A/B', result.plate.ok],
    ['六个型号都在', result.models === 6]
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  console.log(JSON.stringify({ ok: failed.length === 0, failed, result }, null, 2));
  app.exit(failed.length === 0 ? 0 : 1);
}).catch((error) => { console.error(String(error && error.stack || error)); app.exit(1); });
