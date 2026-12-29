import { CLEAR_LEAD_STYLE } from './vocal/pitch.mjs';
import { EXPRESSION_CURVES, normalizeCurve, normalizePhonemes } from './vocal/articulation.mjs';
import { validateSynth } from './synth.mjs';
import { MIX_LIMITS } from './mix.mjs';
import { instrumentForLegacy, voiceFor, getInstrument } from './instruments.mjs';
import { normalizeDrums } from './drums.mjs';
import { isScaleId } from './scales.mjs';
import { EQ_TYPES } from './eq.mjs';
import { totalBeatsForProject } from './tempo-map.mjs';

export const FORMAT_VERSION = 1;
// program 是 GM 音色号；drums 固定使用 bank 128。
// 这些号同时用于采样音色库（app/assets/soundfonts）与将来的 MIDI 导出。
export const INSTRUMENTS = {
  keys: { name: '柔光键盘', color: '#c1d9a3', program: 0 },
  pad: { name: '空气铺底', color: '#b3abd8', program: 89 },
  bass: { name: '圆润贝斯', color: '#d9b69b', program: 33 },
  drums: { name: '轻鼓组', color: '#99c3d1', program: 0 }
};
export const GENESIS_BANK = { keys: 0, pad: 0, bass: 0, drums: 128 };
export const programForTrack = track => {
  if (Number.isInteger(track?.program)) return track.program;
  if (Number.isInteger(track?.voice?.program)) return track.voice.program;
  return INSTRUMENTS[track?.instrument]?.program ?? 0;
};
export const bankForTrack = track => {
  if (Number.isInteger(track?.voice?.bank)) return track.voice.bank;
  return track?.instrument === 'drums' ? 128 : 0;
};
export const uid = () => globalThis.crypto.randomUUID();
export const clone = value => structuredClone(value);
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const snap = (value, grid = .25) => grid ? Math.round(value / grid) * grid : Math.round(value * 1000) / 1000;
export const noteName = pitch => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((pitch % 12) + 12) % 12] + (Math.floor(pitch / 12) - 1);

export const VOCAL_COLOR = '#e0a6b8';
export const AUDIO_COLOR = '#8fb9c9';
export const AUDIO_FADE_LIMIT = 2; // 秒
export const SAMPLER_MODES = Object.freeze(['slice', 'drum', 'melodic']);
export const SAMPLER_COLOR = '#c8b26a';

export function createSamplerTrack(name = '采样', { mode = 'slice', sampleId = '', slices = [], pads = [], baseNote = 60, rootKey = 60, tune = 0 } = {}) {
  const track = createTrack(name, 'keys', 16, []);
  track.kind = 'sampler';
  track.color = SAMPLER_COLOR;
  track.sampler = {
    mode, sampleId, tune, baseNote, rootKey,
    slices: slices.map((slice) => ({ id: slice.id || uid(), start: slice.start, end: slice.end })),
    pads: pads.map((pad) => ({ ...pad, id: pad.id || uid() })),
    fadeIn: 0.002, fadeOut: 0.004
  };
  delete track.voice;
  return track;
}

// 自动化曲线：参数 → 按拍排序的控制点。值域与混音参数一致。
export const AUTOMATION_PARAMS = Object.freeze({
  volume: { name: '音量', min: 0, max: 1 },
  pan: { name: '声像', min: -1, max: 1 },
  send: { name: '混响发送', min: 0, max: 1 }
});
export const AUTOMATION_MAX_POINTS = 256;

export function sortAutomation(points) {
  return [...points].sort((a, b) => a.beat - b.beat);
}

/** 曲线在某一拍的取值（线性插值，超出范围取端点）。 */
export function automationValueAt(points, beat) {
  if (!points || !points.length) return null;
  if (beat <= points[0].beat) return points[0].value;
  const last = points[points.length - 1];
  if (beat >= last.beat) return last.value;
  for (let i = 1; i < points.length; i++) {
    if (beat <= points[i].beat) {
      const previous = points[i - 1];
      const span = points[i].beat - previous.beat;
      if (span <= 0) return points[i].value;
      const ratio = (beat - previous.beat) / span;
      return previous.value + (points[i].value - previous.value) * ratio;
    }
  }
  return last.value;
}

// 音频轨：clip 直接引用素材（外部文件或本机录音），带源偏移与淡入淡出。
export function createAudioTrack(name = '音频', length = 16) {
  const pattern = { id: uid(), name: 'Audio', length, notes: [] };
  const track = createTrack(name, 'keys', length, []);
  track.kind = 'audio';
  track.color = AUDIO_COLOR;
  track.gain = .9;
  track.patterns = [pattern];
  track.clips = [];
  return track;
}

