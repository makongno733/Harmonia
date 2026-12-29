import { PCM_SAMPLE_RATES } from './audio-rates.mjs';
import { buildDiffSingerSegments } from './vocal/diffsinger.mjs';
import { buildBuiltinVocalSegments, buildVocaloidSegments } from './vocal/builtin-singers.mjs';
import { spawnSynthVoice } from './synth.mjs';
import { eventsForProject, clamp, programForTrack, bankForTrack } from './model.mjs';
import { scheduleNote } from './sf2/player.mjs';
import { buildMixGraph, meterValue, masterTelemetry, scheduleAutomation } from './mix.mjs';
import { pieceForPitch } from './drums.mjs';
import { ensureCompressorWorklet } from './compressor.mjs';
import { programTrim } from './soundfont.mjs';
import { VocalCache, buildVocalSegments, VOCAL_SAMPLE_RATE } from './vocal/index.mjs';
import { VocalPreview } from './vocal/preview.mjs';
import { loopSpan, spanLength, foldBeat } from './loop.mjs';
import {
  totalBeatsForProject,
  beatToSeconds,
  secondsToBeat,
  spanDurationSeconds,
  beatToBarInfo,
  pulseBeats,
  bpmAtBeat,
  hasDynamicTempo
} from './tempo-map.mjs';
import { AudioAssetLibrary, audioSegmentsForProject, AUDIO_SAMPLE_RATE } from './audio-assets.mjs';
import { warpAudioBuffer } from './time-stretch.mjs';
import { resolveSamplerHit, createReversedBuffer } from './sampler.mjs';

const _reversedCache = new WeakMap();
function reversedBufferFor(ctx, buffer) {
  if (!buffer) return null;
  let rev = _reversedCache.get(buffer);
  if (!rev) {
    rev = createReversedBuffer(ctx, buffer);
    if (rev) _reversedCache.set(buffer, rev);
  }
  return rev || buffer;
}
import { buildTrackControls, decorateEvent } from './expression.mjs';
import { isCustomDrumKit, spawnDrumKitVoice } from './drum-kits.mjs';
import { shapeEventForArticulation, createArticulationChain } from './articulations.mjs';

let _zunCurve=null;
function zunSaturationCurve(){
  if(_zunCurve)return _zunCurve;
  const n=512,curve=new Float32Array(n);
  for(let i=0;i<n;i++){
    const x=(i*2)/n-1;
    // 非对称铜管过载曲线：保留偶次谐波的狂放金属张力
    curve[i]=Math.tanh(x*2.4+0.12*x*x)*0.92;
  }
  _zunCurve=curve;
  return curve;
}

/** 东方 Project 慷慨激昂版 ZUN号（SC-88 Pro ZUNpet 专用合成器）：
 * 4 振荡器交响铜管核（双主锯齿 + 鼻音方波 + 高八度铜管辉光）、-95 cents 爆发唇音上冲、
 * 双峰铜管号口共振峰、6.3Hz 狂浪颤音与内置交响大厅早期反射。 */
export function spawnZunpetVoice(ctx, event, when, duration, destination) {
  const now = Math.max(when, ctx.currentTime);
  const dur = Math.max(0.06, duration);
  const freq = 440 * 2 ** (((event.pitch ?? 69) - 69) / 12);
  const vel = Math.max(0.2, Math.min(1, event.velocity ?? 0.9));
  const bend = event.pitchBend ?? 0;
  const targetFreq = freq * 2 ** (bend / 12);

  // 音色总线：双铜管共振峰 -> 非对称铜管饱和 -> 爆发号口动态低通 -> 早期厅堂反射 -> 包络增益
  const outGain = ctx.createGain();
  outGain.connect(destination);

  // 交响大厅双路早期反射（让 ZUN 号一响就有东方 BOSS 战的宏大空间感）
  const slapL = ctx.createDelay(0.12);
  slapL.delayTime.value = 0.036;
  const slapR = ctx.createDelay(0.12);
  slapR.delayTime.value = 0.064;
  const slapGain = ctx.createGain();
  slapGain.gain.value = 0.24;
  const slapTone = ctx.createBiquadFilter();
  slapTone.type = 'lowpass';
  slapTone.frequency.value = 3600;
  outGain.connect(slapL);
  outGain.connect(slapR);
  slapL.connect(slapTone);
  slapR.connect(slapTone);
  slapTone.connect(slapGain);
  slapGain.connect(destination);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.Q.value = 2.9;
  lpf.frequency.setValueAtTime(Math.min(780, targetFreq * 1.5), now);
  lpf.frequency.exponentialRampToValueAtTime(Math.min(8600, Math.max(3800, targetFreq * 9.5)), now + 0.028);
  lpf.frequency.exponentialRampToValueAtTime(Math.min(5400, Math.max(2600, targetFreq * 6.0)), now + Math.min(0.20, dur));

  // SC-88 Pro Trumpet 2 双峰号口共振：1.28kHz 铜管鼻音 + 2.75kHz 穿透激昂高频
  const formantLow = ctx.createBiquadFilter();
  formantLow.type = 'peaking';
  formantLow.frequency.value = 1280;
  formantLow.Q.value = 2.2;
  formantLow.gain.value = 5.2;

  const formantHigh = ctx.createBiquadFilter();
  formantHigh.type = 'peaking';
  formantHigh.frequency.value = 2750;
  formantHigh.Q.value = 1.9;
  formantHigh.gain.value = 7.5;

  const shaper = ctx.createWaveShaper();
  shaper.curve = zunSaturationCurve();
  shaper.oversample = '2x';

  const mixBus = ctx.createGain();
  mixBus.gain.value = 0.96;
  mixBus.connect(formantLow);
  formantLow.connect(formantHigh);
  formantHigh.connect(shaper);
  shaper.connect(lpf);
  lpf.connect(outGain);

  // 4 振荡器慷慨激昂铜管核
  const osc1 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(targetFreq, now);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sawtooth';
  osc2.frequency.setValueAtTime(targetFreq, now);

  const osc3 = ctx.createOscillator();
  osc3.type = 'square';
  osc3.frequency.setValueAtTime(targetFreq, now);
  const g3 = ctx.createGain();
  g3.gain.value = 0.34;

  // 高八度铜管辉光层：还原神主曲中撕裂空气的英雄高音金属感
  const osc4 = ctx.createOscillator();
  osc4.type = 'sawtooth';
  osc4.frequency.setValueAtTime(Math.min(12000, targetFreq * 2), now);
  const g4 = ctx.createGain();
  g4.gain.value = 0.19;

  // 爆发力铜管唇音上冲（-95 cents -> +12 cents 过冲 -> 锁稳音高！）
  const rip = (osc, finalDetune) => {
    osc.detune.setValueAtTime(-95 + finalDetune, now);
    osc.detune.linearRampToValueAtTime(12 + finalDetune, now + 0.026);
    osc.detune.linearRampToValueAtTime(finalDetune, now + 0.055);
  };
  rip(osc1, 0);
  rip(osc2, 11);
  rip(osc3, -9);
  rip(osc4, 5);

  // 狂浪 ZUN 延迟大颤音（6.3 Hz，95ms 后迅速张开到 ±30 cents + 铜管亮度同步颤动）
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(6.3, now);
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(0, now);
  lfoDepth.gain.setValueAtTime(0, now + 0.095);
  lfoDepth.gain.linearRampToValueAtTime(30, now + 0.28);
  lfo.connect(lfoDepth);
  lfoDepth.connect(osc1.detune);
  lfoDepth.connect(osc2.detune);
  lfoDepth.connect(osc3.detune);
  lfoDepth.connect(osc4.detune);

  const lfoFilterDepth = ctx.createGain();
  lfoFilterDepth.gain.setValueAtTime(0, now);
  lfoFilterDepth.gain.setValueAtTime(0, now + 0.10);
  lfoFilterDepth.gain.linearRampToValueAtTime(420, now + 0.30);
  lfo.connect(lfoFilterDepth);
  lfoFilterDepth.connect(lpf.frequency);

  // 强吐音金属气浪瞬态（BRR-TAA!!）
  const breath = ctx.createBufferSource();
  breath.buffer = noise(ctx, 0.06, Math.floor((event.pitch || 60) * 31));
  const breathBp = ctx.createBiquadFilter();
  breathBp.type = 'bandpass';
  breathBp.frequency.value = 2850;
  breathBp.Q.value = 1.4;
  const breathGain = ctx.createGain();
  breathGain.gain.setValueAtTime(0.32 * vel, now);
  breathGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
  breath.connect(breathBp);
  breathBp.connect(breathGain);
  breathGain.connect(mixBus);

  osc1.connect(mixBus);
  osc2.connect(mixBus);
  osc3.connect(g3);
  g3.connect(mixBus);
  osc4.connect(g4);
  g4.connect(mixBus);

  // 慷慨激昂铜管包络：猛烈起音 + 高能量饱满持续 + 厅堂自然余韵
  const peak = 0.44 * vel;
  const sustain = peak * 0.88;
  const release = 0.18;
  const end = now + dur;
  outGain.gain.setValueAtTime(0.0001, now);
  outGain.gain.linearRampToValueAtTime(peak, now + 0.011);
  outGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, sustain), now + Math.min(0.085, dur));
  outGain.gain.setValueAtTime(Math.max(0.0002, sustain), end);
  outGain.gain.exponentialRampToValueAtTime(0.0001, end + release);

  const stopAt = end + release + 0.12;
  [osc1, osc2, osc3, osc4, lfo, breath].forEach((s) => { s.start(now); s.stop(stopAt); });

  const allNodes = [osc1, osc2, osc3, osc4, lfo, breath, g3, g4, lfoDepth, lfoFilterDepth, breathBp, breathGain, mixBus, formantLow, formantHigh, shaper, lpf, outGain, slapL, slapR, slapTone, slapGain];
  const disconnect = () => {
    allNodes.forEach((n) => { try { n.disconnect(); } catch {} });
  };
  osc1.onended = disconnect;
  return {
    end: stopAt,
    stop() {
      const t = ctx.currentTime;
      try {
        outGain.gain.cancelScheduledValues(t);
        outGain.gain.setValueAtTime(Math.max(0.0001, outGain.gain.value), t);
        outGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        [osc1, osc2, osc3, osc4, lfo, breath].forEach((s) => { try { s.stop(t + 0.05); } catch {} });
      } catch {}
    },
    disconnect
  };
}

