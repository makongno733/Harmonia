// 声库库：扫描若干根目录，找出可直接加载的 UTAU 声库（含 oto.ini 的文件夹）。
// 只做索引与计数，不复制、不改动声库文件；采样仍旧通过 museline://voicebank/ 按需读取。
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { decodeOtoBytes, parseOto } = require('./voicebank-parse.cjs');

const MAX_DEPTH = 3;
const MAX_BANKS = 60;
const LICENSE_NAMES = ['LICENSE.txt', 'LICENSE', 'LICENSE.md', 'license.txt', 'License.txt', 'readme.txt', 'README.txt', 'README.md', '使用規約.txt', '利用規約.txt', '規約.txt'];

async function safeStat(target) {
  try { return await fsp.stat(target); } catch { return null; }
}

// 声库目录常是 voice/、C3/、MATTEO_1.7/ 这种层级，往上找两代看有没有许可与来源说明，
// 找到就用那一代的文件夹名当显示名，用户一眼能对上下载来源。
async function describe(item) {
  let dir = item.path;
  let name = path.basename(dir);
  let license = '';
  for (let level = 0; level < 3; level += 1) {
    const found = await findLicense(dir);
    if (found) { license = found; name = path.basename(dir); break; }
    const parent = path.dirname(dir);
    if (!parent || parent === dir) break;
    dir = parent;
    name = path.basename(dir) || name;
  }
  return { name, license, dir };
}

// 找一个目录里最像“许可/规约”的文本文件，只返回文件名（内容留给用户自己看）。
async function findLicense(dir) {
  for (const name of LICENSE_NAMES) {
    const info = await safeStat(path.join(dir, name));
    if (info && info.isFile() && info.size > 32) return name;
  }
  return '';
}

async function countAliases(otoPath) {
  try {
    const bytes = await fsp.readFile(otoPath);
    if (!bytes.length) return 0;
    return parseOto(decodeOtoBytes(bytes)).length;
  } catch { return 0; }
}

async function walk(dir, depth, found) {
  if (found.length >= MAX_BANKS) return;
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
  const hasDsConfig = entries.some((entry) => entry.isFile() && entry.name.toLowerCase() === 'dsconfig.yaml');
  if (hasDsConfig) {
    found.push({ name: path.basename(dir), path: dir, oto: path.join(dir, 'dsconfig.yaml'), aliases: 1000, engine: 'diffsinger' });
    return;
  }
  const hasOto = entries.some((entry) => entry.isFile() && entry.name.toLowerCase() === 'oto.ini');
  if (hasOto) {
    const otoPath = path.join(dir, 'oto.ini');
    const aliases = await countAliases(otoPath);
    // 作者目录里常有一个 0 字节的占位 oto.ini（真正的配置在下一层），计数为 0 的直接跳过。
    if (aliases > 0) {
      found.push({ name: dir.split(path.sep).filter(Boolean).slice(-2).join(' / ') || path.basename(dir), path: dir, oto: otoPath, aliases, engine: 'utau' });
      return;
    }
  }
  if (depth <= 0) return;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    await walk(path.join(dir, entry.name), depth - 1, found);
  }
}

// roots：要扫描的根目录（去重、只保留存在的）。
// 命名规则：声库在根目录下面几层时，用最上层那个文件夹名（下载下来解压得到的那个名字），
// 用户一眼能对上来源；根目录本身就是声库时用它自己的名字。
async function listVoicebanks(roots = []) {
  const seen = new Set();
  const banks = [];
  for (const root of roots) {
    if (!root || seen.has(root)) continue;
    seen.add(root);
    const info = await safeStat(root);
    if (!info || !info.isDirectory()) continue;
    const found = [];
    await walk(root, MAX_DEPTH, found);
    for (const item of found) {
      const described = await describe(item);
      const relative = path.relative(root, item.path);
      const group = relative ? relative.split(path.sep)[0] : '';
      banks.push({
        name: group || path.basename(item.path),
        folder: path.basename(item.path),
        path: item.path,
        aliases: item.aliases,
        engine: item.engine || 'utau',
        license: described.license,
        root
      });
    }
  }
  banks.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN') || b.aliases - a.aliases);
  return banks;
}

module.exports = { listVoicebanks, LICENSE_NAMES };