export function audioClip({ assetId, start, length, sourceOffset = 0, fadeIn = 0, fadeOut = 0, name = '' }) {
  return {
    id: uid(), assetId, start, length,
    sourceOffset: Math.max(0, sourceOffset),
    fadeIn: clamp01(fadeIn), fadeOut: clamp01(fadeOut), name
  };
}

const clamp01 = (value) => Math.max(0, Math.min(AUDIO_FADE_LIMIT, Number.isFinite(value) ? value : 0));

export function createTrack(name, instrument = 'keys', length = 16, notes = []) {
  const pattern = { id: uid(), name: 'Pattern A', length, notes: notes.map(n => ({ id: uid(), velocity: .72, ...n })) };
  const voice = voiceFor(instrumentForLegacy(instrument));
  return { id: uid(), name, instrument, color: INSTRUMENTS[instrument].color, gain: .72, pan: 0, mute: false, solo: false, locked: false,
    kind: 'midi', ...(instrument === 'drums' ? { drums: normalizeDrums() } : {}), voice, patterns: [pattern], clips: [{ id: uid(), patternId: pattern.id, start: 0, length }] };
}

/** 旧工程没有 voice 字段时，按原 instrument 推导默认乐器（不丢信息、不改声音）。 */
export function normalizeProject(project) {
  const next = clone(project);
  for (const track of next.tracks || []) {
    if (track.instrument === 'drums' && !track.drums) track.drums = normalizeDrums();
    if (track.kind === 'audio') continue;
    if (track.kind === 'vocal' || track.kind === 'sampler') { delete track.voice; continue; }
    if (!track.voice || !Number.isInteger(track.voice.program)) {
      track.voice = voiceFor(instrumentForLegacy(track.instrument));
    }
    if (!track.voice.name) track.voice.name = getInstrument(track.voice.instrumentId)?.name || track.voice.name || '乐器';
    if (!track.voice.libraryId) track.voice.libraryId = 'core';
  }
  return next;
}

export const voiceInstrument = track => getInstrument(track?.voice?.instrumentId) || null;

// 歌声轨：共用旋律编辑，但音符带歌词，播放走声库渲染而不是合成器。
export function createVocalTrack(name = '歌声', length = 16, notes = []) {
  const track = createTrack(name, 'keys', length, []);
  track.kind = 'vocal';
  track.color = VOCAL_COLOR;
  track.gain = .8;
  track.vocal = { bankPitch: 57, style: { ...CLEAR_LEAD_STYLE } };
  track.patterns[0].notes = notes.map(n => ({ id: uid(), velocity: .8, lyric: 'あ', ...n }));
  return track;
}

export function newProject() {
  return { format: 'museline', version: FORMAT_VERSION, id: uid(), name: '未命名作品', bpm: 96, bars: 8, root: 0, scale: 'minor',
    tracks: [createTrack('旋律', 'keys')], createdAt: new Date().toISOString(), soundfont: true, soundfontTone: 'faithful' };
}

export function demoProject() {
  const project = newProject(); project.name = '晚风 · Afterglow'; project.bpm = 92;
  const melody = [[0,72,.75],[1,75,.5],[1.75,79,.75],[3,77,.75],[4,75,1.5],[6,72,.75],[7,70,.5],
    [8,68,.75],[9,72,.5],[9.75,75,.75],[11,74,.75],[12,70,1.5],[14,67,.75],[15,70,.5]]
    .map(([start,pitch,duration])=>({start,pitch,duration,velocity:.62 + (pitch % 4)*.055}));
  const chords = [[60,63,67,70],[56,60,63,67],[58,62,65,69],[55,58,62,65]];
  const harmony = chords.flatMap((chord,i)=>chord.map(pitch=>({start:i*4,duration:3.8,pitch,velocity:.42})));
  const bass = [48,44,46,43].flatMap((pitch,i)=>[{start:i*4,pitch,duration:1.7,velocity:.8},{start:i*4+2.5,pitch,duration:1.1,velocity:.6}]);
  const drums=[];
  for(let beat=0;beat<16;beat++) {
    if(beat%4===0 || beat%4===2) drums.push({start:beat,pitch:36,duration:.18,velocity:.65});
    if(beat%4===1 || beat%4===3) drums.push({start:beat,pitch:38,duration:.15,velocity:.45});
    drums.push({start:beat,pitch:42,duration:.09,velocity:.35});
    drums.push({start:beat+.5,pitch:42,duration:.07,velocity:.22});
  }
  project.tracks = [createTrack('主旋律', 'keys',16,melody),createTrack('和声', 'pad',16,harmony),createTrack('贝斯', 'bass',16,bass),createTrack('鼓组', 'drums',16,drums)];
  project.tracks[0].locked = true;
  for(const track of project.tracks) {
    track.clips.push({ id: uid(), patternId: track.patterns[0].id, start: 16, length: 16 });
  }
  return project;
}

