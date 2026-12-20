// 验收：主进程 DiffSinger 服务能探测环境、真实渲染一段日语与一段中文拼音。
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const diffsinger = require('../electron/diffsinger.cjs');

(async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'kithara-ds-user-'));
  const report = { steps: [] };
  const probed = await diffsinger.probe(userData);
  report.probe = { available: probed.available, problems: probed.problems, python: probed.python, voicebank: probed.voicebank };
  if (!probed.available) {
    console.log(JSON.stringify({ ok: false, report }, null, 1));
    process.exit(1);
  }
  const cases = [
    { name: 'ja', language: 'ja', notes: [{ lyric: 'あ', pitch: 60, duration: 0.5 }, { lyric: 'か', pitch: 62, duration: 0.5 }, { lyric: 'さ', pitch: 64, duration: 0.6 }] },
    { name: 'zh', language: 'zh', notes: [{ lyric: 'ni', pitch: 60, duration: 0.5 }, { lyric: 'hao', pitch: 64, duration: 0.6 }] }
  ];
  for (const testCase of cases) {
    const started = Date.now();
    const result = await diffsinger.render({ userData, spec: { language: testCase.language, notes: testCase.notes } });
    const bytes = Buffer.from(result.bytes);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let peak = 0;
    for (let i = 0; i + 1 < (bytes.length - 44) / 2; i += 1) {
      const value = Math.abs(view.getInt16(44 + i * 2, true)) / 32768;
      if (value > peak) peak = value;
    }
    report.steps.push({ name: testCase.name, bytes: bytes.length, seconds: +((bytes.length - 44) / 2 / 44100).toFixed(2), peak: +peak.toFixed(3), ms: Date.now() - started, log: result.log });
  }
  // 缓存：同一段再渲染一次应命中，改歌词后失效
  const fresh = { language: 'ja', notes: [{ lyric: 'い', pitch: 67, duration: 0.5 }, { lyric: 'ろ', pitch: 69, duration: 0.5 }] };
  const cold = await diffsinger.render({ userData, spec: fresh });
  const warm = await diffsinger.render({ userData, spec: fresh });
  const changed = await diffsinger.render({ userData, spec: { language: 'ja', notes: [{ lyric: 'は', pitch: 67, duration: 0.5 }, { lyric: 'ろ', pitch: 69, duration: 0.5 }] } });
  report.cache = { first: Boolean(cold.cached), second: Boolean(warm.cached), changed: Boolean(changed.cached), stats: warm.stats };
  // 英语 / 法语 / 中文（走 G2P）也要能出真实音频
  const extra = [
    { name: 'en', language: 'en', notes: [{ lyric: 'hello', pitch: 60, duration: 0.45 }, { lyric: 'world', pitch: 62, duration: 0.55 }] },
    { name: 'fr', language: 'fr', notes: [{ lyric: 'bonjour', pitch: 60, duration: 0.6 }, { lyric: 'monde', pitch: 62, duration: 0.5 }] },
    { name: 'zh2', language: 'zh', notes: [{ lyric: 'zhong', pitch: 60, duration: 0.5 }, { lyric: 'guo', pitch: 64, duration: 0.6 }] }
  ];
  for (const testCase of extra) {
    const result = await diffsinger.render({ userData, spec: { language: testCase.language, notes: testCase.notes } });
    const bytes = Buffer.from(result.bytes);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let peak = 0;
    for (let i = 0; i + 1 < (bytes.length - 44) / 2; i += 1) peak = Math.max(peak, Math.abs(view.getInt16(44 + i * 2, true)) / 32768);
    report.steps.push({ name: testCase.name, bytes: bytes.length, seconds: +((bytes.length - 44) / 2 / 44100).toFixed(2), peak: +peak.toFixed(3), cached: Boolean(result.cached) });
  }

  // 磁盘缓存：同一段在「新进程」里也应命中（内存缓存不共享）
  const { execFileSync } = require('node:child_process');
  const specJson = JSON.stringify({ language: 'ja', notes: cases[0].notes });
  const childCode = [
    'const diffsinger = require(' + JSON.stringify(path.join(__dirname, '..', 'electron', 'diffsinger.cjs')) + ');',
    '(async () => {',
    '  const result = await diffsinger.render({ userData: ' + JSON.stringify(userData) + ', spec: ' + specJson + ' });',
    '  console.log(JSON.stringify({ cached: Boolean(result.cached), source: result.source }));',
    '})();'
  ].join('\n');
  const childOut = execFileSync(process.execPath, ['-e', childCode], { encoding: 'utf8' });
  report.diskCache = JSON.parse(childOut.trim().split('\n').pop());

  const phrase = { language: 'ja', notes: [{ lyric: 'あ', pitch: 60, duration: 0.8 }, { lyric: 'あ', pitch: 67, duration: 0.8 }] };
  const dry = await diffsinger.render({ userData, spec: phrase });
  const expressive = { ...phrase, expression: { portamento: 0.24, vibrato: 0.8, vibratoRate: 5.4 } };
  const wet = await diffsinger.render({ userData, spec: expressive });
  const repeated = await diffsinger.render({ userData, spec: expressive });
  report.expression = {
    changesAudio: !Buffer.from(dry.bytes).equals(Buffer.from(wet.bytes)),
    sameDuration: dry.bytes.length === wet.bytes.length,
    rerendered: !wet.cached && dry.key !== wet.key,
    hit: repeated.cached && Buffer.from(wet.bytes).equals(Buffer.from(repeated.bytes))
  };
  if (process.env.KITHARA_DS_AB_OUTPUT) {
    const dir = process.env.KITHARA_DS_AB_OUTPUT;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'chiaki-pitch-off.wav'), dry.bytes);
    fs.writeFileSync(path.join(dir, 'chiaki-pitch-on.wav'), wet.bytes);
  }

  const ok = Object.values(report.expression).every(Boolean) && report.steps.length === 5 && report.diskCache.cached === true && report.diskCache.source === 'disk' && report.cache.first === false && report.cache.second === true && report.cache.changed === false && report.steps.every((step) => step.peak > 0.05 && step.bytes > 20000);
  console.log(JSON.stringify({ ok, report }, null, 1));
  process.exit(ok ? 0 : 1);
})().catch((error) => {
  console.error(JSON.stringify({ ok: false, error: String(error && error.message) }, null, 1));
  process.exit(1);
});
