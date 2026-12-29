// HARMONIA · 免 Python 原生 ONNX DiffSinger 神经歌声推理引擎（基于 onnxruntime-node）
// 100% 脱离 Python / venv 依赖：自动发现任意 OpenUtau DiffSinger 声库（phonemes.json / acoustic.onnx / vocoder.onnx / dsdict-*.yaml / .emb），
// 在 Electron 主进程直接以多线程原生 C++ ONNX Runtime 推理出 44.1 kHz WAV。

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let ort = null;
let ortLoadError = null;
function loadOrt() {
  if (ort) return ort;
  if (ortLoadError) return null;
  try {
    ort = require('onnxruntime-node');
    return ort;
  } catch (err) {
    ortLoadError = err;
    return null;
  }
}

const SAMPLE_RATE = 44100;
const HOP = 512;
const FPS = SAMPLE_RATE / HOP; // 86.1328125 fps

const KANA = {
  'あ':'a','い':'i','う':'u','え':'e','お':'o',
  'か':'k a','き':'k i','く':'k u','け':'k e','こ':'k o',
  'さ':'s a','し':'sh i','す':'s u','せ':'s e','そ':'s o',
  'た':'t a','ち':'ch i','つ':'ts u','て':'t e','と':'t o',
  'な':'n a','に':'n i','ぬ':'n u','ね':'n e','の':'n o',
  'は':'h a','ひ':'h i','ふ':'f u','へ':'h e','ほ':'h o',
  'ま':'m a','み':'m i','む':'m u','め':'m e','も':'m o',
  'や':'y a','ゆ':'y u','よ':'y o',
  'ら':'r a','り':'r i','る':'r u','れ':'r e','ろ':'r o',
  'わ':'w a','を':'o','ん':'N',
  'が':'g a','ぎ':'g i','ぐ':'g u','げ':'g e','ご':'g o',
  'ざ':'z a','じ':'j i','ず':'z u','ぜ':'z e','ぞ':'z o',
  'だ':'d a','ぢ':'j i','づ':'z u','で':'d e','ど':'d o',
  'ば':'b a','び':'b i','ぶ':'b u','べ':'b e','ぼ':'b o',
  'ぱ':'p a','ぴ':'p i','ぷ':'p u','ぺ':'p e','ぽ':'p o'
};
const SMALL = { 'ゃ':'y a','ゅ':'y u','ょ':'y o' };
const ROMAJI = {
  a:'a',i:'i',u:'u',e:'e',o:'o',ka:'k a',ki:'k i',ku:'k u',ke:'k e',ko:'k o',
  sa:'s a',shi:'sh i',su:'s u',se:'s e',so:'s o',ta:'t a',chi:'ch i',tsu:'ts u',te:'t e',to:'t o',
  na:'n a',ni:'n i',nu:'n u',ne:'n e',no:'n o',ha:'h a',hi:'h i',fu:'f u',he:'h e',ho:'h o',
  ma:'m a',mi:'m i',mu:'m u',me:'m e',mo:'m o',ya:'y a',yu:'y u',yo:'y o',
  ra:'r a',ri:'r i',ru:'r u',re:'r e',ro:'r o',wa:'w a',n:'N',
  ga:'g a',gi:'g i',gu:'g u',ge:'g e',go:'g o',za:'z a',ji:'j i',zu:'z u',ze:'z e',zo:'z o',
  da:'d a',de:'d e',do:'d o',ba:'b a',bi:'b i',bu:'b u',be:'b e',bo:'b o',
  pa:'p a',pi:'p i',pu:'p u',pe:'p e',po:'p o'
};

function kataToHira(text) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    out += (c >= 0x30a1 && c <= 0x30f6) ? String.fromCharCode(c - 0x60) : text[i];
  }
  return out;
}

function unit(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : fallback;
}

function walkFiles(dir, maxDepth = 4, depth = 0, out = []) {
  if (depth > maxDepth) return out;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const full = path.join(dir, ent.name);
    if (ent.isFile()) out.push(full);
    else if (ent.isDirectory()) walkFiles(full, maxDepth, depth + 1, out);
  }
  return out;
}

