// Windows x64 打包：x64 Electron 运行时 → 免安装目录 → 便携 ZIP → NSIS 安装程序。
// 不触碰 macOS 的 dist/v<版本>/Harmonia-darwin-arm64 现有产物。
import { packager } from '@electron/packager';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const root = path.resolve('.');
const pkg = JSON.parse(await fs.readFile('package.json', 'utf8'));
const electronVersion = (await fs.readFile('node_modules/electron/dist/version', 'utf8')).trim();
const outDir = path.resolve('..', 'dist', 'v' + pkg.version);
const icon = path.join(root, 'assets', 'brand', 'Harmonia.ico');

async function exists(target) {
  try { await fs.access(target); return true; } catch { return false; }
}

if (!(await exists(path.join(root, 'assets', 'soundfonts', 'museline-core.sf2')))) {
  throw new Error('缺少内置音色库 app/assets/soundfonts/museline-core.sf2，请先运行 `npm run soundfont` 生成或放入音色库后再打包。');
}
const mcpBundle = path.join(root, 'build', 'harmonia-mcp-server.cjs');
if (!(await exists(mcpBundle))) {
  throw new Error('缺少外置 MCP Server 产物 build/harmonia-mcp-server.cjs，请先运行 `npm run build`。');
}

// 1) Windows x64 Electron 运行时。只下载一次并核对官方 SHA256。
const cacheDir = path.join(os.tmpdir(), 'kithara-electron-' + electronVersion);
await fs.mkdir(cacheDir, { recursive: true });
const zipName = `electron-v${electronVersion}-win32-x64.zip`;
const runtimeZip = path.join(cacheDir, zipName);
if (!(await exists(runtimeZip))) {
  const base = `https://github.com/electron/electron/releases/download/v${electronVersion}`;
  const url = `${base}/${zipName}`;
  console.log('下载 Windows Electron 运行时：', url);
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error('Electron 运行时下载失败：HTTP ' + response.status);
  const total = Number(response.headers.get('content-length') || 0);
  const part = runtimeZip + '.part';
  const handle = await fs.open(part, 'w');
  let done = 0, lastReport = 0;
  try {
    for await (const chunk of response.body) {
      await handle.write(chunk);
      done += chunk.length;
      if (done - lastReport >= 25 * 1024 * 1024 || (total && done === total)) {
        lastReport = done;
        console.log(`  ${Math.round(done / 1024 / 1024)} MiB${total ? ' / ' + Math.round(total / 1024 / 1024) + ' MiB' : ''}`);
      }
    }
  } finally { await handle.close(); }
  const sumsResponse = await fetch(`${base}/SHASUMS256.txt`);
  if (!sumsResponse.ok) throw new Error('无法获取 Electron SHASUMS256.txt：HTTP ' + sumsResponse.status);
  const line = (await sumsResponse.text()).split(/\r?\n/).find((item) => item.trim().endsWith(zipName));
  const expected = line?.trim().split(/\s+/)[0];
  const actual = crypto.createHash('sha256').update(await fs.readFile(part)).digest('hex');
  if (!expected || expected !== actual) throw new Error('Electron 运行时校验失败：' + zipName);
  await fs.rename(part, runtimeZip);
  console.log('Electron 运行时校验通过：', zipName);
}

// 2) DiffSinger 的 Python helper 与英文词典随包分发（模型/声库仍由用户自备）。
const helperRoot = path.join(os.tmpdir(), 'harmonia-win-extra-' + process.pid);
const helperDir = path.join(helperRoot, 'diffsinger');
await fs.rm(helperRoot, { recursive: true, force: true });
await fs.mkdir(helperDir, { recursive: true });
for (const [directory, files, optional] of [
  ['../tools', ['diffsinger_render.py', 'g2p.py'], false],
  ['../installers/g2p', ['cmudict.dict', 'CMUdict-LICENSE.txt'], true]
]) {
  for (const file of files) {
    const src = path.join(directory, file);
    if (!(await exists(src))) {
      if (optional) { console.warn('warning: optional g2p asset missing, skipping:', src); continue; }
      throw new Error('缺少必需的 DiffSinger 渲染脚本：' + src);
    }
    await fs.copyFile(src, path.join(helperDir, file));
  }
}

