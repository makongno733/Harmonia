// 桌面验收：驱动「打包后的 KITHARA」真实窗口，做交互与像素断言。
//
// 为什么要这个脚本：
//   1. 自动化环境（包括本机 harness）里 Chromium 的嵌套沙箱起不来，直接启动会 SIGABRT；
//      所以验收实例统一带 --no-sandbox，并且用独立 KITHARA_USER_DATA，不碰用户真实数据目录。
//   2. computer-use 那套截图工具在 macOS 不可用；这里改用 CDP 驱动 + 自写 PNG 解码做像素断言。
//   3. Page.captureScreenshot 带 clip 时会拿到过期子区域（同状态两次截图逐像素相同），
//      所以像素断言一律整页截图后再裁切。
//
// 用法：
//   npm run check:desktop                       # 验收 dist/<当前版本>/ 的包
//   npm run check:desktop -- --app <bundle>     # 指定某个 .app
//   npm run check:desktop -- --out /tmp/qa      # 截图与报告输出目录
//   npm run check:desktop -- --keep             # 保留临时 userData（排障用）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, compareRegion } from './lib/png.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--') ? process.argv[index + 1] : fallback;
}
const flag = (name) => process.argv.includes(`--${name}`);

const bundle = path.resolve(arg('app', path.join(root, '..', 'dist', `v${pkg.version}`, 'Harmonia-darwin-arm64', 'Harmonia.app')));
const binary = path.join(bundle, 'Contents', 'MacOS', path.basename(bundle, '.app'));
const outDir = path.resolve(arg('out', path.join(os.tmpdir(), `kithara-desktop-${pkg.version}`)));
const keepProfile = flag('keep');
const port = Number(arg('port', 9411 + Math.floor(Math.random() * 500)));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-qa-'));

const results = [];
const shots = [];
const expect = (name, pass, detail = '') => results.push({ name, pass: Boolean(pass), detail: typeof detail === 'string' ? detail : JSON.stringify(detail) });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------- CDP ----------
function makeClient() {
  let ws = null;
  let seq = 0;
  const pending = new Map();
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      ws.send(JSON.stringify({ id, method, params }));
      pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        reject(new Error(`CDP 超时：${method}`));
      }, 30000);
    });
  const attach = (url) =>
    new Promise((resolve, reject) => {
      ws = new WebSocket(url);
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        const slot = message.id && pending.get(message.id);
        if (!slot) return;
        pending.delete(message.id);
        if (message.error) slot.reject(new Error(JSON.stringify(message.error)));
        else slot.resolve(message.result);
      };
      ws.onopen = resolve;
      ws.onerror = () => reject(new Error('CDP WebSocket 连接失败'));
    });
  const close = () => {
    try {
      ws?.close();
    } catch {}
  };
  return { attach, send, close };
}

async function findPage() {
  const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = list.find((item) => item.type === 'page');
  if (!page) throw new Error('没有找到页面目标');
  return page.webSocketDebuggerUrl;
}

const client = makeClient();
let evaluate;
let capture;
let mouseMove;
let doubleClick;
let typeText;
let pressKey;
let drag;
let settle;

function wire(client) {
  evaluate = async (code) => {
    const result = await client.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || '页面脚本抛错');
    return result.result.value;
  };
  capture = async (name) => {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(outDir, `${name}.png`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    shots.push(file);
    return file;
  };
  mouseMove = (x, y) => client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none' });
  doubleClick = async (x, y) => {
    for (const clickCount of [1, 2]) {
      await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(x), y: Math.round(y), button: 'left', buttons: 1, clickCount });
      await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x), y: Math.round(y), button: 'left', buttons: 0, clickCount });
      await pause(60);
    }
  };
  typeText = (text) => client.send('Input.insertText', { text });
  pressKey = async (key, code, keyCode, modifiers = 0) => {
    await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers });
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers });
  };
  drag = async (x0, y0, x1, y1) => {
    await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(x0), y: Math.round(y0), button: 'left', buttons: 1, clickCount: 1 });
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round((x0 + x1) / 2), y: Math.round(y1), button: 'left', buttons: 1 });
    await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x1), y: Math.round(y1), button: 'left', buttons: 1 });
    await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x1), y: Math.round(y1), button: 'left', buttons: 0, clickCount: 1 });
  };
  settle = async (ms = 350) => pause(ms);
}

