// 禅定模式验收：真实渲染器里只用“指针定位 + ⌘ 数字键”完成编辑。
// 用法：npx electron scripts/zen-check.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = '/tmp/kithara-zen.json';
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
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const notes = () => [...document.querySelectorAll('[data-note]')];
      const hover = (pitch, beat) => {
        const grid = document.getElementById('note-grid');
        const rect = grid.getBoundingClientRect();
        const beatWidth = window.__kithara?.state?.beatWidth || 52;
        const x = rect.left + Math.max(2, Math.min(rect.width - 2, beat * beatWidth));
        const y = rect.top + (127 - pitch) * 18 + 9;
        grid.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
        return { x, y };
      };
      const press = (key) => document.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey: true, bubbles: true }));
      const out = {};

      // 1) 打开禅定模式
      document.getElementById('zen-toggle').click();
      await wait(120);
      out.zenOn = document.body.classList.contains('zen');
      out.zenBarVisible = Boolean(document.querySelector('.zen-bar'));
      out.zenSlots = document.querySelectorAll('.zen-key[data-zen-slot]').length;
      out.inspectorHidden = getComputedStyle(document.querySelector('.inspector')).display === 'none';

      // 2) 指针定位 + ⌘\` 写入
      const before = notes().length;
      hover(60, 1);
      await wait(60);
      press('\`');
      await wait(150);
      out.written = notes().length === before + 1;
      out.afterWrite = notes().length;

      // 3) ⌘1 删除指针下的音符
      press('1');
      await wait(150);
      out.deleted = notes().length === before;
      out.afterDelete = notes().length;

      // 4) 在高音空行写入一个孤立音符，再用 ⌘2 延长它
      // 音符层现在只挂载视口内的音符，所以选一行“视口顶部附近、当前为空”的音高
      const view = window.__kithara.noteWindow();
      const emptyPitch = view.toPitch - 1;
      const gridRect = document.getElementById('note-grid').getBoundingClientRect();
      const targetTop = gridRect.top + (127 - emptyPitch) * 18;
      const noteAtRow = () => [...document.querySelectorAll('[data-note]')].find((node) => Math.abs(node.getBoundingClientRect().top - targetTop) < 6);
      hover(emptyPitch, 2);
      await wait(60);
      press('\`');
      await wait(180);
      const created = noteAtRow();
      const widthBefore = created ? created.getBoundingClientRect().width : 0;
      press('2');
      await wait(220);
      const grown = noteAtRow();
      const widthAfter = grown ? grown.getBoundingClientRect().width : 0;
      out.longer = widthBefore > 0 && widthAfter > widthBefore;
      out.widths = [Math.round(widthBefore), Math.round(widthAfter)];

      // 5) 自定义快捷键：把 ⌘1 改成“写入音符”
      document.getElementById('zen-config').click();
      await wait(200);
      const dialog = document.querySelector('dialog[open]');
      out.keymapOpened = Boolean(dialog);
      out.keymapRows = dialog ? dialog.querySelectorAll('[data-zen-assign]').length : 0;
      const select = dialog?.querySelector('[data-zen-assign="1"]');
      if (select) { select.value = 'write'; select.dispatchEvent(new Event('change', { bubbles: true })); }
      document.getElementById('zen-save')?.click();
      await wait(160);
      out.keymapSaved = JSON.parse(localStorage.getItem('kithara.zen.keymap.v1') || '{}')['1'] === 'write';

      // 6) 新映射立即生效：⌘1 现在写入
      hover(64, 3);
      await wait(60);
      const beforeCustom = notes().length;
      press('1');
      await wait(160);
      out.customActive = notes().length === beforeCustom + 1;

      // 7) 恢复默认
      document.getElementById('zen-config').click();
      await wait(160);
      document.getElementById('zen-reset')?.click();
      await wait(160);
      out.reset = JSON.parse(localStorage.getItem('kithara.zen.keymap.v1') || '{}')['1'] === 'delete';

      // 8) 退出禅定
      document.getElementById('zen-toggle').click();
      await wait(120);
      out.zenOff = !document.body.classList.contains('zen');
      return out;
    })()`, true);
    const report = { ok: Object.entries(result).filter(([key]) => !['widths', 'afterWrite', 'afterDelete', 'zenSlots', 'keymapRows'].includes(key)).every(([, value]) => value !== false), result, errors };
    fs.writeFileSync(output, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync(output, JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
