// 音频素材库（主进程）：把导入的音频复制进应用数据目录并登记哈希。
// 工程只保存 assetId；渲染进程通过 museline://audio/<assetId> 按需读取。

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_BYTES = 200 * 1024 * 1024;

function createAudioLibrary(userDataDir) {
  const libraryDir = path.join(userDataDir, 'audio');
  const registryFile = path.join(userDataDir, 'audio-library.json');
  let registry = null;

  const load = async () => {
    if (registry) return registry;
    try {
      registry = JSON.parse(await fs.readFile(registryFile, 'utf8'));
    } catch {
      registry = {};
    }
    return registry;
  };

  const save = async () => {
    await fs.mkdir(userDataDir, { recursive: true });
    await fs.writeFile(registryFile + '.tmp', JSON.stringify(registry, null, 2));
    await fs.rename(registryFile + '.tmp', registryFile);
  };

  const hashOf = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 32);

  const safeName = (name) => String(name || 'audio').replace(/[^\w.\u4e00-\u9fa5-]+/g, '_').slice(-80) || 'audio';

  const store = async ({ name, bytes }) => {
    if (!bytes || !bytes.length) throw new Error('音频数据为空。');
    if (bytes.length > MAX_BYTES) throw new Error('音频文件超过 200 MB。');
    const buffer = Buffer.from(bytes);
    const hash = hashOf(buffer);
    const assetId = hash.slice(0, 16);
    const filename = `${assetId}-${safeName(name)}`;
    await fs.mkdir(libraryDir, { recursive: true });
    const file = path.join(libraryDir, filename);
    await fs.writeFile(file, buffer);
    const current = await load();
    current[assetId] = { assetId, name: name || filename, path: file, hash, bytes: buffer.length, addedAt: Date.now() };
    await save();
    return { assetId, name: current[assetId].name, hash, bytes: buffer.length, path: file };
  };

  const stat = async (assetIds) => {
    const current = await load();
    const available = [];
    const missing = [];
    for (const assetId of assetIds) {
      const entry = current[assetId];
      if (!entry) { missing.push({ assetId, reason: '素材未登记（可能来自其它电脑）' }); continue; }
      try {
        await fs.access(entry.path);
        available.push({ assetId, ...entry });
      } catch {
        missing.push({ assetId, reason: '文件已移动或删除', name: entry.name, path: entry.path });
      }
    }
    return { available, missing };
  };

  // 重新定位：用户重新选一个文件，复制进素材库并更新登记。
  const relocate = async ({ assetId, name, bytes }) => {
    if (!assetId) throw new Error('缺少素材标识。');
    const stored = await store({ name, bytes });
    const current = await load();
    // 保留原 assetId，避免工程里所有引用同时失效
    const previous = current[assetId] || {};
    current[assetId] = { ...stored, assetId, name: previous.name || stored.name, hash: stored.hash, relocatedAt: Date.now() };
    await save();
    return current[assetId];
  };

  const readById = async (assetId) => {
    const current = await load();
    const entry = current[assetId];
    if (!entry) throw new Error('素材未登记。');
    return fs.readFile(entry.path);
  };

  // 资源收集：把工程引用的素材复制到指定目录
  const collect = async ({ directory, assetIds }) => {
    const current = await load();
    await fs.mkdir(directory, { recursive: true });
    const copied = [];
    const missing = [];
    for (const assetId of assetIds) {
      const entry = current[assetId];
      if (!entry) { missing.push({ assetId, reason: '未登记' }); continue; }
      try {
        const target = path.join(directory, path.basename(entry.path));
        await fs.copyFile(entry.path, target);
        copied.push({ assetId, file: target });
      } catch (error) {
        missing.push({ assetId, reason: error.message });
      }
    }
    return { copied, missing };
  };

  const restoreWithId = async ({ assetId, name, bytes }) => {
    const cleanId = String(assetId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    if (!cleanId) throw new Error('无效的素材 ID。');
    if (!bytes || !bytes.length) throw new Error('音频数据为空。');
    if (bytes.length > MAX_BYTES) throw new Error('音频文件超过 200 MB。');
    const buffer = Buffer.from(bytes);
    const hash = hashOf(buffer);
    const filename = `${cleanId}-${safeName(name)}`;
    await fs.mkdir(libraryDir, { recursive: true });
    const file = path.join(libraryDir, filename);
    await fs.writeFile(file, buffer);
    const current = await load();
    current[cleanId] = { assetId: cleanId, name: name || filename, path: file, hash, bytes: buffer.length, addedAt: Date.now(), restoredFromBundle: true };
    await save();
    return current[cleanId];
  };

  return { load, stat, store, relocate, restoreWithId, readById, collect, libraryDir };
}

module.exports = { createAudioLibrary };