// 统一入口：有采样音色库时走 SF2，否则回退到原有振荡器。
// 试听、播放、WAV 与分轨都经过这里，保证音色一致。
export function spawnVoice(ctx, bank, event, when, duration, destination, options = {}) {
  const shaped = shapeEventForArticulation(event, duration);
  const effectivePitch = Math.max(0, Math.min(127, (shaped.pitch ?? 60) + (shaped.pitchOffset || 0)));
  const effectiveEvent = { ...shaped, pitch: effectivePitch };
  const effectiveDuration = shaped.duration;
  const effectiveOptions = shaped.bendPoints
    ? {
      ...options,
      bend: shaped.bendPoints.map((p) => ({ seconds: p.offset ?? p.seconds ?? 0, value: p.value }))
    }
    : options;

  // 音色质感与演奏法共享 DSP 处理链（实时播放 / 试听 / 导出完全一致）
  const chain = createArticulationChain(ctx, effectiveEvent, when, effectiveDuration, destination);
  const dest = chain.input;

  const spawnInner = (ev, w, d, opts) => {
    if (ev.synth) return spawnSynthVoice(ctx, ev.synth, ev, w, d, dest, opts);
    if (ev.voiceId === 'zun-trumpet') return spawnZunpetVoice(ctx, ev, w, d, dest);
    if (isCustomDrumKit(ev.voiceId)) return spawnDrumKitVoice(ctx, ev.voiceId, { ...ev, trim: programTrim(ev.bank ?? 128, ev.program ?? 0) }, w, d, dest);
    let resolved = bank;
    if (bank instanceof Map) resolved = bank.get(ev.libraryId || 'core') || bank.get('core') || null;
    if (resolved) {
      const preset = resolved.presetFor(ev.bank ?? 0, ev.program ?? 0);
      if (preset) {
        const handle = scheduleNote(ctx, resolved, preset, ev.pitch, {
          when: w,
          duration: d,
          velocity: Math.round(Math.max(0, Math.min(1, ev.velocity ?? .7)) * 127),
          pitchBend: ev.pitchBend ?? 0,
          bend: opts.bend,
          expression: opts.expression,
          destination: dest,
          gain: programTrim(ev.bank ?? 0, ev.program ?? 0),
          pan: 0,
          isBass: ev.instrument === 'bass',
          isDrum: ev.instrument === 'drums' || (ev.bank ?? 0) === 128
        });
        if (handle) return handle;
      }
    }
    return playVoice(ctx, { ...ev, gain: 1, pan: 0 }, w, d, dest);
  };

  if (shaped.extraFlam) {
    // 装饰音（Flam）：主击前 24ms 叠加极轻前置滚击
    const graceWhen = Math.max(ctx.currentTime, when - 0.024);
    spawnInner({ ...effectiveEvent, velocity: effectiveEvent.velocity * 0.42 }, graceWhen, Math.min(0.08, effectiveDuration), effectiveOptions);
  }
  const handle = spawnInner(effectiveEvent, when, effectiveDuration, effectiveOptions);
  const endTime = handle?.end ?? (when + effectiveDuration + 0.3);
  chain.cleanup(endTime);
  return handle;
}

function noise(ctx,duration,seed=13){const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);const samples=buffer.getChannelData(0);let value=seed|0;for(let i=0;i<samples.length;i++){value=(Math.imul(value,1664525)+1013904223)|0;samples[i]=(value>>>0)/2147483648-1;}return buffer;}

export function playVoice(ctx,event,when,duration,destination) {
  const now=Math.max(when,ctx.currentTime), nodes=[];
  const gain=ctx.createGain();const pan=ctx.createStereoPanner();pan.pan.value=event.pan||0;gain.connect(pan);pan.connect(destination);
  const instrument=event.instrument||'keys';const volume=(event.velocity??.7)*(event.gain??.7);
  const sources=[];let end=now+Math.max(.04,duration);
  const osc=(type,frequency,detune=0)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;o.detune.value=detune;sources.push(o);return o;};
  if(instrument==='drums') {
    if(event.pitch===36||event.pitch===35){const o=osc('sine',120);o.frequency.setValueAtTime(130,now);o.frequency.exponentialRampToValueAtTime(43,now+.12);o.connect(gain);gain.gain.setValueAtTime(volume*.62,now);gain.gain.exponentialRampToValueAtTime(.0001,now+.32);end=now+.34;}
    else {const src=ctx.createBufferSource();src.buffer=noise(ctx,.22,Math.floor(event.start*931+event.pitch*97));sources.push(src);const filter=ctx.createBiquadFilter();filter.type=event.pitch>=42?'highpass':'bandpass';filter.frequency.value=event.pitch>=42?6800:1800;filter.Q.value=.75;src.connect(filter);filter.connect(gain);nodes.push(filter);const length=event.pitch>=42?.065:.17;gain.gain.setValueAtTime(volume*(event.pitch>=42?.3:.46),now);gain.gain.exponentialRampToValueAtTime(.0001,now+length);end=now+.23;}
  } else {
    const frequency=440*2**((event.pitch-69)/12);const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.4;filter.frequency.value=instrument==='bass'?1100:instrument==='pad'?2200:4200;filter.connect(gain);nodes.push(filter);
    if(instrument==='pad'){osc('triangle',frequency,-6).connect(filter);osc('triangle',frequency,6).connect(filter);}
    else if(instrument==='bass'){osc('triangle',frequency).connect(filter);}
    else {osc('triangle',frequency).connect(filter);const harmonic=osc('sine',frequency*2);const partial=ctx.createGain();partial.gain.value=.13;harmonic.connect(partial);partial.connect(filter);nodes.push(partial);}
    const attack=instrument==='pad'?.09:.008;const level=volume*(instrument==='pad'?.1:instrument==='bass'?.29:.22);const release=instrument==='pad'?.45:.16;
    const a=Math.min(attack,duration*.35);gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(level,now+a);
    gain.gain.exponentialRampToValueAtTime(Math.max(.00011,level*(instrument==='keys'?.3:.7)),Math.max(now+a+.002,end));
    gain.gain.exponentialRampToValueAtTime(.0001,end+release);end+=release+.02;
  }
  for(const src of sources){src.start(now);src.stop(end);}
  let disposed=false;
  const dispose=()=>{if(disposed)return;disposed=true;for(const src of sources){try{src.stop();}catch{}src.disconnect();}nodes.forEach(n=>n.disconnect());gain.disconnect();pan.disconnect();};
  if(sources[0])sources[0].onended=dispose;
  return {stop:()=>{if(disposed)return;gain.gain.cancelScheduledValues(ctx.currentTime);gain.gain.setTargetAtTime(.0001,ctx.currentTime,.008);for(const src of sources){try{src.stop(ctx.currentTime+.04);}catch{}}},end};
}

// 轨道集合变化才重建混音图；只改推子／EQ 时直接更新参数，播放中不会断音。
function sameTrackSet(graph, project) {
  if (!graph || graph.channels.size !== project.tracks.length) return false;
  for (const track of project.tracks) if (!graph.channels.has(track.id)) return false;
  return true;
}

export function isVocalTrackAudible(track, project) {
  if (!track || track.mute) return false;
  const anySolo = (project?.tracks || []).some((item) => item.solo);
  return !anySolo || Boolean(track.solo);
}

/** 计算影响歌声渲染结果的轻量签名，用于播放中切换预设／歌姬／歌词或解除静音时自动热重载。 */
export function vocalSignature(project, voicebank) {
  if (!project?.tracks?.length) return '';
  const vocalTracks = project.tracks.filter((track) => track.kind === 'vocal');
  if (!vocalTracks.length) return '';
  const anySolo = project.tracks.some((item) => item.solo);
  return JSON.stringify({
    bpm: project.bpm || 120,
    vb: voicebank?.fingerprint || voicebank?.path || '',
    tracks: vocalTracks.map((t) => {
      const audible = !t.mute && (!anySolo || Boolean(t.solo));
      if (!audible) return { id: t.id, audible: false };
      return {
        id: t.id,
        audible: true,
        vocal: t.vocal || null,
        clips: (t.clips || []).map((c) => [c.id, c.patternId, c.start, c.length]),
        patterns: (t.patterns || []).map((p) => [
          p.id,
          p.length,
          (p.notes || []).map((n) => [
            n.start, n.pitch, n.duration, n.lyric ?? '', n.velocity ?? null,
            n.drift ?? null, n.open ?? null, n.breath ?? null, n.pit ?? null,
            n.vib ?? null, n.vibratoRate ?? null, n.phonemes ?? null,
            n.pitCurve ?? null, n.vibCurve ?? null
          ])
        ])
      };
    })
  });
}