function discoverVoicebankFiles(rootDir) {
  if (!rootDir || !fs.existsSync(rootDir)) return null;
  const files = walkFiles(rootDir, 3);
  const rel = (f) => path.relative(rootDir, f).replace(/\\/g, '/').toLowerCase();
  const findFirst = (predicates) => {
    for (const pred of predicates) {
      const hit = files.find((f) => pred(rel(f), path.basename(f).toLowerCase()));
      if (hit) return hit;
    }
    return null;
  };
  const acoustic = findFirst([
    (r) => r === 'files/acoustic.onnx' || r === 'acoustic.onnx',
    (_r, b) => b.includes('acoustic') && b.endsWith('.onnx')
  ]);
  const vocoder = findFirst([
    (r, b) => (r.startsWith('dsvocoder/') || r.startsWith('vocoder/')) && b.endsWith('.onnx'),
    (_r, b) => (b.includes('vocoder') || b.includes('hifigan') || b.includes('nsf')) && b.endsWith('.onnx')
  ]);
  const phonemes = findFirst([
    (r) => r === 'files/phonemes.json' || r === 'phonemes.json',
    (_r, b) => b === 'phonemes.json'
  ]);
  const languages = findFirst([
    (r) => r === 'files/languages.json' || r === 'languages.json',
    (_r, b) => b === 'languages.json'
  ]);
  const embed = findFirst([
    (r, b) => r.startsWith('embeds/') && b.endsWith('.emb'),
    (_r, b) => b.endsWith('.emb')
  ]);
  const lv = findFirst([
    (r) => r === 'files/linguistic-variance.onnx' || r === 'linguistic-variance.onnx'
  ]);
  const variance = findFirst([
    (r) => r === 'files/variance.onnx' || r === 'variance.onnx'
  ]);
  const phonemesVariance = findFirst([
    (r) => r === 'files/phonemes-variance.json' || r === 'phonemes-variance.json'
  ]);
  if (!acoustic || !vocoder || !phonemes) return null;
  return { root: rootDir, acoustic, vocoder, phonemes, languages, embed, lv, variance, phonemesVariance };
}

const sessionCache = new Map();
const dsdictCache = new Map();

async function getSessions(rootDir) {
  if (sessionCache.has(rootDir)) return sessionCache.get(rootDir);
  const runtime = loadOrt();
  if (!runtime) throw new Error('onnxruntime-node 不可用：' + (ortLoadError?.message || '未安装'));
  const files = discoverVoicebankFiles(rootDir);
  if (!files) throw new Error('声库缺少 acoustic.onnx / vocoder.onnx / phonemes.json：' + rootDir);

  const threads = Math.min(8, Math.max(2, os.cpus().length || 4));
  const opts = {
    executionProviders: ['cpu'],
    intraOpNumThreads: threads,
    interOpNumThreads: 2,
    graphOptimizationLevel: 'all'
  };

  const phon = JSON.parse(fs.readFileSync(files.phonemes, 'utf8'));
  const langs = files.languages ? JSON.parse(fs.readFileSync(files.languages, 'utf8')) : { ja: 0 };
  let embed = null;
  if (files.embed) {
    const raw = fs.readFileSync(files.embed);
    embed = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
  }

  const acoustic = await runtime.InferenceSession.create(files.acoustic, opts);
  const vocoder = await runtime.InferenceSession.create(files.vocoder, opts);
  const bundle = {
    files,
    phon,
    langs,
    embed,
    acoustic,
    acousticInputs: new Set(acoustic.inputNames),
    vocoder,
    lv: null,
    lvInputs: new Set(),
    variance: null,
    varInputs: new Set(),
    phonV: null,
    invPhon: null
  };

  if (files.lv && files.variance && files.phonemesVariance) {
    bundle.phonV = JSON.parse(fs.readFileSync(files.phonemesVariance, 'utf8'));
    bundle.invPhon = new Map(Object.entries(phon).map(([k, v]) => [v, k]));
    bundle.lv = await runtime.InferenceSession.create(files.lv, opts);
    bundle.lvInputs = new Set(bundle.lv.inputNames);
    bundle.variance = await runtime.InferenceSession.create(files.variance, opts);
    bundle.varInputs = new Set(bundle.variance.inputNames);
  }

  sessionCache.set(rootDir, bundle);
  return bundle;
}

