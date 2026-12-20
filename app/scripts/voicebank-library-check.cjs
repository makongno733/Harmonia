// 声库库验收：真实解析开源声库、走真实协议读采样，确认界面列得出来、点了能换。
// 用法：npx electron scripts/voicebank-library-check.cjs
// 只读声库与原工程，不改任何用户文件。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol, setVoicebankRoot, scanVoicebank } = require('../electron/font-protocol.cjs');
const { decodeOtoBytes, parseOto } = require('../electron/voicebank-parse.cjs');
const { listVoicebanks } = require('../electron/voicebank-library.cjs');

registerFontScheme();
app.disableHardwareAcceleration();

const BANK_ROOT = path.join(root, '..', 'installers', 'opensource-voicebanks');

const openBank = async (bankPath) => {
  const scanned = await scanVoicebank(bankPath);
  if (!scanned.otoTexts.length) throw new Error('这个文件夹里没有找到 oto.ini。');
  const entries = [];
  const otoTexts = [];
  for (const oto of scanned.otoTexts) {
    const text = decodeOtoBytes(oto.bytes);
    otoTexts.push(text);
    const dir = oto.relative.includes('/') ? oto.relative.slice(0, oto.relative.lastIndexOf('/')) : '';
    for (const entry of parseOto(text)) entries.push({ ...entry, file: dir ? `${dir}/${entry.file}` : entry.file });
  }
  setVoicebankRoot(bankPath);
  return {
    name: path.basename(bankPath),
    path: bankPath,
    entries: entries.slice(0, 20000),
    files: scanned.files.slice(0, 20000),
    otoText: otoTexts.join('\n'),
    baseUrl: 'museline://voicebank/'
  };
};

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  ipcMain.handle('voicebank:library', async () => ({ ok: true, banks: await listVoicebanks([BANK_ROOT]), roots: [BANK_ROOT] }));
  ipcMain.handle('voicebank:load', async (_event, { path: bankPath }) => {
    try { return { ok: true, ...(await openBank(bankPath)) }; } catch (error) { return { ok: false, error: error.message || String(error) }; }
  });
  ipcMain.handle('voicebank:read-license', async (_event, { path: bankPath }) => {
    let dir = bankPath;
    for (let level = 0; level < 3; level += 1) {
      for (const name of ['LICENSE.txt', 'LICENSE', 'readme.txt', 'README.md']) {
        try {
          const file = path.join(dir, name);
          if (!fs.statSync(file).isFile()) continue;
          return { ok: true, file: name, text: fs.readFileSync(file, 'utf8').slice(0, 8192) };
        } catch { /* 继续找 */ }
      }
      const parent = path.dirname(dir);
      if (!parent || parent === dir) break;
      dir = parent;
    }
    return { ok: true, file: '', text: '' };
  });
  ipcMain.handle('voicebank:add-root', () => ({ ok: true, canceled: true }));
  ipcMain.handle('voicebank:choose', () => ({ ok: true, canceled: true }));

  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  const shot = async (name) => {
    const image = await win.webContents.capturePage();
    const file = `/tmp/kithara-voicebank-${name}.png`;
    fs.writeFileSync(file, image.toPNG());
    console.log('shot', file);
  };
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1500);
    // 加一个歌声声部，检查器才会出现“声库”入口
    await run(`(async () => {
      document.getElementById('track-add').click();
      await new Promise((r) => setTimeout(r, 120));
      document.querySelector('[data-add="vocal"]').click();
      return true;
    })()`);
    await pause(700);
    const hasField = await run(`Boolean(document.getElementById('choose-voicebank'))`);
    await run(`document.getElementById('choose-voicebank').click()`);
    await pause(900);
    const listed = await run(`(() => {
      const rows = [...document.querySelectorAll('[data-voicebank]')].map((b) => ({ path: b.dataset.voicebank, text: b.textContent.replace(/\\s+/g, ' ').trim() }));
      return { open: Boolean(document.querySelector('dialog[open]')), rows };
    })()`);
    await shot('01-picker');

    // 逐个加载：确认条目数、采样能通过 museline://voicebank/ 读到
    const loads = [];
    for (const row of listed.rows) {
      const result = await run(`(async () => {
        const loaded = await window.museline.voicebankLoad(${JSON.stringify(row.path)});
        if (!loaded.ok) return { ok: false, error: loaded.error };
        const withFile = loaded.entries.find((entry) => entry.file) || loaded.entries[0];
        const response = await fetch('museline://voicebank/' + encodeURI(withFile.file));
        const bytes = (await response.arrayBuffer()).byteLength;
        return { ok: true, name: loaded.name, entries: loaded.entries.length, files: loaded.files.length, sampleFile: withFile.file, sampleBytes: bytes, alias: withFile.alias };
      })()`);
      loads.push({ bank: row.path, ...result });
    }

    // 界面路径：点第三行真的会换声库
    await run(`document.getElementById('choose-voicebank').click()`);
    await pause(700);
    const clicked = await run(`(async () => {
      const rows = [...document.querySelectorAll('[data-voicebank]')];
      if (rows.length < 2) return { ok: false, error: '列表少于两行' };
      rows[1].click();
      await new Promise((r) => setTimeout(r, 1200));
      return { ok: true, toast: (document.getElementById('status-message')?.textContent || '').trim(), label: document.getElementById('choose-voicebank')?.textContent.trim() };
    })()`);
    await pause(500);
    await shot('02-loaded');

    const direct = await run(`(async () => {
      const rows = await window.museline.voicebankLibrary();
      const target = rows.banks[0];
      const result = await window.museline.voicebankLicense(target.path);
      return { ok: Boolean(result && result.ok), file: result && result.file, length: (result && result.text || '').length };
    })()`);
    const license = await run(`(async () => {
      document.getElementById('choose-voicebank').click();
      await new Promise((r) => setTimeout(r, 600));
      const chips = [...document.querySelectorAll('[data-license]')];
      const chip = chips[0];
      if (!chip) return { ok: false, error: '没有条款按钮', dialogOpen: Boolean(document.querySelector('dialog[open]')), rows: document.querySelectorAll('[data-voicebank]').length };
      chip.click();
      await new Promise((r) => setTimeout(r, 500));
      const text = document.querySelector('.voicebank-license-text')?.textContent || '';
      return { ok: text.length > 20, length: text.length, head: text.slice(0, 60) };
    })()`);
    await shot('03-license');

    console.log('direct license probe', JSON.stringify(direct));
    const failures = [];
    if (!hasField) failures.push('歌声声部没有出现“声库”入口');
    if (!listed.open) failures.push('声库库对话框没有打开');
    if (listed.rows.length < 4) failures.push(`声库库只列出 ${listed.rows.length} 个声库`);
    for (const load of loads) {
      if (!load.ok) { failures.push(`${path.basename(load.bank)} 加载失败：${load.error}`); continue; }
      if (load.entries < 80) failures.push(`${path.basename(load.bank)} 发音只有 ${load.entries}`);
      if (!(load.sampleBytes > 1000)) failures.push(`${path.basename(load.bank)} 采样读不到（${load.sampleBytes} 字节）`);
    }
    if (!clicked.ok) failures.push(`点击换声库失败：${clicked.error}`);
    else if (!/声库已加载/.test(clicked.toast)) failures.push(`换声库后没有提示：${clicked.toast}`);
    if (!license.ok) failures.push(`条款打不开：${license.error || license.length}`);
    console.log(JSON.stringify({ ok: failures.length === 0, failures, errors, listed: listed.rows.map((row) => row.path), loads, clicked, license }, null, 2));
    app.exit(failures.length === 0 && errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(String((error && error.stack) || error));
    app.exit(1);
  }
});
