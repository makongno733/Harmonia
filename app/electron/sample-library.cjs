// 采样素材库（主进程）：登记用户选择的采样文件夹，按需索引与读取。
// 原则：只读用户选定的目录，不移动不改写；不一次性解码整个文件夹。

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const AUDIO_EXT = new Set(['.wav', '.aif', '.aiff', '.mp3', '.m4a', '.flac', '.ogg']);
const MAX_FILES = 5000;
const MAX_DEPTH = 6;

function createSampleLibrary(userDataDir) {
  const registryFile = path.join(userDataDir, 'sample-folders.json');
  let state = null;

  const load = async () => {
    if (state) return state;
    try {
      state = JSON.parse(await fs.readFile(registryFile, 'utf8'));
    } catch {
      state = { folders: [], recent: [] };
    }
    return state;
  };

  const save = async () => {
    await fs.mkdir(userDataDir, { recursive: true });
    await fs.writeFile(registryFile + '.tmp', JSON.stringify(state, null, 2));
    await fs.rename(registryFile + '.tmp', registryFile);
  };

  const folderId = (dir) => crypto.createHash('sha1').update(dir).digest('hex').slice(0, 12);

  // 文件 id 由“文件夹 id + 相对路径 + 大小”决定：
  // 不同文件夹里同名同大小的文件不会再撞成同一个 id。
  const fileId = (folderKey, relative, size) =>
    crypto.createHash('sha1').update(`${folderKey}|${relative}|${size}`).digest('hex').slice(0, 16);
  // 旧版本只用了 relative+size，保留它用于兼容旧工程
  const legacyFileId = (relative, size) =>
    crypto.createHash('sha1').update(`${relative}:${size}`).digest('hex').slice(0, 16);

  const scan = async (root) => {
    const files = [];
    let truncated = false;
    const walk = async (dir, prefix, depth) => {
      if (files.length >= MAX_FILES) { truncated = true; return; }
      let entries;
      try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        if (files.length >= MAX_FILES) { truncated = true; return; }
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          if (depth < MAX_DEPTH) await walk(path.join(dir, entry.name), relative, depth + 1);
          continue;
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (!AUDIO_EXT.has(ext)) continue;
        let size = 0;
        try { size = (await fs.stat(path.join(dir, entry.name))).size; } catch { continue; }
        files.push({
          id: fileId(folderId(root), relative, size),
          legacyId: legacyFileId(relative, size),
          name: entry.name.replace(/\.[^.]+$/, ''),
          file: entry.name,
          relative,
          path: path.join(dir, entry.name),
          ext,
          bytes: size
        });
      }
    };
    await walk(root, '', 0);
    return { files, truncated };
  };

  const refresh = async (id) => {
    const current = await load();
    const folder = current.folders.find((item) => item.id === id);
    if (!folder) throw new Error('采样文件夹未登记。');
    const { files, truncated } = await scan(folder.path);
    folder.files = files;
    folder.truncated = truncated;
    folder.scannedAt = Date.now();
    await save();
    return folder;
  };

  const addFolder = async (dir) => {
    const current = await load();
    const id = folderId(dir);
    let folder = current.folders.find((item) => item.id === id);
    if (!folder) {
      folder = { id, path: dir, name: path.basename(dir) };
      current.folders.push(folder);
    }
    current.recent = [id, ...current.recent.filter((item) => item !== id)].slice(0, 8);
    await save();
    await refresh(id);
    const { files, truncated, files: all, ...rest } = folder;
    return { ...rest, count: all.length, truncated };
  };

  const folders = async () => {
    const current = await load();
    return {
      folders: current.folders.map(({ files, ...folder }) => ({ ...folder, count: files?.length || 0 })),
      recent: current.recent
    };
  };

  const list = async ({ folderId: id, query = '', limit = 400 } = {}) => {
    const current = await load();
    const folder = id ? current.folders.find((item) => item.id === id) : current.folders[0];
    if (!folder) return { files: [], truncated: false, folder: null };
    if (!folder.files) await refresh(folder.id);
    const text = String(query || '').trim().toLowerCase();
    const files = (folder.files || [])
      .filter((file) => !text || file.name.toLowerCase().includes(text) || file.relative.toLowerCase().includes(text))
      .slice(0, limit)
      .map(({ path: _p, ...file }) => file);
    return { files, truncated: Boolean(folder.truncated), folder: { id: folder.id, name: folder.name, count: folder.files?.length || 0 } };
  };

  const findFile = async (fileKey) => {
    const current = await load();
    // 先按新 id 精确匹配；找不到再退回旧 id（同一文件只会在一个文件夹里匹配到）
    for (const folder of current.folders) {
      if (!folder.files) continue;
      const hit = folder.files.find((file) => file.id === fileKey);
      if (hit) return hit;
    }
    for (const folder of current.folders) {
      if (!folder.files) continue;
      const hit = folder.files.find((file) => file.legacyId === fileKey);
      if (hit) return hit;
    }
    return null;
  };

  const readFile = async (fileKey) => {
    const file = await findFile(fileKey);
    if (!file) throw new Error('采样未登记或已移动。');
    await fs.access(file.path);
    return fs.readFile(file.path);
  };

  const stat = async (keys) => {
    const available = [];
    const missing = [];
    for (const key of keys || []) {
      try {
        const file = await findFile(key);
        if (!file) { missing.push({ id: key, reason: '未在已登记的采样文件夹里找到' }); continue; }
        await fs.access(file.path);
        available.push({ id: key, name: file.name, relative: file.relative, bytes: file.bytes });
      } catch {
        missing.push({ id: key, reason: '文件已移动或删除' });
      }
    }
    return { available, missing };
  };

  // 重新定位：将用户重新选定的采样保存到应用私有 relocated-samples 目录，绝不改写用户只读采样文件夹；
  // 保持原文件 id 不变（并兼容 legacyId 匹配），确保已有工程对采样 id 的引用不断链。
  const relocate = async ({ id, bytes }) => {
    const current = await load();
    for (const folder of current.folders) {
      if (!folder.files) continue;
      const index = folder.files.findIndex((file) => file.id === id || file.legacyId === id);
      if (index < 0) continue;
      const previous = folder.files[index];
      const relative = previous.relative;
      const buf = Buffer.from(bytes);
      const safeExt = AUDIO_EXT.has((previous.ext || '').toLowerCase()) ? previous.ext.toLowerCase() : '.wav';
      const targetDir = path.join(userDataDir, 'relocated-samples', folder.id);
      await fs.mkdir(targetDir, { recursive: true });
      const target = path.join(targetDir, `${previous.id}${safeExt}`);
      await fs.writeFile(target, buf);
      const size = buf.length;
      folder.files[index] = {
        ...previous,
        path: target,
        bytes: size,
        id: previous.id,
        legacyId: previous.legacyId || previous.id,
        contentId: fileId(folder.id, relative, size),
        relocated: true
      };
      await save();
      return { id: folder.files[index].id, name: previous.name, relative };
    }
    throw new Error('这个采样不在任何已登记的文件夹里，无法重定位。');
  };

  // 收集工程实际引用的采样
  const collect = async ({ directory, keys }) => {
    await fs.mkdir(directory, { recursive: true });
    const copied = [];
    const missing = [];
    for (const key of keys || []) {
      const file = await findFile(key);
      if (!file) { missing.push({ id: key, reason: '未登记' }); continue; }
      try {
        const target = path.join(directory, path.basename(file.path));
        await fs.copyFile(file.path, target);
        copied.push({ id: key, file: target });
      } catch (error) {
        missing.push({ id: key, reason: error.message });
      }
    }
    return { copied, missing };
  };

  return { addFolder, folders, list, refresh, readFile, stat, relocate, collect, findFile };
}

module.exports = { createSampleLibrary };