export function validateProject(data) {
  if (!data || data.format !== 'museline' || data.version !== FORMAT_VERSION) throw new Error('这不是受支持的 Museline 工程。');
  if(!Number.isFinite(data.bpm)||data.bpm<30||data.bpm>300||!Number.isInteger(data.bars)||data.bars<1||data.bars>256) throw new Error('工程速度或长度无效。');
  if(data.timeSig!==undefined){
    const ts=data.timeSig;
    if(!ts||typeof ts!=='object'||!Number.isInteger(ts.num)||ts.num<1||ts.num>16||![2,4,8,16].includes(Number(ts.den)))throw new Error('工程拍号无效。');
  }
  if(data.meterMap!==undefined){
    if(!Array.isArray(data.meterMap)||data.meterMap.length>64)throw new Error('拍号变换轨无效。');
    for(const m of data.meterMap){
      if(!m||typeof m!=='object'||!Number.isInteger(m.bar)||m.bar<0||m.bar>=data.bars||!Number.isInteger(m.num)||m.num<1||m.num>16||![2,4,8,16].includes(Number(m.den)))throw new Error('拍号变换点无效。');
    }
  }
  const projectBeats=totalBeatsForProject(data);
  if(data.tempoMap!==undefined){
    if(!Array.isArray(data.tempoMap)||data.tempoMap.length>256)throw new Error('变速曲线无效。');
    for(const tp of data.tempoMap){
      if(!tp||typeof tp!=='object'||!Number.isFinite(tp.beat)||tp.beat<0||tp.beat>projectBeats+.001||!Number.isFinite(tp.bpm)||tp.bpm<30||tp.bpm>300)throw new Error('变速控制点无效。');
      if(tp.curve!==undefined&&!['step','linear'].includes(tp.curve))throw new Error('变速曲线类型无效。');
    }
  }
  if(data.midiMappings!==undefined){
    if(!Array.isArray(data.midiMappings)||data.midiMappings.length>128)throw new Error('MIDI 映射表无效。');
    for(const mp of data.midiMappings){
      if(!mp||typeof mp!=='object'||!Number.isInteger(mp.cc)||mp.cc<0||mp.cc>127||typeof mp.param!=='string')throw new Error('MIDI 映射条目无效。');
    }
  }
  if(typeof data.name!=='string'||data.name.length>160||!Array.isArray(data.tracks)||!data.tracks.length||data.tracks.length>64||!Number.isInteger(data.root)||data.root<0||data.root>11||!isScaleId(data.scale)) throw new Error('工程信息或轨道数量无效。');
  const ids=new Set(); let count=0;
  const addId=id=>{if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||ids.has(id))throw new Error('工程中有重复或无效的对象标识。'); ids.add(id);};
  for(const track of data.tracks) {
    addId(track.id);
    if(typeof track.name!=='string'||track.name.length>160||!INSTRUMENTS[track.instrument]||!Array.isArray(track.patterns)||!track.patterns.length||!Array.isArray(track.clips)||!/^#[0-9a-fA-F]{6}$/.test(track.color))throw new Error('轨道格式无效。');
    if(!Number.isFinite(track.gain)||track.gain<0||track.gain>2||!Number.isFinite(track.pan)||Math.abs(track.pan)>1)throw new Error('轨道音量或声像无效。');
    if(track.kind!==undefined&&!['midi','vocal','audio','sampler'].includes(track.kind))throw new Error('轨道类型无效。');
    if(track.kind==='sampler'){
      const sampler=track.sampler;
      if(!sampler||typeof sampler!=='object')throw new Error('采样乐器设置缺失。');
      if(!SAMPLER_MODES.includes(sampler.mode))throw new Error('采样模式无效。');
      if(typeof sampler.sampleId!=='string'||sampler.sampleId.length>64)throw new Error('采样标识无效。');
      if(sampler.tune!==undefined&&(!Number.isFinite(sampler.tune)||Math.abs(sampler.tune)>48))throw new Error('采样调音超出范围。');
      if(!Number.isInteger(sampler.baseNote??60)||(sampler.baseNote??60)<0||(sampler.baseNote??60)>127)throw new Error('切片基准音无效。');
      if(!Number.isInteger(sampler.rootKey??60)||(sampler.rootKey??60)<0||(sampler.rootKey??60)>127)throw new Error('采样根音无效。');
      if(!Array.isArray(sampler.slices)||sampler.slices.length>512)throw new Error('切片数量无效。');
      for(const slice of sampler.slices){
        if(typeof slice.id!=='string'||slice.id.length>80)throw new Error('切片标识无效。');
        if(!Number.isFinite(slice.start)||!Number.isFinite(slice.end)||slice.start<0||slice.end<=slice.start||slice.end>3600)throw new Error('切片区间无效。');
      }
      if(!Array.isArray(sampler.pads)||sampler.pads.length>128)throw new Error('鼓垫数量无效。');
      for(const pad of sampler.pads){
        if(typeof pad.id!=='string'||typeof pad.sampleId!=='string')throw new Error('鼓垫标识无效。');
        if(!Number.isInteger(pad.note)||pad.note<0||pad.note>127)throw new Error('鼓垫触发音无效。');
        if(pad.tune!==undefined&&(!Number.isFinite(pad.tune)||Math.abs(pad.tune)>48))throw new Error('鼓垫调音超出范围。');
        if(pad.volume!==undefined&&(!Number.isFinite(pad.volume)||pad.volume<0||pad.volume>1))throw new Error('鼓垫音量无效。');
      }
    }
    if(track.synth!==undefined){if((track.kind||'midi')!=='midi')throw new Error('合成器仅适用于 MIDI 声部。');validateSynth(track.synth);}
    if(track.voice!==undefined){
      if(!track.voice||typeof track.voice!=='object')throw new Error('乐器设置无效。');
      if(!Number.isInteger(track.voice.bank)||track.voice.bank<0||track.voice.bank>128)throw new Error('乐器 Bank 无效。');
      if(!Number.isInteger(track.voice.program)||track.voice.program<0||track.voice.program>127)throw new Error('乐器 Program 无效。');
      if(track.voice.instrumentId!==undefined&&track.voice.instrumentId!==null&&typeof track.voice.instrumentId!=='string')throw new Error('乐器标识无效。');
      if(track.voice.libraryId!==undefined&&(typeof track.voice.libraryId!=='string'||track.voice.libraryId.length>64))throw new Error('音色库标识无效。');
    }
    if(track.vocal!==undefined){
      if(!track.vocal||typeof track.vocal!=='object')throw new Error('歌声设置无效。');
      if(track.vocal.bankPitch!==undefined&&(!Number.isInteger(track.vocal.bankPitch)||track.vocal.bankPitch<12||track.vocal.bankPitch>96))throw new Error('声库录音音高无效。');
      if(track.vocal.workflow!==undefined&&track.vocal.workflow!==null){
        const wf=track.vocal.workflow;
        if(typeof wf!=='object'||!Array.isArray(wf.nodes)||!Array.isArray(wf.edges)||wf.nodes.length>64||wf.edges.length>128)throw new Error('歌声工坊数据无效。');
        const allowedTypes=new Set(['lyrics','language','voicebank','pitch','render','output']);
        const allowedParamKeys=new Set(['text','language','engine','portamento','vibrato','vibratoRate']);
        const safeIdRe=/^[a-zA-Z0-9_-]{1,80}$/;
        for(const node of wf.nodes){
          if(!node||typeof node!=='object'||typeof node.id!=='string'||!safeIdRe.test(node.id)||!allowedTypes.has(node.type))throw new Error('歌声工坊节点无效。');
          if(node.x!==undefined&&!Number.isFinite(node.x))throw new Error('歌声工坊节点坐标无效。');
          if(node.y!==undefined&&!Number.isFinite(node.y))throw new Error('歌声工坊节点坐标无效。');
          if(node.params!==undefined){
            if(!node.params||typeof node.params!=='object'||Array.isArray(node.params))throw new Error('歌声工坊节点参数无效。');
            for(const k of Object.keys(node.params)){if(!allowedParamKeys.has(k))throw new Error('歌声工坊节点参数名无效。');}
          }
        }
        for(const edge of wf.edges){
          if(!edge||typeof edge!=='object'||!safeIdRe.test(String(edge.from||''))||!safeIdRe.test(String(edge.to||''))||!safeIdRe.test(String(edge.fromPort||''))||!safeIdRe.test(String(edge.toPort||'')))throw new Error('歌声工坊连线无效。');
        }
      }
    }
    if(track.postFx!==undefined&&(typeof track.postFx!=='object'||track.postFx===null))throw new Error('声音后期设置无效。');
    if(track.auPlugins!==undefined&&(!Array.isArray(track.auPlugins)||track.auPlugins.length>16))throw new Error('第三方插件槽位无效。');
    if(track.program!==undefined&&(!Number.isInteger(track.program)||track.program<0||track.program>127))throw new Error('轨道音色号无效。');
    if(track.automation!==undefined){
      if(!track.automation||typeof track.automation!=='object')throw new Error('自动化数据无效。');
      for(const [param,points] of Object.entries(track.automation)){
        const spec=AUTOMATION_PARAMS[param];
        if(!spec)throw new Error('自动化参数无效。');
        if(!Array.isArray(points)||points.length>AUTOMATION_MAX_POINTS)throw new Error('自动化控制点过多。');
        let previous=0,count=0;
        for(const point of points){
          if(!point||!Number.isFinite(point.beat)||point.beat<0||point.beat>projectBeats+.001)throw new Error('自动化控制点超出工程范围。');
          if(point.beat<previous)throw new Error('自动化控制点必须按时间排序。');
          if(!Number.isFinite(point.value)||point.value<spec.min||point.value>spec.max)throw new Error(`自动化取值超出范围（${spec.name}）。`);
          previous=point.beat;count++;
        }
        if(count>500)throw new Error('自动化控制点过多。');
      }
    }
    if(track.mix!==undefined){
      if(!track.mix||typeof track.mix!=='object')throw new Error('轨道混音设置无效。');
      for(const [key,limits] of Object.entries(MIX_LIMITS)){
        const value=track.mix[key];
        if(value===undefined)continue;
        if(!Number.isFinite(value)||value<limits[0]||value>limits[1])throw new Error(`轨道混音参数 ${key} 超出范围。`);
      }
      if(track.mix.bypassEq!==undefined&&typeof track.mix.bypassEq!=='boolean')throw new Error('EQ 旁路设置无效。');
      if(track.mix.sidechainSourceId!==undefined&&typeof track.mix.sidechainSourceId!=='string')throw new Error('侧链触发轨标识无效。');
      if(track.mix.eq!==undefined){
        if(!Array.isArray(track.mix.eq)||track.mix.eq.length>8)throw new Error('EQ 频段数量无效。');
        for(const band of track.mix.eq){
          if(!EQ_TYPES[band?.type])throw new Error('EQ 频段类型无效。');
          if(!Number.isFinite(band.freq)||band.freq<20||band.freq>20000)throw new Error('EQ 频率超出范围。');
          if(band.gain!==undefined&&(!Number.isFinite(band.gain)||Math.abs(band.gain)>24))throw new Error('EQ 增益超出范围。');
          if(band.q!==undefined&&(!Number.isFinite(band.q)||band.q<0.1||band.q>18))throw new Error('EQ Q 值超出范围。');
        }
      }
    }
    if(track.patterns.length>128 || track.clips.length>1024)throw new Error('工程片段过多。');
    for(const pattern of track.patterns) {
      addId(pattern.id);
      if(typeof pattern.name!=='string'||pattern.name.length>160||!Number.isFinite(pattern.length)||pattern.length<=0||pattern.length>1024||!Array.isArray(pattern.notes))throw new Error('Pattern 长度无效。');
      if(pattern.cc!==undefined){
        if(!pattern.cc||typeof pattern.cc!=='object')throw new Error('控制器数据无效。');
        const lanes=Object.keys(pattern.cc);
        if(lanes.length>16)throw new Error('控制器数量过多。');
        for(const lane of lanes){
          const number=Number(lane);
          if(!Number.isInteger(number)||number<0||number>127)throw new Error('控制器编号无效。');
          const points=pattern.cc[lane];
          if(!Array.isArray(points)||points.length>512)throw new Error('控制器控制点过多。');
          let previous=-1;
          for(const point of points){
            if(!Number.isFinite(point.beat)||point.beat<0||point.beat>pattern.length+.001||point.beat<previous)throw new Error('控制器控制点顺序或范围无效。');
            if(!Number.isFinite(point.value)||point.value<0||point.value>127)throw new Error('控制器取值超出范围。');
            previous=point.beat;
          }
        }
      }
      if(pattern.pitchBend!==undefined){
        if(!Array.isArray(pattern.pitchBend)||pattern.pitchBend.length>512)throw new Error('弯音数据无效。');
        let previous=-1;
        for(const point of pattern.pitchBend){
          if(!Number.isFinite(point.beat)||point.beat<0||point.beat>pattern.length+.001||point.beat<previous)throw new Error('弯音控制点顺序或范围无效。');
          if(!Number.isFinite(point.value)||point.value<-1||point.value>1)throw new Error('弯音取值超出范围。');
          previous=point.beat;
        }
      }
      for(const note of pattern.notes) {
        addId(note.id);count++;
        if(!Number.isInteger(note.pitch)||note.pitch<0||note.pitch>127||!Number.isFinite(note.start)||note.start<0||!Number.isFinite(note.duration)||note.duration<=0||note.start+note.duration>pattern.length+.001||!Number.isFinite(note.velocity)||note.velocity<0||note.velocity>1)throw new Error('工程中有超出范围的音符。');
        if(note.lyric!==undefined&&(typeof note.lyric!=='string'||note.lyric.length>40))throw new Error('歌词过长或格式无效。');
        if(note.articulation!==undefined&&(typeof note.articulation!=='string'||note.articulation.length>32))throw new Error('音符演奏法标识无效。');
        if(note.phonemes!==undefined&&(!Array.isArray(note.phonemes)||normalizePhonemes(note.phonemes).length!==note.phonemes.length))throw new Error('音素时长或别名无效。');
        for(const [key,{min,max}] of Object.entries(EXPRESSION_CURVES)){
          const points=note[key];
          if(points===undefined)continue;
          if(!Array.isArray(points)||normalizeCurve(points,key).length!==points.length||points.some(p=>p.at<0||p.at>1||p.value<min||p.value>max))throw new Error('表情曲线数据无效。');
        }
      }
    }
    for(const clip of track.clips) {
      addId(clip.id);
      if(track.kind==='audio'){
        if(typeof clip.assetId!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(clip.assetId))throw new Error('音频片段缺少有效的素材标识。');
        if(!Number.isFinite(clip.start)||clip.start<0||!Number.isFinite(clip.length)||clip.length<=0||clip.start+clip.length>data.bars*4+.001)throw new Error('音频片段超出工程范围。');
        if(!Number.isFinite(clip.sourceOffset)||clip.sourceOffset<0||clip.sourceOffset>3600)throw new Error('音频片段源偏移无效。');
        for(const key of ['fadeIn','fadeOut']){
          const value=clip[key]??0;
          if(!Number.isFinite(value)||value<0||value>AUDIO_FADE_LIMIT)throw new Error('淡入淡出时长无效。');
        }
        continue;
      }
      if(!track.patterns.some(p=>p.id===clip.patternId)||!Number.isFinite(clip.start)||clip.start<0||!Number.isFinite(clip.length)||clip.length<=0||clip.start+clip.length>data.bars*4+.001)throw new Error('编排片段超出工程范围或缺少 Pattern。');
    }
  }
  if(count>30000)throw new Error('工程音符数量过多。');
  if(data.soundfont!==undefined&&typeof data.soundfont!=='boolean')throw new Error('音色库开关无效。');
  if(data.soundfontTone!==undefined&&!['faithful','bright'].includes(data.soundfontTone))throw new Error('音色明亮度设置无效。');
  if(data.masterGain!==undefined&&(!Number.isFinite(data.masterGain)||data.masterGain<0||data.masterGain>2))throw new Error('总线音量无效。');
  if(data.reverb!==undefined){
    if(!data.reverb||typeof data.reverb!=='object')throw new Error('混响设置无效。');
    const limits={seconds:[0.2,6],decay:[0.5,8],damping:[0,1],predelay:[0,0.12],width:[0,1],level:[0,1.5],metallic:[0,1],gate:[0,1]};
    for(const key of ['model','size']){const value=data.reverb[key];if(value!==undefined&&typeof value!=='string')throw new Error('混响型号无效。');}
    for(const [key,[min,max]] of Object.entries(limits)){
      const value=data.reverb[key];
      if(value===undefined)continue;
      if(!Number.isFinite(value)||value<min||value>max)throw new Error(`混响参数 ${key} 超出范围。`);
    }
  }
  return clone(data);
}

