// 交互审计：量“对齐、重复、可点面积、缩放锚点”，不靠肉眼感觉。
// 用法：npx electron scripts/ux-audit.cjs [width] [height]
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const width = Number(process.argv[2]) || 1440;
const height = Number(process.argv[3]) || 900;
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '2');

const PROBE = String.raw`(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), cy: Math.round(r.top + r.height / 2) }; };
  const label = (el) => el.id ? '#' + el.id : el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/)[0] : '');
  const out = { alignment: {}, duplicates: {}, touch: [], zoom: {} };

  // 工具条里每个控件的纵向中心是否一致
  for (const bar of ['.piano-toolbar', '.transport', '.section-head', '.mixer-head']) {
    const host = document.querySelector(bar);
    if (!host) continue;
    const kids = [...host.querySelectorAll(':scope > * , .editor-tools > *, .transport-controls > *, .history-controls > *')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; })
      .map((el) => ({ el: label(el), ...rect(el) }));
    const centers = [...new Set(kids.map((k) => k.cy))];
    out.alignment[bar] = {
      count: kids.length,
      centers,
      drift: centers.length > 1 ? Math.max(...centers) - Math.min(...centers) : 0,
      heights: [...new Set(kids.map((k) => k.h))],
      items: kids
    };
  }

  // 重复 id / 同一动作的多入口
  const seen = new Map();
  for (const el of document.querySelectorAll('[id]')) seen.set(el.id, (seen.get(el.id) || 0) + 1);
  out.duplicates.ids = [...seen].filter(([, n]) => n > 1).map(([id, n]) => id + '×' + n);
  out.duplicates.buttons = [...document.querySelectorAll('button')].length;
  out.duplicates.toolbarButtons = [...document.querySelectorAll('.piano-toolbar button')].map(label);

  // 可点面积：小于 22×18 的按钮在触控板上很难点
  for (const btn of document.querySelectorAll('button')) {
    const r = btn.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.width < 22 || r.height < 18) out.touch.push({ el: label(btn), w: Math.round(r.width), h: Math.round(r.height) });
  }

  // 声部行：名字行与混音行是否左右齐平
  const row = document.querySelector('.track-row[data-track]');
  if (row) {
    const line = row.querySelector('.track-line');
    const mix = row.querySelector('.track-mix');
    out.alignment.trackRow = {
      line: rect(line),
      mix: rect(mix),
      buttons: row.querySelector('.track-buttons') ? rect(row.querySelector('.track-buttons')) : null,
      slider: row.querySelector('.track-gain') ? rect(row.querySelector('.track-gain')) : null,
      pan: row.querySelector('.track-pan') ? rect(row.querySelector('.track-pan')) : null,
      height: rect(row).h
    };
  }

  const zoom = document.getElementById('zoom');
  if (zoom) {
    const style = getComputedStyle(zoom);
    out.zoom = { rect: rect(zoom), background: style.backgroundColor, border: style.borderTopWidth, value: zoom.value, min: zoom.min, max: zoom.max };
  }
  out.scroll = (() => { const s = document.querySelector('.piano-scroll'); return s ? { left: s.scrollLeft, width: s.clientWidth, content: s.scrollWidth } : null; })();
  return out;
})()`;

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  const problems = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) problems.push(event.message); });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1500);
    const before = await run(PROBE);
    // 捏合缩放：模拟触控板的 ctrl+wheel，锚点应钉住指针下的拍子
    const pinch = await run(`(() => {
      const scroll = document.querySelector('.piano-scroll');
      const grid = document.getElementById('note-grid');
      const r = grid.getBoundingClientRect();
      const before = { width: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--beat-width')), beat: (r.left === undefined ? 0 : 0) };
      const pointerX = r.left + 300;
      before.beat = (pointerX - r.left) / parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--beat-width'));
      for (let i = 0; i < 12; i += 1) {
        scroll.dispatchEvent(new WheelEvent('wheel', { deltaY: -6, ctrlKey: true, clientX: pointerX, clientY: r.top + 120, bubbles: true, cancelable: true }));
      }
      return before;
    })()`);
    await pause(320);
    const after = await run(`(() => {
      const grid = document.getElementById('note-grid');
      const r = grid.getBoundingClientRect();
      const width = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--beat-width'));
      const scroll = document.querySelector('.piano-scroll');
      const pointerX = r.left + 300;
      return { width, beatUnderPointer: (pointerX - r.left) / width, scrollLeft: Math.round(scroll.scrollLeft), slider: document.getElementById('zoom')?.value, notes: document.querySelectorAll('#note-layer .note').length, rebuilt: window.__kitharaRenders || 0 };
    })()`);
    console.log(JSON.stringify({ ok: true, before, pinch, after, problems }, null, 2));
    app.exit(0);
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: String(error && error.stack || error) }));
    app.exit(1);
  }
});