export class AudioEngine {
  constructor() {
    this.playRequest = 0; this.preparing = false;
    this.previewRequest = 0; this.vocalPreview = new VocalPreview();
    this.context = null; this.requestedSampleRate = 0; this.running = false; this.loop = true; this.position = 0; this.loopRange = null;
    this.voices = []; this.bank = null; this.graph = null;
    this.voicebank = null; this.vocalCache = new VocalCache();
    this.vocalSegments = []; this.vocalInfo = { state: 'none' };
    this._vocalSig = ''; this._vocalReloadReq = 0; this._vocalReloadTimer = null; this._firstTick = false;
    this.audioLibrary = new AudioAssetLibrary();
    this.audioSegments = []; this.audioInfo = { loaded: 0, missing: [] };
    this.automationCycle = null;
    this.samplerBuffers = new Map(); this.samplerInfo = { loaded: 0, missing: [] }; this.chokes = new Map();
    this.controls = new Map();
    this.metronome = { on: false, volume: 0.5, accent: true };
    this.lastMetronomeBeat = -1;
    this.onPosition = () => {}; this.onRunning = () => {};
  }

  setSoundFont(bank) { this.bank = bank || null; }

  /** 多音色库：Map(libraryId → SoundFontBank)。 */
  setSoundFonts(banks) { this.banks = banks instanceof Map ? banks : null; this.bank = this.banks?.get('core') || this.bank; }

  setVoicebank(voicebank) {
    this.voicebank = voicebank || null;
    this.vocalCache.clear();
    this.vocalPreview.cache.clear();
    this.stopPreviewVowel();
    this._vocalSig = '';
    this.vocalInfo = voicebank ? { state: 'ready', name: voicebank.name, aliases: voicebank.entries.length } : { state: 'none' };
    if (this.running) {
      // 播放中切换声库：不清空旧段落，平滑热重载新歌姬声线
      this.scheduleVocalReload(70);
      return;
    }
    this.cancelPendingPlay();
    this.vocalSegments = [];
  }

  /** 展开每条轨道的 CC／弯音曲线，播放与导出共用。 */
  refreshControls(project) {
    this.controls = new Map();
    for (const track of project.tracks) {
      if (track.kind === 'audio' || track.kind === 'sampler') continue;
      const controls = buildTrackControls(project, track);
      if (controls.cc64.length || controls.cc11.length || controls.bend.length) {
        this.controls.set(track.id, controls);
      }
    }
    return this.controls;
  }

  /** 预先加载采样工作站的采样；缺失素材如实报告。 */
  async prepareSampler(project) {
    const ids = new Set();
    for (const track of project.tracks) {
      if (track.kind !== 'sampler' || !track.sampler) continue;
      if (track.sampler.sampleId) ids.add(track.sampler.sampleId);
      for (const pad of track.sampler.pads || []) if (pad.sampleId) ids.add(pad.sampleId);
    }
    if (!ids.size) { this.samplerInfo = { loaded: 0, missing: [] }; return this.samplerInfo; }
    if (!this.samplerDecodeContext) this.samplerDecodeContext = new OfflineAudioContext(1, 1, AUDIO_SAMPLE_RATE);
    const missing = [];
    await Promise.all([...ids].map(async (id) => {
      if (this.samplerBuffers.has(id)) return;
      try {
        const response = await fetch(`museline://sample/${encodeURIComponent(id)}`);
        if (!response.ok) throw new Error(`素材不可用（${response.status}）`);
        const decoded = await this.samplerDecodeContext.decodeAudioData(await response.arrayBuffer());
        this.samplerBuffers.set(id, { buffer: decoded, duration: decoded.duration });
      } catch (error) {
        missing.push({ id, reason: error?.message || '读取失败' });
      }
    }));
    this.samplerInfo = { loaded: [...ids].filter((id) => this.samplerBuffers.has(id)).length, missing };
    return this.samplerInfo;
  }

  /** 预先加载音频素材；缺失的素材如实报告。 */
  async prepareAudio(project) {
    if (!project.tracks.some((track) => track.kind === 'audio')) {
      this.audioSegments = [];
      this.audioInfo = { loaded: 0, missing: [] };
      return this.audioInfo;
    }
    if (!this.audioDecodeContext) this.audioDecodeContext = new OfflineAudioContext(1, 1, AUDIO_SAMPLE_RATE);
    const result = await this.audioLibrary.prepare(project, this.audioDecodeContext);
    this.audioSegments = audioSegmentsForProject(project).map((segment) => {
      const entry = this.audioLibrary.buffers.get(segment.assetId);
      let buffer = entry?.buffer || null;
      if (buffer && segment.warp && (segment.warp.enabled || segment.warp.semitones || segment.warp.cents)) {
        buffer = warpAudioBuffer(this.audioDecodeContext, buffer, {
          sourceBpm: segment.warp.enabled ? (segment.warp.sourceBpm || project.bpm) : null,
          targetBpm: segment.warp.enabled ? project.bpm : null,
          semitones: segment.warp.semitones || 0,
          cents: segment.warp.cents || 0
        });
      }
      return {
        ...segment,
        buffer,
        duration: buffer?.duration || entry?.duration || 0
      };
    });
    this.audioInfo = { loaded: result.loaded, missing: result.missing };
    return this.audioInfo;
  }

  /** 渲染／取回歌声段落。支持 UTAU 声库、DiffSinger 神经歌姬、VOCALOID 洛天依桥接真声与内置原创歌姬并存；
   *  skipMuted=true（默认）时自动跳过已静音或被其它轨独奏屏蔽的歌声轨，大幅提升性能。 */
  async prepareVocals(project, { onProgress = null, shouldCancel = null, commit = true, skipMuted = true } = {}) {
    const anySolo = skipMuted && project.tracks.some((track) => track.solo);
    const activeVocalTracks = project.tracks.filter(
      (track) => track.kind === 'vocal' && (!skipMuted || (!track.mute && (!anySolo || Boolean(track.solo))))
    );
    if (!activeVocalTracks.length) {
      const hasAnyVocal = project.tracks.some((track) => track.kind === 'vocal');
      const info = { state: hasAnyVocal ? 'muted' : 'none', details: [], segments: 0, misses: 0, rendered: 0, cached: 0, cancelled: false };
      if (commit) {
        this.vocalSegments = [];
        this.vocalInfo = info;
        this._vocalSig = vocalSignature(project, this.voicebank);
      }
      return { ...info, builtSegments: [] };
    }
    const hasDiff = activeVocalTracks.some(track => track.vocal?.engine === 'diffsinger');
    const hasBuiltin = activeVocalTracks.some(track => track.vocal?.engine === 'builtin');
    const hasVocaloid = activeVocalTracks.some(track => track.vocal?.engine === 'vocaloid');
    const hasUtau = activeVocalTracks.some(track => !['diffsinger', 'builtin', 'vocaloid'].includes(track.vocal?.engine));
    if (!this.voicebank && !hasDiff && !hasBuiltin && !hasVocaloid) {
      const info = { state: 'none', details: [], segments: 0, misses: 0, cancelled: false };
      if (commit) {
        this.vocalSegments = [];
        this.vocalInfo = info;
        this._vocalSig = vocalSignature(project, this.voicebank);
      }
      return { ...info, builtSegments: [] };
    }
    const context = this.getVocalDecodeContext();
    const result = hasUtau && this.voicebank
      ? await buildVocalSegments({
        project, voicebank: this.voicebank, cache: this.vocalCache, decodeContext: context, onProgress, shouldCancel, skipMuted
      })
      : { segments: [], misses: [], missing: hasUtau ? 'no-voicebank' : null, rendered: 0, cached: 0, cancelled: false };
    if (result.cancelled || shouldCancel?.()) return { state: 'cancelled', cancelled: true };
    const builtin = hasBuiltin
      ? await buildBuiltinVocalSegments({ project, decodeContext: context, cache: this.vocalCache, onProgress, shouldCancel, skipMuted })
      : { segments: [], misses: [], cancelled: false, rendered: 0, cached: 0 };
    if (builtin.cancelled || shouldCancel?.()) return { state: 'cancelled', cancelled: true };
    const diff = hasDiff
      ? await buildDiffSingerSegments(project, globalThis.museline?.diffRender, context, { onProgress, shouldCancel, skipMuted })
      : { segments: [], misses: [] };
    if (diff.cancelled || shouldCancel?.()) return { state: 'cancelled', cancelled: true };

    // VOCALOID5/6 桥接轨道：已同步真声 WAV 时直接高保真回放真声；尚未同步时自动走中文即时预览，确保不静音
    const vocaloid = hasVocaloid
      ? await buildVocaloidSegments({
        project,
        decodeContext: context,
        audioBuffers: this.audioLibrary.buffers,
        sampleRate: VOCAL_SAMPLE_RATE,
        onProgress,
        shouldCancel,
        skipMuted
      })
      : { segments: [], misses: [], cancelled: false, rendered: 0 };
    if (vocaloid.cancelled || shouldCancel?.()) return { state: 'cancelled', cancelled: true };

    const builtSegments = [...result.segments, ...builtin.segments, ...diff.segments, ...vocaloid.segments];
    const details = [...result.misses, ...builtin.misses, ...diff.misses, ...vocaloid.misses];
    const info = {
      state: builtSegments.length ? 'ready' : result.missing || 'ready',
      segments: builtSegments.length, misses: details.length, details,
      rendered: (result.rendered || 0) + (builtin.rendered || 0) + (vocaloid.rendered || 0), cached: result.cached || 0, cacheSize: this.vocalCache.size, cancelled: false
    };
    if (commit) {
      this.vocalSegments = builtSegments;
      this.vocalInfo = info;
      this._vocalSig = vocalSignature(project, this.voicebank);
    }
    return { ...info, builtSegments };
  }

  /** 播放中防抖触发歌声热重载（切换调音预设、情绪 XY、歌姬或改词时立即生效不断伴奏）。 */
  scheduleVocalReload(delayMs = 110) {
    clearTimeout(this._vocalReloadTimer);
    if (!this.running || !this.project) return;
    const req = ++this._vocalReloadReq;
    this._vocalReloadTimer = setTimeout(() => {
      this._vocalReloadTimer = null;
      this.reloadVocalsLive(req).catch(() => {});
    }, delayMs);
  }