export function eventsForProject(project, {includeMuted = false} = {}) {
  const events=[]; const solo=project.tracks.some(t=>t.solo);
  project.tracks.forEach((track,trackIndex)=>{
    if(!includeMuted&&(track.mute||(solo&&!track.solo)))return;
    for(const clip of track.clips) {
      const pattern=track.patterns.find(p=>p.id===clip.patternId); if(!pattern)continue;
      for(let offset=0;offset<clip.length-.00001;offset+=pattern.length) {
      for(const note of pattern.notes) {
          const start=clip.start+offset+note.start;
          const duration=Math.min(note.duration,clip.length-offset-note.start,project.bars*4-start);
          if(duration>0 && start<project.bars*4)events.push({...note,start,duration,trackId:track.id,clipId:clip.id,trackIndex,kind:track.kind||'midi',synth:track.synth,libraryId:track.voice?.libraryId||'core',instrument:track.instrument,voiceId:track.voice?.instrumentId||null,gain:track.gain,pan:track.pan,program:programForTrack(track),bank:bankForTrack(track)});
        }
      }
    }
  });
  return events.sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
}

// ——— 结构化深度相等与增量差分历史栈（v2.3.0）———
// 在 7,000+ 音符 / 多轨大工程中，单次编辑增量补丁仅占 ~200 字节，替代完整深拷贝（节省 99%+ 内存）。
export function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
    return true;
  }
  if (Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (let i = 0; i < ka.length; i++) {
    const k = ka[i];
    if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEqual(a[k], b[k])) return false;
  }
  return true;
}