function loadDsdict(rootDir, language) {
  const key = `${rootDir}::${language}`;
  if (dsdictCache.has(key)) return dsdictCache.get(key);
  const entries = new Map();
  const vowels = new Set();
  const candidates = [
    path.join(rootDir, 'dsdur', `dsdict-${language}.yaml`),
    path.join(rootDir, 'dsdur', 'dsdict.yaml'),
    path.join(rootDir, `dsdict-${language}.yaml`)
  ];
  const file = candidates.find((p) => fs.existsSync(p));
  if (file) {
    const text = fs.readFileSync(file, 'utf8');
    const entryRe = /-\s*\{grapheme:\s*"?([^",}]+)"?\s*,\s*phonemes:\s*\[([^\]]*)\]\}/;
    const symRe = /-\s*\{symbol:\s*([^,\s}]+)\s*,\s*type:\s*([^,\s}]+)\}/;
    for (const line of text.split(/\r?\n/)) {
      const m = entryRe.exec(line);
      if (m) {
        const g = m[1].trim();
        const phs = m[2].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        if (g && phs.length && !entries.has(g)) entries.set(g, phs);
        continue;
      }
      const s = symRe.exec(line);
      if (s) {
        const sym = s[1].trim();
        const typ = s[2].trim().toLowerCase();
        if (typ === 'vowel' || typ === 'diphthong' || typ === 'glide') vowels.add(sym);
      }
    }
  }
  const res = { entries, vowels };
  dsdictCache.set(key, res);
  return res;
}

function phonemesFallback(lyric, language) {
  const text = String(lyric || '').trim();
  if (!text) return ['SP'];
  if (language === 'ja') {
    const hira = kataToHira(text);
    let allKana = true;
    for (const ch of hira) if (!KANA[ch] && !SMALL[ch]) { allKana = false; break; }
    if (allKana) {
      const seq = [];
      for (let i = 0; i < hira.length; i++) {
        const ch = hira[i];
        if (i + 1 < hira.length && SMALL[hira[i + 1]]) {
          const base = KANA[ch] || '';
          const cons = base ? base.split(' ')[0] : '';
          seq.push(...`${cons} ${SMALL[hira[i + 1]]}`.trim().split(' '));
          i += 1;
          continue;
        }
        seq.push(...(KANA[ch] || 'a').split(' '));
      }
      return seq.length ? seq : ['SP'];
    }
    const low = text.toLowerCase();
    if (ROMAJI[low]) return ROMAJI[low].split(' ');
    const seq = [];
    let i = 0;
    while (i < low.length) {
      let matched = false;
      for (const sz of [3, 2, 1]) {
        const piece = low.slice(i, i + sz);
        if (ROMAJI[piece]) { seq.push(...ROMAJI[piece].split(' ')); i += sz; matched = true; break; }
      }
      if (!matched) i += 1;
    }
    return seq.length ? seq : ['SP'];
  }
  if (language === 'zh') {
    const initials = ['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w'];
    const plain = text.toLowerCase().replace(/[^a-z]/g, '');
    const init = initials.find((it) => plain.startsWith(it)) || '';
    const fin = plain.slice(init.length) || plain;
    const seq = [...(init ? [init] : []), ...(fin ? [fin] : [])];
    return seq.length ? seq : ['a'];
  }
  return [text.toLowerCase()];
}

function allocateFrames(weights, frames) {
  const count = weights.length;
  if (!count) return [];
  if (frames < count) return new Array(count).fill(1);
  const sum = weights.reduce((a, b) => a + b, 0);
  const quotas = weights.map((w) => (w / sum) * (frames - count));
  const alloc = quotas.map((q) => Math.floor(q) + 1);
  let left = frames - alloc.reduce((a, b) => a + b, 0);
  if (left > 0) {
    const order = quotas.map((q, i) => ({ i, frac: q % 1 })).sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (let k = 0; k < left; k++) alloc[order[k].i] += 1;
  }
  return alloc;
}

