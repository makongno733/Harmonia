// SFZ 导入：解析文本、按区域复制引用到的 wav、登记成可播放的采样乐器。
// 只支持单层 <region> 的子集（见 src/sfz.mjs）；遇到多组/循环等复杂特性会明确报错。

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

function createSfzLibrary(userDataDir) {
  const root = path.join(userDataDir, 'sfz');
  const registryFile = path.join(userDataDir, 'sfz.json');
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

  /**
   * @param {{ filePath: string, text: string }} input
   * @returns 采样乐器描述（pads 直接给采样引擎用）
   */
  const importSfz = async ({ text, filePath }) => {
    const { parseSfz, sfzToSampler } = await import('../src/sfz.mjs');
    const regions = parseSfz(text);
    if (!regions.length) throw new Error('这个 SFZ 里没有可用的 <region>（当前只支持单层区域）。');
    const baseDir = path.dirname(filePath);
    const id = crypto.createHash('sha1').update(filePath + text).digest('hex').slice(0, 12);
    const targetDir = path.join(root, id);
    await fs.mkdir(targetDir, { recursive: true });

    const pads = [];
    const copied = new Map();
    for (const region of regions) {
      const relative = String(region.sample).replace(/\\/g, '/');
      if (path.isAbsolute(relative) || relative.includes('..')) throw new Error('SFZ 里的采样路径不安全：' + relative);
      const source = path.join(baseDir, relative);
      let key = copied.get(relative);
      if (!key) {
        const bytes = await fs.readFile(source);
        const safeName = relative.replace(/[^\w.\-\u4e00-\u9fa5/]+/g, '_');
        const destination = path.join(targetDir, safeName);
        await fs.mkdir(path.dirname(destination), { recursive: true });
        await fs.writeFile(destination, bytes);
        key = crypto.createHash('sha1').update(relative + bytes.length).digest('hex').slice(0, 16);
        copied.set(relative, key);
      }
      pads.push({
        id: `sfz-${pads.length}`,
        sampleId: key,
        name: path.basename(relative).replace(/\.[^.]+$/, ''),
        note: region.lokey,
        keyHigh: region.hikey,
        rootKey: region.rootKey,
        tune: region.tune,
        volume: Math.max(0, Math.min(1, region.gain)),
        pan: region.pan,
        start: 0,
        end: 0,
        fadeIn: 0.003,
        fadeOut: 0.01,
        choke: null
      });
    }

    const current = await load();
    current[id] = {
      id,
      name: path.basename(filePath),
      dir: targetDir,
      samples: Object.fromEntries(copied),
      regions: pads.map((pad) => ({ note: pad.note, keyHigh: pad.keyHigh, rootKey: pad.rootKey, sampleId: pad.sampleId })),
      addedAt: Date.now()
    };
    await save();
    return { id, name: path.basename(filePath), pads };
  };

  const readSample = async (key) => {
    const current = await load();
    for (const entry of Object.values(current)) {
      for (const [relative, sampleKey] of Object.entries(entry.samples)) {
        if (sampleKey !== key) continue;
        const file = path.join(entry.dir, relative.replace(/[^\w.\-\u4e00-\u9fa5/]+/g, '_'));
        return fs.readFile(file);
      }
    }
    throw new Error('SFZ 采样未登记。');
  };

  return { importSfz, readSample };
}

module.exports = { createSfzLibrary };
