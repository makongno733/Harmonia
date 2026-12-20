// 排版审计：在真实渲染器里量字号与裁切，避免“看起来还行”的盲改。
// 用法：npx electron scripts/layout-audit.cjs [minFontPx]
// 只读界面，不碰用户工程、设备或设置。
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const minFont = Number(process.argv[2]) || 11.5;
const output = '/tmp/kithara-layout-audit.json';
const { registerFontScheme, installFontProtocol } = require('../electron/font-protocol.cjs');

registerFontScheme();
app.disableHardwareAcceleration();

const SIZES = [
  { tag: 'wide', width: 1280, height: 860 },
  { tag: 'narrow', width: 1024, height: 700 }
];

const AUDIT = String.raw`(() => {
  const px = (value) => parseFloat(value) || 0;
  const pick = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + cls;
  };
  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 1 && rect.height > 1 && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  };
  const ownText = (el) => [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim().length > 0);
  const text = (el) => [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent.trim()).join(' ').slice(0, 42);
  const sizes = {};
  const tooSmall = [];
  const clippedX = [];
  const clippedY = [];
  const outside = [];
  const rows = {};
  const clippedByAncestor = (el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX === 'hidden' || style.overflowX === 'clip' || style.overflowY === 'hidden' || style.overflowY === 'clip') return true;
    }
    return false;
  };
  const scrollerAncestor = (el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflowY === 'auto' || style.overflowY === 'scroll') return true;
    }
    return false;
  };
  const all = [...document.querySelectorAll('body *')];
  for (const el of all) {
    if (!visible(el)) continue;
    const style = getComputedStyle(el);
    const size = px(style.fontSize);
    if (ownText(el)) {
      sizes[size] = (sizes[size] || 0) + 1;
      if (size < window.__KITHARA_MIN_FONT__) {
        tooSmall.push({ el: pick(el), size, text: text(el), rect: Math.round(el.getBoundingClientRect().width) });
      }
    }
    const rect = el.getBoundingClientRect();
    if ((rect.right > innerWidth + 1 || rect.left < -1) && !scrollerAncestor(el) && !clippedByAncestor(el)) outside.push({ el: pick(el), left: Math.round(rect.left), right: Math.round(rect.right), width: innerWidth });
    const scrollsX = el.scrollWidth > el.clientWidth + 1;
    const scrollsY = el.scrollHeight > el.clientHeight + 1;
    const clips = style.overflowX !== 'visible';
    if (ownText(el) && scrollsX && clips && style.textOverflow !== 'ellipsis') clippedX.push({ el: pick(el), size, text: text(el) });
    if (ownText(el) && scrollsY && (style.overflowY === 'hidden' || style.overflowY === 'clip')) clippedY.push({ el: pick(el), size, text: text(el) });
  }
  for (const selector of ['.titlebar', '.transport', '.statusbar', '.piano-toolbar', '.section-head', '.strip', '.track-row', '.mixer']) {
    const el = document.querySelector(selector);
    if (el) rows[selector] = Math.round(el.getBoundingClientRect().height);
  }
  const transport = document.querySelector('.transport');
  let transportOverflow = false;
  if (transport) {
    const base = transport.getBoundingClientRect();
    for (const child of transport.children) {
      const rect = child.getBoundingClientRect();
      if (rect.width > 0 && (rect.bottom > base.bottom + 1 || rect.top < base.top - 1)) transportOverflow = true;
    }
  }
  const slack = {};
  for (const selector of ['.titlebar', '.transport', '.section-head', '.piano-toolbar', '.statusbar', '.inspector', '.arrangement']) {
    const el = document.querySelector(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    let maxRight = rect.left;
    let minLeft = rect.right;
    const kids = [...el.children].filter((child) => child.getBoundingClientRect().width > 0 && getComputedStyle(child).display !== 'none');
    for (const child of kids) {
      const cr = child.getBoundingClientRect();
      maxRight = Math.max(maxRight, cr.right);
      minLeft = Math.min(minLeft, cr.left);
    }
    slack[selector] = { h: Math.round(rect.height), w: Math.round(rect.width), rightGap: Math.round(rect.right - maxRight), leftGap: Math.round(minLeft - rect.left) };
  }
  const lanes = [...document.querySelectorAll('.track-lane')];
  const arrangement = document.querySelector('.arrangement');
  if (arrangement && lanes.length) slack.arrangementBlankBottom = Math.round(arrangement.getBoundingClientRect().bottom - lanes[lanes.length - 1].getBoundingClientRect().bottom);
  if (arrangement) slack.trackCount = lanes.length;
  const inspector = document.querySelector('.inspector');
  if (inspector) {
    const kids = [...inspector.children].filter((child) => child.getBoundingClientRect().height > 0 && getComputedStyle(child).display !== 'none');
    if (kids.length) slack.inspectorBlankBottom = Math.round(inspector.getBoundingClientRect().bottom - kids[kids.length - 1].getBoundingClientRect().bottom);
  }
  const pianoScroll = document.querySelector('.piano-scroll');
  if (pianoScroll) {
    slack.pianoContentOverflow = pianoScroll.scrollHeight - pianoScroll.clientHeight;
    const content = pianoScroll.querySelector('.piano-content');
    if (content) slack.pianoRightGap = Math.round(pianoScroll.getBoundingClientRect().right - Math.min(pianoScroll.getBoundingClientRect().right, content.getBoundingClientRect().right));
  }
  const arrangeScroll = document.querySelector('.arrange-scroll');
  if (arrangeScroll) {
    const inner = arrangeScroll.querySelector('.arrange-inner');
    if (inner) slack.arrangeRightGap = Math.round(arrangeScroll.getBoundingClientRect().right - Math.min(arrangeScroll.getBoundingClientRect().right, inner.getBoundingClientRect().right));
    slack.arrangeContentWidth = inner ? Math.round(inner.getBoundingClientRect().width) : 0;
    slack.arrangeViewportWidth = Math.round(arrangeScroll.getBoundingClientRect().width);
    const heads = document.querySelector('.track-heads');
    if (heads) slack.trackHeadsWidth = Math.round(heads.getBoundingClientRect().width);
    const rows = document.querySelectorAll('#track-rows .track-row');
    if (rows.length) slack.trackRowRight = Math.round(rows[0].getBoundingClientRect().right);
  }
  const mixerBody = document.querySelector('.mixer-body');
  if (mixerBody) {
    const strips = [...mixerBody.querySelectorAll('.strip')];
    if (strips.length) slack.mixerRightGap = Math.round(mixerBody.getBoundingClientRect().right - strips[strips.length - 1].getBoundingClientRect().right);
  }
  const chrome = ['.titlebar', '.transport', '.main', '.statusbar'].reduce((sum, selector) => {
    const el = document.querySelector(selector);
    return sum + (el ? Math.round(el.getBoundingClientRect().height) : 0);
  }, 0);
  const totalText = Object.values(sizes).reduce((sum, count) => sum + count, 0);
  return {
    innerWidth,
    innerHeight,
    rows,
    transportOverflow,
    chromeRemainder: innerHeight - chrome,
    slack,
    sizes: Object.entries(sizes).sort((a, b) => Number(a[0]) - Number(b[0])).map(([size, count]) => ({ size: Number(size), count })),
    minTextSize: Math.min(...Object.keys(sizes).map(Number), 99),
    textNodes: totalText,
    textButtons: [...document.querySelectorAll('button')].filter((b) => visible(b) && !b.querySelector('svg') && b.textContent.trim()).map((b) => b.id || b.textContent.trim()).slice(0, 30),
    texts: all.filter((el) => visible(el) && ownText(el)).map((el) => text(el)).filter((value) => value && value.length).slice(0, 120),
    smallest: all.filter((el) => visible(el) && ownText(el)).map((el) => ({ el: pick(el), size: px(getComputedStyle(el).fontSize), text: text(el) })).sort((a, b) => a.size - b.size).slice(0, 15),
    tooSmall: tooSmall.slice(0, 40),
    tooSmallCount: tooSmall.length,
    clippedX: clippedX.slice(0, 20),
    clippedY: clippedY.slice(0, 20),
    outside: outside.slice(0, 20)
  };
})()`;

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
    width: SIZES[0].width,
    height: SIZES[0].height,
    webPreferences: { preload: path.join(root, 'electron/preload.cjs'), contextIsolation: true, nodeIntegration: false }
  });
  win.webContents.on('console-message', (event) => { if (event.level === 'error' || event.level === 3) errors.push(event.message); });
  try {
    await win.loadFile(path.join(root, 'index.html'));
    await new Promise((resolve) => setTimeout(resolve, 900));
    const reports = {};
    const audit = () => win.webContents.executeJavaScript(`window.__KITHARA_MIN_FONT__ = ${minFont};` + AUDIT, true);
    const click = (selector) => win.webContents.executeJavaScript(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`,
      true
    );
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    for (const size of SIZES) {
      win.setContentSize(size.width, size.height);
      await pause(500);
      reports[size.tag] = await audit();
      if (size.tag === 'wide') {
        await click('#zen-toggle');
        await pause(300);
        reports['zen'] = await audit();
        await click('#zen-toggle');
        await pause(200);
        await click('#scale-toggle');
        await pause(300);
        reports['scale-menu'] = await audit();
        await click('#scale-toggle');
        await pause(200);
        await click('#toggle-mixer');
        await pause(350);
        reports['mixer'] = await audit();
        await click('#toggle-mixer');
        await pause(200);
        await click('#export-menu');
        await pause(150);
        await click('#export-dialog');
        await pause(350);
        reports['export-dialog'] = await audit();
        await win.webContents.executeJavaScript("document.querySelector('dialog[open]')?.close()", true);
        await pause(200);
        await click('#open-synth');
        await pause(450);
        reports['workshop'] = await audit();
        await win.webContents.executeJavaScript("document.querySelector('dialog[open]')?.close()", true);
        await pause(200);
        await win.webContents.executeJavaScript("document.getElementById('toggle-mixer')?.click()", true);
        await pause(320);
        await click('#open-pedals');
        await pause(400);
        reports['pedalboard'] = await audit();
        await win.webContents.executeJavaScript("document.querySelector('dialog[open]')?.close()", true);
      }
    }
    const result = { ok: true, minFont, errors, reports };
    fs.writeFileSync(output, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
    app.exit(0);
  } catch (error) {
    fs.writeFileSync(output, JSON.stringify({ ok: false, error: error.stack, errors }, null, 2));
    console.error(error.stack);
    app.exit(1);
  }
});