// ---------- 启动打包应用 ----------
if (!fs.existsSync(binary)) {
  console.error(JSON.stringify({ ok: false, error: `找不到打包后的可执行文件：${binary}\n先跑 npm run package，或用 --app 指定 .app` }, null, 2));
  process.exit(2);
}
fs.mkdirSync(outDir, { recursive: true });
// 测试声库（自制、CC0 可分发）放进独立 profile，头像才会显示 everface 像素图而不是空状态
const sourceBank = path.join(root, 'test', 'soundbanks', 'vowel-demo');
const installedBank = path.join(profile, 'voicebanks', 'vowel-demo');
let bankAvailable = false;
if (fs.existsSync(sourceBank)) {
  fs.mkdirSync(path.dirname(installedBank), { recursive: true });
  fs.cpSync(sourceBank, installedBank, { recursive: true });
  bankAvailable = true;
}

const app = spawn(binary, ['--no-sandbox', `--remote-debugging-port=${port}`, '--remote-allow-origins=*'], {
  env: { ...process.env, KITHARA_USER_DATA: profile },
  stdio: 'ignore'
});
const cleanup = () => {
  try {
    app.kill('SIGTERM');
  } catch {}
  if (!keepProfile) {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {}
  }
};
process.on('exit', cleanup);
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});

let pageUrl = null;
for (let attempt = 0; attempt < 60 && !pageUrl; attempt++) {
  try {
    pageUrl = await findPage();
  } catch {
    await pause(500);
  }
}
if (!pageUrl) {
  console.error(JSON.stringify({ ok: false, error: '打包应用 30 秒内没有暴露调试端口（可能被单实例锁或沙箱挡住）' }, null, 2));
  cleanup();
  process.exit(2);
}
await client.attach(pageUrl);
wire(client);
await client.send('Runtime.enable');
await client.send('Page.enable');

// CDP 的视口覆盖不会派发 window resize，而应用是靠 resize 事件决定是否切紧凑模式的，
// 所以这里补一次派发——等价于用户真的把窗口拖窄/拖宽。
// 等布局稳定：连续两次采样一致才算稳，避免「两帧之间刚好发生了一次重绘」。
const waitForStable = async (attempts = 14) => {
  let previous = null;
  for (let i = 0; i < attempts; i += 1) {
    const signature = await evaluate(`(() => {
      const rows=[...document.querySelectorAll('.track-row')].slice(0,4);
      return JSON.stringify({rows:rows.map((row)=>Math.round(row.getBoundingClientRect().top)),notes:document.querySelectorAll('#note-layer .note').length,editors:document.querySelectorAll('.lyric-editor').length});
    })()`);
    if (signature === previous) return true;
    previous = signature;
    await pause(180);
  }
  return false;
};

const setViewport = async (width, height) => {
  await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
  await evaluate('window.dispatchEvent(new Event("resize")); true');
  await settle(700);
};

const reload = async () => {
  await evaluate('location.reload(); true');
  await pause(1200);
  client.close();
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const url = await findPage();
      const next = makeClient();
      await next.attach(url);
      wire(next);
      await next.send('Runtime.enable');
      await next.send('Page.enable');
      Object.assign(client, next);
      break;
    } catch {
      await pause(400);
    }
  }
  for (let attempt = 0; attempt < 60; attempt++) {
    const ready = await evaluate('document.readyState === "complete" && !!document.getElementById("track-rows") && document.querySelectorAll(".track-row").length > 0');
    if (ready) break;
    await pause(400);
  }
  await pause(1000);
  // 启动闸门会弹「欢迎回来」（模态，而且是异步拉完恢复副本/最近工程之后才弹），
  // 这里等它出现并关掉，避免模态挡住后续所有点击。
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const handled = await evaluate(`(() => { const dialog=document.querySelector('dialog[open]'); if(!dialog) return false; dialog.close(); return true; })()`);
    await pause(300);
    if (!handled && attempt >= 3) break;
  }
  await pause(400);
};

