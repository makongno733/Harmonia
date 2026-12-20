// DiffSinger 本地渲染服务：主进程里调用 Python helper，输出 WAV。
// 模型与声库都不进 APP 包；路径存在用户设置里，缺失时给出可操作的错误。
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');

function findWorkspaceRoot() {
  // Development starts inside app/. A packaged build lives several levels down in dist/.
  // Start from the module path so Finder launches do not depend on the working directory.
  let dir = path.resolve(__dirname, '..');
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'tools', 'diffsinger_render.py')) &&
        fs.existsSync(path.join(dir, 'app', 'package.json'))) return dir;
    dir = path.dirname(dir);
  }
  return path.resolve(__dirname, '..', '..');
}

const ROOT = findWorkspaceRoot();
// 虚拟环境在 macOS/Linux 是 bin/python，在 Windows 是 Scripts\python.exe。
const PYTHON_CANDIDATES = process.platform === 'win32'
  ? [path.join(ROOT, 'installers', 'ds-env', 'Scripts', 'python.exe'), path.join(ROOT, 'installers', 'ds-env', 'bin', 'python')]
  : [path.join(ROOT, 'installers', 'ds-env', 'bin', 'python'), path.join(ROOT, 'installers', 'ds-env', 'Scripts', 'python.exe')];
const DEFAULT_VENV = PYTHON_CANDIDATES[0];
const DEFAULT_VOICEBANK = path.join(ROOT, 'installers', 'Chiaki', 'Chiaki');
const bundledHelper = process.resourcesPath && path.join(process.resourcesPath, 'diffsinger', 'diffsinger_render.py');
const HELPER = bundledHelper && fs.existsSync(bundledHelper) ? bundledHelper : path.join(ROOT, 'tools', 'diffsinger_render.py');

function settingsFile(userData, name = 'diffsinger.json') {
  return path.join(userData, name);
}

async function readSettings(userData) {
  try {
    return JSON.parse(await fsp.readFile(settingsFile(userData), 'utf8'));
  } catch {
    return {};
  }
}

async function writeSettings(userData, patch) {
  const current = await readSettings(userData);
  const next = { ...current, ...patch };
  await fsp.mkdir(userData, { recursive: true });
  const file = settingsFile(userData);
  await fsp.writeFile(file + '.tmp', JSON.stringify(next, null, 2));
  await fsp.rename(file + '.tmp', file);
  return next;
}

function pythonRuns(command) {
  if (!command) return false;
  // 绝对路径直接看文件；不带路径的 'python' 之类按 PATH 命令试运行 --version。
  if (path.isAbsolute(command) || command.includes('/') || command.includes('\\')) return fs.existsSync(command);
  const probe = spawnSync(command, ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true });
  return !probe.error && probe.status === 0;
}
function pythonHasDependencies(command) {
  if (!pythonRuns(command)) return false;
  const probe = spawnSync(command, ['-c', 'import numpy, onnxruntime'], {
    encoding: 'utf8', timeout: 20000, windowsHide: true,
    env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
  });
  return !probe.error && probe.status === 0;
}
function resolvePython(settings) {
  const explicit = settings.python || process.env.KITHARA_DS_PYTHON;
  if (explicit) return explicit;
  const bundled = PYTHON_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  if (bundled) return bundled;
  for (const name of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    if (pythonRuns(name)) return name;
  }
  return DEFAULT_VENV;
}
function resolvePaths(settings) {
  const python = resolvePython(settings);
  const voicebank = settings.voicebank || process.env.KITHARA_DS_VOICEBANK || DEFAULT_VOICEBANK;
  return { python, voicebank, helper: HELPER };
}

async function probe(userData) {
  const settings = await readSettings(userData);
  const { python, voicebank, helper } = resolvePaths(settings);
  const problems = [];
  if (!fs.existsSync(helper)) problems.push('缺少渲染脚本 tools/diffsinger_render.py');
  if (!pythonRuns(python)) problems.push(process.platform === 'win32' ? '缺少 Python 运行时（installers\\ds-env\\Scripts\\python.exe，或设置 KITHARA_DS_PYTHON）' : '缺少 Python 运行时（installers/ds-env/bin/python，或设置 KITHARA_DS_PYTHON）');
  else if (!pythonHasDependencies(python)) problems.push('这个 Python 环境缺少 numpy 或 onnxruntime，请在其中安装后再试。');
  if (!fs.existsSync(path.join(voicebank, 'files', 'acoustic.onnx'))) problems.push('缺少声库模型（Chiaki files/acoustic.onnx）');
  return {
    available: problems.length === 0,
    problems,
    python,
    voicebank,
    helper,
    languages: ['ja', 'zh', 'en', 'fr']
  };
}

const CACHE_LIMIT = 48;
const cache = new Map(); // 内存 LRU：key -> Buffer
const DISK_LIMIT_BYTES = 400 * 1024 * 1024;
let cacheDirOverride = null;

