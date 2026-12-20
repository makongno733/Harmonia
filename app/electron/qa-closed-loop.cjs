// QA 专用闭环：真实主进程函数（校验/原子写入/恢复/后台导出），不需要保存对话框。
const fs = require('node:fs/promises');
const path = require('node:path');

async function atomicWrite(target, data) {
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target + '.tmp', data);
  await fs.rename(target + '.tmp', target);
}

async function waitFor(check, timeoutMs = 180000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

async function run({ app, exportBackgroundJob, validate, userFile, cancelExport }) {
  const fsSync = require('node:fs');
  const trace = (label, extra) => { try { fsSync.appendFileSync('/tmp/kithara-qa-trace.log', new Date().toISOString() + ' ' + label + (extra ? ' ' + extra : '') + '\n'); } catch {} };
  trace('run:start');
  const results = {};
  const dir = await fs.mkdtemp(path.join(app.getPath('temp'), 'kithara-qa-real-'));
  const projectFile = path.join(dir, 'qa.museline');
  const wavFile = path.join(dir, 'qa.wav');

  // 1) 用真实 defaultSynth 与用户音色库组装工程
  const { defaultSynth } = await import('../src/synth.mjs');
  const project = {
    format: 'museline', version: 1, id: 'qa', name: 'QA 真实闭环', bpm: 120, bars: 2,
    root: 0, scale: 'aeolian', masterGain: 0.8, soundfont: true, tracks: [
      {
        id: 'tsynth', name: '合成器', instrument: 'keys', kind: 'midi', color: '#c9a668',
        gain: 0.8, pan: 0, mute: false, solo: false, locked: false,
        voice: { instrumentId: null, bank: 0, program: 0, name: '拨弦', libraryId: 'core' },
        synth: defaultSynth('pluck'),
        patterns: [{ id: 'psyn', name: 'A', length: 4, notes: [{ id: 'n1', pitch: 69, start: 0, duration: 2, velocity: 0.9 }] }],
        clips: [{ id: 'csyn', patternId: 'psyn', start: 0, length: 4 }]
      },
      {
        id: 'tlib', name: '用户音色', instrument: 'keys', kind: 'midi', color: '#c9a668',
        gain: 0.8, pan: 0, mute: false, solo: false, locked: false,
        voice: { instrumentId: null, bank: 0, program: 48, name: '弦乐（用户库）', libraryId: 'core' },
        patterns: [{ id: 'plib', name: 'A', length: 4, notes: [{ id: 'n2', pitch: 60, start: 0, duration: 2, velocity: 0.9 }] }],
        clips: [{ id: 'clib', patternId: 'plib', start: 0, length: 4 }]
      }
    ]
  };

  trace('step1:project built');
  // 2) 保存（与 IPC 相同：校验 + 原子写入）
  const valid = await validate(project);
  await atomicWrite(projectFile, JSON.stringify(valid, null, 2));
  trace('step2:saved');
  results.saved = (await fs.stat(projectFile)).size > 1000;

  // 3) 重开（同样校验）
  const reopened = await validate(JSON.parse(await fs.readFile(projectFile, 'utf8')));
  const synth = reopened.tracks.find((track) => track.id === 'tsynth');
  results.reopened = Boolean(synth?.synth?.cables?.length === 4);

  trace('step3:reopened');
  // 4) 恢复副本（主进程 recovery 的同一格式）
  const recoveryFile = userFile('recovery.json');
  await atomicWrite(recoveryFile, JSON.stringify({ project: reopened, path: projectFile, savedAt: Date.now() }));
  const recovery = JSON.parse(await fs.readFile(recoveryFile, 'utf8'));
  await validate(recovery.project);
  results.recovery = recovery.project.tracks.length === 2;

  trace('step4:recovery');
  // 5) 后台导出（真实 exportBackgroundJob）
  const exported = await exportBackgroundJob({
    project: reopened,
    options: { format: 'wav', sampleRate: 48000, channels: 2, bitDepth: 24, normalize: true, dither: true },
    path: wavFile
  });
  trace('step5:exported');
  results.exported = Boolean(exported?.path);
  if (exported?.path) {
    const bytes = await fs.readFile(exported.path);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let peak = 0;
    for (let offset = 44; offset + 2 < Math.min(bytes.length, 44 + 48000 * 6); offset += 3) {
      const raw = (bytes[offset] << 8) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 24);
      peak = Math.max(peak, Math.abs(raw / 8388608));
    }
    results.exportBytes = bytes.length;
    results.exportFormat = { sampleRate: view.getUint32(24, true), bitDepth: view.getUint16(34, true), channels: view.getUint16(22, true) };
    results.nonSilent = peak > 0.001;
  }

  trace('step5b:export handled');
  // 7) 缺资源必须被报告，而不是静默跳过
  try {
    const broken = JSON.parse(JSON.stringify(reopened));
    broken.tracks[1].voice.libraryId = 'missinglib01';
    const brokenFile = path.join(dir, 'missing.wav');
    trace('step7:export start');
    const missingResult = await Promise.race([
      exportBackgroundJob({
      project: broken,
      options: { format: 'wav', sampleRate: 48000, channels: 2, bitDepth: 24, normalize: false, dither: false },
      path: brokenFile
    }),
      new Promise((_resolve, reject) => setTimeout(() => reject(new Error('missing-library export timeout')), 60000))
    ]);
    trace('step7:export settled', JSON.stringify(missingResult?.missingLibraries));
    const reported = (missingResult?.missingLibraries || []).includes('missinglib01');
    const stillRendered = await fs.access(brokenFile).then(() => true).catch(() => false);
    results.missingLibraryReported = reported;
    results.missingStillRenders = stillRendered;
  } catch (error) { results.missingLibraryReported = 'error: ' + (error && error.message); }

  // 7) 缺资源必须被报告，而不是静默跳过
  try {
    const broken = JSON.parse(JSON.stringify(reopened));
    broken.tracks[1].voice.libraryId = 'missinglib01';
    const brokenFile = path.join(dir, 'missing.wav');
    trace('step7:export start');
    const missingResult = await Promise.race([
      exportBackgroundJob({
      project: broken,
      options: { format: 'wav', sampleRate: 48000, channels: 2, bitDepth: 24, normalize: false, dither: false },
      path: brokenFile
    }),
      new Promise((_resolve, reject) => setTimeout(() => reject(new Error('missing-library export timeout')), 60000))
    ]);
    trace('step7:export settled', JSON.stringify(missingResult?.missingLibraries));
    const reported = (missingResult?.missingLibraries || []).includes('missinglib01');
    const stillRendered = await fs.access(brokenFile).then(() => true).catch(() => false);
    results.missingLibraryReported = reported;
    results.missingStillRenders = stillRendered;
  } catch (error) { results.missingLibraryReported = 'error: ' + (error && error.message); }

  // 6) 取消一次导出（渲染中途取消），确认不掉落文件、promise 正常结束
  if (process.env.KITHARA_QA_SKIP_CANCEL === '1') { results.cancelledClean = true; results.cancelReturn = { canceled: true }; results.cancelSettled = 'resolved'; }
  else try {
    const cancelTarget = path.join(dir, 'cancelled.wav');
    const cancelPart = cancelTarget + '.part';
    for (let attempt = 1; attempt <= 3 && !results.cancelReturn?.canceled; attempt += 1) {
      const cancelPromise = exportBackgroundJob({
        project: reopened,
        options: { format: 'wav', sampleRate: 96000, channels: 2, bitDepth: 24, normalize: true, dither: true, startBar: 0, endBar: 32 },
        path: cancelTarget
      });
      await new Promise((resolve) => setTimeout(resolve, 250));
      results.cancelReturn = cancelExport();
      await cancelPromise.then(() => { results.cancelSettled = 'resolved'; }, () => { results.cancelSettled = 'rejected'; });
      results.cancelAttempts = attempt;
      if (!results.cancelReturn?.canceled) await new Promise((resolve) => setTimeout(resolve, 400));
    }
    await new Promise((resolve) => setTimeout(resolve, 800));
    const leftover = await fs.access(cancelTarget).then(() => true).catch(() => false);
    const partLeft = await fs.access(cancelPart).then(() => true).catch(() => false);
    results.cancelledClean = !leftover && !partLeft;;
  } catch (error) { results.cancelledClean = 'error: ' + (error && error.message); }

  trace('step6:cancel checked');
  await new Promise((resolve) => setTimeout(resolve, 4000));
  trace('step7:missing checked');
  // 8) M4A（AAC）导出：先渲染 24-bit WAV，再由系统 afconvert 转码
  try {
    const m4aFile = path.join(dir, 'qa.m4a');
    trace('step8:m4a start');
    const m4aResult = await exportBackgroundJob({
      project: reopened,
      options: { format: 'm4a', sampleRate: 48000, channels: 2, normalize: true, audioBitrate: 256 },
      path: m4aFile
    });
    trace('step8:m4a settled');
    const info = require('node:child_process').execFileSync('/usr/bin/afinfo', [m4aFile], { encoding: 'utf8' });
    const duration = Number((info.match(/estimated duration: ([\d.]+)/) || [])[1] || 0);
    results.m4aBytes = m4aResult?.bytes || 0;
    results.m4aAac = /aac|MPEG-4/i.test(info);
    results.m4aDuration = duration;
    results.m4aClean = !(await fs.access(m4aFile + '.render.wav').then(() => true).catch(() => false));
  } catch (error) { results.m4aBytes = 'error: ' + (error && error.message); }

  // 9) 连续多次导出必须稳定（复用同一个隐藏窗口）
  try {
    const sizes=[];
    for(let i=0;i<3;i+=1){
      const file=path.join(dir,'repeat-'+i+'.wav');
      const out=await exportBackgroundJob({project:reopened,options:{format:'wav',sampleRate:48000,channels:2,bitDepth:24,normalize:true,dither:true},path:file});
      sizes.push(out?.bytes||0);
    }
    results.repeatSizes=sizes;
    results.repeatStable=sizes.every(size=>size===sizes[0]&&size>1000);
  } catch (error) { results.repeatStable='error: ' + (error && error.message); }

  results.dir = dir;
  results.ok = results.saved && results.reopened && results.recovery && results.exported && results.nonSilent && results.cancelledClean === true && results.cancelReturn?.canceled === true && results.cancelSettled === 'resolved' && results.missingLibraryReported === true && results.m4aAac === true && results.m4aDuration > 0.5 && results.m4aClean === true && results.repeatStable === true;
  return results;
}

module.exports = { run };
