// HARMONIA · 自包含便携工程包 (.harmonia) 读写器
// 标准 ZIP 容器（零外部依赖，仅用 node:zlib），打包 project.json + manifest.json + assets/*，
// 实现跨电脑双击打开零丢录音/零丢采样，同时完全兼容旧版纯 JSON .teamo / .museline。

const fs = require('node:fs/promises');
const path = require('node:path');
const zlib = require('node:zlib');
const { promisify } = require('node:util');

const deflateRaw = promisify(zlib.deflateRaw);
const inflateRaw = promisify(zlib.inflateRaw);

const MAX_BUNDLE_BYTES = 512 * 1024 * 1024;
const MAX_ENTRY_COUNT = 2048;

// 标准 IEEE 802.3 CRC-32 查找表
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function isZipBuffer(buf) {
  return Boolean(buf && buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04);
}

async function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(String(entry.name || '').replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc = crc32(raw);
    const compress = entry.compress !== false && raw.length > 128;
    const body = compress ? await deflateRaw(raw, { level: 6 }) : raw;
    const method = compress ? 8 : 0;

    // Local File Header (30 bytes + name)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(body.length, 18);
    lfh.writeUInt32LE(raw.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);

    localParts.push(lfh, nameBuf, body);

    // Central Directory Header (46 bytes + name)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(body.length, 20);
    cdh.writeUInt32LE(raw.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);

    centralParts.push(cdh, nameBuf);
    offset += 30 + nameBuf.length + body.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

async function readZipEntries(buf) {
  if (!isZipBuffer(buf)) throw new Error('不是有效的 .harmonia 工程包（缺少 ZIP 魔数）。');
  // 从末尾向前查找 End of Central Directory (0x06054b50)
  const minPos = Math.max(0, buf.length - 65557);
  let eocdPos = -1;
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocdPos = i; break; }
  }
  if (eocdPos < 0) throw new Error('损坏的 .harmonia 工程包（缺少中央目录）。');
  const count = buf.readUInt16LE(eocdPos + 10);
  const cdSize = buf.readUInt32LE(eocdPos + 12);
  const cdOffset = buf.readUInt32LE(eocdPos + 16);
  if (count > MAX_ENTRY_COUNT) throw new Error('工程包条目数量超出安全上限。');
  if (cdOffset + cdSize > buf.length) throw new Error('工程包中央目录越界。');

  const out = new Map();
  let pos = cdOffset;
  let totalUncompressed = 0;
  for (let i = 0; i < count; i++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('工程包目录条目损坏。');
    }
    const method = buf.readUInt16LE(pos + 10);
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const lfhOffset = buf.readUInt32LE(pos + 42);
    const name = buf.toString('utf8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    if (!name || name.startsWith('/') || name.includes('..') || name.includes('\\')) {
      throw new Error('工程包包含非法路径条目：' + name);
    }
    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_BUNDLE_BYTES) {
      throw new Error('工程包解压总大小超过 512 MB 安全上限。');
    }

    if (lfhOffset + 30 > buf.length || buf.readUInt32LE(lfhOffset) !== 0x04034b50) {
      throw new Error('工程包局部文件头损坏：' + name);
    }
    const lNameLen = buf.readUInt16LE(lfhOffset + 26);
    const lExtraLen = buf.readUInt16LE(lfhOffset + 28);
    const dataStart = lfhOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > buf.length) throw new Error('工程包数据截断：' + name);
    const slice = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = Buffer.from(slice);
    else if (method === 8) data = await inflateRaw(slice);
    else throw new Error(`不支持的 ZIP 压缩方式（${method}）：${name}`);

    if (crc32(data) !== expectedCrc) throw new Error('工程包条目 CRC 校验失败：' + name);
    out.set(name, data);
  }
  return out;
}

function collectReferencedAudioIds(project) {
  const ids = new Set();
  for (const track of project?.tracks || []) {
    if (track?.vocal?.syncedAssetId) ids.add(String(track.vocal.syncedAssetId));
    for (const clip of track?.clips || []) {
      if (clip?.assetId) ids.add(String(clip.assetId));
      for (const take of clip?.takes || []) {
        if (take?.assetId) ids.add(String(take.assetId));
      }
      for (const region of clip?.compRegions || []) {
        if (region?.assetId) ids.add(String(region.assetId));
      }
    }
  }
  return [...ids];
}

async function packProjectBundle({ project, audioLibrary }) {
  const assetIds = collectReferencedAudioIds(project);
  const manifestAssets = [];
  const entries = [];
  const missing = [];

  const registry = audioLibrary ? await audioLibrary.load() : {};
  for (const assetId of assetIds) {
    const info = registry[assetId];
    if (!info || !info.path) {
      missing.push({ assetId, reason: '素材未登记' });
      continue;
    }
    try {
      const bytes = await fs.readFile(info.path);
      const safeBase = path.basename(info.path).replace(/[^a-zA-Z0-9._\u4e00-\u9fa5-]+/g, '_').slice(-96) || `${assetId}.wav`;
      const entryName = `assets/${assetId}/${safeBase}`;
      const isAlreadyCompressed = /\.(mp3|m4a|flac|ogg|opus|aac)$/i.test(safeBase);
      entries.push({ name: entryName, data: bytes, compress: !isAlreadyCompressed });
      manifestAssets.push({ assetId, name: info.name || safeBase, entry: entryName, bytes: bytes.length });
    } catch (error) {
      missing.push({ assetId, reason: error?.message || '读取失败' });
    }
  }

  const manifest = {
    format: 'harmonia-bundle',
    version: 1,
    createdAt: new Date().toISOString(),
    projectName: project?.name || '未命名作品',
    assets: manifestAssets
  };

  entries.unshift(
    { name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'), compress: true },
    { name: 'project.json', data: Buffer.from(JSON.stringify(project, null, 2), 'utf8'), compress: true }
  );

  const zipBuffer = await createZipBuffer(entries);
  return { zipBuffer, bundledAssets: manifestAssets.length, missing };
}

async function unpackProjectBundle({ buffer, audioLibrary }) {
  const entries = await readZipEntries(buffer);
  const projectBuf = entries.get('project.json');
  if (!projectBuf) throw new Error('.harmonia 工程包缺少 project.json。');
  const project = JSON.parse(projectBuf.toString('utf8'));
  let manifest = null;
  if (entries.has('manifest.json')) {
    try { manifest = JSON.parse(entries.get('manifest.json').toString('utf8')); } catch {}
  }

  let restoredAssets = 0;
  if (audioLibrary && manifest && Array.isArray(manifest.assets)) {
    for (const item of manifest.assets) {
      if (!item?.assetId || !item?.entry) continue;
      const raw = entries.get(item.entry);
      if (!raw) continue;
      await audioLibrary.restoreWithId({ assetId: item.assetId, name: item.name || path.basename(item.entry), bytes: raw });
      restoredAssets += 1;
    }
  }
  return { project, manifest, restoredAssets };
}

module.exports = {
  MAX_BUNDLE_BYTES,
  isZipBuffer,
  createZipBuffer,
  readZipEntries,
  collectReferencedAudioIds,
  packProjectBundle,
  unpackProjectBundle
};
