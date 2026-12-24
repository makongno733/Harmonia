const {app,BrowserWindow,Menu,dialog,ipcMain,safeStorage,session,screen}=require('electron');
if(process.platform==='win32')app.setAppUserModelId('com.kongnoma.museline');
// 新旧版本共用既有数据目录和实例锁。
const legacyUserData=require('node:path').join(app.getPath('appData'),'Museline');
const previousUserData=require('node:path').join(app.getPath('appData'),'KITHARA');
app.setPath('userData',require('node:fs').existsSync(legacyUserData)?legacyUserData:previousUserData);
// 验收专用：KITHARA_USER_DATA 指向独立目录时可以再开一个实例（单实例锁跟着 userData 走），
// 方便在不动用户正在编辑的窗口的前提下做桌面验收。
if(process.env.KITHARA_USER_DATA){
  const path=require('node:path'),fs=require('node:fs');
  const dir=path.resolve(process.env.KITHARA_USER_DATA);
  fs.mkdirSync(dir,{recursive:true});
  app.setPath('userData',dir);
}
// All versions use the same data directory and instance lock. Reopening activates the existing window.
const ownsInstance=app.requestSingleInstanceLock();
if(!ownsInstance)app.quit();
const fs=require('node:fs/promises');
const path=require('node:path');
const http=require('node:http');
const crypto=require('node:crypto');
const {registerFontScheme,installFontProtocol,setVoicebankRoot,scanVoicebank,setAudioResolver,setSampleResolver,setUserFontResolver,VOICEBANK_URL}=require('./font-protocol.cjs');
const {createAudioLibrary}=require('./audio-library.cjs');
const {createSampleLibrary}=require('./sample-library.cjs');
const {createFontLibrary}=require('./font-library.cjs');
const {createSfzLibrary}=require('./sfz-library.cjs');
const diffsinger=require('./diffsinger.cjs');
const {decodeOtoBytes,parseOto}=require('./voicebank-parse.cjs');
const {listVoicebanks}=require('./voicebank-library.cjs');
const {createPluginHost}=require('./plugin-host.cjs');
registerFontScheme();
let window,projectPath=null,dirty=false,allowClose=false,closingDialog=false,quitting=false;
let audioLibrary=null;
let sampleLibrary=null;
let fontLibrary=null;
let sfzLibrary=null;
let pluginHost=null;
let exportJob=null;
let pendingOpenPath = null;
let mcpServer=null,mcpPort=0,mcpToken='',mcpBridgePath='';
const mcpPending=new Map();
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  pendingOpenPath = filePath;
  if (window && !window.isDestroyed()) window.webContents.send('open-path', filePath);
});
app.on('second-instance',async (_event, commandLine) => {
  // Windows/Linux：再次启动时命令行里带着要打开的文件（例如双击 .teamo）。
  let file = null;
  try { const { isProjectPath } = await projectFilePromise; file = (commandLine || []).slice(1).find(isProjectPath) || null; } catch {}
  if (file) { pendingOpenPath = file; if (window && !window.isDestroyed()) window.webContents.send('open-path', file); }
  if(window){if(window.isMinimized())window.restore();window.show();window.focus();}
});
const modelPromise=import('../src/model.mjs');
const exportFormatsPromise=import('../src/export.mjs');
const projectFilePromise=import('../src/project-file.mjs');
const userFile=name=>path.join(app.getPath('userData'),name);
// Windows 文件名不能包含 \ / : * ? " < > | 以及控制字符；末尾的点和空格也会被资源管理器吞掉。
const safeFileStem=(name,fallback='作品',max=120)=>String(name||fallback).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').replace(/[. ]+$/,'').trim().slice(0,max)||fallback;
const send=command=>window?.webContents.send('command',command);
async function atomicWrite(file,data){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file+'.tmp',data);await fs.rename(file+'.tmp',file);}
async function readSettings(){try{return JSON.parse(await fs.readFile(userFile('ai-settings.json'),'utf8'));}catch{return {endpoint:'http://127.0.0.1:1234/v1',model:'',encryptedKey:null};}}
function endpointURL(input){const raw=String(input||'').trim();if(!raw)throw new Error('请填写 API Base URL（例如 http://127.0.0.1:11434/v1）。');const u=new URL(raw);if(u.username||u.password||u.search||u.hash)throw new Error('服务地址中不要包含密码、查询参数或片段。');if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw new Error('远程服务请使用 HTTPS；本地模型可以使用 HTTP。');let out=u.toString().replace(/\/$/,'');if((u.pathname==='/'||u.pathname==='')&&['localhost','127.0.0.1','[::1]'].includes(u.hostname))out+='/v1';return out;}
// Each export owns its renderer and temporary files. Late messages cannot reach a later job.
function finishExportJob(job, error, result) {
  if (job.settled) return;
  job.settled = true;
  clearTimeout(job.watchdog);
  if (exportJob === job) exportJob = null;
  for (const [channel, listener] of job.listeners) ipcMain.removeListener(channel, listener);
  job.stream.destroy();
  if (job.worker && !job.worker.isDestroyed()) job.worker.destroy();
  for (const file of job.temporaryFiles) fs.unlink(file).catch(() => {});
  if (error) job.reject(error);
  else job.resolve(result);
}

async function writeExportResult(job, payload) {
  if (job.finishing || job.settled) return;
  job.finishing = true;
  try {
    if (!job.bytes || job.bytes !== payload?.bytes) throw new Error('导出音频数据不完整。');
    // 等待文件描述符真正关闭再进入转码/改名：Windows 不能重命名仍被打开的文件。
    await new Promise((resolve, reject) => {
      let done = false;
      job.stream.once('error', (error) => { if (!done) { done = true; reject(error); } });
      job.stream.once('close', () => { if (!done) { done = true; resolve(); } });
      job.stream.end();
    });
    if (job.settled) return;
    let source = job.temp;
    if (job.wantsM4a) {
      source = job.encodedTemp;
      window?.webContents.send('export:progress', { stage: `正在编码 M4A (${job.options.audioBitrate || 256} kbps)…`, done: 0.92, total: 1 });
      await new Promise((resolve, reject) => {
        job.transcoder = transcodeM4a(job.temp, source, job.options, error => error ? reject(error) : resolve());
      });
    } else if (job.wantsMp3) {
      source = job.encodedTemp;
      window?.webContents.send('export:progress', { stage: `正在编码 MP3 (${job.options.audioBitrate || 320} kbps)…`, done: 0.92, total: 1 });
      await new Promise((resolve, reject) => {
        job.transcoder = transcodeMp3(job.temp, source, { ...job.options, title: job.name }, error => error ? reject(error) : resolve());
      });
    }
    if (job.settled) return;
    // Publish only a completed file. Cancellation never removes a preexisting destination.
    job.committing = true;
    await fs.rename(source, job.target);
    const {size: bytes} = await fs.stat(job.target);
    finishExportJob(job, null, {path: job.target, bytes, missingAudio: payload.missingAudio || [], missingLibraries: payload.missingLibraries || []});
  } catch (error) {
    finishExportJob(job, error);
  }
}

function armWatchdog(job) {
  clearTimeout(job.watchdog);
  job.watchdog = setTimeout(() => {
    job.transcoder?.kill();
    finishExportJob(job, new Error('导出超时：后台渲染无响应。'));
  }, 120000);
}