// 3) 免安装目录。
const rawPaths = await packager({
  electronZipDir: cacheDir, electronVersion, dir: root, out: outDir, name: 'Harmonia',
  platform: 'win32', arch: 'x64', overwrite: true, asar: { unpack: '**/node_modules/onnxruntime-node/**' }, prune: true,
  appVersion: pkg.version, buildVersion: pkg.version, icon, appCopyright: '© 2026 HARMONIA',
  win32metadata: {
    CompanyName: 'HARMONIA',
    FileDescription: 'HARMONIA · 和律 — 作曲、编曲、采样与混音工作站',
    ProductName: 'HARMONIA · 和律',
    InternalName: 'Harmonia',
    OriginalFilename: 'Harmonia.exe'
  },
  extraResource: [helperDir, mcpBundle],
  ignore: [/^\/tests($|\/)/, /^\/test($|\/)/, /^\/test-output($|\/)/, /^\/scripts($|\/)/, /^\/assets\/Museline\.iconset($|\/)/, /^\/assets\/demos($|\/)/, /^\/src\/(style|theme)\.css$/, /^\/build\/harmonia-mcp-server\.cjs$/, /^\/build\/renderer\.js\.map$/, /^\/node_modules\/\.cache/, /^\/node_modules\/onnxruntime-node\/bin\/napi-v6\/(linux|darwin|win32\/arm64)(\/|$)/, /^\/electron\/(harmonia-speech|speech-macos\.swift|harmonia-au-host|au-host-macos\.m|harmonia-clap-host)$/]
});
await fs.rm(helperRoot, { recursive: true, force: true });
const portableName = `Harmonia-${pkg.version}-win-x64`;
const appDir = path.join(outDir, portableName);
await fs.rm(appDir, { recursive: true, force: true });
await fs.rename(path.resolve(rawPaths[0]), appDir);
console.log('免安装目录：', appDir);

// 用户说明与示范曲重制版 MP3 / 工程随便携目录与安装包一并分发。
const readmeSource = path.resolve('..', 'docs', 'HARMONIA-Windows-使用说明.md');
if (await exists(readmeSource)) {
  await fs.copyFile(readmeSource, path.join(appDir, 'WINDOWS-README.md'));
  await fs.copyFile(readmeSource, path.join(outDir, 'Windows-使用说明.md'));
  console.log('使用说明：', readmeSource);
}
const srcDemosWin = path.join(root, 'assets', 'demos');
if (await exists(srcDemosWin)) {
  const demoFiles = await fs.readdir(srcDemosWin);
  if (demoFiles.length) {
    const dstDemosWin = path.join(appDir, 'demos');
    await fs.mkdir(dstDemosWin, { recursive: true });
    for (const f of demoFiles) await fs.copyFile(path.join(srcDemosWin, f), path.join(dstDemosWin, f));
    console.log('内置示范曲与 MP3：', dstDemosWin);
  }
}

// 4) 便携 ZIP（解压后进入同名目录，直接双击 Harmonia.exe）。
const portableZip = path.join(outDir, `Harmonia-${pkg.version}-win-x64-portable.zip`);
await fs.rm(portableZip, { force: true });
if (process.platform === 'win32') {
  await exec('tar', ['-a', '-c', '-f', portableZip, portableName], { cwd: outDir, maxBuffer: 256 * 1024 * 1024 });
} else {
  await exec('/usr/bin/zip', ['-r', '-q', '-X', '-9', path.basename(portableZip), portableName], { cwd: outDir, maxBuffer: 256 * 1024 * 1024 });
}
console.log('便携 ZIP：', portableZip);

