import assert from 'node:assert/strict';
import test from 'node:test';
import { noteArticulations, renderPhrase, sampleReadWindow } from '../src/vocal/render.mjs';
import { parseOto, suggestCvAliases } from '../src/vocal/oto.mjs';
import { CLEAR_LEAD_STYLE, pitchOffsetAt, planPitchCurve } from '../src/vocal/pitch.mjs';
import { sourcePeriod } from '../src/vocal/lead.mjs';
import { vocalCacheKey } from '../src/vocal/index.mjs';
import { buildDiffSingerSegments } from '../src/vocal/diffsinger.mjs';
import { movePhonemeBoundary, normalizePhonemes, phonemeSpans } from '../src/vocal/articulation.mjs';

const rate = 8000;
const samples = [160, 300].map(hz => ({
  rate, data: Float32Array.from({ length: rate }, (_, i) => Math.sin(i * hz / rate * 2 * Math.PI) * (hz === 300 ? 0.55 : 0.12))
}));
const entries = ['a', 'i'].map((alias, index) => ({ alias, index, offset: 0 }));
const note = { start: 0, duration: 0.8, pitch: 57, lyric: 'a', velocity: 0.8 };
const phones = weights => entries.map(({ alias }, index) => ({ symbol: alias, weight: weights[index] }));

test('源采样窗口按 oto 裁切，并按音素分配限制提前发声量', () => {
  const [fromEnd, fromStart] = parseOto('a.wav=あ,20,30,50,120,30\ni.wav=い,30,10,-100,95,10');
  assert.deepEqual(sampleReadWindow({ duration: 0.3 }, fromEnd, 8000, 8000), {
    start: 160, end: 7600, preutterance: 0.12, consonantEnd: 400, overlap: 0.03
  });
  const note = { duration: 0.04, explicit: true };
  assert.deepEqual(sampleReadWindow(note, fromStart, 8000, 8000), {
    start: 240, end: 1040, preutterance: 0.02, consonantEnd: 320, overlap: 0.01
  });
  assert.equal(sampleReadWindow(note, fromStart, 500, 8000).end, 500);
});

test('CV 候选只推荐声库里的完整音节，支持假名和罗马字', () => {
  const aliases = ['き', 'か', 'い k', 'さ', 'ku', 'コ', 'ガ', 'じ', 'shi'];
  assert.deepEqual(suggestCvAliases('k', aliases), ['か', 'き', 'ku', 'コ']);
  assert.deepEqual(suggestCvAliases('g', aliases), ['ガ']);
  assert.deepEqual(suggestCvAliases('s', aliases), ['さ', 'shi']);
  assert.deepEqual(suggestCvAliases('k', ['い k', 'あ']), []);
});

test('移动音素分界只调整相邻音素，时长与 UTAU 分配一致', () => {
  const phonemes = [...phones([25, 50]), { symbol: 'a', weight: 25 }];
  const spans = phonemeSpans(phonemes);
  assert.equal(movePhonemeBoundary(spans, 0, 0.25), null);
  const edited = movePhonemeBoundary(spans, 0, 0.4);
  assert.deepEqual(edited, [...phones([40, 35]), phonemes[2]]);
  const displayed = phonemeSpans(edited);
  const parts = noteArticulations({ ...note, phonemes: edited }, entries, 'ja');
  for (const [i, part] of parts.entries()) {
    assert.ok(Math.abs(part.start - displayed[i].from * note.duration) < 1e-12);
    assert.ok(Math.abs(part.duration - (displayed[i].to - displayed[i].from) * note.duration) < 1e-12);
  }
  assert.equal(displayed.at(-1).to, 1);
});

test('分界拖过相邻音素时保留正权重，也兼容旧工程的最大权重', () => {
  const phonemes = phones([10000, 10000]);
  const spans = phonemeSpans(phonemes);
  const edited = movePhonemeBoundary(spans, 0, 2);
  assert.deepEqual(normalizePhonemes(edited), edited);
  assert.ok(edited[0].weight > edited[1].weight * 100);
  assert.equal(phonemeSpans(edited).at(-1).to, 1);
});

test('UTAU 音素比例移动拼接位置并改变实际音频', () => {
  const first = { ...note, phonemes: phones([25, 75]) };
  const second = { ...note, phonemes: phones([75, 25]) };
  const parts = noteArticulations(first, entries, 'ja');
  assert.deepEqual(parts.map(part => part.start), [0, 0.2]);
  const render = item => renderPhrase({
    notes: [item], entries, getSample: entry => samples[entry.index],
    sampleRate: rate, lengthSeconds: 1, style: { vibratoDepth: 0, attack: 0 }
  });
  const a = render(first);
  const b = render(second);
  const energy = data => data.slice(rate * 0.36, rate * 0.52).reduce((sum, sample) => sum + sample ** 2, 0);
  assert.equal(a.rendered, 1);
  assert.equal(a.misses.length, 0);
  assert.ok(energy(a.samples) > energy(b.samples) * 4);
  assert.equal(render({ ...note, phonemes: [{ symbol: 'missing', weight: 1 }] }).misses.length, 1);
});

