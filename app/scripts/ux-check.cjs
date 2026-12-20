// 交互验收：声部行内增益/声像、捏合缩放锚点、局部重绘。
// 用法：npx electron scripts/ux-check.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  installFontProtocol();
  for (const channel of ['project:recovery', 'project:autosave', 'ai:settings', 'font:list']) {
    ipcMain.handle(channel, () => ({ ok: true, model: '', hasKey: false, fonts: [], missing: [] }));
  }
  ipcMain.on('project:dirty', () => {});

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

  try {
    await win.loadFile(path.join(root, 'index.html'));
    await pause(1500);

    const report = await run(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const out = {};
      const api = window.__kithara;
      const track = api.project.tracks[0];

      // ① 混音台推子：拖动实时改工程，松手记一次撤销
      document.getElementById('toggle-mixer').click();
      await wait(160);
      const slider = document.querySelector('.strip.active input[data-mix="gain"]') || document.querySelector('.strip input[data-mix="gain"]');
      out.hasMixerGain = Boolean(slider);
      const undoDepth = () => document.getElementById('undo').disabled ? 0 : 1;
      const beforeUndo = undoDepth();
      out.startGain = +track.gain.toFixed(2);
      const sliderBox = slider.getBoundingClientRect();
      slider.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: sliderBox.left + 8, clientY: sliderBox.top + 5 }));
      slider.value = '35';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      out.liveGain = +api.project.tracks[0].gain.toFixed(2);
      slider.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(160);
      out.committedGain = +api.project.tracks[0].gain.toFixed(2);
      out.undoEnabled = undoDepth() === 1;
      document.getElementById('undo').click();
      await wait(160);
      out.gainAfterUndo = +api.project.tracks[0].gain.toFixed(2);
      out.singleUndoEntry = beforeUndo === 0 ? true : null;

      // ② 混音台声像：改值 → 数值与读数同步，双击复位
      const chip = document.querySelector('.strip.active [data-pan-track]') || document.querySelector('[data-pan-track]');
      out.hasPanSlot = Boolean(chip);
      out.panLabelStart = chip.nextElementSibling.textContent.trim();
      chip.value = '60';
      chip.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(100);
      out.panValue = +api.project.tracks[0].pan.toFixed(2);
      out.panLabel = (document.querySelector('.strip.active [data-pan-track]') || document.querySelector('[data-pan-track]')).nextElementSibling.textContent.trim();
      (document.querySelector('.strip.active [data-pan-track]') || document.querySelector('[data-pan-track]')).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await wait(160);
      out.panAfterReset = +api.project.tracks[0].pan.toFixed(2);
      document.getElementById('toggle-mixer').click();
      await wait(120);

      // ③ 捏合缩放：指针下的拍子必须钉住
      const scroll = document.getElementById('piano-scroll');
      const grid = document.getElementById('note-grid');
      scroll.scrollLeft = 900;
      await wait(60);
      const startRect = grid.getBoundingClientRect();
      const pointerX = startRect.left + 320;
      const startWidth = api.state.beatWidth;
      const startBeat = (pointerX - startRect.left) / startWidth;
      const shell = document.getElementById('piano-scroll');
      const toolbar = document.querySelector('.piano-toolbar');
      for (let i = 0; i < 10; i += 1) {
        scroll.dispatchEvent(new WheelEvent('wheel', { deltaY: -6, ctrlKey: true, clientX: pointerX, clientY: startRect.top + 140, bubbles: true, cancelable: true }));
      }
      await wait(250);
      const endRect = grid.getBoundingClientRect();
      out.zoomWidth = +api.state.beatWidth.toFixed(1);
      out.zoomGrew = api.state.beatWidth > startWidth;
      out.anchorDriftBeats = +Math.abs((pointerX - endRect.left) / api.state.beatWidth - startBeat).toFixed(2);
      out.sliderSynced = Math.abs(Number(document.getElementById('zoom').value) - api.state.beatWidth) < 2;
      // 界面外壳不重建（同一个 DOM 节点），只有音符层按窗口重挂
      out.domStable = shell.isConnected && document.getElementById('piano-scroll') === shell && document.querySelector('.piano-toolbar') === toolbar;
      const rendered = [...document.querySelectorAll('#note-layer .note')];
      out.notesRendered = rendered.length;
      out.notesBounded = rendered.length > 0 && rendered.length <= 1500;
      // 虚拟化后每个音符的几何必须还是对的
      out.notesGeometryOk = rendered.every((node) => {
        const beat = Number(node.dataset.beat);
        const dur = Number(node.dataset.dur);
        if (!Number.isFinite(beat) || !Number.isFinite(dur)) return true;
        return Math.abs(parseFloat(node.style.left) - beat * api.state.beatWidth) < 1.5;
      });

      // 手势结束后力度柱必须跟着新拍宽重建
      const laneBars = [...document.querySelectorAll('#velocity-layer .velocity-bar')];
      out.laneCount = laneBars.length;
      out.laneAligned = laneBars.length > 0 && laneBars.every((bar) => Math.abs(parseFloat(bar.style.left) - (Number(bar.dataset.beat) * api.state.beatWidth + 2)) < 1.5);

      // 窗口完整性：视口内属于当前 Pattern 的音符必须全部挂载（虚拟化不能漏音符）
      try {
      const view = api.noteWindow();
      const track = api.project.tracks.find((item) => item.id === api.state.trackId);
      const clip = track?.clips.find((item) => item.id === api.state.clipId);
      const pattern = track?.patterns.find((item) => item.id === (clip?.patternId || api.state.patternId)) || track?.patterns[0];
      const expected = (pattern?.notes || []).filter((note) => note.pitch >= view.fromPitch && note.pitch <= view.toPitch
        && note.start + note.duration >= view.fromBeat && note.start <= view.toBeat);
      const mountedIds = new Set([...document.querySelectorAll('#note-layer [data-note]')].map((node) => node.dataset.note));
      out.windowExpected = expected.length;
      out.windowMounted = mountedIds.size;
      out.windowComplete = expected.every((note) => mountedIds.has(note.id));
      out.windowClean = [...mountedIds].every((id) => expected.some((note) => note.id === id));
      } catch (error) { out.windowError = String(error && error.message || error); }

      // ④ 播放时播放头跑出视野，视口自动跟过去
      const ruler = document.getElementById('time-ruler');
      const rulerRect = ruler.getBoundingClientRect();
      ruler.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: rulerRect.left + 28 * 60, clientY: rulerRect.top + 10 }));
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: rulerRect.left + 28 * 60, clientY: rulerRect.top + 10 }));
      await wait(200);
      // 注意：界面重绘会换掉节点，读数必须重新查询，不能缓存元素引用
      document.getElementById('piano-scroll').scrollLeft = 0;
      await wait(200);
      const followBefore = document.getElementById('piano-scroll').scrollLeft;
      document.getElementById('play').click();
      await wait(2600);
      out.followAfter = Math.round(document.getElementById('piano-scroll').scrollLeft);
      out.followWorks = document.getElementById('piano-scroll').scrollLeft > followBefore + 200;
      out.followWasPlaying = document.getElementById('play').classList.contains('playing');
      document.getElementById('play').click();
      await wait(200);
      out.followStopped = !document.getElementById('play').classList.contains('playing');

      // ⑤ 缩小到最密：拍线网格跟着变
      api.applyBeatWidth(14, 0);
      await wait(120);
      const vertical = document.querySelector('.vertical-grid');
      out.gridFollowsZoom = vertical.style.backgroundSize.startsWith('3.5px');
      // 力度柱在手势结束后重建，位置必须跟着新的拍宽
      out.narrowLabelsHidden = [...document.querySelectorAll('#note-layer .note')].every((n) => {
        const span = n.querySelector('span');
        if (!span) return true;
        const box = n.getBoundingClientRect().width;
        return box > 30 ? span.style.display !== 'none' : span.style.display === 'none';
      });
      api.fitPianoZoom();
      await wait(120);
      out.fitWidth = +api.state.beatWidth.toFixed(1);
      return out;
    })()`);

    const checks = [
      ['混音台有音量推子', report.hasMixerGain],
      ['拖动实时生效', Math.abs(report.liveGain - 0.35) < 0.02],
      ['松手后写入工程', Math.abs(report.committedGain - 0.35) < 0.02],
      ['可撤销', report.undoEnabled],
      ['撤销回到原值', Math.abs(report.gainAfterUndo - report.startGain) < 0.01],
      ['声像拖动生效', Math.abs(report.panValue) > 0.1],
      ['声像标签同步', /^[LR]/.test(report.panLabel)],
      ['声像槽可调且双击复位', report.hasPanSlot && report.panLabel !== 'C' && Math.abs(report.panAfterReset) < 0.01],
      ['捏合放大', report.zoomGrew],
      ['锚点漂移 < 0.35 拍', report.anchorDriftBeats < 0.35],
      ['滑杆同步', report.sliderSynced],
      ['缩放不重建界面外壳', report.domStable],
      ['音符层只挂窗口内的节点', report.notesBounded],
      ['虚拟化后音符位置正确', report.notesGeometryOk],
      ['视口内音符一个不漏', report.windowComplete],
      ['不挂多余音符', report.windowClean],
      ['拍线网格跟随', report.gridFollowsZoom],
      ['力度柱跟随缩放', report.laneAligned],
      ['密集时隐藏放不下的音名', report.narrowLabelsHidden],
      ['双击适配整段（过长时收到最密）', report.fitWidth <= 14.5],
      ['播放时自动跟随播放头', report.followWorks],
      ['跟随不干扰停止', report.followStopped]
    ];
    const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
    console.log(JSON.stringify({ ok: failed.length === 0, failed, report, errors }, null, 2));
    app.exit(failed.length === 0 && errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: String((error && error.stack) || error) }));
    app.exit(1);
  }
});