// macOS 查找内置/Homebrew/系统 FFmpeg（用于 MP3 编码及跨平台转码）；M4A 在 macOS 优先用系统 afconvert。
function findFfmpeg(){
  const fsSync=require('node:fs');
  const exe=process.platform==='win32'?'ffmpeg.exe':'ffmpeg';
  const macExtras=process.platform==='darwin'?['/opt/homebrew/bin/ffmpeg','/usr/local/bin/ffmpeg','/opt/local/bin/ffmpeg']:[];
  const candidates=[process.env.KITHARA_FFMPEG,path.join(process.resourcesPath||'','ffmpeg',exe),path.join(__dirname,'..','ffmpeg',exe),...macExtras].filter(Boolean);
  for(const candidate of candidates)if(fsSync.existsSync(candidate))return candidate;
  try{
    const probe=require('node:child_process').spawnSync(process.platform==='win32'?'where':'which',[exe],{encoding:'utf8',timeout:5000,windowsHide:true});
    const found=String(probe.stdout||'').split(/\r?\n/).map(line=>line.trim()).find(line=>line&&fsSync.existsSync(line));
    if(found)return found;
  }catch{}
  return null;
}
function transcodeMp3(source,target,options,done){
  const kbps=Math.max(96,Math.min(320,Number(options.audioBitrate)||320));
  const ffmpeg=findFfmpeg();
  if(!ffmpeg)return done(new Error('未找到 FFmpeg (libmp3lame) 编码器：请安装 FFmpeg（macOS 可执行 brew install ffmpeg）或设置 KITHARA_FFMPEG；也可以改用 WAV / FLAC / M4A 导出。'));
  const finish=()=>require('node:fs').stat(target,(statError,stat)=>{
    if(statError||!stat.size)return done(new Error('MP3 转码没有产生输出。'));
    done(null,stat.size);
  });
  const args=[
    '-hide_banner','-loglevel','error','-y',
    '-i',source,
    '-vn','-c:a','libmp3lame','-b:a',kbps+'k',
    '-id3v2_version','3',
    ...(options.title?['-metadata','title='+String(options.title).slice(0,120)]:[]),
    '-metadata','comment=Rendered by HARMONIA DAW',
    target
  ];
  return require('node:child_process').execFile(ffmpeg,args,{timeout:600000,windowsHide:true},(error,_stdout,stderr)=>{
    if(error)return done(new Error('MP3 转码失败：'+String(stderr||error.message||error).trim().slice(0,300)));
    finish();
  });
}
function transcodeM4a(source,target,options,done){
  const kbps=Math.max(64,Math.min(320,Number(options.audioBitrate)||256));
  const finish=()=>require('node:fs').stat(target,(statError,stat)=>{
    if(statError||!stat.size)return done(new Error('M4A 转码没有产生输出。'));
    done(null,stat.size);
  });
  if(process.platform==='darwin'){
    return require('node:child_process').execFile('/usr/bin/afconvert',['-f','m4af','-d','aac','-b',String(kbps*1000),source,target],{timeout:600000},(error)=>{
      if(error)return done(new Error('M4A 转码失败：'+(error.message||error)));
      finish();
    });
  }
  const ffmpeg=findFfmpeg();
  if(!ffmpeg)return done(new Error('这个平台没有系统 AAC 编码器：请安装 FFmpeg 并加入 PATH，或设置环境变量 KITHARA_FFMPEG 指向 ffmpeg 可执行文件；也可以改用 WAV 或 FLAC 导出。'));
  require('node:child_process').execFile(ffmpeg,['-hide_banner','-loglevel','error','-y','-i',source,'-vn','-c:a','aac','-b:a',kbps+'k',target],{timeout:600000,windowsHide:true},(error,stdout,stderr)=>{
    if(error)return done(new Error('M4A 转码失败：'+String(stderr||error.message||error).trim().slice(0,300)));
    finish();
  });
}