function cacheDir(userData) {
  return cacheDirOverride || path.join(userData, 'diffsinger-cache');
}

function readDiskCache(userData, key) {
  try {
    const file = path.join(cacheDir(userData), key + '.wav');
    const bytes = fs.readFileSync(file);
    const now = new Date();
    try { fs.utimesSync(file, now, now); } catch {}
    return bytes;
  } catch {
    return null;
  }
}

function writeDiskCache(userData, key, bytes) {
  try {
    const dir = cacheDir(userData);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, key + '.wav');
    fs.writeFileSync(file + '.tmp', bytes);
    fs.renameSync(file + '.tmp', file);
    pruneDiskCache(dir);
  } catch {}
}

function pruneDiskCache(dir) {
  try {
    const files = fs.readdirSync(dir).filter((name) => name.endsWith('.wav'));
    let total = 0;
    const stats = files.map((name) => {
      const file = path.join(dir, name);
      const stat = fs.statSync(file);
      total += stat.size;
      return { file, size: stat.size, mtime: stat.mtimeMs };
    });
    if (total <= DISK_LIMIT_BYTES) return;
    stats.sort((a, b) => a.mtime - b.mtime);
    for (const item of stats) {
      if (total <= DISK_LIMIT_BYTES) break;
      try { fs.unlinkSync(item.file); total -= item.size; } catch {}
    }
  } catch {}
}

function voicebankFingerprint(voicebank) {
  try {
    const stat = fs.statSync(path.join(voicebank, 'files', 'acoustic.onnx'));
    return `${voicebank}:${stat.size}:${Math.round(stat.mtimeMs)}`;
  } catch {
    return `${voicebank}:unknown`;
  }
}

function cacheKey(voicebank, spec) {
  const bounded = (key, max) => {
    const value = Number(spec.expression?.[key]);
    return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;
  };
  const payload = JSON.stringify({
    engine: 'diffsinger-chiaki-4',
    voicebank: voicebankFingerprint(voicebank),
    language: spec.language || 'ja',
    notes: (spec.notes || []).map((note) => [
      note.lyric, note.pitch, Math.round(Number(note.duration) * 1000),
      // 逐音符表情参与缓存键：改了任何一个都必须重新推理
      Number(note.open ?? 1), Number(note.breath ?? 0), Number(note.pit ?? 0), Number(note.vib ?? 1), Number(note.velocity ?? 0.8), note.phonemes ?? [], note.pitCurve ?? [], note.vibCurve ?? []
    ]),
    steps: spec.steps ?? 8,
    expression: [bounded('portamento', 0.5), bounded('vibrato', 2), bounded('vibratoRate', 12)]
  });
  return crypto.createHash('sha1').update(payload).digest('hex');
}

function remember(key, buffer) {
  cache.set(key, buffer);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
}

function cacheStats() {
  const bytes = [...cache.values()].reduce((sum, buffer) => sum + buffer.length, 0);
  return { entries: cache.size, bytes };
}

function render({ userData, spec, timeoutMs = 240000 }) {
  return new Promise(async (resolve, reject) => {
    const info = await probe(userData);
    if (!info.available) {
      reject(new Error('DiffSinger 不可用：' + info.problems.join('；')));
      return;
    }
    const key = cacheKey(info.voicebank, spec);
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key); cache.set(key, hit); // LRU 命中移到末尾
      resolve({ bytes: hit, cached: true, source: 'memory', key, log: '', stats: cacheStats() });
      return;
    }
    const disk = readDiskCache(userData, key);
    if (disk) {
      remember(key, disk);
      resolve({ bytes: disk, cached: true, source: 'disk', key, log: '', stats: cacheStats() });
      return;
    }
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'kithara-ds-'));
    const specFile = path.join(dir, 'spec.json');
    const outFile = path.join(dir, 'out.wav');
    await fsp.writeFile(specFile, JSON.stringify(spec));
    const child = execFile(info.python, [info.helper, '--voicebank', info.voicebank, '--spec', specFile, '--out', outFile], { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024, windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }, async (error, stdout, stderr) => {
      if (error) {
        reject(new Error('DiffSinger 渲染失败：' + String(stderr || error.message).trim().slice(0, 400)));
        return;
      }
      try {
        const bytes = await fsp.readFile(outFile);
        remember(key, bytes);
        writeDiskCache(userData, key, bytes);
        resolve({ bytes, cached: false, source: 'render', key, dir, log: String(stdout || '').trim(), stats: cacheStats() });
      } catch (readError) {
        reject(new Error('DiffSinger 没有产出音频：' + readError.message));
      }
    });
    child.__kithara = { dir };
  });
}

function setCacheDir(dir) { cacheDirOverride = dir || null; }

module.exports = { probe, render, cacheStats, cacheKey, setCacheDir, cacheDir, readSettings, writeSettings, resolvePaths, pythonRuns, pythonHasDependencies, HELPER, DEFAULT_VOICEBANK, DEFAULT_VENV };
