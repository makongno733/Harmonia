// 板式混响 A/B：算法 FDN 版 vs 旧卷积版，在真实 WebAudio（OfflineAudioContext）里对比。
// 量 RT60、峰值、左右声道差异、频谱平滑度，确认 FDN 不是梳状染色也不是爆音。
// 用法：npx electron scripts/plate-reverb-check.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
app.disableHardwareAcceleration();

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.join(os.tmpdir(), 'kithara-plate-build');
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'entry.mjs'), `
export { createReverbBus, reverbModelParams } from ${JSON.stringify(path.join(root, 'src/reverb.mjs'))};
`);
  await esbuild.build({ entryPoints: [path.join(tmp, 'entry.mjs')], bundle: true, outfile: path.join(tmp, 'bundle.js'), format: 'iife', globalName: 'PlateKit', platform: 'browser', target: 'chrome140' });
  return tmp;
}

app.whenReady().then(async () => {
  const tmp = await buildBundle();
  const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { offscreen: true, contextIsolation: true } });
  await win.loadFile(path.join(root, 'index.html'));
  await win.webContents.executeJavaScript(`(() => { const s = document.createElement('script'); s.src = ${JSON.stringify('file://' + path.join(tmp, 'bundle.js'))}; document.head.append(s); return true; })()`, true);
  await new Promise((resolve) => setTimeout(resolve, 1200));

  const report = await win.webContents.executeJavaScript(`(async () => {
    const RATE = 44100;
    const { createReverbBus, reverbModelParams } = window.PlateKit;

    const measure = async (options, seconds = 6) => {
      const offline = new OfflineAudioContext(2, Math.round(RATE * seconds), RATE);
      const bus = createReverbBus(offline, offline.destination, options);
      bus.returnGain.connect(offline.destination);
      const source = offline.createBufferSource();
      const impulse = offline.createBuffer(1, RATE * 0.01, RATE);
      impulse.getChannelData(0)[0] = 0.5;
      source.buffer = impulse;
      source.connect(bus.input);
      source.start(0);
      const rendered = await offline.startRendering();
      const left = rendered.getChannelData(0);
      const right = rendered.getChannelData(1);
      let peak = 0;
      for (let i = 0; i < left.length; i += 1) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
      }
      let energy = 0;
      for (let i = 0; i < left.length; i += 4) energy += left[i] * left[i];
      const rms = Math.sqrt(energy / (left.length / 4));
      // RT60：Schroeder 反向积分得到能量衰减曲线，取 -5 dB ~ -25 dB 段（T20）线性外推 ×3。
      // 不能用「包络掉到 -20 dB 的时间」，那个数受激励长度和前几次反射影响，不能和 RT60 混谈。
      const step = Math.round(RATE * 0.005);
      const buckets = [];
      for (let i = 0; i + step <= left.length; i += step) {
        let sum = 0;
        for (let j = i; j < i + step; j += 1) sum += left[j] * left[j];
        buckets.push(sum);
      }
      const edc = new Array(buckets.length);
      let running = 0;
      for (let i = buckets.length - 1; i >= 0; i -= 1) { running += buckets[i]; edc[i] = running; }
      const dbCurve = edc.map((v) => (v > 0 ? 10 * Math.log10(v / Math.max(edc[0], 1e-30)) : -120));
      const cross = (target) => {
        for (let i = 1; i < dbCurve.length; i += 1) {
          if (dbCurve[i] <= target && dbCurve[i - 1] > target) {
            const span = dbCurve[i - 1] - dbCurve[i];
            const fraction = span > 0 ? (dbCurve[i - 1] - target) / span : 0;
            return (i - 1 + fraction) * 0.005;
          }
        }
        return -1;
      };
      const t5 = cross(-5), t25 = cross(-25);
      const rt60 = t5 >= 0 && t25 > t5 ? (t25 - t5) * 3 : -1;
      // 立体声差异：左右相关系数（1=完全单声道）
      // 立体声宽度用左右差值的 RMS 衡量（与项目里的 check:reverb 同口径），
      // 相关系数对“同一素材不同比例”不敏感，容易误判。
      let difference = 0, counted = 0;
      for (let i = 0; i < left.length; i += 4) { difference += (left[i] - right[i]) ** 2; counted += 1; }
      const stereoDifference = Math.sqrt(difference / Math.max(1, counted));
      // 频谱平滑度：200–4000 Hz 每 20 Hz 一格的幅度，峰均比越大越像梳状
      const mag = [];
      const span = Math.min(left.length, Math.round(RATE * 1.2));
      const windowed = new Float32Array(span);
      for (let i = 0; i < span; i += 1) windowed[i] = left[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (span - 1)));
      for (let hz = 200; hz <= 4000; hz += 20) {
        const w = 2 * Math.PI * hz / RATE, c = 2 * Math.cos(w);
        let s0 = 0, s1 = 0, s2 = 0;
        for (let i = 0; i < span; i += 1) { s0 = windowed[i] + c * s1 - s2; s2 = s1; s1 = s0; }
        mag.push(Math.hypot(s0 - s1 * Math.cos(w), s1 * Math.sin(w)));
      }
      const sorted = [...mag].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] || 1e-9;
      const peakMag = sorted[sorted.length - 1];
      return {
        algorithmic: bus.algorithmic || 'convolution',
        rt60: +rt60.toFixed(2),
        peak: +peak.toFixed(3),
        rms: +rms.toFixed(5),
        stereoDifference: +stereoDifference.toFixed(6),
        spectralPeakRatio: +(peakMag / median).toFixed(2)
      };
    };

    const fdn = { ...reverbModelParams('plate', 'medium') };
    const legacy = { ...reverbModelParams('plate', 'medium') };
    delete legacy.plateModel; // 旧工程没有这个字段

    const out = {};
    out.fdn = await measure(fdn);
    out.legacy = await measure(legacy);
    out.rt60DeltaPercent = +Math.abs(out.fdn.rt60 - out.legacy.rt60) / Math.max(0.01, out.legacy.rt60) * 100;
    out.legacyTaps = legacy;
    return out;
  })()`, true);

  const checks = [
    ['板式走 FDN（不是卷积）', report.fdn.algorithmic === 'plate-fdn'],
    ['旧工程保留卷积路径', report.legacy.algorithmic === 'convolution'],
    ['电平与卷积版接近（±6 dB）', Math.abs(20 * Math.log10(report.fdn.rms / report.legacy.rms)) < 6],
    ['FDN 不爆表', report.fdn.peak < 1.5 && report.fdn.peak > 0.001],
    ['FDN 有可用的立体声宽度', report.fdn.stereoDifference > 0.00005],
    ['FDN 频谱不呈梳状（峰均比 < 60）', report.fdn.spectralPeakRatio < 60],
    ['FDN 频谱不比卷积更差', report.fdn.spectralPeakRatio <= Math.max(60, report.legacy.spectralPeakRatio * 1.3)]
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  console.log(JSON.stringify({ ok: failed.length === 0, failed, report }, null, 2));
  app.exit(failed.length === 0 ? 0 : 1);
}).catch((error) => { console.error(String((error && error.stack) || error)); app.exit(1); });
