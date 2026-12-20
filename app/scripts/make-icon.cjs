// 用隐藏窗口把品牌 SVG 渲染成 PNG，再用 sips + iconutil 生成 .icns 与多尺寸 PNG。
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const appRoot = path.resolve(__dirname, '..');
const brand = path.resolve(appRoot, 'assets/brand');
app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.resolve(brand, 'harmonia-icon.svg'), 'utf8');
  const html = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}</style>${svg}`;
  const page = path.resolve(brand, '.render.html');
  fs.writeFileSync(page, html);
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, transparent: true, webPreferences: { offscreen: false } });
  await win.loadFile(page);
  await new Promise((r) => setTimeout(r, 600));
  const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1024, height: 1024 });
  const master = path.resolve(brand, 'harmonia-1024.png');
  fs.writeFileSync(master, image.toPNG());

  const iconset = path.resolve(brand, 'Harmonia.iconset');
  fs.rmSync(iconset, { recursive: true, force: true });
  fs.mkdirSync(iconset);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const pixels = size * scale;
      if (pixels > 1024) continue;
      const target = path.join(iconset, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`);
      execFileSync('sips', ['-z', String(pixels), String(pixels), master, '--out', target], { stdio: 'ignore' });
    }
  }
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', path.resolve(brand, 'Harmonia.icns')]);
  fs.rmSync(iconset, { recursive: true, force: true });
  fs.rmSync(page, { force: true });
  fs.rmSync(master);
  console.log('icon built:', fs.statSync(path.resolve(brand, 'Harmonia.icns')).size, 'bytes');
  app.quit();
});
