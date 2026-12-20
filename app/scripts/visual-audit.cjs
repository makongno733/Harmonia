// 视觉审计：用测量代替“看着还行”。四种尺寸 × 关键区域，量裁切、重叠、对比度、选中态与滚动定位。
// 用法：npx electron scripts/visual-audit.cjs
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '2');

const SIZES = [
  { tag: '1440x900', width: 1440, height: 900 },
  { tag: '1100x740', width: 1100, height: 740 }
];

const AUDIT = String.raw`(() => {
  const px = (value) => parseFloat(value) || 0;
  const luminance = (color) => {
    const match = String(color).match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(',').map((item) => parseFloat(item));
    const [r, g, b] = parts.slice(0, 3).map((value) => {
      const channel = value / 255;
      return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (foreground, background) => {
    const a = luminance(foreground), b = luminance(background);
    if (a === null || b === null) return null;
    const light = Math.max(a, b), dark = Math.min(a, b);
    return +((light + 0.05) / (dark + 0.05)).toFixed(2);
  };
  const effectiveBackground = (element) => {
    for (let node = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const value = style.backgroundColor;
      const alpha = value.startsWith('rgba') ? parseFloat(value.split(',')[3]) : 1;
      if (alpha > 0.5) return value;
    }
    return 'rgb(20,18,16)';
  };
  const visible = (element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0.15;
  };
  const label = (element) => {
    const cls = typeof element.className === 'string' && element.className.trim() ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return element.tagName.toLowerCase() + (element.id ? '#' + element.id : '') + cls;
  };
  const ownText = (element) => [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim().length > 0);

  const out = { clipped: [], lowContrast: [], overlaps: [], selection: {}, sticky: {}, rows: {} };

  // ① 文字裁切
  for (const element of document.querySelectorAll('body *')) {
    if (!visible(element) || !ownText(element)) continue;
    const style = getComputedStyle(element);
    const text = [...element.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent.trim()).join(' ').slice(0, 30);
    if (style.overflowX === 'hidden' && element.scrollWidth > element.clientWidth + 1 && style.textOverflow !== 'ellipsis') {
      out.clipped.push({ el: label(element), text, overflow: element.scrollWidth - element.clientWidth });
    }
    if (style.overflowY === 'hidden' && element.scrollHeight > element.clientHeight + 2 && element.clientHeight > 0) {
      out.clipped.push({ el: label(element), text, vertical: element.scrollHeight - element.clientHeight });
    }
  }

  // ② 对比度（正文 < 4.5 报警，大字号 < 3）
  for (const element of document.querySelectorAll('body *')) {
    if (!visible(element) || !ownText(element)) continue;
    const style = getComputedStyle(element);
    const size = px(style.fontSize);
    const bold = Number(style.fontWeight) >= 600;
    const ratio = contrast(style.color, effectiveBackground(element));
    if (ratio === null) continue;
    const minimum = size >= 18 || (bold && size >= 14) ? 3 : 4.5;
    if (ratio < minimum) {
      out.lowContrast.push({ el: label(element), text: [...element.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').slice(0, 24), size, ratio, minimum });
    }
  }

  // ③ 关键工具条里的控件重叠
  for (const selector of ['.transport', '.piano-toolbar', '.section-head', '.mixer-head', '.singer-head']) {
    const host = document.querySelector(selector);
    if (!host) continue;
    const items = [...host.querySelectorAll(':scope > *, .editor-tools > *, .transport-controls > *')].filter(visible);
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i].getBoundingClientRect(), b = items[j].getBoundingClientRect();
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 2 && overlapY > 2 && !items[i].contains(items[j]) && !items[j].contains(items[i])) {
          out.overlaps.push({ host: selector, a: label(items[i]), b: label(items[j]), overlapX: Math.round(overlapX), overlapY: Math.round(overlapY) });
        }
      }
    }
    out.rows[selector] = { count: items.length, heights: [...new Set(items.filter((item) => !item.querySelector('*') || item.matches('button,select,input')).map((item) => Math.round(item.getBoundingClientRect().height)))] };
  }

  // ④ 选中态是否看得出来（背景色差 + 边框色差）
  const row = document.querySelector('.track-row[data-track]');
  if (row) {
    const active = document.querySelector('.track-row.active') || row;
    const plain = [...document.querySelectorAll('.track-row[data-track]')].find((item) => item !== active) || row;
    const a = getComputedStyle(active), b = getComputedStyle(plain);
    // 选中态可能用渐变/内阴影表达，不能只看 background-color
    const paint = (style) => [style.backgroundColor, style.backgroundImage, style.boxShadow].join('|');
    out.selection.trackRow = {
      active: paint(a), plain: paint(b), sameBg: paint(a) === paint(b),
      activeBorder: a.boxShadow
    };
  }
  const note = document.querySelector('#note-layer .note:not(.ghost)');
  if (note) {
    // getComputedStyle 是活对象：必须先取字符串，再切换 class
    const snapshot = (element) => {
      const style = getComputedStyle(element);
      return { outline: style.outlineColor + ' ' + style.outlineWidth + ' ' + style.outlineStyle, shadow: style.boxShadow, border: style.borderColor + ' ' + style.borderWidth, background: style.backgroundColor };
    };
    note.classList.add('selected');
    const selected = snapshot(note);
    note.classList.remove('selected');
    const plain = snapshot(note);
    out.selection.note = { selected, plain, same: selected.outline === plain.outline && selected.shadow === plain.shadow && selected.border === plain.border };
  }

  // ⑤ 滚动后能不能找到当前参数（检查器乐器牌 / 歌姬分区标题是否吸顶）
  const inspector = document.querySelector('.inspector');
  if (inspector) {
    const plate = document.querySelector('.inspector .instrument-name');
    const before = plate ? plate.getBoundingClientRect().top : 0;
    inspector.scrollTop = Math.min(inspector.scrollHeight - inspector.clientHeight, 260);
    const after = plate ? plate.getBoundingClientRect().top : 0;
    out.sticky.inspectorPlate = { before: Math.round(before), after: Math.round(after), moved: Math.round(after - before), sticky: getComputedStyle(plate).position };
    inspector.scrollTop = 0;
  }
  const panel = document.getElementById('singer-panel');
  if (panel) {
    const head = panel.querySelector('.singer-section h4');
    out.sticky.singerSection = head ? getComputedStyle(head).position : null;
  }
  return out;
})()`;