function diffFields(beforeObj, afterObj, excludeKey = null) {
  const fields = {};
  let changed = false;
  const keys = new Set([...Object.keys(beforeObj || {}), ...Object.keys(afterObj || {})]);
  for (const k of keys) {
    if (k === excludeKey) continue;
    const hasB = Object.prototype.hasOwnProperty.call(beforeObj, k);
    const hasA = Object.prototype.hasOwnProperty.call(afterObj, k);
    if (hasB && hasA && deepEqual(beforeObj[k], afterObj[k])) continue;
    fields[k] = {
      b: hasB ? { e: 1, v: clone(beforeObj[k]) } : { e: 0 },
      a: hasA ? { e: 1, v: clone(afterObj[k]) } : { e: 0 }
    };
    changed = true;
  }
  return changed ? fields : null;
}

function applyFieldDiff(target, fields, dir) {
  if (!fields) return;
  const side = dir === 'undo' ? 'b' : 'a';
  for (const [k, rec] of Object.entries(fields)) {
    const entry = rec[side];
    if (entry.e) target[k] = clone(entry.v);
    else delete target[k];
  }
}

function uniqueIdMap(list) {
  if (!Array.isArray(list)) return null;
  const map = new Map();
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || map.has(item.id)) return null;
    map.set(item.id, { idx: i, item });
  }
  return map;
}

