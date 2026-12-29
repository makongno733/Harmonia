// HARMONIA · 第三方插件与外部声库宿主桥接（macOS Audio Unit / VST3 / VOCALOID5 & 6）
// 仅使用官方公开系统接口（CoreAudio / AVFoundation Audio Unit Host & VOCALOID .vpr 容器），
// 绝不绕过任何厂商授权机制。

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFile } = require('node:child_process');

const KNOWN_VOCALOID_VOICES = {
  BL8CEAM5N4XN3LFK: { displayName: '洛天依 · 婉', styleTag: '温婉清甜 · V5 中文', language: 'zh', langID: 4, accent: '#66ccff' },
  BD79E492NWWK3DDF: { displayName: '洛天依 · 凝', styleTag: '清亮张力 · V5 中文', language: 'zh', langID: 4, accent: '#4ea8ff' },
  BP8CDDH5M7XN2PED: { displayName: '洛天依 · 萌', styleTag: '元气甜萌 · V5 中文', language: 'zh', langID: 4, accent: '#ff7eb6' },
  BLKEA452HDSKXLD7: { displayName: 'asa (VOCALOID:AI)', styleTag: '多语 AI 声库', language: 'zh', langID: 4, accent: '#9b8cff' }
};

function findAuHostBinary() {
  const candidates = [
    path.join(process.resourcesPath || '', 'harmonia-au-host'),
    path.join(__dirname, 'harmonia-au-host')
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return null;
}

function findClapHostBinary() {
  const exe = process.platform === 'win32' ? 'harmonia-clap-host.exe' : 'harmonia-clap-host';
  const candidates = [
    path.join(process.resourcesPath || '', exe),
    path.join(__dirname, exe)
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return null;
}

const activeAuChildren = new Set();

function runNativeHost(bin, missingMsg, args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    if (!bin) return reject(new Error(missingMsg));
    const child = execFile(bin, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
      activeAuChildren.delete(child);
      const raw = String(stdout || '').trim();
      const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (let i = lines.length - 1; i >= 0; i--) {
        if (lines[i].startsWith('{') && lines[i].endsWith('}')) {
          try {
            const parsed = JSON.parse(lines[i]);
            if (parsed.ok) return resolve(parsed);
            return reject(new Error(parsed.error || '插件执行失败'));
          } catch {}
        }
      }
      if (err) return reject(new Error(String(stderr || err.message || '插件执行失败').trim().slice(0, 260)));
      resolve({ ok: true, raw });
    });
    activeAuChildren.add(child);
  });
}

function runAuHost(args, timeoutMs = 60000) {
  return runNativeHost(
    findAuHostBinary(),
    process.platform === 'darwin'
      ? '未找到本机 Audio Unit 宿主组件（harmonia-au-host）。'
      : '当前系统暂不支持 macOS Audio Unit 原生宿主，请使用跨平台 CLAP 插件。',
    args,
    timeoutMs
  );
}

function runClapHost(args, timeoutMs = 60000) {
  return runNativeHost(
    findClapHostBinary(),
    '未找到原生 CLAP 插件宿主组件（harmonia-clap-host）。',
    args,
    timeoutMs
  );
}

function disposeAuChildren() {
  for (const child of activeAuChildren) {
    try { child.kill('SIGTERM'); } catch {}
  }
  activeAuChildren.clear();
}

