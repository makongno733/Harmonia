// 验收：在小节标尺上拖动选择循环区间，再用循环按钮开关。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');
registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.on('project:dirty', () => {});
  const errors = [];
  const win = new BrowserWindow({ show: false, width: 1440, height: 900, webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true } });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const out = {};
      const ruler = document.getElementById('time-ruler');
      const rect = ruler.getBoundingClientRect();
      const beatWidth = Number(getComputedStyle(document.documentElement).getPropertyValue('--timeline-beat').replace('px', '')) || 28;
      const xAt = (beat) => rect.left + beat * beatWidth;
      const fire = (type, x, target) => (target || ruler).dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: rect.top + 10, button: 0, pointerId: 1 }));
      out.before = Boolean(document.querySelector('#loop-region.hidden'));

      // 从第 2 小节拖到第 4 小节（beat 4 → 12）
      fire('pointerdown', xAt(4.2));
      fire('pointermove', xAt(8));
      fire('pointermove', xAt(11.8));
      fire('pointerup', xAt(11.8));
      await wait(250);
      const region = document.getElementById('loop-region');
      out.regionVisible = Boolean(region) && !region.classList.contains('hidden');
      out.regionLeft = Math.round(parseFloat(region.style.left || '0'));
      out.regionWidth = Math.round(parseFloat(region.style.width || '0'));
      out.expected = { left: 4 * beatWidth, width: 8 * beatWidth };
      out.loopActive = document.getElementById('loop').classList.contains('active');
      out.toast = document.getElementById('status-message')?.textContent || '';

      // 循环按钮关闭
      document.getElementById('loop').click();
      await wait(120);
      out.loopOff = !document.getElementById('loop').classList.contains('active');
      document.getElementById('loop').click();
      await wait(120);
      out.loopOnAgain = document.getElementById('loop').classList.contains('active');

      // 轻点标尺只定位，不改变区间
      fire('pointerdown', xAt(16));
      fire('pointerup', xAt(16));
      await wait(150);
      const after = document.getElementById('loop-region');
      out.tapKeepsRegion = !after.classList.contains('hidden') && Math.round(parseFloat(after.style.width)) === out.regionWidth;

      // 极短拖动（不足一小节）不产生区间
      document.getElementById('loop').click();
      await wait(80);
      const oldLeft = after.style.left, oldWidth = after.style.width;
      fire('pointerdown', xAt(24));
      fire('pointermove', xAt(24.4));
      fire('pointerup', xAt(24.4));
      await wait(200);
      const kept = document.getElementById('loop-region');
      out.shortDragIgnored = kept.classList.contains('hidden') || (kept.style.left === oldLeft && kept.style.width === oldWidth);
      out.errors = 0;
      return out;
    })()`, true);
    const checks = ['before', 'regionVisible', 'loopActive', 'loopOff', 'loopOnAgain', 'tapKeepsRegion', 'shortDragIgnored'];
    const geometry = result.regionLeft === result.expected.left && Math.abs(result.regionWidth - result.expected.width) <= 2;
    const report = { ok: checks.every((key) => result[key] === true) && geometry && /循环/.test(result.toast), result, errors };
    fs.writeFileSync('/tmp/kithara-loop.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-loop.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