  async reloadVocalsLive(req) {
    if (!this.running || !this.project || req !== this._vocalReloadReq) return;
    const snapshot = structuredClone(this.project);
    const sig = vocalSignature(snapshot, this.voicebank);
    const shouldCancel = () => !this.running || req !== this._vocalReloadReq;
    const res = await this.prepareVocals(snapshot, { shouldCancel, commit: false });
    if (!res || res.cancelled || shouldCancel()) return;
    this.vocalSegments = res.builtSegments || [];
    const { builtSegments: _omit, ...info } = res;
    this.vocalInfo = info;
    this._vocalSig = sig;
    // 只停掉旧歌声声部，保持伴奏乐器连贯不中断
    const kept = [];
    for (const voice of this.voices) {
      if (voice.isVocal) { try { voice.stop(); } catch {} }
      else kept.push(voice);
    }
    this.voices = kept;
    if (!this.context || !this.graph) return;
    const secondsPerBeat = 60 / this.project.bpm;
    const nowBeat = Math.max(this.position, (this.context.currentTime - this.startTime) / secondsPerBeat);
    const span = this.loopSpan();
    const length = spanLength(span);
    const startCycle = Math.max(0, Math.floor((nowBeat - span.start) / length));
    const endCycle = Math.max(startCycle, Math.floor((this.scheduledUntil - span.start) / length));
    for (let cycle = startCycle; cycle <= endCycle; cycle++) {
      if (cycle > 0 && !this.loop) break;
      const cycleStart = span.start + cycle * length;
      for (const segment of this.vocalSegments) {
        if (!segment.buffer) continue;
        const segStart = segment.startBeat;
        const segEnd = segStart + segment.buffer.duration / secondsPerBeat;
        if (segEnd <= span.start || segStart >= span.end) continue;
        const effStart = Math.max(segStart, span.start);
        const effEnd = Math.min(segEnd, span.end);
        const baseOffsetSec = (effStart - segStart) * secondsPerBeat;
        const beat = cycleStart + (effStart - span.start);
        const endBeat = cycleStart + (effEnd - span.start);
        if (beat >= nowBeat && beat < this.scheduledUntil) {
          this.scheduleVocalSegment(segment, beat, secondsPerBeat, baseOffsetSec, (effEnd - effStart) * secondsPerBeat);
        } else if (beat < nowBeat && endBeat > nowBeat) {
          const extraOffsetSec = (nowBeat - beat) * secondsPerBeat;
          const remainingSec = (endBeat - nowBeat) * secondsPerBeat;
          this.scheduleVocalSegment(segment, nowBeat, secondsPerBeat, baseOffsetSec + extraOffsetSec, remainingSec);
        }
      }
    }
  }

  getVocalDecodeContext() {
    this.vocalDecodeContext ??= new OfflineAudioContext(1, 1, VOCAL_SAMPLE_RATE);
    return this.vocalDecodeContext;
  }

  makeContext(rate) {
    return new AudioContext({ latencyHint: 'interactive', ...(rate ? { sampleRate: rate } : {}) });
  }

  async ensure() {
    if (!this.context) {
      try { this.context = this.makeContext(this.requestedSampleRate); }
      catch (error) {
        if (!this.requestedSampleRate) throw error;
        this.context = this.makeContext(0);
        this.requestedSampleRate = 0;
      }
    }
    const context = this.context;
    await ensureCompressorWorklet(context);
    if (context !== this.context) return this.ensure();
    this.refreshGraph();
    await context.resume();
    return context === this.context ? context : this.ensure();
  }

  async setSampleRate(rate) {
    if (rate !== 0 && !PCM_SAMPLE_RATES.includes(rate)) throw new Error('不支持的实时采样率。');
    if (this.context && this.requestedSampleRate === rate) return this.context.sampleRate;
    const candidate = this.makeContext(rate);
    try {
      await candidate.resume();
      await ensureCompressorWorklet(candidate);
    } catch (error) {
      await candidate.close().catch(() => {});
      throw error;
    }
    const previous = this.context;
    this.stopAll();
    this.graph?.dispose();
    this.graph = null;
    this.requestedSampleRate = rate;
    this.context = candidate;
    this.refreshGraph();
    if (previous) await previous.close().catch(() => {});
    return candidate.sampleRate;
  }

  refreshGraph() {
    if (!this.context) return;
    if (!this.project) { this.graph?.dispose(); this.graph = null; this._reverbSig = ''; return; }
    const revSig = JSON.stringify(this.project.reverb || {});
    if (sameTrackSet(this.graph, this.project) && this._reverbSig === revSig) {
      this.graph.update(this.project);
      return;
    }
    this.graph?.dispose();
    this.graph = buildMixGraph(this.context, this.project);
    this._reverbSig = revSig;
    this.graph.update?.(this.project);
  }

  /** 拖拽 EQ / 推子 / 效果器时的零拷贝实时参数更新（不克隆工程、不重建图）。 */
  updateTrackLive(track) {
    if (!this.graph || !track) return;
    const channel = this.graph.channels.get(track.id);
    if (channel) channel.applyTrack(track, this.graph.solo);
  }

  updateMasterLive(gain) {
    if (!this.graph) return;
    if (typeof this.graph.setMasterGain === 'function') this.graph.setMasterGain(gain);
    else if (this.graph.master) this.graph.master.gain.value = Math.max(0, Math.min(2.0, Number(gain) || 0));
  }

  setProject(project) {
    const oldBpm = this.project?.bpm;
    const position = this.running ? this.currentPosition() : this.position;
    this.project = structuredClone(project);
    this.events = eventsForProject(project).filter((event) => event.kind !== 'vocal');
    if (this.context) this.refreshGraph();
    this.refreshControls(this.project);
    if (this.running) {
      if (oldBpm !== project.bpm) {
        // 播放中改速：不重启、不断音，只把时间基准挪到新速度下的同一拍
        this.startTime = this.context.currentTime - beatToSeconds(project, position);
        this.scheduledUntil = position;
        this.lastMetronomeBeat = -1;
      }
      // 任意实时编辑（含自动化/混音）后失效本轮自动化周期，下一 tick 立即从当前位置无缝续排自动化斜坡
      this.automationCycle = null;
      const nextSig = vocalSignature(this.project, this.voicebank);
      if (nextSig !== this._vocalSig) {
        this.scheduleVocalReload(110);
      }
    }
  }

  cancelPendingPlay() {
    this.playRequest += 1;
  }

  async play(project, position = this.position, { onProgress = null, shouldCancel = null } = {}) {
    if (this.running) this.pause();
    const request = ++this.playRequest;
    const snapshot = structuredClone(project);
    const cancelled = () => request !== this.playRequest || Boolean(shouldCancel?.());
    this.preparing = true;
    this.activePlayRequest = request;
    try {
      await this.ensure();
      if (cancelled()) return { cancelled: true };
      this.setProject(snapshot);
      this.refreshGraph();
      const vocal = await this.prepareVocals(snapshot, { onProgress, shouldCancel: cancelled });
      if (vocal.cancelled || cancelled()) return { cancelled: true };
      await this.prepareAudio(snapshot);
      if (cancelled()) return { cancelled: true };
      await this.prepareSampler(snapshot);
      if (cancelled()) return { cancelled: true };
      const span = this.loopSpan();
      const targetPos = this._pendingSeekBeat != null ? this._pendingSeekBeat : position;
      this._pendingSeekBeat = null;
      const totalBeats = totalBeatsForProject(snapshot);
      const rawPos = clamp(targetPos, 0, Math.max(0, totalBeats - .001));
      this.position = (this.loopRange && (rawPos < span.start || rawPos >= span.end)) ? span.start : rawPos;
      this.startTime = this.context.currentTime + .045 - beatToSeconds(snapshot, this.position);
      this.scheduledUntil = this.position;
      this.lastMetronomeBeat = -1;
      this.running = true;
      this._firstTick = true;
      this.automationCycle = null;
      this.chokes = new Map();
      this.onRunning(true);
      this.tick();
      this.timer = setInterval(() => this.tick(), 25);
      return { cancelled: false };
    } finally {
      if (this.activePlayRequest === request) { this.preparing = false; this.activePlayRequest = null; }
    }
  }

  /** 播放中实时修改或取消循环时，平滑重锚时间基准，避免播放头跳拍、重复触发或误停。 */
  _reanchorForLoopChange(prevPos, oldStartTime, oldScheduledUntil) {
    if (!this.running || !this.project || !this.context) return;
    const total = totalBeatsForProject(this.project);
    const span = this.loopSpan();
    const rawPos = clamp(Number.isFinite(prevPos) ? prevPos : this.position, 0, Math.max(0, total - 0.001));
    const insideNewSpan = rawPos >= span.start && rawPos < span.end;
    const nextPos = (this.loopRange && !insideNewSpan) ? span.start : rawPos;
    const jumped = Math.abs(nextPos - rawPos) > 0.01;
    const spb = 60 / bpmAtBeat(this.project, nextPos);
    const oldAbsolute = Number.isFinite(oldStartTime) ? secondsToBeat(this.project, this.context.currentTime - oldStartTime) : nextPos;
    const lookahead = jumped ? 0 : Math.max(0, (Number.isFinite(oldScheduledUntil) ? oldScheduledUntil : oldAbsolute) - oldAbsolute);
    this.position = nextPos;
    this.startTime = this.context.currentTime - beatToSeconds(this.project, nextPos);
    this.scheduledUntil = Math.min(span.end, nextPos + lookahead);
    this.lastMetronomeBeat = -1;
    this.automationCycle = null;
    if (jumped) {
      for (const voice of this.voices) { try { voice.stop(); } catch {} }
      this.voices = [];
      this._firstTick = true;
    }
    this.onPosition(this.position);
  }

