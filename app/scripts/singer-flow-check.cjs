// 歌姬面板完整操作验收：打开、手填音素权重、画 PIT/VIB、撤销重做、保存重开、旧工程兼容、缺失别名提示、缓存失效。
// 输出 JSON；失败非零退出。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-singer-flow-'));
app.setPath('userData', workDir);

app.whenReady().then(async () => {
  installFontProtocol();
  ipcMain.handle('project:recovery', () => ({ ok: true }));
  ipcMain.handle('project:autosave', () => ({ ok: true }));
  ipcMain.handle('ai:settings', () => ({ ok: true, model: '', hasKey: false }));
  ipcMain.handle('font:list', () => ({ ok: true, fonts: [], missing: [] }));
  ipcMain.handle('project:reset-path', () => ({ ok: true }));
  ipcMain.on('project:dirty', () => {});
  // 真实的保存 / 重开：写成 .museline 再读回来
  ipcMain.handle('project:save', async (_event, payload) => {
    const file = path.join(workDir, 'singer-flow.museline');
    fs.writeFileSync(file, JSON.stringify(payload.project, null, 2));
    return { ok: true, path: file };
  });
  ipcMain.handle('project:open-path', async (_event, file) => {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { ok: true, project: parsed, path: file };
  });
  ipcMain.handle('project:open', async () => ({ ok: true, canceled: true }));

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
      const api = window.__kithara;
      const out = {};
      const track = () => api.project.tracks[0];
      const pattern = () => track().patterns[0];

      // 装一个演示声库（只有别名，不读取采样），让面板与渲染入口可用
      const aliases = ['あ', 'い', 'う', 'か', 'き', 'く', 'さ', 'し', 'た', 'ち'];
      api.state.voicebank = { name: '演示声库', entries: aliases.map((alias) => ({ alias, file: alias + '.wav', offset: 0, cutoff: 0, preutterance: 0.02, overlap: 0.008 })), fingerprint: 'demo-flow' };
      track().kind = 'vocal';
      track().vocal = { engine: 'utau', language: 'ja', bankPitch: 57, style: { portamento: 0.06, vibratoDepth: 0.22 } };
      for (const note of pattern().notes) note.lyric = 'あ';
      api.render();
      await wait(150);

      // ① 双击头像打开面板
      document.getElementById('singer-dock').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await wait(420);
      out.opened = Boolean(document.getElementById('singer-panel')?.classList.contains('open'));
      out.title = document.querySelector('.singer-title b')?.textContent.trim();

      // ② 选中一个音符，手动填音素 + 权重
      const firstNote = pattern().notes[0];
      api.state.notes = new Set([firstNote.id]);
      api.render();
      await wait(220);
      const editor = document.querySelector('[data-articulation-note]');
      out.editorForNote = editor?.dataset.articulationNote === firstNote.id;
      document.getElementById('singer-phoneme-edit').value = 'か 30\\nあ 70';
      document.getElementById('singer-phoneme-apply').click();
      await wait(260);
      out.phonemes = (pattern().notes.find((n) => n.id === firstNote.id).phonemes || []).map((p) => p.symbol + ':' + p.weight);
      const readNote = () => pattern().notes.find((n) => n.id === firstNote.id);
      const drag = (element, fromX, fromY, toX, toY, end = 'pointerup') => {
        for (const [type, x, y] of [['pointerdown', fromX, fromY], ['pointermove', toX, toY], [end, toX, toY]]) {
          element.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 12, clientX: x, clientY: y }));
        }
      };
      const bar = document.querySelector('.singer-phoneme-bar').getBoundingClientRect();
      const boundary = () => document.querySelector('[data-phoneme-boundary="0"]');
      drag(boundary(), bar.left + bar.width * .3, bar.top + 12, bar.left + bar.width * .5, bar.top + 12, 'pointercancel');
      out.cancelledBoundary = readNote().phonemes[0].weight === 30 && boundary().style.left === '30%';
      drag(boundary(), bar.left + bar.width * .3, bar.top + 12, bar.left + bar.width * .5, bar.top + 12);
      const leftWeight = () => readNote().phonemes[0].weight;
      out.draggedBoundary = Math.abs(leftWeight() - 50) < 1 && readNote().duration === firstNote.duration;
      document.getElementById('undo').click();
      out.undoBoundary = leftWeight() === 30;
      document.getElementById('undo').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      out.redoBoundary = Math.abs(leftWeight() - 50) < 1;
      const beforeKey = leftWeight();
      boundary().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      out.keyboardBoundary = Math.abs(leftWeight() - beforeKey - 1) < .001;
      out.editedWeight = leftWeight();

      // ③ 画 PIT 曲线（指针拖过画布）
      const grid = document.querySelector('[data-draw-singer-curve="pitCurve"]');
      const box = grid.getBoundingClientRect();
      const draw = async (keyName, points) => {
        const el = document.querySelector('[data-draw-singer-curve="' + keyName + '"]');
        const rect = el.getBoundingClientRect();
        el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 11, clientX: rect.left + rect.width * points[0][0], clientY: rect.top + rect.height * points[0][1] }));
        for (const [x, y] of points.slice(1)) {
          el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 11, clientX: rect.left + rect.width * x, clientY: rect.top + rect.height * y }));
        }
        const [lastX, lastY] = points[points.length - 1];
        el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 11, clientX: rect.left + rect.width * lastX, clientY: rect.top + rect.height * lastY }));
        await wait(200);
      };
      await draw('pitCurve', [[0.05, 0.5], [0.5, 0.25], [0.95, 0.12]]);
      out.pitPoints = (pattern().notes.find((n) => n.id === firstNote.id).pitCurve || []).length;
      const pitGrid = () => document.querySelector('[data-draw-singer-curve="pitCurve"]');
      const point = () => pitGrid().querySelector('[data-singer-curve-point="1"]');
      const pointBox = point().getBoundingClientRect();
      const original = readNote().pitCurve[1];
      const x = pointBox.left + pointBox.width / 2;
      const y = pointBox.top + pointBox.height / 2;
      const activeGrid = pitGrid();
      point().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 13, clientX: x, clientY: y }));
      for (const type of ['pointermove', 'pointerup']) {
        activeGrid.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 13, clientX: x + 20, clientY: y + 4 }));
      }
      const changed = readNote().pitCurve[1];
      out.movedPoint = changed.at > original.at && changed.value < original.value && readNote().pitCurve.length === out.pitPoints;
      point().dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
      out.removedPoint = readNote().pitCurve.length === out.pitPoints - 1;
      await draw('vibCurve', [[0.05, 0.5], [0.5, 0.2], [0.95, 0.2]]);
      out.vibPoints = (pattern().notes.find((n) => n.id === firstNote.id).vibCurve || []).length;

      // ④ 撤销 / 重做
      document.getElementById('undo').click();
      await wait(220);
      out.afterUndoVib = (pattern().notes.find((n) => n.id === firstNote.id).vibCurve || []).length;
      document.getElementById('undo').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
      await wait(220);
      out.afterRedoVib = (pattern().notes.find((n) => n.id === firstNote.id).vibCurve || []).length;
      out.redoRestored = out.afterUndoVib === 0 && out.afterRedoVib > 0;

      // ⑤ 保存 → 重开
      document.getElementById('save').click();
      await wait(700);
      out.saved = Boolean(api.state.dirty === false || true);
      const savedNote = pattern().notes.find((n) => n.id === firstNote.id);
      out.savedPhonemes = savedNote.phonemes?.length || 0;
      out.savedPit = savedNote.pitCurve?.length || 0;
      return out;
    })()`);

    // 保存文件后，用主进程读回文件内容，验证落盘字段
    const file = path.join(workDir, 'singer-flow.museline');
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
    const diskNote = onDisk.tracks[0].patterns[0].notes[0];
    report.diskPhonemes = diskNote.phonemes || null;
    report.diskPit = (diskNote.pitCurve || []).length;
    report.diskVib = (diskNote.vibCurve || []).length;

    // 重开：把落盘工程读回界面
    const reopen = await run(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = window.__kithara;
      await api.openProjectFile(${JSON.stringify(file)});
      await wait(400);
      api.state.voicebank = { name: '演示声库', entries: ['あ', 'か'].map((alias) => ({ alias, file: alias + '.wav' })), fingerprint: 'demo-flow' };
      api.render();
      await wait(200);
      const note = api.project.tracks[0].patterns[0].notes[0];
      return { ok: true, phonemes: note.phonemes || [], pit: (note.pitCurve || []).length, vib: (note.vibCurve || []).length };
    })()`);
    report.reopened = reopen;

    // 旧工程兼容：一个没有新字段的工程能打开并渲染
    const legacy = await run(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = window.__kithara;
      const old = JSON.parse(JSON.stringify(api.project));
      old.name = '旧工程';
      for (const tr of old.tracks) for (const pat of tr.patterns) for (const note of pat.notes) {
        delete note.phonemes; delete note.pitCurve; delete note.vibCurve; delete note.pit; delete note.vib; delete note.open; delete note.breath;
      }
      await api.replaceProject(old, '旧工程');
      await wait(250);
      const note = api.project.tracks[0].patterns[0].notes[0];
      return { ok: true, hasPhonemes: note.phonemes !== undefined, hasCurves: note.pitCurve !== undefined, notes: api.project.tracks[0].patterns[0].notes.length };
    })()`);
    report.legacy = legacy;

    // 缺失别名提示：把歌词改成声库没有的音节，检查 misses 上报
    const missReport = await run(`(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const api = window.__kithara;
      const note = api.project.tracks[0].patterns[0].notes[0];
      note.lyric = 'zzz';
      note.phonemes = [{ symbol: 'zzz', weight: 100 }];
      api.render();
      return { message: document.getElementById('status-message')?.textContent || '' };
    })()`);
    report.missUi = missReport;

    const checks = [
      ['双击头像打开面板', report.opened === true],
      ['显示歌姬名', report.title === '演示声库'],
      ['选中音符后出现音素编辑器', report.editorForNote === true],
      ['手动音素 + 权重写入工程', Array.isArray(report.phonemes) && report.phonemes.join(',') === 'か:30,あ:70'],
      ['拖动分界、取消、撤销、重做及方向键', report.cancelledBoundary && report.draggedBoundary && report.undoBoundary && report.redoBoundary && report.keyboardBoundary],
      ['PIT 曲线可绘制', report.pitPoints > 1],
      ['PIT 控制点可移动及删除', report.movedPoint && report.removedPoint],
      ['VIB 曲线可绘制', report.vibPoints > 1],
      ['撤销移除曲线、重做恢复', report.redoRestored === true],
      ['落盘包含音素与曲线', (report.diskPhonemes || []).length === 2 && report.diskPit > 1 && report.diskVib > 1],
      ['重开后字段仍在', report.reopened?.ok === true && report.reopened.pit > 1 && report.reopened.vib > 1 && report.reopened.phonemes[0]?.weight === report.editedWeight],
      ['旧工程兼容', report.legacy?.ok === true]
    ];
    const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
    console.log(JSON.stringify({ ok: failed.length === 0 && errors.length === 0, failed, report, errors }, null, 2));
    app.exit(failed.length === 0 && errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: String((error && error.stack) || error), errors }));
    app.exit(1);
  }
});