test('手绘 PIT 插值及 VIB 深度进入歌声轨迹，旧音符仍使用滑杆', () => {
  const curves = { pitCurve: [{ at: 0, value: -1 }, { at: 1, value: 1 }] };
  const [voice] = planPitchCurve([{ ...note, ...curves, pit: 2 }], { vibratoDepth: 0 });
  assert.equal(pitchOffsetAt(voice, 0.2), -0.5);
  assert.equal(pitchOffsetAt(voice, 0.6).toFixed(2), '0.50');
  const make = value => planPitchCurve([{ ...note, vibCurve: [{ at: 0, value }] }],
    { vibratoDepth: 0.5, vibratoRate: 1, vibratoDelay: 0 })[0];
  assert.equal(pitchOffsetAt(make(0), 0.25), 0);
  assert.ok(pitchOffsetAt(make(2), 0.25) > 0.75);
  const key = notes => vocalCacheKey({ voicebank: { fingerprint: 'sample' }, notes, patternLength: 1, clipLength: 1, bpm: 120 });
  assert.notEqual(key([note]), key([{ ...note, ...curves }]));
  assert.notEqual(key([note]), key([{ ...note, phonemes: phones([25, 75]) }]));
});

test('DiffSinger 播放与导出共用分句，保留休止、轨道表达和音素', async () => {
  const captured = [];
  const render = async ({ spec }) => {
    captured.push(spec);
    return { ok: true, bytes: new ArrayBuffer(1) };
  };
  const project = { bpm: 60, tracks: [{
    id: 'voice', kind: 'vocal', vocal: { engine: 'diffsinger', style: { vibratoDepth: 0.5 } },
    patterns: [{ id: 'p', length: 4, notes: [{ ...note, start: 1, phonemes: phones([20, 80]) }, { ...note, start: 3 }] }],
    clips: [{ id: 'c', patternId: 'p', start: 8, length: 4 }]
  }] };
  const context = { decodeAudioData: async () => ({ duration: 0.8 }) };
  const { segments, misses } = await buildDiffSingerSegments(project, render, context);
  assert.deepEqual(misses, []);
  assert.deepEqual(segments.map(({ startBeat }) => startBeat), [9, 11]);
  assert.deepEqual(captured[0].notes[0].phonemes, phones([20, 80]));
  assert.equal(captured[0].expression.vibrato, 0.5);
});

test('明弦以谱面为准变调，保留清音起头并和原始声库分开缓存', () => {
  const sampleRate = 16000;
  const data = Float32Array.from({length: sampleRate/2}, (_, i) =>
    i < .08 * sampleRate
      ? ((i * 13091 % 32767) / 32767 - .5) * .12
      : .26 * Math.sin(2 * Math.PI * 190 * i / sampleRate));
  const localEntries = [{ alias: 'a', file: 'a.wav', offset:0, preutterance:.08 }];
  const args = {
    notes: [{...note, start:.12, pitch:64, duration:.8}], entries: localEntries,
    getSample: () => ({data, rate: sampleRate}), sampleRate, lengthSeconds: 1
  };
  const lead = renderPhrase({...args, bankPitch:43, style:{...CLEAR_LEAD_STYLE, vibratoDepth:0}});
  assert.equal(lead.rendered, 1);
  assert.equal(lead.misses.length, 0);
  const detected = sourcePeriod(lead.samples, sampleRate, .28 * sampleRate, .55 * sampleRate);
  assert.ok(detected && Math.abs(sampleRate / detected.period - 329.63) < 7);
  const peak = lead.samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  assert.ok(peak > .2 && peak < 1);
  assert.ok(lead.samples.slice(.05 * sampleRate, .11 * sampleRate).some(value => Math.abs(value) > .005));
  const cacheArgs = {voicebank:{fingerprint:'synthetic'}, notes:args.notes, patternLength:1, clipLength:1, bpm:120};
  assert.notEqual(vocalCacheKey(cacheArgs), vocalCacheKey({...cacheArgs, style:CLEAR_LEAD_STYLE}));
});

test('新歌词的默认元音按语言落笔，未安装声库也能立即生成有声试听', async () => {
  const { VocalPreview, defaultVocalLyric } = await import('../src/vocal/preview.mjs');
  assert.equal(defaultVocalLyric({vocal:{language:'zh'}}),'啊');
  assert.equal(defaultVocalLyric({vocal:{language:'ja'}}),'あ');
  assert.equal(defaultVocalLyric({vocal:{language:'en'}}),'a');
  const context={createBuffer:(_,length,sampleRate)=>{
    const data=new Float32Array(length);
    return {sampleRate, length, getChannelData:()=>data};
  }};
  const preview=new VocalPreview();
  const options={track:{kind:'vocal',vocal:{language:'ja'}},pitch:69,context};
  const buffer=await preview.get(options);
  assert.ok(buffer.getChannelData().some(value=>Math.abs(value)>.08));
  const period=sourcePeriod(buffer.getChannelData(),buffer.sampleRate,2400,7800);
  assert.ok(period&&Math.abs(buffer.sampleRate/period.period-440)<9);
  assert.equal(await preview.get(options),buffer);
  assert.notEqual(await preview.get({...options,pitch:70}),buffer);
});
