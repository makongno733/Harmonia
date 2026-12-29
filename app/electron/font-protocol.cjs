// 内置音色库与用户声库的读取通道。
// 都通过自定义协议从磁盘流式读取：不把上百 MB 数据塞进 IPC，也不让渲染进程拿到任意路径。

const { protocol, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const SCHEME = 'museline';
const fontFile = path.join(__dirname, '../assets/soundfonts/museline-core.sf2');

let voicebankRoot = null;
let audioResolver = null;
let sampleResolver = null;
let userFontResolver = null;

function setUserFontResolver(resolver) { userFontResolver = resolver; }

function setAudioResolver(resolver) { audioResolver = resolver; }
function setSampleResolver(resolver) { sampleResolver = resolver; }

// 必须在 app.whenReady() 之前调用。
function registerFontScheme() {
  protocol.registerSchemesAsPrivileged([{
    scheme: SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true }
  }]);
}

function setVoicebankRoot(dir) { voicebankRoot = dir ? path.resolve(dir) : null; }
function getVoicebankRoot() { return voicebankRoot; }

function decodePathSegment(pathname) {
  try {
    return decodeURIComponent(String(pathname || '').replace(/^\//, ''));
  } catch {
    return null;
  }
}

function isInsideRoot(targetPath, rootPath) {
  const resolvedRoot = path.resolve(rootPath);
  const resolvedTarget = path.resolve(targetPath);
  const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
  if (process.platform === 'win32') {
    return resolvedTarget.toLowerCase().startsWith(prefix.toLowerCase());
  }
  return resolvedTarget.startsWith(prefix);
}

// 在 app.whenReady() 之后调用。
function installFontProtocol() {
  protocol.handle(SCHEME, (request) => {
    const url = new URL(request.url);
    if (url.hostname === 'font') {
      const key = decodePathSegment(url.pathname);
      if (key === null) return new Response('bad request', { status: 400 });
      if (key === 'core') return net.fetch(pathToFileURL(fontFile).toString());
      if (!userFontResolver || !/^[a-f0-9]{8,32}$/.test(key)) return new Response('not found', { status: 404 });
      return userFontResolver(key).then(
        (buffer) => new Response(buffer, { status: 200, headers: { 'content-type': 'application/octet-stream' } }),
        () => new Response('not found', { status: 404 })
      );
    }
    if (url.hostname === 'audio') {
      const assetId = decodePathSegment(url.pathname);
      if (assetId === null) return new Response('bad request', { status: 400 });
      if (!audioResolver || !/^[a-f0-9]{8,32}$/.test(assetId)) return new Response('not found', { status: 404 });
      return audioResolver(assetId).then(
        (buffer) => new Response(buffer, { status: 200, headers: { 'content-type': 'audio/wav' } }),
        () => new Response('not found', { status: 404 })
      );
    }
    if (url.hostname === 'sample') {
      const key = decodePathSegment(url.pathname);
      if (key === null) return new Response('bad request', { status: 400 });
      if (!sampleResolver || !/^[a-f0-9]{8,32}$/.test(key)) return new Response('not found', { status: 404 });
      return sampleResolver(key).then(
        (buffer) => new Response(buffer, { status: 200, headers: { 'content-type': 'application/octet-stream' } }),
        () => new Response('not found', { status: 404 })
      );
    }
    if (url.hostname === 'voicebank') {
      if (!voicebankRoot) return new Response('no voicebank', { status: 404 });
      const relative = decodePathSegment(url.pathname);
      if (relative === null) return new Response('bad request', { status: 400 });
      const absolute = path.resolve(voicebankRoot, relative);
      // 只允许读取用户选定目录内部的文件（跨平台规范化路径与 Windows 盘符大小写）
      if (!isInsideRoot(absolute, voicebankRoot)) return new Response('forbidden', { status: 403 });
      return net.fetch(pathToFileURL(absolute).toString());
    }
    return new Response('not found', { status: 404 });
  });
}

const OTO_NAME = 'oto.ini';

// 扫描声库目录：最多 3 层，收集 oto.ini、prefix.map、character.txt 与 wav 清单。
async function scanVoicebank(root, depth = 0, prefix = '') {
  const result = { entries: [], files: [], otoTexts: [], prefixMapBytes: null, characterBytes: null };
  let items;
  try { items = await fs.readdir(path.join(root, prefix), { withFileTypes: true }); } catch { return result; }
  for (const item of items) {
    if (item.name.startsWith('.')) continue;
    const relative = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.isDirectory()) {
      if (depth < 3) {
        const nested = await scanVoicebank(root, depth + 1, relative);
        result.entries.push(...nested.entries);
        result.files.push(...nested.files);
        result.otoTexts.push(...nested.otoTexts);
        if (!result.prefixMapBytes && nested.prefixMapBytes) result.prefixMapBytes = nested.prefixMapBytes;
        if (!result.characterBytes && nested.characterBytes) result.characterBytes = nested.characterBytes;
      }
      continue;
    }
    const lower = item.name.toLowerCase();
    if (/\.wav$/i.test(item.name)) result.files.push(relative);
    if (lower === OTO_NAME) {
      const bytes = await fs.readFile(path.join(root, relative));
      result.otoTexts.push({ relative, bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
    } else if (lower === 'prefix.map' && !result.prefixMapBytes) {
      const bytes = await fs.readFile(path.join(root, relative));
      result.prefixMapBytes = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    } else if (lower === 'character.txt' && !result.characterBytes) {
      const bytes = await fs.readFile(path.join(root, relative));
      result.characterBytes = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    }
  }
  return result;
}

module.exports = {
  registerFontScheme,
  installFontProtocol,
  setVoicebankRoot,
  getVoicebankRoot,
  setAudioResolver,
  setSampleResolver,
  setUserFontResolver,
  scanVoicebank,
  FONT_URL: `${SCHEME}://font/core`,
  VOICEBANK_URL: `${SCHEME}://voicebank/`
};
