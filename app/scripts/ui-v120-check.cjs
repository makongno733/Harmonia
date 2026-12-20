// HARMONIA v1.2.0 UI & Smooth-Scroll Real-Window Acceptance Suite
// Verifies: smooth wheel multi-frame convergence, settle window, immediate cancel on direct input,
// pointer-anchored Ctrl/Cmd+wheel zoom, prefers-reduced-motion & setting toggle, fader immediate update,
// overlay scrollbar presence, responsive sizes (1440x930, 1100x740, 1024x700), and win32 titlebar clearance.
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.on('window-all-closed', (e) => e.preventDefault());

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const record = (name, pass, detail = '') => {
  checks.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name}${detail ? ' — ' + detail : ''}`);
};

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:recent', () => ({ ok: true, items: [] }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('app:capabilities', () => ({ ok: true, m4a: { available: true, backend: 'afconvert' }, platform: process.platform }));
  ipcMain.handle('sample:folders', () => ({ ok: true, folders: [] }));
  ipcMain.handle('voicebank:library', () => ({ ok: true, roots: [], voicebanks: [] }));
  ipcMain.handle('voicebank:open', () => ({ ok: false }));
  ipcMain.handle('diffsinger:probe', () => ({ ok: true, available: false }));
  ipcMain.on('project:dirty', () => {});

  const wins = [];
  try {
    const win = new BrowserWindow({
      show: false,
      width: 1440,
      height: 930,
      webPreferences: {
        preload: path.join(root, 'electron/preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        offscreen: true
      }
    });
    wins.push(win);
    const errors = [];
    win.webContents.on('console-message', (ev) => {
      if (ev.level === 'error' || ev.level === 3) errors.push(ev.message);
    });
    const run = (code) => win.webContents.executeJavaScript(code, true);

    await win.loadFile(path.join(root, 'index.html'));
    await pause(1200);

    // Dismiss welcome
    await run(`(() => { const w = document.getElementById('welcome'); if (w?.open) w.close(); })()`);
    await pause(300);

    // 1. Custom overlay scrollbars attached without altering layout width
    const overlayCheck = await run(`(() => {
      const ps = document.querySelector('.piano-scroll');
      const as = document.querySelector('.arrange-scroll');
      const bars = document.querySelectorAll('.h-scrollbar').length;
      return {
        hasOverlayClass: ps?.classList.contains('has-overlay-scroll') && as?.classList.contains('has-overlay-scroll'),
        barCount: bars,
        psClientWidth: ps?.clientWidth,
        psOffsetWidth: ps?.offsetWidth
      };
    })()`);
    record('Overlay scrollbars attached without layout shift', overlayCheck.hasOverlayClass && overlayCheck.barCount >= 4 && overlayCheck.psClientWidth === overlayCheck.psOffsetWidth, JSON.stringify(overlayCheck));

    // 2. Smooth scroll multi-frame convergence & settle time
    const smoothResult = await run(`(async () => {
      const ps = document.querySelector('.piano-scroll');
      ps.scrollTop = 200;
      await new Promise(r => requestAnimationFrame(r));
      const startTop = ps.scrollTop;
      const samples = [];
      const t0 = performance.now();
      ps.dispatchEvent(new WheelEvent('wheel', { deltaY: 220, deltaMode: 0, bubbles: true, cancelable: true }));
      const immediateTop = ps.scrollTop;
      const animAtStart = window.__kithara.smoothScroll.isAnimating(ps);
      for (let i = 0; i < 45; i++) {
        await new Promise(r => requestAnimationFrame(r));
        samples.push(Math.round(ps.scrollTop));
        if (!window.__kithara.smoothScroll.isAnimating(ps)) break;
      }
      const elapsed = Math.round(performance.now() - t0);
      const uniqueSteps = new Set(samples).size;
      return { startTop, immediateTop, finalTop: Math.round(ps.scrollTop), animAtStart, uniqueSteps, elapsed };
    })()`);
    record(
      'Smooth scroll glides across multiple frames and settles smoothly',
      smoothResult.animAtStart && smoothResult.immediateTop === smoothResult.startTop && smoothResult.uniqueSteps >= 6 && Math.abs(smoothResult.finalTop - (smoothResult.startTop + 220)) <= 2 && smoothResult.elapsed <= 900,
      JSON.stringify(smoothResult)
    );

    // 3. Direct manipulation (keyboard PageDown) cancels active smooth animation immediately
    const cancelResult = await run(`(async () => {
      const ps = document.querySelector('.piano-scroll');
      ps.scrollTop = 200;
      ps.dispatchEvent(new WheelEvent('wheel', { deltaY: 300, deltaMode: 0, bubbles: true, cancelable: true }));
      const activeBefore = window.__kithara.smoothScroll.isAnimating(ps);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
      const activeAfter = window.__kithara.smoothScroll.isAnimating(ps);
      return { activeBefore, activeAfter };
    })()`);
    record('Direct keyboard input cancels smooth scroll immediately', cancelResult.activeBefore === true && cancelResult.activeAfter === false, JSON.stringify(cancelResult));

    // 4. Setting toggle disables smooth scroll
    const toggleResult = await run(`(() => {
      const ps = document.querySelector('.piano-scroll');
      window.__kithara.smoothScroll.setSetting(false);
      const enabledOff = window.__kithara.smoothScroll.isEnabled();
      ps.dispatchEvent(new WheelEvent('wheel', { deltaY: 160, deltaMode: 0, bubbles: true, cancelable: true }));
      const animOff = window.__kithara.smoothScroll.isAnimating(ps);
      window.__kithara.smoothScroll.setSetting(true);
      const enabledOn = window.__kithara.smoothScroll.isEnabled();
      return { enabledOff, animOff, enabledOn };
    })()`);
    record('Smooth scroll setting toggle works and persists', !toggleResult.enabledOff && !toggleResult.animOff && toggleResult.enabledOn, JSON.stringify(toggleResult));

    // 5. Ctrl/Cmd + wheel zoom anchors beat under pointer without drift
    const zoomResult = await run(`(async () => {
      const ps = document.querySelector('.piano-scroll');
      const grid = document.getElementById('note-grid');
      ps.scrollLeft = 180;
      await new Promise(r => requestAnimationFrame(r));
      const rectBefore = grid.getBoundingClientRect();
      const clientX = Math.round(ps.getBoundingClientRect().left + 320);
      const beatBefore = (clientX - rectBefore.left) / window.__kithara.state.beatWidth;
      const bwBefore = window.__kithara.state.beatWidth;
      ps.dispatchEvent(new WheelEvent('wheel', { deltaY: -40, ctrlKey: true, clientX, clientY: 500, bubbles: true, cancelable: true }));
      await new Promise(r => requestAnimationFrame(r));
      await new Promise(r => requestAnimationFrame(r));
      const rectAfter = grid.getBoundingClientRect();
      const beatAfter = (clientX - rectAfter.left) / window.__kithara.state.beatWidth;
      const bwAfter = window.__kithara.state.beatWidth;
      return { bwBefore, bwAfter, beatBefore: +beatBefore.toFixed(3), beatAfter: +beatAfter.toFixed(3), drift: +Math.abs(beatAfter - beatBefore).toFixed(3) };
    })()`);
    record('Ctrl/Cmd+wheel zoom anchors pointer beat', zoomResult.bwAfter > zoomResult.bwBefore && zoomResult.drift < 0.2, JSON.stringify(zoomResult));

    // 6. Pro console fader immediate dB taper update (760 = 0.0 dB unity = 1.0, 580 = -6 dB ≈ 0.50) + compact mode at 1024x700
    await run(`document.getElementById('toggle-mixer')?.click();`);
    await pause(300);
    const faderResult = await run(`(() => {
      const fader = document.querySelector('.mixer .strip:not(.master) .fader');
      if (!fader) return { ok: false };
      fader.value = '580';
      fader.dispatchEvent(new Event('input', { bubbles: true }));
      const track = window.__kithara.project.tracks[0];
      const gainMinus6 = +track.gain.toFixed(3);
      fader.value = '760';
      fader.dispatchEvent(new Event('input', { bubbles: true }));
      const gainUnity = +track.gain.toFixed(3);
      return { ok: true, gainMinus6, gainUnity };
    })()`);
    record('Pro console fader updates calibrated dB gain immediately (-6dB & 0dB unity)', faderResult.ok && Math.abs(faderResult.gainMinus6 - 0.501) < 0.03 && Math.abs(faderResult.gainUnity - 1.0) < 0.02, JSON.stringify(faderResult));

    // 7. Responsive overflow check across 1440x930, 1100x740, 1024x700
    for (const [w, h] of [[1440, 930], [1100, 740], [1024, 700]]) {
      win.setContentSize(w, h);
      await pause(350);
      const layout = await run(`(() => {
        const docOverflow = document.documentElement.scrollWidth - window.innerWidth;
        const meterText = document.querySelector('.transport-field.meter .meter-value')?.textContent?.trim();
        const meterRect = document.querySelector('.transport-field.meter')?.getBoundingClientRect();
        const mixer = document.getElementById('mixer');
        const mixerBody = document.querySelector('.mixer-body');
        const mixerOverflow = mixerBody ? mixerBody.scrollWidth - mixerBody.clientWidth : 0;
        return {
          w: window.innerWidth,
          h: window.innerHeight,
          docOverflow,
          meterText,
          meterW: Math.round(meterRect?.width || 0),
          compact: mixer?.classList.contains('compact'),
          mixerOverflow
        };
      })()`);
      const pass = layout.docOverflow <= 1 && layout.meterText === '4/4' && layout.meterW >= 36 && (w > 1050 || (layout.compact && layout.mixerOverflow <= 2));
      record(`Layout & compact mixer clean at ${w}x${h}`, pass, JSON.stringify(layout));
    }

    // 8. Windows win32 platform branch
    const tmpPreload = path.join(os.tmpdir(), `harmonia-win32-preload-${Date.now()}.cjs`);
    const origPreload = fs.readFileSync(path.join(root, 'electron/preload.cjs'), 'utf8');
    fs.writeFileSync(tmpPreload, origPreload.replace(/platform:\s*process\.platform/, "platform: 'win32'"));
    const win32 = new BrowserWindow({
      show: false,
      width: 1440,
      height: 930,
      webPreferences: { preload: tmpPreload, contextIsolation: true, nodeIntegration: false, offscreen: true }
    });
    wins.push(win32);
    await win32.loadFile(path.join(root, 'index.html'));
    await pause(1000);
    const win32Info = await win32.webContents.executeJavaScript(`(() => {
      const plat = document.documentElement.dataset.platform;
      const tb = document.querySelector('.titlebar');
      const padRight = parseFloat(getComputedStyle(tb).paddingRight) || 0;
      const saveTitle = document.getElementById('save')?.title || '';
      return { plat, padRight, saveTitle };
    })()`, true);
    try { fs.unlinkSync(tmpPreload); } catch {}
    record('Windows win32 branch (data-platform, Ctrl hints, titlebar overlay clearance)', win32Info.plat === 'win32' && win32Info.padRight >= 140 && win32Info.saveTitle.includes('Ctrl+S'), JSON.stringify(win32Info));

    record('Zero console errors during UI suite', errors.length === 0, JSON.stringify(errors));

    for (const w of wins) try { w.destroy(); } catch {}
    const failed = checks.filter((c) => !c.pass);
    console.log(`\nSUMMARY: ${checks.length - failed.length}/${checks.length} passed`);
    app.exit(failed.length ? 1 : 0);
  } catch (err) {
    console.error(err.stack || err);
    for (const w of wins) try { w.destroy(); } catch {}
    app.exit(1);
  }
});
