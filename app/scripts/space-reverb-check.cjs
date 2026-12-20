// 房间 / 大厅：镜像声源早期反射 + 扩散尾声的离线脉冲验收。
// 用量化数字确认：早期反射出现在按尺寸算出的时刻、尾声长度随尺寸变化、旧工程仍走原卷积路径。
// 用法：npx electron scripts/space-reverb-check.cjs
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
app.disableHardwareAcceleration();

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.join(os.tmpdir(), 'kithara-space-build');
  fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'entry.mjs'), `
export { createReverbBus, reverbModelParams, buildSpaceImpulse, buildImpulseResponse } from ${JSON.stringify(path.join(root, 'src/reverb.mjs'))};
`);
  await esbuild.build({ entryPoints: [path.join(tmp, 'entry.mjs')], bundle: true, outfile: path.join(tmp, 'bundle.js'), format: 'iife', globalName: 'SpaceKit', platform: 'browser', target: 'chrome140' });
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
    const { createReverbBus, reverbModelParams, buildSpaceImpulse } = window.SpaceKit;

    const render = async (options, seconds) => {
      const offline = new OfflineAudioContext(1, Math.round(RATE * seconds), RATE);
      const bus = createReverbBus(offline, offline.destination, options);
      bus.returnGain.connect(offline.destination);
      const src = offline.createBufferSource();
      const buffer = offline.createBuffer(1, RATE * 0.01, RATE);
      buffer.getChannelData(0)[0] = 0.5;
      src.buffer = buffer;
      src.connect(bus.input);
      src.start(0);
      const rendered = await offline.startRendering();
      const data = rendered.getChannelData(0);
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value));
      const step = Math.round(RATE * 0.05);
      const env = [];
      for (let i = 0; i + step <= data.length; i += step) {
        let sum = 0;
        for (let j = i; j < i + step; j += 1) sum += data[j] * data[j];
        env.push(Math.sqrt(sum / step));
      }
      const head = Math.max(...env.slice(0, 3));
      const tailIndex = env.findIndex((value) => value < head * 0.1);
      return {
        algorithmic: bus.algorithmic || 'convolution',
        peak: +peak.toFixed(3),
        rt60ish: +((tailIndex < 0 ? env.length : tailIndex) * 0.05).toFixed(2),
        env: env.slice(0, 10).map((value) => +value.toFixed(4))
      };
    };

    // 早期反射：直接在冲激响应上找突出的尖峰（避开扩散尾）
    const earlyTaps = (options) => {
      const context = new OfflineAudioContext(1, 1, RATE);
      const impulse = buildSpaceImpulse(context, options);
      const data = impulse.getChannelData(0);
      const limit = Math.min(data.length, Math.round(RATE * 0.12));
      const taps = [];
      for (let i = 1; i < limit - 1; i += 1) {
        const value = Math.abs(data[i]);
        if (value > Math.abs(data[i - 1]) && value >= Math.abs(data[i + 1]) && value > 0.02) {
          taps.push({ ms: +((i / RATE) * 1000).toFixed(1), gain: +value.toFixed(3) });
          i += 8;
        }
      }
      return taps.slice(0, 8);
    };

    const roomSmall = reverbModelParams('room', 'small');
    const roomLarge = reverbModelParams('room', 'large');
    const hallLarge = reverbModelParams('hall', 'large');
    const legacy = { ...reverbModelParams('room', 'medium') };
    delete legacy.reflectionModel; // 旧工程没有这个字段

    return {
      roomSmallParams: roomSmall,
      roomSmall: await render(roomSmall, 3),
      roomLarge: await render(roomLarge, 3),
      hallLarge: await render(hallLarge, 5),
      legacy: await render(legacy, 3),
      roomTaps: earlyTaps(roomSmall),
      hallTaps: earlyTaps(hallLarge),
      legacyTaps: earlyTaps(legacy)
    };
  })()`, true);

  const checks = [
    ['房间走镜像声源（不是纯卷积）', report.roomSmall.algorithmic === 'image-source'],
    ['旧工程保留原卷积路径', report.legacy.algorithmic === 'convolution'],
    ['房间有早期反射尖峰', report.roomTaps.length >= 3],
    ['大厅早期反射比房间晚', (report.hallTaps[0]?.ms ?? 0) > (report.roomTaps[0]?.ms ?? 999)],
    ['尺寸变大尾声更长', report.roomLarge.rt60ish >= report.roomSmall.rt60ish],
    ['大厅比房间尾声长', report.hallLarge.rt60ish > report.roomSmall.rt60ish],
    ['湿声不爆表', report.roomSmall.peak < 1.5 && report.hallLarge.peak < 1.5]
  ];
  const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
  console.log(JSON.stringify({ ok: failed.length === 0, failed, report }, null, 2));
  app.exit(failed.length === 0 ? 0 : 1);
}).catch((error) => { console.error(String((error && error.stack) || error)); app.exit(1); });
