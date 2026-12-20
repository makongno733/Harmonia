// macOS DMG 打包：将已签名的 Harmonia.app 与 /Applications 快捷方式封装为标准 UDZO 压缩 DMG 并生成 SHA-256。
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const pkg = JSON.parse(await fs.readFile('package.json', 'utf8'));
const outDir = path.resolve('..', 'dist', `v${pkg.version}`);
const appBundle = path.join(outDir, 'Harmonia-darwin-arm64', 'Harmonia.app');
const dmgName = `Harmonia-${pkg.version}-mac-arm64.dmg`;
const dmgPath = path.join(outDir, dmgName);

await fs.access(appBundle);

const stageDir = await fs.mkdtemp(path.join(os.tmpdir(), `harmonia-dmg-${pkg.version}-`));
try {
  // 用 ditto 保留 macOS bundle 符号链接、代码签名与资源属性
  await exec('/usr/bin/ditto', [appBundle, path.join(stageDir, 'Harmonia.app')]);
  await fs.symlink('/Applications', path.join(stageDir, 'Applications'));

  await fs.rm(dmgPath, { force: true });
  await exec('/usr/bin/hdiutil', [
    'create',
    '-volname', `HARMONIA ${pkg.version}`,
    '-srcfolder', stageDir,
    '-ov',
    '-format', 'UDZO',
    '-imagekey', 'zlib-level=9',
    dmgPath
  ]);

  const stat = await fs.stat(dmgPath);
  const hash = crypto.createHash('sha256').update(await fs.readFile(dmgPath)).digest('hex');
  const sumFile = path.join(outDir, `SHA256SUMS-macOS-${pkg.version}.txt`);
  await fs.writeFile(sumFile, `${hash}  ${dmgName}\n`, 'utf8');
  console.log(`macOS DMG：${dmgPath}`);
  console.log(`${dmgName} · ${(stat.size / 1024 / 1024).toFixed(1)} MiB · SHA256 ${hash}`);
} finally {
  await fs.rm(stageDir, { recursive: true, force: true });
}
