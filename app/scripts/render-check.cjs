// 通用离线渲染验证台：加载任意 app/test/*.mjs 的 run(fontBuffer)，
// 在隐藏窗口里用 OfflineAudioContext 真跑一遍，写出 WAV 并回传统计 JSON。
// 用法：npx electron scripts/render-check.cjs <entry 相对路径> <全局名> [输出目录名]

const { app, BrowserWindow, ipcMain } = require('electron');
const { registerFontScheme: _register, installFontProtocol: _install, setAudioResolver, setSampleResolver } = require('../electron/font-protocol.cjs');
_register();
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const appRoot = path.resolve(__dirname, '..');
const entry = process.argv[2] || 'test/mix-check.mjs';
const globalName = process.argv[3] || 'MixCheck';
const outName = process.argv[4] || path.basename(entry, '.mjs');
const suppliedVoicebank = process.env.KITHARA_VOICEBANK_PATH;
const voicebankRoot = path.resolve(suppliedVoicebank || path.join(appRoot, 'test/soundbanks/vowel-demo'));
const fontPath = path.resolve(appRoot, 'assets/soundfonts/museline-core.sf2');
const outDir = path.resolve(os.tmpdir(), `museline-${outName}`);

app.disableHardwareAcceleration();

async function buildBundle() {
  const esbuild = require('esbuild');
  const tmp = path.resolve(os.tmpdir(), `museline-${outName}-build`);
  fs.mkdirSync(tmp, { recursive: true });
  await esbuild.build({
    entryPoints: [path.resolve(appRoot, entry)],
    bundle: true,
    outfile: path.resolve(tmp, 'bundle.js'),
    format: 'iife',
    globalName,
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
    const readVoicebankFile = async (file) => {
      if (!window.harness.readVoicebankFile) return null;
      const bytes = await window.harness.readVoicebankFile(file);
      return bytes ? bytes.buffer : null;
    };
    const voicebankIndex = await window.harness.readVoicebankIndex();
    const result = await ${globalName}.run(buffer, readVoicebankFile, voicebankIndex);
    const wavFiles = result.wavFiles || {};
    delete result.wavFiles;
    for (const [name, data] of Object.entries(wavFiles)) {
      let binary = '';
      for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
      await window.harness.saveWav(name, btoa(binary));
    }
    await window.harness.finish(result);
  } catch (error) { await window.harness.fail(String(error && error.stack || error)); }
})();
</script>`);
  fs.writeFileSync(path.resolve(tmp, 'preload.cjs'), `
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('harness', {
  readFont: () => ipcRenderer.invoke('font:read'),
  readVoicebankFile: (file) => ipcRenderer.invoke('voicebank:read', file),
  readVoicebankIndex: () => ipcRenderer.invoke('voicebank:index'),
  saveWav: (name, base64) => ipcRenderer.invoke('out:wav', name, base64),
  finish: (results) => ipcRenderer.invoke('out:finish', results),
  fail: (message) => ipcRenderer.invoke('out:fail', message)
});`);
  return tmp;
}

app.whenReady().then(async () => {
  _install();
  const tmp = await buildBundle();
  fs.mkdirSync(outDir, { recursive: true });
  let done = false;
  const finish = (payload) => {
    if (done) return;
    done = true;
    console.log('===RESULT===');
    console.log(JSON.stringify(payload, null, 2));
    setTimeout(() => app.exit(payload.ok && payload.results?.ok !== false ? 0 : 1), 50);
  };
  ipcMain.handle('font:read', async () => {
    const data = fs.readFileSync(fontPath);
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  });
  // 音频轨验证用的素材：把测试 WAV 当成 assetId=cafebabe 提供
  setAudioResolver(async (assetId) => {
    if (assetId !== 'cafebabe') throw new Error('not found');
    const data = fs.readFileSync(path.resolve(appRoot, 'test/assets/alignment.wav'));
    return data;
  });
  // 采样验证素材
  setSampleResolver(async (key) => {
    if (key !== 'feedbeef') throw new Error('not found');
    return fs.readFileSync(path.resolve(appRoot, 'test/assets/sliced-tone.wav'));
  });
  ipcMain.handle('voicebank:read', async (_e, file) => {
    const root = fs.realpathSync(voicebankRoot);
    const absolute = fs.realpathSync(path.resolve(root, String(file)));
    if (!absolute.startsWith(root + path.sep)) throw new Error('声库采样越界');
    const data = fs.readFileSync(absolute);
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  });
  ipcMain.handle('voicebank:index', async () => {
    const { scanVoicebank } = require('../electron/font-protocol.cjs');
    const { decodeOtoBytes, parseOto } = require('../electron/voicebank-parse.cjs');
    const scanned = await scanVoicebank(voicebankRoot);
    const entries = [], texts = [];
    for (const oto of scanned.otoTexts) {
      const text = decodeOtoBytes(oto.bytes); texts.push(text);
      const dir = path.posix.dirname(oto.relative);
      for (const item of parseOto(text)) entries.push({ ...item, file: dir === '.' ? item.file : `${dir}/${item.file}` });
    }
    return { name: path.basename(voicebankRoot), entries, files: scanned.files, otoText: texts.join('\n'), supplied: Boolean(suppliedVoicebank), language: process.env.KITHARA_VOICEBANK_LANGUAGE || 'ja', lyrics: process.env.KITHARA_VOICEBANK_LYRICS || '', bankPitch: Number(process.env.KITHARA_VOICEBANK_PITCH || 57) };
  });
  ipcMain.handle('out:wav', async (_e, name, base64) => {
    fs.writeFileSync(path.resolve(outDir, path.basename(name)), Buffer.from(base64, 'base64'));
    return true;
  });
  ipcMain.handle('out:finish', async (_e, results) => { finish({ ok: true, results, outDir }); return true; });
  ipcMain.handle('out:fail', async (_e, message) => { finish({ ok: false, error: message }); return true; });

  const window = new BrowserWindow({
    show: false, width: 640, height: 480,
    webPreferences: { preload: path.resolve(tmp, 'preload.cjs'), contextIsolation: true, backgroundThrottling: false }
  });
  window.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 3) console.log('[page]', event.message);
  });
  setTimeout(() => finish({ ok: false, error: 'timeout after 300s' }), 300000);
  await window.loadFile(path.resolve(tmp, 'index.html'));
});
