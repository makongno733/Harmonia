// 应用冒烟测试（开发用）：隐藏窗口加载真实应用界面，驱动一次播放，
// 检查采样音色库是否真的被加载与使用，并收集渲染进程报错。
// 运行：npx electron scripts/smoke-app.cjs

const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const appRoot = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol, scanVoicebank, setVoicebankRoot, setAudioResolver, setSampleResolver } = require(path.resolve(appRoot, 'electron/font-protocol.cjs'));
const voicebankDir = path.resolve(appRoot, 'test/soundbanks/vowel-demo');
registerFontScheme();

app.disableHardwareAcceleration();
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// 假麦克风：让录音链路可以自动跑一遍，不需要真人对着麦克风说话
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');

const errors = [];
let fontLoads = 0;

process.on('unhandledRejection', (error) => { console.log('[main] rejection:', error && error.message, error && error.stack); });
app.whenReady().then(async () => {
  const ok = (payload) => ({ ok: true, ...payload });
  const trace = (channel, handler) => ipcMain.handle(channel, async (...args) => {
    try { const value = await handler(...args); console.log('[main]', channel, '→ok', typeof value, value && typeof value === 'object' ? Object.keys(value).join(',') : ''); return value; } catch (error) { console.log('[main]', channel, 'failed:', error.message); throw error; }
  });
  installFontProtocol();
  const alignmentPath = path.resolve(appRoot, 'test/assets/alignment.wav');
  const recordedAssets = new Map();
  setSampleResolver(async (key) => {
    if (key !== 'feedbeef') throw new Error('not found');
    return fs.readFileSync(path.resolve(appRoot, 'test/assets/sliced-tone.wav'));
  });
  trace('sfz:import', async () => ok({ name: 'TestKit.sfz', pads: [
    { id: 'sfz-0', sampleId: 'feedbeef', name: 'kick', note: 36, keyHigh: 36, rootKey: 36, tune: 0, volume: 0.9, pan: 0, start: 0, end: 0, fadeIn: 0.003, fadeOut: 0.01, choke: null },
    { id: 'sfz-1', sampleId: 'feedbeef', name: 'snare', note: 38, keyHigh: 38, rootKey: 36, tune: 2, volume: 0.7, pan: -0.2, start: 0, end: 0, fadeIn: 0.003, fadeOut: 0.01, choke: null }
  ] }));
  trace('font:list', async () => ok({ fonts: [{ id: 'abc12345', name: 'TestKit.sf2', playable: true, bytes: 1024 }], missing: [] }));
  trace('font:import', async () => ok({ font: { id: 'abc12345', name: 'TestKit.sf2', playable: true, bytes: 1024 } }));
  trace('font:remove', async () => ok({ removed: true }));
  trace('sample:folders', async () => ok({ folders: [{ id: 'f1', name: '测试采样', count: 1, path: '/tmp/samples' }], recent: ['f1'] }));
  trace('sample:list', async () => ok({ files: [{ id: 'feedbeef', name: 'sliced-tone', relative: 'sliced-tone.wav', file: 'sliced-tone.wav', ext: '.wav', bytes: 105884 }], truncated: false, folder: { id: 'f1', name: '测试采样', count: 1 } }));
  trace('sample:add-folder', async () => ok({ folder: { id: 'f1', name: '测试采样', count: 1, path: '/tmp/samples' } }));
  trace('sample:status', async (_e, payload) => ok({ available: (payload?.ids || []).map((id) => ({ id })), missing: [] }));
  trace('sample:relocate', async () => ok({ sample: { id: 'feedbeef', name: 'sliced-tone' } }));
  trace('sample:collect', async () => ok({ directory: '/tmp', copied: [], missing: [] }));
  setAudioResolver(async (assetId) => {
    if (recordedAssets.has(assetId)) return recordedAssets.get(assetId);
    if (assetId !== 'cafebabe') throw new Error('not found');
    return fs.readFileSync(alignmentPath);
  });
  trace('audio:import', async () => ok({ asset: { assetId: 'cafebabe', name: 'alignment.wav', hash: 'test', bytes: 105884 } }));
  trace('audio:status', async (_e, payload) => {
    const assetIds = payload?.assetIds || [];
    return ok({ available: assetIds.filter((id) => id === 'cafebabe').map((id) => ({ assetId: id })), missing: assetIds.filter((id) => id !== 'cafebabe').map((id) => ({ assetId: id, reason: '测试缺失' })) });
  });
  trace('audio:store', async (_e, payload) => {
    const bytes = payload?.bytes;
    if (!bytes?.length) throw new Error('录音数据为空');
    const assetId = 'feedface';
    recordedAssets.set(assetId, Buffer.from(bytes));
    console.log('[smoke] audio:store 收到录音', bytes.length, '字节');
    return ok({ asset: { assetId, name: payload.name || 'record.wav', hash: 'rec', bytes: bytes.length } });
  });
  trace('audio:relocate', async () => ok({ asset: { assetId: 'cafebabe', name: 'fixed.wav' } }));
  trace('audio:collect', async () => ok({ directory: '/tmp', copied: [], missing: [] }));
  trace('project:recovery', async () => ok({}));
  trace('project:autosave', async () => ok({}));
  trace('project:reset-path', async () => ok({}));
  trace('project:save', async () => ok({ canceled: true }));
  trace('project:open', async () => ok({ canceled: true }));
  trace('ai:settings', async () => ok({ endpoint: 'http://127.0.0.1:1234/v1', model: '', hasKey: false }));
  trace('ai:save-settings', async () => ok({}));
  trace('ai:arrange', async () => ok({ tracks: [] }));
  trace('voicebank:open', async (_event, payload) => {
    const root = String(payload?.path || '');
    const scanned = await scanVoicebank(root);
    if (!scanned.otoTexts.length) throw new Error('找不到 oto.ini');
    const { decodeOtoBytes, parseOto } = require(path.resolve(appRoot, 'electron/voicebank-parse.cjs'));
    const entries = [];
    for (const oto of scanned.otoTexts) {
      const text = decodeOtoBytes(oto.bytes);
      const dir = oto.relative.includes('/') ? oto.relative.slice(0, oto.relative.lastIndexOf('/')) : '';
      for (const entry of parseOto(text)) entries.push({ ...entry, file: dir ? `${dir}/${entry.file}` : entry.file });
    }
    setVoicebankRoot(root);
    return ok({ name: path.basename(root), path: root, entries, files: scanned.files, otoText: 'test', baseUrl: 'museline://voicebank/' });
  });
  trace('file:midi', async () => ok({ canceled: true }));
  trace('file:audio', async () => ok({ canceled: true }));
  trace('file:export', async () => ok({ canceled: true }));
  trace('recording:store', async () => ok({ path: '/tmp/none' }));
  ipcMain.on('project:dirty', () => {});
  ipcMain.on('project:finish-close', () => {});

  const window = new BrowserWindow({
    show: false,
    width: 1280,
    height: 860,
    webPreferences: {
      preload: path.resolve(appRoot, 'electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  window.webContents.on('console-message', (event) => {
    console.log('[page]', event.level, String(event.message).slice(0, 300));
    if (event.level === 'error' || event.level === 3) errors.push(String(event.message));
  });
  window.webContents.on('render-process-gone', (_e, details) => errors.push('renderer gone: ' + JSON.stringify(details)));
  window.webContents.on('preload-error', (_e, preloadPath, error) => errors.push('preload error: ' + error.message));

  await window.loadFile(path.resolve(appRoot, 'index.html'));
  await new Promise((resolve) => setTimeout(resolve, 9000)); // 等待音色库载入

  // 预置声库路径并重载：验证“上次用过的声库”能自动恢复
  await window.webContents.executeJavaScript(`localStorage.setItem('museline-voicebank-path', ${JSON.stringify(voicebankDir)}); true;`);
  await window.webContents.reload();
  await new Promise((resolve) => setTimeout(resolve, 7000));

  // 采样音色是否生效：统计 AudioBufferSourceNode 与振荡器数量
  await window.webContents.executeJavaScript(`
    window.__probe = { sources: 0, oscillators: 0, contexts: 0 };
    const AC = window.AudioContext;
    window.AudioContext = function (...args) { window.__probe.contexts++; return new AC(...args); };
    window.AudioContext.prototype = AC.prototype;
    true;
  `);
  await window.webContents.executeJavaScript(`
    const ctxProto = window.AudioContext.prototype;
    const originalBuffer = ctxProto.createBufferSource;
    ctxProto.createBufferSource = function (...args) {
      const node = originalBuffer.apply(this, args);
      window.__probe.sources++;
      // 歌声段落是整段渲染的单声道长缓冲（>5 秒），可与 SF2 采样区分
      const readBuffer = (value) => {
        if (value && value.muselineVocal) window.__probe.vocalBuffers = (window.__probe.vocalBuffers || 0) + 1;
        if (value && value.muselineAsset) window.__probe.assetBuffers = (window.__probe.assetBuffers || 0) + 1;
        if (value && value.duration > 5) window.__probe.longBuffers = (window.__probe.longBuffers || 0) + 1;
      };
      Object.defineProperty(node, 'buffer', { get() { return this.__buffer; }, set(value) { this.__buffer = value; readBuffer(value); } });
      return node;
    };
    const originalOsc = ctxProto.createOscillator;
    ctxProto.createOscillator = function (...args) { window.__probe.oscillators++; return originalOsc.apply(this, args); };
    true;
  `);

  await window.webContents.executeJavaScript(`
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 切换明亮度与音色，确认界面与引擎都接受改动
  await window.webContents.executeJavaScript(`
    const tone = document.querySelector('#tone');
    if (tone) { tone.value = 'bright'; tone.dispatchEvent(new Event('change', { bubbles: true })); }
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 2500));
  // 乐器浏览器：打开、按类别筛选、选择并确认音符不丢
  const instrumentFlow = await window.webContents.executeJavaScript(`(() => {
    const notesBefore = document.querySelectorAll('[data-note]').length;
    document.querySelector('#open-instruments')?.click();
    const rows = document.querySelectorAll('.instrument-row').length;
    const cats = document.querySelectorAll('[data-cat]').length;
    // 切到“管乐”类别，再选萨克斯，验证类别筛选与真实切换
    document.querySelector('[data-cat="winds"]')?.click();
    const windsRows = document.querySelectorAll('.instrument-row').length;
    const sax = document.querySelector('[data-instrument="alto-sax"]');
    const id = sax?.dataset.instrument || null;
    if (sax) document.querySelector('[data-pick="alto-sax"]')?.click();
    return { notesBefore, rows, cats, windsRows, id };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 800));
  const instrumentAfter = await window.webContents.executeJavaScript(`({
    notes: document.querySelectorAll('[data-note]').length,
    button: document.querySelector('#open-instruments')?.textContent?.trim()
  })`);
  console.log('[smoke] instrumentFlow', JSON.stringify({ ...instrumentFlow, ...instrumentAfter }));

  // 打开混音台并实际拖动一个推子、切换一次静音
  await window.webContents.executeJavaScript(`
    document.querySelector('#toggle-mixer')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 800));
  await window.webContents.executeJavaScript(`
    const fader = document.querySelector('.strip input[data-mix="gain"]');
    if (fader) {
      fader.value = '45';
      fader.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      fader.dispatchEvent(new Event('input', { bubbles: true }));
      fader.dispatchEvent(new Event('change', { bubbles: true }));
    }
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 800));
  await window.webContents.executeJavaScript(`
    const mix = document.querySelector('.strip [data-mute]');
    if (mix) mix.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 600));

  // 音频轨：新建轨道 → 导入（走测试桩）→ 播放时应有素材缓冲被调度
  await window.webContents.executeJavaScript(`
    document.querySelector('#add-track')?.click();
    document.querySelector('[data-add="audio"]')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 700));
  await window.webContents.executeJavaScript(`
    document.querySelector('#import-audio-track')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const audioFlow = await window.webContents.executeJavaScript(`({
    lanes: document.querySelectorAll('.track-lane').length,
    clips: document.querySelectorAll('.clip').length,
    audioClips: document.querySelectorAll('.clip.audio').length,
    automationPoints: document.querySelectorAll('.automation-point').length,
    audioWaveforms: document.querySelectorAll('.clip.audio svg path').length,
    audioClipsAfterSplit: document.querySelectorAll('.clip.audio').length,
    bpm: document.querySelector('#tempo')?.value,
    metronomeActive: document.querySelector('#metronome')?.classList.contains('active'),
    samplerWave: Boolean(document.querySelector('#sampler-wave')),
    overviewNotes: document.querySelectorAll('#note-layer .background-note').length,
    toast: document.querySelector('#toast')?.textContent,
    hasImportButton: Boolean(document.querySelector('#import-audio-track'))
  })`);
  console.log('[smoke] audioFlow', JSON.stringify(audioFlow));
  await window.webContents.executeJavaScript(`
    document.querySelector('#stop')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 4000));

  // 新建歌声轨并检查歌词与声库状态
  const addFlow = await window.webContents.executeJavaScript(`
    const before = document.querySelectorAll('.track-lane').length;
    document.querySelector('#add-track')?.click();
    const pop = document.querySelector('.track-add-pop');
    const buttons = pop ? [...pop.querySelectorAll('[data-add]')].map(b => b.dataset.add) : null;
    const vocalButton = pop ? pop.querySelector('[data-add="vocal"]') : null;
    if (vocalButton) vocalButton.click();
    ({ before, buttons, clicked: Boolean(vocalButton), after: document.querySelectorAll('.track-lane').length, toast: document.querySelector('#toast')?.textContent })
  `);
  console.log('[smoke] addFlow', JSON.stringify(addFlow));
  await new Promise((resolve) => setTimeout(resolve, 900));
  await window.webContents.executeJavaScript(`
    const note = document.querySelector('#note-layer [data-note]');
    if (note) note.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 120, clientY: 200 }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 600));

  // 先停止，再重新播放：歌声段落只在 play() 时准备
  await window.webContents.executeJavaScript(`
    document.querySelector('#stop')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await window.webContents.executeJavaScript(`
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 5000));

  // 自动化：加点、看曲线、删点
  await window.webContents.executeJavaScript(`
    document.querySelector('#add-automation')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await window.webContents.executeJavaScript(`
    document.querySelector('#add-automation')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const automationFlow = await window.webContents.executeJavaScript(`({
    points: document.querySelectorAll('.automation-point').length,
    hasCurve: Boolean(document.querySelector('#automation-preview')),
    laneCurve: Boolean(document.querySelector('.lane-automation'))
  })`);
  console.log('[smoke] automationFlow', JSON.stringify(automationFlow));
  await window.webContents.executeJavaScript(`
    const remove = document.querySelector('[data-remove-automation]');
    if (remove) remove.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));

  // 录音：假麦克风 → WAV → 素材 → 片段
  await window.webContents.executeJavaScript(`
    document.querySelector('.track-lane')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 200, clientY: 100 }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`
    const track = [...document.querySelectorAll('[data-track]')].find(row => row.dataset.track);
    if (track) track.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await window.webContents.executeJavaScript(`
    document.querySelector('#add-track')?.click();
    document.querySelector('[data-add="audio"]')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const beforeRecord = await window.webContents.executeJavaScript(`document.querySelectorAll('.clip.audio').length`);
  await window.webContents.executeJavaScript(`
    document.querySelector('#record-audio-track')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 2800));
  await window.webContents.executeJavaScript(`
    document.querySelector('#record-audio-track')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const recordingFlow = await window.webContents.executeJavaScript(`({
    before: ${beforeRecord},
    after: document.querySelectorAll('.clip.audio').length,
    toast: document.querySelector('#toast')?.textContent,
    hasWaveform: Boolean(document.querySelector('.clip.audio svg path'))
  })`);
  console.log('[smoke] recordingFlow', JSON.stringify(recordingFlow));

  // 切片：选中音频片段 → 播放头放到片段内部 → 切片
  const splitFlow = await window.webContents.executeJavaScript(`(() => {
    const clip = document.querySelector('.clip.audio');
    if (!clip) return { skipped: true };
    clip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 300, clientY: 90 }));
    return { clicked: true, clips: document.querySelectorAll('.clip.audio').length };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  await window.webContents.executeJavaScript(`
    const ruler = document.querySelector('#time-ruler');
    const clip = document.querySelector('.clip.audio');
    if (ruler && clip) {
      const rect = ruler.getBoundingClientRect();
      const clipRect = clip.getBoundingClientRect();
      // 点在片段中间，保证播放头落在片段内部
      const x = clipRect.left + clipRect.width / 2;
      ruler.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: rect.top + 8 }));
    }
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await window.webContents.executeJavaScript(`
    document.querySelector('#split-audio-clip')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const splitAfter = await window.webContents.executeJavaScript(`({
    clips: document.querySelectorAll('.clip.audio').length,
    toast: document.querySelector('#toast')?.textContent
  })`);
  console.log('[smoke] splitFlow', JSON.stringify({ ...splitFlow, ...splitAfter }));

  // 键盘落笔：指针定位后单独按 ⌘；Delete 删除指针下音符
  const keyboardFlow = await window.webContents.executeJavaScript(`(() => {
    const row = [...document.querySelectorAll('.track-row[data-track]')][0];
    if (row) row.click();
    return true;
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 500));
  // 前面的合成 pointerdown 没有配对的 pointerup，会残留手势状态；先清掉
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 200));
  const hover = await window.webContents.executeJavaScript(`(() => {
    const grid = document.querySelector('#note-grid');
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    const x = rect.left + 40 + Math.round(rect.width * 0.35);
    const y = rect.top + 180;
    grid.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
    return { x, y };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 250));
  const hoverState = await window.webContents.executeJavaScript(`({
    hoverCellHidden: document.querySelector('#hover-cell')?.classList.contains('hidden'),
    active: document.activeElement?.tagName,
    notes: document.querySelectorAll('[data-note]').length
  })`);
  console.log('[smoke] hoverState', JSON.stringify(hoverState));
  const beforeKeys = await window.webContents.executeJavaScript(`document.querySelectorAll('[data-note]').length`);
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Meta', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const afterWrite = await window.webContents.executeJavaScript(`document.querySelectorAll('[data-note]').length`);
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const afterDelete = await window.webContents.executeJavaScript(`document.querySelectorAll('[data-note]').length`);

  // 点按定速：T 键三次，间隔约 400ms → 150 BPM
  const bpmBefore = await window.webContents.executeJavaScript(`document.querySelector('#tempo')?.value`);
  for (let i = 0; i < 3; i++) {
    await window.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true })); true;`);
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
  const bpmAfter = await window.webContents.executeJavaScript(`document.querySelector('#tempo')?.value`);
  await window.webContents.executeJavaScript(`document.querySelector('#metronome')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const metronomeOn = await window.webContents.executeJavaScript(`document.querySelector('#metronome')?.classList.contains('active')`);
  // 播放中改速：播放头应继续走，不应该停
  await window.webContents.executeJavaScript(`
    document.querySelector('#stop')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const beforeTempoChange = await window.webContents.executeJavaScript(`document.querySelector('#timecode')?.textContent`);
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT', bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const tempoDuringPlayback = await window.webContents.executeJavaScript(`({
    timecode: document.querySelector('#timecode')?.textContent,
    playing: document.querySelector('#play')?.classList.contains('playing'),
    bpm: document.querySelector('#tempo')?.value
  })`);
  console.log('[smoke] tempoDuringPlayback', JSON.stringify({ before: beforeTempoChange, ...tempoDuringPlayback }));
  await window.webContents.executeJavaScript(`document.querySelector('#stop')?.click(); true;`);

  const radius = await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('#play');
    return button ? getComputedStyle(button).borderRadius : null;
  })()`);
  console.log('[smoke] keyboardFlow', JSON.stringify({ beforeKeys, afterWrite, afterDelete, bpmBefore, bpmAfter, metronomeOn, radius }));

  // 采样工作站：新建采样轨 → 打开浏览器 → 用作本轨 → 网格切片 → 生成 Pattern
  await window.webContents.executeJavaScript(`
    document.querySelector('#add-track')?.click();
    document.querySelector('[data-add="sampler"]')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const samplerFlow = await window.webContents.executeJavaScript(`(async () => {
    document.querySelector('#open-samples')?.click();
    await new Promise(r => setTimeout(r, 900));
    const rows = document.querySelectorAll('.sample-row').length;
    document.querySelector('[data-use-sample="feedbeef"]')?.click();
    await new Promise(r => setTimeout(r, 900));
    const hasWave = Boolean(document.querySelector('#sampler-wave'));
    document.querySelector('#slice-grid')?.click();
    await new Promise(r => setTimeout(r, 700));
    const notesBefore = document.querySelectorAll('[data-note]').length;
    document.querySelector('#arrange-apply')?.click();
    await new Promise(r => setTimeout(r, 700));
    return { rows, hasWave, sliceCount: document.querySelector('#sampler-hint')?.textContent || '', notesBefore, notesAfter: document.querySelectorAll('[data-note]').length };
  })()`);
  console.log('[smoke] samplerFlow', JSON.stringify(samplerFlow));

  // 总览 / 调式 / 编辑工具
  await window.webContents.executeJavaScript(`
    const row = document.querySelector('.track-row[data-track]');
    if (row) row.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 500));
  const overviewFlow = await window.webContents.executeJavaScript(`(() => {
    const before = document.querySelectorAll('#note-layer .note').length;
    document.querySelector('#toggle-overview')?.click();
    return { before };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const overviewAfter = await window.webContents.executeJavaScript(`({
    notes: document.querySelectorAll('#note-layer .note').length,
    background: document.querySelectorAll('#note-layer .background-note').length,
    chip: document.querySelector('#scale-toggle')?.textContent?.trim()
  })`);
  await window.webContents.executeJavaScript(`document.querySelector('#scale-toggle')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const scaleFlow = await window.webContents.executeJavaScript(`(() => {
    const select = document.querySelector('#scale-mode');
    if (!select) return { opened: false };
    select.value = 'dorian';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return { opened: true, options: select.options.length };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const chipAfter = await window.webContents.executeJavaScript(`document.querySelector('#scale-toggle')?.textContent?.trim()`);
  await window.webContents.executeJavaScript(`
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a', metaKey: true, bubbles: true }));
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 300));
  await window.webContents.executeJavaScript(`document.querySelector('#tools-toggle')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const toolsFlow = await window.webContents.executeJavaScript(`(() => {
    const before = document.querySelectorAll('#note-layer .note').length;
    document.querySelector('[data-tool="quantize"]')?.click();
    return { before, tools: document.querySelectorAll('.tools-panel [data-tool]').length };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const toolsAfter = await window.webContents.executeJavaScript(`document.querySelectorAll('#note-layer .note').length`);
  console.log('[smoke] editorFlow', JSON.stringify({ ...overviewFlow, ...overviewAfter, ...scaleFlow, chipAfter, ...toolsFlow, toolsAfter }));

  // 控制器通道：切到 CC64 并在底部拖动绘制
  const laneFlow = await window.webContents.executeJavaScript(`(() => {
    document.querySelector('#tools-toggle')?.click();
    const select = document.querySelector('#controller-lane');
    if (!select) return { ok: false };
    select.value = 'cc64';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const lane = document.querySelector('#velocity-inner');
    if (!lane) return { ok: false };
    const rect = lane.getBoundingClientRect();
    lane.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: rect.left + 40, clientY: rect.top + 10 }));
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    return { ok: true, lane: select.value };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const laneAfter = await window.webContents.executeJavaScript(`({
    points: document.querySelectorAll('#velocity-layer .cc-point').length,
    label: document.querySelector('#controller-lane')?.value
  })`);
  console.log('[smoke] laneFlow', JSON.stringify({ ...laneFlow, ...laneAfter }));

  // 参数均衡器：从混音台打开、加频段、改类型
  await window.webContents.executeJavaScript(`
    if (!document.querySelector('#mixer')) document.querySelector('#toggle-mixer')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 900));
  const eqFlow = await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-eq]') || document.querySelector('#open-eq');
    if (!button) return { opened: false, mixer: Boolean(document.querySelector('#mixer')) };
    button.click();
    return { opened: true, mixer: true };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 800));
  const eqAfter = await window.webContents.executeJavaScript(`(() => {
    const add = document.querySelector('#eq-add');
    if (add) add.click();
    const rows = document.querySelectorAll('.eq-band').length;
    const select = document.querySelector('[data-eq-type="0"]');
    if (select) { select.value = 'lowcut'; select.dispatchEvent(new Event('change', { bubbles: true })); }
    return { canvas: Boolean(document.querySelector('#eq-canvas')), rows, bypass: Boolean(document.querySelector('#eq-bypass')) };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const eqRowsAfter = await window.webContents.executeJavaScript(`document.querySelectorAll('.eq-band').length`);
  console.log('[smoke] eqFlow', JSON.stringify({ ...eqFlow, ...eqAfter, rowsAfter: eqRowsAfter }));

  // 压缩器与混响编辑器
  const compFlow = await window.webContents.executeJavaScript(`(() => {
    document.querySelector('.modal-head .icon-btn')?.click();
    return { closedEarlier: true };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const compOpen = await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('[data-comp]');
    if (!button) return { opened: false };
    button.click();
    return { opened: true };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const compAfter = await window.webContents.executeJavaScript(`({
    curve: Boolean(document.querySelector('#comp-curve')),
    fields: document.querySelectorAll('.comp-fields input').length,
    gr: Boolean(document.querySelector('#gr-fill'))
  })`);
  await window.webContents.executeJavaScript(`document.querySelector('.modal-head .icon-btn')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 400));
  await window.webContents.executeJavaScript(`document.querySelector('#open-reverb')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const reverbAfter = await window.webContents.executeJavaScript(`({
    fields: document.querySelectorAll('#reverb-seconds, #reverb-decay, #reverb-damping, #reverb-predelay, #reverb-width, #reverb-level').length
  })`);
  await window.webContents.executeJavaScript(`document.querySelector('.modal-head .icon-btn')?.click(); true;`);
  console.log('[smoke] dynamicsFlow', JSON.stringify({ ...compFlow, ...compOpen, ...compAfter, ...reverbAfter }));

  // 导出对话框：切换格式后位深选项应跟随
  await window.webContents.executeJavaScript(`
    document.querySelector('#export-menu')?.click();
    document.querySelector('#export-dialog')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const exportFlow = await window.webContents.executeJavaScript(`(() => {
    const format = document.querySelector('#export-format');
    if (!format) return { opened: false };
    const wavDepths = document.querySelectorAll('#export-depth option').length;
    format.value = 'flac';
    format.dispatchEvent(new Event('change', { bubbles: true }));
    const flacDepths = document.querySelectorAll('#export-depth option').length;
    document.querySelector('#export-cancel')?.click();
    return { opened: true, wavDepths, flacDepths, rates: document.querySelectorAll('#export-rate option').length };
  })()`);
  console.log('[smoke] exportFlow', JSON.stringify(exportFlow));

  // 关怀模式尺寸检查
  const sizeFlow = await window.webContents.executeJavaScript(`(() => {
    const root = getComputedStyle(document.documentElement).fontSize;
    const icon = document.querySelector('.icon');
    const iconBox = icon ? getComputedStyle(icon) : null;
    const button = document.querySelector('.icon-btn');
    const bar = document.querySelector('.velocity-bar');
    return {
      rootFont: root,
      iconWidth: iconBox ? iconBox.width : null,
      iconButton: button ? getComputedStyle(button).width : null,
      velocityBar: bar ? getComputedStyle(bar).width : null
    };
  })()`);
  console.log('[smoke] sizeFlow', JSON.stringify(sizeFlow));

  // 设备面板与紧急停止
  await window.webContents.executeJavaScript(`
    if (!document.querySelector('#mixer')) document.querySelector('#toggle-mixer')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 600));
  await window.webContents.executeJavaScript(`document.querySelector('#open-devices')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 700));
  const deviceFlow = await window.webContents.executeJavaScript(`(() => {
    const cells = document.querySelectorAll('.device-grid div').length;
    const panic = document.querySelector('#device-panic');
    if (panic) panic.click();
    const toast = document.querySelector('#toast')?.textContent;
    document.querySelector('#device-close')?.click();
    return { cells, hadPanic: Boolean(panic), toast };
  })()`);
  console.log('[smoke] deviceFlow', JSON.stringify(deviceFlow));

  // 用户音色库：乐器浏览器里的库选择与导入
  await window.webContents.executeJavaScript(`(() => {
    const row = [...document.querySelectorAll('.track-row[data-track]')][0];
    if (row) row.click();
    return true;
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 500));
  await window.webContents.executeJavaScript(`
    document.querySelector('#open-instruments')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 900));
  const fontFlow = await window.webContents.executeJavaScript(`(() => {
    const select = document.querySelector('#font-library');
    const options = select ? select.options.length : 0;
    const hasImport = Boolean(document.querySelector('#font-import'));
    document.querySelector('#font-import')?.click();
    return { options, hasImport };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 900));
  const fontAfter = await window.webContents.executeJavaScript(`(() => {
    const options = document.querySelectorAll('#font-library option').length;
    const names = [...document.querySelectorAll('#font-library option')].map(o => o.textContent);
    document.querySelector('.modal-head .icon-btn')?.click();
    return { options, names };
  })()`);
  console.log('[smoke] fontFlow', JSON.stringify({ ...fontFlow, ...fontAfter }));

  // SFZ：导入后应出现采样乐器轨与鼓垫
  await window.webContents.executeJavaScript(`
    document.querySelector('.modal-head .icon-btn')?.click();
    document.querySelector('#open-instruments')?.click();
    true;
  `);
  await new Promise((resolve) => setTimeout(resolve, 700));
  await window.webContents.executeJavaScript(`document.querySelector('#sfz-import')?.click(); true;`);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const sfzFlow = await window.webContents.executeJavaScript(`(() => {
    const tracks = document.querySelectorAll('.track-lane').length;
    const mode = document.querySelector('#sampler-mode')?.value;
    const pads = document.querySelectorAll('.pad').length;
    return { tracks, mode, pads };
  })()`);
  console.log('[smoke] sfzFlow', JSON.stringify(sfzFlow));

  // 像素主题检查
  const themeFlow = await window.webContents.executeJavaScript(`(() => {
    const button = document.querySelector('#play') || document.querySelector('.icon-btn');
    const style = button ? getComputedStyle(button) : null;
    const root = getComputedStyle(document.documentElement);
    const app = document.querySelector('#app');
    return {
      radius: style ? style.borderRadius : null,
      borderWidth: style ? style.borderTopWidth : null,
      fontFamily: root.fontFamily.slice(0, 24),
      appFilter: app ? getComputedStyle(app).filter.slice(0, 40) : null,
      accent: root.getPropertyValue('--accent').trim()
    };
  })()`);
  console.log('[smoke] themeFlow', JSON.stringify(themeFlow));

  // 声像旋钮与主题
  const panFlow = await window.webContents.executeJavaScript(`(() => {
    const knob = document.querySelector('[data-knob-pan]');
    if (!knob) return { found: false };
    const rect = knob.getBoundingClientRect();
    knob.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: rect.left + 20, clientY: rect.top + 20 }));
    knob.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: rect.left + 20, clientY: rect.top - 20 }));
    const valueAfterMove = knob.dataset.value;
    const label = knob.querySelector('.knob-value')?.textContent;
    knob.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    knob.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    return { found: true, valueAfterMove, label, afterReset: knob.dataset.value, cssFilter: getComputedStyle(document.querySelector('#app')).filter, noteColor: getComputedStyle(document.documentElement).getPropertyValue('--note-color').trim() };
  })()`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  const panAfter = await window.webContents.executeJavaScript(`({
    value: document.querySelector('[data-knob-pan]')?.dataset.value,
    noteColor: getComputedStyle(document.documentElement).getPropertyValue('--note-color').trim()
  })`);
  console.log('[smoke] panFlow', JSON.stringify({ ...panFlow, ...panAfter }));

  const result = await window.webContents.executeJavaScript(`({
    probe: window.__probe,
    hasBridge: Boolean(window.museline && window.museline.soundFontUrl),
    trackRows: document.querySelectorAll('[data-track]').length,
    instrumentButton: document.querySelector('#open-instruments')?.textContent?.trim(),
    soundfontLabel: document.querySelector('#toggle-soundfont')?.textContent?.trim(),
    tone: document.querySelector('#tone')?.value,
    mixerOpen: Boolean(document.querySelector('#mixer')),
    strips: document.querySelectorAll('#mixer .strip').length,
    meters: document.querySelectorAll('#mixer [data-meter]').length,
    hasMaster: Boolean(document.querySelector('#mixer .strip.master')),
    faderValue: document.querySelector('#mixer input[data-mix="gain"]')?.value,
    longBuffers: window.__probe.longBuffers || 0,
    vocalBuffers: window.__probe.vocalBuffers || 0,
    assetBuffers: window.__probe.assetBuffers || 0,
    audioClips: document.querySelectorAll('.clip.audio').length,
    automationPoints: document.querySelectorAll('.automation-point').length,
    audioWaveforms: document.querySelectorAll('.clip.audio svg path').length,
    audioClipsAfterSplit: document.querySelectorAll('.clip.audio').length,
    bpm: document.querySelector('#tempo')?.value,
    metronomeActive: document.querySelector('#metronome')?.classList.contains('active'),
    samplerWave: Boolean(document.querySelector('#sampler-wave')),
    overviewNotes: document.querySelectorAll('#note-layer .background-note').length,
    vocalTrackPresent: document.querySelectorAll('.track-lane').length === 5,
    localStorageWorks: (() => { try { localStorage.setItem('__probe','1'); const ok = localStorage.getItem('__probe') === '1'; localStorage.removeItem('__probe'); return ok; } catch (e) { return String(e.message); } })(),
    savedVoicebankPath: (() => { try { return localStorage.getItem('museline-voicebank-path') || null; } catch (e) { return String(e.message); } })(),
    voicebankStatus: document.querySelector('.vocal-status')?.textContent?.trim(),
    hasLyricField: Boolean(document.querySelector('#lyric')),
    hasBankPitch: Boolean(document.querySelector('#bank-pitch')),
    instrumentCats: document.querySelectorAll('[data-cat]').length,
    title: document.title
  })`);

  console.log('===SMOKE===');
  console.log(JSON.stringify({ ok: errors.length === 0, fontLoads, result, errors }, null, 2));
  app.quit();
});