async function exportBackgroundJob({project, options, name, path: testPath, voicebank, inlineSamples}) {
  if (exportJob) throw new Error('已有导出任务在进行。');
  let target = testPath;
  if (!target) {
    const picked = await dialog.showSaveDialog(window, {
      title: '导出音频',
      defaultPath: path.join(app.getPath('documents'), safeFileStem(name, '作品', 120) + '.' + options.format),
      filters: [{name: options.format.toUpperCase(), extensions: [options.format]}]
    });
    if (picked.canceled) return {canceled: true};
    target = picked.filePath;
  }
  if (exportJob) throw new Error('已有导出任务在进行。');
  const wantsM4a = options.format === 'm4a';
  const wantsMp3 = options.format === 'mp3';
  const needsTranscode = wantsM4a || wantsMp3;
  const renderOptions = needsTranscode ? {...options, format: 'wav', bitDepth: 24} : options;
  const prefix = path.join(path.dirname(target), '.kithara-' + require('node:crypto').randomUUID());
  const temp = prefix + '.' + renderOptions.format + '.part';
  const encodedTemp = prefix + '.' + (wantsMp3 ? 'mp3' : 'm4a');
  const stream = require('node:fs').createWriteStream(temp, {flags: 'wx'});
  return new Promise((resolve, reject) => {
    const job = {target, temp, encodedTemp, stream, bytes: 0, wantsM4a, wantsMp3, name, options, resolve, reject, listeners: [], temporaryFiles: needsTranscode ? [temp, encodedTemp] : [temp]};
    exportJob = job;
    const fail = error => finishExportJob(job, error instanceof Error ? error : new Error(String(error)));
    stream.on('error', fail);
    armWatchdog(job);
    try {
      const worker = new BrowserWindow({
        show: false,
        webPreferences: {preload: path.join(__dirname, 'export-preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false}
      });
      job.worker = worker;
      const listen = (channel, handler) => {
        const listener = (event, payload) => {
          if (!job.settled && event.sender === worker.webContents) handler(payload);
        };
        job.listeners.push([channel, listener]);
        ipcMain.on(channel, listener);
      };
      worker.webContents.once('render-process-gone', () => fail('导出进程异常结束，请重试。'));
      worker.once('closed', () => fail('导出窗口已关闭。'));
      listen('export:progress', payload => {
        armWatchdog(job);
        window?.webContents.send('export:progress', payload);
      });
      listen('export:chunk', payload => {
        if (job.finishing) return;
        armWatchdog(job);
        job.stream.write(Buffer.from(payload.data));
        job.bytes += payload.data.length;
      });
      listen('export:done', payload => { void writeExportResult(job, payload); });
      listen('export:failed', fail);
      worker.loadFile(path.join(__dirname, 'export.html')).then(() => {
        if (!job.settled) worker.webContents.send('export:run', {project, options: renderOptions, voicebank, inlineSamples: inlineSamples || null, soundfont: project.soundfont !== false});
      }).catch(fail);
    } catch (error) { fail(error); }
  });
}

function cancelExportJob(){
  const job = exportJob;
  if (!job || job.settled || job.committing) return {canceled: false};
  job.transcoder?.kill();
  finishExportJob(job, null, {canceled: true});
  return {canceled: true};
}

function setupIPC(){
  const handle=(channel,fn)=>ipcMain.handle(channel,async(event,payload)=>{
    if(event.sender!==window?.webContents)throw new Error('Unknown window');
    try{return {ok:true,...await fn(payload)};}catch(e){return {ok:false,error:e.message||String(e)};}
  });
  const recentFile=userFile('recent.json');
  const readRecent=async()=>{try{const list=JSON.parse(await fs.readFile(recentFile,'utf8'));return Array.isArray(list)?list:[];}catch{return [];}};
  const pushRecent=async(file,name)=>{try{const list=(await readRecent()).filter(item=>item.path!==file);list.unshift({path:file,name:name||path.basename(String(file)),at:Date.now()});await atomicWrite(recentFile,JSON.stringify(list.slice(0,10)));}catch{}};
  handle('project:recent',async()=>{
    const list=await readRecent();
    const alive=[];
    for(const item of list){try{await fs.stat(item.path);alive.push(item);}catch{}}
    return {ok:true,items:alive.slice(0,8)};
  });
  handle('app:capabilities',async()=>{
    const ffmpeg=findFfmpeg();
    return {
      platform:process.platform,
      m4a:process.platform==='darwin'||Boolean(ffmpeg),
      m4aEncoder:process.platform==='darwin'?'afconvert':(ffmpeg?'ffmpeg':null),
      mp3:Boolean(ffmpeg),
      mp3Encoder:ffmpeg?'ffmpeg (libmp3lame)':null
    };
  });
  handle('project:save',async({project,saveAs=false,silent=false})=>{
    const {validateProject}=await modelPromise;const data=validateProject(project);
    if(!projectPath||saveAs){
      if(silent)return {skipped:true};
      const {PROJECT_EXTENSION,PROJECT_EXTENSIONS,isProjectPath,projectFilename}=await projectFilePromise;
      const directory=projectPath?path.dirname(projectPath):app.getPath('documents');
      const result=await dialog.showSaveDialog(window,{title:'保存作品',defaultPath:path.join(directory,projectFilename(data.name)),filters:[{name:'HARMONIA 工程',extensions:PROJECT_EXTENSIONS}]});
      if(result.canceled)return {canceled:true};
      projectPath=isProjectPath(result.filePath)?result.filePath:result.filePath+'.'+PROJECT_EXTENSION;
    }
    await atomicWrite(projectPath,JSON.stringify(data,null,2));dirty=false;await fs.unlink(userFile('recovery.json')).catch(()=>{});window.setDocumentEdited(false);window.setRepresentedFilename(projectPath);
    if(!silent)await pushRecent(projectPath,data.name);
    return {path:projectPath};
  });
  handle('diffsinger:probe',async()=>diffsinger.probe(app.getPath('userData')));
  handle('diffsinger:render',async(payload)=>{
    if(!payload||!Array.isArray(payload.spec?.notes)||!payload.spec.notes.length)throw new Error('没有可渲染的音符。');
    if(payload.spec.notes.length>400)throw new Error('一次最多渲染 400 个音符，请分段。');
    const result=await diffsinger.render({userData:app.getPath('userData'),spec:{...payload.spec,notes:payload.spec.notes.slice(0,400)}});
    return { bytes:result.bytes, log:result.log, cached:Boolean(result.cached) };
  });
  handle('diffsinger:choose-voicebank',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'选择 DiffSinger 声库文件夹',properties:['openDirectory']});
    if(picked.canceled)return {canceled:true};
    await diffsinger.writeSettings(app.getPath('userData'),{voicebank:picked.filePaths[0]});
    return {path:picked.filePaths[0],probe:await diffsinger.probe(app.getPath('userData'))};
  });
  handle('diffsinger:set-voicebank',async(payload)=>{
    const target=String(payload?.path||'').trim();
    if(!target)throw new Error('声库路径无效。');
    await diffsinger.writeSettings(app.getPath('userData'),{voicebank:target});
    return {path:target,probe:await diffsinger.probe(app.getPath('userData'))};
  });
  handle('project:open-path',async(file)=>{
    const {isProjectPath}=await projectFilePromise;
    if(!isProjectPath(file))throw new Error('请选择 .teamo 或 .museline 工程。');
    const stat=await fs.stat(file);
    if(stat.size>32*1024*1024)throw new Error('工程文件超过 32 MB。');
    const {validateProject}=await modelPromise;
    const project=validateProject(JSON.parse(await fs.readFile(file,'utf8')));
    projectPath=file;dirty=false;
    if(window){window.setDocumentEdited(false);window.setRepresentedFilename(file);}
    await pushRecent(file,project.name);
    return {project,path:file};
  });
  handle('project:open',async()=>{const {PROJECT_EXTENSIONS}=await projectFilePromise;const result=await dialog.showOpenDialog(window,{title:'打开作品',properties:['openFile'],filters:[{name:'HARMONIA 工程',extensions:PROJECT_EXTENSIONS}]});if(result.canceled)return {canceled:true};const file=result.filePaths[0];const stat=await fs.stat(file);if(stat.size>32*1024*1024)throw new Error('工程文件超过 32 MB。');const {validateProject}=await modelPromise;const project=validateProject(JSON.parse(await fs.readFile(file,'utf8')));projectPath=file;dirty=false;window.setDocumentEdited(false);window.setRepresentedFilename(file);await pushRecent(file,project.name);return {project,path:file};});
  handle('project:reset-path',async()=>{projectPath=null;await fs.unlink(userFile('recovery.json')).catch(()=>{});window.setRepresentedFilename('');return {};});
  handle('project:autosave',async(data)=>{const {validateProject}=await modelPromise;const project=validateProject(data);await atomicWrite(userFile('recovery.json'),JSON.stringify({project,path:projectPath,savedAt:Date.now()}));return {};});
  handle('project:recovery',async(resume)=>{try{const recovery=JSON.parse(await fs.readFile(userFile('recovery.json'),'utf8'));const {validateProject}=await modelPromise;validateProject(recovery.project);if(Date.now()-recovery.savedAt>7*86400000)return {};if(resume){projectPath=recovery.path||null;window.setRepresentedFilename(projectPath||'');}return recovery;}catch{return {};}});
  ipcMain.on('project:dirty',(event,value)=>{if(event.sender===window?.webContents){dirty=Boolean(value);window.setDocumentEdited(dirty);}});
  ipcMain.on('project:finish-close',event=>{if(event.sender===window?.webContents){allowClose=true;if(quitting)app.quit();else window.close();}});
  ipcMain.on('project:cancel-close',event=>{if(event.sender===window?.webContents)quitting=false;});
  const readFile=async(type,extensions)=>{const result=await dialog.showOpenDialog(window,{title:'导入'+type,properties:['openFile'],filters:[{name:type,extensions}]});if(result.canceled)return {canceled:true};const file=result.filePaths[0];const stat=await fs.stat(file);if(stat.size>32*1024*1024)throw new Error('首版支持导入 32 MB 以内的文件。');return {name:path.basename(file),bytes:new Uint8Array(await fs.readFile(file))};};
  handle('file:audio',()=>readFile('旋律音频',['wav','mp3','aif','aiff','m4a','flac','ogg']));
  handle('file:midi',()=>readFile('MIDI',['mid','midi']));
  handle('recording:store',async({bytes,name,type})=>{if(!bytes||bytes.length>32*1024*1024)throw new Error('录音文件过大。');const extension=type==='webm'?'.webm':path.extname(String(name)).replace(/[^a-zA-Z0-9.]/g,'').slice(0,10)||'.audio';const file=userFile(path.join('recordings',Date.now()+'-'+require('node:crypto').randomUUID()+extension));await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,Buffer.from(bytes));return {path:file};});
  // 用户自装音色库（SF2）：导入后复制进应用数据目录，工程只引用 id。
  // 后台导出：隐藏窗口里渲染，取消 = 销毁窗口
  handle('export:background', async ({project, options, voicebank, inlineSamples}) => {
    const {validateProject} = await modelPromise;
    const snapshot = validateProject(project);
    const {format, sampleRate, channels, bitDepth} = options || {};
    const {EXPORT_FORMATS} = await exportFormatsPromise;
    const selected = Object.hasOwn(EXPORT_FORMATS, format) ? EXPORT_FORMATS[format] : null;
    if (!selected?.sampleRates?.includes(sampleRate) || ![1, 2].includes(channels) || !selected.depths.includes(bitDepth)) {
      throw new Error('导出选项无效。');
    }
    return exportBackgroundJob({project: snapshot, options, name: snapshot.name, voicebank, inlineSamples});
  });
  handle('export:cancel',async()=>cancelExportJob());
  handle('font:import',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'导入音色库（.sf2）',properties:['openFile'],filters:[{name:'SoundFont',extensions:['sf2','sf3','sfz']}]});
    if(picked.canceled)return {canceled:true};
    const file=picked.filePaths[0];
    const stat=await fs.stat(file);
    if(stat.size>512*1024*1024)throw new Error('音色库超过 512 MB。');
    const font=await fontLibrary.importFile({name:path.basename(file),bytes:new Uint8Array(await fs.readFile(file))});
    return {font};
  });
  handle('font:list',async()=>fontLibrary.list());
  handle('sfz:import',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'导入 SFZ 乐器',properties:['openFile'],filters:[{name:'SFZ',extensions:['sfz']}]});
    if(picked.canceled)return {canceled:true};
    const file=picked.filePaths[0];
    const text=await fs.readFile(file,'utf8');
    return sfzLibrary.importSfz({filePath:file,text});
  });
  handle('font:remove',async({id})=>fontLibrary.remove(String(id)));
  // 采样工作站：只登记用户选择的文件夹，按需索引与读取，不移动原文件。
  handle('sample:add-folder',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'添加采样文件夹',properties:['openDirectory']});
    if(picked.canceled)return {canceled:true};
    return {folder:await sampleLibrary.addFolder(picked.filePaths[0])};
  });
  handle('sample:folders',async()=>sampleLibrary.folders());
  handle('sample:list',async({folderId,query})=>sampleLibrary.list({folderId,query}));
  handle('sample:refresh',async({folderId})=>sampleLibrary.refresh(String(folderId)));
  handle('sample:stat',async({ids})=>sampleLibrary.stat((ids||[]).map(String)));
  handle('sample:relocate',async({id})=>{
    const picked=await dialog.showOpenDialog(window,{title:'重新定位采样文件',properties:['openFile']});
    if(picked.canceled)return {canceled:true};
    const bytes=new Uint8Array(await fs.readFile(picked.filePaths[0]));
    return {sample:await sampleLibrary.relocate({id:String(id),bytes})};
  });
  handle('sample:collect',async({ids})=>{
    if(!Array.isArray(ids)||!ids.length)throw new Error('没有可收集的采样。');
    const picked=await dialog.showOpenDialog(window,{title:'选择采样收集目录',properties:['openDirectory','createDirectory']});
    if(picked.canceled)return {canceled:true};
    const directory=path.join(picked.filePaths[0],'Museline 采样');
    return {directory,...await sampleLibrary.collect({directory,keys:ids.map(String)})};
  });
  // 音频素材：导入后复制进应用数据目录，工程只保存 assetId。
  handle('audio:import',async()=>{
    const result=await dialog.showOpenDialog(window,{title:'导入音频到音频轨',properties:['openFile'],filters:[{name:'音频',extensions:['wav','aif','aiff','mp3','m4a','flac','ogg']}]});
    if(result.canceled)return {canceled:true};
    const file=result.filePaths[0];
    const stat=await fs.stat(file);
    if(stat.size>200*1024*1024)throw new Error('音频文件超过 200 MB。');
    const bytes=new Uint8Array(await fs.readFile(file));
    const stored=await audioLibrary.store({name:path.basename(file),bytes});
    return {asset:{assetId:stored.assetId,name:stored.name,hash:stored.hash,bytes:stored.bytes}};
  });
  handle('audio:store',async({name,bytes})=>{
    const stored=await audioLibrary.store({name,bytes});
    return {asset:{assetId:stored.assetId,name:stored.name,hash:stored.hash,bytes:stored.bytes}};
  });
  handle('audio:status',async({assetIds})=>{
    if(!Array.isArray(assetIds)||assetIds.length>512)throw new Error('素材清单无效。');
    return audioLibrary.stat(assetIds.map(String));
  });
  handle('audio:relocate',async({assetId})=>{
    const result=await dialog.showOpenDialog(window,{title:'重新定位音频素材',properties:['openFile'],filters:[{name:'音频',extensions:['wav','aif','aiff','mp3','m4a','flac','ogg']}]});
    if(result.canceled)return {canceled:true};
    const file=result.filePaths[0];
    const bytes=new Uint8Array(await fs.readFile(file));
    const stored=await audioLibrary.relocate({assetId:String(assetId),name:path.basename(file),bytes});
    return {asset:{assetId:stored.assetId,name:stored.name,hash:stored.hash,bytes:stored.bytes,path:stored.path}};
  });
  handle('audio:collect',async({assetIds})=>{
    if(!Array.isArray(assetIds)||!assetIds.length||assetIds.length>512)throw new Error('没有可收集的素材。');
    const picked=await dialog.showOpenDialog(window,{title:'选择素材收集目录',properties:['openDirectory','createDirectory']});
    if(picked.canceled)return {canceled:true};
    const directory=path.join(picked.filePaths[0],'Museline 素材');
    const result=await audioLibrary.collect({directory,assetIds:assetIds.map(String)});
    return {directory,...result};
  });
  // 用户自装 UTAU 声库：选择文件夹后只做索引，采样按需通过 museline://voicebank/ 读取。
  const openVoicebank=async(root)=>{
    const scanned=await scanVoicebank(root);
    if(!scanned.otoTexts.length)throw new Error('这个文件夹里没有找到 oto.ini。请选择 UTAU 声库的根目录。');
    const entries=[];const otoTexts=[];
    for(const oto of scanned.otoTexts){
      const text=decodeOtoBytes(oto.bytes);otoTexts.push(text);
      const dir=oto.relative.includes('/')?oto.relative.slice(0,oto.relative.lastIndexOf('/')):'';
      for(const entry of parseOto(text))entries.push({...entry,file:dir?`${dir}/${entry.file}`:entry.file});
    }
    setVoicebankRoot(root);
    let prefixMapBytes=scanned.prefixMapBytes;
    if(!prefixMapBytes){
      try{prefixMapBytes=new Uint8Array(await fs.readFile(path.join(path.dirname(root),'prefix.map')));}catch{}
    }
    const prefixMapText=prefixMapBytes?decodeOtoBytes(prefixMapBytes):'';
    const characterText=scanned.characterBytes?decodeOtoBytes(scanned.characterBytes):'';
    const base=path.basename(root);
    const parent=path.basename(path.dirname(root));
    const charName=(characterText.match(/^\s*name\s*=\s*(.+?)\s*$/im)||[])[1]||'';
    const genericSub=/^([A-G]#?\d|voice|oto|wav|samples?|normal|core|append|vcv|cvvc)$/i.test(base);
    const displayName=genericSub&&parent?`${parent} (${base})`:(charName&&genericSub?charName:base);
    return {name:displayName,path:root,entries:entries.slice(0,20000),files:scanned.files.slice(0,20000),otoText:otoTexts.join('\n'),prefixMapText,characterText,baseUrl:VOICEBANK_URL};
  };
  ipcMain.handle('voicebank:open',async(event,payload)=>{
    if(event.sender!==window?.webContents)throw new Error('Unknown window');
    try{return {ok:true,...await openVoicebank(String(payload?.path||''))};}catch(e){return {ok:false,error:e.message||String(e)};}
  });
  // 声库库：把“已装在哪”这件事交给 App，用户不用每次翻文件夹。
  // 扫描顺序：用户数据目录/voicebanks → 应用旁的 voicebanks → 仓库里的开源声库 → 用户自己加的目录。
  const voicebankRootsFile=()=>userFile('voicebank-roots.json');
  const readVoicebankRoots=async()=>{
    try{const raw=await fs.readFile(voicebankRootsFile(),'utf8');const list=JSON.parse(raw);return Array.isArray(list)?list.filter(item=>typeof item==='string'):[];}catch{return [];}
  };
  const builtinVoicebankRoots=()=>{
    const home=app.getPath('home');
    const roots=[
      path.join(app.getPath('userData'),'voicebanks'),
      path.join(__dirname,'..','voicebanks'),
      path.join(process.resourcesPath||'','voicebanks'),
      path.join(app.getPath('music'),'Kithara 声库'),
      path.join(home,'Documents','ChatGPT','music','installers','TETO-tandoku-100619'),
      path.join(home,'Documents','ChatGPT','music','installers','Chiaki'),
      path.join(home,'Documents','ChatGPT','music','installers','opensource-voicebanks')
    ];
    // 开发/本机仓库：开源声库、Chiaki 神经声库与重音テト都在 installers 下
    roots.push(path.join(__dirname,'..','..','installers','opensource-voicebanks'));
    roots.push(path.join(__dirname,'..','..','installers','Chiaki'));
    roots.push(path.join(__dirname,'..','..','installers','TETO-tandoku-100619'));
    return [...new Set(roots)];
  };
  handle('voicebank:library',async()=>{
    const custom=await readVoicebankRoots();
    const roots=[...custom,...builtinVoicebankRoots()];
    const banks=await listVoicebanks(roots);
    return {banks,roots};
  });
  handle('voicebank:add-root',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'添加声库文件夹（里面放多个 UTAU 声库）',properties:['openDirectory','createDirectory']});
    if(picked.canceled)return {canceled:true};
    const dir=picked.filePaths[0];
    const custom=await readVoicebankRoots();
    if(!custom.includes(dir))custom.push(dir);
    await fs.writeFile(voicebankRootsFile(),JSON.stringify(custom,null,2));
    const banks=await listVoicebanks([dir]);
    return {root:dir,banks,custom};
  });
  handle('voicebank:load',async({path:bankPath})=>{
    if(!bankPath)throw new Error('没有指定声库路径。');
    return openVoicebank(String(bankPath));
  });
  handle('voicebank:read-license',async({path:bankPath})=>{
    // 许可文件常在声库的上一层（作者把 A4/、C3/ 放在同一个发布包里），所以往上找两代。
    // 只读前 8KB，够看清条款即可。
    let dir=path.resolve(String(bankPath||''));
    for(let level=0;level<3;level+=1){
      for(const name of ['LICENSE.txt','LICENSE','LICENSE.md','readme.txt','README.txt','README.md','利用規約.txt','規約.txt']){
        try{const info=await fs.stat(path.join(dir,name));if(!info.isFile()||info.size<32)continue;const text=await fs.readFile(path.join(dir,name),'utf8');return {file:name,where:dir,text:text.slice(0,8192)};}catch{}
      }
      const parent=path.dirname(dir);
      if(!parent||parent===dir)break;
      dir=parent;
    }
    return {file:'',where:'',text:''};
  });
  handle('voicebank:choose',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'选择 UTAU 声库文件夹（内含 oto.ini）',properties:['openDirectory']});
    if(picked.canceled)return {canceled:true};
    const opened=await openVoicebank(picked.filePaths[0]);
    // 手动选的文件夹也记住，下次从声库库里能直接看到
    try{const custom=await readVoicebankRoots();const parent=path.dirname(picked.filePaths[0]);if(!custom.includes(parent)){custom.push(parent);await fs.writeFile(voicebankRootsFile(),JSON.stringify(custom,null,2));}}catch{}
    return opened;
  });
  // 第三方音频插件宿主（macOS Audio Unit / VST3 / VOCALOID5 & 6 洛天依桥接）
  handle('plugin:scan',async()=>pluginHost.scanAll());
  handle('plugin:add-dir',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'添加第三方插件 / 声库扫描目录（AU / VST3 / 声库）',properties:['openDirectory','createDirectory']});
    if(picked.canceled)return {canceled:true};
    const customDirs=await pluginHost.addCustomDir(picked.filePaths[0]);
    const scanned=await pluginHost.scanAll();
    return {...scanned,customDirs};
  });
  handle('plugin:open-ui',async(payload)=>pluginHost.openPluginUi(payload||{}));
  handle('plugin:render-fx',async(payload)=>pluginHost.renderFx(payload||{}));
  handle('plugin:render-inst',async(payload)=>pluginHost.renderInstrument(payload||{}));
  handle('vocaloid:launch-vpr',async(payload)=>pluginHost.launchVocaloidVpr(payload||{}));
  handle('vocaloid:sync-wav',async(payload)=>{
    const res=await pluginHost.findLatestVocaloidWav(payload||{});
    if(!res.found)return {found:false,candidates:res.candidates||[]};
    const stored=await audioLibrary.store({name:res.file.name,bytes:res.bytes});
    return {found:true,file:res.file,asset:{assetId:stored.assetId,name:stored.name,hash:stored.hash,bytes:stored.bytes}};
  });
  handle('vocaloid:pick-wav',async()=>{
    const picked=await dialog.showOpenDialog(window,{title:'选择 VOCALOID 导出的真声 WAV（同步回歌姬轨）',properties:['openFile'],filters:[{name:'音频',extensions:['wav','aif','aiff','flac','m4a','mp3']}]});
    if(picked.canceled)return {canceled:true};
    const file=picked.filePaths[0];
    const bytes=new Uint8Array(await fs.readFile(file));
    const stored=await audioLibrary.store({name:path.basename(file),bytes});
    return {asset:{assetId:stored.assetId,name:stored.name,hash:stored.hash,bytes:stored.bytes},path:file};
  });
  handle('file:export-stems',async({name,stems})=>{
    if(!Array.isArray(stems)||!stems.length||stems.length>64)throw new Error('分轨数据无效。');
    let total=0;for(const stem of stems){if(!stem?.bytes?.length)throw new Error('分轨数据不完整。');total+=stem.bytes.length;}
    if(total>512*1024*1024)throw new Error('分轨总量过大。');
    const picked=await dialog.showOpenDialog(window,{title:'选择分轨导出目录',properties:['openDirectory','createDirectory']});
    if(picked.canceled)return {canceled:true};
    const dir=path.join(picked.filePaths[0],safeFileStem(name,'作品',80));
    await fs.mkdir(dir,{recursive:true});
    const files=[];
    for(const [index,stem] of stems.entries()){
      const safe=String(stem.name||('轨'+(index+1))).replace(/[\/\\:*?"<>|]/g,'-').slice(0,80);
      const file=path.join(dir,`${String(index).padStart(2,'0')} ${safe}.wav`);
      await fs.writeFile(file,Buffer.from(stem.bytes));files.push(file);
    }
    return {dir,files};
  });
  handle('file:export',async({type,name,bytes,ext})=>{
    const allowed=['mid','wav','flac','dsf','json'];
    const extension=String(ext||type||'wav').toLowerCase();
    if(!allowed.includes(type)||!allowed.includes(extension)||!bytes||bytes.length>512*1024*1024)throw new Error('导出文件无效或过大。');
    const result=await dialog.showSaveDialog(window,{title:'导出 '+extension.toUpperCase(),defaultPath:path.join(app.getPath('documents'),safeFileStem(name,'作品',120)+'.'+extension),filters:[{name:extension.toUpperCase(),extensions:[extension]}]});if(result.canceled)return {canceled:true};await fs.writeFile(result.filePath,Buffer.from(bytes));return {path:result.filePath};});
  let activeAiAbort=null;
  const isLocalEndpoint=url=>{try{return ['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname);}catch{return false;}};
  const decryptKeySafe=async(settings,base,{requireForRemote=false}={})=>{
    if(!settings?.encryptedKey)return '';
    try{
      return safeStorage.decryptString(Buffer.from(settings.encryptedKey,'base64'));
    }catch{
      // 应用重新打包/重签名后旧钥匙串密文可能无法解密：自动清理过期密文，避免报错卡死
      const cleaned={endpoint:settings.endpoint,model:settings.model,encryptedKey:null};
      await atomicWrite(userFile('ai-settings.json'),JSON.stringify(cleaned)).catch(()=>{});
      if(requireForRemote&&!isLocalEndpoint(base)){
        throw new Error('应用更新后旧的加密 API Key 已失效，请在「AI 设置」中重新粘贴 API Key 并保存。');
      }
      return '';
    }
  };
  handle('ai:settings',async()=>{
    const c=await readSettings();
    let hasKey=Boolean(c.encryptedKey);
    if(hasKey){
      try{safeStorage.decryptString(Buffer.from(c.encryptedKey,'base64'));}
      catch{hasKey=false;await atomicWrite(userFile('ai-settings.json'),JSON.stringify({endpoint:c.endpoint,model:c.model,encryptedKey:null})).catch(()=>{});}
    }
    return {endpoint:c.endpoint,model:c.model,hasKey};
  });
  handle('ai:save-settings',async({endpoint,model,apiKey,clearKey})=>{const old=await readSettings();const c={endpoint:endpointURL(String(endpoint)),model:String(model||'').slice(0,160),encryptedKey:clearKey?null:old.encryptedKey};if(apiKey){if(!safeStorage.isEncryptionAvailable())throw new Error('系统密钥加密暂不可用，密钥没有保存。');c.encryptedKey=safeStorage.encryptString(String(apiKey)).toString('base64');}await atomicWrite(userFile('ai-settings.json'),JSON.stringify(c));return {hasKey:Boolean(c.encryptedKey)};});
  handle('ai:test-connection',async({endpoint,model,apiKey}={})=>{
    const saved=await readSettings();
    const base=endpointURL(String(endpoint||saved.endpoint));
    const targetModel=String(model||saved.model||'').trim();
    const key=apiKey?String(apiKey):(await decryptKeySafe(saved,base,{requireForRemote:false}));
    const headers={'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})};
    const t0=Date.now();
    // 1. 先探测 /models（本机模型可快速列出可用模型名）
    let availableModels=[];
    try{
      const mRes=await fetch(base+'/models',{headers,signal:AbortSignal.timeout(8000)});
      if(mRes.ok){
        const mBody=await mRes.json();
        if(Array.isArray(mBody?.data))availableModels=mBody.data.map(x=>x.id).filter(Boolean).slice(0,8);
      }
    }catch{}
    const useModel=targetModel||availableModels[0]||'';
    if(!useModel)throw new Error('请先填写模型名称（例如 deepseek-chat 或本机已加载的模型 ID）。');
    const response=await fetch(base+'/chat/completions',{method:'POST',headers,body:JSON.stringify({model:useModel,messages:[{role:'user',content:'Reply with OK'}],max_tokens:16,temperature:0}),signal:AbortSignal.timeout(45000)});
    if(!response.ok){
      const errText=(await response.text().catch(()=>'')).slice(0,180);
      const hint=availableModels.length?`（检测到可用模型：${availableModels.slice(0,4).join(', ')}）`:'';
      throw new Error(`连接失败（HTTP ${response.status}）${hint}${errText?' · '+errText:''}`);
    }
    const body=await response.json();
    const reply=String(body.choices?.[0]?.message?.content||'OK').trim().slice(0,40);
    const latencyMs=Date.now()-t0;
    return {latencyMs,model:body.model||useModel,reply,availableModels,message:`连接成功 · ${latencyMs} ms · 返回: ${reply}`};
  });
  handle('ai:abort',async()=>{
    if(activeAiAbort){try{activeAiAbort.abort();}catch{}activeAiAbort=null;}
    return {aborted:true};
  });
  handle('voice:transcribe',async({wavBytes,lang='zh-CN'}={})=>{
    if(!wavBytes||!wavBytes.length)throw new Error('未收到录音数据，请对着麦克风说话后再试。');
    const os=require('node:os');
    const {execFile}=require('node:child_process');
    const tmpWav=path.join(os.tmpdir(),`harmonia-voice-${Date.now()}-${Math.random().toString(36).slice(2,7)}.wav`);
    await fs.writeFile(tmpWav,Buffer.from(wavBytes));
    try{
      if(process.platform==='darwin'){
        const tmpOut=path.join(os.tmpdir(),`harmonia-voice-out-${Date.now()}-${Math.random().toString(36).slice(2,7)}.json`);
        const appCandidates=[
          path.join(process.resourcesPath||'','HarmoniaSpeech.app'),
          path.join(__dirname,'HarmoniaSpeech.app')
        ];
        let speechApp='';
        for(const c of appCandidates){try{await fs.access(path.join(c,'Contents','MacOS','harmonia-speech'));speechApp=c;break;}catch{}}
        try{
          if(speechApp){
            await new Promise((resolve,reject)=>{
              execFile('/usr/bin/open',['-W','-n','-g',speechApp,'--args',tmpWav,String(lang||'zh-CN'),tmpOut],{timeout:35000},(err,stdout,stderr)=>{
                if(err)return reject(new Error('语音识别服务启动失败：'+String(stderr||err.message||'请重试').trim()));
                resolve();
              });
            });
            const raw=await fs.readFile(tmpOut,'utf8').catch(()=>'');
            if(!raw)throw new Error('语音识别未返回结果，请检查系统设置 → 隐私与安全性 → 语音识别是否允许 HarmoniaSpeech。');
            const parsed=JSON.parse(raw);
            if(!parsed.ok){
              if(parsed.code==='ERR_AUTH')throw new Error('请在 macOS「系统设置 → 隐私与安全性 → 语音识别」中允许 HarmoniaSpeech / Harmonia 使用语音识别。');
              if(parsed.code==='ERR_UNAVAILABLE')throw new Error('系统语音识别服务暂不可用，请检查 macOS 听写/语音识别设置。');
              throw new Error('语音识别失败：'+(parsed.error||parsed.code||'请重试'));
            }
            return {text:String(parsed.text||'').trim(),engine:'macos-speech-app'};
          }
          const binCandidates=[
            path.join(process.resourcesPath||'','harmonia-speech'),
            path.join(__dirname,'harmonia-speech')
          ];
          let helper='';
          for(const c of binCandidates){try{await fs.access(c);helper=c;break;}catch{}}
          if(!helper)throw new Error('未找到本机语音识别组件（HarmoniaSpeech.app）。');
          const text=await new Promise((resolve,reject)=>{
            execFile(helper,[tmpWav,String(lang||'zh-CN')],{timeout:30000},(err,stdout,stderr)=>{
              if(err){
                const msg=String(stderr||err.message||'');
                if(msg.includes('ERR_AUTH'))return reject(new Error('请在 macOS「系统设置 → 隐私与安全性 → 语音识别」中允许 Harmonia 使用语音识别。'));
                if(msg.includes('ERR_UNAVAILABLE'))return reject(new Error('系统语音识别服务暂不可用，请检查 macOS 听写/语音识别设置。'));
                return reject(new Error('语音识别失败：'+(msg.trim()||'请再试一次')));
              }
              resolve(String(stdout||'').trim());
            });
          });
          return {text,engine:'macos-speech'};
        }finally{
          fs.unlink(tmpOut).catch(()=>{});
        }
      }
      if(process.platform==='win32'){
        const psScript=`Add-Type -AssemblyName System.Speech; $rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine; $rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar)); $rec.SetInputToWaveFile($args[0]); $res = $rec.Recognize(); if ($res) { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Write-Output $res.Text }`;
        const text=await new Promise((resolve,reject)=>{
          execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',psScript,tmpWav],{timeout:30000},(err,stdout,stderr)=>{
            if(err)return reject(new Error('Windows 语音识别暂不可用，请确认系统已启用语音识别或直接键入文字指令。'+(stderr?' · '+String(stderr).trim().slice(0,120):'')));
            resolve(String(stdout||'').trim());
          });
        });
        return {text,engine:'windows-speech'};
      }
      throw new Error('当前系统暂未配置本地语音转写引擎，请直接键入文字指令。');
    }finally{
      fs.unlink(tmpWav).catch(()=>{});
    }
  });
  const sanitizeChatMessages=(rawMessages,{stripTools=false,mergeSystemToUser=false,maxMessages=24}={})=>{
    const list=Array.isArray(rawMessages)?rawMessages:[];
    const sysParts=[];
    const body=[];
    for(const m of list){
      if(!m||typeof m!=='object')continue;
      const role=String(m.role||'');
      if(role==='system'){
        const txt=String(m.content??'').trim();
        if(txt)sysParts.push(txt);
        continue;
      }
      if(role==='tool'){
        if(stripTools){
          const txt=String(m.content??'').trim();
          if(txt)body.push({role:'user',content:`[工具执行结果] ${txt.slice(0,500)}`});
        }else{
          body.push({role:'tool',tool_call_id:String(m.tool_call_id||'call_0'),content:String(m.content??'')});
        }
        continue;
      }
      if(role==='assistant'){
        const hasCalls=!stripTools&&Array.isArray(m.tool_calls)&&m.tool_calls.length>0;
        if(hasCalls){
          body.push({
            role:'assistant',
            content:m.content==null?'':String(m.content),
            tool_calls:m.tool_calls.map((c,idx)=>({
              id:String(c.id||`call_${idx}`),
              type:'function',
              function:{name:String(c.function?.name||''),arguments:typeof c.function?.arguments==='string'?c.function.arguments:JSON.stringify(c.function?.arguments||{})}
            }))
          });
        }else{
          let txt=String(m.content??'').trim();
          if(stripTools&&Array.isArray(m.tool_calls)&&m.tool_calls.length){
            const callsText=m.tool_calls.map(c=>`${c.function?.name||'tool'}(${c.function?.arguments||'{}'})`).join('; ');
            txt=txt?`${txt}\n[已调用工具: ${callsText}]`:`[已调用工具: ${callsText}]`;
          }
          if(txt)body.push({role:'assistant',content:txt});
        }
        continue;
      }
      if(role==='user'){
        const txt=String(m.content??'').trim();
        if(txt)body.push({role:'user',content:txt});
      }
    }

    // 保留完整的最新轮次：从 user 边界裁剪，绝不在 tool_calls 与 tool 中间切断
    let trimmed=body;
    if(trimmed.length>maxMessages){
      let cut=trimmed.length-maxMessages;
      while(cut<trimmed.length&&trimmed[cut].role!=='user')cut+=1;
      if(cut<trimmed.length)trimmed=trimmed.slice(cut);
      else trimmed=trimmed.slice(-maxMessages);
    }

    // 清理开头残留的 assistant / 孤立 tool，并合并连续同角色文本消息（严格兼容 Jinja 聊天模板）
    const normalized=[];
    for(const m of trimmed){
      if(!normalized.length&&m.role!=='user')continue;
      if(m.role==='tool'){
        const prev=normalized[normalized.length-1];
        if(!prev||(prev.role!=='tool'&&!(prev.role==='assistant'&&Array.isArray(prev.tool_calls)&&prev.tool_calls.length))){
          continue;
        }
        normalized.push(m);
        continue;
      }
      const prev=normalized[normalized.length-1];
      if(prev&&prev.role===m.role&&!prev.tool_calls&&!m.tool_calls){
        prev.content=`${prev.content}\n${m.content}`.trim();
      }else{
        normalized.push(m);
      }
    }

    const sysText=sysParts.join('\n\n').trim();
    if(mergeSystemToUser){
      if(sysText){
        if(normalized.length&&normalized[0].role==='user'){
          normalized[0]={role:'user',content:`${sysText}\n\n---\n${normalized[0].content}`};
        }else{
          normalized.unshift({role:'user',content:sysText});
        }
      }
      return normalized;
    }
    return sysText?[{role:'system',content:sysText},...normalized]:normalized;
  };
  const readChatResponse=async(response,modelFallback)=>{
    const ctype=String(response.headers.get('content-type')||'').toLowerCase();
    if(!ctype.includes('text/event-stream')||!response.body){
      const body=await response.json();
      const choice=body.choices?.[0];
      if(!choice?.message)throw new Error('模型未返回有效消息。');
      const msg=choice.message;
      const reasoning=String(msg.reasoning_content||msg.reasoning||'');
      return {message:msg,reasoning,usage:body.usage||null,model:body.model||modelFallback};
    }
    const reader=response.body.getReader();
    const decoder=new TextDecoder('utf-8');
    let buffer='';
    let content='';
    let reasoning='';
    let modelName=modelFallback;
    let usage=null;
    const toolMap=new Map();
    let lastEmit=0;
    const emitDelta=(extra={})=>{
      const now=Date.now();
      if(!extra.force&&now-lastEmit<45)return;
      lastEmit=now;
      if(window&&!window.isDestroyed()){
        window.webContents.send('ai:chat-delta',{
          contentLen:content.length,
          reasoningLen:reasoning.length,
          contentTail:content.slice(-260),
          reasoningTail:reasoning.slice(-260),
          content,
          reasoning,
          toolCount:toolMap.size,
          ...extra
        });
      }
    };
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split(/\r?\n/);
      buffer=lines.pop()||'';
      for(const rawLine of lines){
        const line=rawLine.trim();
        if(!line||!line.startsWith('data:'))continue;
        const payload=line.slice(5).trim();
        if(payload==='[DONE]')continue;
        let evt;
        try{evt=JSON.parse(payload);}catch{continue;}
        if(evt.model)modelName=evt.model;
        if(evt.usage)usage=evt.usage;
        const delta=evt.choices?.[0]?.delta;
        if(!delta)continue;
        if(typeof delta.reasoning_content==='string'&&delta.reasoning_content){
          reasoning+=delta.reasoning_content;
          emitDelta({phase:'reasoning'});
        }else if(typeof delta.reasoning==='string'&&delta.reasoning){
          reasoning+=delta.reasoning;
          emitDelta({phase:'reasoning'});
        }
        if(typeof delta.content==='string'&&delta.content){
          content+=delta.content;
          emitDelta({phase:'content'});
        }
        if(Array.isArray(delta.tool_calls)){
          for(const tc of delta.tool_calls){
            const idx=tc.index??0;
            if(!toolMap.has(idx))toolMap.set(idx,{id:tc.id||`call_${idx}`,type:'function',function:{name:'',arguments:''}});
            const entry=toolMap.get(idx);
            if(tc.id)entry.id=tc.id;
            if(tc.function?.name)entry.function.name+=tc.function.name;
            if(tc.function?.arguments)entry.function.arguments+=tc.function.arguments;
            emitDelta({phase:'tool',toolName:entry.function.name});
          }
        }
      }
    }
    emitDelta({phase:'done',force:true});
    const toolCalls=[...toolMap.entries()].sort((a,b)=>a[0]-b[0]).map(([,v])=>v).filter(v=>v.function.name);
    const message={role:'assistant',content:content||'',...(toolCalls.length?{tool_calls:toolCalls}:{})};
    return {message,reasoning,usage,model:modelName};
  };

  handle('ai:chat',async({messages,tools,stream=true})=>{
    const settings=await readSettings();
    if(!settings.model)throw new Error('请先在 AI 设置中配置 DeepSeek、OpenAI 或本机模型的服务地址与模型名称。');
    const base=endpointURL(settings.endpoint);
    const apiKey=await decryptKeySafe(settings,base,{requireForRemote:true});
    const headers={'Content-Type':'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})};
    if(activeAiAbort){try{activeAiAbort.abort();}catch{}}
    const controller=new AbortController();
    activeAiAbort=controller;
    const timeout=setTimeout(()=>controller.abort(),240000);
    const postChat=async(payload)=>fetch(base+'/chat/completions',{method:'POST',headers,body:JSON.stringify(payload),signal:controller.signal});
    try{
      const hasTools=Array.isArray(tools)&&tools.length>0;
      const cleanWithTools=sanitizeChatMessages(messages,{stripTools:false});
      const isReasoner=/reasoner|r1|o1|o3/i.test(String(settings.model||''));
      const maxTokens=isReasoner?6144:4096;
      const basePayload={
        model:settings.model,
        messages:cleanWithTools,
        ...(isReasoner?{}:{temperature:0.45}),
        max_tokens:maxTokens,
        ...(stream?{stream:true,stream_options:{include_usage:true}}:{})
      };
      let response;
      let toolsFallback=false;
      let lastErrText='';

      if(hasTools){
        // 1) 标准 OpenAI/DeepSeek 流式工具调用（带 tool_choice）
        response=await postChat({...basePayload,tools,tool_choice:'auto'});
        // 1b) 若网关不支持 stream_options，去掉 stream_options 重试
        if(!response.ok&&stream&&(response.status===400||response.status===422)){
          const noOpts={...basePayload};delete noOpts.stream_options;
          response=await postChat({...noOpts,tools,tool_choice:'auto'});
        }
        // 2) 部分本机/代理模型不支持 tool_choice 或流式 tools：降级非流式或去 tool_choice 重试
        if(!response.ok&&(response.status===400||response.status===422)){
          lastErrText=(await response.text().catch(()=>'')).slice(0,220);
          response=await postChat({model:settings.model,messages:cleanWithTools,temperature:0.45,max_tokens:maxTokens,tools});
        }
        // 3) 若模型完全不支持 native tools，展平历史并启用文本 JSON 工具协议流式重试
        if(!response.ok&&(response.status===400||response.status===422||response.status===500)){
          lastErrText=(await response.text().catch(()=>'')).slice(0,220);
          toolsFallback=true;
          const flatMsgs=sanitizeChatMessages(messages,{stripTools:true});
          response=await postChat({model:settings.model,messages:flatMsgs,max_tokens:maxTokens,...(stream?{stream:true}:{})});
        }
      }else{
        response=await postChat(basePayload);
        if(!response.ok&&stream&&(response.status===400||response.status===422)){
          const noOpts={...basePayload};delete noOpts.stream_options;
          response=await postChat(noOpts);
        }
      }

      // 4) 终极 400 兼容兜底：部分推理模型不支持 system role / temperature / stream
      if(!response.ok&&(response.status===400||response.status===422)){
        lastErrText=(await response.text().catch(()=>'')).slice(0,220);
        toolsFallback=true;
        const minimalMsgs=sanitizeChatMessages(messages,{stripTools:true,mergeSystemToUser:true});
        response=await postChat({model:settings.model,messages:minimalMsgs,max_tokens:maxTokens});
      }

      if(!response.ok){
        const errText=(await response.text().catch(()=>'')).slice(0,240)||lastErrText;
        throw new Error(`模型服务返回 HTTP ${response.status}${errText?' · '+errText:''}`);
      }
      const parsed=await readChatResponse(response,settings.model);
      return {...parsed,toolsFallback};
    }catch(error){
      if(error?.name==='AbortError')throw new Error('已停止生成');
      throw error;
    }finally{
      clearTimeout(timeout);
      if(activeAiAbort===controller)activeAiAbort=null;
    }
  });
  handle('mcp:status',async()=>({
    running:Boolean(mcpServer&&mcpPort),
    port:mcpPort,
    bridgeFile:mcpBridgePath,
    serverScript:path.join(__dirname,'mcp-server.cjs')
  }));
  ipcMain.on('mcp:reply',(_event,{reqId,result})=>{
    const entry=mcpPending.get(reqId);
    if(!entry)return;
    mcpPending.delete(reqId);
    clearTimeout(entry.timer);
    entry.resolve(result);
  });
  handle('ai:arrange',async({prompt,project})=>{
    const {validateProject,eventsForProject,parseArrangement}=await modelPromise;const p=validateProject(project);const settings=await readSettings();if(!settings.model)throw new Error('请先在设置中填写模型名称和服务地址。');const base=endpointURL(settings.endpoint);const apiKey=await decryptKeySafe(settings,base,{requireForRemote:true});
    const melody=eventsForProject(p,{includeMuted:true}).filter(n=>p.tracks.find(t=>t.id===n.trackId)?.locked).map(n=>({start:n.start,pitch:n.pitch,duration:n.duration,velocity:n.velocity})).slice(0,1024);
    const system='You are an arranger inside a MIDI DAW. Return ONLY a JSON object {"tracks":[{"name":"...","instrument":"keys|pad|bass|drums","notes":[{"start":0,"pitch":60,"duration":1,"velocity":0.65}]}]}. Times and durations are in quarter-note beats. Create 1-4 accompaniment tracks over the requested project length. Keep all notes within project length. Do not rewrite the supplied melody. Drum MIDI: kick 36, snare 38, hi-hat 42. Maximum 2048 notes total. Dynamics must be varied and musical. No code, no markdown.';
    const response=await fetch(base+'/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',...(apiKey?{Authorization:'Bearer '+apiKey}:{})},body:JSON.stringify({model:settings.model,messages:[{role:'system',content:system},{role:'user',content:JSON.stringify({request:String(prompt).slice(0,2000),bpm:p.bpm,bars:p.bars,key:p.root,scale:p.scale,melody})}],temperature:.75,max_tokens:10000}),signal:AbortSignal.timeout(120000)});
    if(!response.ok)throw new Error('模型服务返回 '+response.status+'。请检查地址、模型、额度和密钥。');const body=await response.json();const text=body.choices?.[0]?.message?.content;if(typeof text!=='string'||text.length>2000000)throw new Error('模型响应为空或超出范围。');const tracks=parseArrangement(text,p.bars);return {tracks};
  });
}
function createWindow(){
  allowClose=false;closingDialog=false;dirty=false;projectPath=null;
  const isMac=process.platform==='darwin',isWin=process.platform==='win32';
  const area=screen.getPrimaryDisplay().workAreaSize;
  // 小屏笔记本（例如 1366×768 或高缩放比例）不能让窗口比工作区还大。
  const minWidth=Math.min(1100,Math.max(900,area.width-20));
  const minHeight=Math.min(740,Math.max(560,area.height-20));
  const width=Math.min(1440,Math.max(minWidth,area.width-50));
  const height=Math.min(930,Math.max(minHeight,area.height-55));
  window=new BrowserWindow({width,height,minWidth,minHeight,title:'HARMONIA · 和律',backgroundColor:'#111315',
    ...(isMac?{titleBarStyle:'hiddenInset',trafficLightPosition:{x:16,y:17}}:{}),
    ...(isWin?{titleBarStyle:'hidden',titleBarOverlay:{color:'#181b20',symbolColor:'#e4e7ec',height:48},autoHideMenuBar:true,icon:path.join(__dirname,'../assets/brand/Harmonia.ico')}:{}),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,spellcheck:false}});
  window.loadFile(path.join(__dirname,'../index.html'));
  window.webContents.on('did-finish-load',async()=>{
    const {isProjectPath}=await projectFilePromise;
    const pending=pendingOpenPath||process.argv.slice(1).find(isProjectPath);
    if(pending){pendingOpenPath=null;window.webContents.send('open-path',pending);}
  });
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith('file://'))event.preventDefault();});
  window.on('close',async event=>{if(!dirty||allowClose)return;event.preventDefault();if(closingDialog)return;closingDialog=true;const r=await dialog.showMessageBox(window,{type:'question',message:'保存对这份作品的修改？',detail:'你可以先保存，再关闭这份作品。',buttons:['保存','不保存','取消'],defaultId:0,cancelId:2});closingDialog=false;if(r.response===0)send('save-close');if(r.response===1){allowClose=true;if(quitting)app.quit();else window.close();}if(r.response===2)quitting=false;});
  window.on('closed',()=>{window=null;});
}
function applicationMenuTemplate(){
  const isMac=process.platform==='darwin';
  const file=[{label:'新建作品',accelerator:'CmdOrCtrl+N',click:()=>send('new')},{label:'打开示例曲 · Alice Maestra',click:()=>send('demo')},{label:'打开示例曲 2 · 千灯破晓录（中文×ZUN号）',click:()=>send('demo2')},{label:'打开…',accelerator:'CmdOrCtrl+O',click:()=>send('open')},{label:'保存',accelerator:'CmdOrCtrl+S',click:()=>send('save')},{label:'另存为…',accelerator:'CmdOrCtrl+Shift+S',click:()=>send('save-as')},{type:'separator'},{label:'导入 MIDI…',click:()=>send('import-midi')},{label:'导入旋律音频…',click:()=>send('import-audio')},{type:'separator'},{label:'导出音频… (WAV / MP3 / FLAC / M4A / DSD64)',accelerator:'CmdOrCtrl+R',click:()=>send('export-dialog')},{label:'导出分轨 (Stems)…',click:()=>send('export-stems')},{label:'导出 MIDI…',click:()=>send('export-midi')}];
  const undoRedo=[{label:'撤销',accelerator:'CmdOrCtrl+Z',click:()=>send('undo')},{label:'重做',accelerator:'CmdOrCtrl+Shift+Z',click:()=>send('redo')},{type:'separator'}];
  const selectAll={label:'全选音符',accelerator:'CmdOrCtrl+A',click:()=>send('select-all')};
  const editMac=[...undoRedo,{role:'cut'},{role:'copy'},{role:'paste'},selectAll];
  const editWin=[...undoRedo,{role:'cut',label:'剪切'},{role:'copy',label:'复制'},{role:'paste',label:'粘贴'},selectAll];
  const view=[{label:'智能编曲',accelerator:'CmdOrCtrl+Shift+A',click:()=>send('ai')},{label:'快捷键说明',accelerator:'CmdOrCtrl+/',click:()=>send('help')},{type:'separator'},{role:'togglefullscreen',...(isMac?{}:{label:'切换全屏'})},...(!app.isPackaged?[{role:'toggleDevTools'}]:[])];
  if(isMac)return [
    {label:'HARMONIA · 和律',submenu:[{role:'about'},{type:'separator'},{label:'模型设置…',accelerator:'CmdOrCtrl+,',click:()=>send('settings')},{type:'separator'},{role:'hide'},{role:'hideOthers'},{role:'unhide'},{type:'separator'},{role:'quit'}]},
    {label:'文件',submenu:file},
    {label:'编辑',submenu:editMac},
    {label:'视图',submenu:view},
    {label:'窗口',submenu:[{role:'minimize'},{role:'zoom'},{type:'separator'},{role:'front'}]}
  ];
  return [
    {label:'文件',submenu:[...file,{type:'separator'},{role:'quit',label:'退出'}]},
    {label:'编辑',submenu:editWin},
    {label:'视图',submenu:view},
    {label:'窗口',submenu:[{role:'minimize',label:'最小化'},{role:'close',label:'关闭窗口'}]},
    {label:'帮助',submenu:[{label:'模型设置…',accelerator:'CmdOrCtrl+,',click:()=>send('settings')},{label:'关于 HARMONIA',click:()=>dialog.showMessageBox(window,{type:'info',title:'关于 HARMONIA',message:'HARMONIA · 和律',detail:`版本 ${app.getVersion()}\n作曲、编曲、采样与混音工作站\nElectron ${process.versions.electron} · Chromium ${process.versions.chrome}`})}]}
  ];
}
async function startLiveMcpBridge(){
  if(mcpServer)return;
  mcpToken=crypto.randomBytes(24).toString('hex');
  mcpBridgePath=userFile('mcp-bridge.json');
  const execInRenderer=(tool,args)=>new Promise((resolve,reject)=>{
    if(!window||window.isDestroyed())return reject(new Error('Harmonia 主窗口未打开'));
    const reqId=crypto.randomUUID();
    const timer=setTimeout(()=>{mcpPending.delete(reqId);reject(new Error('实时 DAW 执行超时'));},30000);
    mcpPending.set(reqId,{resolve,reject,timer});
    window.webContents.send('mcp:exec',{reqId,tool,args:args||{}});
  });
  mcpServer=http.createServer((req,res)=>{
    const json=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
    const auth=String(req.headers.authorization||'');
    if(auth!==`Bearer ${mcpToken}`)return json(401,{ok:false,error:'Unauthorized'});
    if(req.method==='GET'&&req.url==='/health'){
      return json(200,{ok:true,version:app.getVersion(),pid:process.pid,connected:Boolean(window&&!window.isDestroyed())});
    }
    if(req.method==='POST'&&req.url==='/exec'){
      let raw='';
      req.on('data',chunk=>{raw+=chunk;if(raw.length>2_000_000)req.destroy();});
      req.on('end',async()=>{
        try{
          const body=JSON.parse(raw||'{}');
          const result=await execInRenderer(String(body.tool||''),body.args||{});
          json(200,result);
        }catch(err){
          json(500,{ok:false,error:String(err?.message||err)});
        }
      });
      return;
    }
    json(404,{ok:false,error:'Not found'});
  });
  await new Promise((resolve)=>{
    mcpServer.listen(0,'127.0.0.1',async()=>{
      const addr=mcpServer.address();
      mcpPort=typeof addr==='object'&&addr?addr.port:0;
      try{await atomicWrite(mcpBridgePath,JSON.stringify({port:mcpPort,token:mcpToken,pid:process.pid,version:app.getVersion()}));}catch{}
      resolve();
    });
    mcpServer.on('error',()=>resolve());
  });
}
function stopLiveMcpBridge(){
  if(mcpServer){try{mcpServer.close();}catch{}mcpServer=null;}
  if(mcpBridgePath){try{require('node:fs').unlinkSync(mcpBridgePath);}catch{}}
}
app.whenReady().then(async()=>{
  if(!ownsInstance)return;
  session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>callback(contents===window?.webContents&&permission==='media'&&(details.mediaTypes||[]).every(x=>x==='audio')));
  audioLibrary=createAudioLibrary(app.getPath('userData'));
  sampleLibrary=createSampleLibrary(app.getPath('userData'));
  fontLibrary=createFontLibrary(app.getPath('userData'));
  setUserFontResolver(async (id)=>{const buffer=await fontLibrary.read(id);return buffer;});
  sfzLibrary=createSfzLibrary(app.getPath('userData'));
  pluginHost=createPluginHost(app.getPath('userData'));
  setSampleResolver(async (key)=>{
    try{return await sampleLibrary.readFile(key);}catch{}
    return sfzLibrary.readSample(key);
  });
  setAudioResolver(async (assetId)=>{const buffer=await audioLibrary.readById(assetId);return buffer;});
  setupIPC();installFontProtocol();
  Menu.setApplicationMenu(Menu.buildFromTemplate(applicationMenuTemplate()));
  if(process.env.KITHARA_QA_REAL==='1'){
    try{
      const qa=require('./qa-closed-loop.cjs');
      const result=await qa.run({app,exportBackgroundJob,validate:async(project)=>(await modelPromise).validateProject(project),
        // QA 绝不写用户数据目录：恢复副本写到临时目录，避免污染真实自动恢复。
        userFile:(name)=>path.join(app.getPath('temp'),'kithara-qa-userdata',name),
        cancelExport:cancelExportJob});
      console.log('===QA===');
      console.log(JSON.stringify(result,null,1));
      try{require('node:fs').writeFileSync('/tmp/kithara-qa.json',JSON.stringify(result,null,1));}catch{}
    }catch(error){
      console.log('===QA===');
      console.log(JSON.stringify({ok:false,error:String(error&&error.stack||error)},null,1));
      try{require('node:fs').writeFileSync('/tmp/kithara-qa.json',JSON.stringify({ok:false,error:String(error&&error.stack||error)},null,1));}catch{}
    }finally{setTimeout(()=>app.exit(0),400);}
    return;
  }
  createWindow();
  startLiveMcpBridge().catch(()=>{});
  app.on('activate',()=>{if(!window)createWindow();});
});
app.on('window-all-closed',()=>{if(process.env.KITHARA_QA_REAL!=='1')app.quit();});
app.on('before-quit',()=>{quitting=true;stopLiveMcpBridge();try{diffsinger.stopDaemon?.();}catch{}});
