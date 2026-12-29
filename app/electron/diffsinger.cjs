// DiffSinger 本地渲染服务：主进程里调用 Python helper，输出 WAV。
// 模型与声库都不进 APP 包；路径存在用户设置里，缺失时给出可操作的错误。
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn, spawnSync } = require('node:child_process');
const readline = require('node:readline');
const crypto = require('node:crypto');
const nativeOnnx = require('./diffsinger-native.cjs');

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
const ENV_HOME = process.env.HARMONIA_DIFFSINGER_HOME ? path.resolve(process.env.HARMONIA_DIFFSINGER_HOME) : '';

function extraSearchRoots(userData) {
  const home = os.homedir();
  return [
    ENV_HOME,
    userData && path.join(userData, 'diffsinger'),
    path.join(ROOT, 'installers'),
    path.join(home, 'Music', 'Harmonia 声库'),
    path.join(home, 'Music', 'Kithara 声库'),
    path.join(home, '.harmonia', 'diffsinger'),
    path.join(home, 'Documents', 'Harmonia')
  ].filter(Boolean);
}

function buildPythonCandidates(userData) {
  const roots = extraSearchRoots(userData);
  const rels = process.platform === 'win32'
    ? [['ds-env', 'Scripts', 'python.exe'], ['ds-env', 'bin', 'python'], ['.venv', 'Scripts', 'python.exe']]
    : [['ds-env', 'bin', 'python'], ['ds-env', 'bin', 'python3'], ['.venv', 'bin', 'python'], ['ds-env', 'Scripts', 'python.exe']];
  const out = [];
  for (const root of roots) {
    for (const rel of rels) out.push(path.join(root, ...rel));
  }
  return [...new Set(out)];
}

function buildVoicebankCandidates(userData) {
  const roots = extraSearchRoots(userData);
  const out = [];
  for (const root of roots) {
    out.push(path.join(root, 'Chiaki', 'Chiaki'));
    out.push(path.join(root, 'Chiaki'));
  }
  return [...new Set(out)];
}

const PYTHON_CANDIDATES = buildPythonCandidates('');
const DEFAULT_VENV = PYTHON_CANDIDATES.find((p) => fs.existsSync(p)) || PYTHON_CANDIDATES[0];
const VOICEBANK_CANDIDATES = buildVoicebankCandidates('');
const DEFAULT_VOICEBANK = VOICEBANK_CANDIDATES.find((p) => fs.existsSync(path.join(p, 'files', 'acoustic.onnx'))) || VOICEBANK_CANDIDATES[0];
const bundledHelper = process.resourcesPath && path.join(process.resourcesPath, 'diffsinger', 'diffsinger_render.py');
const HELPER = bundledHelper && fs.existsSync(bundledHelper)
  ? bundledHelper
  : path.join(ROOT, 'tools', 'diffsinger_render.py');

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
function resolvePython(settings, userData = '') {
  const explicit = settings.python || process.env.HARMONIA_DS_PYTHON || process.env.KITHARA_DS_PYTHON;
  if (explicit) return explicit;
  const candidates = buildPythonCandidates(userData);
  const bundled = candidates.find((candidate) => fs.existsSync(candidate));
  if (bundled) return bundled;
  for (const name of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    if (pythonRuns(name)) return name;
  }
  return candidates[0] || DEFAULT_VENV;
}
function resolvePaths(settings, userData = '') {
  const python = resolvePython(settings, userData);
  const vbCandidates = buildVoicebankCandidates(userData);
  const foundVb = vbCandidates.find((p) => fs.existsSync(path.join(p, 'files', 'acoustic.onnx')) || fs.existsSync(path.join(p, 'acoustic.onnx')));
  const voicebank = settings.voicebank || process.env.HARMONIA_DS_VOICEBANK || process.env.KITHARA_DS_VOICEBANK || foundVb || DEFAULT_VOICEBANK;
  return { python, voicebank, helper: HELPER };
}