function naturalAllocateFrames(keys, frames, vowelSet) {
  const count = keys.length;
  if (count <= 1) return count === 1 ? [frames] : [];
  if (frames <= count) return new Array(count).fill(1);
  const vowelBare = new Set(['a','i','u','e','o','N','aa','ah','ax','ae','ao','eh','er','ey','ih','iy','ow','uh','uw','ai','ei','ou','ia','ie','iE','io','iu','ua','uo','ui','v','vE','an','en','in','un','ang','eng','ing','ong','U','I']);
  const isVowel = (sym) => vowelSet.has(sym) || vowelBare.has(sym.split('/').pop());
  let vIdx = keys.map((k, i) => (isVowel(k) ? i : -1)).filter((i) => i >= 0);
  if (!vIdx.length) vIdx = [count - 1];
  const vSet = new Set(vIdx);
  const alloc = new Array(count).fill(0);
  const consMax = Math.max(1, Math.floor(frames * 0.22));
  let used = 0;
  for (let i = 0; i < count; i++) {
    if (vSet.has(i)) continue;
    const bare = keys[i].split('/').pop();
    const target = ['y', 'w', 'r', 'l', 'cl'].includes(bare) ? 3 : 5;
    alloc[i] = Math.max(1, Math.min(target, consMax));
    used += alloc[i];
  }
  if (used > frames - vIdx.length) {
    const scale = Math.max(0.1, (frames - vIdx.length) / Math.max(1, used));
    used = 0;
    for (let i = 0; i < count; i++) {
      if (!vSet.has(i)) {
        alloc[i] = Math.max(1, Math.round(alloc[i] * scale));
        used += alloc[i];
      }
    }
    while (used > frames - vIdx.length) {
      for (let i = 0; i < count && used > frames - vIdx.length; i++) {
        if (!vSet.has(i) && alloc[i] > 1) { alloc[i] -= 1; used -= 1; }
      }
    }
  }
  const rem = Math.max(vIdx.length, frames - used);
  const perV = Math.floor(rem / vIdx.length);
  const extra = rem - perV * vIdx.length;
  vIdx.forEach((vi, pos) => { alloc[vi] = perV + (pos === vIdx.length - 1 ? extra : 0); });
  return alloc;
}

function sampleCurve(points, progress, minVal, maxVal, fallback) {
  if (!Array.isArray(points) || !points.length) return null;
  const ordered = points
    .slice(0, 65)
    .filter((pt) => Number.isFinite(pt?.at) && Number.isFinite(pt?.value))
    .map((pt) => [Math.max(0, Math.min(1, pt.at)), Math.max(minVal, Math.min(maxVal, pt.value))])
    .sort((a, b) => a[0] - b[0]);
  if (!ordered.length) return null;
  const out = new Float32Array(progress.length);
  for (let i = 0; i < progress.length; i++) {
    const p = progress[i];
    if (p <= ordered[0][0]) { out[i] = ordered[0][1]; continue; }
    if (p >= ordered[ordered.length - 1][0]) { out[i] = ordered[ordered.length - 1][1]; continue; }
    let j = 1;
    while (j < ordered.length - 1 && ordered[j][0] < p) j++;
    const [x0, y0] = ordered[j - 1];
    const [x1, y1] = ordered[j];
    out[i] = x1 > x0 ? y0 + ((p - x0) / (x1 - x0)) * (y1 - y0) : y1;
  }
  return out;
}

