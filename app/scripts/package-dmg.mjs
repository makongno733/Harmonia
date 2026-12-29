// macOS 发行包：将已签名的 Harmonia.app 封装为标准 UDZO 压缩 DMG 与保留签名的 ZIP，并生成单平台与全平台统一 SHA-256 清单。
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
const zipName = `Harmonia-${pkg.version}-macos-arm64.zip`;
const zipPath = path.join(outDir, zipName);

await fs.access(appBundle);

async function sha256File(filePath) {
  return crypto.createHash('sha256').update(await fs.readFile(filePath)).digest('hex');
}

const stageDir = await fs.mkdtemp(path.join(os.tmpdir(), `harmonia-dmg-${pkg.version}-`));
try {
  // 1) 生成标准 macOS ARM64 ZIP（使用 ditto 保留符号链接、资源分叉与代码签名）
  await fs.rm(zipPath, { force: true });
  await exec('/usr/bin/ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', appBundle, zipPath], { maxBuffer: 256 * 1024 * 1024 });

  // 2) 生成标准 UDZO 压缩 DMG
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

  // 可选 Apple Developer 签名与公证（配置环境变量后自动启用，未配置则跳过）
  const signId = process.env.APPLE_SIGN_IDENTITY || process.env.CSC_NAME || '';
  if (signId) {
    await exec('/usr/bin/codesign', ['--force', '--timestamp', '--sign', signId, dmgPath]);
    console.log('DMG 已使用 Developer ID 签名：', signId);
  }
  const notaryProfile = process.env.APPLE_NOTARY_PROFILE || '';
  const appleId = process.env.APPLE_ID || '';
  const applePass = process.env.APPLE_APP_SPECIFIC_PASSWORD || '';
  const teamId = process.env.APPLE_TEAM_ID || '';
  if (signId && (notaryProfile || (appleId && applePass && teamId))) {
    const notaryArgs = ['notarytool', 'submit', dmgPath, '--wait'];
    if (notaryProfile) notaryArgs.push('--keychain-profile', notaryProfile);
    else notaryArgs.push('--apple-id', appleId, '--password', applePass, '--team-id', teamId);
    console.log('正在提交 Apple 公证 (notarytool)…');
    await exec('/usr/bin/xcrun', notaryArgs, { maxBuffer: 64 * 1024 * 1024 });
    await exec('/usr/bin/xcrun', ['stapler', 'staple', dmgPath]);
    console.log('Apple 公证与 Stapler 装订完成：', dmgPath);
  } else {
    console.log('提示：未配置 APPLE_SIGN_IDENTITY / APPLE_ID 环境变量，已跳过 Apple 公证（开源本地构建）。');
  }

  const macArtifacts = [dmgPath, zipPath];
  const macLines = [];
  for (const file of macArtifacts) {
    const stat = await fs.stat(file);
    const hash = await sha256File(file);
    const name = path.basename(file);
    macLines.push(`${hash}  ${name}`);
    console.log(`${name} · ${(stat.size / 1024 / 1024).toFixed(1)} MiB · SHA256 ${hash}`);
  }
  const sumFile = path.join(outDir, `SHA256SUMS-macOS-${pkg.version}.txt`);
  await fs.writeFile(sumFile, macLines.join('\n') + '\n', 'utf8');

  // 3) 汇总 dist/v<version>/ 下全部发行产物（macOS + Windows）到统一 SHA256SUMS-v<version>.txt
  const allFiles = (await fs.readdir(outDir))
    .filter((name) => /\.(dmg|zip|exe)$/i.test(name))
    .sort();
  const unifiedLines = [];
  for (const name of allFiles) {
    const hash = await sha256File(path.join(outDir, name));
    unifiedLines.push(`${hash}  ${name}`);
  }
  if (unifiedLines.length) {
    const unifiedPath = path.join(outDir, `SHA256SUMS-v${pkg.version}.txt`);
    await fs.writeFile(unifiedPath, unifiedLines.join('\n') + '\n', 'utf8');
    console.log(`统一校验清单：${unifiedPath}（${unifiedLines.length} 项）`);
  }
  console.log(`macOS DMG：${dmgPath}`);
  console.log(`macOS ZIP：${zipPath}`);
} finally {
  await fs.rm(stageDir, { recursive: true, force: true });
}