function diffKeyedArray(beforeArr, afterArr, itemDiffer) {
  const bMap = uniqueIdMap(beforeArr);
  const aMap = uniqueIdMap(afterArr);
  if (!bMap || !aMap) {
    return { replace: true, b: clone(beforeArr), a: clone(afterArr) };
  }
  const removed = [];
  const added = [];
  const modified = [];
  const bSurviving = [];
  const aSurviving = [];
  for (let i = 0; i < beforeArr.length; i++) {
    const item = beforeArr[i];
    if (!aMap.has(item.id)) removed.push({ idx: i, item: clone(item) });
    else bSurviving.push(item.id);
  }
  for (let i = 0; i < afterArr.length; i++) {
    const item = afterArr[i];
    const prev = bMap.get(item.id);
    if (!prev) {
      added.push({ idx: i, item: clone(item) });
    } else {
      aSurviving.push(item.id);
      if (!deepEqual(prev.item, item)) {
        modified.push(itemDiffer ? { id: item.id, diff: itemDiffer(prev.item, item) } : { id: item.id, b: clone(prev.item), a: clone(item) });
      }
    }
  }
  let reordered = bSurviving.length !== aSurviving.length;
  if (!reordered) {
    for (let i = 0; i < bSurviving.length; i++) {
      if (bSurviving[i] !== aSurviving[i]) { reordered = true; break; }
    }
  }
  if (!removed.length && !added.length && !modified.length && !reordered) return null;
  const diff = { removed, added, modified };
  if (reordered) {
    diff.orderBefore = beforeArr.map(x => x.id);
    diff.orderAfter = afterArr.map(x => x.id);
  }
  return diff;
}