function buildPitchCurve(noteFrames, expression = {}) {
  const bounded = (k, max) => {
    const v = Number(expression?.[k] ?? 0);
    return Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
  };
  const portamento = bounded('portamento', 0.5);
  const vibrato = bounded('vibrato', 2.0);
  const rate = bounded('vibratoRate', 12.0);
  const autoScoop = Boolean(expression?.autoScoop);
  const scoopSemis = Number(expression?.scoopSemis || 0);
  const scoopSec = Math.max(0, Math.min(0.12, Number(expression?.scoopSec || 0)));
  const overshoot = Math.max(0, Math.min(0.8, Number(expression?.overshoot || 0)));
  const fallSemis = Number(expression?.fallSemis || 0);

  const totalFrames = noteFrames.reduce((a, b) => a + b.frames, 0);
  const f0 = new Float32Array(totalFrames);
  let cursor = 0;
  let prevMidi = null;
  let prevRest = true;

  for (let idx = 0; idx < noteFrames.length; idx++) {
    const item = noteFrames[idx];
    const frames = item.frames;
    const midi = item.midi;
    const isRest = Boolean(item.rest);
    const nextRest = idx + 1 >= noteFrames.length || Boolean(noteFrames[idx + 1].rest);
    const pit = Math.max(-12, Math.min(12, Number(item.pit || 0)));
    const vibBase = Math.max(0, Math.min(2, item.vib != null ? Number(item.vib) : 1));
    const durSec = Math.max(1e-3, frames / FPS);
    const progress = new Float32Array(frames);
    for (let k = 0; k < frames; k++) progress[k] = k / frames;
    const vibCurve = sampleCurve(item.vibCurve, progress, 0, 2, vibBase);
    const pitCurve = sampleCurve(item.pitCurve, progress, -2, 2, null);

    for (let k = 0; k < frames; k++) {
      const t = k / FPS;
      const prog = progress[k];
      let p = midi;
      if (!isRest && prevMidi !== null && !prevRest && prevMidi !== midi && portamento) {
        const glide = Math.min(portamento, 0.55 * durSec);
        const u = Math.min(1, t / glide);
        const smooth = u * u * (3 - 2 * u);
        p += (prevMidi - midi) * (1 - smooth);
      }
      if (!isRest && autoScoop && scoopSemis && scoopSec > 0 && durSec >= 0.16 && !pitCurve) {
        const leap = (prevMidi !== null && !prevRest) ? (midi - prevMidi) : 0;
        if (prevRest || leap >= 3) {
          const effSec = Math.min(scoopSec, durSec * 0.24);
          const effSemi = prevRest ? scoopSemis : Math.max(-2.6, scoopSemis * (0.78 + Math.min(0.42, leap * 0.06)));
          const tsc = Math.max(0, Math.min(1, t / Math.max(1e-4, effSec)));
          p += effSemi * Math.pow(1 - tsc, 2.4);
          if (overshoot && leap >= 3 && t >= effSec * 0.7 && t < effSec * 1.8) {
            const pov = Math.max(0, Math.min(1, (t - effSec * 0.7) / Math.max(1e-4, effSec * 1.1)));
            p += overshoot * Math.sin(Math.PI * pov);
          }
        }
      }
      if (!isRest && vibrato && rate) {
        const pt = Math.max(0, t - 0.14);
        const env = Math.min(1, pt / 0.09);
        const vs = vibCurve ? vibCurve[k] : vibBase;
        p += vibrato * vs * env * Math.sin(2 * Math.PI * rate * pt);
      }
      if (pitCurve) {
        p += pitCurve[k];
      } else if (pit) {
        const start = durSec * 0.45;
        const ramp = Math.max(0, Math.min(1, (t - start) / Math.max(1e-3, durSec - start)));
        p += pit * (0.5 - 0.5 * Math.cos(Math.PI * ramp));
      } else if (!isRest && autoScoop && fallSemis && nextRest && durSec >= 0.5 && prog > 0.82) {
        const tf = (prog - 0.82) / 0.18;
        p += fallSemis * tf * tf;
      }
      f0[cursor + k] = 440 * Math.pow(2, (p - 69) / 12);
    }
    cursor += frames;
    if (!isRest) prevMidi = midi;
    prevRest = isRest;
  }
  return f0;
}

function applyExpression(samples, noteFrames, rate) {
  const total = samples.length;
  let offset = 0;
  for (const item of noteFrames) {
    const start = Math.max(0, Math.min(total - 1, Math.round((offset / FPS) * rate)));
    offset += item.frames;
    const end = Math.max(start + 1, Math.min(total, Math.round((offset / FPS) * rate)));
    const gain = 0.35 + 0.65 * item.velocity;
    for (let i = start; i < end; i++) samples[i] *= gain;
    if (item.open >= 0.999) continue;
    const cutoff = 420 + 7600 * item.open * item.open;
    const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
    let lp = samples[start];
    const fade = Math.max(1, Math.min(Math.floor(rate * 0.007), Math.floor((end - start) / 2)));
    for (let i = start; i < end; i++) {
      const dry = samples[i];
      lp += alpha * (dry - lp);
      const local = i - start;
      const mix = Math.min(1, local / fade, (end - 1 - i) / fade);
      samples[i] = dry + mix * (lp - dry);
    }
  }
  return samples;
}

function encodeMonoWav16(samples, sampleRate = SAMPLE_RATE) {
  const frames = samples.length;
  const buf = Buffer.allocUnsafe(44 + frames * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + frames * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function detectNoteLang(text, defaultLang, langs) {
  if (!text) return defaultLang;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 0x3040 && c <= 0x30ff && 'ja' in langs) return 'ja';
    if (c >= 0x4e00 && c <= 0x9fff && 'zh' in langs) return 'zh';
  }
  return defaultLang;
}

