// 验收：循环区间拉出来 / 拖到相同位置拉没取消 / 点掉循环按钮即消失 / 钢琴窗标尺同步 / 各类弹出菜单与选行取消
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
  const win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 900,
    webPreferences: {
      preload: path.join(root, 'electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      offscreen: true
    }
  });
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 3) errors.push(event.message);
  });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const result = await win.webContents.executeJavaScript(`(async () => {
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const welcome = document.getElementById('welcome');
      if (welcome && welcome.open) welcome.close();
      await wait(120);
      const out = {};
      const getRuler = () => document.getElementById('time-ruler');
      const getBeatW = () => Number(getComputedStyle(document.documentElement).getPropertyValue('--timeline-beat').replace('px', '')) || 28;
      const xAt = (beat) => getRuler().getBoundingClientRect().left + beat * getBeatW();
      const yRuler = () => getRuler().getBoundingClientRect().top + 14;
      const fire = (type, x, target, button = 0) => (target || getRuler()).dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: yRuler(), button, pointerId: 1 })
      );

      // 初始无局部循环区间
      out.beforeHidden = Boolean(document.querySelector('#loop-region.hidden')) && Boolean(document.querySelector('#loop-bar.hidden'));

      // 1. 标尺上拉出第 2–3 小节（beat 4 → 12）
      fire('pointerdown', xAt(4.2));
      fire('pointermove', xAt(8));
      fire('pointermove', xAt(11.8));
      fire('pointerup', xAt(11.8));
      await wait(160);
      const bw = getBeatW();
      const region = document.getElementById('loop-region');
      const bar = document.getElementById('loop-bar');
      out.regionVisible = Boolean(region) && !region.classList.contains('hidden') && Boolean(bar) && !bar.classList.contains('hidden');
      out.regionLeft = Math.round(parseFloat(region.style.left || '0'));
      out.regionWidth = Math.round(parseFloat(region.style.width || '0'));
      out.expected = { left: 4 * bw, width: 8 * bw };
      out.loopActive = document.getElementById('loop').classList.contains('active');
      out.toast = document.getElementById('status-message')?.textContent || '';

      // 2. 拖动右边缘手柄向外「拉出来」到第 5 小节（beat 20）
      const rightHandle = document.querySelector('[data-loop-handle="right"]');
      fire('pointerdown', xAt(12), rightHandle);
      fire('pointermove', xAt(16), document);
      fire('pointermove', xAt(20), document);
      fire('pointerup', xAt(20), document);
      await wait(160);
      out.expandedRange = window.__kithara.state.loopRange;
      out.expandedOk = out.expandedRange?.start === 4 && out.expandedRange?.end === 20;

      // 3. 轻点标尺空白处只定位播放头，不破坏已有循环
      fire('pointerdown', xAt(24));
      fire('pointerup', xAt(24));
      await wait(120);
      out.tapKeepsRegion = window.__kithara.state.loopRange?.start === 4 && window.__kithara.state.loopRange?.end === 20;

      // 4. 拖动右边缘手柄一直拖回左边缘相同的位置（beat 4）→「拉没 / 取消循环」
      const rightHandle2 = document.querySelector('[data-loop-handle="right"]');
      fire('pointerdown', xAt(20), rightHandle2);
      fire('pointermove', xAt(10), document);
      fire('pointermove', xAt(4), document);
      out.collapsingVisual = document.getElementById('loop-bar')?.classList.contains('collapsing') || false;
      fire('pointerup', xAt(4), document);
      await wait(160);
      out.dragToSameSpotClearsRange = window.__kithara.state.loopRange === null && window.__kithara.audio.loopRange === null;
      out.dragToSameSpotHidesOverlay = Boolean(document.querySelector('#loop-region.hidden')) && Boolean(document.querySelector('#loop-bar.hidden'));
      out.dragToSameSpotTurnsLoopOff = !document.getElementById('loop').classList.contains('active');

      // 5. 再拉出第 2–4 小节，然后拖左边缘到右边缘相同位置 → 同样拉没取消
      fire('pointerdown', xAt(4.2));
      fire('pointermove', xAt(15.8));
      fire('pointerup', xAt(15.8));
      await wait(140);
      const leftHandle = document.querySelector('[data-loop-handle="left"]');
      fire('pointerdown', xAt(4), leftHandle);
      fire('pointermove', xAt(16), document);
      fire('pointerup', xAt(16), document);
      await wait(140);
      out.leftEdgeCollapseOk = window.__kithara.state.loopRange === null && Boolean(document.querySelector('#loop-region.hidden'));

      // 6. 再拉出一段循环，再点击顶部循环按钮关闭 → 区间必须彻底消失（「点掉也就没有」）
      fire('pointerdown', xAt(8.1));
      fire('pointermove', xAt(15.9));
      fire('pointerup', xAt(15.9));
      await wait(140);
      const beforeClickOff = window.__kithara.state.loopRange;
      document.getElementById('loop').click();
      await wait(140);
      out.loopBtnClickOffClearsAll = Boolean(beforeClickOff)
        && !document.getElementById('loop').classList.contains('active')
        && window.__kithara.state.loopRange === null
        && window.__kithara.audio.loopRange === null
        && Boolean(document.querySelector('#loop-region.hidden'))
        && Boolean(document.querySelector('#loop-bar.hidden'));

      // 7. 再次点击循环按钮开启，开启整首循环；再在标尺拖出又拖回同一处不留下残留
      document.getElementById('loop').click();
      await wait(120);
      out.loopOnAgain = document.getElementById('loop').classList.contains('active') && window.__kithara.state.loopRange === null;
      fire('pointerdown', xAt(8));
      fire('pointermove', xAt(16));
      fire('pointermove', xAt(8.1));
      fire('pointerup', xAt(8.1));
      await wait(120);
      out.dragOutAndBackNoGhost = window.__kithara.state.loopRange === null && Boolean(document.querySelector('#loop-region.hidden'));

      // 8. 验证「诸如此类」：和声/工具面板点击外部和 Esc 可关闭、不会叠加卡死
      document.getElementById('harmony-toggle').click();
      await wait(80);
      const harmOpen1 = Boolean(document.querySelector('.harmony-menu'));
      document.getElementById('tools-toggle').click();
      await wait(80);
      const exclusiveTools = !document.querySelector('.harmony-menu') && Boolean(document.querySelector('.tools-panel'));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      await wait(80);
      const escClosedTools = !document.querySelector('.tools-panel');
      document.getElementById('harmony-toggle').click();
      await wait(80);
      document.querySelector('.statusbar')?.click();
      await wait(80);
      const outsideClosedHarm = !document.querySelector('.harmony-menu');
      out.popoverDetails = { harmOpen1, exclusiveTools, escClosedTools, outsideClosedHarm };
      out.popoversDismissOk = harmOpen1 && exclusiveTools && escClosedTools && outsideClosedHarm;

      // 8b. 验证钢琴窗标尺也能拖出循环、拖回同一处取消、右键取消
      const pRuler = document.getElementById('piano-ruler-inner');
      const pRect = pRuler.getBoundingClientRect();
      const pBw = window.__kithara.state.beatWidth || 52;
      const pxAt = (beat) => pRect.left + beat * pBw;
      const pFire = (type, x, target, button = 0) => (target || pRuler).dispatchEvent(
        new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: pRect.top + 10, button, pointerId: 2 })
      );
      pFire('pointerdown', pxAt(0.2));
      pFire('pointermove', pxAt(4));
      pFire('pointermove', pxAt(7.8));
      pFire('pointerup', pxAt(7.8));
      await wait(140);
      const pLoopSet = Boolean(window.__kithara.state.loopRange) && !document.getElementById('piano-loop-bar')?.classList.contains('hidden');
      const pRight = document.querySelector('[data-piano-loop-handle="right"]');
      pFire('pointerdown', pxAt(8), pRight);
      pFire('pointermove', pxAt(0), document);
      pFire('pointerup', pxAt(0), document);
      await wait(140);
      const pLoopCleared = window.__kithara.state.loopRange === null && Boolean(document.querySelector('#piano-loop-bar.hidden'));
      out.pianoRulerLoopOk = pLoopSet && pLoopCleared;

      // 8c. 验证循环条 × 按钮与右键标尺可取消循环
      fire('pointerdown', xAt(4.2));
      fire('pointermove', xAt(11.8));
      fire('pointerup', xAt(11.8));
      await wait(120);
      const clearBtn = document.getElementById('loop-clear-btn');
      fire('pointerdown', xAt(8), clearBtn);
      await wait(120);
      const xCleared = window.__kithara.state.loopRange === null && !document.getElementById('loop').classList.contains('active');
      fire('pointerdown', xAt(4.2));
      fire('pointermove', xAt(11.8));
      fire('pointerup', xAt(11.8));
      await wait(120);
      fire('pointerdown', xAt(8), getRuler(), 2);
      await wait(120);
      const rightClickCleared = window.__kithara.state.loopRange === null && !document.getElementById('loop').classList.contains('active');
      out.clearBtnAndRightClickOk = xCleared && rightClickCleared;

      // 9. 验证「选行」按钮再点一次可取消全选，以及静音切换正确同步 is-muted
      const rowSelBtn = document.querySelector('[data-select-track-row]');
      let rowToggleOk = true;
      if (rowSelBtn) {
        rowSelBtn.click();
        await wait(80);
        const countAfterSelect = window.__kithara.state.notes.size;
        document.querySelector('[data-select-track-row]').click();
        await wait(80);
        rowToggleOk = countAfterSelect > 0 && window.__kithara.state.notes.size === 0;
      }
      const muteBtn = document.querySelector('#track-rows [data-mute]');
      let muteClassOk = true;
      if (muteBtn) {
        const tid = muteBtn.dataset.mute;
        muteBtn.click();
        await wait(60);
        const onRow = document.querySelector(\`.track-row[data-track="\${tid}"]\`)?.classList.contains('is-muted');
        muteBtn.click();
        await wait(60);
        const offRow = !document.querySelector(\`.track-row[data-track="\${tid}"]\`)?.classList.contains('is-muted');
        muteClassOk = Boolean(onRow && offRow);
      }
      out.rowToggleOk = rowToggleOk;
      out.muteClassOk = muteClassOk;
      return out;
    })()`, true);

    const checks = [
      'beforeHidden',
      'regionVisible',
      'loopActive',
      'expandedOk',
      'tapKeepsRegion',
      'collapsingVisual',
      'dragToSameSpotClearsRange',
      'dragToSameSpotHidesOverlay',
      'dragToSameSpotTurnsLoopOff',
      'leftEdgeCollapseOk',
      'loopBtnClickOffClearsAll',
      'loopOnAgain',
      'dragOutAndBackNoGhost',
      'popoversDismissOk',
      'pianoRulerLoopOk',
      'clearBtnAndRightClickOk',
      'rowToggleOk',
      'muteClassOk'
    ];
    const geometry = result.regionLeft === result.expected.left && Math.abs(result.regionWidth - result.expected.width) <= 2;
    const report = {
      ok: checks.every((key) => result[key] === true) && geometry && /循环/.test(result.toast) && errors.length === 0,
      result,
      errors
    };
    fs.writeFileSync('/tmp/kithara-loop.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    app.exit(report.ok ? 0 : 1);
  } catch (error) {
    fs.writeFileSync('/tmp/kithara-loop.json', JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
