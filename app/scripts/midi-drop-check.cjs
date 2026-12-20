// 验收：把 MIDI 拖进窗口 → 自动识别声部并分配到现有音源。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
const { Midi } = require('@tonejs/midi');

registerFontScheme();
app.disableHardwareAcceleration();

function buildMidi() {
  const midi = new Midi();
  midi.header.setTempo(128);
  midi.name = 'Drop Test';
  const piano = midi.addTrack();
  piano.channel = 0;
  piano.instrument.number = 0;
  piano.addNote({ midi: 60, ticks: 0, durationTicks: 480, velocity: 0.8 });
  piano.addNote({ midi: 64, ticks: 480, durationTicks: 480, velocity: 0.8 });
  const strings = midi.addTrack();
  strings.channel = 1;
  strings.instrument.number = 48;
  strings.addNote({ midi: 55, ticks: 0, durationTicks: 960, velocity: 0.7 });
  const drums = midi.addTrack();
  drums.channel = 9;
  drums.addNote({ midi: 36, ticks: 0, durationTicks: 120, velocity: 0.9 });
  drums.addNote({ midi: 38, ticks: 480, durationTicks: 120, velocity: 0.9 });
  return Buffer.from(midi.toArray());
}

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  const bytes = buildMidi();
  const errors = [];
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const base64 = bytes.toString('base64');
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const binary = atob(${JSON.stringify(base64)});
      const array = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) array[i] = binary.charCodeAt(i);
      const file = new File([array], 'drop-test.mid', { type: 'audio/midi' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const out = {};
      window.dispatchEvent(new DragEvent('dragenter', { bubbles: true, dataTransfer: dt }));
      out.hintVisible = !document.getElementById('drop-hint').hidden;
      window.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await wait(2200);
      out.hintHidden = document.getElementById('drop-hint').hidden;
      out.title = document.getElementById('project-name')?.value || '';
      out.tracks = [...document.querySelectorAll('#track-rows .track-row[data-track]')].map((row) => ({
        name: row.querySelector('.track-name-edit')?.value || row.dataset.instrument,
        instrument: row.dataset.instrument || row.querySelector('.track-instrument')?.textContent.trim()
      }));
      out.status = document.getElementById('save-status')?.textContent || '';
      out.message = document.getElementById('status-message')?.textContent || '';
      out.notes = document.querySelectorAll('[data-note]').length;
      return out;
    })()`, true);
    const ok = result.hintVisible === true && result.hintHidden === true && result.tracks.length === 3
      && /Drop Test/.test(result.title + result.status)
      && result.tracks.some((track) => /Standard|标准/i.test(track.instrument || ''))
      && /识别|音色|分配/.test(result.message + result.status)
      && result.notes >= 2;
    const report = { ok, result, errors };
    fs.writeFileSync('/tmp/kithara-midi-drop.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-midi-drop.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