  /** 设置循环区间（拍）。传 null 表示清除局部循环并回到整首范围。 */
  setLoopRange(range) {
    const prevPos = this.running ? this.currentPosition() : this.position;
    const oldStart = this.startTime;
    const oldSched = this.scheduledUntil;
    this.loopRange = range && Number.isFinite(range.start) && Number.isFinite(range.end) ? { start: range.start, end: range.end } : null;
    this._reanchorForLoopChange(prevPos, oldStart, oldSched);
    return this.loopRange;
  }

  /** 切换循环开关；关闭时可一并清空局部循环区间，让播放平滑继续到整首结尾。 */
  setLoopEnabled(enabled, { clearRangeWhenOff = false } = {}) {
    const prevPos = this.running ? this.currentPosition() : this.position;
    const oldStart = this.startTime;
    const oldSched = this.scheduledUntil;
    this.loop = Boolean(enabled);
    if (!this.loop && clearRangeWhenOff) this.loopRange = null;
    this._reanchorForLoopChange(prevPos, oldStart, oldSched);
    return this.loop;
  }

  loopSpan() {
    const total = this.project ? totalBeatsForProject(this.project) : 0;
    return loopSpan(this.loopRange, total);
  }

  _timelineTimeFor(cycle, songBeat, span) {
    if (!hasDynamicTempo(this.project)) {
      const spb = 60 / this.project.bpm;
      const absBeat = span.start + cycle * spanLength(span) + (songBeat - span.start);
      return this.startTime + absBeat * spb;
    }
    const spanStartSec = beatToSeconds(this.project, span.start);
    const spanSec = Math.max(1e-4, beatToSeconds(this.project, span.end) - spanStartSec);
    return this.startTime + spanStartSec + cycle * spanSec + (beatToSeconds(this.project, songBeat) - spanStartSec);
  }

  currentPosition() {
    if (!this.running) return this.position;
    const elapsed = Math.max(0, this.context.currentTime - this.startTime);
    const span = this.loopSpan();
    if (!hasDynamicTempo(this.project)) {
      const beats = elapsed * this.project.bpm / 60;
      return foldBeat(beats, span, this.loop);
    }
    if (!this.loop) return secondsToBeat(this.project, elapsed);
    const spanStartSec = beatToSeconds(this.project, span.start);
    const spanSec = Math.max(1e-4, beatToSeconds(this.project, span.end) - spanStartSec);
    if (elapsed < spanStartSec) return secondsToBeat(this.project, elapsed);
    const inSpanSec = (elapsed - spanStartSec) % spanSec;
    return secondsToBeat(this.project, spanStartSec + inSpanSec);
  }

  destinationFor(note) {
    if (!this.graph) return null;
    // 鼓组按部件走各自总线（音量/声像/EQ 独立）；其它乐器传 undefined，直接进轨道输入。
    const track = this.project?.tracks?.find((item) => item.id === note.trackId);
    const isDrum = track && (track.instrument === 'drums' || track.kind === 'drums');
    return this.graph.inputFor(note.trackId, isDrum ? pieceForPitch(note.pitch) : undefined);
  }

  tick() {
    if (!this.running) return;
    const span = this.loopSpan();
    const length = spanLength(span);
    const totalBeats = totalBeatsForProject(this.project);
    const dynTempo = hasDynamicTempo(this.project);
    const elapsedSec = Math.max(0, this.context.currentTime - this.startTime);
    let absolute;
    if (!dynTempo) {
      absolute = Math.max(this.position, elapsedSec * this.project.bpm / 60);
    } else if (!this.loop) {
      absolute = Math.max(this.position, secondsToBeat(this.project, elapsedSec));
    } else {
      const spanStartSec = beatToSeconds(this.project, span.start);
      const spanSec = Math.max(1e-4, beatToSeconds(this.project, span.end) - spanStartSec);
      const cyc = Math.max(0, Math.floor((elapsedSec - spanStartSec) / spanSec));
      const inSec = elapsedSec - spanStartSec - cyc * spanSec;
      absolute = Math.max(this.position, span.start + cyc * length + (secondsToBeat(this.project, spanStartSec + Math.max(0, inSec)) - span.start));
    }
    const localBpm = bpmAtBeat(this.project, foldBeat(absolute, span, this.loop));
    const secondsPerBeat = 60 / localBpm;
    if (!this.loop && absolute >= (this.loopRange ? span.end : totalBeats)) { this.stop(); return; }
    const to = absolute + .13 / secondsPerBeat;
    // 每个循环周期按歌曲拍坐标 [span.start, span.end] 重新排自动化曲线，循环回到开头时曲线完整重放
    const cycleNow = Math.max(0, Math.floor((absolute - span.start) / length));
    if (cycleNow !== this.automationCycle && this.graph) {
      this.automationCycle = cycleNow;
      const cycleStartBeat = span.start + cycleNow * length;
      const inCycleBeat = clamp(absolute - cycleStartBeat, 0, length);
      scheduleAutomation(this.graph, this.project, {
        startBeat: span.start + inCycleBeat,
        startTime: this._timelineTimeFor(cycleNow, span.start + inCycleBeat, span),
        secondsPerBeat,
        endBeat: span.end
      });
    }
    for (let cycle = Math.max(0, Math.floor((this.scheduledUntil - span.start) / length)); cycle <= Math.floor((to - span.start) / length); cycle++) {
      if (cycle > 0 && !this.loop) break;
      const cycleStart = span.start + cycle * length;
      for (const segment of this.audioSegments) {
        if (!segment.buffer) continue;
        const segStart = segment.startBeat;
        const segEnd = segStart + Math.max(0, segment.lengthBeats || 0);
        if (segEnd <= span.start || segStart >= span.end) continue;
        const effStart = Math.max(segStart, span.start);
        const effEnd = Math.min(segEnd, span.end);
        const baseExtraOffsetSec = spanDurationSeconds(this.project, segStart, effStart);
        const sliceDurSec = spanDurationSeconds(this.project, effStart, effEnd);
        const beat = cycleStart + (effStart - span.start);
        const endBeat = cycleStart + (effEnd - span.start);
        if (beat >= this.scheduledUntil && beat < to) {
          this.scheduleAudioSegment(segment, beat, secondsPerBeat, baseExtraOffsetSec, sliceDurSec, this._timelineTimeFor(cycle, effStart, span));
        } else if (this._firstTick && beat < this.scheduledUntil && endBeat > this.scheduledUntil) {
          const songCur = span.start + (this.scheduledUntil - cycleStart);
          const extraOffsetSec = baseExtraOffsetSec + spanDurationSeconds(this.project, effStart, songCur);
          const remainingSec = spanDurationSeconds(this.project, songCur, effEnd);
          this.scheduleAudioSegment(segment, this.scheduledUntil, secondsPerBeat, extraOffsetSec, remainingSec, this._timelineTimeFor(cycle, songCur, span));
        }
      }
      for (const segment of this.vocalSegments) {
        if (!segment.buffer) continue;
        const segStart = segment.startBeat;
        const segEnd = segStart + segment.buffer.duration / secondsPerBeat;
        if (segEnd <= span.start || segStart >= span.end) continue;
        const effStart = Math.max(segStart, span.start);
        const effEnd = Math.min(segEnd, span.end);
        const baseOffsetSec = spanDurationSeconds(this.project, segStart, effStart);
        const sliceDurSec = spanDurationSeconds(this.project, effStart, effEnd);
        const beat = cycleStart + (effStart - span.start);
        const endBeat = cycleStart + (effEnd - span.start);
        if (beat >= this.scheduledUntil && beat < to) {
          this.scheduleVocalSegment(segment, beat, secondsPerBeat, baseOffsetSec, sliceDurSec, this._timelineTimeFor(cycle, effStart, span));
        } else if (this._firstTick && beat < this.scheduledUntil && endBeat > this.scheduledUntil) {
          const songCur = span.start + (this.scheduledUntil - cycleStart);
          const offsetSec = baseOffsetSec + spanDurationSeconds(this.project, effStart, songCur);
          const remainingSec = spanDurationSeconds(this.project, songCur, effEnd);
          this.scheduleVocalSegment(segment, this.scheduledUntil, secondsPerBeat, offsetSec, remainingSec, this._timelineTimeFor(cycle, songCur, span));
        }
      }
      for (const note of this.events) {
        if (note.start < span.start || note.start >= span.end) continue;
        const beat = cycleStart + (note.start - span.start);
        if (beat >= this.scheduledUntil && beat < to) {
          const destination = this.destinationFor(note);
          if (!destination) continue;
          const decorated = this.decorate(note);
          const noteWhen = this._timelineTimeFor(cycle, note.start, span);
          const noteDurSec = spanDurationSeconds(this.project, decorated.start, decorated.start + decorated.duration);
          const noteSpb = 60 / bpmAtBeat(this.project, note.start);
          const voice = note.kind === 'sampler'
            ? this.spawnSamplerVoice(note, noteWhen, noteDurSec, destination)
            : spawnVoice(this.context, this.banks || this.bank, decorated, noteWhen, noteDurSec, destination, {
              bend: (decorated.bendPoints || []).map(point => ({ seconds: point.offset * noteSpb, value: point.value })),
              expression: (decorated.expressionPoints || []).map(point => ({ seconds: point.offset * noteSpb, value: point.value }))
            });
          if (voice) this.voices.push(voice);
        }
      }
    }
    if (this.metronome.on) {
      const songNow = foldBeat(this.scheduledUntil, span, this.loop);
      const infoNow = beatToBarInfo(this.project, songNow);
      const step = pulseBeats(infoNow.timeSig);
      const firstPulse = Math.max(Math.ceil((this.scheduledUntil - 1e-9) / step), 0);
      for (let pIdx = firstPulse; pIdx * step < to; pIdx++) {
        const beat = Math.round(pIdx * step * 1000) / 1000;
        if (beat <= this.lastMetronomeBeat + 1e-6) continue;
        const cyc = Math.max(0, Math.floor((beat - span.start) / length));
        const songBeat = foldBeat(beat, span, this.loop);
        this.clickMetronome(songBeat, this._timelineTimeFor(cyc, songBeat, span));
        this.lastMetronomeBeat = beat;
      }
    }
    this._firstTick = false;
    this.scheduledUntil = to;
    this.voices = this.voices.filter(v => v.end > this.context.currentTime);
    this.position = this.currentPosition();
    this.onPosition(this.position);
  }

