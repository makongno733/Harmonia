import { PROJECT_EXTENSIONS } from '../src/project-file.mjs';
import { packager } from '@electron/packager';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const signIdentity = process.env.APPLE_SIGN_IDENTITY || process.env.CSC_NAME || '';
const entitlementsPath = path.resolve('scripts', 'macos', 'entitlements.plist');
async function codesignTarget(targetPath, { deep = false } = {}) {
  const args = ['--force'];
  if (deep) args.push('--deep');
  if (signIdentity) {
    args.push('--options', 'runtime', '--timestamp');
    if (await exists(entitlementsPath)) args.push('--entitlements', entitlementsPath);
    args.push('--sign', signIdentity);
  } else {
    args.push('--sign', '-');
  }
  args.push(targetPath);
  await promisify(execFile)('/usr/bin/codesign', args);
}
async function exists(target){try{await fs.access(target);return true;}catch{return false;}}
const pkg=JSON.parse(await fs.readFile('package.json','utf8'));
if(!(await exists('assets/soundfonts/museline-core.sf2'))){
  throw new Error('缺少内置音色库 app/assets/soundfonts/museline-core.sf2，请先运行 `npm run soundfont` 生成或放入音色库后再打包。');
}
if(!(await exists('build/harmonia-mcp-server.cjs'))){
  throw new Error('缺少外置 MCP Server 产物 build/harmonia-mcp-server.cjs，请先运行 `npm run build`。');
}
// Reuse the installed Electron runtime; packaging should not require another download.
const electronVersion=(await fs.readFile('node_modules/electron/dist/version','utf8')).trim();
const electronZipDir=path.join(os.tmpdir(),'kithara-electron-'+electronVersion);
await fs.mkdir(electronZipDir,{recursive:true});
const runtimeZip=path.join(electronZipDir,'electron-v'+electronVersion+'-darwin-arm64.zip');
try{await fs.access(runtimeZip);}catch{await promisify(execFile)('/usr/bin/ditto',['-c','-k','node_modules/electron/dist',runtimeZip]);}
const paths=await packager({electronZipDir,electronVersion,dir:'.',out:'../dist/v'+pkg.version,name:'Harmonia',platform:'darwin',arch:'arm64',overwrite:true,asar:{unpack:'**/node_modules/onnxruntime-node/**'},prune:true,
  appBundleId:'com.kongnoma.museline',appCategoryType:'public.app-category.music',appVersion:pkg.version,buildVersion:pkg.version,
  icon:'assets/brand/Harmonia',darwinDarkModeSupport:true,usageDescription:{Microphone:'录制你主动发起的哼唱或语音创作指令，将旋律与文字留在本机工程中。'},
  ignore:[/^\/tests($|\/)/,/^\/test($|\/)/,/^\/test-output($|\/)/,/^\/scripts($|\/)/,/^\/assets\/Museline\.iconset($|\/)/,/^\/assets\/demos($|\/)/,/^\/src\/(style|theme)\.css$/,/^\/build\/harmonia-mcp-server\.cjs$/,/^\/build\/renderer\.js\.map$/,/^\/node_modules\/\.cache/,/^\/node_modules\/onnxruntime-node\/bin\/napi-v6\/(linux|win32)(\/|$)/,/^\/node_modules\/onnxruntime-node\/bin\/napi-v6\/darwin\/arm64\/libonnxruntime\.1\.\d+\.\d+\.dylib$/],
  extendInfo:{CFBundleName:pkg.productName,CFBundleDisplayName:'HARMONIA · 和律',NSHighResolutionCapable:true,LSMinimumSystemVersion:'14.0',NSSpeechRecognitionUsageDescription:'将你的本机语音指令离线转写为文字，驱动 Harmonia AI 音乐创作助手。',
    CFBundleDocumentTypes:[{CFBundleTypeName:'HARMONIA 工程',CFBundleTypeRole:'Editor',LSHandlerRank:'Owner',LSItemContentTypes:['com.kongnoma.museline.project'],CFBundleTypeExtensions:PROJECT_EXTENSIONS,CFBundleTypeIconFile:'Harmonia.icns'}],
    UTExportedTypeDeclarations:[{UTTypeIdentifier:'com.kongnoma.museline.project',UTTypeDescription:'HARMONIA 工程',UTTypeConformsTo:['public.json'],UTTypeTagSpecification:{'public.filename-extension':PROJECT_EXTENSIONS,'public.mime-type':['application/x-kithara-project']}}]}});
