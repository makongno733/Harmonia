// 发布闸门：构建 → 单测 → 打包 → 验签 → 桌面验收 → 归档证据，一条命令跑完。
//
// 用法：
//   npm run verify:release                    # 全流程（当前 package.json 版本）
//   npm run verify:release -- --skip-build    # 复用已有 build 产物
//   npm run verify:release -- --skip-test     # 跳过单测（不推荐）
//   npm run verify:release -- --no-package    # 只验已存在的 dist 包（不重新打包）
//   npm run verify:release -- --out /tmp/x    # 中间产物目录
//   npm run verify:release -- --no-evidence   # 不往 evidence/ 归档
//
// 任何一步失败都会以非 0 退出，并留下 release-report.json。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(root, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const has = (name) => process.argv.includes(`--${name}`);
const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] && !process.argv[index + 1].startsWith('--') ? process.argv[index + 1] : fallback;
};

const outDir = path.resolve(arg('out', path.join(os.tmpdir(), `kithara-release-${version}`)));
const bundle = path.join(root, '..', 'dist', `v${version}`, 'Harmonia-darwin-arm64', 'Harmonia.app');
fs.mkdirSync(outDir, { recursive: true });

const steps = [];
const run = (name, command, args, { capture = false, optional = false } = {}) => {
  const started = Date.now();
  process.stdout.write(`\n▶ ${name}\n`);
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    env: { ...process.env, FORCE_COLOR: '0' }
  });
  const step = {
    name,
    ok: result.status === 0,
    exitCode: result.status,
    seconds: +((Date.now() - started) / 1000).toFixed(1),
    stdout: capture ? (result.stdout || '').trim().slice(-4000) : undefined,
    stderr: capture ? (result.stderr || '').trim().slice(-2000) : undefined
  };
  steps.push(step);
  if (!step.ok && !optional) {
    step.blocking = true;
    throw new Error(`步骤失败：${name}（exit ${result.status}）`);
  }
  return { ok: step.ok, stdout: result.stdout || '', stderr: result.stderr || '' };
};

let desktop = null;
let failure = null;
try {
  if (!has('skip-build')) run('构建渲染层', 'npm', ['run', 'build']);
  if (!has('skip-test')) run('单元测试', 'npm', ['test']);
  if (!has('no-package')) run('打包 .app', 'npm', ['run', 'package']);

  // 包体自检：版本号、图标、签名
  if (!fs.existsSync(bundle)) throw new Error(`找不到包体：${bundle}`);
  const plist = spawnSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleShortVersionString', path.join(bundle, 'Contents', 'Info.plist')], { encoding: 'utf8' });
  const bundleVersion = (plist.stdout || '').trim();
  steps.push({ name: '包内版本号与 package.json 一致', ok: bundleVersion === version, detail: `${bundleVersion} vs ${version}` });
  if (bundleVersion !== version) throw new Error(`包内版本号是 ${bundleVersion}，与 package.json 的 ${version} 不一致`);

  const icon = path.join(bundle, 'Contents', 'Resources', 'Harmonia.icns');
  const iconOk = fs.existsSync(icon) && fs.statSync(icon).size > 1000;
  steps.push({ name: '品牌图标已写入包内', ok: iconOk, detail: iconOk ? `${Math.round(fs.statSync(icon).size / 1024)} KB` : '缺失' });
  if (!iconOk) throw new Error('包内缺少 Harmonia.icns');

  run('代码签名验证', '/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle], { capture: true });

  // 桌面验收（真实窗口 + CDP + 像素断言）
  const acceptance = run('桌面验收（真实窗口）', process.execPath, [path.join(root, 'scripts', 'desktop-acceptance.mjs'), '--app', bundle, '--out', path.join(outDir, 'desktop')], { capture: true });
  const reportPath = path.join(outDir, 'desktop', 'report.json');
  if (fs.existsSync(reportPath)) desktop = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  steps.push({ name: '桌面验收断言全部通过', ok: Boolean(desktop?.ok), detail: desktop ? `${desktop.results.filter((r) => r.pass).length}/${desktop.results.length}` : '没有生成报告' });
  if (!acceptance.ok || !desktop?.ok) throw new Error('桌面验收未通过');

  // 归档证据
  if (!has('no-evidence')) {
    const target = path.join(repo, 'evidence', `v${version}`, 'release');
    fs.mkdirSync(target, { recursive: true });
    fs.copyFileSync(reportPath, path.join(target, 'desktop-report.json'));
    for (const shot of desktop.shots || []) fs.copyFileSync(shot, path.join(target, path.basename(shot)));
    steps.push({ name: '证据已归档', ok: true, detail: path.relative(repo, target) });
  }
} catch (error) {
  failure = String(error && error.message ? error.message : error);
}

const report = {
  ok: !failure,
  version,
  at: new Date().toISOString(),
  bundle,
  outDir,
  failure,
  steps,
  desktop: desktop ? { ok: desktop.ok, passed: desktop.results.filter((r) => r.pass).length, total: desktop.results.length } : null
};
fs.writeFileSync(path.join(outDir, 'release-report.json'), JSON.stringify(report, null, 2));

const failed = steps.filter((step) => step.ok === false);
process.stdout.write(`\n${'='.repeat(56)}\n`);
for (const step of steps) process.stdout.write(`${step.ok === false ? '✗' : '✓'} ${step.name}${step.detail ? ` — ${step.detail}` : ''}\n`);
if (failure && !steps.some((step) => step.ok === false)) process.stdout.write(`✗ ${failure}\n`);
process.stdout.write(`${'='.repeat(56)}\n`);
if (desktop?.results) {
  const bad = desktop.results.filter((item) => !item.pass);
  process.stdout.write(`桌面验收：${desktop.results.length - bad.length}/${desktop.results.length} 通过\n`);
  for (const item of bad) process.stdout.write(`  ✗ ${item.name} — ${item.detail}\n`);
}
process.stdout.write(`报告：${path.join(outDir, 'release-report.json')}\n`);
process.stdout.write(failure ? `\n发布闸门未通过：${failure}\n` : `\n发布闸门通过：${pkg.productName} ${version}\n`);
process.exit(failure || failed.length ? 1 : 0);
