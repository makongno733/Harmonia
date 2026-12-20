// 用户自装音色库：登记用户导入的 SF2 文件，复制进应用数据目录并记录许可提示。
// SFZ 只登记文件、不做引擎支持（当前播放器不能解析 SFZ），由界面明确告知。

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 512 * 1024 * 1024;

function createFontLibrary(userDataDir) {
  const dir = path.join(userDataDir, 'fonts');
  const registryFile = path.join(userDataDir, 'fonts.json');
  let registry = null;

  const load = async () => {
    if (registry) return registry;
    try { registry = JSON.parse(await fs.readFile(registryFile, 'utf8')); } catch { registry = {}; }
    return registry;
  };
  const save = async () => {
    await fs.mkdir(userDataDir, { recursive: true });
    await fs.writeFile(registryFile + '.tmp', JSON.stringify(registry, null, 2));
    await fs.rename(registryFile + '.tmp', registryFile);
  };

  const importFile = async ({ name, bytes }) => {
    if (!bytes?.length) throw new Error('音色库文件为空。');
    if (bytes.length > MAX_BYTES) throw new Error('音色库超过 512 MB。');
    const ext = path.extname(String(name || '')).toLowerCase();
    if (!['.sf2', '.sf3', '.sfz'].includes(ext)) throw new Error('只支持 .sf2（以及登记 .sfz 供以后使用）。');
    const buffer = Buffer.from(bytes);
    const hash = crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16);
    const safe = String(name || 'font.sf2').replace(/[^\w.\u4e00-\u9fa5-]+/g, '_').slice(-60);
    await fs.mkdir(dir, { recursive: true });
    const file = path.join(dir, `${hash}-${safe}`);
    await fs.writeFile(file, buffer);
    const current = await load();
    current[hash] = {
      id: hash,
      name: String(name || safe),
      path: file,
      bytes: buffer.length,
      ext,
      playable: ext === '.sf2',
      addedAt: Date.now(),
      licenseNote: '用户自行提供的音色库，许可由用户负责；应用不再分发。'
    };
    await save();
    return current[hash];
  };

  const list = async () => {
    const current = await load();
    const fonts = [];
    const missing = [];
    for (const font of Object.values(current)) {
      try { await fs.access(font.path); fonts.push(font); } catch { missing.push({ id: font.id, name: font.name, reason: '文件已移动或删除' }); }
    }
    return { fonts: fonts.sort((a, b) => a.name.localeCompare(b.name)), missing };
  };

  const read = async (id) => {
    const current = await load();
    const font = current[id];
    if (!font) throw new Error('音色库未登记。');
    return fs.readFile(font.path);
  };

  const remove = async (id) => {
    const current = await load();
    const font = current[id];
    if (!font) return { removed: false };
    delete current[id];
    await save();
    try { await fs.unlink(font.path); } catch {}
    return { removed: true };
  };

  return { importFile, list, read, remove };
}

module.exports = { createFontLibrary };
