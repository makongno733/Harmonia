// Runs the actual workshop renderer and the locally installed DiffSinger model.
// Only project loading and the native save dialog are replaced by isolated test handlers.
const { app, BrowserWindow, ipcMain } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const diffsinger = require('../electron/diffsinger.cjs');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-ds-workshop-'));
  const { newProject, createVocalTrack } = await import('../src/model.mjs');
  const project = newProject();
  project.soundfont = false;
  project.tracks = [createVocalTrack('Chiaki QA', 8, [
    { start: .5, duration: 1, pitch: 60, lyric: 'あ' },
    { start: 1.5, duration: 1, pitch: 62, lyric: 'か' }
  ])];
  project.tracks[0].vocal = { engine: 'diffsinger', language: 'en' };
  const calls = [];
  const out = path.join(dir, 'workshop.wav');
  ipcMain.handle('project:recovery', () => ({ ok: true, project }));
  ipcMain.handle('ai:settings', () => ({ ok: true }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [] }));
  ipcMain.on('project:dirty', () => {});
  ipcMain.handle('diffsinger:probe', () => diffsinger.probe(dir));
  ipcMain.handle('diffsinger:render', async (_event, { spec }) => {
    const result = await diffsinger.render({ userData: dir, spec });
    calls.push({ spec, cached: Boolean(result.cached) });
    return { ok: true, bytes: new Uint8Array(result.bytes), cached: result.cached };
  });
  ipcMain.handle('file:export', (_event, { bytes }) => {
    fs.writeFileSync(out, Buffer.from(bytes));
    return { ok: true, path: out };
  });
  const win = new BrowserWindow({
    show: false, width: 1440, height: 900,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), backgroundThrottling: false }
  });
  await win.loadFile(path.join(root, 'index.html'));
  const status = await win.webContents.executeJavaScript(`(async () => {
    const find = async (selector, done = () => true) => {
      for (let i = 0; i < 600; i++) {
        const el = document.querySelector(selector);
        if (el && done(el)) return el;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error(selector + ': ' + document.getElementById('vw-status')?.textContent);
    };
    (await find('#open-vocal-workshop')).click();
    const input = await find('.vw-text');
    input.value = 'hello world';
    input.dispatchEvent(new Event('change'));
    (await find('#vw-run')).click();
    await find('#vw-status', el => /渲染完成.*DiffSinger/.test(el.textContent));
    (await find('#vw-export')).click();
    return (await find('#vw-status', el => /已导出 WAV.*DiffSinger/.test(el.textContent))).textContent;
  })()`, true);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].spec.language, 'en');
  assert.deepEqual(calls[0].spec.notes.map(note => note.lyric), ['hello', 'world']);
  assert.equal(calls[1].cached, true);
  const wav = fs.readFileSync(out);
  const rate = wav.readUInt32LE(24);
  let peak = 0;
  for (let i = 44; i + 1 < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  assert.ok(peak > 1000);
  assert.ok(wav.subarray(44, 44 + Math.floor(rate * .3) * 2).every(byte => byte === 0), '保留前置休止');
  console.log(JSON.stringify({ status, peak, rate, out }));
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