  /** 把延音踏板、弯音与表情曲线并入事件。 */
  decorate(note) {
    const controls = this.controls.get(note.trackId);
    if (!controls) return note;
    const decorated = decorateEvent(note, controls, this.project.bars * 4);
    return { ...note, ...decorated };
  }

  /** 直接登记本地拖入/内置合成/音频轨抓取的采样缓冲，供采样器即时回放 */
  registerSampleBuffer(sampleId, entry) {
    if (!sampleId || !entry?.buffer) return;
    this.samplerBuffers.set(sampleId, entry);
  }

  /** 采样音符：按切片／鼓垫／旋律模式播放，支持单片倒放、独立声像、共振低通滤波与互斥组。 */
  spawnSamplerVoice(note, when, duration, destination) {
    const track = this.project?.tracks.find((item) => item.id === note.trackId);
    if (!track) return null;
    const hit = resolveSamplerHit(track, note.pitch, this.samplerBuffers, { bpm: this.project.bpm });
    if (!hit?.buffer) return null;
    if (hit.choke) {
      const previous = this.chokes.get(`${note.trackId}:${hit.choke}`);
      if (previous) previous.stop();
    }
    const source = this.context.createBufferSource();
    const useBuf = hit.reverse ? reversedBufferFor(this.context, hit.buffer) : hit.buffer;
    source.buffer = useBuf;
    source.playbackRate.value = hit.rate || 1;
    const gain = this.context.createGain();
    const panner = this.context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, Number.isFinite(hit.pan) ? hit.pan : (note.pan || 0)));
    let filter = null;
    if (Number.isFinite(hit.filterCutoff) && hit.filterCutoff < 17500) {
      filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = Math.max(120, Math.min(18000, hit.filterCutoff));
      filter.Q.value = Math.max(0.5, Math.min(14, hit.filterQ || 1.0));
      source.connect(filter); filter.connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(panner); panner.connect(destination);
    const start = Math.max(when, this.context.currentTime);
    const rate = Math.max(0.05, Math.min(8, Number(hit.rate) || 1));
    const bufSpan = Math.max(0.005, hit.end - hit.offset);
    const realDur = Math.max(0.01, Math.min(bufSpan / rate, duration * 1.5));
    const bufDur = Math.min(bufSpan, realDur * rate);
    const level = Math.max(0.0001, (hit.gain ?? 1) * (note.velocity ?? 0.8));
    const fadeIn = Math.min(Math.max(0, hit.fadeIn || 0), realDur * 0.45);
    const fadeOut = Math.min(Math.max(0, hit.fadeOut || 0), realDur * 0.45);
    gain.gain.setValueAtTime(fadeIn > 0 ? 0.0001 : level, start);
    if (fadeIn > 0) gain.gain.linearRampToValueAtTime(level, start + fadeIn);
    if (fadeOut > 0 && realDur > fadeOut) {
      gain.gain.setValueAtTime(level, start + realDur - fadeOut);
      gain.gain.linearRampToValueAtTime(0.0001, start + realDur);
    }
    const playOffset = hit.reverse
      ? Math.max(0, useBuf.duration - Math.min(useBuf.duration, hit.end))
      : Math.max(0, hit.offset);
    source.start(start, playOffset, bufDur);
    const cleanup = () => { try { source.disconnect(); filter?.disconnect(); gain.disconnect(); panner.disconnect(); } catch {} };
    source.onended = cleanup;
    const handle = {
      end: start + realDur,
      stop: () => { try { source.stop(); } catch {} cleanup(); }
    };
    if (hit.choke) this.chokes.set(`${note.trackId}:${hit.choke}`, handle);
    return handle;
  }

  /** 节拍器：按拍号与复拍重音发出强拍/次强拍/弱拍提示音。直接接输出，不进导出。 */
  clickMetronome(songBeat, whenOverride = null) {
    if (!this.context) return;
    const info = beatToBarInfo(this.project, songBeat);
    const accent = this.metronome.accent !== false && info.isDownbeat;
    const subAccent = !accent && this.metronome.accent !== false && info.isSubAccent;
    const when = whenOverride != null ? whenOverride : (this.startTime + beatToSeconds(this.project, songBeat));
    if (when < this.context.currentTime - 0.02) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = accent ? 1760 : (subAccent ? 1320 : 1040);
    const level = (this.metronome.volume ?? 0.5) * (accent ? 0.32 : (subAccent ? 0.23 : 0.16));
    gain.gain.setValueAtTime(0.0001, Math.max(when, this.context.currentTime));
    gain.gain.linearRampToValueAtTime(level, Math.max(when, this.context.currentTime) + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(when, this.context.currentTime) + 0.06);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(Math.max(when, this.context.currentTime));
    oscillator.stop(Math.max(when, this.context.currentTime) + 0.07);
    oscillator.onended = () => { try { oscillator.disconnect(); gain.disconnect(); } catch {} };
  }

  scheduleAudioSegment(segment, beat, secondsPerBeat, extraOffsetSec = 0, durationOverrideSec = null, targetWhenOverride = null) {
    if (!this.graph || !segment.buffer) return;
    const destination = this.graph.inputFor(segment.trackId) || this.graph.master;
    const source = this.context.createBufferSource();
    source.buffer = segment.buffer;
    const gain = this.context.createGain();
    source.connect(gain);
    gain.connect(destination);
    const now = this.context.currentTime;
    const targetWhen = targetWhenOverride != null ? targetWhenOverride : (this.startTime + beat * secondsPerBeat);
    const lateSec = Math.max(0, now - targetWhen);
    const when = Math.max(targetWhen, now);
    const duration = durationOverrideSec == null ? segment.lengthBeats * secondsPerBeat : Math.max(0, durationOverrideSec - lateSec);
    const offset = Math.max(0, (segment.sourceOffset || 0) + extraOffsetSec + lateSec);
    if (offset >= segment.duration - 0.005) return;
    const playable = Math.min(duration, segment.duration - offset);
    if (playable <= 0.005) return;
    const fadeIn = extraOffsetSec > 0.001 ? 0 : Math.min(segment.fadeIn || 0, playable / 2);
    const fadeOut = Math.min(segment.fadeOut || 0, playable / 2);
    gain.gain.setValueAtTime(fadeIn > 0 ? 0.0001 : 1, when);
    if (fadeIn > 0) gain.gain.linearRampToValueAtTime(1, when + fadeIn);
    if (fadeOut > 0) {
      gain.gain.setValueAtTime(1, when + playable - fadeOut);
      gain.gain.linearRampToValueAtTime(0.0001, when + playable);
    }
    source.onended = () => { try { source.disconnect(); gain.disconnect(); } catch {} };
    source.start(when, offset, playable);
    this.voices.push({
      end: when + playable,
      stop: () => { try { source.stop(); } catch {} try { gain.disconnect(); source.disconnect(); } catch {} }
    });
  }

  scheduleVocalSegment(segment, beat, secondsPerBeat, offsetSeconds = 0, durationSeconds = null, targetWhenOverride = null) {
    if (!this.graph || !segment.buffer) return;
    const destination = this.graph.inputFor(segment.trackId) || this.graph.master;
    const source = this.context.createBufferSource();
    source.buffer = segment.buffer;
    source.connect(destination);
    const now = this.context.currentTime;
    const targetWhen = targetWhenOverride != null ? targetWhenOverride : (this.startTime + beat * secondsPerBeat);
    const lateSec = Math.max(0, now - targetWhen);
    const when = Math.max(targetWhen, now);
    const offset = Math.max(0, offsetSeconds + lateSec);
    if (offset >= segment.buffer.duration - 0.005) return;
    const maxPlayable = segment.buffer.duration - offset;
    const playDur = durationSeconds == null
      ? maxPlayable
      : Math.min(maxPlayable, Math.max(0, durationSeconds - lateSec));
    if (playDur <= 0.005) return;
    source.onended = () => { try { source.disconnect(); } catch {} };
    source.start(when, offset, playDur);
    this.voices.push({
      isVocal: true,
      trackId: segment.trackId,
      end: when + playDur,
      stop: () => { try { source.stop(); } catch {} try { source.disconnect(); } catch {} }
    });
  }

  pause() {
    clearTimeout(this._vocalReloadTimer);
    this._vocalReloadTimer = null;
    this._vocalReloadReq += 1;
    this.cancelPendingPlay();
    if (!this.running) return;
    this.position = this.currentPosition();
    this.running = false;
    this._firstTick = false;
    clearInterval(this.timer);
    for (const voice of this.voices) voice.stop();
    this.voices = [];
    this.onRunning(false);
  }

  stop() { this.stopPreviewVowel(); this.pause(); this.position = 0; this.onPosition(0); }

  seek(beat) {
    const nextPos = clamp(beat, 0, Math.max(0, totalBeatsForProject(this.project) - .001));
    if (this.preparing && !this.running) {
      this._pendingSeekBeat = nextPos;
      this.position = nextPos;
      this.onPosition(this.position);
      return;
    }
    const wasRunning = this.running;
    this.pause();
    this.position = nextPos;
    this.onPosition(this.position);
    if (wasRunning) this.play(this.project, this.position);
  }

  /** 紧急停止：立即停掉所有发声（含踏板延长与采样互斥组）。 */
  stopAll() {
    this.stopPreviewVowel();
    this.pause();
    for (const voice of this.voices) { try { voice.stop(); } catch {} }
    this.voices = [];
    this.chokes?.clear();
    this.metronome && (this.metronome.on = this.metronome.on);
  }

  /** 各轨压缩器的实时增益衰减（dB，负值表示压下去了）。 */
  compressorReduction() {
    const output = {};
    for (const [id, channel] of this.graph?.channels || []) output[id] = channel.reduction?.value ?? 0;
    return output;
  }

  /** 某轨的实时频谱（0..1 归一化），供 EQ 编辑器显示真实输出频谱。 */
  spectrum(trackId, bins = 64) {
    const analyser = this.graph?.channels.get(trackId)?.analyser || this.graph?.masterAnalyser;
    if (!analyser) return null;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    const output = [];
    for (let i = 0; i < bins; i++) {
      const from = Math.floor((i / bins) * data.length);
      const to = Math.max(from + 1, Math.floor(((i + 1) / bins) * data.length));
      let sum = 0;
      for (let j = from; j < to; j++) sum += data[j];
      output.push(sum / (to - from) / 255);
    }
    return output;
  }

  /** 每轨与总线的实时电平，0..1，供混音台表头使用。 */
  levels() {
    if (!this.graph) return { master: 0, masterL: 0, masterR: 0, tracks: {}, stereo: {} };
    const tracks = {};
    const stereo = {};
    for (const [id, channel] of this.graph.channels) {
      const mono = meterValue(channel.analyser);
      const l = channel.analyserL ? meterValue(channel.analyserL) : mono;
      const r = channel.analyserR ? meterValue(channel.analyserR) : mono;
      tracks[id] = Math.max(mono, l, r);
      stereo[id] = { l, r };
    }
    const masterMono = meterValue(this.graph.masterAnalyser);
    const masterL = this.graph.masterAnalyserL ? meterValue(this.graph.masterAnalyserL) : masterMono;
    const masterR = this.graph.masterAnalyserR ? meterValue(this.graph.masterAnalyserR) : masterMono;
    const telemetry = masterTelemetry(this.graph.masterAnalyserL || this.graph.masterAnalyser, this.graph.masterAnalyserR || this.graph.masterAnalyser);
    return { master: Math.max(masterMono, masterL, masterR), masterL, masterR, tracks, stereo, telemetry, polyphony: this.voices.length };
  }

  /** 读取单轨或主总线的实时 FFT 频谱数据（0..255），供 FabFilter Pro-Q 60fps 实时频谱背景使用。 */
  channelFft(trackId) {
    if (!this.graph) return null;
    const analyser = (trackId && this.graph.channels.get(trackId)?.analyser) || this.graph.masterAnalyser;
    if (!analyser) return null;
    const bins = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(bins);
    return { bins, sampleRate: this.context?.sampleRate || 44100 };
  }

  stopPreviewVowel() {
    this.previewRequest++;
    try { this.previewVowel?.stop(); } catch {}
    this.previewVowel = null;
  }

  async preview(note, track) {
    this.stopPreviewVowel();
    const request = this.previewRequest;
    const ctx = await this.ensure();
    if (track.kind === 'vocal') {
      if (request !== this.previewRequest) return;
      const buffer = await this.vocalPreview.get({
        track, voicebank: this.voicebank, pitch: note.pitch, context: this.getVocalDecodeContext()
      });
      if (request !== this.previewRequest || ctx !== this.context) return;
      const source = ctx.createBufferSource();
      const amp = ctx.createGain();
      amp.gain.value = Math.min(.8, Math.max(.25, note.velocity ?? .7));
      source.buffer = buffer;
      source.connect(amp).connect(this.graph?.master || ctx.destination);
      source.onended = () => {
        if (this.previewVowel === source) this.previewVowel = null;
        source.disconnect();
        amp.disconnect();
      };
      this.previewVowel = source;
      source.start();
      return true;
    }
    this.refreshGraph();
    const event = {
      ...note, synth: track.synth, libraryId: track.voice?.libraryId||'core', voiceId: track.voice?.instrumentId||null, trackId: track.id, instrument: track.instrument, gain: track.gain, pan: track.pan, start: 0,
      program: programForTrack(track), bank: bankForTrack(track)
    };
    const destination = this.destinationFor({ trackId: track.id, pitch: note.pitch }) || this.graph?.master || this.context.destination;
    const voice = spawnVoice(this.context, this.banks || this.bank, event, this.context.currentTime, .24, destination);
    if (voice) this.voices.push(voice);
  }
}