// 5) NSIS 安装程序（按用户安装到 %LOCALAPPDATA%\Programs\HARMONIA，无需管理员权限）。
const setup = path.join(outDir, 'Harmonia-Setup-x64.exe');
await fs.rm(setup, { force: true });
let makensis = process.env.MAKENSIS || '';
if (!makensis) {
  const candidates = process.platform === 'darwin'
    ? ['makensis', '/opt/homebrew/bin/makensis', '/usr/local/bin/makensis']
    : ['makensis'];
  for (const bin of candidates) {
    try {
      await exec(bin, ['-VERSION']);
      makensis = bin;
      break;
    } catch {}
  }
  if (!makensis) makensis = 'makensis';
}
const nsi = path.join(root, 'scripts', 'windows', 'installer.nsi');
let stdout;
try {
  ({ stdout } = await exec(makensis, [
    `-DAPP_DIR=${appDir}`, `-DOUT_FILE=${setup}`, `-DICON_FILE=${icon}`,
    `-DAPP_VERSION=${pkg.version}`, `-DAPP_VERSION4=${pkg.version}.0`, nsi
  ], { maxBuffer: 64 * 1024 * 1024 }));
} catch (error) {
  if (error.code === 'ENOENT') throw new Error('找不到 makensis。macOS 可执行 `brew install makensis`，Windows 请安装 NSIS 3 并加入 PATH。');
  throw new Error('NSIS 编译失败：\n' + String(error.stdout || '') + String(error.stderr || error.message));
}
const tail = String(stdout || '').trim().split(/\r?\n/).slice(-6).join('\n');
if (tail) console.log(tail);
console.log('安装程序：', setup);

// 可选 Windows Authenticode 代码签名（配置 WIN_CERT_FILE + WIN_CERT_PASSWORD 后自动启用）
const winCert = process.env.WIN_CERT_FILE || process.env.CSC_LINK || '';
const winCertPass = process.env.WIN_CERT_PASSWORD || process.env.CSC_KEY_PASSWORD || '';
if (winCert && winCertPass) {
  const tsUrl = process.env.WIN_TIMESTAMP_URL || 'http://timestamp.digicert.com';
  const signTargets = [path.join(appDir, 'Harmonia.exe'), setup];
  for (const target of signTargets) {
    if (!(await exists(target))) continue;
    if (process.platform === 'win32') {
      await exec('signtool', ['sign', '/f', winCert, '/p', winCertPass, '/fd', 'SHA256', '/tr', tsUrl, '/td', 'SHA256', target]);
    } else {
      await exec('osslsigncode', ['sign', '-pkcs12', winCert, '-pass', winCertPass, '-h', 'sha256', '-t', tsUrl, '-in', target, '-out', target + '.signed']);
      await fs.rename(target + '.signed', target);
    }
    console.log('已签名 Windows 二进制：', path.basename(target));
  }
} else {
  console.log('提示：未配置 WIN_CERT_FILE / WIN_CERT_PASSWORD，已跳过 Windows Authenticode 签名。');
}

// 6) 校验与清单。
const artifacts = [setup, portableZip];
const lines = [];
for (const file of artifacts) {
  const { size } = await fs.stat(file);
  const digest = crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');
  lines.push(`${digest}  ${path.basename(file)}`);
  console.log(`${path.basename(file)} · ${(size / 1024 / 1024).toFixed(1)} MiB · SHA256 ${digest}`);
}
await fs.writeFile(path.join(outDir, `SHA256SUMS-Windows-${pkg.version}.txt`), lines.join('\n') + '\n');
// 同步刷新全平台统一 SHA256SUMS-v<version>.txt（包含同目录下所有 .dmg / .zip / .exe 发行产物）
const allReleaseFiles = (await fs.readdir(outDir))
  .filter((name) => /\.(dmg|zip|exe)$/i.test(name))
  .sort();
const unifiedLines = [];
for (const name of allReleaseFiles) {
  const digest = crypto.createHash('sha256').update(await fs.readFile(path.join(outDir, name))).digest('hex');
  unifiedLines.push(`${digest}  ${name}`);
}
if (unifiedLines.length) {
  await fs.writeFile(path.join(outDir, `SHA256SUMS-v${pkg.version}.txt`), unifiedLines.join('\n') + '\n');
}