async function scanVst3Dirs(extraDirs = []) {
  const dirs = process.platform === 'darwin'
    ? ['/Library/Audio/Plug-Ins/VST3', path.join(os.homedir(), 'Library/Audio/Plug-Ins/VST3'), ...extraDirs]
    : process.platform === 'win32'
      ? ['C:\\Program Files\\Common Files\\VST3', ...extraDirs]
      : [...extraDirs];
  const seen = new Set();
  const out = [];
  for (const dir of dirs) {
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      if (!ent.name.toLowerCase().endsWith('.vst3')) continue;
      const fullPath = path.join(dir, ent.name);
      const name = ent.name.replace(/\.vst3$/i, '');
      const low = name.toLowerCase();
      const category = /vocaloid|synthv|synthesizer v|cevio|ace studio/i.test(low) ? 'vocal'
        : /pro-q|pro-c|pro-r|timeless|volcano|micro|fx|reverb|delay|eq|comp/i.test(low) ? 'effect' : 'instrument';
      out.push({ id: `vst3:${name}`, name, path: fullPath, format: 'VST3', category });
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

async function scanVocaloidVoicebanks() {
  if (process.platform !== 'darwin') {
    return { banks: [], editorApp: '', auInstalled: false };
  }
  const banks = [];
  const v5Root = '/Library/Application Support/VOCALOID5/Voicelib';
  try {
    const dirs = await fsp.readdir(v5Root, { withFileTypes: true });
    for (const d of dirs) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      const compDir = path.join(v5Root, d.name);
      let files = [];
      try { files = await fsp.readdir(compDir); } catch { continue; }
      const ddb = files.find((f) => f.toLowerCase().endsWith('.ddb'));
      if (!ddb) continue;
      const stem = ddb.replace(/\.ddb$/i, '');
      const known = KNOWN_VOCALOID_VOICES[d.name];
      const stat = await fsp.stat(path.join(compDir, ddb)).catch(() => null);
      banks.push({
        id: `vocaloid:${d.name}`,
        compID: d.name,
        fileStem: stem,
        name: known?.displayName || stem.replace(/_/g, ' '),
        voiceType: known?.styleTag || 'VOCALOID5 声库',
        language: known?.language || (/luo|tianyi|yanhe|ling|xingchen|zh/i.test(stem) ? 'zh' : 'ja'),
        langID: known?.langID ?? (/luo|tianyi|yanhe|ling|xingchen|zh/i.test(stem) ? 4 : 0),
        accent: known?.accent || '#66ccff',
        sizeMB: stat ? Math.round(stat.size / (1024 * 1024)) : 0,
        path: compDir,
        engine: 'vocaloid',
        isLocal: true
      });
    }
  } catch {}

  // Check VOCALOID6 Editor app & VOCALOID AU presence
  const editorCandidates = [
    '/Applications/VOCALOID6 Editor.app',
    '/Applications/VOCALOID5 Editor.app'
  ];
  const editorApp = editorCandidates.find((p) => fs.existsSync(p)) || '';
  const auInstalled = fs.existsSync('/Library/Audio/Plug-Ins/Components/VOCALOID AU.component');
  banks.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return { banks, editorApp, auInstalled };
}

function createPluginHost(userDataDir) {
  const dirsFile = path.join(userDataDir, 'plugin-dirs.json');
  const vocaloidExportDir = path.join(os.homedir(), 'Documents', 'Harmonia VOCALOID');
  const vsmCacheDirs = [
    path.join(os.homedir(), 'Library', 'Application Support', 'VOCALOID6', 'VSMCaches', 'VOCALOID6EditorForMac'),
    path.join(os.homedir(), 'Library', 'Application Support', 'VOCALOID6', 'VSMCaches', 'VOCALOID6EditorForMacVSTiAU'),
    vocaloidExportDir
  ];

  async function readCustomDirs() {
    try {
      const raw = JSON.parse(await fsp.readFile(dirsFile, 'utf8'));
      return Array.isArray(raw) ? raw.filter((s) => typeof s === 'string') : [];
    } catch { return []; }
  }

  async function addCustomDir(dirPath) {
    const list = await readCustomDirs();
    if (!list.includes(dirPath)) {
      list.push(dirPath);
      await fsp.mkdir(path.dirname(dirsFile), { recursive: true });
      await fsp.writeFile(dirsFile, JSON.stringify(list, null, 2));
    }
    return list;
  }

  async function scanAll() {
    const customDirs = await readCustomDirs();
    let audioUnits = [];
    let auHostAvailable = false;
    if (process.platform === 'darwin' && findAuHostBinary()) {
      auHostAvailable = true;
      try {
        const res = await runAuHost(['scan'], 25000);
        audioUnits = Array.isArray(res.audioUnits) ? res.audioUnits : [];
      } catch {}
    }
    let clapPlugins = [];
    let clapHostAvailable = false;
    if (findClapHostBinary()) {
      clapHostAvailable = true;
      try {
        const res = await runClapHost(['scan', ...customDirs], 25000);
        clapPlugins = Array.isArray(res.clapPlugins) ? res.clapPlugins : [];
      } catch {}
    }
    const vst3Plugins = await scanVst3Dirs(customDirs);
    const vocaloid = await scanVocaloidVoicebanks();
    return {
      platform: process.platform,
      auHostAvailable,
      audioUnits,
      clapHostAvailable,
      clapPlugins,
      vst3Plugins,
      vocaloidBanks: vocaloid.banks,
      vocaloidEditorApp: vocaloid.editorApp,
      vocaloidAuInstalled: vocaloid.auInstalled,
      customDirs,
      vocaloidExportDir
    };
  }

  async function openPluginUi({ format = 'AU', path: bundlePath = '', clapId = '', type, subtype, mfrCode, stateBase64 = '', title = '' }) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const isClap = String(format).toUpperCase() === 'CLAP';
    const ext = isClap ? 'bin' : 'plist';
    const tmpIn = path.join(os.tmpdir(), `harmonia-plg-in-${id}.${ext}`);
    const tmpOut = path.join(os.tmpdir(), `harmonia-plg-out-${id}.${ext}`);
    if (stateBase64) {
      await fsp.writeFile(tmpIn, Buffer.from(stateBase64, 'base64'));
    }
    try {
      const res = isClap
        ? await runClapHost([
            'open-ui', String(bundlePath), String(clapId),
            stateBase64 ? tmpIn : '-', tmpOut, String(title || 'HARMONIA · CLAP 插件')
          ], 3600000)
        : await runAuHost([
            'open-ui', String(type), String(subtype), String(mfrCode),
            stateBase64 ? tmpIn : '-', tmpOut, String(title || 'HARMONIA · AU 插件')
          ], 3600000);
      let nextState = stateBase64;
      if (fs.existsSync(tmpOut)) {
        const bytes = await fsp.readFile(tmpOut);
        if (bytes.length > 0) nextState = bytes.toString('base64');
      }
      return { stateSaved: Boolean(res.stateSaved), stateBase64: nextState };
    } finally {
      fsp.unlink(tmpIn).catch(() => {});
      fsp.unlink(tmpOut).catch(() => {});
    }
  }

  async function renderFx({ format = 'AU', path: bundlePath = '', clapId = '', type, subtype, mfrCode, wavBytes, stateBase64 = '' }) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const isClap = String(format).toUpperCase() === 'CLAP';
    const tmpIn = path.join(os.tmpdir(), `harmonia-fx-in-${id}.wav`);
    const tmpOut = path.join(os.tmpdir(), `harmonia-fx-out-${id}.wav`);
    const tmpState = path.join(os.tmpdir(), `harmonia-fx-st-${id}.${isClap ? 'bin' : 'plist'}`);
    await fsp.writeFile(tmpIn, Buffer.from(wavBytes));
    if (stateBase64) await fsp.writeFile(tmpState, Buffer.from(stateBase64, 'base64'));
    try {
      const res = isClap
        ? await runClapHost(['render-fx', String(bundlePath), String(clapId), tmpIn, tmpOut, stateBase64 ? tmpState : '-'], 90000)
        : await runAuHost(['render-fx', String(type), String(subtype), String(mfrCode), tmpIn, tmpOut, stateBase64 ? tmpState : '-'], 90000);
      const outBytes = new Uint8Array(await fsp.readFile(tmpOut));
      return { wavBytes: outBytes, peak: res.peak || 0, sampleRate: res.sampleRate || 44100 };
    } finally {
      fsp.unlink(tmpIn).catch(() => {});
      fsp.unlink(tmpOut).catch(() => {});
      fsp.unlink(tmpState).catch(() => {});
    }
  }

  async function renderInstrument({ format = 'AU', path: bundlePath = '', clapId = '', type, subtype, mfrCode, spec, stateBase64 = '' }) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const isClap = String(format).toUpperCase() === 'CLAP';
    const tmpNotes = path.join(os.tmpdir(), `harmonia-inst-notes-${id}.json`);
    const tmpOut = path.join(os.tmpdir(), `harmonia-inst-out-${id}.wav`);
    const tmpState = path.join(os.tmpdir(), `harmonia-inst-st-${id}.${isClap ? 'bin' : 'plist'}`);
    await fsp.writeFile(tmpNotes, JSON.stringify(spec || {}));
    if (stateBase64) await fsp.writeFile(tmpState, Buffer.from(stateBase64, 'base64'));
    try {
      const res = isClap
        ? await runClapHost(['render-inst', String(bundlePath), String(clapId), tmpNotes, tmpOut, stateBase64 ? tmpState : '-'], 120000)
        : await runAuHost(['render-inst', String(type), String(subtype), String(mfrCode), tmpNotes, tmpOut, stateBase64 ? tmpState : '-'], 120000);
      const outBytes = new Uint8Array(await fsp.readFile(tmpOut));
      return { wavBytes: outBytes, peak: res.peak || 0, sampleRate: res.sampleRate || 44100 };
    } finally {
      fsp.unlink(tmpNotes).catch(() => {});
      fsp.unlink(tmpOut).catch(() => {});
      fsp.unlink(tmpState).catch(() => {});
    }
  }

  async function launchVocaloidVpr({ vprBytes, fileName = 'Harmonia_LuoTianyi.vpr', openInEditor = true }) {
    await fsp.mkdir(vocaloidExportDir, { recursive: true });
    const safeName = String(fileName || 'Harmonia_LuoTianyi.vpr').replace(/[\\/:*?"<>|]/g, '-');
    const outPath = path.join(vocaloidExportDir, safeName.endsWith('.vpr') ? safeName : safeName + '.vpr');
    await fsp.writeFile(outPath, Buffer.from(vprBytes));
    let launched = false;
    let launchError = '';
    const editorApp = ['/Applications/VOCALOID6 Editor.app', '/Applications/VOCALOID5 Editor.app'].find((p) => fs.existsSync(p));
    if (openInEditor && process.platform === 'darwin' && editorApp) {
      await new Promise((resolve) => {
        execFile('/usr/bin/open', ['-a', editorApp, outPath], { timeout: 10000 }, (err, _stdout, stderr) => {
          if (err) {
            launchError = String(stderr || err.message || '启动 VOCALOID 编辑器失败').trim();
            launched = false;
          } else {
            launched = true;
          }
          resolve();
        });
      });
    }
    return { path: outPath, exportDir: vocaloidExportDir, launched, launchError, editorApp: editorApp || '' };
  }

  async function findLatestVocaloidWav({ sinceMs = 0 } = {}) {
    const candidates = [];
    for (const dir of vsmCacheDirs) {
      let entries;
      try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { continue; }
      for (const ent of entries) {
        if (!ent.isFile() || !ent.name.toLowerCase().endsWith('.wav')) continue;
        const full = path.join(dir, ent.name);
        const st = await fsp.stat(full).catch(() => null);
        if (!st || st.size < 4096) continue;
        if (sinceMs > 0 && st.mtimeMs < sinceMs) continue;
        candidates.push({ path: full, name: ent.name, mtimeMs: st.mtimeMs, size: st.size, source: dir === vocaloidExportDir ? 'export' : 'vsm-cache' });
      }
    }
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
    if (!candidates.length) return { found: false, candidates: [] };
    const newest = candidates[0];
    const bytes = new Uint8Array(await fsp.readFile(newest.path));
    return { found: true, file: newest, bytes, candidates: candidates.slice(0, 8) };
  }

  return {
    scanAll,
    addCustomDir,
    openPluginUi,
    renderFx,
    renderInstrument,
    launchVocaloidVpr,
    findLatestVocaloidWav,
    dispose: disposeAuChildren
  };
}

module.exports = { createPluginHost, scanVocaloidVoicebanks, scanVst3Dirs };
