// SF2 渲染验证台（Electron 主进程）。
// 在隐藏窗口里用 OfflineAudioContext 真正渲染音频，把 WAV 与统计写到磁盘。
// 运行：npx electron scripts/sf2-harness.cjs [音色库路径]

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const appRoot = path.resolve(__dirname, '..');
const fontPath = process.argv[2] || path.resolve(appRoot, 'assets/soundfonts/museline-core.sf2');
const outDir = path.resolve(os.tmpdir(), 'museline-sf2-out');

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.resolve(os.tmpdir(), 'museline-sf2-check');
  fs.mkdirSync(tmp, { recursive: true });
  await esbuild.build({
    entryPoints: [path.resolve(appRoot, 'test/sf2-render.mjs')],
    bundle: true,
    outfile: path.resolve(tmp, 'bundle.js'),
    format: 'iife',
    globalName: 'Sf2Check',
    platform: 'browser',
    target: 'chrome140'
  });
  fs.writeFileSync(path.resolve(tmp, 'index.html'), `<!doctype html><meta charset="utf-8">
<script src="bundle.js"></script>
<script>
(async () => {
  try {
    const bytes = await window.harness.readFont();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const results = await Sf2Check.run(buffer);
    for (const [name, render] of Object.entries(results.renders)) {
      if (render.bytes) await window.harness.saveWav(name, Array.from(render.bytes));
    }
    const plain = JSON.parse(JSON.stringify(results, (key, value) => (value instanceof Uint8Array ? undefined : value)));
    await window.harness.finish(plain);
  } catch (error) {
    await window.harness.fail(String(error && error.stack || error));
  }
})();
</script>`);
  fs.writeFileSync(path.resolve(tmp, 'preload.cjs'), `
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('harness', {
  readFont: () => ipcRenderer.invoke('font:read'),
  saveWav: (name, bytes) => ipcRenderer.invoke('out:save', name, bytes),
  finish: (results) => ipcRenderer.invoke('out:finish', results),
  fail: (message) => ipcRenderer.invoke('out:fail', message)
});`);
  return tmp;
}

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const tmp = await buildBundle();
  let settled = false;
  const finish = (payload) => {
    if (settled) return;
    settled = true;
    console.log('===RESULT===');
    console.log(JSON.stringify(payload, null, 2));
    setTimeout(() => app.quit(), 50);
  };

  ipcMain.handle('font:read', async () => {
    const data = fs.readFileSync(fontPath);
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  });
  ipcMain.handle('out:save', async (_event, name, bytes) => {
    fs.writeFileSync(path.resolve(outDir, `${name}.wav`), Buffer.from(bytes));
    return true;
  });
  ipcMain.handle('out:finish', async (_event, results) => { finish({ ok: true, results, fontPath, outDir }); return true; });
  ipcMain.handle('out:fail', async (_event, message) => { finish({ ok: false, error: message }); return true; });

  const window = new BrowserWindow({
    show: false,
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.resolve(tmp, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      backgroundThrottling: false
    }
  });
  window.webContents.on('console-message', (_event, _level, message) => console.log('[page]', message));
  window.webContents.on('render-process-gone', (_event, details) => finish({ ok: false, error: `renderer gone: ${JSON.stringify(details)}` }));
  setTimeout(() => finish({ ok: false, error: 'timeout after 180s' }), 180000);
  await window.loadFile(path.resolve(tmp, 'index.html'));
});