async function probe(userData) {
  const settings = await readSettings(userData);
  const { python, voicebank, helper } = resolvePaths(settings, userData);
  const nativeCheck = nativeOnnx.isNativeAvailable(voicebank);
  if (nativeCheck.available) {
    return {
      available: true,
      engineMode: 'native-onnx',
      problems: [],
      python,
      voicebank,
      helper,
      languages: ['ja', 'zh', 'en', 'fr']
    };
  }
  const problems = [];
  if (!fs.existsSync(helper)) problems.push('缺少渲染脚本 tools/diffsinger_render.py');
  if (!pythonRuns(python)) problems.push('缺少 Python 运行时（也可直接放入完整 DiffSinger 声库目录以启用内置免 Python ONNX 引擎，或点「选 Python」/设置 HARMONIA_DS_PYTHON）');
  else if (!pythonHasDependencies(python)) problems.push('当前 Python 缺少 numpy 或 onnxruntime，请点击「选 Python」指向已安装依赖的虚拟环境。');
  if (!nativeOnnx.discoverVoicebankFiles(voicebank) && !fs.existsSync(path.join(voicebank, 'files', 'acoustic.onnx')) && !fs.existsSync(path.join(voicebank, 'acoustic.onnx'))) {
    problems.push('缺少 DiffSinger 声库模型（acoustic.onnx / vocoder.onnx），请点击「选声库」指定目录');
  }
  return {
    available: problems.length === 0,
    engineMode: 'python',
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
    engine: 'diffsinger-chiaki-8',
    voicebank: voicebankFingerprint(voicebank),
    language: spec.language || 'ja',
    notes: (spec.notes || []).map((note) => [
      note.lyric, note.pitch, Math.round(Number(note.duration) * 1000),
      Number(note.open ?? 1), Number(note.breath ?? 0), Number(note.pit ?? 0), Number(note.vib ?? 1), Number(note.velocity ?? 0.8), note.phonemes ?? [], note.pitCurve ?? [], note.vibCurve ?? []
    ]),
    steps: spec.steps ?? 6,
    expression: [
      bounded('portamento', 0.5), bounded('vibrato', 2), bounded('vibratoRate', 12),
      Boolean(spec.expression?.autoScoop), Number(spec.expression?.scoopSemis || 0),
      Number(spec.expression?.overshoot || 0), Number(spec.expression?.fallSemis || 0),
      Number(spec.expression?.tensionBoost || 0)
    ]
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

// 常驻 DiffSinger 守护进程（ONNX 模型常驻内存，彻底告别每句冷启动，提速 5–10 倍）
let daemonState = null;
let daemonReqSeq = 0;

function stopDaemon() {
  if (!daemonState) return;
  const old = daemonState;
  daemonState = null;
  try { old.proc.kill(); } catch {}
  for (const [, pending] of old.pending) {
    clearTimeout(pending.timer);
    pending.reject(new Error('DiffSinger 渲染服务已停止'));
  }
  old.pending.clear();
}

function getDaemon(python, helper) {
  if (daemonState && daemonState.python === python && daemonState.helper === helper && !daemonState.proc.killed && daemonState.proc.exitCode === null) {
    return daemonState;
  }
  stopDaemon();
  const proc = spawn(python, [helper, '--daemon'], {
    windowsHide: true,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }
  });
  const pending = new Map();
  let lastStderr = '';
  proc.stderr.on('data', (chunk) => { lastStderr = (lastStderr + String(chunk)).slice(-500); });
  proc.stdin.on('error', () => {});
  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    const job = pending.get(msg.id);
    if (!job) return;
    pending.delete(msg.id);
    clearTimeout(job.timer);
    if (msg.ok) job.resolve(msg);
    else job.reject(new Error('DiffSinger 渲染失败：' + (msg.error || '未知错误')));
  });
  const failAll = (reason) => {
    for (const [, job] of pending) {
      clearTimeout(job.timer);
      job.reject(new Error('DiffSinger 渲染进程退出：' + reason));
    }
    pending.clear();
    if (daemonState?.proc === proc) daemonState = null;
  };
  proc.on('error', (err) => failAll(err.message));
  proc.on('exit', (code) => failAll(lastStderr.trim() || `exit ${code}`));
  daemonState = { proc, python, helper, pending };
  return daemonState;
}

