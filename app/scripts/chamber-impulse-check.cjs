// 箱体混响离线脉冲验收：峰值、尾声衰减、大小档位的驻波峰位置，以及“实时/导出同一条链”的结构核对。
// 用法：npx electron scripts/chamber-impulse-check.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
app.disableHardwareAcceleration();

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.join(os.tmpdir(), 'kithara-chamber-build');
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'entry.mjs'), `
export { buildMixGraph } from ${JSON.stringify(path.join(root, 'src/mix.mjs'))};
export { createReverbBus, createChamberReverb, reverbModelParams, REVERB_MODELS } from ${JSON.stringify(path.join(root, 'src/reverb.mjs'))};
`);
  await esbuild.build({ entryPoints: [path.join(tmp, 'entry.mjs')], bundle: true, outfile: path.join(tmp, 'bundle.js'), format: 'iife', globalName: 'ChamberKit', platform: 'browser', target: 'chrome140' });
  return tmp;
}

app.whenReady().then(async () => {
  const tmp = await buildBundle();
  const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { offscreen: true, contextIsolation: true } });
  await win.loadFile(path.join(root, 'index.html'));
  await win.webContents.executeJavaScript(`(() => { const s=document.createElement('script'); s.src=${JSON.stringify('file://' + path.join(tmp, 'bundle.js'))}; document.head.append(s); return true; })()`, true);
  await new Promise((resolve) => setTimeout(resolve, 1200));

  const report = await win.webContents.executeJavaScript(`(async () => {
    const RATE = 44100;
    const { createReverbBus, createChamberReverb, reverbModelParams, buildMixGraph } = window.ChamberKit;

    const impulse = async (makeBus, seconds) => {
      const offline = new OfflineAudioContext(1, Math.round(RATE * seconds), RATE);
      const bus = makeBus(offline);
      bus.returnGain.connect(offline.destination);
      const src = offline.createBufferSource();
      const b = offline.createBuffer(1, RATE * 0.02, RATE);
      b.getChannelData(0)[0] = 0.6;
      src.buffer = b; src.connect(bus.input); src.start(0);
      const rendered = await offline.startRendering();
      const data = rendered.getChannelData(0);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      // 能量包络（50ms 一格）
      const step = Math.round(RATE * 0.05);
      const env = [];
      for (let i = 0; i + step <= data.length; i += step) {
        let sum = 0;
        for (let j = i; j < i + step; j++) sum += data[j] * data[j];
        env.push(Math.sqrt(sum / step));
      }
      const head = Math.max(...env.slice(0, 4));
      const rtIndex = env.findIndex((v) => v < head * 0.1);
      // 粗粒度频谱：Goertzel 扫 80..4000Hz，找 8 个峰
      const peaks = [];
      const from = 0, span = Math.min(data.length, Math.round(RATE * 0.6));
      const window = new Float32Array(span);
      for (let i = 0; i < span; i++) window[i] = data[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (span - 1)));
      const magAt = (hz) => {
        const w = 2 * Math.PI * hz / RATE, c = 2 * Math.cos(w);
        let s0 = 0, s1 = 0, s2 = 0;
        for (let i = 0; i < span; i++) { s0 = window[i] + c * s1 - s2; s2 = s1; s1 = s0; }
        return Math.hypot(s0 - s1 * Math.cos(w), s1 * Math.sin(w));
      };
      let best = [];
      for (let hz = 80; hz <= 4000; hz += 4) best.push([hz, magAt(hz)]);
      best.sort((a, b) => b[1] - a[1]);
      const picked = [];
      for (const [hz, mag] of best) {
        if (picked.every((item) => Math.abs(item[0] - hz) > 60)) picked.push([hz, mag]);
        if (picked.length >= 6) break;
      }
      picked.sort((a, b) => a[0] - b[0]);
      return {
        peak: +peak.toFixed(3), seconds: data.length / RATE,
        rt60ish: +((rtIndex < 0 ? env.length : rtIndex) * 0.05).toFixed(2),
        env: env.slice(0, 12).map((v) => +v.toFixed(4)),
        modes: picked.map(([hz]) => Math.round(hz))
      };
    };

    const out = {};
    out.small = await impulse((ctx) => createChamberReverb(ctx, ctx.destination, reverbModelParams('chamber', 'small')), 3);
    out.medium = await impulse((ctx) => createChamberReverb(ctx, ctx.destination, reverbModelParams('chamber', 'medium')), 3);
    out.large = await impulse((ctx) => createChamberReverb(ctx, ctx.destination, reverbModelParams('chamber', 'large')), 3);
    out.viaBus = await impulse((ctx) => createReverbBus(ctx, ctx.destination, reverbModelParams('chamber', 'medium')), 3);

    // 结构核对：混音图（实时与导出共用）在建图时就装配了箱体算法
    const buildGraph = async () => {
      const offline = new OfflineAudioContext(1, 128, RATE);
      const project = {
        masterGain: 0.8, bpm: 120, bars: 4,
        reverb: { ...reverbModelParams('chamber', 'medium') },
        tracks: [{ id: 't1', name: 't', kind: 'midi', instrument: 'keys', color: '#c1d9a3', gain: .8, pan: 0, mute: false, solo: false, mix: {},
          patterns: [{ id: 'p', length: 4, notes: [] }], clips: [{ id: 'c', patternId: 'p', start: 0, length: 4 }] }]
      };
      const graph = buildMixGraph(offline, project);
      return { kind: graph.reverb?.algorithmic || null, hasInput: Boolean(graph.reverb?.input && graph.reverb?.returnGain) };
    };
    out.mixGraph = await buildGraph();
    out.mixGraphUsesReverb = out.mixGraph.kind === 'chamber' && out.mixGraph.hasInput;
    out.models = window.ChamberKit.REVERB_MODELS.map((m) => m.id);
    return out;
  })()`, true);

  const firstMode = (m) => m.modes[0] || 0;
  const checks = [
    ['湿声电平合理（不爆表也不静音）', report.medium.peak > 0.02 && report.medium.peak < 1.5],
    ['有可听见的尾声', report.medium.env[0] > 0.005 && report.medium.rt60ish > 0.3],
    ['大档比小档尾声长', report.large.rt60ish >= report.small.rt60ish],
    ['尺寸改变驻波峰位置', firstMode(report.small) !== firstMode(report.large)],
    ['经混响总线调用同一实现', report.viaBus.peak > 0.02 && report.viaBus.peak === report.medium.peak],
    ['混音图（实时/导出共用）装配的就是箱体算法', report.mixGraphUsesReverb === true]
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  console.log(JSON.stringify({ ok: failed.length === 0, failed, report }, null, 2));
  app.exit(failed.length === 0 ? 0 : 1);
}).catch((error) => { console.error(String((error && error.stack) || error)); app.exit(1); });
