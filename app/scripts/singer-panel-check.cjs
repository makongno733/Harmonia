// 歌姬面板验收：双击头像滑出、批量填词、DYN/OPE/BRE 写进音符、撤销、Esc 关闭。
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
      const track = () => api.project.tracks[0];
      const pattern = () => track().patterns[0];

      // 装一个演示声库（不落盘、不联网），只为让面板可用
      api.state.voicebank = { name: '演示歌姬', entries: new Array(120).fill(0).map((_, i) => ({ alias: 'a' + i })), fingerprint: 'demo' };
      track().kind = 'vocal';
      track().vocal = { engine: 'utau', language: 'ja', bankPitch: 57, style: { portamento: 0.06, vibratoDepth: 0.22 } };
      for (const note of pattern().notes) note.lyric = 'あ';
      api.render();
      await wait(120);

      // ① 双击头像滑出
      const dock = document.getElementById('singer-dock');
      dock.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await wait(420);
      const panel = document.getElementById('singer-panel');
      out.opened = Boolean(panel);
      out.slidIn = panel ? panel.classList.contains('open') : false;
      out.title = document.querySelector('.singer-title b')?.textContent.trim();
      out.rows = document.querySelectorAll('.singer-row').length;

      // ② 批量填词
      document.getElementById('singer-lyrics').value = 'ka ki ku ke ko';
      document.getElementById('singer-lyrics-apply').click();
      await wait(260);
      const sorted = [...pattern().notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
      out.lyrics = sorted.slice(0, 5).map((note) => note.lyric);
      out.lyricsOk = out.lyrics.join(' ') === 'ka ki ku ke ko';

      // ③ DYN / OPE / BRE 写进音符
      const setParam = async (key, value) => {
        const input = document.querySelector('[data-singer-param="' + key + '"]');
        input.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        input.value = String(value);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        await wait(160);
      };
      const targets = pattern().notes;
      await setParam('velocity', 40);
      out.dyn = +(targets[0].velocity).toFixed(2);
      await setParam('open', 30);
      out.ope = +(targets[0].open ?? -1).toFixed(2);
      await setParam('breath', 65);
      out.bre = +(targets[0].breath ?? -1).toFixed(2);
      out.paramsOk = Math.abs(out.dyn - 40 / 127) < 0.02 && Math.abs(out.ope - 0.3) < 0.02 && Math.abs(out.bre - 0.65) < 0.02;

      // ④ 一次拖动一条撤销
      const undoButton = document.getElementById('undo');
      out.undoEnabled = !undoButton.disabled;
      undoButton.click();
      await wait(200);
      out.breAfterUndo = pattern().notes[0].breath ?? 0;
      out.undoOk = out.breAfterUndo !== 0.65;

      // ⑤ Esc 关闭
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await wait(260);
      out.closed = !document.getElementById('singer-panel') && api.state.singerOpen === false;

      // ⑥ 音素时间轴：3 段 + 2 个分界，拖分界只改相邻两项
      api.state.singerOpen = true;
      api.render();
      await wait(320);
      const noteForTimeline = pattern().notes[0];
      noteForTimeline.phonemes = [{ symbol: 'k', weight: 30 }, { symbol: 'a', weight: 50 }, { symbol: 's', weight: 20 }];
      api.state.notes = new Set([noteForTimeline.id]);
      api.render();
      await wait(300);
      out.timelineSpans = document.querySelectorAll('.singer-phoneme-span').length;
      out.timelineBoundaries = document.querySelectorAll('[data-phoneme-boundary]').length;
      const bar = document.querySelector('.singer-phoneme-bar');
      const boundary = document.querySelector('[data-phoneme-boundary="0"]');
      if (bar && boundary) {
        const box = bar.getBoundingClientRect();
        const startX = box.left + box.width * 0.30;
        const endX = box.left + box.width * 0.40;
        const y = box.top + box.height / 2;
        boundary.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 21, clientX: startX, clientY: y }));
        boundary.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 21, clientX: endX, clientY: y }));
        boundary.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 21, clientX: endX, clientY: y }));
        await wait(300);
      }
      out.weightsAfterBoundary = (pattern().notes.find((item) => item.id === noteForTimeline.id).phonemes || []).map((item) => Math.round(item.weight));
      out.boundaryKeepsThird = out.weightsAfterBoundary[2] === 20 && out.weightsAfterBoundary[0] !== 30;

      // ⑦ DiffSinger 显示“实际帧”
      track().vocal = { ...(track().vocal || {}), engine: 'diffsinger' };
      api.render();
      await wait(300);
      out.diffTimingText = document.querySelector('.singer-phoneme-timing')?.textContent || '';
      out.diffShowsFrames = /帧/.test(out.diffTimingText);
      track().vocal = { ...(track().vocal || {}), engine: 'utau' };
      api.render();
      await wait(250);

      // ⑧ 曲线控制点：选中 → 键盘 → 精确输入 → 删除
      const curveNote = pattern().notes[0];
      curveNote.pitCurve = [{ at: 0.2, value: 0.5 }, { at: 0.6, value: -0.5 }];
      api.state.notes = new Set([curveNote.id]);
      api.render();
      await wait(300);
      const grid = document.querySelector('[data-draw-singer-curve="pitCurve"]');
      const handle = grid?.querySelector('[data-singer-curve-point="1"]');
      if (grid && handle) {
        const hb = handle.getBoundingClientRect();
        handle.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 31, clientX: hb.left + 2, clientY: hb.top + 7 }));
        handle.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 31, clientX: hb.left + 2, clientY: hb.top + 7 }));
        await wait(250);
      }
      out.curveSelected = Boolean(document.querySelector('[data-singer-curve-point].selected'));
      out.curveInspector = Boolean(document.querySelector('[data-curve-inspector="pitCurve"]:not(.hidden)'));
      const focused = document.querySelector('[data-singer-curve-point="1"]');
      focused?.focus();
      focused?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await wait(250);
      out.curveAfterArrow = (pattern().notes.find((item) => item.id === curveNote.id).pitCurve || []).map((point) => +point.value.toFixed(3));
      const valueField = document.querySelector('[data-curve-value="pitCurve"]');
      if (valueField) { valueField.value = '1.25'; valueField.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); }
      out.curveAfterInput = (pattern().notes.find((item) => item.id === curveNote.id).pitCurve || []).map((point) => +point.value.toFixed(3));
      document.querySelector('[data-curve-delete="pitCurve"]')?.click();
      await wait(250);
      out.curveAfterDelete = (pattern().notes.find((item) => item.id === curveNote.id).pitCurve || []).length;

      // 真实的窗口计算与别名替换界面；注入固定长度的解码结果
      api.state.voicebank = {
        name: 'CV 测试声库',
        entries: ['か', 'き', 'あ'].map(alias => ({ alias, file: alias + '.wav', offset: .02, cutoff: .05, cutoffFromEnd: true, preutterance: .12 })),
        async sample() { return { rate: 8000, data: new Float32Array(4000).fill(.4) }; }
      };
      curveNote.phonemes = [{ symbol: 'k', weight: 30 }, { symbol: 'あ', weight: 70 }];
      api.render();
      await wait(220);
      document.querySelector('[data-replace-alias="か"]')?.click();
      const field = document.getElementById('singer-phoneme-edit');
      out.aliasReplaced = /^か\\s+30\\nあ\\s+70$/.test(field.value);
      document.getElementById('singer-phoneme-apply').click();
      await wait(220);
      const sourceWindow = document.querySelector('[data-sample-window]');
      out.windowShown = sourceWindow?.textContent.includes('20.0–450.0 ms') && Boolean(sourceWindow.querySelector('svg path'));
      out.singerSectionsFit = [...document.querySelectorAll('.singer-panel > .singer-section')].every(section => section.scrollHeight <= section.clientHeight + 1);

      // ⑨ 乐器声部时的空状态
      track().kind = 'keys';
      api.state.singerOpen = true;
      api.render();
      await wait(200);
      out.emptyState = Boolean(document.getElementById('singer-make-vocal'));
      document.getElementById('singer-make-vocal')?.click();
      await wait(260);
      out.converted = track().kind === 'vocal' && pattern().notes.every((note) => Boolean(note.lyric));
      return out;
    })()`);

    const checks = [
      ['双击头像打开面板', report.opened && report.slidIn],
      ['显示当前歌姬名', report.title === '演示歌姬'],
      ['列出可见音符', report.rows > 0],
      ['批量填词按顺序写入', report.lyricsOk],
      ['DYN/OPE/BRE 写入音符', report.paramsOk],
      ['一次拖动一条撤销', report.undoEnabled && report.undoOk],
      ['Esc 关闭面板', report.closed],
      ['音素时间轴：3 段 2 分界', report.timelineSpans === 3 && report.timelineBoundaries === 2],
      ['拖分界只改相邻音素', report.boundaryKeepsThird === true],
      ['DiffSinger 显示实际帧', report.diffShowsFrames === true],
      ['曲线控制点可选中', report.curveSelected === true && report.curveInspector === true],
      ['曲线控制点方向键微调', Array.isArray(report.curveAfterArrow) && report.curveAfterArrow[1] > -0.5 && report.curveAfterArrow[1] < 0],
      ['曲线控制点可精确输入', Array.isArray(report.curveAfterInput) && report.curveAfterInput[1] === 1.25],
      ['曲线控制点可删除', report.curveAfterDelete === 1],
      ['CV 别名点击替换并保留权重', report.aliasReplaced === true],
      ['UTAU 显示实际源采样窗口和波形', report.windowShown === true],
      ['歌姬分区内容不被挤出边框', report.singerSectionsFit === true],
      ['非歌声声部显示空状态', report.emptyState],
      ['可一键转成歌声轨', report.converted]
    ];
    const failed = checks.filter(([, ok]) => !ok).map(([name]) => name);
    console.log(JSON.stringify({ ok: failed.length === 0 && errors.length === 0, failed, report, errors }, null, 2));
    app.exit(failed.length === 0 && errors.length === 0 ? 0 : 1);
  } catch (error) {
    console.error(JSON.stringify({ ok: false, error: String((error && error.stack) || error) }));
    app.exit(1);
  }
});