function applyKeyedArray(currentArr, diff, dir, itemApplier) {
  if (!diff) return currentArr;
  if (diff.replace) return clone(dir === 'undo' ? diff.b : diff.a);
  const toRemove = dir === 'undo' ? diff.added : diff.removed;
  const toInsert = dir === 'undo' ? diff.removed : diff.added;
  const removeIds = new Set(toRemove.map(r => r.item.id));
  const modMap = new Map(diff.modified.map(m => [m.id, m]));
  const map = new Map();
  const next = [];
  for (const item of currentArr) {
    if (removeIds.has(item.id)) continue;
    let out = item;
    const mod = modMap.get(item.id);
    if (mod) {
      if (itemApplier && mod.diff) out = itemApplier(item, mod.diff, dir);
      else out = clone(dir === 'undo' ? mod.b : mod.a);
    }
    next.push(out);
    map.set(out.id, out);
  }
  const order = dir === 'undo' ? diff.orderBefore : diff.orderAfter;
  if (order) {
    for (const ins of toInsert) map.set(ins.item.id, clone(ins.item));
    return order.map(id => map.get(id)).filter(Boolean);
  }
  const sortedInsert = [...toInsert].sort((x, y) => x.idx - y.idx);
  for (const ins of sortedInsert) {
    const pos = Math.max(0, Math.min(next.length, ins.idx));
    next.splice(pos, 0, clone(ins.item));
  }
  return next;
}

function diffPattern(bp, ap) {
  return {
    fields: diffFields(bp, ap, 'notes'),
    notes: deepEqual(bp.notes, ap.notes) ? null : diffKeyedArray(bp.notes, ap.notes, null)
  };
}