app.whenReady().then(async () => {
  installFontProtocol();
  for (const channel of ['project:recovery', 'project:autosave', 'ai:settings', 'font:list']) {
    ipcMain.handle(channel, () => ({ ok: true, model: '', hasKey: false, fonts: [], missing: [] }));
  }
  ipcMain.on('project:dirty', () => {});
  const report = { generatedAt: new Date().toISOString(), sizes: {} };
  const shots = path.join(os.tmpdir(), 'kithara-visual');
  fs.mkdirSync(shots, { recursive: true });

  // 同一个窗口改尺寸（离屏环境里开第二个窗口会让渲染进程丢掉 rendezvous 而崩溃）
  const win = new BrowserWindow({
    show: false, width: SIZES[0].width, height: SIZES[0].height,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false, offscreen: true }
  });
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  await win.loadFile(path.join(root, 'index.html'));
  await pause(1500);

  for (const size of SIZES) {
    errors = [];
    win.setContentSize(size.width, size.height);
    await pause(500);
    // 造一个“典型工作状态”：歌声轨 + 选中音符 + 歌姬面板打开
    await run(`(async () => {
      const api = window.__kithara;
      api.state.voicebank = { name: '演示声库', entries: ['あ','い','う','か','き','さ'].map((alias) => ({ alias, file: alias + '.wav' })), fingerprint: 'visual' };
      const track = api.project.tracks[0];
      track.kind = 'vocal';
      track.vocal = { engine: 'utau', language: 'ja', style: { portamento: 0.06, vibratoDepth: 0.22 } };
      api.state.notes = new Set([track.patterns[0].notes[0].id]);
      api.state.singerOpen = true;
      api.render();
      return true;
    })()`);
    await pause(600);
    console.error('audit:start', size.tag);
    const audit = await run(AUDIT);
    console.error('audit:done', size.tag);
    const image = await win.webContents.capturePage();
    fs.writeFileSync(path.join(shots, `main-${size.tag}.png`), image.toPNG());
    // 再拍一张滚动后的检查器，用于人工核对吸顶
    await run(`(() => { const i = document.querySelector('.inspector'); i.scrollTop = Math.min(i.scrollHeight - i.clientHeight, 260); return true; })()`);
    await pause(250);
    const scrolled = await win.webContents.capturePage();
    fs.writeFileSync(path.join(shots, `inspector-scrolled-${size.tag}.png`), scrolled.toPNG());
    report.sizes[size.tag] = { ...audit, errors, screenshots: [path.join(shots, `main-${size.tag}.png`), path.join(shots, `inspector-scrolled-${size.tag}.png`)] };
  }

  const summary = { ok: true, problems: [], sizes: {} };
  for (const [tag, data] of Object.entries(report.sizes)) {
    const sizeProblems = {
      clipped: data.clipped.length,
      lowContrast: data.lowContrast.length,
      overlaps: data.overlaps.length,
      selectionIndistinct: [data.selection.trackRow?.sameBg, data.selection.note?.same].filter(Boolean).length,
      stickyMissing: data.sticky.inspectorPlate ? (data.sticky.inspectorPlate.sticky !== 'sticky' || Math.abs(data.sticky.inspectorPlate.moved) > 40) : null,
      errors: data.errors.length
    };
    summary.sizes[tag] = sizeProblems;
    if (data.clipped.length) summary.problems.push(`${tag}: ${data.clipped.length} 处文字裁切`);
    if (data.lowContrast.length) summary.problems.push(`${tag}: ${data.lowContrast.length} 处对比度不足`);
    if (data.overlaps.length) summary.problems.push(`${tag}: ${data.overlaps.length} 处控件重叠`);
    if (sizeProblems.selectionIndistinct) summary.problems.push(`${tag}: 选中态不明显`);
    if (sizeProblems.stickyMissing) summary.problems.push(`${tag}: 检查器乐器牌不吸顶`);
    if (sizeProblems.errors) summary.problems.push(`${tag}: ${sizeProblems.errors} 个控制台错误`);
  }
  summary.ok = summary.problems.length === 0;
  fs.writeFileSync(path.join(os.tmpdir(), 'kithara-visual-audit.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(summary, null, 2));
  app.exit(0);
}).catch((error) => { console.error(String((error && error.stack) || error)); app.exit(1); });