// @electron/packager 20 只认 Icon Composer 的 .icon，.icns 会被跳过并退回 electron.icns；
// 这里显式把品牌图标与中文显示名写进 bundle，保证 Finder/Dock 与关于面板一致。
for (const out of paths) {
  const bundle = path.resolve(out, 'Harmonia.app');
  const resources = path.join(bundle, 'Contents', 'Resources');
  await fs.copyFile('assets/brand/Harmonia.icns', path.join(resources, 'Harmonia.icns'));
  try {
    // 封装为独立的 HarmoniaSpeech.app（包含 Info.plist 与 NSSpeechRecognitionUsageDescription），
    // 彻底避免 macOS TCC 因裸二进制缺少 UsageDescription 触发 SIGABRT (exit 134) 崩溃。
    const speechApp = path.join(resources, 'HarmoniaSpeech.app');
    const speechMacOS = path.join(speechApp, 'Contents', 'MacOS');
    await fs.mkdir(speechMacOS, { recursive: true });
    const speechBin = path.join(speechMacOS, 'harmonia-speech');
    await fs.copyFile('electron/harmonia-speech', speechBin);
    await fs.chmod(speechBin, 0o755);
    const speechPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>harmonia-speech</string>
  <key>CFBundleIdentifier</key>
  <string>com.kongnoma.museline.speech</string>
  <key>CFBundleName</key>
  <string>HarmoniaSpeech</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${pkg.version}</string>
  <key>CFBundleVersion</key>
  <string>${pkg.version}</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSSpeechRecognitionUsageDescription</key>
  <string>将你的本机语音指令离线转写为文字，驱动 Harmonia AI 音乐创作助手。</string>
</dict>
</plist>
`;
    await fs.writeFile(path.join(speechApp, 'Contents', 'Info.plist'), speechPlist, 'utf8');
    await codesignTarget(speechApp, { deep: true });
  } catch (e) {
    console.warn('warning: failed to bundle HarmoniaSpeech.app:', e?.message || e);
  }
  try {
    const auBinSrc = path.resolve('electron', 'harmonia-au-host');
    const auBinDst = path.join(resources, 'harmonia-au-host');
    await fs.copyFile(auBinSrc, auBinDst);
    await fs.chmod(auBinDst, 0o755);
    await codesignTarget(auBinDst);
  } catch (e) {
    console.warn('warning: failed to bundle harmonia-au-host:', e?.message || e);
  }
  try {
    const clapBinSrc = path.resolve('electron', 'harmonia-clap-host');
    if (await exists(clapBinSrc)) {
      const clapBinDst = path.join(resources, 'harmonia-clap-host');
      await fs.copyFile(clapBinSrc, clapBinDst);
      await fs.chmod(clapBinDst, 0o755);
      await codesignTarget(clapBinDst);
    }
  } catch (e) {
    console.warn('warning: failed to bundle harmonia-clap-host:', e?.message || e);
  }
  const mcpDst = path.join(resources, 'harmonia-mcp-server.cjs');
  await fs.copyFile('build/harmonia-mcp-server.cjs', mcpDst);
  await fs.chmod(mcpDst, 0o755);
  const helperDir = path.join(resources, 'diffsinger');
  await fs.mkdir(helperDir, { recursive: true });
  for (const [directory, files, optional] of [
    ['../tools', ['diffsinger_render.py', 'g2p.py'], false],
    ['../installers/g2p', ['cmudict.dict', 'CMUdict-LICENSE.txt'], true]
  ]) {
    for (const file of files) {
      const src = path.join(directory, file);
      if (!(await exists(src))) {
        if (optional) { console.warn('warning: optional g2p asset missing, skipping:', src); continue; }
        throw new Error('缺少必需的 DiffSinger 渲染脚本：' + src);
      }
      await fs.copyFile(src, path.join(helperDir, file));
    }
  }
  // 将内置示范曲重制版 MP3 与工程一并写入安装包 Resources/demos/ 目录
  try {
    const srcDemos = path.resolve('assets', 'demos');
    const demoEntries = await fs.readdir(srcDemos);
    if (demoEntries.length) {
      const dstDemos = path.join(resources, 'demos');
      await fs.mkdir(dstDemos, { recursive: true });
      for (const f of demoEntries) await fs.copyFile(path.join(srcDemos, f), path.join(dstDemos, f));
    }
  } catch {}
  const plist = path.join(bundle, 'Contents', 'Info.plist');
  const {stdout: pb} = await promisify(execFile)('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleName', plist]).catch(() => ({stdout: ''}));
  if (!pb.trim()) throw new Error('Info.plist 缺少 CFBundleName：' + plist);
  for (const [key, value] of [['CFBundleIconFile', 'Harmonia.icns'], ['CFBundleDisplayName', 'HARMONIA · 和律']]) {
    await promisify(execFile)('/usr/libexec/PlistBuddy', ['-c', 'Set :' + key + ' ' + value, plist]).catch(async () => {
      await promisify(execFile)('/usr/libexec/PlistBuddy', ['-c', 'Add :' + key + ' string ' + value, plist]);
    });
  }
  await codesignTarget(bundle, { deep: true });
  console.log('branded', bundle, signIdentity ? `(signed: ${signIdentity})` : '(adhoc signed)');
}
console.log(paths.map(p=>path.resolve(p,'Harmonia.app')).join('\n'));