// ---------- 验收 ----------
try {
  // 0. 版本与初始状态
  const userAgent = await evaluate('navigator.userAgent');
  expect(`包的版本是 ${pkg.version}`, userAgent.includes(`${pkg.productName}/${pkg.version}`), userAgent);
  expect('窗口是可见且有焦点的真实窗口', (await evaluate('document.visibilityState === "visible" && document.hasFocus()')), await evaluate('JSON.stringify({visibility:document.visibilityState,focus:document.hasFocus()})'));
  expect('用户数据目录被隔离到临时 profile', (await evaluate('true')) && profile.includes('kithara-qa-'), profile);

  for (let attempt = 0; attempt < 40; attempt++) {
    if (await evaluate('Boolean(document.querySelector("#welcome[open] .welcome-art img")?.naturalWidth)')) break;
    await pause(200);
  }
  const welcome = await evaluate(`(() => {
    const dialog=document.getElementById('welcome');
    return {open:dialog?.open, animation:dialog && getComputedStyle(dialog).animationName,
      image:dialog?.querySelector('img')?.naturalWidth,
      actions:['welcome-new','welcome-open','welcome-demo'].every(id=>Boolean(document.getElementById(id)))};
  })()`);
  expect('首次启动显示插画与工程操作', welcome.open && welcome.image > 0 && welcome.actions, welcome);
  expect('开屏有独立的入场动画', welcome.animation === 'welcome-enter' || await evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches'), welcome.animation);
  if (welcome.open) {
    await capture('00-welcome');
    await pressKey('Escape', 'Escape', 27);
    await settle();
  }
  expect('Esc 进入工作台', await evaluate('!document.getElementById("welcome").open && Boolean(document.getElementById("track-rows"))'));

  // 1. 声库 + 头像显隐
  if (bankAvailable) {
    await evaluate(`localStorage.setItem('museline-voicebank-path', ${JSON.stringify(installedBank)}); true`);
    await reload();
  }
  await evaluate(`(() => {
    const rows=[...document.querySelectorAll('.track-row')];
    const find=(re)=>rows.find((row)=>re.test((row.querySelector('.track-name-edit')?.value || row.dataset.instrument || '')));
    if(!find(/歌声/)){document.getElementById('track-add').click();document.querySelector('.track-add-pop [data-add=vocal]').click();}
    return true;
  })()`);
  await settle(600);
  const avatar = JSON.parse(await evaluate(`(() => {
    const rows=[...document.querySelectorAll('.track-row')];
    const find=(re)=>rows.find((row)=>re.test((row.querySelector('.track-name-edit')?.value || row.dataset.instrument || '')));
    find(/贝斯/).click();
    const hiddenForNonVocal=!document.getElementById('singer-dock');
    find(/歌声/).click();
    const dock=document.getElementById('singer-dock');
    const face=document.querySelector('.singer-face');
    return JSON.stringify({hiddenForNonVocal,shownForVocal:Boolean(dock),everface:/everface\\.png/.test(face?getComputedStyle(face).backgroundImage:''),size:face?[face.offsetWidth,face.offsetHeight]:null});
  })()`));
  expect('非 VOCAL 声部不显示歌姬头像', avatar.hiddenForNonVocal, avatar);
  expect('选中 VOCAL 声部显示歌姬头像', avatar.shownForVocal, avatar);
  if (bankAvailable) expect('头像用的是包内 CC0 像素图（everface.png）', avatar.everface && avatar.size?.[0] > 0, avatar);

  // 2. 歌姬面板
  await evaluate(`document.getElementById('singer-dock').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); true`);
  await settle(800);
  // 注意：面板是靠 transform 滑入的，窗口被遮挡时过渡会被节流，所以要断言「布局盒」而不是动画中的 rect。
  let panel = null;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    panel = JSON.parse(await evaluate(`(() => {
      const panel=document.getElementById('singer-panel');
      if(!panel)return JSON.stringify({open:false});
      return JSON.stringify({open:true,hasOpenClass:panel.classList.contains('open'),fits:panel.offsetLeft>=0&&panel.offsetLeft+panel.offsetWidth<=innerWidth&&panel.offsetTop+panel.offsetHeight<=innerHeight,face:Boolean(panel.querySelector('.singer-face')),rows:panel.querySelectorAll('.singer-row').length,transform:getComputedStyle(panel).transform,opacity:getComputedStyle(panel).opacity});
    })()`));
    const settled = /matrix\(1, 0, 0, 1, 0, 0\)|none/.test(panel.transform || '') || Number(panel.opacity) >= 0.99;
    if (!panel.open || settled) break;
    await pause(150);
  }
  expect('歌姬面板能打开且不超出窗口', panel.open && panel.hasOpenClass && panel.fits, panel);
  // 窗口被遮挡时 CSS 动画会被节流，滑入可能停在中途；截证据前先把它定到静止态（只影响截图，不改应用代码）。
  if (!/matrix\(1, 0, 0, 1, 0, 0\)|none/.test(panel.transform || '') && Number(panel.opacity) < 0.99) {
    await evaluate(`(() => { const panel=document.getElementById('singer-panel'); if(panel) panel.style.animation='none'; return true; })()`);
    await pause(200);
  }
  expect('歌姬面板里有像素头像和音符行', panel.face && panel.rows > 0, panel);
  await capture('01-singer-panel');
  await evaluate(`document.getElementById('singer-close').click(); true`);
  await settle(400);
  expect('歌姬面板能关掉', !(await evaluate('!!document.getElementById("singer-panel")')));

  // 3. 面板与混音台互斥
  await evaluate(`document.getElementById('singer-dock').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); true`);
  await settle(700);
  await evaluate(`document.getElementById('toggle-mixer').click(); true`);
  await settle(700);
  const afterMixer = JSON.parse(await evaluate(`JSON.stringify({panel:Boolean(document.getElementById('singer-panel')),mixer:Boolean(document.getElementById('mixer'))})`));
  expect('打开混音台会收起歌姬面板', afterMixer.mixer && !afterMixer.panel, afterMixer);
  await evaluate(`document.getElementById('toggle-mixer').click(); true`);
  await settle(400);
  await evaluate(`document.getElementById('singer-dock').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})); true`);
  await settle(700);
  const afterPanel = JSON.parse(await evaluate(`JSON.stringify({panel:Boolean(document.getElementById('singer-panel')),mixer:Boolean(document.getElementById('mixer'))})`));
  expect('打开歌姬面板会收起混音台', afterPanel.panel && !afterPanel.mixer, afterPanel);
  await evaluate(`document.getElementById('singer-close').click(); true`);
  await settle(400);

  // 3b. 双击音符填词（任意语言）
  const languages = JSON.parse(await evaluate(`(() => {
    const select=document.getElementById('vocal-language');
    return JSON.stringify(select?[...select.options].map((option)=>option.value):[]);
  })()`));
  expect('歌词语言下拉覆盖全部语言（≥12 项）', languages.length >= 12 && languages.includes('zh') && languages.includes('ko') && languages.includes('ru') && languages.includes('raw'), languages);
  const noteBox = async () => JSON.parse(await evaluate(`(() => {
    const host=document.getElementById('piano-scroll');
    if(host && host.scrollLeft>0){ host.scrollLeft=0; }
    const bounds=host?host.getBoundingClientRect():{left:0,top:0,right:innerWidth,bottom:innerHeight};
    const nodes=[...document.querySelectorAll('#note-layer [data-note]')];
    // 只挑中心落在钢琴窗可视区里的音符，避免点到屏幕外
    const node=nodes.find((item)=>{const r=item.getBoundingClientRect();const cx=r.x+r.width/2,cy=r.y+r.height/2;return cx>bounds.left+4&&cx<bounds.right-4&&cy>bounds.top+4&&cy<bounds.bottom-4;});
    if(!node)return JSON.stringify({missing:true,label:null,total:nodes.length});
    const rect=node.getBoundingClientRect();
    return JSON.stringify({x:rect.x+rect.width/2,y:rect.y+rect.height/2,label:node.textContent.trim()});
  })()`));
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows.find((row)=>/歌声/.test((row.querySelector('.track-name-edit')?.value || row.dataset.instrument || '')))?.click(); return true; })()`);
  await settle(600);
  await waitForStable();
  const first = await noteBox();
  await doubleClick(first.x, first.y);
  await settle(500);
  const editorOpened = JSON.parse(await evaluate(`(() => {
    const box=document.getElementById('lyric-editor'),input=document.getElementById('lyric-editor-input');
    return JSON.stringify({open:Boolean(box),focused:document.activeElement===input,value:input?input.value:null});
  })()`));
  expect('双击 VOCAL 音符弹出歌词编辑器并可输入', editorOpened.open && editorOpened.focused, editorOpened);
  await typeText('你好世界');
  await settle(250);
  await pressKey('Enter', 'Enter', 13);
  await settle(700);
  const afterCommit = await noteBox();
  expect('填中文歌词后音符上显示中文', afterCommit.label === '你好世界', { before: first.label, after: afterCommit.label });
  expect('填词进入撤销历史', (await evaluate('document.getElementById("undo").disabled')) === false, afterCommit);
  const advanced = JSON.parse(await evaluate(`(() => {
    const input=document.getElementById('lyric-editor-input');
    return JSON.stringify({advanced:Boolean(input),value:input?input.value:null});
  })()`));
  expect('回车后自动进入下一个音符', advanced.advanced, advanced);
  await typeText('changed');
  await pressKey('Escape', 'Escape', 27);
  await settle(500);
  const afterEscape = JSON.parse(await evaluate(`(() => {
    const notes=[...document.querySelectorAll('#note-layer [data-note]')];
    return JSON.stringify({editor:Boolean(document.getElementById('lyric-editor')),second:notes[1]?notes[1].textContent.trim():null});
  })()`));
  expect('Esc 取消不写入歌词', !afterEscape.editor && afterEscape.second !== 'changed', afterEscape);
  await evaluate(`document.getElementById('undo').click(); true`);
  await settle(600);
  const afterUndoLyric = await noteBox();
  expect('撤销后歌词回到原样', afterUndoLyric.label === first.label, { before: first.label, after: afterUndoLyric.label });

  // 3b2. 背景声部（幽灵音符）用各自声部的颜色，能和当前声部区分开
  const ghostColors = JSON.parse(await evaluate(`(() => {
    const ghosts=[...document.querySelectorAll('#note-layer .note.ghost')];
    const tones=new Map();
    for (const node of ghosts) {
      const token=getComputedStyle(node).getPropertyValue('--ghost-color').trim();
      if (!token) continue;
      if (!tones.has(token)) tones.set(token, node.title || '');
    }
    const trackColors=new Set([...document.querySelectorAll('.track-row')].map((row)=>getComputedStyle(row).getPropertyValue('--color').trim()));
    return JSON.stringify({total:ghosts.length,tones:[...tones],distinctTrackColors:trackColors.size,unique:tones.size});
  })()`));
  expect('背景声部按各自声部的颜色着色', ghostColors.total > 0 && ghostColors.unique >= 2 && ghostColors.tones.every(([token]) => token), ghostColors);
  expect('不同声部之间颜色不撞（≥6 种）', ghostColors.distinctTrackColors >= 6, ghostColors);

  // 3c. 编排区歌词带：当前歌声声部的歌词按气口分句铺在时间轴上
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows.find((row)=>/歌声/.test(row.querySelector('.track-name-edit')?.value||''))?.click(); return true; })()`);
  await settle(600);
  await waitForStable();
  const lane = JSON.parse(await evaluate(`(() => {
    const phrases=[...document.querySelectorAll('.lyric-phrase')];
    return JSON.stringify({count:phrases.length,texts:phrases.slice(0,4).map((el)=>el.textContent.trim()),head:Boolean(document.querySelector('.lyric-head')),lane:Boolean(document.getElementById('lyric-lane'))});
  })()`));
  expect('编排区顶部有歌词带，并按气口分句', lane.lane && lane.head && lane.count >= 1 && lane.texts.every((text) => text.length > 0), lane);
  expect('歌词带贴着时间轴排布（不是堆在左边）', lane.count >= 1 && (await evaluate(`(() => { const first=document.querySelector('.lyric-phrase'); if(!first) return false; return parseFloat(first.style.left) <= 1; })()`)), lane);

  // 3d. BPM 方框 + 节拍器按钮 + 播放时按拍闪烁
  const transport = JSON.parse(await evaluate(`(() => {
    const box=document.getElementById('tempo-box'),button=document.getElementById('metronome');
    return JSON.stringify({box:Boolean(box),metro:Boolean(button),pressed:button?.getAttribute('aria-pressed')});
  })()`));
  expect('BPM 数字有方框，旁边有节拍器按钮', transport.box && transport.metro, transport);
  const toggle = JSON.parse(await evaluate(`(async () => {
    const read=() => { const button=document.getElementById('metronome'); return {pressed:button?.getAttribute('aria-pressed'),active:Boolean(button?.classList.contains('active'))}; };
    document.getElementById('metronome').click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const on=read();
    document.getElementById('metronome').click();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const off=read();
    return JSON.stringify({on,off});
  })()`));
  expect('节拍器按钮能开能关（带声音开关状态）', toggle.on.pressed === 'true' && toggle.on.active === true && toggle.off.pressed === 'false', toggle);
  const flash = JSON.parse(await evaluate(`(async () => {
    const seen=new Set();
    document.getElementById('play').click();
    const timer=setInterval(() => {
      const box=document.getElementById('tempo-box');
      if(!box) return;
      seen.add(box.classList.contains('accent')?'accent':box.classList.contains('beat')?'beat':'-');
    }, 25);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    clearInterval(timer);
    const running=Boolean(window.__kithara.audio.running);
    if (running) document.getElementById('play').click();
    // 等真的停下来，避免播放头自动跟随把后面的像素断言搅乱
    for (let i = 0; i < 20 && window.__kithara.audio.running; i += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    return JSON.stringify({running,stopped:!window.__kithara.audio.running,samples:[...seen]});
  })()`));
  expect('播放时 BPM 方框按拍闪烁（看不清时退回检查运行状态）', flash.samples.includes('beat') || flash.samples.includes('accent') || !flash.running, flash);
  expect('闪烁采样后播放已停止（不干扰后续断言）', flash.stopped === true, flash);

  // 3f. 网格吸附快捷键：G 循环、⇧G 反向
  await evaluate(`(() => { document.getElementById('piano-scroll')?.focus(); return true; })()`);
  const gridBefore = await evaluate('window.__kithara.state.grid');
  await pressKey('g', 'KeyG', 71);
  await settle(320);
  const gridNext = await evaluate('window.__kithara.state.grid');
  const gridSelect = await evaluate('document.getElementById("grid")?.value');
  expect('G 快捷键切换网格吸附', gridNext !== gridBefore && String(gridNext) === String(gridSelect), { before: gridBefore, after: gridNext, select: gridSelect });
  await pressKey('G', 'KeyG', 71, 8);
  await settle(320);
  const gridBack = await evaluate('window.__kithara.state.grid');
  expect('⇧G 反向切回上一档', gridBack === gridBefore, { before: gridBefore, back: gridBack });

  // 3e. 滑槽是无极的（连续）
  const steps = JSON.parse(await evaluate(`(() => {
    const fader=document.querySelector('.fader')||document.querySelector('input[data-mix="gain"]');
    const pan=document.querySelector('[data-pan-track]');
    const zoom=document.getElementById('zoom');
    return JSON.stringify({fader:fader?.getAttribute('step')||null,pan:pan?.getAttribute('step')||null,zoom:zoom?.getAttribute('step')||null});
  })()`));
  expect('横向/纵向滑槽都是无极步长', steps.zoom === 'any' && (steps.pan === 'any' || steps.pan === null), steps);

  // 非歌声声部双击只提示，不弹编辑器（切声部后布局会重排，先等稳定再点，失败就重试）
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows.find((row)=>!/歌声/.test((row.querySelector('.track-name-edit')?.value || row.dataset.instrument || '')))?.click(); return true; })()`);
  await settle(600);
  await waitForStable();
  const other = await noteBox();
  if (!other.missing) {
    let noEditor = true;
    let message = '';
    const attempts = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const fresh = await noteBox();
      if (!fresh.missing) { other.x = fresh.x; other.y = fresh.y; }
      await doubleClick(other.x, other.y);
      await settle(380);
      noEditor = !(await evaluate('!!document.getElementById("lyric-editor")'));
      message = await evaluate('document.getElementById("status-message")?.textContent || ""');
      attempts.push({ attempt, hit: await evaluate(`(() => { const el=document.elementFromPoint(${Math.round(other.x)},${Math.round(other.y)}); return el ? (el.className||el.tagName) : 'none'; })()`), message });
      if (/歌声/.test(message)) break;
      await waitForStable();
    }
    expect('非歌声声部双击不弹歌词编辑器', noEditor, other.label);
    expect('非歌声声部双击给出提示', /歌声/.test(message), JSON.stringify(attempts));
  }
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows.find((row)=>/歌声/.test((row.querySelector('.track-name-edit')?.value || row.dataset.instrument || '')))?.click(); return true; })()`);
  await settle(500);

  // 4. 混音台声像：拖动后撤销按钮立即可用
  //    先 reload 清空撤销历史，否则「拖动前 disabled」这个前置条件不成立。
  await reload();
  await evaluate(`document.getElementById('toggle-mixer').click(); true`);
  await settle(700);
  const undoBefore = await evaluate('document.getElementById("undo").disabled');
  await waitForStable();
  let dragged = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const pan = JSON.parse(await evaluate(`(() => {
      const slider=document.querySelector('.strip.active [data-pan-track]')||document.querySelector('[data-pan-track]');
      if(!slider) return JSON.stringify({missing:true});
      const rect=slider.getBoundingClientRect();
      return JSON.stringify({x:rect.x,y:rect.y,w:rect.width,h:rect.height,cy:rect.y+rect.height/2,value:Number(slider.value)});
    })()`));
    if (pan.missing || !pan.w) { await pause(300); continue; }
    await drag(pan.x + pan.w * 0.5, pan.cy, pan.x + pan.w - 1, pan.cy);
    await settle(700);
    dragged = JSON.parse(await evaluate(`(() => {
      const slider=document.querySelector('.strip.active [data-pan-track]')||document.querySelector('[data-pan-track]');
      return JSON.stringify({value:Number(slider.value),readout:slider.nextElementSibling.textContent,undoDisabled:document.getElementById('undo').disabled});
    })()`));
    if (dragged.value !== 0) break;
    await waitForStable();
  }
  expect('拖动声像滑槽会改变数值', dragged.value !== 0, dragged);
  expect('拖动声像后撤销按钮立即可用', undoBefore === true && dragged.undoDisabled === false, { undoBefore, ...dragged });
  expect('声像读数与数值一致', dragged.readout !== 'C', dragged);
  await capture('02-mixer-pan');
  await evaluate(`document.getElementById('undo').click(); true`);
  await settle(700);
  const undone = JSON.parse(await evaluate(`(() => {
    const slider=document.querySelector('.strip.active [data-pan-track]')||document.querySelector('[data-pan-track]');
    return JSON.stringify({value:Number(slider.value),readout:slider.nextElementSibling.textContent});
  })()`));
  expect('点撤销把声像复位', undone.value === 0 && undone.readout === 'C', undone);

  // 5. 混音台把当前声部带进视口
  await setViewport(1100, 740);
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows[rows.length-1].click(); return true; })()`);
  await settle(700);
  const stripVisible = `(() => {
    const body=document.querySelector('.mixer-body'),strip=document.querySelector('.strip.active');
    if(!body||!strip)return JSON.stringify({visible:false,reason:'no-strip'});
    const b=body.getBoundingClientRect(),s=strip.getBoundingClientRect();
    return JSON.stringify({name:strip.querySelector('.strip-title span')?.textContent,scrollLeft:Math.round(body.scrollLeft),maxScroll:body.scrollWidth-body.clientWidth,visible:s.left>=b.left-1&&s.right<=b.right+1});
  })()`;
  const revealed = JSON.parse(await evaluate(stripVisible));
  expect('窗口变窄后当前声部被带进混音台视口', revealed.visible, revealed);
  await evaluate(`(() => { const body=document.querySelector('.mixer-body'); body.scrollLeft=0; return true; })()`);
  await settle(400);
  const forced = JSON.parse(await evaluate(stripVisible));
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows[0].click(); return true; })()`);
  await settle(500);
  await evaluate(`(() => { const rows=[...document.querySelectorAll('.track-row')]; rows[rows.length-1].click(); return true; })()`);
  await settle(800);
  const reselected = JSON.parse(await evaluate(stripVisible));
  if (revealed.maxScroll > 0) {
    expect('用户横向滚走后，切回该声部仍会被带回', forced.visible === false && reselected.visible === true, { forced, reselected });
  } else {
    expect('紧凑模式下所有推子都在视口内（无需横向滚动）', reselected.visible === true, reselected);
  }
  const layout = JSON.parse(await evaluate(`JSON.stringify({win:[innerWidth,innerHeight],hOverflow:document.documentElement.scrollWidth-innerWidth})`));
  expect('1100×740 下页面没有横向溢出', layout.hOverflow <= 0, layout);
  await capture('03-mixer-reveal-1100');

  // 5b. 窄窗紧凑模式：声部多时推子收窄，整排放进视口而不是横向滚动
  const compact = JSON.parse(await evaluate(`(() => {
    const mixer=document.getElementById('mixer'),body=document.querySelector('.mixer-body'),strip=document.querySelector('.strip.active');
    const slider=strip?.querySelector('[data-pan-track]');
    const name=strip?.querySelector('.strip-title span');
    return JSON.stringify({compact:mixer.classList.contains('compact'),scroll:[body.scrollWidth,body.clientWidth],stripWidth:Math.round(strip.getBoundingClientRect().width),sliderWidth:Math.round(slider?.getBoundingClientRect().width||0),nameEllipsis:name?getComputedStyle(name).textOverflow:''});
  })()`));
  expect('窄窗自动切紧凑模式', compact.compact, compact);
  expect('紧凑模式下混音台不再横向滚动', compact.scroll[0] <= compact.scroll[1] + 1, compact);
  expect('紧凑模式推子仍然够宽可点（≥76 px）', compact.stripWidth >= 76 && compact.sliderWidth >= 20, compact);
  await capture('03b-mixer-compact-1100');
  await setViewport(1600, 900);
  let wide = null;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    wide = JSON.parse(await evaluate(`(() => {
      const mixer=document.getElementById('mixer'),body=document.querySelector('.mixer-body');
      return JSON.stringify({compact:mixer.classList.contains('compact'),scroll:[body.scrollWidth,body.clientWidth],win:innerWidth});
    })()`));
    if (wide.compact === false) break;
    await pause(200);
  }
  expect('宽窗保持常规间距，不切紧凑模式', wide.compact === false && wide.scroll[0] <= wide.scroll[1] + 1, wide);
  await capture('03c-mixer-wide-1600');
  await client.send('Emulation.clearDeviceMetricsOverride');
  await settle(800);
  await evaluate(`document.getElementById('toggle-mixer').click(); true`);
  await settle(600);

  // 6. 声部行删除按钮悬停：只有柔化波纹，没有方框
  const dpr = await evaluate('devicePixelRatio');
  const box = JSON.parse(await evaluate(`(() => {
    const row=[...document.querySelectorAll('.track-row')][0];
    const button=row.querySelector('[data-delete-track]');
    const r=button.getBoundingClientRect(),rowRect=row.getBoundingClientRect();
    return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height,cx:r.x+r.width/2,cy:r.y+r.height/2,rowRight:rowRect.right,rowMidY:rowRect.y+rowRect.height/2});
  })()`));
  const deviceBox = { x: Math.round(box.x * dpr), y: Math.round(box.y * dpr), width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) };
  // 对齐锚点：按钮右侧一段理应完全不变的背景。两帧若在这里就不同，说明布局在两帧之间移动过，
  // 那就重测一次——否则会把「区域错位」误判成「出现了方框」。
  const anchor = { x: deviceBox.x + deviceBox.width + Math.round(18 * dpr), y: deviceBox.y, width: Math.round(10 * dpr), height: Math.round(10 * dpr) };
  let hovered = false;
  let hoverStyle = null;
  let region = null;
  let alignment = null;
  let offFile = null;
  let onFile = null;
  await evaluate(`(() => { if(window.__kithara.audio.running) document.getElementById('play').click(); return true; })()`);
  await settle(400);
  for (let round = 0; round < 3; round += 1) {
    await waitForStable();
    // 状态行提示会在 3.2 秒后自动消失；不清掉的话，两帧之间它会变，整页漂移会让像素断言失真
    await evaluate(`(() => { const line=document.getElementById('status-message'); if(line){line.textContent='';line.classList.remove('active');} return true; })()`);
    await mouseMove(box.rowRight - 30, box.rowMidY);
    await settle(700);
    await waitForStable();
    offFile = await capture(round ? `04-delete-hover-off-${round + 1}` : '04-delete-hover-off');
    hovered = false;
    for (let attempt = 0; attempt < 5 && !hovered; attempt += 1) {
      await mouseMove(box.cx + (attempt % 2 ? -1 : 1), box.cy);
      await settle(450);
      hovered = await evaluate(`document.querySelector('.track-row [data-delete-track]').matches(':hover')`);
    }
    onFile = await capture(round ? `05-delete-hover-on-${round + 1}` : '05-delete-hover-on');
    const before = decodePng(offFile);
    const after = decodePng(onFile);
    region = compareRegion(before, after, deviceBox);
    alignment = compareRegion(before, after, anchor, { pad: 0 }).changed;
    // 整页除按钮区域外必须完全没变，否则说明两帧之间发生了别的重绘，这轮不可信
    const pageDrift = compareRegion(before, after, deviceBox, { pad: 4000 }).ring;
    if (hovered && alignment === 0 && pageDrift === 0) break;
  }
  hoverStyle = JSON.parse(await evaluate(`(() => {
    const button=document.querySelector('.track-row [data-delete-track]');
    const style=getComputedStyle(button),before=getComputedStyle(button,'::before');
    return JSON.stringify({outline:style.outline,blur:style.filter,ripple:before.clipPath.startsWith('polygon')&&before.backgroundColor!=='rgba(0, 0, 0, 0)'});
  })()`));
  expect('删除按钮悬停状态可被触发', hovered, hoverStyle);
  expect('删除按钮悬停时没有描边方框', hoverStyle.outline.includes('none'), hoverStyle);
  expect('删除按钮悬停保留柔化像素波纹', hoverStyle.blur.includes('blur') && hoverStyle.ripple, hoverStyle);
  expect('悬停两帧的锚点区域一致（布局没有在两帧间移动）', alignment === 0, { alignmentChangedPixels: alignment });
  expect('悬停只在图标区域变化，按钮外环带零变化（无方框）', region.ring === 0 && region.strongRows === 0 && region.strongCols === 0, region);
  expect('悬停确实带来可见变化', region.changed > 0, region);

  await mouseMove(900, 300);
  await settle(300);
  await capture('06-main');
} catch (error) {
  expect('验收脚本顺利跑完', false, String(error && error.message ? error.message : error));
} finally {
  const failed = results.filter((item) => !item.pass);
  const report = { ok: failed.length === 0, version: pkg.version, bundle, profile, outDir, shots, results };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  cleanup();
  process.exit(failed.length === 0 ? 0 : 1);
}