// 分轨渲染时把工程收窄到单条轨道：includeMuted 会忽略静音，所以不能用
// “把其它轨道静音”的方式，必须真的只留下这一条轨道。
function scopedProject(project, onlyTrackId) {
  if (!onlyTrackId) return project;
  const track = project.tracks.find((item) => item.id === onlyTrackId);
  if (!track) return project;
  return { ...project, tracks: [{ ...track, mute: false, solo: false }] };
}

// Long arrangements use several offline contexts, with preroll to settle insert and send effects.
// 8 秒窗口配合预热在万级音符满编工程下将每段活跃节点数压低 2.7x，导出速度与内存占用显著优化。
const EXPORT_WINDOW_SECONDS=8;
const EXPORT_TAIL_SECONDS=1.6;

function shiftEnvelope(points, elapsed) {
  if(!elapsed||!points.length)return points;
  const first=points.findIndex(point=>point.seconds>elapsed);
  const previous=points[(first<0?points.length:first)-1];
  if(!previous)return points.map(point=>({...point,seconds:point.seconds-elapsed}));
  const next=points[first];
  const ratio=next?(elapsed-previous.seconds)/(next.seconds-previous.seconds):0;
  const start={seconds:0,value:next?previous.value+(next.value-previous.value)*ratio:previous.value};
  return [start,...(first<0?[]:points.slice(first).map(point=>({...point,seconds:point.seconds-elapsed})))];
}

function fadeSegment(param, when, duration, elapsed, fadeIn, fadeOut, level) {
  const attack=Math.min(fadeIn||0,duration/2), release=Math.min(fadeOut||0,duration/2);
  const downAt=duration-release;
  const envelope=elapsed<attack?elapsed/attack:(release&&elapsed>downAt?(duration-elapsed)/release:1);
  param.setValueAtTime(Math.max(.0001,level*envelope),when);
  if(elapsed<attack)param.linearRampToValueAtTime(level,when+attack-elapsed);
  if(release){
    if(elapsed<downAt)param.setValueAtTime(level,when+downAt-elapsed);
    param.linearRampToValueAtTime(.0001,when+duration-elapsed);
  }
}

async function renderBuffer(project, {
  bank = null, banks = null, onlyTrackId = null, masterLimiter = true, vocalSegments = [], audioSegments = [], samplerAssets = null,
  sampleRate = 44100, channels = 2, onRenderProgress = () => {}, shouldCancel = () => false
} = {}) {
  const resolvedBank = banks instanceof Map && banks.size ? banks : bank;
  const scoped=scopedProject(project,onlyTrackId);
  const secondsPerBeat=60/project.bpm;
  const totalBeats=totalBeatsForProject(project);
  const total=Math.ceil((beatToSeconds(project,totalBeats)+EXPORT_TAIL_SECONDS)*sampleRate);
  if(total*channels*4>1.5*1024**3)throw new Error('这个长度在当前内存下无法一次渲染，请降低采样率或分段导出。');
  const events=eventsForProject(scoped,{includeMuted:Boolean(onlyTrackId)});
  if(events.length>60000)throw new Error('导出声部过密，请先减少音符或分段导出。');
  const controlMap = new Map();
  for (const track of scoped.tracks) {
    if (track.kind === 'audio' || track.kind === 'sampler') continue;
    const controls = buildTrackControls(scoped, track);
    if (controls.cc64.length || controls.cc11.length || controls.bend.length) controlMap.set(track.id, controls);
  }
  const render=(fromFrame,toFrame)=>renderWindow({
    fromFrame,toFrame,project,scoped,events,controlMap,bank:resolvedBank,onlyTrackId,masterLimiter,vocalSegments,audioSegments,samplerAssets,sampleRate,channels,secondsPerBeat
  });
  const step=Math.round(EXPORT_WINDOW_SECONDS*sampleRate);
  if(total<=step)return render(0,total);
  const warmup=Math.round(Math.max(4,(project.reverb?.seconds||2.2)+2)*sampleRate);
  const count=Math.ceil(total/step);
  const output=new AudioBuffer({length:total,numberOfChannels:channels,sampleRate});
  for(let offset=0,index=0;offset<total;offset+=step,index++){
    if(shouldCancel())throw new Error('已取消导出。');
    onRenderProgress(index,count);
    const from=Math.max(0,offset-warmup),to=Math.min(total,offset+step);
    const part=await render(from,to);
    for(let channel=0;channel<channels;channel++)output.getChannelData(channel).set(part.getChannelData(channel).subarray(offset-from),offset);
    output.compressorMode=part.compressorMode;
  }
  onRenderProgress(count,count);
  return output;
}