function applyPatternDiff(pat, diff, dir) {
  applyFieldDiff(pat, diff.fields, dir);
  if (diff.notes) pat.notes = applyKeyedArray(pat.notes, diff.notes, dir, null);
  return pat;
}

function diffTrack(bt, at) {
  return {
    fields: diffFields(bt, at, 'patterns'),
    patterns: deepEqual(bt.patterns, at.patterns) ? null : diffKeyedArray(bt.patterns, at.patterns, diffPattern)
  };
}

function applyTrackDiff(track, diff, dir) {
  applyFieldDiff(track, diff.fields, dir);
  if (diff.patterns) track.patterns = applyKeyedArray(track.patterns, diff.patterns, dir, applyPatternDiff);
  return track;
}

export function diffProject(before, after) {
  const fields = diffFields(before, after, 'tracks');
  const tracks = deepEqual(before.tracks, after.tracks) ? null : diffKeyedArray(before.tracks, after.tracks, diffTrack);
  if (!fields && !tracks) return null;
  return { kind: 'delta', fields, tracks };
}

export function applyProjectPatch(current, patch, direction = 'undo') {
  if (!patch) return clone(current);
  const next = clone(current);
  applyFieldDiff(next, patch.fields, direction);
  if (patch.tracks) next.tracks = applyKeyedArray(next.tracks, patch.tracks, direction, applyTrackDiff);
  return next;
}

export class History {
  constructor(limit = 200) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }
  push(before, label, after = undefined) {
    let entry;
    if (after !== undefined) {
      const patch = diffProject(before, after);
      if (!patch) return;
      entry = { kind: 'delta', patch, label };
    } else {
      entry = { kind: 'snapshot', project: clone(before), label };
    }
    this.undoStack.push(entry);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }
  undo(current) {
    const entry = this.undoStack.pop();
    if (!entry) return null;
    if (entry.kind === 'delta') {
      this.redoStack.push(entry);
      return applyProjectPatch(current, entry.patch, 'undo');
    }
    const patch = diffProject(entry.project, current);
    if (patch) this.redoStack.push({ kind: 'delta', patch, label: entry.label });
    else this.redoStack.push({ kind: 'snapshot', project: clone(current), label: entry.label });
    return clone(entry.project);
  }
  redo(current) {
    const entry = this.redoStack.pop();
    if (!entry) return null;
    if (entry.kind === 'delta') {
      this.undoStack.push(entry);
      return applyProjectPatch(current, entry.patch, 'redo');
    }
    const patch = diffProject(current, entry.project);
    if (patch) this.undoStack.push({ kind: 'delta', patch, label: entry.label });
    else this.undoStack.push({ kind: 'snapshot', project: clone(current), label: entry.label });
    return clone(entry.project);
  }
  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
  stats() {
    let deltaEntries = 0, snapshotEntries = 0, estimatedBytes = 0;
    for (const stack of [this.undoStack, this.redoStack]) {
      for (const e of stack) {
        if (e.kind === 'delta') {
          deltaEntries++;
          estimatedBytes += JSON.stringify(e.patch).length;
        } else {
          snapshotEntries++;
          estimatedBytes += JSON.stringify(e.project).length;
        }
      }
    }
    return {
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
      deltaEntries,
      snapshotEntries,
      estimatedBytes
    };
  }
}

export function parseArrangement(text, bars=8) {
  const cleaned=String(text).trim().replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');
  let result;try{result=JSON.parse(cleaned);}catch{throw new Error('模型没有返回有效的编曲数据，请重试或更换模型。');}
  if(!Array.isArray(result.tracks)||!result.tracks.length||result.tracks.length>8)throw new Error('编曲需要包含 1–8 条新声部。');
  let count=0;
  return result.tracks.map(t=>{
    if(!INSTRUMENTS[t.instrument]||!Array.isArray(t.notes)||t.notes.length>2048)throw new Error('模型返回了不受支持的音源或过多音符。');
    const notes=t.notes.map(n=>{
      count++;
      if(!Number.isInteger(n.pitch)||n.pitch<0||n.pitch>127||!Number.isFinite(n.start)||n.start<0||n.start>=bars*4||!Number.isFinite(n.duration)||n.duration<=0||n.start+n.duration>bars*4+.001||!Number.isFinite(n.velocity)||n.velocity<=0||n.velocity>1)throw new Error('模型返回的音符超出了小节、音高或力度范围。');
      return {id:uid(),pitch:n.pitch,start:n.start,duration:n.duration,velocity:n.velocity};
    });
    if(count>4096)throw new Error('单次编曲音符过多。');
    return createTrack(String(t.name||INSTRUMENTS[t.instrument].name).slice(0,80),t.instrument,bars*4,notes);
  });
}