function isNativeAvailable(voicebankDir) {
  if (!loadOrt()) return { available: false, reason: 'onnxruntime-node 不可用' };
  const files = discoverVoicebankFiles(voicebankDir);
  if (!files) return { available: false, reason: '声库目录缺少 acoustic.onnx / vocoder.onnx / phonemes.json' };
  return { available: true, files };
}

async function renderNative({ voicebank, spec }) {
  const runtime = loadOrt();
  if (!runtime) throw new Error('原生 ONNX 引擎不可用');
  const root = String(voicebank || '').replace(/[\\/]+$/, '');
  const sess = await getSessions(root);
  const { phon, langs } = sess;

  const reqLang = String(spec?.language || 'ja').toLowerCase();
  const langKeys = Object.keys(langs);
  let language = reqLang in langs ? reqLang
    : (['ko', 'jp'].includes(reqLang) && 'ja' in langs ? 'ja'
      : ('ja' in langs ? 'ja' : (langKeys[0] || 'ja')));
  const langId = langs[language] ?? 0;
  const baseDict = loadDsdict(root, language);

  const SP_PAD = 10;
  const spId = phon.SP ?? 0;
  const clampMidi = (p) => Math.max(36, Math.min(96, Number.isFinite(Number(p)) ? Math.round(Number(p)) : 60));
  const rawNotes = Array.isArray(spec?.notes) ? spec.notes : [];
  const firstNote = rawNotes.find((n) => !n.rest);
  const lastNote = [...rawNotes].reverse().find((n) => !n.rest);
  const firstMidi = firstNote ? clampMidi(firstNote.pitch) : 60;
  const lastMidi = lastNote ? clampMidi(lastNote.pitch) : firstMidi;

  const tokens = [spId];
  const tokenLangs = [0];
  const durations = [SP_PAD];
  const noteFrames = [{ midi: firstMidi, frames: SP_PAD, open: 1, breath: 0, velocity: 0.8, rest: true }];

  for (const note of rawNotes) {
    const rawDur = Number(note.duration || 0.25);
    const sec = Math.max(0.045, Math.min(16, Number.isFinite(rawDur) ? rawDur : 0.25));
    const frames = Math.max(1, Math.round(sec * FPS));
    const lyricRaw = String(note.lyric || '').trim();
    const isRest = Boolean(note.rest) || ['', 'SP', 'R', '-'].includes(lyricRaw);
    if (isRest) {
      tokens.push(spId);
      tokenLangs.push(0);
      durations.push(frames);
      noteFrames.push({ midi: noteFrames[noteFrames.length - 1].midi, frames, open: 1, breath: 0, velocity: 0.8, rest: true });
      continue;
    }

    let noteLang = detectNoteLang(lyricRaw, language, langs);
    let noteLangId = langs[noteLang] ?? langId;
    let dict = noteLang === language ? baseDict : loadDsdict(root, noteLang);
    const explicit = Array.isArray(note.phonemes) ? note.phonemes : [];
    let seq;
    if (explicit.length) {
      seq = explicit.map((it) => it.symbol);
    } else {
      const hira = kataToHira(lyricRaw);
      seq = dict.entries.get(lyricRaw) || dict.entries.get(hira) || dict.entries.get(lyricRaw.toLowerCase());
      if (!seq) {
        seq = phonemesFallback(noteLang === 'ja' ? hira : lyricRaw, noteLang);
        if ((!seq || seq[0] === 'SP') && /^[A-Za-z]+$/.test(lyricRaw) && 'en' in langs) {
          noteLang = 'en';
          noteLangId = langs.en;
          dict = loadDsdict(root, 'en');
          seq = dict.entries.get(lyricRaw.toLowerCase()) || phonemesFallback(lyricRaw, 'en');
        }
      }
      if (!seq || !seq.length || seq[0] === 'SP') seq = ['a'];
    }

    const ids = [];
    const resolvedKeys = [];
    const resolvedLangs = [];
    for (const ph of seq) {
      if (['SP', 'AP', 'cl', 'vf', 'wh', 'hh'].includes(ph) && ph in phon) {
        ids.push(phon[ph]); resolvedKeys.push(ph); resolvedLangs.push(0);
        continue;
      }
      let key = ph.includes('/') ? ph : `${noteLang}/${ph}`;
      if (!(key in phon)) key = ph.includes('/') ? ph.toLowerCase() : `${noteLang}/${ph.toLowerCase()}`;
      if (!(key in phon)) {
        for (const fb of ['ah', 'a', 'aa', 'ax']) {
          if (`${noteLang}/${fb}` in phon) { key = `${noteLang}/${fb}`; break; }
        }
      }
      if (key in phon) {
        ids.push(phon[key]);
        resolvedKeys.push(key);
        resolvedLangs.push(key.includes('/') ? (langs[key.split('/')[0]] ?? noteLangId) : noteLangId);
      }
    }
    if (!ids.length) {
      const fb = ['a', 'ah', 'aa'].map((s) => `${noteLang}/${s}`).find((k) => k in phon);
      if (!fb) continue;
      ids.push(phon[fb]); resolvedKeys.push(fb); resolvedLangs.push(noteLangId);
    }

    const alloc = explicit.length
      ? allocateFrames(explicit.map((it) => Number(it.weight) || 1), frames)
      : naturalAllocateFrames(resolvedKeys, frames, dict.vowels);
    tokens.push(...ids);
    tokenLangs.push(...resolvedLangs);
    durations.push(...alloc);
    noteFrames.push({
      midi: clampMidi(note.pitch),
      frames: alloc.reduce((a, b) => a + b, 0),
      pit: note.pit,
      vib: note.vib,
      pitCurve: note.pitCurve,
      vibCurve: note.vibCurve,
      open: unit(note.open, 1),
      breath: unit(note.breath, 0),
      velocity: unit(note.velocity, 0.8)
    });
  }

  if (tokens.length <= 1) throw new Error('没有可渲染的音素');
  tokens.push(spId); tokenLangs.push(0); durations.push(SP_PAD);
  noteFrames.push({ midi: lastMidi, frames: SP_PAD, open: 1, breath: 0, velocity: 0.8, rest: true });

  const nFrames = durations.reduce((a, b) => a + b, 0);
  const f0Data = buildPitchCurve(noteFrames, spec?.expression);
  const midiData = new Float32Array(nFrames);
  for (let i = 0; i < nFrames; i++) midiData[i] = 69 + 12 * Math.log2(Math.max(20, f0Data[i]) / 440);

  const tokensTensor = new runtime.Tensor('int64', BigInt64Array.from(tokens, BigInt), [1, tokens.length]);
  const langsTensor = new runtime.Tensor('int64', BigInt64Array.from(tokenLangs, BigInt), [1, tokenLangs.length]);
  const dursTensor = new runtime.Tensor('int64', BigInt64Array.from(durations, BigInt), [1, durations.length]);
  const f0Tensor = new runtime.Tensor('float32', f0Data, [1, nFrames]);

  let spkTensor = null;
  if (sess.embed && sess.embed.length > 0) {
    const dim = sess.embed.length;
    const tiled = new Float32Array(nFrames * dim);
    for (let f = 0; f < nFrames; f++) tiled.set(sess.embed, f * dim);
    spkTensor = new runtime.Tensor('float32', tiled, [1, nFrames, dim]);
  }

  const userBreath = new Float32Array(nFrames);
  let bOff = 0;
  for (const item of noteFrames) {
    userBreath.fill(item.breath, bOff, Math.min(nFrames, bOff + item.frames));
    bOff += item.frames;
  }
  const tensionBoost = Number(spec?.expression?.tensionBoost || 0);
  let breathData = new Float32Array(nFrames);
  let tensionData = new Float32Array(nFrames);

  if (sess.lv && sess.variance && sess.phonV && sess.invPhon) {
    const tokensV = tokens.map((tid) => sess.phonV[sess.invPhon.get(tid) || 'SP'] ?? sess.phonV.SP ?? 0);
    const lvAll = {
      tokens: new runtime.Tensor('int64', BigInt64Array.from(tokensV, BigInt), [1, tokensV.length]),
      languages: langsTensor,
      ph_dur: dursTensor
    };
    const lvFeeds = {};
    for (const [k, v] of Object.entries(lvAll)) if (sess.lvInputs.has(k)) lvFeeds[k] = v;
    const lvOut = await sess.lv.run(lvFeeds);
    const encV = lvOut[sess.lv.outputNames[0]];

    const varAll = {
      encoder_out: encV,
      ph_dur: dursTensor,
      pitch: new runtime.Tensor('float32', midiData, [1, nFrames]),
      breathiness: new runtime.Tensor('float32', new Float32Array(nFrames), [1, nFrames]),
      tension: new runtime.Tensor('float32', new Float32Array(nFrames), [1, nFrames]),
      retake: new runtime.Tensor('bool', new Uint8Array(nFrames * 2).fill(1), [1, nFrames, 2]),
      steps: new runtime.Tensor('int64', BigInt64Array.from([6n]), [])
    };
    if (spkTensor) varAll.spk_embed = spkTensor;
    const varFeeds = {};
    for (const [k, v] of Object.entries(varAll)) if (sess.varInputs.has(k)) varFeeds[k] = v;
    const varOut = await sess.variance.run(varFeeds);
    const brePred = varOut[sess.variance.outputNames[0]].data;
    const tenPred = varOut[sess.variance.outputNames[1]].data;
    for (let i = 0; i < nFrames; i++) {
      breathData[i] = Math.max(-48, Math.min(-14, brePred[i] + userBreath[i] * 12));
      tensionData[i] = Math.max(-6, Math.min(9, tenPred[i] + tensionBoost));
    }
  } else {
    for (let i = 0; i < nFrames; i++) {
      breathData[i] = Math.max(-48, Math.min(-14, -34 + userBreath[i] * 14));
      tensionData[i] = 2 + tensionBoost;
    }
  }

  const acAll = {
    tokens: tokensTensor,
    languages: langsTensor,
    durations: dursTensor,
    f0: f0Tensor,
    tension: new runtime.Tensor('float32', tensionData, [1, nFrames]),
    breathiness: new runtime.Tensor('float32', breathData, [1, nFrames]),
    gender: new runtime.Tensor('float32', new Float32Array(nFrames), [1, nFrames]),
    velocity: new runtime.Tensor('float32', new Float32Array(nFrames).fill(1), [1, nFrames]),
    depth: new runtime.Tensor('float32', new Float32Array([0.3]), []),
    steps: new runtime.Tensor('int64', BigInt64Array.from([BigInt(Math.max(1, Math.round(Number(spec?.steps || 6))))]), [])
  };
  if (spkTensor) acAll.spk_embed = spkTensor;
  const acFeeds = {};
  for (const [k, v] of Object.entries(acAll)) if (sess.acousticInputs.has(k)) acFeeds[k] = v;
  const acOut = await sess.acoustic.run(acFeeds);
  const melTensor = acOut[sess.acoustic.outputNames[0]];

  const vocOut = await sess.vocoder.run({ mel: melTensor, f0: f0Tensor });
  const rawWav = vocOut[sess.vocoder.outputNames[0]].data;
  let wav = Float32Array.from(rawWav);
  applyExpression(wav, noteFrames, SAMPLE_RATE);

  const padSamples = SP_PAD * HOP;
  if (wav.length > padSamples * 2) wav = wav.subarray(padSamples, wav.length - padSamples);
  let mean = 0;
  for (let i = 0; i < wav.length; i++) {
    if (!Number.isFinite(wav[i])) wav[i] = 0;
    mean += wav[i];
  }
  if (wav.length > 64) {
    mean /= wav.length;
    for (let i = 0; i < wav.length; i++) wav[i] -= mean;
  }
  let peak = 0;
  for (let i = 0; i < wav.length; i++) peak = Math.max(peak, Math.abs(wav[i]));
  if (peak > 0.94) {
    const s = 0.94 / peak;
    for (let i = 0; i < wav.length; i++) wav[i] *= s;
    peak = 0.94;
  }

  return {
    bytes: encodeMonoWav16(wav, SAMPLE_RATE),
    seconds: +(wav.length / SAMPLE_RATE).toFixed(3),
    peak: +peak.toFixed(4),
    engineMode: 'native-onnx'
  };
}

module.exports = {
  discoverVoicebankFiles,
  isNativeAvailable,
  renderNative
};