function requestDaemonOnce(python, helper, voicebank, spec, outFile, timeoutMs) {
  const daemon = getDaemon(python, helper);
  const id = ++daemonReqSeq;
  return new Promise((res, rej) => {
    const timer = setTimeout(() => {
      daemon.pending.delete(id);
      stopDaemon();
      rej(new Error('DiffSinger 渲染超时，已重置渲染服务'));
    }, timeoutMs);
    daemon.pending.set(id, { resolve: res, reject: rej, timer });
    try {
      daemon.proc.stdin.write(JSON.stringify({ id, voicebank, spec, out: outFile }) + '\n', (writeErr) => {
        if (writeErr) {
          daemon.pending.delete(id);
          clearTimeout(timer);
          stopDaemon();
          rej(new Error('DiffSinger 通道写入中断：' + writeErr.message));
        }
      });
    } catch (writeErr) {
      daemon.pending.delete(id);
      clearTimeout(timer);
      stopDaemon();
      rej(new Error('DiffSinger 通道写入失败：' + writeErr.message));
    }
  });
}

function isValidWavBuffer(bytes) {
  return Boolean(bytes && bytes.length > 44 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46);
}

async function render({ userData, spec, timeoutMs = 180000 }) {
  const info = await probe(userData);
  if (!info.available) {
    throw new Error('DiffSinger 不可用：' + info.problems.join('；'));
  }
  const key = cacheKey(info.voicebank, spec);
  const hit = cache.get(key);
  if (hit && isValidWavBuffer(hit)) {
    cache.delete(key); cache.set(key, hit);
    return { bytes: hit, cached: true, source: 'memory', key, log: '', stats: cacheStats() };
  }
  const disk = readDiskCache(userData, key);
  if (disk && isValidWavBuffer(disk)) {
    remember(key, disk);
    return { bytes: disk, cached: true, source: 'disk', key, log: '', stats: cacheStats() };
  }
  // 优先走内置免 Python 原生 ONNX Runtime 推理（提速且零环境依赖）；失败时安全回退 Python 守护进程
  if (info.engineMode === 'native-onnx') {
    try {
      const nativeRes = await nativeOnnx.renderNative({ voicebank: info.voicebank, spec });
      if (isValidWavBuffer(nativeRes.bytes)) {
        remember(key, nativeRes.bytes);
        writeDiskCache(userData, key, nativeRes.bytes);
        return {
          bytes: nativeRes.bytes,
          cached: false,
          source: 'native-onnx',
          key,
          log: JSON.stringify({ engine: 'native-onnx', seconds: nativeRes.seconds, peak: nativeRes.peak }),
          stats: cacheStats()
        };
      }
    } catch (nativeErr) {
      if (!pythonRuns(info.python) || !fs.existsSync(info.helper)) {
        throw new Error('原生 ONNX DiffSinger 渲染失败：' + (nativeErr?.message || nativeErr));
      }
    }
  }
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'kithara-ds-'));
  const outFile = path.join(dir, 'out.wav');
  try {
    let result;
    try {
      result = await requestDaemonOnce(info.python, info.helper, info.voicebank, spec, outFile, timeoutMs);
    } catch (firstErr) {
      // 守护进程偶发退出/超时/管道断开时自动冷重启并重试一次（绝不因单次异常卡死）
      const retriable = /退出|超时|通道|pipe|EPIPE/i.test(firstErr?.message || '');
      if (!retriable) throw firstErr;
      stopDaemon();
      result = await requestDaemonOnce(info.python, info.helper, info.voicebank, spec, outFile, timeoutMs);
    }
    const bytes = await fsp.readFile(outFile);
    if (!isValidWavBuffer(bytes)) throw new Error('DiffSinger 返回的音频数据不完整');
    remember(key, bytes);
    writeDiskCache(userData, key, bytes);
    return { bytes, cached: false, source: 'render', key, dir, log: JSON.stringify(result), stats: cacheStats() };
  } finally {
    fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

function setCacheDir(dir) { cacheDirOverride = dir || null; }

process.on('exit', stopDaemon);

module.exports = { probe, render, stopDaemon, cacheStats, cacheKey, setCacheDir, cacheDir, readSettings, writeSettings, resolvePaths, pythonRuns, pythonHasDependencies, HELPER, DEFAULT_VOICEBANK, DEFAULT_VENV };