async function renderWindow({
  fromFrame,toFrame,project,scoped,events,controlMap,bank,onlyTrackId,masterLimiter,vocalSegments,audioSegments,samplerAssets,sampleRate,channels,secondsPerBeat
}){
  const offset=fromFrame/sampleRate,endTime=toFrame/sampleRate;
  const ctx = new OfflineAudioContext(channels, toFrame-fromFrame, sampleRate);
  await ensureCompressorWorklet(ctx);
  const graph = buildMixGraph(ctx, scoped, { includeMuted: Boolean(onlyTrackId), limiter: masterLimiter });
  const totalBeats = totalBeatsForProject(project);
  const startBeatWin = secondsToBeat(project, offset);
  const endBeatWin = Math.min(totalBeats, secondsToBeat(project, endTime));
  scheduleAutomation(graph, scoped, { startBeat: startBeatWin, startTime: 0, secondsPerBeat: 60 / bpmAtBeat(project, startBeatWin), endBeat: endBeatWin });
  const samplerBuffers = samplerAssets || new Map();
  const trackById = new Map(scoped.tracks.map((item) => [item.id, item]));
  const offlineChokes = new Map();
  for (const rawEvent of events) {
    const rawStartSec = beatToSeconds(project, rawEvent.start);
    if (rawEvent.kind === 'vocal' || rawStartSec >= endTime) continue;
    const controls = controlMap.get(rawEvent.trackId);
    const event = controls ? { ...rawEvent, ...decorateEvent(rawEvent, controls, totalBeats) } : rawEvent;
    const timelineWhen = beatToSeconds(project, event.start);
    const duration = spanDurationSeconds(project, event.start, event.start + event.duration);
    const elapsed = Math.max(0, offset - timelineWhen);
    if (elapsed >= duration && event.kind !== 'sampler') continue;
    const when = Math.max(0, timelineWhen - offset);
    const track = trackById.get(event.trackId);
    const isDrum = Boolean(track && (track.instrument === 'drums' || track.kind === 'drums'));
    if (isDrum && elapsed > 0.01) continue;
    const destination = graph.inputFor(event.trackId, isDrum ? pieceForPitch(event.pitch) : undefined);
    if (!destination) continue;
    if (event.kind === 'sampler') {
      const hit = resolveSamplerHit(track, event.pitch, samplerBuffers, { bpm: project.bpm });
      if (!hit?.buffer) continue;
      const rate = Math.max(0.05, Math.min(8, Number(hit.rate) || 1));
      const bufSpan = Math.max(0.005, hit.end - hit.offset);
      const realDur = Math.max(0.01, Math.min(bufSpan / rate, duration * 1.5));
      if (elapsed >= realDur) continue;
      const chokeKey = hit.choke ? `${event.trackId}:${hit.choke}` : null;
      if (chokeKey) {
        const prev = offlineChokes.get(chokeKey);
        if (prev && when > prev.startWhen && when < prev.endWhen) {
          try {
            prev.gain.gain.cancelScheduledValues(when);
            prev.gain.gain.setValueAtTime(prev.level, when);
            prev.gain.gain.linearRampToValueAtTime(0.0001, when + 0.004);
            prev.source.stop(when + 0.005);
          } catch {}
        }
      }
      const source = ctx.createBufferSource();
      const useBuf = hit.reverse ? reversedBufferFor(ctx, hit.buffer) : hit.buffer;
      source.buffer = useBuf;
      source.playbackRate.value = rate;
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, Number.isFinite(hit.pan) ? hit.pan : (event.pan || 0)));
      if (Number.isFinite(hit.filterCutoff) && hit.filterCutoff < 17500) {
        const flt = ctx.createBiquadFilter();
        flt.type = 'lowpass';
        flt.frequency.value = Math.max(120, Math.min(18000, hit.filterCutoff));
        flt.Q.value = Math.max(0.5, Math.min(14, hit.filterQ || 1));
        source.connect(flt); flt.connect(gain);
      } else {
        source.connect(gain);
      }
      gain.connect(panner); panner.connect(destination);
      const level = Math.max(.0001,(hit.gain??1)*(event.velocity??.8));
      fadeSegment(gain.gain, when, realDur, elapsed, hit.fadeIn || 0, hit.fadeOut || 0, level);
      const baseOff = hit.reverse
        ? Math.max(0, useBuf.duration - Math.min(useBuf.duration, hit.end))
        : Math.max(0, hit.offset);
      const remainingReal = realDur - elapsed;
      const remainingBuf = Math.max(0.001, Math.min(bufSpan - elapsed * rate, remainingReal * rate));
      source.start(when, Math.max(0, baseOff + elapsed * rate), remainingBuf);
      if (chokeKey) {
        offlineChokes.set(chokeKey, { source, gain, level, startWhen: when, endWhen: when + remainingReal });
      }
      continue;
    }
    const points = source => (source || []).map(point=>({seconds:point.offset*secondsPerBeat,value:point.value}));
    spawnVoice(ctx,bank,event,when,duration-elapsed,destination,controls?{
      bend:shiftEnvelope(points(event.bendPoints),elapsed),
      expression:shiftEnvelope(points(event.expressionPoints),elapsed)
    }:{});
  }
  // 音频轨：素材缓冲直接排进混音图，带源偏移与淡入淡出
  if (audioSegments?.length) {
    for (const segment of audioSegments) {
      if (!segment.buffer || !scoped.tracks.some((track) => track.id === segment.trackId)) continue;
      const timelineWhen = beatToSeconds(project, segment.startBeat);
      const elapsed = Math.max(0,offset-timelineWhen), when = Math.max(0,timelineWhen-offset);
      const assetOffset = Math.min(segment.sourceOffset,Math.max(0,segment.duration-.01));
      const clipDurSec = spanDurationSeconds(project, segment.startBeat, segment.startBeat + segment.lengthBeats);
      const playable = Math.max(.01,Math.min(clipDurSec,segment.duration-assetOffset));
      if(timelineWhen>=endTime||elapsed>=playable)continue;
      const deviceSource=ctx.createBufferSource(),gain=ctx.createGain();
      deviceSource.buffer=segment.buffer;
      deviceSource.connect(gain).connect(graph.inputFor(segment.trackId)||graph.master);
      fadeSegment(gain.gain,when,playable,elapsed,segment.fadeIn,segment.fadeOut,1);
      deviceSource.start(when,assetOffset+elapsed,playable-elapsed);
    }
  }
  // 歌声轨：渲染好的段落直接排进同一条混音图
  if (vocalSegments?.length) {
    for (const segment of vocalSegments) {
      if (!segment.buffer || !scoped.tracks.some(track=>track.id===segment.trackId)) continue;
      const timelineWhen=beatToSeconds(project, segment.startBeat);
      const elapsed=Math.max(0,offset-timelineWhen);
      if(timelineWhen>=endTime||elapsed>=segment.buffer.duration)continue;
      const source = ctx.createBufferSource();
      source.buffer = segment.buffer;
      source.connect(graph.inputFor(segment.trackId) || graph.master);
      source.start(Math.max(0,timelineWhen-offset),elapsed);
    }
  }
  let rendered;
  try {
    rendered = await ctx.startRendering();
    rendered.compressorMode = graph.compressorMode;
  } finally {
    try { graph.dispose(); } catch {}
  }
  return rendered;
}

export async function renderWav(project, { bank = null, vocalSegments = [], audioSegments = [], samplerAssets = null } = {}) {
  return encodeWav(await renderBuffer(project, { bank, vocalSegments, audioSegments, samplerAssets }));
}

/** 通用渲染：可按目标采样率／声道渲染并返回 AudioBuffer（供多格式导出使用）。 */
export async function renderProjectBuffer(project, options = {}) {
  return renderBuffer(project, options);
}

/** 分轨导出：每条轨道单独渲染（含自身 EQ／压缩／推子／声像／发送，不含总线限制器），
 *  另外给一份完整主混音。分轨相加接近主混音，便于继续在别处混。 */
export async function renderStems(project, { bank = null, vocalSegments = [], audioSegments = [], samplerAssets = null, onProgress = () => {} } = {}) {
  const stems = [];
  stems.compressorMode = 'unknown';
  const shouldCancel = () => Boolean(typeof onProgress === 'function' && onProgress.canceled?.());
  onProgress(0, project.tracks.length + 1);
  if (shouldCancel()) throw new Error('已取消导出。');
  const master = await renderBuffer(project, { bank, vocalSegments, audioSegments, samplerAssets, shouldCancel });
  stems.push({ id: 'master', name: '主混音', trackId: null, bytes: encodeWav(master) });
  onProgress(1, project.tracks.length + 1);
  for (let index = 0; index < project.tracks.length; index++) {
    if (shouldCancel()) throw new Error('已取消导出。');
    const track = project.tracks[index];
    const buffer = await renderBuffer(project, { bank, vocalSegments, audioSegments, samplerAssets, onlyTrackId: track.id, masterLimiter: false, shouldCancel });
    stems.push({ id: track.id, name: track.name, trackId: track.id, bytes: encodeWav(buffer) });
    onProgress(index + 2, project.tracks.length + 1);
  }
  return stems;
}

export function encodeWav(buffer){const frames=buffer.length,channels=buffer.numberOfChannels;const out=new ArrayBuffer(44+frames*channels*2),view=new DataView(out);const write=(offset,string)=>{for(let i=0;i<string.length;i++)view.setUint8(offset+i,string.charCodeAt(i));};write(0,'RIFF');view.setUint32(4,out.byteLength-8,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,buffer.sampleRate,true);view.setUint32(28,buffer.sampleRate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,frames*channels*2,true);const samples=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));let offset=44;for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const s=clamp(samples[c][i],-1,1);view.setInt16(offset,Math.round(s*(s<0?32768:32767)),true);offset+=2;}return new Uint8Array(out);}
