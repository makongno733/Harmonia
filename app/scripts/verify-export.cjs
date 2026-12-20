// WAV 导出验证台（开发用）：在隐藏窗口里跑真实 renderWav，写出 WAV 并报统计。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const appRoot = path.resolve(__dirname, '..');
const fontPath = path.resolve(appRoot, 'assets/soundfonts/museline-core.sf2');
const outFile = path.resolve(os.tmpdir(), 'museline-export-check.wav');

app.disableHardwareAcceleration();

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.resolve(os.tmpdir(), 'museline-export-check');
  fs.mkdirSync(tmp, { recursive: true });
  await esbuild.build({
    entryPoints: [path.resolve(appRoot, 'test/export-check.mjs')],
    bundle: true, outfile: path.resolve(tmp, 'bundle.js'),
    format: 'iife', globalName: 'ExportCheck', platform: 'browser', target: 'chrome140'
  });
  fs.writeFileSync(path.resolve(tmp, 'index.html'), `<!doctype html><meta charset="utf-8">
<script src="bundle.js"></script>
<script>
(async () => {
  try {
    const bytes = await window.harness.readFont();
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const result = await ExportCheck.run(buffer);
    await window.harness.saveWav(result.wavBase64);
    delete result.wavBase64;
    await window.harness.finish(result);
  } catch (error) { await window.harness.fail(String(error && error.stack || error)); }
})();
</script>`);
  fs.writeFileSync(path.resolve(tmp, 'preload.cjs'), `
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('harness', {
  readFont: () => ipcRenderer.invoke('font:read'),
  saveWav: (base64) => ipcRenderer.invoke('out:wav', base64),
  finish: (results) => ipcRenderer.invoke('out:finish', results),
  fail: (message) => ipcRenderer.invoke('out:fail', message)
});`);
  return tmp;
}

app.whenReady().then(async () => {
  const tmp = await buildBundle();
  let done = false;
  const finish = (payload) => {
    if (done) return;
    done = true;
    console.log('===EXPORT===');
    console.log(JSON.stringify(payload, null, 2));
    setTimeout(() => app.quit(), 50);
  };
  ipcMain.handle('font:read', async () => {
    const data = fs.readFileSync(fontPath);
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  });
  ipcMain.handle('out:wav', async (_e, base64) => { fs.writeFileSync(outFile, Buffer.from(base64, 'base64')); return true; });
  ipcMain.handle('out:finish', async (_e, results) => { finish({ ok: true, results, outFile }); return true; });
  ipcMain.handle('out:fail', async (_e, message) => { finish({ ok: false, error: message }); return true; });

  const window = new BrowserWindow({
    show: false, width: 640, height: 480,
    webPreferences: { preload: path.resolve(tmp, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false }
  });
  window.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) console.log('[page]', event.message); });
  setTimeout(() => finish({ ok: false, error: 'timeout' }), 240000);
  await window.loadFile(path.resolve(tmp, 'index.html'));
});
