import { PROJECT_FILE_ACCEPT, isProjectPath, projectFilename } from './project-file.mjs';
import { enhanceParameters } from './parameter-controls.mjs';
import { makeIcon, HARMONIA_LOGO_SVG, HARMONIA_WORDMARK_SVG } from './icons.mjs';
import { smoothScroll, prefersReducedMotion } from './smooth-scroll.mjs';
import { trackFamily, familyRollMeta, characterPixelMotif, characterEnergyMarkup, trackSlotArtMarkup, drumRowInfo, drumPieceIcon } from './track-character.mjs';
import { renderVocalClip } from './vocal/index.mjs';
import { shapeClearLead } from './vocal/lead.mjs';
import { defaultVocalLyric } from './vocal/preview.mjs';
import { requestRecordingInput } from './recording-input.mjs';
import { assignInstruments as assignPresets, choosePreset, presetLabel, GM_PROGRAMS, gmLabel, kindForProgram } from './gm.mjs';
import { DEMO_VOCAL_ID } from './demo-vocal.mjs';
const DEMO_CN_VOCAL_ID = 'qiandeng-teto-lead';
const demoCache = new Map();
async function loadDemoSong(which = 'alice') {
  const key = which === 'cn' ? 'cn' : 'alice';
  if (demoCache.has(key)) return structuredClone(demoCache.get(key));
  const file = key === 'cn' ? './build/demos/qiandeng-cn.json' : './build/demos/alice-maestra.json';
  const res = await fetch(file);
  if (!res.ok) throw new Error('无法加载内置示例工程：' + file);
  const data = await res.json();
  demoCache.set(key, data);
  return structuredClone(data);
}
import { trackSlotInstrumentSvg } from './pixel-art.mjs';
import { DANCER_GROUPS, DANCERS, getDancer, nextDancerId, pickIdleEasterEgg, dancerSpriteSvg } from './dancers.mjs';
import { pedalboardMarkup } from './pedalboard.mjs';
import { normalizePostFx, applyPostFxScene, denoiseAudioBuffer, postFxSummary } from './post-fx.mjs';
import { openThirdPartyPluginHub } from './plugin-hub.mjs';
import { mountSamplerStudio } from './sampler-studio.mjs';
import { mountVocalStudio } from './vocal-studio.mjs';
import { getBuiltinSinger, singerPixelAvatarSvg } from './vocal/builtin-singers.mjs';
import {
  AGENT_TOOLS,
  AGENT_SYSTEM_PROMPT,
  DESTRUCTIVE_TOOLS,
  MAX_AGENT_STEPS,
  MAX_CONTINUOUS_STEPS,
  MAX_FULL_ACCESS_STEPS,
  estimateApiCost,
  executeAgentTool,
  parseLocalIntent,
  selectToolsForPrompt,
  compactProjectContext,
  extractTextToolCalls,
  auditProjectForAgent,
  analyzeMixAudio
} from './agent-api.mjs';
import { AI_SKILLS, getAllSkills, saveUserSkill, deleteUserSkill, resolveActiveSkills } from './ai-skills.mjs';
import { VoiceController } from './voice-control.mjs';
import { VOCAL_LANGUAGES, phonemize, kanaSyllables } from './vocal/phonemes.mjs';
import { DRUM_PIECES, normalizeDrums, drumsAreCustom, pieceForPitch, drumPieceInfo } from './drums.mjs';
import { isCustomDrumKit } from './drum-kits.mjs';
import { articulationsForTrack, articulationInfo, normalizeArticulation } from './articulations.mjs';
import { groupLyricPhrases } from './lyric-lane.mjs';
import { ensureTrackColors } from './palette.mjs';
import { nextGrid, gridLabel } from './grid.mjs';
import { suggestCvAliases } from './vocal/oto.mjs';
import { noteArticulations, sampleReadWindow } from './vocal/render.mjs';
import { workshopMarkup, bindWorkshop, ensureWorkflow } from './vocal-workshop.mjs';
import { resolveWorkshopRender, workshopNotes } from './vocal-graph.mjs';
import { CLEAR_LEAD_STYLE, VOCAL_STYLE_PRESETS, presetStyleFor, pitchOffsetAt, planPitchCurve, normalizeVocalStyle, tokenizeSmartLyrics } from './vocal/pitch.mjs';
import { curveAt, diffSingerNote, DIFFSINGER_FPS, EXPRESSION_CURVES, movePhonemeBoundary, normalizeCurve, normalizePhonemes, phonemeSpans, phonemeTiming } from './vocal/articulation.mjs';
import { applyPreset, applyPedalsToTrack, normalizePedals, applyAdsr, readAdsr, GOODIZER_MODES } from './pedals.mjs';
import { MAX_CHANNEL_GAIN, UNITY_GAIN, FADER_TICKS, formatDb, gainToFaderNorm, faderNormToGain, snapPan, formatPanPro } from './console-math.mjs';
import { openMelodyneStudio, mountMelodyneStudio } from './melodyne.mjs';
import { mountStepSequencer } from './step-sequencer.mjs';
import { parseUstx, ustxToVocalTrack, exportTrackToUstx } from './ustx.mjs';
import { PROJECT_TEMPLATES, buildTemplateProject, initWebMidi, openCommandPalette } from './pro-studio.mjs';
import { loadRecordingConfig, saveRecordingConfig, applyLatencyCompensation, applyLatencyShift, recordTakeToClip, switchClipTake, deleteClipTake, runCountIn } from './recording-pro.mjs';
import { normalizeLoopRange, resolveLoopDrag, resolveLoopEdgeResize, resolveLoopMove, MIN_LOOP_BEATS } from './loop.mjs';
import { ZEN_SLOTS, ZEN_ACTIONS, DEFAULT_ZEN_KEYMAP, loadZenKeymap, saveZenKeymap, zenSlotFor, slotLabel, actionLabel, actionIcon } from './zen.mjs';
import { installContextHelp } from './context-help.mjs';
import { defaultSynth } from './synth.mjs';
import { openSynthWorkshop } from './synth-workshop.mjs';
import {INSTRUMENTS as LEGACY_INSTRUMENTS,uid,clone,clamp,snap,noteName,newProject,demoProject,createTrack,createVocalTrack,createAudioTrack,createSamplerTrack,audioClip,validateProject,eventsForProject,History,normalizeProject,deepEqual} from './model.mjs';
import {Voicebank} from './vocal/index.mjs';
import {AudioEngine,renderStems} from './audio.mjs';
import {exportMidi,importMidi} from './midi.mjs';
import {loadSoundFontBank,listPresets} from './soundfont.mjs';
import {normalizeMix,normalizeReverb} from './mix.mjs';
import {REVERB_MODELS,REVERB_SIZES,reverbModelParams} from './reverb.mjs';
import {AUTOMATION_PARAMS,sortAutomation,automationValueAt,AUTOMATION_MAX_POINTS} from './model.mjs';
import {createTapState,tap as tapTempo,formatBpm} from './tempo.mjs';
import {CATEGORIES,INSTRUMENTS,getInstrument,categoryOf,searchInstruments,instrumentForLegacy,voiceFor} from './instruments.mjs';
import {normalizeSlices,gridSlices,autoSlices,arrangeSlices,assignPads,resolveSamplerHit,samplerSampleIds,noteForSlice,classifyDrumName} from './sampler.mjs';
import {SCALES,SCALE_CHOICES,scaleId,scaleInfo,isInScale,nearestScalePitch,scaleDegreeInfo,scaleDegreeLegend,ROOT_NOTE_NAMES} from './scales.mjs';
import {legato,scaleLength,quantizeNotes,transpose,limitToScale,chordNotes,arpeggiate,strumNotes,duplicate,scaleVelocity,humanize,CHORD_QUALITIES} from './tools.mjs';
import {CONTROLLER_LANES,SUSTAIN_CC,EXPRESSION_CC,MODULATION_CC} from './expression.mjs';
import {EQ_TYPES,EQ_PRESETS,EQ_MAX_BANDS,makeBand,normalizeBands,curvePoints,bandCurvePoints,frequencyToX,xToFrequency,presetBands} from './eq.mjs';
import {encodeExport,formatInfo,limitTruePeak,normalizeBuffer,sliceBuffer} from './export.mjs';
import {PCM_SAMPLE_RATES,rateLabel} from './audio-rates.mjs';
import {TIME_SIG_PRESETS,normalizeTimeSig,normalizeTempoMap,normalizeMeterMap,formatTimecode,totalBeatsForProject,buildBarTable,hasCustomMeter} from './tempo-map.mjs';
import {paintArrangeCanvas,paintPianoCanvas} from './canvas-views.mjs';
import {analyzeAudioBlobs,snapAudioBlobsToScale,resynthesizeAudioBlobs} from './audio-melodyne.mjs';
import {MIDI_LEARN_PARAMS,MidiLearnController} from './midi-learn.mjs';
import {setCompRegion,clearCompRegions} from './recording-pro.mjs';
import {renderProjectBuffer,encodeWav} from './audio.mjs';

const $=id=>document.getElementById(id), bridge=window.museline;
const platform=bridge?.platform||(/Mac/i.test(navigator.platform||'')?'darwin':'win32');
const isMac=platform==='darwin',isWindows=platform==='win32';
document.documentElement.dataset.platform=platform;
// Windows/Linux 用 Ctrl 表达 macOS 的 ⌘，Option 即 Alt。
const keyHints=text=>isMac?text:String(text).replace(/单独按 ⌘/g,'单独按 Ctrl').replace(/按住 ⌘/g,'按住 Ctrl').replace(/\+ ⌘ 数字键/g,'+ Ctrl 数字键').replace(/⌘ \+/g,'Ctrl +').replace(/⌘`…⌘0/g,'Ctrl+`…Ctrl+0').replace(/⇧⌘/g,'Ctrl+Shift+').replace(/⌘⇧/g,'Ctrl+Shift+').replace(/⌘/g,'Ctrl+').replace(/⇧/g,'Shift+').replace(/⌥/g,'Alt+').replace(/Option(?= 拖动| \+)/g,'Alt');
const baseName=file=>String(file||'').split(/[\\/]/).filter(Boolean).pop()||'';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={play:'M6 3 19 11 6 19Z',pause:'M7 4v14M15 4v14',stop:'M5 5h12v12H5z',undo:'M8 5 3 10l5 5M3 10h9a6 6 0 0 1 6 6',redo:'m14 5 5 5-5 5m5-5h-9a6 6 0 0 0-6 6',loop:'m4 7 3-3h9l3 3v4M19 15l-3 3H7l-3-3v-4M4 7h4M19 15h-4',pencil:'m4 15-1 5 5-1L19 8l-4-4ZM13 6l4 4',plus:'M11 4v14M4 11h14',close:'m5 5 12 12M17 5 5 17',spark:'m11 2 2.5 6.5L20 11l-6.5 2.5L11 20l-2.5-6.5L2 11l6.5-2.5ZM19 2v4M17 4h4',save:'M4 3h12l3 3v14H3V3ZM7 3v6h8V3M7 20v-7h9v7',export:'M11 14V3m-4 4 4-4 4 4M4 13v7h14v-7',keys:'M3 4h16v15H3ZM7 4v9M11 4v9M15 4v9M7 13v6M11 13v6M15 13v6',pad:'M3 9c3-9 5 9 8 0s5 9 8 0M3 15c3-9 5 9 8 0s5 9 8 0',bass:'M11 3v13a3 3 0 1 1-2-3M11 4l7-2v4l-7 2',drums:'M4 9c0-3 14-3 14 0s-14 3-14 0ZM4 9v8c0 3 14 3 14 0V9M7 2l8 4M16 1 8 6M7 11v7M15 11v7',lock:'M6 10V7a5 5 0 0 1 10 0v3M4 10h14v10H4ZM11 14v3',unlock:'M16 7a5 5 0 0 0-10 0v3M4 10h14v10H4ZM11 14v3',settings:'M9 3h4l1 3 3 1 2 4-2 3-1 3-4 2-3-2-3-1-2-4 2-3ZM11 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6',help:'M8 7a3 3 0 1 1 5 2c-2 1-2 2-2 3M11 16h.01M21 11a10 10 0 1 1-20 0 10 10 0 0 1 20 0',trash:'M4 6h14M8 6V3h6v3M6 6l1 14h9l1-14M9 10v6M13 10v6',copy:'M8 3h11v13H8ZM5 7H3v13h11v-2',music:'M8 4v12a3 3 0 1 1-2-3M8 5l10-3v12a3 3 0 1 1-2-3',headphones:'M3 13v-2a8 8 0 0 1 16 0v2M3 12h4v7H3ZM15 12h4v7h-4',ghost:'M5 19V9a6 6 0 0 1 12 0v10l-3-2-3 2-3-2ZM8 9h.01M14 9h.01',arrow:'m8 5 6 6-6 6',mixer:'M5 3v6h3V3H5ZM5 12v7M11 3v3h3V3h-3ZM11 9v10M17 3v8h3V3h-3ZM17 14v5',clock:'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM11 6v5l3 2',layers:'M11 3 3 7l8 4 8-4ZM3 11l8 4 8-4M3 15l8 4 8-4',tools:'M6 3v6M3 6h6M15 5l-9 9M4 20l3-3M14 3l5 5-3 3-5-5Z',penHold:'M4 15l-1 5 5-1L19 8l-4-4ZM14 4l4 4M5 19l2-2',folder:'M3 6h6l2 2h8v11H3Z'};
const icon=makeIcon(paths);
const APP_VERSION='2.3.0';
const logo=HARMONIA_LOGO_SVG;
const wordmark=`<span class="brand-wordmark gothic-wordmark">Harmonia</span>`;
const keyLaneWidth=()=>currentTrack()?.instrument==='drums'?116:54;
let project=newProject();
ensureTrackColors(project);
const history=new History(), audio=new AudioEngine();
const playbackRateKey='museline-playback-sample-rate';
try {
  const rate=Number(localStorage.getItem(playbackRateKey));
  if(PCM_SAMPLE_RATES.includes(rate))audio.requestedSampleRate=rate;
} catch {}
function loadCompanionId(){
  try{
    const saved=localStorage.getItem('kithara.companion.v1');
    if(saved&&DANCERS.some(d=>d.id===saved))return saved;
  }catch{}
  return 'clippy';
}
function loadCompanionPos(){
  try{
    const raw=JSON.parse(localStorage.getItem('kithara.companion.pos.v1')||'null');
    if(raw&&Number.isFinite(raw.x)&&Number.isFinite(raw.y))return {x:raw.x,y:raw.y};
  }catch{}
  return null;
}
const state={trackId:project.tracks[0].id,clipId:project.tracks[0].clips[0].id,patternId:project.tracks[0].patterns[0].id,notes:new Set(),grid:.5,lastNoteDuration:null,beatWidth:52,timelineBeat:28,ghost:true,articulation:'normal',centerEditor:true,autoSave:localStorage.getItem('kithara.autosave.v1')!=='0',recConfig:loadRecordingConfig(),recPopoverOpen:false,recCountInText:'',inputMonitorActive:false,inputLevel:0,dancersOpen:localStorage.getItem('kithara.companion.open.v1')!=='0',dancerPickerOpen:false,companionId:loadCompanionId(),companionPos:loadCompanionPos(),companionFrame:0,companionMode:'idle',companionAction:'',companionLastAction:'',companionBubble:null,companionEasterUntil:0,companionLastActivityAt:Date.now(),companionNextEggAt:Date.now()+16000,companionBlinkUntil:0,companionNextBlinkAt:Date.now()+3200,companionWasDancing:false,aiOpen:false,aiMode:'auto',aiEcoMode:false,aiContinuous:true,aiFullAccess:localStorage.getItem('kithara.ai.fullAccess.v1')==='1',aiPinnedSkills:new Set(),aiCopiedIdx:-1,aiPrompt:'',aiBusy:false,aiProgress:0,aiStatusText:'',aiStreamText:'',aiStreamReasoning:'',aiBlueprint:null,aiLastScore:null,aiError:'',aiMessages:[],aiSteps:[],aiPendingConfirm:null,aiSnapshot:null,aiCost:{totalTokens:0,usd:0},aiListening:false,aiAbortFlag:false,lowerTab:'piano',cmdPaletteOpen:false,cmdQuery:'',midiInputs:[],midiActive:false,proposal:null,proposalRevision:0,revision:0,dirty:false,savedText:'示例工程 · 可以直接编辑',lastSurface:'piano',connection:null,recording:false,recordStarted:0,busy:false,previewing:false,sf2:null,sf2Status:'idle',sf2Error:'',mixerOpen:false,expandedPanel:null,banks:new Map(),fonts:[],browserLibrary:'core',progress:null,exportCanceled:false,voicebank:null,voicebankStatus:'none',voicebankError:'',audioMissing:{},sampleMissing:{},recordingAudio:false,audioInputs:[],audioInputId:'',automationParam:'volume',instrumentCategory:'keys',instrumentQuery:'',sampleBrowser:{folderId:null,query:'',files:[],folders:[]},samplerTab:'slices',selectedPad:null,controllerLane:'velocity',laneOpen:false,singerOpen:false,armed:new Set(),harmonyOpen:false,harmonyPreset:'third-below',harmonySemitones:-4,aliasQuery:'',curvePoint:null,scaleSnap:false,scaleOpen:false,toolsOpen:false,quantStrength:1,
  zen:false,zenKeymap:loadZenKeymap(),loopRange:null,loopDraft:null,hover:null,keyEdit:{continuous:false},mouselessHold:{q:false,w:false,e:false,r:false,qNote:null,qBefore:null,wBefore:null,wDeleted:false,eBefore:null,eCutIds:new Set(),editBefore:null,editLabel:'',editTimer:0},tapBpm:null,tapCount:0,metronome:{on:false,volume:.5,accent:true},metaGuard:{down:false,used:false}};
const tapState=createTapState();
let autosaveTimer,fileAutoSaveTimer,toastTimer,specVocalTimer,lowerDockCleanup=null,gesture,recorder,recordStream,recordTimer,audioRecorder=null,lastLaneClick=null,activeLoopDragCancel=null,recordCanceled=false,audioRecordCanceled=false;
function scheduleSpeculativeVocalRender(){
  clearTimeout(specVocalTimer);
  const anySolo=project.tracks.some(t=>t.solo);
  const hasAudibleVocal=project.tracks.some(t=>t.kind==='vocal'&&!t.mute&&(!anySolo||t.solo)&&(t.patterns||[]).some(p=>p.notes?.length));
  if(!hasAudibleVocal||audio.running||state.busy||state.playPreparing)return;
  specVocalTimer=setTimeout(async()=>{
    if(audio.running||state.busy||state.playPreparing)return;
    try{
      await audio.prepareVocals(clone(project),{
        shouldCancel:()=>audio.running||state.playPreparing,
        commit:false,
        skipMuted:true
      });
      const badge=$('save-status');
      if(badge&&!audio.running&&state.dirty===false)badge.title='歌声引擎后台预渲染已就绪，按空格零等待开唱';
    }catch{}
  },450);
}
const currentTrack=()=>project.tracks.find(t=>t.id===state.trackId)||project.tracks[0];
const currentClip=()=>currentTrack()?.clips.find(c=>c.id===state.clipId)||null;
const currentPattern=()=>{const t=currentTrack();return t?.patterns.find(p=>p.id===(currentClip()?.patternId||state.patternId))||t?.patterns[0];};
function toast(message,kind='info'){
  // 所有即时提示都走左下角状态行，不再弹右下角浮条或对话框。
  const line=$('status-message');
  if(!line){return;}
  line.textContent=String(message||'');
  line.dataset.kind=kind;
  line.classList.add('active');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{line.classList.remove('active');line.textContent='';},kind==='error'?6000:3200);
}
function friendlyError(error){
  const text=String(error?.message||error||'').replace(/^Error invoking remote method '[^']*':\s*(Error:\s*)?/,'').replace(/^Error:\s*/,'');
  if(/No handler registered|not registered/i.test(text))return '桌面服务未就绪，请重启应用后再试。';
  return text;
}
function errorMessage(error){toast(friendlyError(error),'error');}
function selectedIdsValid(){const track=currentTrack();state.trackId=track.id;if(!track.patterns.some(p=>p.id===state.patternId))state.patternId=track.patterns[0].id;if(!track.clips.some(c=>c.id===state.clipId))state.clipId=track.clips[0]?.id||null;const ids=new Set(currentPattern().notes.map(n=>n.id));state.notes=new Set([...state.notes].filter(id=>ids.has(id)));}
function markChanged(before,label){if(deepEqual(before,project))return;try{validateProject(project);}catch(error){project=before;render();throw error;}history.push(before,label,project);state.dirty=true;state.revision++;state.savedText=state.autoSave?'已修改 · 即将自动保存':'已修改 · 自动恢复中';bridge?.dirty(true);audio.setProject(project);scheduleSpeculativeVocalRender();if(state.previewing){audio.stop();state.previewing=false;}clearTimeout(autosaveTimer);clearTimeout(fileAutoSaveTimer);autosaveTimer=setTimeout(async()=>{try{if(bridge){const result=await bridge.autosave(clone(project));if(!result.ok)throw new Error(result.error);}else localStorage.setItem('museline-draft-v1',JSON.stringify(project));const ts=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});state.savedText=state.autoSave?`已自动暂存 · ${ts}`:'已保存自动恢复副本';updateStatus();}catch{state.savedText='自动恢复失败，请按 ⌘S 保存';updateStatus();}},650);if(state.autoSave&&bridge?.saveProject){fileAutoSaveTimer=setTimeout(async()=>{if(!state.dirty||!state.autoSave)return;try{const res=await bridge.saveProject({project:clone(project),saveAs:false,silent:true});if(res?.ok&&!res.skipped){state.dirty=false;const ts=new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'});state.savedText=`已自动保存 · ${ts}`;bridge?.dirty(false);updateStatus();}}catch{}},2500);}}
function mutate(label,fn){const before=clone(project);try{fn();selectedIdsValid();markChanged(before,label);render();}catch(error){project=before;render();errorMessage(error);}}
function chooseClip(trackId,clipId){const previousTrack=state.trackId,previousPattern=state.patternId;state.trackId=trackId;state.clipId=clipId;state.patternId=currentClip()?.patternId||currentTrack().patterns[0].id;state.notes.clear();if(currentTrack().kind!=='vocal')state.singerOpen=false;if(previousTrack!==trackId||previousPattern!==state.patternId)state.centerEditor=true;}
function undo(){const previous=history.undo(project);if(!previous)return;project=previous;state.revision++;state.dirty=true;state.savedText='已撤销';bridge?.dirty(true);selectedIdsValid();audio.setProject(project);render();scheduleRecovery();}
function redo(){const next=history.redo(project);if(!next)return;project=next;state.revision++;state.dirty=true;state.savedText='已重做';bridge?.dirty(true);selectedIdsValid();audio.setProject(project);render();scheduleRecovery();}
function scheduleRecovery(){clearTimeout(autosaveTimer);autosaveTimer=setTimeout(()=>bridge?.autosave(clone(project)),400);}
const inScale=pitch=>isInScale(pitch,project.root,project.scale);

function captureScroll(){return {pianoLeft:$('piano-scroll')?.scrollLeft||0,pianoTop:$('piano-scroll')?.scrollTop??828,arrangeLeft:$('arrange-scroll')?.scrollLeft||0,arrangeTop:$('arrange-scroll')?.scrollTop||0};}
function arrangeRowHeight(){return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chrome-track'))||78;}
// 高度只在“整行”处截断：半行被切开会显得像坏掉
function snapArrangeHeight(value){
  const row=arrangeRowHeight();
  const ruler=32;
  const main=document.querySelector('.main');
  const mainHeight=main?main.getBoundingClientRect().height:innerHeight*0.7;
  const budget=Math.max(row*2,Math.min(mainHeight-260,innerHeight*0.72));
  const rows=Math.max(2,Math.round(((Number(value)||0)-ruler-2)/row));
  return {height:ruler+rows*row+2,rows,maxRows:Math.max(2,Math.floor((budget-ruler-2)/row))};
}
const LYRIC_LANE_H=22; // 编排区顶部歌词带高度
function fitArrangement(){
  const box=document.querySelector('.arrangement');
  if(!box)return;
  // 手动拖过就以手动值为准；没拖过就跟着声部数走（多轨到上限才滚动，少轨把空间留给钢琴窗）。
  if(state.arrangeHeight){
    const snapped=snapArrangeHeight(state.arrangeHeight);
    const rows=Math.max(2,Math.min(project.tracks.length,snapped.maxRows,snapped.rows));
    box.style.height=(LYRIC_LANE_H+32+rows*arrangeRowHeight()+2)+'px';
    return;
  }
  const row=arrangeRowHeight();
  const main=document.querySelector('.main');
  const mainHeight=main?main.getBoundingClientRect().height:innerHeight*0.7;
  // 钢琴窗至少留 340px（工具条 + 标尺 + 180px 编辑区 + 力度道），
  // 窗口矮的时候先把编排区收到 3 行，而不是把钢琴窗压成一条缝。
  const EDITOR_MIN=340;
  const budget=Math.max(row*2,Math.min(innerHeight*0.46,mainHeight*0.42,mainHeight-42-9-EDITOR_MIN));
  const rows=Math.max(2,Math.min(project.tracks.length,Math.floor((budget-LYRIC_LANE_H-32-2)/row)));
  box.style.height=(LYRIC_LANE_H+32+rows*row+2)+'px';
}
window.addEventListener('resize',()=>{try{fitArrangement();}catch{}const sync=()=>{try{if(state.mixerOpen&&mixerNeedsCompact()!==state.mixerCompact)render();}catch{}};setTimeout(sync,0);requestAnimationFrame(sync);});
function applyLoopRange(nextRange,{seek=false,announce=''}={}){
  if(!nextRange){clearLoopRange({turnOffLoop:true,announce});return;}
  const total=project.bars*4;
  const clean=normalizeLoopRange(nextRange.start,nextRange.end,total);
  state.loopRange=clean;
  state.loopDraft=null;
  audio.setLoopRange(clean);
  audio.setLoopEnabled(true);
  if(seek&&!audio.running)audio.seek(clean.start);
  render();
  if(announce)toast(announce);
}
function clearLoopRange({turnOffLoop=true,announce=''}={}){
  const hadLoop=Boolean(state.loopRange||audio.loop);
  state.loopRange=null;
  state.loopDraft=null;
  if(turnOffLoop)audio.setLoopEnabled(false,{clearRangeWhenOff:true});
  else audio.setLoopRange(null);
  render();
  if(announce&&hadLoop)toast(announce);
}
function closeAllPopovers({except=null,rerender=true}={}){
  let stateChanged=false;
  let domChanged=false;
  const drop=(key,prop)=>{if(except!==key&&state[prop]){state[prop]=false;stateChanged=true;}};
  drop('harmony','harmonyOpen');
  drop('scale','scaleOpen');
  drop('tools','toolsOpen');
  drop('lane','laneOpen');
  drop('rec','recPopoverOpen');
  drop('dancer','dancerPickerOpen');
  if(except!=='export'){
    const exp=$('export-pop');
    if(exp&&!exp.classList.contains('hidden')){exp.classList.add('hidden');domChanged=true;}
  }
  if(except!=='track-add'){
    const addPop=document.querySelector('.track-add-pop');
    if(addPop){addPop.remove();domChanged=true;}
  }
  if(stateChanged&&rerender)render();
  return stateChanged||domChanged;
}
function syncLoopOverlay(){
  const range=state.loopDraft||state.loopRange;
  const collapsing=Boolean(state.loopDraft?.collapsing);
  const el=$('loop-region');
  const bar=$('loop-bar');
  const barLabel=$('loop-bar-label');
  const pBar=$('piano-loop-bar');
  const pLabel=$('piano-loop-label');
  if(!range){
    el?.classList.add('hidden');el?.classList.remove('collapsing');
    bar?.classList.add('hidden');bar?.classList.remove('collapsing');
    pBar?.classList.add('hidden');pBar?.classList.remove('collapsing');
    return;
  }
  const a=Math.min(range.start,range.end),b=Math.max(range.start,range.end);
  const startBar=Math.floor(a/4)+1,endBar=Math.max(startBar,Math.ceil(b/4));
  const labelText=collapsing?'松开取消':(startBar===endBar?`第${startBar}小节`:`${startBar}–${endBar}`);
  if(el){
    el.classList.remove('hidden');
    el.classList.toggle('collapsing',collapsing);
    el.style.left=a*state.timelineBeat+'px';
    el.style.width=Math.max(collapsing?4:2,(b-a)*state.timelineBeat)+'px';
  }
  if(bar){
    bar.classList.remove('hidden');
    bar.classList.toggle('collapsing',collapsing);
    const rawW=(b-a)*state.timelineBeat;
    const barW=Math.max(collapsing?58:18,rawW);
    const barL=collapsing?Math.max(0,a*state.timelineBeat-barW/2):a*state.timelineBeat;
    bar.classList.toggle('compact',!collapsing&&barW<58);
    bar.style.left=barL+'px';
    bar.style.width=barW+'px';
    if(barLabel)barLabel.textContent=labelText;
  }
  if(pBar){
    const clipStart=currentClip()?.start||0;
    const patLen=editorLength();
    const lo=Math.max(a,clipStart),hi=Math.min(b,clipStart+patLen);
    if(!collapsing&&hi<=lo){
      pBar.classList.add('hidden');pBar.classList.remove('collapsing');
    }else if(collapsing&&(a<clipStart-0.5||a>clipStart+patLen+0.5)){
      pBar.classList.add('hidden');pBar.classList.remove('collapsing');
    }else{
      pBar.classList.remove('hidden');
      pBar.classList.toggle('collapsing',collapsing);
      const pw=collapsing?58:Math.max(10,(hi-lo)*state.beatWidth);
      const pl=collapsing?Math.max(0,(a-clipStart)*state.beatWidth-pw/2):(lo-clipStart)*state.beatWidth;
      pBar.style.left=pl+'px';
      pBar.style.width=pw+'px';
      if(pLabel)pLabel.textContent=labelText;
    }
  }
}
// 编排区高度：拖中间那条手柄就能调，记在本地，下次打开还是这个比例。
// 上下限按窗口高度算，保证编排区至少露两行、钢琴窗至少留 260px。
const ARRANGE_DEFAULT = 256;
function applyArrangeHeight(value, persist = true) {
  const row = arrangeRowHeight();
  const snapped = snapArrangeHeight(Math.max(row * 2 + 34, value));
  const rows = Math.max(2, Math.min(snapped.maxRows, snapped.rows));
  state.arrangeHeight = 32 + rows * row + 2;
  fitArrangement();
  if (persist) { try { localStorage.setItem('museline-arrange-height', String(state.arrangeHeight)); } catch {} }
  return state.arrangeHeight;
}
function resetArrangeHeight() {
  state.arrangeHeight = 0;
  try { localStorage.removeItem('museline-arrange-height'); } catch {}
  fitArrangement();
}
function restoreArrangeHeight() {
  let stored = 0;
  try { stored = Number(localStorage.getItem('museline-arrange-height')) || 0; } catch {}
  if (stored) state.arrangeHeight = stored;
  fitArrangement();
}
function bindSplitter() {
  const handle = $('splitter');
  if (!handle) return;
  const arrangement = document.querySelector('.arrangement');
  let startY = 0;
  let startHeight = 0;
  handle.onpointerdown = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    startY = event.clientY;
    startHeight = arrangement ? arrangement.getBoundingClientRect().height : ARRANGE_DEFAULT;
    handle.classList.add('dragging');
    try { handle.focus({ preventScroll: true }); } catch {}
    try { handle.setPointerCapture(event.pointerId); } catch {}
    handle.onpointermove = (moveEvent) => applyArrangeHeight(startHeight + (moveEvent.clientY - startY));
    const end = () => {
      handle.classList.remove('dragging');
      handle.onpointermove = null;
      handle.onpointerup = null;
      handle.onpointercancel = null;
    };
    handle.onpointerup = end;
    handle.onpointercancel = end;
  };
  handle.ondblclick = () => { resetArrangeHeight(); toast('编排区高度已恢复自动'); };
  handle.onkeydown = (event) => {
    const current = arrangement ? arrangement.getBoundingClientRect().height : ARRANGE_DEFAULT;
    const step = arrangeRowHeight() * (event.shiftKey ? 2 : 1);
    if (event.key === 'ArrowUp') { applyArrangeHeight(current + step); event.preventDefault(); }
    else if (event.key === 'ArrowDown') { applyArrangeHeight(current - step); event.preventDefault(); }
    else if (event.key === 'Home') { resetArrangeHeight(); event.preventDefault(); }
  };
}
function panelExpandButton(id,label,expanded=false){
  const action=expanded?'退出全屏':'全屏';
  return `<button class="icon-btn panel-expand" id="${id}" title="${label} · ${action}${expanded?' · Esc':''}" aria-label="${label}${action}" aria-pressed="${expanded}">${icon(expanded?'collapse':'expand')}</button>`;
}
function applyExpandedPanel(){
  const expanded=state.expandedPanel;
  const panel=expanded?$(expanded==='piano'?'piano-editor':'mixer'):null;
  if(!panel)return;
  panel.classList.add('panel-expanded');
  for(let node=panel;node.parentElement&&node!==$('app');node=node.parentElement){
    for(const sibling of node.parentElement.children){
      if(sibling!==node&&!sibling.matches('.progress-bar'))sibling.inert=true;
    }
  }
}
function togglePanelExpanded(panel){
  state.expandedPanel=state.expandedPanel===panel?null:panel;
  render();
  $(panel==='piano'?'piano-expand':'mixer-expand')?.focus({preventScroll:true});
}
function render(){for(const track of project.tracks)if(track.instrument==='drums'&&!track.drums)track.drums=normalizeDrums();document.body.classList.toggle('zen',Boolean(state.zen));const scroll=captureScroll();const t=currentTrack(),p=currentPattern();document.documentElement.style.setProperty('--note-color',t.color);document.documentElement.style.setProperty('--timeline-beat',state.timelineBeat+'px');
  const tFamily=trackFamily(t), tMeta=familyRollMeta(tFamily), isDrum=t.instrument==='drums', keyW=isDrum?126:98;
  document.documentElement.style.setProperty('--key-lane-w',keyW+'px');
  const isChromatic=scaleId(project.scale)==='chromatic';
  const pitchCounts=new Map(), pitchSelCounts=new Map();
  for(const n of (p?.notes||[])){
    const pr=Math.round(n.pitch);
    pitchCounts.set(pr,(pitchCounts.get(pr)||0)+1);
    if(state.notes.has(n.id))pitchSelCounts.set(pr,(pitchSelCounts.get(pr)||0)+1);
  }
  const keyboardHtml=isDrum
    ? Array.from({length:128},(_,i)=>{const pitch=127-i,info=drumRowInfo(pitch),cnt=pitchCounts.get(pitch)||0,rowSel=cnt>0&&(pitchSelCounts.get(pitch)||0)===cnt;return `<div class="key drum-key ${info.known?'drum-known':'drum-other'} ${cnt?'has-notes':''} ${rowSel?'row-selected':''}" data-pitch="${pitch}" data-piece="${info.piece}" title="${esc(info.name)} (MIDI ${pitch})${cnt?` · 已写 ${cnt} 音，点右侧「${cnt}」立刻选中整行`:''}">${info.known?`${drumPieceIcon(info.piece)}<span class="drum-key-name">${esc(info.short||info.name)}</span>`:`<em class="drum-key-num">${pitch}</em>`}${cnt?`<button type="button" class="key-row-select ${rowSel?'active':''}" data-select-pitch-row="${pitch}" title="点一下立刻选中本行全部 ${cnt} 个音符（⇧ 加选）">${cnt}</button>`:(info.known?`<em class="drum-key-num">${pitch}</em>`:'')}</div>`;}).join('')
    : Array.from({length:128},(_,i)=>{const pitch=127-i,inRange=pitch>=tMeta.range[0]&&pitch<=tMeta.range[1],deg=scaleDegreeInfo(pitch,project.root,project.scale),isBlk=[1,3,6,8,10].includes(pitch%12),cnt=pitchCounts.get(pitch)||0,rowSel=cnt>0&&(pitchSelCounts.get(pitch)||0)===cnt;
      const degStyle=deg.inScale&&!isChromatic?` style="--deg-color:${deg.color}"`:'';
      const degBadge=deg.inScale&&!isChromatic?`<span class="key-deg ${deg.isRoot?'is-root':''}">${deg.isRoot?'根 I':deg.roman}</span>`:'';
      const nameHtml=(deg.inScale&&!isChromatic)||pitch%12===0||cnt?`<span class="key-note">${noteName(pitch)}</span>`:'';
      const selBtn=cnt?`<button type="button" class="key-row-select ${rowSel?'active':''}" data-select-pitch-row="${pitch}" title="点一下立刻选中 ${noteName(pitch)} 行全部 ${cnt} 个音符（⇧ 加选）">${cnt}</button>`:'';
      const tip=deg.inScale&&!isChromatic?`${noteName(pitch)} · ${deg.roman}级${deg.isRoot?'（根音）':''}${cnt?` · 已写 ${cnt} 音`:''}`:`${noteName(pitch)}（调外音）${cnt?` · 已写 ${cnt} 音`:''}`;
      return `<div class="key ${isBlk?'black':''} ${deg.isRoot?'root':''} ${deg.inScale&&!isChromatic?'in-scale-deg':'out-scale-key'} ${inRange?'in-range':''} ${cnt?'has-notes':''} ${rowSel?'row-selected':''}" data-pitch="${pitch}" data-degree="${deg.degree||''}"${degStyle} title="${tip}">${nameHtml}${selBtn||degBadge}</div>`;}).join('');
  const scaleLegendHtml=!isDrum&&!isChromatic
    ? `<div class="scale-legend-bar" aria-label="当前调式级数"><span class="sl-mode">${ROOT_NOTE_NAMES[project.root%12]} ${esc(scaleInfo(project.scale).name)}</span>${scaleDegreeLegend(project.root,project.scale).map(d=>`<span class="sl-pill ${d.isRoot?'is-root':''}" style="--deg-color:${d.color}"><b>${d.roman}</b><em>${d.note}</em>${d.isRoot?'<small>根</small>':''}</span>`).join('')}</div>`
    : '';
  document.title=(project.name?project.name+' — ':'')+'HARMONIA · 和律';
  $('app').innerHTML=keyHints(`<header class="titlebar" data-component="Title"><div class="brand">${logo}<span class="brand-title">${wordmark}<small>和律</small><em class="version-pill">v${APP_VERSION}</em></span></div><div class="project-title" data-role="title-field"><i class="dirty-dot ${state.dirty?'':'hidden'}"></i><input id="project-name" aria-label="作品名称" value="${esc(project.name)}" maxlength="160"></div><div class="title-actions"><button class="save-btn" id="save" title="保存作品 · ⌘S" aria-label="保存作品">${icon('save')}</button><button class="icon-btn zen-toggle ${state.zen?'active':''}" id="zen-toggle" aria-label="禅定模式" title="禅定模式：指针定位 + ⌘ 数字键编辑（右键改键位）" aria-pressed="${state.zen}">${icon('zen')}</button><button class="ai-toggle ${state.aiOpen?'active':''}" id="toggle-ai" aria-label="智能编曲" title="智能编曲">${icon('spark')}</button></div></header>
  <section class="transport"><div class="transport-group left"><div class="history-controls"><button class="icon-btn" id="undo" title="撤销 · ⌘Z（右键或 ⇧ 点击重做）" aria-label="撤销，右键重做" ${history.undoStack.length||history.redoStack.length?'':'disabled'} data-can-redo="${history.redoStack.length?'1':'0'}" data-can-undo="${history.undoStack.length?'1':'0'}">${icon('undo')}</button></div><div class="transport-controls"><button class="play-btn ${audio.running?'playing':''}" id="play" aria-label="${audio.running?'暂停':'播放'}" title="播放 / 暂停 · 空格">${icon(audio.running?'pause':'play')}</button><div class="rec-cluster"><button class="record-btn ${state.recording||state.recordingAudio?'recording':''} ${state.armed.size?'armed':''}" id="record" aria-label="${state.recording?'结束哼唱录制':'录制哼唱'}" title="${state.recording?'结束录制并转写':(state.armed.size?`录制到 ${state.armed.size} 条预录声部`:'录制单声部哼唱')}"><span class="record-dot"></span>${state.armed.size?`<b class="record-count">${state.armed.size}</b>`:''}</button><button class="rec-opt-btn ${state.recPopoverOpen||state.inputMonitorActive||state.recConfig.punchEnabled?'active':''}" id="rec-options-btn" title="Cakewalk 专业录音设置（预备拍 / 穿插录 / 输入监听 / 延迟补偿）" aria-label="录音设置">${state.recCountInText?`<b>${esc(state.recCountInText)}</b>`:`<span>REC</span><i>▾</i>`}</button>${state.recPopoverOpen?recPopoverMarkup():''}</div><button class="icon-btn" id="scissors" title="在播放头处剪切当前片段（剪刀）" aria-label="剪切钢琴窗">${icon('scissors')}</button><button class="icon-btn ${audio.loop?'active':''}" id="loop" title="${audio.loop?(state.loopRange?`局部循环（第 ${state.loopRange.start/4+1}–${state.loopRange.end/4} 小节）· 点击关闭并取消循环区间`:'整首循环中 · 点击关闭'):'循环播放（关）· 点击开启，或在标尺拖动框选循环区间'}" aria-label="循环播放" aria-pressed="${audio.loop}">${icon('loop')}</button><button class="icon-btn ${state.mixerOpen?'active':''}" id="toggle-mixer" title="专业调音台（6 槽 Insert FX / 对数 dB 推子 / Master LUFS）" aria-label="混音台" aria-pressed="${state.mixerOpen}">${icon('mixer')}</button></div><div class="sep"></div><div class="readout"><div class="timecode mono" id="timecode">001.1.1</div></div></div><div class="transport-group center"><div class="transport-lcd" title="实时立体声主输出电平 · 迷你频谱 · 复音数 · 硬件 MIDI 状态"><canvas class="t-mini-spec" id="t-mini-spec" width="54" height="16" aria-hidden="true"></canvas><div class="t-mini-meters"><div class="t-mini-bar"><i id="t-mini-l" style="width:0%"></i></div><div class="t-mini-bar"><i id="t-mini-r" style="width:0%"></i></div></div><span class="t-lcd-stat" id="t-poly-readout">0v</span><span class="t-midi-led ${state.midiInputs.length?'connected':''}" id="t-midi-led" title="${state.midiInputs.length?`已连接 MIDI：${esc(state.midiInputs.join(', '))}`:'外接 MIDI 键盘即插即用'}">MIDI</span></div><div class="sep"></div><div class="transport-field tempo"><span class="tempo-row"><span class="tempo-mark" aria-hidden="true">♩</span><span class="tempo-box" id="tempo-box" title="播放时按拍闪烁"><input id="tempo" aria-label="速度 BPM" type="number" min="30" max="300" value="${project.bpm}"></span></span></div><button class="tap-btn" id="tap-tempo" title="连续点按估算速度 · T" aria-label="点按定速">${icon('tap')}</button><button class="icon-btn metro-btn ${state.metronome.on?'active':''}" id="metronome" title="${state.metronome.on?'节拍器：开（点击关闭声音）':'节拍器：关（点击打开声音）'}" aria-label="节拍器" aria-pressed="${state.metronome.on}">${icon('metronome')}</button><span class="tap-readout ${state.tapBpm?'':'dim'}" id="tap-readout" title="点按得到的速度" aria-live="polite">${state.tapBpm?formatBpm(state.tapBpm):(state.tapCount?state.tapCount+'×':'')}</span><button type="button" class="transport-field meter meter-btn" id="meter-btn" title="点击切换拍号（4/4 · 3/4 · 6/8 · 5/4 · 7/8）或编辑曲中变速曲线（Tempo Map）"><span class="meter-value">${project.timeSig?.num||4}/${project.timeSig?.den||4}${project.tempoMap?.length>1?' ⚡':''}</span></button></div><div class="transport-group right"><button type="button" class="cmd-k-pill" id="open-cmd-palette" title="全局命令面板 · ⌘K"><span>命令</span><kbd>⌘K</kbd></button><button type="button" class="small-btn" id="open-templates" title="从 5 套旗舰风格工程模板快速开局">模板</button><button class="icon-btn dancer-toggle ${state.dancersOpen?'active':''}" id="toggle-dancers" aria-label="桌面像素小助手" title="显示 / 隐藏桌面像素小助手（复古回形针 / 东方 / 歌姬 / 神椿，点击小人切换）" aria-pressed="${state.dancersOpen}">${icon('music')}</button><button id="help" class="icon-btn help-btn" title="操作与快捷键 · ⌘/" aria-label="操作与快捷键">${icon('help')}</button><div class="export-wrap"><button class="small-btn" id="export-menu" title="导出与导入 · ⌘R 打开渲染面板" aria-label="导出">${icon('export')}</button><div class="export-pop hidden" id="export-pop"><button id="export-dialog" class="export-pop-primary" title="FL 风格多格式导出渲染中心（WAV / MP3 / FLAC / M4A / DSD64 / MIDI / 分轨）">${icon('export')}导出渲染中心…</button><button id="export-wav" title="一键快速导出 16-bit WAV">${icon('export')}快速 WAV</button><button id="export-stems" title="分轨导出所有轨道">${icon('slice')}分轨导出</button><button id="export-midi" title="导出标准 MIDI">${icon('music')}MIDI</button><button id="export-ustx" title="导出 OpenUtau .ustx 歌声工程">${icon('music')}USTX 歌声</button><button id="export-bundle" title="将工程与全部录音/音频打包成单个自包含 .harmonia 文件，跨电脑双击即完整打开">${icon('folder')}便携工程包 (.harmonia)</button><button id="collect-assets" title="收集音频素材">${icon('folder')}收集素材</button><button id="import-midi" title="导入 MIDI">${icon('import')}导入 MIDI</button><button id="import-ustx" title="导入 OpenUtau .ustx 歌声工程">${icon('import')}导入 USTX</button><button id="import-audio" title="导入旋律音频">${icon('mic')}导入音频</button></div></div></div></section>
  <main class="main"><div class="composition"><div class="section-head"><div class="section-title">${icon('grid')}<b>${String(project.tracks.length).padStart(2,'0')}</b></div><div class="section-actions"><label class="bar-count" title="工程小节数">${icon('ruler')}<input id="bars" type="number" value="${project.bars}" min="1" max="256" aria-label="工程小节数"></label></div></div><section class="arrangement" aria-label="线性编排"><aside class="track-heads"><div class="lyric-head" aria-hidden="true">歌词</div><div class="tracks-label">${icon('mixer')}<span>${String(project.tracks.length).padStart(2,'0')}</span><button class="track-add" id="track-add" title="添加乐器或声部" aria-label="添加乐器或声部" aria-haspopup="menu">${icon('plus')}</button></div><div id="track-rows">${trackHeaders()}</div></aside><div class="arrange-scroll" id="arrange-scroll"><div class="arrange-inner" id="arrange-inner" style="width:${totalBeatsForProject(project)*state.timelineBeat}px">${lyricLane()}<div class="time-ruler" id="time-ruler" title="轻点定位播放头 · 拖动框选循环区间（拉到同一处可取消）· 双击改小节数">${arrangeRuler()}${(project.markers||[]).map(mk=>`<span class="section-marker-flag" style="left:${(mk.bar||0)*4*state.timelineBeat}px;--mk-col:${esc(mk.color||'#d9a252')}" title="段落：${esc(mk.name)}（第 ${(mk.bar||0)+1} 小节）">${esc(mk.name)}</span>`).join('')}<div id="loop-bar" class="loop-bar hidden" title="拖左右边缘可拉长或拉合取消 · 拖中间平移 · 点 × 或右键取消循环"><span class="loop-handle left" data-loop-handle="left" title="拖动左边缘调整循环起点 · 拖到右边缘同一处取消循环"></span><span class="loop-bar-label" id="loop-bar-label"></span><button type="button" class="loop-clear-btn" id="loop-clear-btn" aria-label="取消循环区间" title="取消循环区间">×</button><span class="loop-handle right" data-loop-handle="right" title="拖动右边缘调整循环终点 · 拖到左边缘同一处取消循环"></span></div></div><div class="track-lanes-wrap"><div id="track-lanes">${trackLanes()}</div><canvas id="arrange-canvas" class="arrange-canvas" aria-hidden="true"></canvas></div><div id="loop-region" class="loop-region hidden" aria-hidden="true"></div><div class="arrange-playhead" id="arrange-playhead"></div></div></div></section>
  <div class="splitter" id="splitter" role="separator" aria-orientation="horizontal" aria-label="拖动调整编排区与钢琴窗的高度（↑↓ 微调，双击复位）" title="拖动调整高度 · 双击复位" tabindex="0"><i></i></div>
  <section class="editor"><aside class="inspector">${inspector()}</aside><div class="piano-editor ${isDrum?'is-drum-roll':''}" id="piano-editor" data-family="${tFamily}"><div class="piano-toolbar"><div class="lower-tab-bar" role="tablist" aria-label="底部对接工作区"><button type="button" class="ltab ${state.lowerTab==='piano'?'active':''}" data-lower-tab="piano">钢琴窗</button><button type="button" class="ltab ${state.lowerTab==='vocal'?'active':''}" data-lower-tab="vocal" id="toolbar-vocal-studio" title="HARMONIA 歌姬舞台：多歌姬画廊 / 14 款大师调音 / 情绪 XY 盘 / 智能填词">歌姬舞台</button><button type="button" class="ltab ${state.lowerTab==='melodyne'?'active':''}" data-lower-tab="melodyne" id="toolbar-melodyne" title="底部无缝音高精修工作台">修音台</button><button type="button" class="ltab ${state.lowerTab==='rack'?'active':''}" data-lower-tab="rack" title="16 步步进音序器">步进机</button><button type="button" class="ltab ${state.lowerTab==='sampler'?'active':''}" data-lower-tab="sampler" title="Pro Sampler 采样剪裁与电音随机切片机">采样器</button></div><span class="editor-label role-badge" title="${esc(tMeta.label)} · ${esc(tMeta.hint)}">${characterPixelMotif(tFamily)}<span>${esc(tMeta.label)}</span></span><input class="pattern-name" id="pattern-name" aria-label="Pattern 名称" value="${esc(p.name)}" maxlength="80">${t.patterns.length>1?`<div class="fl-pat-pills" title="FL 快捷切换 Pattern">${t.patterns.slice(0,6).map((pat,i)=>`<button type="button" class="fl-pat-pill ${pat.id===p.id?'active':''}" data-switch-pattern="${pat.id}">${i+1}</button>`).join('')}</div>`:''}<span class="linked-label" title="关联片段数">${icon('loop')}${t.clips.filter(c=>c.patternId===p.id).length}</span><button class="icon-btn pattern-add" id="new-pattern" aria-label="新建 Pattern" title="新建独立 Pattern">${icon('plus')}</button><div class="editor-tools">
<button class="harmony-chip ${state.harmonyOpen?'active':''}" id="harmony-toggle" title="自动和声：按预设给选中的音符叠一层" aria-haspopup="menu" aria-expanded="${state.harmonyOpen}">${icon('layers')}<b>和声</b></button>
${state.harmonyOpen?harmonyPanel():''}
<button class="scale-chip ${state.scaleOpen?'active':''}" id="scale-toggle" title="调号与音阶 · 点击展开（主音 / 调式 / 吸附 / 转换）" aria-haspopup="menu" aria-expanded="${state.scaleOpen}">${['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][project.root]} <b>${esc(scaleInfo(project.scale).short||'')}</b></button>
<button class="icon-btn ${state.toolsOpen?'active':''}" id="tools-toggle" title="编辑工具" aria-label="编辑工具">${icon('tools')}</button>
${state.scaleOpen?scalePanel():''}
${state.toolsOpen?toolsPanel():''}
<button class="icon-btn ${state.ghost?'active':''}" id="ghost" aria-label="显示其他声部的音符（只读背景）" title="背景声部：显示其它声部的音符，只读" aria-pressed="${state.ghost}">${icon('layers')}</button><button class="icon-btn ${state.keyEdit.continuous?'active':''}" id="key-continuous" title="按住 ⌘ 移动指针连续落笔（默认每次按键只写一个）" aria-label="连续落笔" aria-pressed="${state.keyEdit.continuous}">${icon('penHold')}</button><div class="tool-divider"></div><select class="grid-select" id="grid" aria-label="网格吸附" title="网格吸附 · 快捷键 G / ⇧G 快速切换">${[[2,'1/2'],[1,'1/4'],[.5,'1/8'],[.25,'1/16'],[.125,'1/32'],[.0625,'1/64'],[0,'自由']].map(([value,name])=>`<option value="${value}" ${state.grid===value?'selected':''}>${name}</option>`).join('')}</select><button class="quantize-btn" id="quantize" title="量化选中音符；未选中时量化整个 Pattern" aria-label="量化">${icon('magnet')}</button><input class="zoom" id="zoom" type="range" min="${BEAT_MIN}" max="${BEAT_MAX}" step="any" value="${state.beatWidth}" aria-label="钢琴窗缩放（像素／拍）"></div>${panelExpandButton('piano-expand','钢琴窗',state.expandedPanel==='piano')}</div>${state.zen?zenBar():''}${scaleLegendHtml}${articulationBarMarkup(t)}<div class="mouseless-dock"><div class="mouseless-bar" aria-label="无鼠标快捷触控提示"><span class="ml-tag">无鼠标</span><span><kbd>Q</kbd>写入/长按延长</span><span><kbd>W</kbd>删除</span><span><kbd>E</kbd>裁剪</span><span><kbd>A</kbd>全选</span><span class="ml-sep"></span><span><kbd>R</kbd>选中</span><span><kbd>D</kbd>复制</span><span><kbd>Z</kbd>/<kbd>X</kbd>时值</span><span><kbd>C</kbd>/<kbd>V</kbd>力度</span><span><kbd>[</kbd>/<kbd>]</kbd>换轨</span><span><kbd>M</kbd>/<kbd>S</kbd>静/独</span></div></div><div id="lower-dock-host" class="lower-dock-host ${state.lowerTab==='piano'?'hidden':''}"></div><div class="piano-ruler ${state.lowerTab==='piano'?'':'hidden'}"><div class="piano-ruler-inner" id="piano-ruler-inner" title="轻点定位播放头 · 拖动框选循环区间（拉到同一处可取消）· 右键取消循环">${pianoRuler()}<div id="piano-loop-bar" class="piano-loop-bar hidden" title="拖左右边缘可拉长或拉合取消 · 右键/双击取消循环"><span class="loop-handle left" data-piano-loop-handle="left"></span><span class="piano-loop-label" id="piano-loop-label"></span><span class="loop-handle right" data-piano-loop-handle="right"></span></div></div></div><div class="piano-scroll ${state.lowerTab==='piano'?'':'hidden'}" id="piano-scroll" tabindex="0" aria-label="${isDrum?'鼓组部件编辑区':'钢琴窗音符编辑区'}"><div class="piano-content" style="width:${Math.max(editorLength()*state.beatWidth+keyW,740)}px"><div class="keyboard ${isDrum?'drum-keyboard':''}" id="keyboard" aria-hidden="true">${keyboardHtml}</div><div class="note-grid" id="note-grid" style="width:${Math.max(editorLength()*state.beatWidth,686)}px">${pianoRows()}<div class="vertical-grid"></div><canvas id="piano-canvas" class="piano-canvas" aria-hidden="true"></canvas><div class="pattern-end" style="left:${p.length*state.beatWidth}px"></div><div id="note-layer">${pianoNotes()}</div><div class="hover-cell hidden" id="hover-cell"></div><div class="scissors-line hidden" id="scissors-line"><span>✂</span></div><div class="piano-playhead" id="piano-playhead"></div><div class="lasso hidden" id="lasso"></div></div></div></div><div class="velocity ${state.lowerTab==='piano'?'':'hidden'}"><div class="velocity-label">${t.kind==='vocal'?`<button class="singer-dock ${state.voicebank?"":"empty"}" id="singer-dock" title="${state.voicebank?esc(state.voicebank.name)+" · 双击打开歌姬面板":"选择歌姬声库"}" aria-label="${state.voicebank?"当前歌姬 "+esc(state.voicebank.name)+"，双击打开歌姬面板":"选择歌姬声库"}">${singerAvatarMarkup()}</button>`:''}<div class="lane-controls"><button class="lane-chip ${state.laneOpen?"open":""}" id="lane-chip" aria-haspopup="menu" aria-expanded="${state.laneOpen}" title="底部通道：力度／弯音／表情…（右键可擦除控制点）">${laneName(state.controllerLane)}<i>▾</i></button>${state.controllerLane!=='velocity'&&lanePoints().length?`<button type="button" class="lane-clear-btn" id="lane-clear" title="清空当前${laneName(state.controllerLane)}通道的全部控制点">清空</button>`:''}</div>${laneMenuMarkup()}</div><div class="velocity-inner" id="velocity-inner" style="width:${Math.max(p.length*state.beatWidth,686)}px"><div class="velocity-end" style="left:${p.length*state.beatWidth}px"></div><div class="velocity-gridline"></div><div id="velocity-layer">${velocityBars()}</div></div></div></div></section></div>${state.aiOpen?aiPanel():''}</main>${state.singerOpen?singerPanel():''}<footer class="statusbar"><span class="status-left"><span class="status-state"><i></i><span id="save-status">${esc(state.savedText)}</span></span><button type="button" class="autosave-pill ${state.autoSave?'on':''}" id="toggle-autosave" title="自动保存开关：编辑后自动写回已保存的工程文件并保留恢复副本" aria-pressed="${state.autoSave}"><i></i>自动保存: ${state.autoSave?'开':'关'}</button><span class="status-hint" id="tool-hint" aria-live="polite"></span><span class="status-message" id="status-message" role="status" aria-live="polite"></span></span><span class="status-right" title="音符数 · 小节数">${icon('music')}${p.notes.length}<span class="dot-sep"></span>${icon('ruler')}${p.length/4}</span></footer>${state.mixerOpen?mixerPanel():''}${state.dancersOpen?dancerStageMarkup():''}${state.recording?recordingBanner():''}${state.progress?progressBar():''}`);
  const paintIdleSpec=()=>{
    const tSpec=$('t-mini-spec');
    if(!tSpec||audio.running)return;
    const sg=tSpec.getContext('2d');
    if(!sg)return;
    const w=tSpec.width, h=tSpec.height;
    sg.clearRect(0,0,w,h);
    const bars=12, gap=1.5, bw=(w-gap*(bars-1))/bars;
    const idle=[0.22,0.34,0.48,0.42,0.58,0.68,0.52,0.44,0.38,0.3,0.24,0.18];
    for(let i=0;i<bars;i++){
      const bh=Math.max(2,idle[i]*(h-3));
      sg.fillStyle=i<4?'#5fd4ff':i<8?'#f5b84b':'#ff7d95';
      sg.globalAlpha=0.35;
      sg.fillRect(i*(bw+gap),h-bh,bw,bh);
    }
    sg.globalAlpha=1;
  };
  applyExpandedPanel();bindUI();applySoundFont();paintIdleSpec();startMeters();startDancerLoop();fitArrangement();syncLoopOverlay();paintBeatGrid(state.beatWidth);
  if(currentTrack()?.kind==='sampler'&&currentSampler()?.sampleId){ensureSampleBuffer(currentSampler().sampleId).then(()=>drawSamplerCanvas(currentTrack()));}const ps=$('piano-scroll');if(state.centerEditor){const pitches=p.notes.map(n=>n.pitch).sort((a,b)=>a-b),center=t.instrument==='drums'?44:(pitches.length?pitches[Math.floor(pitches.length/2)]:(t.instrument==='bass'?42:72));scroll.pianoTop=Math.max(0,(127-center)*18-ps.clientHeight/2+9);state.centerEditor=false;}ps.scrollTop=scroll.pianoTop;ps.scrollLeft=scroll.pianoLeft;const as=$('arrange-scroll');as.scrollTop=scroll.arrangeTop;as.scrollLeft=scroll.arrangeLeft;syncScroll();repaintArrangeCanvas();repaintPianoCanvas();updatePlayheads();revealMixerStrip();syncAllRangeFills();smoothScroll.attachOverlays();
}

function articulationBarMarkup(track){
  if(!track||track.kind==='audio'||track.kind==='vocal'||track.kind==='sampler')return '';
  const list=articulationsForTrack(track);
  if(!list?.length)return '';
  const pattern=currentPattern();
  const selectedNotes=pattern?pattern.notes.filter(n=>state.notes.has(n.id)):[];
  const activeArt=selectedNotes.length===1?(selectedNotes[0].articulation||'normal'):(state.articulation||'normal');
  const effectiveActive=list.some(a=>a.id===activeArt)?activeArt:'normal';
  return `<div class="articulation-bar" role="group" aria-label="演奏技法">
    <span class="art-bar-label">技法</span>
    ${list.map(a=>`<button type="button" class="art-pill ${a.id===effectiveActive?'active':''}" data-set-articulation="${a.id}" title="${esc(a.name)}（${esc(a.en)}）· ${esc(a.desc)}">${esc(a.name)}${a.badge?`<em>${a.badge}</em>`:''}</button>`).join('')}
  </div>`;
}
function panShort(value){const v=clamp(Number(value)||0,-1,1);return Math.abs(v)<.02?'C':(v<0?'L':'R')+Math.round(Math.abs(v)*100);}
function trackLabel(t){if(t?.kind==='vocal')return currentSingerSummary(t).name||'虚拟歌姬';return t.synth?.name||t.voice?.name||LEGACY_INSTRUMENTS[t.instrument]?.name||'';}
// 声部行只留名字与静音/独奏：增益与声像统一放在检查器的乐器区（一个动作只出现一次）。
// 编排区顶部歌词带：当前歌声声部的歌词按「气口」分句，贴着时间轴铺开。
function lyricLane(){
  const track=currentTrack();
  if(!track||track.kind!=='vocal'){
    return '<div class="lyric-lane empty" id="lyric-lane">选中歌声声部后，这里显示每一句歌词</div>';
  }
  const phrases=track.clips.flatMap(clip=>{
    const pattern=track.patterns.find(item=>item.id===clip.patternId);
    if(!pattern||pattern.length<=0)return [];
    const notes=[];
    for(let offset=0;offset<clip.length;offset+=pattern.length){
      for(const note of pattern.notes){
        const local=offset+note.start;
        if(local>=clip.length)continue;
        notes.push({...note,start:clip.start+local,duration:Math.min(note.duration,clip.length-local)});
      }
    }
    return groupLyricPhrases(notes,{gap:Math.max(.34,(state.grid||.25)*1.4)});
  });
  if(!phrases.length){
    return '<div class="lyric-lane empty" id="lyric-lane">双击钢琴窗里的音符填词，这里会自动分句</div>';
  }
  return `<div class="lyric-lane" id="lyric-lane">${phrases.map(phrase=>`<span class="lyric-phrase" data-phrase-start="${phrase.start}" data-phrase-end="${phrase.end}" style="left:${phrase.start*state.timelineBeat}px;width:${Math.max(38,(phrase.end-phrase.start)*state.timelineBeat)}px" title="${esc(phrase.text)}">${esc(phrase.text)}</span>`).join('')}</div>`;
}

function trackHeaders(){return project.tracks.map((t,idx)=>{const label=trackLabel(t),family=trackFamily(t);const writtenCount=t.kind==='audio'?(t.clips?.length||0):(t.patterns||[]).reduce((sum,pat)=>sum+(pat.notes?.length||0),0);const isActive=t.id===state.trackId;const pf=normalizePostFx(t.postFx);const hasPost=pf.denoise.on||pf.scene.on;const selAllBtn=writtenCount?`<button type="button" class="row-select-all ${isActive&&state.notes.size>=writtenCount?'active':''}" data-select-track-row="${t.id}" title="点一下立刻选中此写好行并全选本轨全部 ${writtenCount} 个音符/片段">选行</button>`:'';const stageHtml=trackSlotArtMarkup(t,esc(label)).replace('<div class="track-slot-meta">',`<div class="track-slot-meta">${selAllBtn}${hasPost?`<span class="row-post-dot" title="已启用声音后期：${esc(postFxSummary(pf))}">FX</span>`:''}`);return `<div class="track-row ${isActive?'active':''} ${t.mute?'is-muted':''} ${state.armed.has(t.id)?'is-armed':''} ${writtenCount?'has-written':''}" draggable="true" data-track="${t.id}" data-family="${family}" data-instrument="${esc(label)}" style="--color:${t.color}"><button type="button" class="track-select-zone ${isActive?'active':''} ${writtenCount?'written':''}" data-select-track-zone="${t.id}" title="点一下立刻选中「${esc(t.name)}」行${writtenCount?`（已写 ${writtenCount} 项）`:''}" aria-label="选中声部行 ${esc(t.name)}"><span>${String(idx+1).padStart(2,'0')}</span>${writtenCount?'<i></i>':''}</button><button class="row-delete" data-delete-track="${t.id}" aria-label="删除声部 ${esc(t.name)}">${icon('trash')}</button><div class="track-slot-inner"><div class="track-line"><span class="slot-grip track-grip" title="按住上下拖动调换音轨槽顺序" aria-hidden="true">⋮⋮</span><span class="track-dot" aria-hidden="true"></span><input class="track-name-edit" data-rename="${t.id}" value="${esc(t.name)}" readonly aria-label="声部名称 ${esc(t.name)}" title="单击选中此行 · 双击修改声部名称" maxlength="80" spellcheck="false"><button class="row-arm ${state.armed.has(t.id)?'active':''}" data-arm="${t.id}" title="预录 ${esc(t.name)}：点亮后按顶部录制键一起开始" aria-label="预录 ${esc(t.name)}" aria-pressed="${state.armed.has(t.id)}"><i></i></button><button class="row-swap" data-swap="${t.id}" title="更换乐器" aria-label="更换乐器 ${esc(t.name)}">${icon('workshop')}</button><button class="mute ${t.mute?'active':''}" data-mute="${t.id}" title="静音（M）" aria-label="静音 ${esc(t.name)}" aria-pressed="${t.mute}">M</button><button class="solo ${t.solo?'active':''}" data-solo="${t.id}" title="独奏（S）" aria-label="独奏 ${esc(t.name)}" aria-pressed="${t.solo}">S</button></div>${stageHtml}${characterEnergyMarkup(t)}</div></div>`;}).join('');}
function trackLanes(){return project.tracks.map(t=>{
  const overlay=t.id===state.trackId&&t.automation?.[state.automationParam]?.length?`<div class="lane-automation">${automationCurveSvg(t,state.automationParam,'lane-automation-svg')}</div>`:'';
  return `<div class="track-lane ${t.id===state.trackId?'active':''}" data-lane="${t.id}" style="--color:${t.color}">${t.clips.map(c=>clipHTML(t,c)).join('')}${overlay}</div>`;
}).join('');}
const waveformCache=new Map();
function peakEnvelope(data,startSample,spanSamples,height){
  const buckets=Math.min(90,spanSamples);
  const points=[];
  for(let i=0;i<buckets;i++){
    const from=startSample+Math.floor(i*spanSamples/buckets);
    const to=startSample+Math.floor((i+1)*spanSamples/buckets);
    let peak=0;
    for(let j=from;j<to;j+=Math.max(1,Math.floor((to-from)/64))){
      peak=Math.max(peak,Math.abs(data[j]||0));
    }
    const x=i/Math.max(1,buckets-1)*100;
    points.push(`${x.toFixed(2)},${(height*(1-Math.min(1,peak))).toFixed(2)}`);
  }
  return `M0,${height} L${points.join(' L')} L100,${height} Z`;
}
function waveformPath(clip,width=100,height=22){
  const entry=audio.audioLibrary.buffers.get(clip.assetId);
  if(!entry?.buffer)return '';
  const key=`${clip.assetId}:${project.bpm}:${(clip.sourceOffset||0).toFixed(3)}:${clip.length.toFixed(3)}`;
  const cached=waveformCache.get(key);
  if(cached)return cached;
  const data=entry.buffer.getChannelData(0);
  const rate=entry.buffer.sampleRate;
  const secondsPerBeat=60/project.bpm;
  const startSample=Math.max(0,Math.floor((clip.sourceOffset||0)*rate));
  const spanSamples=Math.max(1,Math.floor(clip.length*secondsPerBeat*rate));
  const buckets=90;
  const step=Math.max(1,Math.floor(spanSamples/buckets));
  const points=[];
  for(let i=0;i<buckets;i++){
    let peak=0;
    const from=startSample+i*step;
    for(let j=0;j<step;j+=3){const value=data[from+j];if(value===undefined)break;const magnitude=Math.abs(value);if(magnitude>peak)peak=magnitude;}
    const x=(i/(buckets-1))*100;
    const h=Math.max(.6,Math.min(1,peak*1.6))*height;
    points.push(`${x.toFixed(2)},${(height-h).toFixed(2)}`);
  }
  const path=`M0,${height} L${points.join(' L')} L100,${height} Z`;
  if(waveformCache.size>=64){const firstKey=waveformCache.keys().next().value;if(firstKey!==undefined)waveformCache.delete(firstKey);}
  waveformCache.set(key,path);
  return path;
}
function arrangeRuler(){
  if(!hasCustomMeter(project))return Array.from({length:project.bars},(_,i)=>`<span class="bar-label" style="left:${i*4*state.timelineBeat}px;width:${4*state.timelineBeat}px">${i+1}</span>`).join('');
  const {bars}=buildBarTable(project);
  let prev='';
  return bars.map((b,i)=>{
    const sig=`${b.num}/${b.den}`;
    const tag=(i===0||sig!==prev)?` <small class="bar-meter-tag">${sig}</small>`:'';
    prev=sig;
    return `<span class="bar-label" style="left:${b.startBeat*state.timelineBeat}px;width:${b.length*state.timelineBeat}px">${i+1}${tag}</span>`;
  }).join('');
}
function audioClipHTML(track,clip){
  const warpTag=clip.warp?.enabled?` · ${Math.round(clip.warp.sourceBpm||project.bpm)}→${Math.round(project.bpm)}`:'';
  const compTag=Array.isArray(clip.compRegions)&&clip.compRegions.length>1?` · ${clip.compRegions.length}段Comp`:'';
  return `<div class="clip audio ${clip.id===state.clipId?'active':''}" data-clip="${clip.id}" data-track="${track.id}" style="--color:${track.color};left:${clip.start*state.timelineBeat}px;width:${Math.max(5,clip.length*state.timelineBeat)}px" title="${esc(clip.name||'音频片段')}"><div class="clip-title">${esc(clip.name||'音频')}<small>${+(clip.length/4).toFixed(2)} 小节${warpTag}${compTag}</small></div><div class="audio-clip-body"></div><div class="clip-edge left"></div><div class="clip-edge"></div></div>`;
}
function clipHTML(track,clip){
  if(track.kind==='audio')return audioClipHTML(track,clip);
  const pattern=track.patterns.find(p=>p.id===clip.patternId);
  return `<div class="clip ${clip.id===state.clipId?'active':''}" data-clip="${clip.id}" data-track="${track.id}" style="--color:${track.color};left:${clip.start*state.timelineBeat}px;width:${Math.max(5,clip.length*state.timelineBeat)}px" title="${esc(track.name)} · ${esc(pattern?.name||'Pattern')}"><div class="clip-title">${esc(pattern?.name||'Pattern')}<small>${+(clip.length/4).toFixed(2)} 小节</small></div><div class="clip-edge"></div></div>`;
}
function meterHtml(id){
  return `<div class="meter meter-stereo" data-meter-box="${id}" aria-hidden="true" title="立体声 L/R 峰值电平表（点击红色 CLIP 清除削波灯）"><button type="button" class="meter-clip" data-meter-clip="${id}" tabindex="-1" title="点击清除削波指示"></button><div class="meter-pair"><span class="meter-col"><i class="meter-bar" data-meter="${id}" data-meter-l="${id}"></i><em class="meter-peak" data-peak-l="${id}"></em></span><span class="meter-col"><i class="meter-bar" data-meter-r="${id}"></i><em class="meter-peak" data-peak-r="${id}"></em></span></div></div>`;
}
function panLabel(value){return formatPanPro(value);}
function panKnobArcPath(pan){
  // 从 12 点钟 (0) 向左 (-135°) 或向右 (+135°) 画出双极圆弧
  const p=clamp(Number(pan)||0,-1,1);
  if(Math.abs(p)<0.015)return '';
  const r=14, cx=20, cy=20;
  const startRad=-Math.PI/2;
  const endRad=startRad+p*(135*Math.PI/180);
  const x1=cx+r*Math.cos(startRad), y1=cy+r*Math.sin(startRad);
  const x2=cx+r*Math.cos(endRad), y2=cy+r*Math.sin(endRad);
  const sweep=p>0?1:0;
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function knobHtml(track,{size='normal'}={}){
  const value=clamp(Number(track.pan)||0,-1,1);
  const angle=(value*135).toFixed(1);
  const side=Math.abs(value)<0.015?'center':(value<0?'left':'right');
  return `<div class="pan-slot pro-pan-wrap ${size}" data-pan-wrap="${track.id}">
    <div class="pro-pan-dial ${side}" data-pan-dial="${track.id}" tabindex="0" role="slider" aria-label="${esc(track.name)} 声像" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="${Math.round(value*100)}" title="上下/左右拖调声像（Shift 微调 · 中心磁吸 · 双击居中）">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path class="pp-track" d="M10.1 29.9 A14 14 0 1 1 29.9 29.9" fill="none"/>
        <circle class="pp-center-dot" cx="20" cy="4.2" r="1.4"/>
        <path class="pp-arc ${side}" d="${panKnobArcPath(value)}" fill="none"/>
        <circle class="pp-body" cx="20" cy="20" r="10.2"/>
        <line class="pp-needle" x1="20" y1="20" x2="20" y2="11.2" transform="rotate(${angle} 20 20)"/>
      </svg>
    </div>
    <input class="pan-hidden-input" type="range" min="-100" max="100" step="any" value="${Math.round(value*100)}" data-pan-track="${track.id}" aria-hidden="true" tabindex="-1">
    <output class="pro-pan-out ${side}">${formatPanPro(value)}</output>
  </div>`;
}
function recPopoverMarkup(){
  const cfg=state.recConfig;
  const punchReady=Boolean(state.loopRange);
  return `<div class="rec-popover" id="rec-popover" role="dialog" aria-label="Cakewalk 专业录音设置">
    <div class="rec-pop-head"><b>CAKEWALK 专业录音</b><span class="rec-pop-badge">${state.recordingAudio?'● 录音中':(state.inputMonitorActive?'● 监听中':'待命')}</span></div>
    <div class="rec-pop-row rec-device-row">
      <span>输入声卡 / 设备</span>
      <div class="rec-dev-wrap"><select id="rec-pop-input" aria-label="录音输入声卡">${recordingInputOptions()}</select><button type="button" class="rec-refresh-btn" id="rec-pop-refresh" title="刷新系统麦克风与虚拟声卡列表">↻</button></div>
    </div>
    <div class="rec-pop-row">
      <span>预备拍</span>
      <div class="rec-seg">${[[0,'关'],[1,'1小节'],[2,'2小节']].map(([v,lbl])=>`<button type="button" class="${cfg.countInBars===v?'active':''}" data-rec-countin="${v}">${lbl}</button>`).join('')}</div>
    </div>
    <div class="rec-pop-row">
      <span title="仅在当前循环选区内自动切入/切出录音">循环穿插 (Punch)</span>
      <button type="button" class="rec-toggle-pill ${cfg.punchEnabled?'on':''}" id="rec-punch-toggle" ${punchReady?'':'title="请先在编排标尺拖动选择循环区间"'}>${cfg.punchEnabled?(punchReady?'已启用':'需先选区间'):'关闭'}</button>
    </div>
    <div class="rec-pop-row">
      <span title="录音完成后自动做离线 FFT 频谱降噪并新建干净 Take（原声保留在 Take 1）">录后智能降噪</span>
      <button type="button" class="rec-toggle-pill ${cfg.autoDenoise?'on':''}" id="rec-autodenoise-toggle">${cfg.autoDenoise?'自动降噪':'关闭'}</button>
    </div>
    <div class="rec-pop-row">
      <span>输入监听与电平</span>
      <button type="button" class="rec-toggle-pill ${state.inputMonitorActive?'on':''}" id="rec-monitor-toggle">${state.inputMonitorActive?'监听中':'开启监听'}</button>
    </div>
    <div class="rec-input-meter" title="实时麦克风/声卡输入峰值电平"><i id="rec-input-bar" style="width:${Math.round(state.inputLevel*100)}%"></i><em id="rec-input-clip" class="${state.inputLevel>0.94?'lit':''}">CLIP</em></div>
    <div class="rec-pop-row">
      <span>延迟补偿</span>
      <label class="rec-lat-wrap"><input type="number" id="rec-latency-ms" min="-200" max="200" step="5" value="${cfg.latencyMs}"><span>ms</span></label>
    </div>
    ${state.armed.size?`<div class="rec-pop-row"><span>预录声部 (${state.armed.size})</span><button type="button" class="rec-toggle-pill" id="rec-clear-armed" title="取消全部声部的预录状态">清空预录</button></div>`:''}
  </div>`;
}
function updateProPanVisual(trackId, pan){
  const v=clamp(Number(pan)||0,-1,1);
  const angle=(v*135).toFixed(1);
  const side=Math.abs(v)<0.015?'center':(v<0?'left':'right');
  const arc=panKnobArcPath(v);
  document.querySelectorAll(`[data-pan-wrap="${CSS.escape(trackId)}"]`).forEach(wrap=>{
    const dial=wrap.querySelector('.pro-pan-dial');
    if(dial){
      dial.classList.remove('left','right','center');dial.classList.add(side);
      dial.setAttribute('aria-valuenow',String(Math.round(v*100)));
      const pEl=dial.querySelector('.pp-arc');
      if(pEl){pEl.setAttribute('d',arc);pEl.classList.remove('left','right','center');pEl.classList.add(side);}
      const nEl=dial.querySelector('.pp-needle');
      if(nEl)nEl.setAttribute('transform',`rotate(${angle} 20 20)`);
    }
    const out=wrap.querySelector('.pro-pan-out');
    if(out){out.textContent=formatPanPro(v);out.classList.remove('left','right','center');out.classList.add(side);}
    const inp=wrap.querySelector('[data-pan-track]');
    if(inp)inp.value=String(Math.round(v*100));
  });
}
function mixRow(track,key,label,min,max,step,value,scale=1){
  if(key==='send'){
    const pct=Math.round(Number(value)||0);
    return `<div class="strip-row strip-send-row" title="混响发送量（双击复位）"><label>${label||'发送'}</label><div class="send-capsule"><input class="send-oval" type="range" min="${min}" max="${max}" step="any" value="${pct}" data-mix="send" data-track="${track.id}" data-scale="${scale}" aria-label="${esc(track.name)} 混响发送"><output class="send-val">${pct}%</output></div></div>`;
  }
  return `<div class="strip-row"><label>${label}</label><input type="range" min="${min}" max="${max}" step="any" value="${Number(value)}" data-mix="${key}" data-track="${track.id}" data-scale="${scale}"></div>`;
}
// 行内音量 / 声像：拖动实时平滑生效（零重建音频图），松手才写一次撤销；混音台与检查器同步镜像。
function syncTrackMirrors(track){
  const faderPos=Math.round(gainToFaderNorm(track.gain)*1000);
  const dbText=formatDb(track.gain);
  const pct=Math.round(clamp(track.gain,0,1)*100);
  const gainSlider=$('mix-gain');
  if(gainSlider&&state.trackId===track.id){
    gainSlider.value=String(faderPos);
    gainSlider.style.setProperty('--fill',(faderPos/10).toFixed(1)+'%');
    gainSlider.title=`电平 ${dbText} · 拖动调整（0 dB 磁吸 · 双击复位 0.0 dB）`;
    gainSlider.setAttribute('aria-label',`${track.name} 音量 ${dbText}`);
  }
  const gainValue=$('mix-gain-value');
  if(gainValue)gainValue.textContent=dbText;
  const panChip=$('mix-pan');
  if(panChip&&state.trackId===track.id){
    panChip.dataset.value=track.pan.toFixed(3);
    panChip.style.setProperty('--position',`${(track.pan+1)*50}%`);
    const rd=panChip.querySelector('.mix-pan-readout');
    if(rd)rd.textContent=formatPanPro(track.pan);
    panChip.setAttribute('aria-label',`${track.name} 声像 ${formatPanPro(track.pan)}`);
    panChip.title=`声像 ${formatPanPro(track.pan)} · 左右拖动（Shift 微调 · 双击居中）`;
  }
  const panValue=$('mix-pan-value');
  if(panValue)panValue.textContent=formatPanPro(track.pan);
  document.querySelectorAll(`.strip input[data-mix="gain"][data-track="${track.id}"]`).forEach(input=>{input.value=String(faderPos);});
  document.querySelectorAll(`.strip[data-strip="${track.id}"] .strip-db span:first-child`).forEach(node=>{
    node.textContent=dbText;
    node.classList.toggle('is-boost',track.gain>1.005);
  });
  updateProPanVisual(track.id,track.pan);
  const rowEl=document.querySelector(`.track-row[data-track="${track.id}"]`);
  const rowEnergy=rowEl?.querySelector('.char-energy i');
  if(rowEnergy)rowEnergy.style.width=Math.min(100,Math.round((faderPos/10)))+'%';
  const rowLv=rowEl?.querySelector('.track-slot-lv');
  if(rowLv)rowLv.textContent=dbText.replace(' dB','');
  const number=$('pan');if(number)number.value=String(Math.round(track.pan*100));
}
function bindInspectorMix(){
  const slider=$('mix-gain');
  if(slider){
    let before=null;
    slider.onpointerdown=()=>{before=clone(project);};
    slider.oninput=()=>{
      const track=currentTrack();
      track.gain=faderNormToGain(Number(slider.value)/1000);
      slider.style.setProperty('--fill',(Number(slider.value)/10).toFixed(1)+'%');
      audio.updateTrackLive(track);
      syncTrackMirrors(track);
    };
    slider.onchange=()=>{const snapshot=before;before=null;if(snapshot)markChanged(snapshot,'调整音量');render();};
    slider.ondblclick=()=>{const snapshot=clone(project);const track=currentTrack();track.gain=UNITY_GAIN;audio.updateTrackLive(track);syncTrackMirrors(track);markChanged(snapshot,'复位音量 0.0 dB');render();};
  }
  const chip=$('mix-pan');
  if(chip){
    chip.ondblclick=()=>{const snapshot=clone(project);const track=currentTrack();track.pan=0;audio.updateTrackLive(track);syncTrackMirrors(track);markChanged(snapshot,'复位声像');render();};
    chip.onpointerdown=event=>{
      if(event.button!==0)return;
      event.preventDefault();
      const track=currentTrack();
      const snapshot=clone(project);
      let startX=event.clientX,value=Number(chip.dataset.value)||0;
      try{chip.setPointerCapture(event.pointerId);}catch{}
      const move=e=>{
        const raw=clamp(value+(e.clientX-startX)/110*(e.shiftKey?.28:1),-1,1);
        startX=e.clientX;
        value=raw;
        track.pan=snapPan(raw,e.shiftKey);
        syncTrackMirrors(track);
        audio.updateTrackLive(track);
        toast(`声像 ${formatPanPro(track.pan)} · ${track.name}`);
      };
      const up=()=>{
        chip.removeEventListener('pointermove',move);
        chip.removeEventListener('pointerup',up);
        chip.removeEventListener('pointercancel',up);
        markChanged(snapshot,'调整声像');
        render();
      };
      chip.addEventListener('pointermove',move);
      chip.addEventListener('pointerup',up,{once:true});
      chip.addEventListener('pointercancel',up,{once:true});
    };
  }
}
let mixerRevealTrack=null;
const mixerRevealObservers=new WeakMap();
// 把当前声部的推子滚进混音台视口；已经可见时不动，避免和用户的横向滚动打架。
function scrollToActiveStrip(body,strip){
  const b=body.getBoundingClientRect(),s=strip.getBoundingClientRect(),max=body.scrollWidth-body.clientWidth;
  if(max<=0)return;
  if(s.left<b.left-1)body.scrollLeft=clamp(body.scrollLeft+(s.left-b.left)-10,0,max);
  else if(s.right>b.right+1)body.scrollLeft=clamp(body.scrollLeft+(s.right-b.right)+10,0,max);
}
// 混音台是横向滚动的：声部多时当前声部的推子可能落在可视区外。开混音台、切声部、改窗口宽度时带进来。
function revealMixerStrip(){
  if(!state.mixerOpen){mixerRevealTrack=null;return;}
  const body=document.querySelector('.mixer-body'),strip=document.querySelector('.strip.active');
  if(!body||!strip)return;
  if(!mixerRevealObservers.has(body)){
    const observer=new ResizeObserver(()=>{
      if(!state.mixerOpen)return;
      const current=document.querySelector('.mixer-body'),active=document.querySelector('.strip.active');
      if(current&&active)scrollToActiveStrip(current,active);
    });
    observer.observe(body);
    mixerRevealObservers.set(body,observer);
  }
  if(state.trackId===mixerRevealTrack)return;
  mixerRevealTrack=state.trackId;
  scrollToActiveStrip(body,strip);
}
// 混音台在窄窗 + 声部多时会挤成一排横向滚动；这里按「需要多少宽」判断要不要切紧凑模式。
const MIXER_STRIP_MIN=118,MIXER_MASTER_MIN=132,MIXER_GAP=10,MIXER_PAD=24;
function mixerNeedsCompact(){
  const strips=project.tracks.length;
  return strips*MIXER_STRIP_MIN+MIXER_MASTER_MIN+strips*MIXER_GAP+MIXER_PAD>window.innerWidth;
}
function faderScaleHtml(){
  return `<div class="fader-scale" aria-hidden="true">${FADER_TICKS.map(t=>`<span class="${t.unity?'unity':''}" style="bottom:${t.pos}%">${t.label}</span>`).join('')}</div>`;
}
function insertRackHtml(track){
  const mix=normalizeMix(track.mix);
  const pedals=normalizePedals(track.pedals);
  const hasEq=(mix.eq||[]).some(b=>b.enabled!==false&&Math.abs(b.gain||0)>=0.5)&&!mix.bypassEq;
  const hasComp=(mix.compRatio||1)>1.05;
  const baseSlots=[
    {key:'proq',label:'Pro-Q',on:hasEq,tone:'gold'},
    {key:'comp',label:'HC-3',on:hasComp,tone:'blue'},
    {key:'amp',label:'HD-1',on:Boolean(pedals.amp?.on),tone:'orange'},
    {key:'chorus',label:'HCE-2',on:Boolean(pedals.chorus?.on),tone:'cyan'},
    {key:'delay',label:'HDM-2',on:Boolean(pedals.delay?.on),tone:'rose'},
    {key:'goodizer',label:pedals.goodizer?.on?`SG·${pedals.goodizer.mode||'A'}`:'SG-1',on:Boolean(pedals.goodizer?.on),tone:'amber'}
  ];
  const order=Array.isArray(track.fxOrder)?track.fxOrder:[];
  const slots=order.length
    ?[...order.map(k=>baseSlots.find(s=>s.key===k)).filter(Boolean),...baseSlots.filter(s=>!order.includes(s.key))]
    :baseSlots;
  return `<div class="insert-rack" data-ins-rack="${track.id}" aria-label="${esc(track.name)} 插入效果机架">${slots.map(s=>`<div class="ins-slot ${s.on?'on':''} tone-${s.tone}" draggable="true" data-ins-open="${s.key}" data-ins-track="${track.id}" title="点左灯旁通 · 点名称编辑 · 拖动调整效果槽顺序"><button type="button" class="ins-led" data-ins-toggle="${s.key}" data-ins-track="${track.id}" aria-label="开关 ${s.label}"></button><span class="ins-name">${s.label}</span></div>`).join('')}</div>`;
}
function mixerPanel(){
  const strips=project.tracks.map(track=>{
    const mix=normalizeMix(track.mix);
    const faderPos=Math.round(gainToFaderNorm(track.gain)*1000);
    const widthPct=Math.round((mix.stereoWidth??1)*100);
    return `<div class="strip ${track.id===state.trackId?'active':''}" draggable="true" data-strip="${track.id}" style="--color:${track.color}">
      <div class="strip-title" title="拖动顶部可调换通道槽左右顺序"><i></i><span>${esc(track.name)}</span></div>
      ${insertRackHtml(track)}
      <div class="strip-pan-row" title="双极恒定功率声像（双击居中 · Shift 微调）">${knobHtml(track,{size:'small'})}</div>
      <div class="strip-core">
        ${meterHtml(track.id)}
        <div class="fader-rail-wrap">
          ${faderScaleHtml()}
          <input class="fader pro-fader" type="range" min="0" max="1000" step="1" value="${faderPos}" data-mix="gain" data-taper="pro" data-track="${track.id}" aria-label="${esc(track.name)} 推子音量" title="对数 dB 推子（0 dB 磁吸 · 双击复位 0.0 dB · 滚轮微调）">
        </div>
      </div>
      <div class="strip-db"><span class="${track.gain>1.005?'is-boost':''}">${formatDb(track.gain)}</span><span>${esc(track.voice?.name||LEGACY_INSTRUMENTS[track.instrument]?.name||'')}</span></div>
      <div class="strip-row strip-width-row" title="立体声宽度（0% 单声道 · 100% 原始 · 200% 展宽 · 双击复位）"><label>宽度</label><div class="send-capsule"><input class="send-oval width-oval" type="range" min="0" max="200" step="1" value="${widthPct}" data-mix="stereoWidth" data-track="${track.id}" aria-label="${esc(track.name)} 立体声宽度"><output class="send-val width-val">${widthPct===0?'M':widthPct+'%'}</output></div></div>
      ${mixRow(track,'send','',0,100,1,Math.round(mix.send*100)).replace('<label></label>','<label title="混响发送量">发送</label>')}
      <div class="strip-foot"><button class="mute ${track.mute?'active':''}" data-mute="${track.id}" title="静音 (M)" aria-label="静音">${icon('mute')}</button><button class="solo ${track.solo?'active':''}" data-solo="${track.id}" title="独奏 (S)" aria-label="独奏">${icon('solo')}</button><button class="phase-btn ${mix.phaseInvert?'active':''}" data-phase="${track.id}" title="极性反相 (Ø)" aria-label="极性反相">Ø</button><button class="fx-mini-btn" data-pedals="${track.id}" title="打开该轨音色链（BOSS / Pro-Q / Soundgoodizer）" aria-label="打开音色链">FX</button>${track.instrument==='drums'?`<button class="eq-btn drum-btn ${drumsAreCustom(track.drums)?'active':''}" data-drums="${track.id}" title="鼓件混音" aria-label="鼓件混音">${icon('drums')}</button>`:''}</div>
    </div>`;
  }).join('');
  const compact=mixerNeedsCompact();
  state.mixerCompact=compact;
  const activeTrack=currentTrack();
  const masterGain=project.masterGain??0.8;
  const masterPos=Math.round(gainToFaderNorm(masterGain)*1000);
  const hasSolo=project.tracks.some(t=>t.solo);
  const mg=project.masterGoodizer||{on:false,mode:'A',amount:0.28};
  return `<section class="mixer ${compact?'compact':''}" id="mixer" aria-label="混音台"><div class="mixer-head"><button class="icon-btn" id="close-mixer" aria-label="关闭混音台">${icon('close')}</button><b>${icon('mixer')}</b><span class="mixer-console-tag">PRO CONSOLE · −3dB PAN</span><button class="small-btn mixer-fx-btn" id="open-pedals" title="编辑当前选中声部的音色链与参数均衡" aria-label="音色链">${icon('pedal')}<i class="fx-track-dot" style="background:${activeTrack.color}"></i><span>音色链 · ${esc(activeTrack.name)}</span></button><button class="small-btn" id="open-reverb" title="全局混响总线" aria-label="混响">${icon('reverb')}混响</button><button class="small-btn" id="mixer-automix" title="一键广播级智能混音（增益分层 + 声场展开 + Pro-Q 去泥浊）">${icon('spark')}智能混音</button>${hasSolo?`<button class="small-btn active" id="mixer-clear-solo" title="取消全部独奏">清独奏</button>`:''}<button class="small-btn" id="mixer-reset-peaks" title="清空电平削波红灯与峰值保持">清峰值</button><button class="small-btn" id="open-devices" title="偏好与音频设备" aria-label="设备">${icon('devices')}设备</button><button id="mixer-rate" title="设置实时采样率" aria-label="设置实时采样率">${liveSampleRateLabel()}</button>${panelExpandButton('mixer-expand','混音台',state.expandedPanel==='mixer')}</div><div class="mixer-body">${strips}<div class="strip master"><div class="strip-title"><i></i><span>MASTER</span></div><div class="master-telemetry" title="实时广播级主总线响度与立体声相位表"><div class="mt-row"><span>LUFS</span><b id="master-lufs">−∞</b></div><div class="mt-row"><span>PEAK</span><b id="master-peak">−∞</b></div><div class="mt-corr"><small>−1</small><div class="mt-corr-rail"><i class="mt-corr-zero"></i><i class="mt-corr-needle" id="master-corr-needle" style="left:82%"></i></div><small>+1</small></div></div><div class="strip-core">${meterHtml('master')}<div class="fader-rail-wrap">${faderScaleHtml()}<input class="fader pro-fader" type="range" min="0" max="1000" step="1" value="${masterPos}" data-mix="masterGain" data-taper="pro" aria-label="总线音量" title="母带对数 dB 推子（双击复位 0.0 dB）"></div></div><div class="strip-db"><span class="${masterGain>1.005?'is-boost':''}">${formatDb(masterGain)}</span><span>主输出</span></div><div class="master-sg-row" title="主总线 FL Soundgoodizer 母带润色">${['A','B','C','D'].map(m=>`<button type="button" class="msg-btn ${mg.on&&mg.mode===m?'active':''}" data-master-sg="${m}">${m}</button>`).join('')}</div><div class="strip-foot"><span class="strip-chip" title="导出分轨时不经过总线限制器">限幅 −6 dB</span><span class="strip-chip" title="−3dB 恒定功率声像">PRO BUS</span></div></div></div></section>`;
}
function bindPanKnobs(){
  document.querySelectorAll('[data-pan-dial]').forEach(dial=>{
    const trackId=dial.dataset.panDial;
    dial.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      e.preventDefault();e.stopPropagation();
      const track=project.tracks.find(item=>item.id===trackId);
      if(!track)return;
      const before=clone(project);
      dial.focus();
      try{dial.setPointerCapture(e.pointerId);}catch{}
      dial.classList.add('is-dragging');
      let startX=e.clientX, startY=e.clientY, rawVal=Number(track.pan)||0;
      const move=ev=>{
        const delta=((ev.clientX-startX)+(startY-ev.clientY))/115*(ev.shiftKey?0.25:1);
        startX=ev.clientX;startY=ev.clientY;
        rawVal=clamp(rawVal+delta,-1,1);
        track.pan=snapPan(rawVal,ev.shiftKey);
        audio.updateTrackLive(track);
        syncTrackMirrors(track);
      };
      const up=()=>{
        dial.classList.remove('is-dragging');
        dial.removeEventListener('pointermove',move);
        dial.removeEventListener('pointerup',up);
        dial.removeEventListener('pointercancel',up);
        markChanged(before,'调整声像');
      };
      dial.addEventListener('pointermove',move);
      dial.addEventListener('pointerup',up);
      dial.addEventListener('pointercancel',up);
    });
    dial.addEventListener('dblclick',e=>{
      e.stopPropagation();
      const track=project.tracks.find(item=>item.id===trackId);
      if(!track)return;
      const before=clone(project);
      track.pan=0;
      audio.updateTrackLive(track);
      syncTrackMirrors(track);
      markChanged(before,'声像居中 C');
    });
    dial.addEventListener('wheel',e=>{
      e.preventDefault();e.stopPropagation();
      const track=project.tracks.find(item=>item.id===trackId);
      if(!track)return;
      const before=clone(project);
      const step=e.shiftKey?0.01:0.05;
      track.pan=snapPan((track.pan||0)+(e.deltaY<0?step:-step),e.shiftKey);
      audio.updateTrackLive(track);
      syncTrackMirrors(track);
      markChanged(before,'微调声像');
    },{passive:false});
  });
  document.querySelectorAll('[data-pan-track]').forEach(input=>{
    input.addEventListener('input',()=>{
      const track=project.tracks.find(item=>item.id===input.dataset.panTrack);
      if(!track)return;
      track.pan=snapPan(Number(input.value)/100,false);
      audio.updateTrackLive(track);
      syncTrackMirrors(track);
    });
  });
}
function applyMixInput(input){
  const key=input.dataset.mix,value=Number(input.value),isPro=input.dataset.taper==='pro';
  if(key==='masterGain'){
    project.masterGain=isPro?faderNormToGain(value/1000):clamp(value/100,0,MAX_CHANNEL_GAIN);
    audio.updateMasterLive(project.masterGain);
    const strip=input.closest('.strip');
    const db=strip?.querySelector('.strip-db span:first-child');
    if(db){db.textContent=formatDb(project.masterGain);db.classList.toggle('is-boost',project.masterGain>1.005);}
    return;
  }
  const track=project.tracks.find(item=>item.id===input.dataset.track);
  if(!track)return;
  if(key==='gain'){
    track.gain=isPro?faderNormToGain(value/1000):clamp(value/100,0,MAX_CHANNEL_GAIN);
    audio.updateTrackLive(track);
    syncTrackMirrors(track);
    return;
  }
  if(key==='pan'){
    track.pan=snapPan(value/100,false);
    audio.updateTrackLive(track);
    syncTrackMirrors(track);
    return;
  }
  const mix={...normalizeMix(track.mix)};
  if(key==='send'){
    mix.send=clamp(value/100,0,1);
    const out=input.closest('.send-capsule')?.querySelector('.send-val');
    if(out)out.textContent=Math.round(value)+'%';
  }else if(key==='stereoWidth'){
    mix.stereoWidth=clamp(value/100,0,2);
    const out=input.closest('.send-capsule')?.querySelector('.width-val');
    if(out)out.textContent=Math.round(value)===0?'M':Math.round(value)+'%';
  }else{
    mix[key]=value;
  }
  track.mix=mix;
  audio.updateTrackLive(track);
}
// 混音台交互：点击通道条切换当前选中声部；推子与声像 60fps 零卡顿平滑生效，松手才写一次撤销。
function bindMixer(){
  const panel=$('mixer');
  if(!panel)return;
  let snapshot=null;
  panel.addEventListener('pointerdown',event=>{
    const strip=event.target.closest('.strip[data-strip]');
    if(strip&&strip.dataset.strip!==state.trackId&&!event.target.closest('button')){
      const t=project.tracks.find(item=>item.id===strip.dataset.strip);
      if(t){
        state.trackId=t.id;state.clipId=t.clips[0]?.id||null;state.patternId=t.clips[0]?.patternId||t.patterns[0]?.id;
        panel.querySelectorAll('.strip[data-strip]').forEach(el=>el.classList.toggle('active',el.dataset.strip===t.id));
        const fxBtn=panel.querySelector('#open-pedals');
        if(fxBtn){const dot=fxBtn.querySelector('.fx-track-dot');const sp=fxBtn.querySelector('span');if(dot)dot.style.background=t.color;if(sp)sp.textContent='音色链 · '+t.name;}
      }
    }
    if(event.target.matches('input[data-mix]'))snapshot=clone(project);
  });
  panel.addEventListener('input',event=>{if(event.target.matches('input[data-mix]'))applyMixInput(event.target);});
  panel.addEventListener('change',event=>{
    if(!event.target.matches('input[data-mix]'))return;
    if(snapshot){const before=snapshot;snapshot=null;markChanged(before,'调整混音');}
  });
  panel.addEventListener('wheel',event=>{
    if(!event.target.matches('input.pro-fader'))return;
    event.preventDefault();
    const before=clone(project);
    const step=event.shiftKey?6:22;
    const next=clamp(Number(event.target.value)+(event.deltaY<0?step:-step),0,1000);
    event.target.value=String(Math.round(next));
    applyMixInput(event.target);
    markChanged(before,'滚轮微调推子');
  },{passive:false});
  panel.addEventListener('dblclick',event=>{
    if(event.target.matches('input.pro-fader')){
      const before=clone(project);
      const isMaster=event.target.dataset.mix==='masterGain';
      const resetGain=isMaster?0.8:UNITY_GAIN;
      event.target.value=String(Math.round(gainToFaderNorm(resetGain)*1000));
      applyMixInput(event.target);
      markChanged(before,isMaster?'复位总线推子':'推子复位 0.0 dB');
      return;
    }
    if(event.target.matches('input[data-mix="send"]')){
      const before=clone(project);
      event.target.value='0';syncRangeFill(event.target);applyMixInput(event.target);
      markChanged(before,'复位混响发送');render();
    }else if(event.target.matches('input[data-mix="stereoWidth"]')){
      const before=clone(project);
      event.target.value='100';syncRangeFill(event.target);applyMixInput(event.target);
      markChanged(before,'立体声宽度复位 100%');render();
    }
  });
  panel.onclick=event=>{
    if(event.target.closest('#mixer-reset-peaks')||event.target.closest('[data-meter-clip]')){
      meterPeaks.clear();
      panel.querySelectorAll('.meter-clip.lit').forEach(el=>el.classList.remove('lit'));
      return;
    }
    if(event.target.closest('#mixer-clear-solo')){
      mutate('清空全部独奏',()=>{project.tracks.forEach(t=>t.solo=false);});
      return;
    }
    if(event.target.closest('#mixer-automix')){
      executeAgentTool('auto_mix_project',{},agentContext()).then(res=>{if(res?.ok)toast(res.summary);});
      return;
    }
    const msgBtn=event.target.closest('[data-master-sg]');
    if(msgBtn){
      const mode=msgBtn.dataset.masterSg;
      const prev=project.masterGoodizer||{on:false,mode:'A',amount:0.28};
      const nextOn=!(prev.on&&prev.mode===mode);
      const before=clone(project);
      project.masterGoodizer={on:nextOn,mode,amount:prev.amount??0.28};
      markChanged(before,nextOn?`主总线 Soundgoodizer ${mode}`:'关闭主总线 Soundgoodizer');
      panel.querySelectorAll('[data-master-sg]').forEach(b=>b.classList.toggle('active',nextOn&&b.dataset.masterSg===mode));
      toast(nextOn?`主总线 Soundgoodizer · 模式 ${mode} 已启用`:'主总线 Soundgoodizer 已旁通');
      return;
    }
    // Insert FX 机架槽：点左侧 LED 零重绘切换旁通；点槽名直接打开 Pro-Q 或音色链！
    const insLed=event.target.closest('[data-ins-toggle]');
    if(insLed){
      event.stopPropagation();
      const key=insLed.dataset.insToggle, tid=insLed.dataset.insTrack;
      const track=project.tracks.find(item=>item.id===tid);
      if(!track)return;
      const before=clone(project);
      let isOn=false;
      if(key==='proq'){
        const mix=normalizeMix(track.mix);
        const nextBypass=!mix.bypassEq;
        track.mix={...mix,bypassEq:nextBypass,eq:mix.eq?.length?mix.eq:presetBands('piano')};
        isOn=!nextBypass;
      }else if(key==='comp'){
        const mix=normalizeMix(track.mix);
        const onNow=(mix.compRatio||1)<=1.05;
        track.mix={...mix,compRatio:onNow?3.0:1,compThreshold:mix.compThreshold??-18};
        isOn=onNow;
      }else{
        const pedals=normalizePedals(track.pedals);
        if(pedals[key]){pedals[key].on=!pedals[key].on;isOn=pedals[key].on;}
        applyPedalsToTrack(track,pedals,{syncEq3:false});
      }
      audio.updateTrackLive(track);
      markChanged(before,`切换 ${track.name} ${key.toUpperCase()}`);
      const slotEl=insLed.closest('.ins-slot');
      if(slotEl)slotEl.classList.toggle('on',isOn);
      return;
    }
    const insOpen=event.target.closest('[data-ins-open]');
    if(insOpen){
      const key=insOpen.dataset.insOpen, tid=insOpen.dataset.insTrack;
      const track=project.tracks.find(item=>item.id===tid);
      if(track){
        state.trackId=track.id;state.clipId=track.clips[0]?.id||null;state.patternId=track.clips[0]?.patternId||track.patterns[0]?.id;
        if(key==='proq')openEqEditor(track.id);
        else openPedals(track);
      }
      return;
    }
    // 零整页重绘切换静音/独奏/极性反相！
    const mute=event.target.closest('[data-mute]'),solo=event.target.closest('[data-solo]'),phase=event.target.closest('[data-phase]');
    if(mute){
      const track=project.tracks.find(item=>item.id===mute.dataset.mute);
      if(!track)return;
      const before=clone(project);
      track.mute=!track.mute;
      audio.updateTrackLive(track);
      markChanged(before,'切换静音');
      document.querySelectorAll(`[data-mute="${track.id}"]`).forEach(b=>{b.classList.toggle('active',track.mute);b.setAttribute('aria-pressed',String(track.mute));});
      document.querySelector(`.track-row[data-track="${track.id}"]`)?.classList.toggle('is-muted',track.mute);
      return;
    }
    if(solo){
      const track=project.tracks.find(item=>item.id===solo.dataset.solo);
      if(!track)return;
      const before=clone(project);
      track.solo=!track.solo;
      audio.refreshGraph?.();
      markChanged(before,'切换独奏');
      document.querySelectorAll(`[data-solo="${track.id}"]`).forEach(b=>{b.classList.toggle('active',track.solo);b.setAttribute('aria-pressed',String(track.solo));});
      return;
    }
    if(phase){
      const track=project.tracks.find(item=>item.id===phase.dataset.phase);
      if(!track)return;
      const before=clone(project);
      const mix=normalizeMix(track.mix);
      track.mix={...mix,phaseInvert:!mix.phaseInvert};
      audio.updateTrackLive(track);
      markChanged(before,'切换极性反相 Ø');
      phase.classList.toggle('active',track.mix.phaseInvert);
      return;
    }
    const strip=event.target.closest('.strip[data-strip]');
    if(strip&&!event.target.closest('input,button,select,[data-pan-dial]')){
      const t=project.tracks.find(item=>item.id===strip.dataset.strip);
      if(t){chooseClip(t.id,t.clips[0]?.id);}
    }
  };
  // ★ 混音台 Insert FX 效果槽拖拽排序 + 通道槽左右拖拽排序 ★
  let dragIns=null;
  let dragStripId=null;
  const bindInsertRackDrag=(scope)=>{
    scope.querySelectorAll('.ins-slot[data-ins-open]').forEach(slotEl=>{
      slotEl.ondragstart=e=>{
        e.stopPropagation();
        dragIns={trackId:slotEl.dataset.insTrack,key:slotEl.dataset.insOpen};
        slotEl.classList.add('is-dragging');
        e.dataTransfer.effectAllowed='move';
        e.dataTransfer.setData('text/plain',`ins:${dragIns.key}`);
      };
      slotEl.ondragend=()=>{
        slotEl.classList.remove('is-dragging');
        panel.querySelectorAll('.ins-slot.drop-before,.ins-slot.drop-after').forEach(el=>el.classList.remove('drop-before','drop-after'));
        dragIns=null;
      };
      slotEl.ondragover=e=>{
        if(!dragIns||dragIns.trackId!==slotEl.dataset.insTrack||dragIns.key===slotEl.dataset.insOpen)return;
        e.preventDefault();e.stopPropagation();
        const r=slotEl.getBoundingClientRect();
        const after=e.clientY>r.top+r.height/2;
        slotEl.classList.toggle('drop-before',!after);
        slotEl.classList.toggle('drop-after',after);
      };
      slotEl.ondragleave=()=>slotEl.classList.remove('drop-before','drop-after');
      slotEl.ondrop=e=>{
        if(!dragIns||dragIns.trackId!==slotEl.dataset.insTrack||dragIns.key===slotEl.dataset.insOpen)return;
        e.preventDefault();e.stopPropagation();
        const after=slotEl.classList.contains('drop-after');
        slotEl.classList.remove('drop-before','drop-after');
        const tr=project.tracks.find(item=>item.id===dragIns.trackId);
        if(!tr)return;
        const base=['proq','comp','amp','chorus','delay','goodizer'];
        const cur=Array.isArray(tr.fxOrder)&&tr.fxOrder.length?[...tr.fxOrder,...base.filter(k=>!tr.fxOrder.includes(k))]:[...base];
        const fi=cur.indexOf(dragIns.key);if(fi<0)return;
        cur.splice(fi,1);
        let ti=cur.indexOf(slotEl.dataset.insOpen);if(ti<0)return;
        if(after)ti+=1;
        cur.splice(ti,0,dragIns.key);
        const before=clone(project);
        tr.fxOrder=cur;
        markChanged(before,`调整 ${tr.name} 效果器插槽顺序`);
        const rackEl=slotEl.closest('.insert-rack');
        if(rackEl){
          const wrap=document.createElement('div');
          wrap.innerHTML=insertRackHtml(tr);
          const nextRack=wrap.firstElementChild;
          rackEl.replaceWith(nextRack);
          bindInsertRackDrag(nextRack);
        }
      };
    });
  };
  bindInsertRackDrag(panel);
  panel.querySelectorAll('.strip[data-strip]').forEach(stEl=>{
    const tid=stEl.dataset.strip;
    stEl.ondragstart=e=>{
      if(e.target.closest('input,button,select,.ins-slot,[data-pan-dial]')){e.preventDefault();return;}
      dragStripId=tid;
      stEl.classList.add('is-dragging');
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',`strip:${tid}`);
    };
    stEl.ondragend=()=>{
      stEl.classList.remove('is-dragging');
      panel.querySelectorAll('.strip.drop-left,.strip.drop-right').forEach(el=>el.classList.remove('drop-left','drop-right'));
      dragStripId=null;
    };
    stEl.ondragover=e=>{
      if(!dragStripId||dragStripId===tid)return;
      e.preventDefault();
      const r=stEl.getBoundingClientRect();
      const after=e.clientX>r.left+r.width/2;
      stEl.classList.toggle('drop-left',!after);
      stEl.classList.toggle('drop-right',after);
    };
    stEl.ondragleave=()=>stEl.classList.remove('drop-left','drop-right');
    stEl.ondrop=e=>{
      if(!dragStripId||dragStripId===tid)return;
      e.preventDefault();
      const after=stEl.classList.contains('drop-right');
      stEl.classList.remove('drop-left','drop-right');
      const fi=project.tracks.findIndex(x=>x.id===dragStripId);
      if(fi<0)return;
      mutate('调换混音台通道顺序',()=>{
        const [moved]=project.tracks.splice(fi,1);
        let ti=project.tracks.findIndex(x=>x.id===tid);
        if(after)ti+=1;
        project.tracks.splice(Math.max(0,ti),0,moved);
      });
    };
  });
}
let companionActivityBound=false;
let companionLastMoveRecord=0;
function ensureCompanionActivityTracking(){
  if(companionActivityBound)return;
  companionActivityBound=true;
  const markActive=(e)=>{
    if(e?.target?.closest?.('#dancer-stage'))return;
    const now=Date.now();
    state.companionLastActivityAt=now;
    if(!audio.running&&state.companionMode!=='easter'){
      state.companionNextEggAt=Math.max(state.companionNextEggAt,now+15000);
    }
  };
  window.addEventListener('pointerdown',markActive,{passive:true,capture:true});
  window.addEventListener('keydown',markActive,{passive:true,capture:true});
  window.addEventListener('wheel',markActive,{passive:true,capture:true});
  window.addEventListener('pointermove',(e)=>{
    const now=Date.now();
    if(now-companionLastMoveRecord<1200)return;
    companionLastMoveRecord=now;
    markActive(e);
  },{passive:true,capture:true});
}
function companionPosStyle(){
  if(!state.companionPos)return '';
  const maxX=Math.max(12,(window.innerWidth||1200)-112);
  const maxY=Math.max(48,(window.innerHeight||800)-132);
  const x=clamp(state.companionPos.x,12,maxX);
  const y=clamp(state.companionPos.y,48,maxY);
  return `left:${Math.round(x)}px;top:${Math.round(y)}px;right:auto;bottom:auto;`;
}
function showCompanionBubble(text,durationMs=4200,kind='greet'){
  if(!text){state.companionBubble=null;syncCompanionBubbleDom();return;}
  state.companionBubble={text:String(text),until:Date.now()+durationMs,kind};
  syncCompanionBubbleDom();
}
function syncCompanionBubbleDom(){
  const stage=$('dancer-stage');
  if(!stage)return;
  const bubbleEl=stage.querySelector('#companion-bubble');
  const textEl=stage.querySelector('#companion-bubble-text');
  if(!bubbleEl||!textEl)return;
  const active=state.companionBubble&&Date.now()<state.companionBubble.until;
  if(active){
    textEl.textContent=state.companionBubble.text;
    bubbleEl.dataset.kind=state.companionBubble.kind||'greet';
    bubbleEl.classList.remove('hidden');
  }else{
    bubbleEl.classList.add('hidden');
  }
}
function triggerCompanionEasterEgg(manual=false){
  const d=getDancer(state.companionId);
  const egg=pickIdleEasterEgg(d,state.companionLastAction);
  const now=Date.now();
  state.companionMode='easter';
  state.companionAction=egg.action;
  state.companionLastAction=egg.action;
  state.companionEasterUntil=now+(manual?6800:7800);
  state.companionNextEggAt=now+22000;
  showCompanionBubble(egg.text,manual?6800:7800,'easter');
  const stage=$('dancer-stage');
  const actor=stage?.querySelector('#companion-actor');
  if(actor){actor.classList.remove('hop');void actor.offsetWidth;actor.classList.add('hop');}
  updateCompanionSpriteDom();
}
let companionLastSpriteKey='';
function updateCompanionSpriteDom(){
  const stage=$('dancer-stage');
  if(!stage)return;
  const d=getDancer(state.companionId);
  const now=Date.now();
  const blink=now<state.companionBlinkUntil;
  const mode=audio.running?'dance':(state.companionMode==='easter'&&now<state.companionEasterUntil?'easter':'idle');
  const action=mode==='easter'?state.companionAction:'';
  stage.style.setProperty('--dc',d.color);
  stage.classList.toggle('is-dancing',audio.running);
  stage.classList.toggle('is-easter',mode==='easter');
  const spriteKey=`${d.id}|${mode}|${action}|${blink?1:0}|${state.companionFrame}`;
  const box=stage.querySelector('#companion-sprite');
  if(box&&spriteKey!==companionLastSpriteKey){
    companionLastSpriteKey=spriteKey;
    box.innerHTML=dancerSpriteSvg(d,state.companionFrame,{mode,action,blink});
  }
  const rect=stage.getBoundingClientRect?.();
  if(rect&&rect.width>0)stage.classList.toggle('align-left',rect.left<280);
  const nameEl=stage.querySelector('#companion-name-label');
  if(nameEl&&nameEl.textContent!==d.name)nameEl.textContent=d.name;
  syncCompanionBubbleDom();
}
function switchCompanionTo(id,{announce=true}={}){
  const d=getDancer(id);
  state.companionId=d.id;
  state.companionMode=audio.running?'dance':'idle';
  state.companionAction='';
  state.companionLastAction='';
  state.companionEasterUntil=0;
  state.companionNextEggAt=Date.now()+18000;
  state.dancerPickerOpen=false;
  try{localStorage.setItem('kithara.companion.v1',d.id);}catch{}
  const stage=$('dancer-stage');
  const actor=stage?.querySelector('#companion-actor');
  if(actor){
    actor.dataset.dancerId=d.id;
    actor.title=`${d.fullName||d.name} · 单击切换下一个角色 · 拖动可移到任意位置 · 右键选人`;
    actor.classList.remove('swap-pop');void actor.offsetWidth;actor.classList.add('swap-pop');
  }
  updateCompanionSpriteDom();
  if(announce)showCompanionBubble(d.greeting||`你好！我是${d.name}！`,4200,'greet');
}
function dancerStageMarkup(){
  const d=getDancer(state.companionId);
  const now=Date.now();
  const mode=audio.running?'dance':(state.companionMode==='easter'&&now<state.companionEasterUntil?'easter':'idle');
  const action=mode==='easter'?state.companionAction:'';
  const bubbleActive=state.companionBubble&&now<state.companionBubble.until;
  const pickerHtml=state.dancerPickerOpen?`<div class="companion-picker" role="dialog" aria-label="选择像素桌面小助手">
    <div class="dp-top"><b>像素小助手（共 ${DANCERS.length} 位）</b><button type="button" class="icon-btn" id="close-dancer-picker" aria-label="关闭角色列表">${icon('close')}</button></div>
    ${DANCER_GROUPS.map(g=>`<div class="dp-group"><b>${g.name}</b><div class="dp-list">${DANCERS.filter(item=>item.group===g.id).map(item=>{
      const on=state.companionId===item.id;
      return `<button type="button" class="dp-chip ${on?'on':''}" data-pick-companion="${item.id}" style="--dc:${item.color}" title="${esc(item.fullName||item.name)}"><i></i><span>${esc(item.name)}</span></button>`;
    }).join('')}</div></div>`).join('')}
  </div>`:'';
  return `<aside class="companion-widget ${audio.running?'is-dancing':''} ${mode==='easter'?'is-easter':''}" id="dancer-stage" style="--dc:${d.color};${companionPosStyle()}" aria-label="像素桌面小助手">
    ${pickerHtml}
    <div class="companion-bubble ${bubbleActive?'':'hidden'}" id="companion-bubble" data-kind="${esc(state.companionBubble?.kind||'greet')}" role="status" aria-live="polite">
      <span class="cb-text" id="companion-bubble-text">${esc(bubbleActive?state.companionBubble.text:'')}</span>
      <button type="button" class="cb-close" id="companion-bubble-close" aria-label="关闭气泡" title="关闭气泡">×</button>
    </div>
    <div class="companion-stage-wrap">
      <button type="button" class="companion-hide-btn" id="close-dancers" aria-label="收起像素小助手" title="暂时收起（点顶栏音符按钮可召回）">×</button>
      <button type="button" class="companion-actor" id="companion-actor" data-dancer-id="${d.id}" title="${esc(d.fullName||d.name)} · 单击切换下一个角色 · 拖动可移到任意位置 · 右键选人">
        <span class="companion-sprite" id="companion-sprite">${dancerSpriteSvg(d,state.companionFrame,{mode,action,blink:now<state.companionBlinkUntil})}</span>
      </button>
    </div>
    <div class="companion-bar">
      <button type="button" class="companion-name-pill ${state.dancerPickerOpen?'active':''}" id="dancer-roster-btn" title="点击展开全部 ${DANCERS.length} 位角色 · 双击复位回右下角"><i class="cb-dot"></i><span id="companion-name-label">${esc(d.name)}</span></button>
      <button type="button" class="companion-egg-btn" id="companion-egg-btn" title="戳一戳触发专属彩蛋动作">✦</button>
    </div>
  </aside>`;
}
let dancerAnimTimer=0;
function stopDancerLoop(){if(dancerAnimTimer){clearInterval(dancerAnimTimer);dancerAnimTimer=0;}}
function startDancerLoop(){
  stopDancerLoop();
  if(!state.dancersOpen)return;
  ensureCompanionActivityTracking();
  const tick=()=>{
    if(!state.dancersOpen){stopDancerLoop();return;}
    if(document.hidden)return;
    const stage=$('dancer-stage');
    if(!stage)return;
    const now=Date.now();
    const d=getDancer(state.companionId);
    if(audio.running){
      // 播放音乐时立刻起身踩 BPM 跳专属舞步；如果刚才在打瞌睡则弹一句开心提示
      if(!state.companionWasDancing&&state.companionMode==='easter'){
        const quip=(d.danceQuips||[])[Math.floor(Math.random()*(d.danceQuips?.length||1))]||'音乐响起，跟上节拍！♪';
        showCompanionBubble(quip,2800,'dance');
      }
      state.companionWasDancing=true;
      state.companionMode='dance';
      state.companionAction='';
      state.companionEasterUntil=0;
      const stepMs=Math.max(115,Math.round(30000/Math.max(40,project.bpm||120)));
      state.companionFrame=Math.floor(now/stepMs)%4;
      const lvl=audio.levels().master||0;
      stage.style.setProperty('--beat-energy',Math.min(1,lvl*1.8).toFixed(2));
    }else{
      if(state.companionWasDancing){
        state.companionWasDancing=false;
        state.companionMode='idle';
        state.companionNextEggAt=now+16000;
      }
      // 自然眨眼
      if(now>=state.companionNextBlinkAt){
        state.companionBlinkUntil=now+170;
        state.companionNextBlinkAt=now+2600+Math.floor(Math.random()*3200);
      }
      // 结束已过期的彩蛋回到呼吸待机
      if(state.companionMode==='easter'&&now>=state.companionEasterUntil){
        state.companionMode='idle';
        state.companionAction='';
      }
      // 闲置发呆检测：用户 15 秒未操作且未播放音乐时自动触发角色专属彩蛋
      const idleMs=now-state.companionLastActivityAt;
      if(state.companionMode!=='easter'&&idleMs>=15000&&now>=state.companionNextEggAt){
        triggerCompanionEasterEgg(false);
        return;
      }
      state.companionFrame=Math.floor(now/(state.companionMode==='easter'?420:760))%4;
      stage.style.setProperty('--beat-energy','0');
    }
    if(state.companionBubble&&now>=state.companionBubble.until){
      state.companionBubble=null;
    }
    updateCompanionSpriteDom();
  };
  tick();
  dancerAnimTimer=setInterval(tick,130);
}
function bindDancers(){
  const stage=$('dancer-stage');
  if(!stage)return;
  if($('close-dancers'))$('close-dancers').onclick=()=>{state.dancersOpen=false;state.dancerPickerOpen=false;try{localStorage.setItem('kithara.companion.open.v1','0');}catch{}stopDancerLoop();render();};
  if($('close-dancer-picker'))$('close-dancer-picker').onclick=()=>{state.dancerPickerOpen=false;render();};
  if($('companion-bubble-close'))$('companion-bubble-close').onclick=(e)=>{e.stopPropagation();showCompanionBubble(null);};
  if($('companion-egg-btn'))$('companion-egg-btn').onclick=(e)=>{e.stopPropagation();triggerCompanionEasterEgg(true);};
  if($('dancer-roster-btn')){
    $('dancer-roster-btn').onclick=(e)=>{e.stopPropagation();const next=!state.dancerPickerOpen;closeAllPopovers({except:'dancer',rerender:false});state.dancerPickerOpen=next;render();};
    $('dancer-roster-btn').ondblclick=(e)=>{e.stopPropagation();state.companionPos=null;try{localStorage.removeItem('kithara.companion.pos.v1');}catch{}render();toast('像素小助手已复位回右下角');};
  }
  stage.querySelectorAll('[data-pick-companion]').forEach(btn=>btn.onclick=(e)=>{
    e.stopPropagation();
    const id=btn.dataset.pickCompanion;
    state.dancerPickerOpen=false;
    render();
    switchCompanionTo(id,{announce:true});
  });
  const actor=$('companion-actor');
  if(actor){
    actor.oncontextmenu=(e)=>{e.preventDefault();e.stopPropagation();state.dancerPickerOpen=!state.dancerPickerOpen;render();};
    actor.onpointerdown=(e)=>{
      if(e.button!==0)return;
      e.preventDefault();
      const startX=e.clientX,startY=e.clientY;
      const rect=stage.getBoundingClientRect();
      const origLeft=rect.left,origTop=rect.top;
      let moved=false;
      const onMove=(ev)=>{
        const dx=ev.clientX-startX,dy=ev.clientY-startY;
        if(!moved&&Math.hypot(dx,dy)<6)return;
        moved=true;
        stage.classList.add('is-dragging');
        const maxX=Math.max(12,window.innerWidth-rect.width-8);
        const maxY=Math.max(48,window.innerHeight-rect.height-28);
        const nx=clamp(origLeft+dx,12,maxX);
        const ny=clamp(origTop+dy,48,maxY);
        state.companionPos={x:nx,y:ny};
        stage.style.left=`${Math.round(nx)}px`;
        stage.style.top=`${Math.round(ny)}px`;
        stage.style.right='auto';
        stage.style.bottom='auto';
      };
      const onUp=(ev)=>{
        window.removeEventListener('pointermove',onMove);
        window.removeEventListener('pointerup',onUp);
        window.removeEventListener('pointercancel',onUp);
        stage.classList.remove('is-dragging');
        if(moved){
          try{localStorage.setItem('kithara.companion.pos.v1',JSON.stringify(state.companionPos));}catch{}
          return;
        }
        // 单击小人：Alt+单击触发彩蛋，普通单击立刻切换下一位像素角色！
        if(ev.altKey){
          triggerCompanionEasterEgg(true);
        }else{
          switchCompanionTo(nextDancerId(state.companionId),{announce:true});
        }
      };
      window.addEventListener('pointermove',onMove);
      window.addEventListener('pointerup',onUp);
      window.addEventListener('pointercancel',onUp);
    };
  }
}

const meterPeaks=new Map();
let meterFrame=0;
function stopMeters(){if(meterFrame)cancelAnimationFrame(meterFrame);meterFrame=0;}
function startMeters(){
  stopMeters();
  if(!state.mixerOpen&&!audio.running){
    for(const el of document.querySelectorAll('[data-track-meter]')){
      el.style.width='0%';
      el.closest('.track-row')?.classList.remove('is-playing-hot');
    }
    return;
  }
  const updatePeak=(key,l,r,now)=>{
    const cur=meterPeaks.get(key)||{l:0,r:0,holdL:0,holdR:0,clip:false};
    if(l>=cur.l){cur.l=l;cur.holdL=now+950;}else if(now>cur.holdL){cur.l=Math.max(0,cur.l-0.015);}
    if(r>=cur.r){cur.r=r;cur.holdR=now+950;}else if(now>cur.holdR){cur.r=Math.max(0,cur.r-0.015);}
    if(l>0.96||r>0.96)cur.clip=true;
    meterPeaks.set(key,cur);
    return cur;
  };
  const tick=()=>{
    if(!state.mixerOpen&&!audio.running){
      meterFrame=0;
      for(const el of document.querySelectorAll('[data-track-meter]')){
        el.style.width='0%';
        el.closest('.track-row')?.classList.remove('is-playing-hot');
      }
      return;
    }
    const levels=audio.levels();
    const now=performance.now();
    if(state.mixerOpen){
      for(const box of document.querySelectorAll('[data-meter-box]')){
        const id=box.dataset.meterBox;
        const st=id==='master'?{l:levels.masterL??levels.master,r:levels.masterR??levels.master}:(levels.stereo?.[id]||{l:levels.tracks[id]||0,r:levels.tracks[id]||0});
        const pk=updatePeak(id,st.l,st.r,now);
        const barL=box.querySelector('[data-meter-l]'), barR=box.querySelector('[data-meter-r]');
        const pkL=box.querySelector('[data-peak-l]'), pkR=box.querySelector('[data-peak-r]');
        const clipEl=box.querySelector('[data-meter-clip]');
        if(barL){barL.style.height=(st.l*100).toFixed(1)+'%';barL.classList.toggle('hot',st.l>0.9);}
        if(barR){barR.style.height=(st.r*100).toFixed(1)+'%';barR.classList.toggle('hot',st.r>0.9);}
        if(pkL){pkL.style.bottom=(pk.l*100).toFixed(1)+'%';pkL.style.opacity=pk.l>0.02?'1':'0';}
        if(pkR){pkR.style.bottom=(pk.r*100).toFixed(1)+'%';pkR.style.opacity=pk.r>0.02?'1':'0';}
        if(clipEl)clipEl.classList.toggle('lit',pk.clip);
      }
      const tel=levels.telemetry;
      if(tel){
        const lufsEl=$('master-lufs'), peakEl=$('master-peak'), corrEl=$('master-corr-needle');
        if(lufsEl)lufsEl.textContent=tel.lufs<=-58?'−∞':tel.lufs.toFixed(1);
        if(peakEl){peakEl.textContent=tel.peakDb<=-58?'−∞':tel.peakDb.toFixed(1);peakEl.classList.toggle('clip',tel.peakDb>-0.3);}
        if(corrEl){corrEl.style.left=(((tel.correlation+1)*0.5)*100).toFixed(1)+'%';corrEl.classList.toggle('neg',tel.correlation<0);}
      }
    }
    const tL=$('t-mini-l'),tR=$('t-mini-r'),tPoly=$('t-poly-readout'),tSpec=$('t-mini-spec');
    if(tL)tL.style.width=((levels.masterL??levels.master)*100).toFixed(1)+'%';
    if(tR)tR.style.width=((levels.masterR??levels.master)*100).toFixed(1)+'%';
    if(tPoly)tPoly.textContent=`${levels.polyphony||0}v`;
    if(tSpec){
      const sg=tSpec.getContext('2d');
      if(sg){
        const w=tSpec.width, h=tSpec.height;
        sg.clearRect(0,0,w,h);
        const fft=audio.running?audio.channelFft(null):null;
        const bars=12, gap=1.5, bw=(w-gap*(bars-1))/bars;
        for(let i=0;i<bars;i++){
          let mag=0.08;
          if(fft&&fft.bins?.length){
            const binIdx=Math.min(fft.bins.length-1,Math.floor(Math.pow(i/bars,1.45)*(fft.bins.length*0.65))+1);
            mag=Math.max(0.1,fft.bins[binIdx]/255);
          }
          const bh=Math.max(1.5,mag*(h-2));
          sg.fillStyle=i<4?'#5fd4ff':i<8?'#f5b84b':'#ff7d95';
          sg.globalAlpha=audio.running?0.92:0.22;
          sg.fillRect(i*(bw+gap),h-bh,bw,bh);
        }
        sg.globalAlpha=1;
      }
    }
    for(const el of document.querySelectorAll('[data-track-meter]')){
      const val=audio.running?(levels.tracks[el.dataset.trackMeter]||0):0;
      el.style.width=(Math.min(1,val*1.25)*100).toFixed(1)+'%';
      el.closest('.track-row')?.classList.toggle('is-playing-hot',val>0.06);
    }
    meterFrame=requestAnimationFrame(tick);
  };
  meterFrame=requestAnimationFrame(tick);
}
function automationPoints(track,param){return sortAutomation(track.automation?.[param]||[]);}
function automationBaseValue(track,param){
  if(param==='pan')return track.pan||0;
  if(param==='send')return normalizeMix(track.mix).send;
  return track.gain;
}
function automationCurveSvg(track,param,id){
  const spec=AUTOMATION_PARAMS[param];
  const points=automationPoints(track,param);
  const total=project.bars*4||1;
  const x=beat=>Math.max(0,Math.min(100,(beat/total)*100));
  const y=value=>100-Math.max(0,Math.min(100,((value-spec.min)/(spec.max-spec.min))*100));
  const path=points.length
    ?`<polyline points="${points.map(point=>`${x(point.beat).toFixed(2)},${y(point.value).toFixed(2)}`).join(' ')}" fill="none" stroke="var(--color)" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`
      +points.map(point=>`<circle cx="${x(point.beat).toFixed(2)}" cy="${y(point.value).toFixed(2)}" r="1.6" fill="var(--color)"/>`).join('')
    :`<line x1="0" y1="${y(automationBaseValue(track,param)).toFixed(2)}" x2="100" y2="${y(automationBaseValue(track,param)).toFixed(2)}" stroke="#5c6763" stroke-width="1" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>`;
  return `<svg class="automation-curve" id="${id||''}" viewBox="0 0 100 100" preserveAspectRatio="none" style="--color:${track.color}">${path}</svg>`;
}
function automationFields(track){
  const param=state.automationParam;
  const spec=AUTOMATION_PARAMS[param];
  const points=automationPoints(track,param);
  return `<details class="inspector-more"><summary>${icon('eq')}<span>自动化</span><b>${points.length}</b></summary><div class="field"><label title="自动化">${icon('eq')}<span>${points.length}</span></label><select id="automation-param" aria-label="自动化参数">${Object.entries(AUTOMATION_PARAMS).map(([key,value])=>`<option value="${key}" ${key===param?'selected':''}>${value.name}</option>`).join('')}</select></div>
  ${automationCurveSvg(track,param,'automation-preview')}
  <div class="cw-rec-btns"><button class="small-btn" id="add-automation" title="在播放头加点" aria-label="在播放头加点">${icon('plus')}加点</button>${points.length?`<button type="button" class="small-btn" id="clear-automation" title="清空当前参数全部自动化点">清空</button>`:''}</div>
  ${points.length?`<div class="automation-list">${points.map((point,index)=>`<span class="automation-point"><b>${+point.beat.toFixed(2)}</b> 拍 · ${+point.value.toFixed(2)}<button data-remove-automation="${index}" title="删除这个点" aria-label="删除控制点">×</button></span>`).join('')}</div>`:''}</details>`;
}
function audioFields(track){
  const clip=currentTrack()?.kind==='audio'?track.clips.find(c=>c.id===state.clipId):null;
  const missing=Object.entries(state.audioMissing);
  const missingHtml=missing.length?`<div class="vocal-status warn">${missing.length} 个素材缺失：${missing.map(([id,reason])=>esc(reason)).join('；')}<br><button class="small-btn" id="relocate-audio">重新定位第一个缺失素材</button></div>`:'';
  const inputs=state.audioInputs;
  const deviceRow=inputs.length?`<div class="field"><label>输入设备<span>麦克风</span></label><select id="audio-input" aria-label="录音输入设备">${recordingInputOptions()}</select></div>`:'';
  const takes=Array.isArray(clip?.takes)&&clip.takes.length?clip.takes:[];
  const warp=clip?.warp||{enabled:false,sourceBpm:project.bpm,semitones:0};
  const compCount=Array.isArray(clip?.compRegions)?clip.compRegions.length:0;
  const takesHtml=takes.length?`<div class="cw-takes-box"><div class="cw-takes-head"><b>Cakewalk Takes</b><span>${takes.length} 轨${compCount?` · Comp ${compCount} 段`:''}</span>${takes.length>1?`<button type="button" class="small-btn" id="audio-comp-modal" style="padding:2px 6px;font-size:10px">选段拼贴</button>`:''}</div><div class="cw-takes-list">${takes.map(tk=>`<div class="cw-take-row ${clip.activeTakeId===tk.id?'active':''}"><button type="button" class="cw-take-pick" data-switch-take="${esc(tk.id)}">${esc(tk.name)}<small>${+(tk.duration||0).toFixed(1)}s</small></button>${takes.length>1?`<button type="button" class="cw-take-del" data-delete-take="${esc(tk.id)}" title="删除此 Take">×</button>`:''}</div>`).join('')}</div></div>`:'';
  return `<div class="field"><label>音频轨<span>${track.clips.length} 片段</span></label></div>${deviceRow}
  <div class="cw-rec-btns">
    <button class="small-btn ${state.recordingAudio?'recording-active':''}" id="record-audio-track">${icon('headphones')}${state.recordingAudio?'停止录制':(state.recCountInText?`倒数 ${state.recCountInText}`:'录音')}</button>
    <button class="small-btn" id="import-audio-track">${icon('folder')}导入</button>
  </div>
  ${missingHtml}
  ${takesHtml}
  ${clip?`<div class="inspector-pair"><div class="field"><label>偏移<span>s</span></label><input id="clip-offset" type="number" min="0" step="0.05" value="${+(clip.sourceOffset||0).toFixed(2)}" aria-label="片段源偏移"></div><div class="field"><label>淡入<span>s</span></label><input id="clip-fade-in" type="number" min="0" step="0.05" value="${+(clip.fadeIn||0).toFixed(2)}" aria-label="淡入"></div></div>
  <div class="field"><label>淡出<span>s</span></label><input id="clip-fade-out" type="number" min="0" step="0.05" value="${+(clip.fadeOut||0).toFixed(2)}" aria-label="淡出"></div>
  <div class="field" style="gap:6px;align-items:center"><label style="display:flex;align-items:center;gap:6px"><input id="clip-warp-on" type="checkbox" ${warp.enabled?'checked':''}><span>Warp 不变调跟拍</span></label></div>
  <div class="inspector-pair"><div class="field"><label>原速<span>BPM</span></label><input id="clip-warp-bpm" type="number" min="30" max="300" step="1" value="${Math.round(warp.sourceBpm||project.bpm)}" aria-label="片段原速 BPM"></div><div class="field"><label>移调<span>半音</span></label><input id="clip-warp-semi" type="number" min="-24" max="24" step="1" value="${Math.round(warp.semitones||0)}" aria-label="不变速移调半音"></div></div>
  <div class="cw-rec-btns"><button class="small-btn" id="split-audio-clip">${icon('plus')}切片</button><button class="small-btn" id="trim-audio-clip">${icon('arrow')}裁剪</button><button class="small-btn" id="send-audio-to-sampler" title="将此音频片段一键送入底部 Pro 采样切片机做电音剪裁与随机重排">${icon('spark')}送入采样器</button></div>
  <div class="cw-rec-btns"><button class="small-btn primary" id="audio-melodyne-pitch" title="对真人录音/旋律音频轨执行 YIN 音高分析、音阶一键归正与 WSOLA 无损重合成（存为新 Take）">${icon('spark')}音频修音</button><button class="small-btn" id="audio-spectral-denoise" title="对当前音频片段执行真实 FFT 频谱减法降噪，生成干净无损新 Take（原声保留）">${icon('spark')}频谱降噪</button><button class="small-btn" id="audio-open-postfx" title="打开声音后期实验室：智能降噪 + 电话亭 / 收音机 / 对讲机 / 扩音器等 12 款场景音效">${icon('pedal')}后期</button><button class="small-btn" id="audio-open-au" title="打开第三方插件中心：用 FabFilter 等 AU/CLAP 插件处理本轨">${icon('workshop')}插件</button></div>`:'<div class="vocal-hint">点击「录音」支持预备拍、穿插录、虚拟声卡输入与录后自动降噪。</div>'}`;
}
function singerPresetField(track, id){
  const list=Object.values(VOCAL_STYLE_PRESETS);
  const cur=track.vocal?.style?.preset||'source';
  const selected=VOCAL_STYLE_PRESETS[cur]?cur:'source';
  return `<label for="${id}">调音风格</label><select id="${id}" data-vocal-preset>${list.map(p=>`<option value="${p.preset}" ${selected===p.preset?'selected':''}>${esc(p.label)}</option>`).join('')}</select>`;
}
function bindVocalPreset(selector){
  const input=$(selector);
  if(!input)return;
  input.onchange=()=>mutate('更换调音风格',()=>{
    const track=currentTrack();
    const style=presetStyleFor(input.value);
    track.vocal={...track.vocal,style};
  });
}
function currentSingerSummary(track){
  const engine=track?.vocal?.engine||'utau';
  if(engine==='vocaloid'){
    const nm=track?.vocal?.singerName||'洛天依';
    const synced=Boolean(track?.vocal?.syncedAssetId);
    return {name:nm,sub:synced?'VOCALOID5 真声已回轨':'VOCALOID5 · 可发往渲染',ready:true,avatar:singerPixelAvatarSvg({name:nm})};
  }
  if(engine==='builtin'){
    const s=getBuiltinSinger(track?.vocal?.singerId||track?.vocal?.builtinSinger||'harmonia-sora');
    return {name:s.name,sub:`内置即唱 · ${s.voiceType}`,ready:true,avatar:singerPixelAvatarSvg(s)};
  }
  if(engine==='diffsinger'){
    return {name:'千秋 Chiaki',sub:'AI 神经歌声 · 自动调音',ready:true,avatar:singerPixelAvatarSvg({name:'Chiaki'})};
  }
  if(state.voicebankStatus==='ready'&&state.voicebank){
    const raw=state.voicebank.name||'';
    const clean=/teto|テト|重音/i.test(raw)?'重音 Teto':raw;
    return {name:clean,sub:'本机声库 · 自动调音就绪',ready:true,avatar:singerPixelAvatarSvg({name:clean})};
  }
  if(state.voicebankStatus==='loading')return {name:'正在唤醒歌姬…',sub:'请稍候',ready:false,avatar:singerPixelAvatarSvg({name:'Sora'})};
  const fallback=getBuiltinSinger('harmonia-sora');
  return {name:fallback.name,sub:'点击进入歌姬舞台任选声线',ready:true,avatar:singerPixelAvatarSvg(fallback)};
}
function vocalFields(track){
  const singer=currentSingerSummary(track);
  const note=currentPattern().notes.find(n=>state.notes.has(n.id));
  const style=normalizeVocalStyle(track.vocal?.style);
  const presetMeta=VOCAL_STYLE_PRESETS[style.preset||'synthv-ai']||VOCAL_STYLE_PRESETS['synthv-ai'];
  const autoScoopOn=style.autoScoop!==false;
  return `<div class="vocal-sv-card vocal-sv-clean">
    <div class="vocal-sv-hero">
      <div class="vocal-sv-avatar">${singer.avatar}</div>
      <div class="vocal-sv-info">
        <div class="vocal-sv-name ${singer.ready?'ok':'warn'}" title="${esc(singer.name)}"><i></i><b>${esc(singer.name)}</b></div>
        <small class="vocal-sv-sub">${esc(singer.sub)}</small>
      </div>
    </div>
    <div class="vocal-sv-btns">
      <button type="button" class="small-btn primary" id="open-vocal-stage" title="进入歌姬舞台：洛天依 / 多歌姬画廊 / 14 款调音风格 / 情绪 XY 盘">${icon('spark')}歌姬舞台</button>
      <button type="button" class="small-btn" id="choose-voicebank" title="快速切换外部歌姬声库">${icon('folder')}声库</button>
      <button type="button" class="small-btn" id="vocal-open-plugins" title="打开第三方插件与歌姬接口中心（AU / VST3 / VOCALOID / 自定义目录）">${icon('workshop')}插件</button>
    </div>
    <div class="field">${singerPresetField(track,'vocal-preset')}</div>
    <button type="button" class="vs-switch-pill compact ${autoScoopOn?'on':''}" id="vocal-auto-scoop" aria-pressed="${autoScoopOn}" title="自动在音头加入自然滑音起势、句尾柔滑落音与换气表情"><i></i><span>AI 自动滑音与换气</span></button>
    <div class="vocal-preset-tag">${esc(presetMeta.hint)}</div>
    <button type="button" class="small-btn melodyne-launch-btn" id="open-melodyne" title="打开音高泡泡逐音精修工作台"><span>音高精修台 (Pitch Studio)</span></button>
  </div>
  <div class="field"><label>歌词<span>${state.notes.size?state.notes.size+' 音':'点选音符'}</span></label><input id="lyric" maxlength="40" value="${esc(note?.lyric??'')}" placeholder="中 / 日 / 英 皆可" aria-label="歌词" ${state.notes.size?'':'disabled'}></div>`;
}
async function chooseVoicebank(){
  if(!bridge){toast('声库选择需要在桌面应用内进行。');return;}
  state.voicebankStatus='loading';state.voicebankError='';render();
  let message='';
  try{
    const result=await bridge.chooseVoicebank();
    if(!result.ok)throw new Error(result.error);
    if(result.canceled){state.voicebankStatus=state.voicebank?'ready':'none';render();return;}
    message=await applyVoicebank(result);
    try{localStorage.setItem('museline-voicebank-path',result.path||'');}catch{}
    const t=currentTrack();
    if(t&&t.kind==='vocal'){
      const cleanName=/teto|テト|重音/i.test(result.name||result.path||'')?'重音 Teto':(result.name||'本地声库');
      mutate(`切换声库：${cleanName}`,()=>{
        t.vocal={...(t.vocal||{}),engine:'utau',voicebankPath:result.path||'',singerName:cleanName};
      });
    }
  }catch(error){state.voicebankStatus='error';state.voicebankError=error.message;}
  render();
  if(message)toast(message);
}
// 声库库：App 自己找到已装的声库，一列就能换；找不到再退回手动挑文件夹。
async function pickVoicebank(){
  if(!bridge?.voicebankLibrary){return chooseVoicebank();}
  let library;
  try{library=await bridge.voicebankLibrary();}catch{toast('声库库读取失败，改为手动选择。');return chooseVoicebank();}
  if(!library.ok){toast(library.error||'声库库读取失败');return chooseVoicebank();}
  const banks=library.banks||[];
  const current=state.voicebank?.path||'';
  const rows=banks.map(bank=>`<div class="voicebank-row ${bank.path===current?'current':''}"><button class="voicebank-pick" data-voicebank="${esc(bank.path)}" title="加载 ${esc(bank.name)}"><span class="voicebank-name">${esc(bank.name)}</span><span class="voicebank-count">跨语种</span></button>${bank.license?`<button class="voicebank-license" data-license="${esc(bank.path)}" title="查看使用条款">${esc(bank.license)}</button>`:''}</div>`).join('');
  const body=banks.length
    ? `<p class="voicebank-hint">点一行就能换声库。${current?'当前：'+esc(state.voicebank?.name||'')+'。':''}</p><div class="voicebank-list">${rows}</div>`
    : `<p>还没有找到声库。用下面的按钮挑一个 UTAU 声库文件夹（里面要有 oto.ini），App 会记住这个位置，下次直接列出来。</p>`;
  const dialog=openModal('声库',body,`<button id="voicebank-cancel">取消</button><button id="voicebank-add">添加文件夹…</button><button class="primary" id="voicebank-choose">手动选择…</button>`);
  $('voicebank-cancel').onclick=()=>dialog.close();
  $('voicebank-add').onclick=async()=>{
    const result=await bridge.voicebankAddRoot();
    if(result.canceled)return;
    if(!result.ok){toast(result.error||'读取失败');return;}
    dialog.close();
    if((result.banks||[]).length===1){await loadVoicebankPath(result.banks[0].path);return;}
    toast(`已添加文件夹 · 找到 ${(result.banks||[]).length} 个声库`);
    pickVoicebank();
  };
  $('voicebank-choose').onclick=async()=>{dialog.close();await chooseVoicebank();};
  dialog.querySelectorAll('[data-voicebank]').forEach(button=>{
    button.onclick=()=>{dialog.close();loadVoicebankPath(button.dataset.voicebank);};
  });
  dialog.querySelectorAll('[data-license]').forEach(button=>{
    button.onclick=async()=>{
      const result=await bridge.voicebankLicense(button.dataset.license);
      if(!result?.ok||!result.text){toast('这个声库里没有找到条款文件，请到下载页面确认许可。');return;}
      const existing=dialog.querySelector('.voicebank-license-text');
      if(existing){existing.remove();return;}
      const pre=document.createElement('pre');
      pre.className='voicebank-license-text';
      pre.textContent=`${result.file}\n\n${result.text}`;
      dialog.querySelector('.modal-body').append(pre);
      pre.scrollIntoView({block:'nearest'});
    };
  });
}
// 注意顺序：先 render 再提示，否则 updateStatus 会把刚写的状态行覆盖掉（用户看不到“已加载”）。
async function loadVoicebankPath(target,announce=true){
  if(!target||!bridge?.voicebankLoad)return;
  state.voicebankStatus='loading';state.voicebankError='';render();
  let message='';
  try{
    const result=await bridge.voicebankLoad(target);
    if(!result.ok)throw new Error(result.error);
    message=await applyVoicebank(result);
    try{localStorage.setItem('museline-voicebank-path',result.path||'');}catch{}
    if(announce){
      const t=currentTrack();
      if(t&&t.kind==='vocal'){
        const cleanName=/teto|テト|重音/i.test(result.name||result.path||'')?'重音 Teto':(result.name||'本地声库');
        mutate(`切换声库：${cleanName}`,()=>{
          t.vocal={...(t.vocal||{}),engine:'utau',voicebankPath:result.path||target,singerName:cleanName};
        });
      }
    }
  }catch(error){state.voicebankStatus='error';state.voicebankError=error?.message||String(error);message='';render();toast('声库加载失败：'+(error?.message||String(error)),'warn');return;}
  render();
  if(announce&&message)toast(message);
}
async function applyVoicebank(index){
  const bank=Voicebank.fromIndex(index);
  state.voicebank=bank;state.voicebankStatus='ready';state.voicebankError='';
  audio.setVoicebank(bank);
  return `已切换歌姬：${bank.name}`;
}
async function autoPickVoicebank(langHint='ja',preferHint=''){
  if(!bridge?.voicebankLibrary||!bridge?.voicebankLoad)return false;
  try{
    const lib=await bridge.voicebankLibrary();
    if(!lib?.ok||!lib.banks?.length)return false;
    const banks=(lib.banks||[]).filter(b=>b.engine!=='diffsinger');
    if(!banks.length)return false;
    const want=String(langHint||'ja').toLowerCase();
    const wantsTeto=/teto|テト|重音/i.test(String(preferHint||''));
    const tetoPick=banks.find(b=>/teto|テト|重音/i.test(`${b.name} ${b.folder} ${b.path}`)&&!/エクストラ|extra/i.test(`${b.folder} ${b.path}`)&&(b.aliases||0)>=80)
      ||banks.find(b=>/単独|tandoku/i.test(`${b.folder} ${b.path}`)&&(b.aliases||0)>=80);
    const pick=(
      (wantsTeto&&tetoPick)?tetoPick:
      want.startsWith('zh')?banks.find(b=>/chn|chinese|zh|kumi|luo|中文/i.test(`${b.name} ${b.folder} ${b.path}`)):
      want.startsWith('en')||want.startsWith('it')||want.startsWith('fr')||want.startsWith('es')||want.startsWith('de')?banks.find(b=>/matteo|eng|en\b/i.test(`${b.name} ${b.folder} ${b.path}`)):
      (tetoPick||banks.find(b=>/teto|テト/i.test(`${b.name} ${b.folder} ${b.path}`)&&!/エクストラ|extra/i.test(b.folder))||banks.find(b=>/minato|ponbo/i.test(`${b.name} ${b.folder}`)))
    )||banks[0];
    if(!pick?.path)return false;
    if(state.voicebank?.path&&state.voicebank.path===pick.path)return true;
    const loaded=await bridge.voicebankLoad(pick.path);
    if(!loaded?.ok)return false;
    await applyVoicebank(loaded);
    try{localStorage.setItem('museline-voicebank-path',loaded.path||'');}catch{}
    render();
    const cleanName=/teto|テト|重音/i.test(loaded.name||loaded.path)?'重音 Teto':loaded.name;
    toast(`已自动唤醒歌姬：${cleanName}`);
    return true;
  }catch{return false;}
}
async function ensureVoicebankForProject(){
  const vocalTrack=project.tracks.find(t=>t.kind==='vocal'&&!['diffsinger','builtin','vocaloid'].includes(t.vocal?.engine));
  if(!vocalTrack)return;
  const explicitPath=vocalTrack.vocal?.voicebankPath||'';
  if(explicitPath){
    if(state.voicebank?.path===explicitPath)return;
    if(bridge?.voicebankLoad){
      try{
        const loaded=await bridge.voicebankLoad(explicitPath);
        if(loaded?.ok){
          await applyVoicebank(loaded);
          try{localStorage.setItem('museline-voicebank-path',loaded.path||'');}catch{}
          render();
          return;
        }
      }catch{}
    }
  }
  const hasExplicitSinger=Boolean(explicitPath||vocalTrack.vocal?.singerId);
  const lang=String(vocalTrack.vocal?.language||'ja').toLowerCase();
  const preferHint=`${project.name||''} ${vocalTrack.name||''}`;
  const wantsTeto=!hasExplicitSinger&&/teto|テト|重音/i.test(preferHint);
  const cur=state.voicebank;
  const curLabel=`${cur?.name||''} ${cur?.path||''} ${cur?.character?.name||''}`;
  const wrongExtra=cur&&(cur.entries?.length||0)<80;
  const wrongLang=cur&&!wantsTeto&&!hasExplicitSinger&&(
    (lang.startsWith('zh')&&!/chn|chinese|zh|kumi|luo|中文/i.test(curLabel))||
    (lang.startsWith('ja')&&/chn|chinese|kumi|matteo/i.test(curLabel))
  );
  const wrongSinger=cur&&wantsTeto&&!/teto|テト|重音|tandoku|単独/i.test(curLabel);
  let cannotSingLyrics=false;
  if(cur){
    const sampleLyrics=[];
    for(const pat of (vocalTrack.patterns||[])){
      for(const n of (pat.notes||[])){
        const ly=String(n?.lyric||'').trim();
        if(ly)sampleLyrics.push(ly);
        if(sampleLyrics.length>=12)break;
      }
      if(sampleLyrics.length>=12)break;
    }
    if(sampleLyrics.length){
      const hits=sampleLyrics.filter(ly=>Boolean(cur.aliasFor(ly,lang))).length;
      if(hits*2<sampleLyrics.length)cannotSingLyrics=true;
    }
  }
  if(!cur||wrongExtra||wrongLang||wrongSinger||cannotSingLyrics){
    await autoPickVoicebank(lang,preferHint);
  }
}
async function restoreVoicebank(){
  let path='';try{path=localStorage.getItem('museline-voicebank-path')||'';}catch{}
  if(path&&bridge?.openVoicebank){
    try{const result=await bridge.openVoicebank(path);if(!result.ok)throw new Error(result.error);await applyVoicebank(result);render();return;}
    catch(error){state.voicebankStatus='error';state.voicebankError=error?.message||String(error);}
  }
  await ensureVoicebankForProject();
}
function soundfontLabel(){if(project.soundfont===false)return '采样音色：关';if(state.sf2Status==='loading')return '采样音色：载入中…';if(state.sf2Status==='error')return '采样音色：载入失败';if(state.sf2Status==='ready')return '采样音色：开';return '采样音色：未启用';}
const sampleBuffers=new Map();
async function ensureSampleBuffer(id,forWaveform=false){
  if(sampleBuffers.has(id))return sampleBuffers.get(id);
  try{
    if(!forWaveform&&audio.samplerBuffers?.has(id))return audio.samplerBuffers.get(id);
    const response=await fetch(`museline://sample/${encodeURIComponent(id)}`);
    if(!response.ok)throw new Error('读取失败');
    const ctx=sampleDecodeContext||(sampleDecodeContext=new OfflineAudioContext(1,1,44100));
    const decoded=await ctx.decodeAudioData(await response.arrayBuffer());
    const entry={buffer:decoded,duration:decoded.duration};
    sampleBuffers.set(id,entry);
    return entry;
  }catch{return null;}
}
let sampleDecodeContext=null;
function currentSampler(){const track=currentTrack();return track?.kind==='sampler'?track.sampler:null;}
function samplerFields(track){
  const sampler=track.sampler;
  const tab=state.samplerTab;
  return `<div class="field"><label>模式<span>${sampler.sampleId?'已载入':'未载入采样'}</span></label><select id="sampler-mode" aria-label="采样模式">${[['slice','切片'],['drum','鼓组'],['melodic','旋律采样']].map(([value,name])=>`<option value="${value}" ${sampler.mode===value?'selected':''}>${name}</option>`).join('')}</select></div>
  <button class="small-btn" id="open-samples">${icon('folder')}打开采样浏览器</button>
  ${sampler.sampleId?`<div class="sampler-tabs"><button class="${tab==='slices'?'active':''}" data-sampler-tab="slices">切片／鼓垫</button><button class="${tab==='pads'?'active':''}" data-sampler-tab="pads">参数</button></div>`:''}
  ${sampler.sampleId?samplerCanvasHtml(sampler):'<div class="vocal-hint">从上方“打开采样浏览器”选一个采样，或把文件拖进窗口（后续版本）。</div>'}
  ${sampler.sampleId&&tab==='slices'?samplerSliceControls(track):''}
  ${sampler.sampleId&&tab==='pads'?samplerParamControls(track):''}`;
}
function samplerCanvasHtml(sampler){
  return `<canvas id="sampler-wave" class="sampler-wave" width="640" height="92" aria-label="采样波形与切片"></canvas>
  <div class="vocal-hint" id="sampler-hint">单击波形加切片点，右键删除最近的切片点。${sampler.slices.length} 个切片。</div>`;
}
function samplerSliceControls(track){
  const sampler=track.sampler;
  return `<div class="field"><label>网格切片<span>每格</span></label><button class="small-btn" id="slice-grid">按网格切片</button><button class="small-btn" id="slice-auto" title="按能量上升沿自动检测">自动切片</button><button class="small-btn" id="slice-clear">清空</button></div>
  <div class="field"><label>基准音<span>切片→音符</span></label><input id="sampler-base" type="number" min="0" max="127" value="${sampler.baseNote??60}"></div>
  <div class="field"><label>整体调音<span>半音</span></label><input id="sampler-tune" type="number" min="-24" max="24" step="0.5" value="${sampler.tune||0}"></div>
  <div class="field"><label>切片数<span>${sampler.slices.length}</span></label><button class="small-btn" id="slice-preview">试听第一片</button></div>
  <div class="field"><label>生成 Pattern<span>可撤销</span></label><select id="arrange-mode"><option value="original">按原顺序</option><option value="shuffle">随机打乱</option><option value="rhythm">保留节奏换切片</option></select></div>
  <div class="field"><label>随机种子<span>固定结果</span></label><input id="arrange-seed" type="number" min="1" max="99999" value="1"><button class="small-btn" id="arrange-apply">生成</button></div>`;
}
function samplerParamControls(track){
  const sampler=track.sampler;
  if(sampler.mode==='drum'){
    const pads=sampler.pads||[];
    const cells=Array.from({length:16},(_,i)=>{
      const pad=pads[i];
      if(!pad)return `<button class="pad empty" disabled></button>`;
      return `<button class="pad ${pad.note===state.selectedPad?'active':''}" data-pad-note="${pad.note}" title="${esc(pad.name)} · 触发音 ${pad.note}">${pad.note}<small>${esc((pad.name||'').slice(0,8))}</small></button>`;
    }).join('');
    const pad=pads.find(item=>item.note===state.selectedPad);
    return `<div class="field"><label>鼓垫<span>4×4</span></label></div><div class="pad-grid">${cells}</div>
    ${pad?`<div class="field"><label>触发音<span>键位</span></label><input id="pad-note" type="number" min="0" max="127" value="${pad.note}"><label>调音<span>半音</span></label><input id="pad-tune" type="number" min="-24" max="24" step="0.5" value="${pad.tune||0}"></div>
    <div class="field"><label>音量<span>${Math.round((pad.volume??0.9)*100)}%</span></label><input id="pad-volume" type="range" min="0" max="100" value="${Math.round((pad.volume??0.9)*100)}"></div>
    <div class="field"><label>互斥组<span>开闭镲</span></label><select id="pad-choke"><option value="">无</option><option value="hat" ${pad.choke==='hat'?'selected':''}>踩镲组</option></select></div>
    <button class="small-btn" id="pad-audition">${icon('headphones')}试听这个鼓垫</button>`:'<div class="vocal-hint">点击鼓垫查看并调整参数。</div>'}`;
  }
  if(sampler.mode==='melodic'){
    return `<div class="field"><label>根音<span>按此键不移调</span></label><input id="sampler-root" type="number" min="0" max="127" value="${sampler.rootKey??60}"></div>
    <div class="field"><label>整体调音<span>半音</span></label><input id="sampler-tune" type="number" min="-24" max="24" step="0.5" value="${sampler.tune||0}"></div>
    <div class="vocal-hint">旋律模式下，音符按根音移调演奏整段采样。</div>`;
  }
  return `<div class="vocal-hint">切片模式：在“切片／鼓垫”里切片，再用钢窗音符触发。</div>`;
}
function drawSamplerCanvas(track){
  const canvas=$('sampler-wave');
  const sampler=track?.sampler;
  if(!canvas||!sampler)return;
  const ctx2d=canvas.getContext('2d');
  const width=canvas.width,height=canvas.height;
  ctx2d.clearRect(0,0,width,height);
  ctx2d.fillStyle='#14181a';ctx2d.fillRect(0,0,width,height);
  const entry=sampleBuffers.get(sampler.sampleId);
  if(!entry){ctx2d.fillStyle='#85918e';ctx2d.font='11px ui-monospace,Menlo';ctx2d.fillText('正在读取波形…',10,height/2);return;}
  const duration=entry.duration||1;
  const data=entry.buffer.getChannelData(0);
  const step=Math.max(1,Math.floor(data.length/width));
  ctx2d.strokeStyle=track.color||'#c8b26a';
  ctx2d.beginPath();
  for(let x=0;x<width;x++){
    let peak=0;
    const from=x*step;
    for(let i=0;i<step;i+=4){const value=data[from+i];if(value===undefined)break;const magnitude=Math.abs(value);if(magnitude>peak)peak=magnitude;}
    const h=peak*height*0.46;
    ctx2d.moveTo(x+0.5,height/2-h);
    ctx2d.lineTo(x+0.5,height/2+h);
  }
  ctx2d.stroke();
  ctx2d.strokeStyle='#f0b46a';
  for(const slice of sampler.slices||[]){
    const x=Math.round((slice.start/duration)*width)+0.5;
    ctx2d.beginPath();ctx2d.moveTo(x,0);ctx2d.lineTo(x,height);ctx2d.stroke();
  }
}
function sampleSecondsAt(clientX){
  const canvas=$('sampler-wave');
  const sampler=currentSampler();
  const entry=sampleBuffers.get(sampler?.sampleId);
  if(!canvas||!entry)return 0;
  const rect=canvas.getBoundingClientRect();
  return Math.max(0,Math.min(entry.duration,(clientX-rect.left)/rect.width*entry.duration));
}
function addSlicePoint(seconds){
  const sampler=currentSampler();
  if(!sampler)return;
  const entry=sampleBuffers.get(sampler.sampleId);
  if(!entry)return;
  const bounds=[0,...sampler.slices.map(slice=>slice.start),sampler.slices.at(-1)?.end??entry.duration].filter(value=>value<seconds).map(value=>value);
  const merged=[...sampler.slices.map(slice=>slice.start),...sampler.slices.map(slice=>slice.end),seconds];
  mutate('添加切片点',()=>{sampler.slices=normalizeSlices(merged,entry.duration);});
  requestAnimationFrame(()=>drawSamplerCanvas(currentTrack()));
}
function removeSliceNear(seconds){
  const sampler=currentSampler();
  if(!sampler||!sampler.slices.length)return;
  let best=-1,distance=Infinity;
  sampler.slices.forEach((slice,index)=>{const d=Math.min(Math.abs(slice.start-seconds),Math.abs(slice.end-seconds));if(d<distance){distance=d;best=index;}});
  if(best<0)return;
  mutate('删除切片',()=>{sampler.slices=sampler.slices.filter((_,index)=>index!==best);});
  requestAnimationFrame(()=>drawSamplerCanvas(currentTrack()));
}
async function applySampleToTrack(sampleId,{replace=true}={}){
  const track=currentTrack();
  if(!track)return;
  const entry=await ensureSampleBuffer(sampleId);
  mutate('载入采样',()=>{
    if(track.kind!=='sampler')return;
    track.sampler.sampleId=sampleId;
    if(replace&&entry){track.sampler.slices=normalizeSlices([0,0.25,0.5,0.75,entry.duration].filter(v=>v<=entry.duration),entry.duration);}
  });
  sampleBuffers.set(sampleId,entry||{buffer:null,duration:1});
  if(entry)state.sampleDuration=entry.duration;
  requestAnimationFrame(()=>drawSamplerCanvas(currentTrack()));
}
let auditionSource=null;
async function auditionSample(sampleId,{offset=0,end=null,rate=1,gain=.8}={}){
  const entry=await ensureSampleBuffer(sampleId);
  if(!entry?.buffer)return;
  const ctx=audio.context||await audio.ensure();
  try{auditionSource?.stop();}catch{}
  const source=ctx.createBufferSource();
  source.buffer=entry.buffer;
  source.playbackRate.value=rate;
  const gainNode=ctx.createGain();
  gainNode.gain.value=gain;
  source.connect(gainNode);gainNode.connect(ctx.destination);
  const length=Math.max(0.02,Math.min((end??entry.duration)-offset,entry.duration-offset));
  source.start(ctx.currentTime,offset,length);
  source.onended=()=>{try{source.disconnect();gainNode.disconnect();}catch{}};
  auditionSource=source;
}
async function refreshFonts(){
  if(!bridge?.listSoundFonts)return state.fonts;
  try{const result=await bridge.listSoundFonts();if(result.ok)state.fonts=result.fonts||[];}catch{}
  return state.fonts;
}
async function ensureLibrary(libraryId){
  if(state.banks.has(libraryId))return state.banks.get(libraryId);
  const response=await fetch(`museline://font/${encodeURIComponent(libraryId)}`);
  if(!response.ok)throw new Error('这个音色库文件已不可用。');
  const bytes=new Uint8Array(await response.arrayBuffer());
  const {parseSoundFont}=await import('./sf2/parse.mjs');
  const {SoundFontBank}=await import('./sf2/player.mjs');
  const bank=new SoundFontBank(parseSoundFont(bytes),{toneMode:project.soundfontTone||'faithful'});
  state.banks.set(libraryId,bank);
  audio.setSoundFonts(state.banks);
  return bank;
}
async function importSfzInstrument(){
  if(!bridge?.importSfz){toast('导入 SFZ 需要在桌面应用内进行。');return;}
  try{
    const result=await bridge.importSfz();
    if(!result.ok)throw new Error(result.error);
    if(result.canceled)return;
    let trackId=null;
    mutate('导入 SFZ 乐器',()=>{
      const track=createSamplerTrack(result.name.replace(/\.sfz$/i,''),{mode:'drum',sampleId:'',pads:result.pads,baseNote:36});
      project.tracks.push(track);
      trackId=track.id;
      chooseClip(track.id,track.clips[0]?.id||null);
    });
    if(trackId)chooseClip(trackId,project.tracks.find(t=>t.id===trackId)?.clips[0]?.id||null);
    toast(`已导入 ${result.name} · ${result.pads.length} 个音区`);
    render();
  }catch(error){errorMessage(error);}
}
async function importSoundFont(){
  if(!bridge?.importSoundFont){toast('导入音色库需要在桌面应用内进行。');return;}
  try{
    const result=await bridge.importSoundFont();
    if(!result.ok)throw new Error(result.error);
    if(result.canceled)return;
    await refreshFonts();
    toast(`已导入 ${result.font.name}${result.font.playable?'':'（SFZ 目前只能登记，引擎还不能播放）'}`);
    render();
  }catch(error){errorMessage(error);}
}
async function showSampleBrowser(){
  if(!bridge?.sampleFolders){toast('采样浏览器需要在桌面应用内使用。');return;}
  const folderResult=await bridge.sampleFolders();
  state.sampleBrowser.folders=folderResult.folders||[];
  state.sampleBrowser.folderId=state.sampleBrowser.folderId||state.sampleBrowser.folders[0]?.id||null;
  const dialog=openModal('采样浏览器',`<div class="sample-browser">
    <div class="sample-folders" id="sample-folders"></div>
    <div class="sample-toolbar"><input id="sample-search" class="instrument-search" placeholder="搜索采样文件名…" value="${esc(state.sampleBrowser.query)}" spellcheck="false"><button class="small-btn" id="sample-add-folder">${icon('plus')}添加文件夹</button></div>
    <div class="sample-list" id="sample-list"><div class="vocal-hint">正在扫描…</div></div>
    <div class="vocal-hint" id="sample-status">只索引你选择的文件夹，不会移动或改写原文件。</div>
  </div>`,'');
  const paintFolders=()=>{
    const box=$('sample-folders');
    box.innerHTML=state.sampleBrowser.folders.length?state.sampleBrowser.folders.map(folder=>`<button class="sample-folder ${folder.id===state.sampleBrowser.folderId?'active':''}" data-folder="${esc(folder.id)}">${esc(folder.name)}<small>${folder.count||0}</small></button>`).join(''):'<div class="vocal-hint">还没有采样文件夹，点右侧“添加文件夹”。</div>';
    box.querySelectorAll('[data-folder]').forEach(button=>button.onclick=async()=>{state.sampleBrowser.folderId=button.dataset.folder;state.sampleBrowser.query='';$('sample-search').value='';paintFolders();await loadSamples();});
  };
  const loadSamples=async()=>{
    const result=await bridge.listSamples({folderId:state.sampleBrowser.folderId,query:state.sampleBrowser.query});
    if(!result.ok){$('sample-list').innerHTML=`<div class="vocal-hint">${esc(result.error)}</div>`;return;}
    state.sampleBrowser.files=result.files||[];
    const isDrum=currentSampler()?.mode==='drum';
    $('sample-list').innerHTML=state.sampleBrowser.files.length?state.sampleBrowser.files.map(file=>`<div class="sample-row" data-sample="${esc(file.id)}">
      <div class="sample-name"><b>${esc(file.name)}</b><small>${esc(file.relative)}</small></div>
      <span class="sample-size">${(file.bytes/1048576).toFixed(1)}MB</span>
      <button class="small-btn" data-audition-sample="${esc(file.id)}">${icon('headphones')}</button>
      <button class="small-btn" data-use-sample="${esc(file.id)}">用作本轨</button>
      ${isDrum?`<button class="small-btn" data-add-pad="${esc(file.id)}">加入鼓垫</button>`:''}
    </div>`).join(''):'<div class="vocal-hint">这个文件夹里没有可用的音频文件。</div>';
    $('sample-status').textContent=result.truncated?'文件夹较大，只索引了前 5000 个文件。':'只索引你选择的文件夹，不会移动或改写原文件。';
    bindRows();
  };
  const bindRows=()=>{
    document.querySelectorAll('[data-audition-sample]').forEach(button=>button.onclick=()=>auditionSample(button.dataset.auditionSample));
    document.querySelectorAll('[data-use-sample]').forEach(button=>button.onclick=async()=>{await applySampleToTrack(button.dataset.useSample);dialog.close();});
    document.querySelectorAll('[data-add-pad]').forEach(button=>button.onclick=async()=>{await addPadFromSample(button.dataset.addPad);});
  };
  $('sample-search').oninput=e=>{state.sampleBrowser.query=e.target.value;clearTimeout(state.sampleSearchTimer);state.sampleSearchTimer=setTimeout(loadSamples,220);};
  $('sample-add-folder').onclick=async()=>{const result=await bridge.addSampleFolder();if(!result.ok){toast(result.error);return;}if(result.canceled)return;const folders=await bridge.sampleFolders();state.sampleBrowser.folders=folders.folders||[];state.sampleBrowser.folderId=result.folder.id;paintFolders();await loadSamples();};
  paintFolders();
  await loadSamples();
}
async function addPadFromSample(sampleId){
  const sampler=currentSampler();
  if(!sampler){toast('先选中一个采样乐器轨道。');return;}
  const file=state.sampleBrowser.files.find(item=>item.id===sampleId);
  await ensureSampleBuffer(sampleId);
  mutate('加入鼓垫',()=>{
    const used=new Set((sampler.pads||[]).map(pad=>pad.note));
    let note=36;
    while(used.has(note)&&note<127)note++;
    sampler.pads=[...(sampler.pads||[]),{id:uid(),sampleId,name:file?.name||'采样',note,kind:classifyDrumName(file?.name||''),tune:0,volume:.9,pan:0,start:0,end:0,fadeIn:.003,fadeOut:.01,choke:null}];
  });
  toast('已加入鼓垫 · 触发音 '+((sampler.pads||[]).at(-1)?.note??36));
}
function selectionNotes(){
  const pattern=currentPattern();
  const selected=pattern.notes.filter(note=>state.notes.has(note.id));
  return {pattern,notes:selected.length?selected:pattern.notes,whole:!selected.length};
}
function replaceSelection(notes,label,mapper){
  const {pattern,notes:target}=selectionNotes();
  const ids=new Set(target.map(note=>note.id));
  mutate(label,()=>{
    const updated=mapper(target);
    const byId=new Map(updated.map(note=>[note.id,note]));
    pattern.notes=pattern.notes.map(note=>byId.get(note.id)||note);
    if(updated.length>target.length){
      // 新增（和弦、琶音）直接追加；旧的被替换掉
      const keep=pattern.notes.filter(note=>!ids.has(note.id));
      pattern.notes=[...keep,...updated.filter(note=>!ids.has(note.id))];
    }
  });
}
function convertSelectionToScale(){
  const {pattern,notes,whole}=selectionNotes();
  if(!notes.length){toast('没有可转换的音符。');return;}
  mutate('转到音阶',()=>{
    for(const note of pattern.notes){
      if(whole||state.notes.has(note.id))note.pitch=nearestScalePitch(note.pitch,project.root,project.scale);
    }
  });
  toast(`已把 ${whole?'整个 Pattern':notes.length+' 个音符'} 移到音阶内（可撤销）`);
}
function applyTool(name){
  const {notes,whole}=selectionNotes();
  if(!notes.length){toast('当前 Pattern 没有音符。');return;}
  const pattern=currentPattern();
  const scope=whole?'整个 Pattern':notes.length+' 个音符';
  switch(name){
    case 'legato': replaceSelection(notes,'连奏',target=>legato(target,pattern.length));break;
    case 'staccato': replaceSelection(notes,'断奏',target=>scaleLength(target,.5));break;
    case 'longer': replaceSelection(notes,'延长时值',target=>scaleLength(target,1.5));break;
    case 'quantize': replaceSelection(notes,`量化（${Math.round(state.quantStrength*100)}%）`,target=>quantizeNotes(target,state.grid||.25,state.quantStrength));break;
    case 'up': replaceSelection(notes,'升高半音',target=>transpose(target,1));break;
    case 'down': replaceSelection(notes,'降低半音',target=>transpose(target,-1));break;
    case 'oct+': replaceSelection(notes,'升高八度',target=>transpose(target,12));break;
    case 'oct-': replaceSelection(notes,'降低八度',target=>transpose(target,-12));break;
    case 'to-scale': convertSelectionToScale();return;
    case 'chord': {
      const quality=$('chord-quality')?.value||'major';
      const roots=notes.filter((note,index)=>index===0||!notes.slice(0,index).some(other=>Math.abs(other.start-note.start)<1e-6));
      mutate('生成和弦',()=>{
        for(const root of roots){
          const template={start:root.start,duration:root.duration,velocity:root.velocity,id:root.id};
          const chord=chordNotes(root.pitch,quality,template);
          pattern.notes=pattern.notes.filter(note=>note.id!==root.id);
          pattern.notes.push(...chord.map(note=>({...note,id:uid()})));
        }
      });
      toast(`已按${CHORD_QUALITIES[quality].name}生成和弦`);
      return;
    }
    case 'arp': replaceSelection(notes,'琶音',target=>arpeggiate(target,{grid:.25}));break;
    case 'strum-down': replaceSelection(notes,'吉他下扫',target=>strumNotes(target,{direction:'down',spread:.045,velocityDecay:.07,patternLength:pattern.length}));break;
    case 'strum-up': replaceSelection(notes,'吉他上扫',target=>strumNotes(target,{direction:'up',spread:.04,velocityDecay:.06,patternLength:pattern.length}));break;
    case 'repeat': {
      const copies=duplicate(notes,{offset:4,times:1,patternLength:pattern.length});
      if(!copies.length){toast('下一小节放不下这次重复。');return;}
      mutate('重复选区',()=>{pattern.notes.push(...copies.map(note=>({...note,id:uid()})));});
      toast(`已重复 ${copies.length} 个音符到下一小节`);
      return;
    }
    case 'vel+': replaceSelection(notes,'提高力度',target=>scaleVelocity(target,1.1));break;
    case 'vel-': replaceSelection(notes,'降低力度',target=>scaleVelocity(target,.9));break;
    case 'human': replaceSelection(notes,'人性化',target=>humanize(target,{seed:42,timing:.015,velocity:.04}));break;
    default: return;
  }
  toast(`已应用：${scope}`);
}
function compCurvePoint(inputDb, threshold, ratio, knee = 6) {
  const over = inputDb - threshold;
  let reduction = 0;
  if (knee > 0 && Math.abs(over) < knee / 2) {
    const shifted = over + knee / 2;
    reduction = (1 - 1 / ratio) * (shifted * shifted) / (2 * knee);
  } else if (over >= knee / 2) {
    reduction = (1 - 1 / ratio) * over;
  }
  return inputDb - reduction;
}
function readParameter(id,fallback){const v=Number($(id)?.value);return Number.isFinite(v)?v:fallback;}
function openCompEditor(trackId){
  const track=project.tracks.find(item=>item.id===trackId)||currentTrack();
  if(!track)return;
  const mix=normalizeMix(track.mix);
  const scOptions=`<option value="">关闭（本轨自检波）</option>`+project.tracks.filter(t=>t.id!==track.id).map(t=>`<option value="${esc(t.id)}" ${mix.sidechainSourceId===t.id?'selected':''}>${esc(t.name)}</option>`).join('');
  const dialog=openAudioModal('压缩器 · '+track.name,`<div class="comp-editor">
    <canvas id="comp-curve" class="comp-curve" width="420" height="220"></canvas>
    <div class="comp-meters"><span>增益衰减</span><div class="gr-bar"><i id="gr-fill"></i></div><b id="gr-value">0.0 dB</b></div>
    <div class="comp-fields">
      <label>阈值<input id="comp-threshold" type="number" min="-60" max="0" step="0.5" value="${mix.compThreshold}"></label>
      <label>比率<input id="comp-ratio" type="number" min="1" max="20" step="0.1" value="${mix.compRatio}"></label>
      <label>启动<input id="comp-attack" type="number" min="0.001" max="0.5" step="0.001" value="${mix.compAttack}"></label>
      <label>释放<input id="comp-release" type="number" min="0.01" max="2" step="0.01" value="${mix.compRelease}"></label>
      <label>拐点<input id="comp-knee" type="number" min="0" max="24" step="0.5" value="${mix.compKnee}"></label>
      <label>补偿<input id="comp-makeup" type="number" min="-12" max="24" step="0.5" value="${mix.compMakeup}"></label>
      <label>干湿<input id="comp-mix" type="number" min="0" max="1" step="0.05" value="${mix.compMix}"></label>
      <label title="真实音频总线侧链：选底鼓/鼓组轨即可自动闪避贝斯或铺底">侧链触发轨<select id="comp-sidechain-src">${scOptions}</select></label>
      <label>侧链灵敏度<input id="comp-sidechain-gain" type="number" min="0.25" max="4" step="0.05" value="${mix.sidechainGain??1}"></label>
    </div>
    <div class="eq-hint">补偿增益是手动的：开启后整体会变响，不会偷偷自动加。</div>
  </div>`,'');
  const canvasElement=$('comp-curve');
  const paint=()=>{
    const canvas=$('comp-curve');
    if(!canvas)return;
    const ctx2d=canvas.getContext('2d');
    const width=canvas.width,height=canvas.height;
    const threshold=Number($('comp-threshold')?.value??mix.compThreshold);
    const ratio=Number($('comp-ratio')?.value??mix.compRatio);
    const knee=Number($('comp-knee')?.value??mix.compKnee);
    ctx2d.clearRect(0,0,width,height);
    ctx2d.fillStyle='#14181a';ctx2d.fillRect(0,0,width,height);
    const mapX=db=>((db+60)/60)*(width-30)+30;
    const mapY=db=>height-10-((db+60)/60)*(height-20);
    ctx2d.strokeStyle='#262c2e';
    for(let db=-60;db<=0;db+=12){ctx2d.beginPath();ctx2d.moveTo(mapX(db),10);ctx2d.lineTo(mapX(db),height-10);ctx2d.stroke();}
    ctx2d.strokeStyle='#3b4242';ctx2d.beginPath();ctx2d.moveTo(mapX(-60),mapY(-60));ctx2d.lineTo(mapX(0),mapY(0));ctx2d.stroke();
    ctx2d.strokeStyle='#c1d9a3';ctx2d.lineWidth=1.6;ctx2d.beginPath();
    for(let db=-60;db<=0;db+=0.5){
      const out=compCurvePoint(db,threshold,ratio,knee);
      const x=mapX(db),y=mapY(out);
      if(db===-60)ctx2d.moveTo(x,y);else ctx2d.lineTo(x,y);
    }
    ctx2d.stroke();
    ctx2d.fillStyle='#5c6763';ctx2d.font='9px ui-monospace,Menlo';
    ctx2d.fillText('输入 →',width-48,height-2);
    ctx2d.fillText('输出',4,14);
  };
  const commit=(label)=>{mutate(label,()=>{track.mix={...normalizeMix(track.mix),compThreshold:clamp(readParameter('comp-threshold',-18),-60,0),compRatio:clamp(readParameter('comp-ratio',2.5),1,20),compAttack:clamp(readParameter('comp-attack',0.008),0.001,0.5),compRelease:clamp(readParameter('comp-release',0.18),0.01,2),compKnee:clamp(readParameter('comp-knee',6),0,24),compMakeup:clamp(readParameter('comp-makeup',0),-12,24),compMix:clamp(readParameter('comp-mix',1),0,1),sidechainSourceId:String($('comp-sidechain-src')?.value||''),sidechainGain:clamp(Number($('comp-sidechain-gain')?.value)||1,0.25,4)};});paint();};
  ['comp-threshold','comp-ratio','comp-attack','comp-release','comp-knee','comp-makeup','comp-mix','comp-sidechain-src','comp-sidechain-gain'].forEach(id=>{const input=$(id);if(input)input.onchange=()=>commit('调整压缩器与侧链');if(input&&input.tagName==='INPUT')input.oninput=paint;});
  paint();
  const timer=setInterval(()=>{
    if(!dialog.open||!canvasElement||!document.body.contains(canvasElement)){clearInterval(timer);return;}
    if(!audio.running)return;
    const reduction=Math.abs(audio.compressorReduction()[track.id]||0);
    const fill=$('gr-fill');const label=$('gr-value');
    if(fill)fill.style.height=Math.min(100,reduction*4)+'%';
    if(label)label.textContent='-'+reduction.toFixed(1)+' dB';
  },120);
}
function openReverbEditor(){
  const track=currentTrack();
  const category=categoryOf(instrumentForLegacy(track?.instrument||'keys'))?.id||'keys';
  const recommended=(REVERB_MODELS.find(model=>model.best.includes({keys:'键盘',guitar:'吉他',bass:'贝斯',strings:'弦乐',winds:'木管',synth:'合成',drums:'鼓组'}[category]))||REVERB_MODELS[0]).id;
  if(!project.reverb){
    const {plateModel,...legacy}=reverbModelParams('plate','medium');
    project.reverb=legacy;
  }
  const reverb=normalizeReverb(project.reverb);
  const value=key=>reverb[key];
  const rows=[
    ['seconds','时间',0.2,6,0.05,v=>`${(+v).toFixed(2)} s`],
    ['decay','衰减',0.5,8,0.1,v=>`${(+v).toFixed(1)}`],
    ['damping','阻尼',0,1,0.01,v=>`${Math.round(v*100)}%`],
    ['predelay','预延迟',0,0.12,0.002,v=>`${Math.round(v*1000)} ms`],
    ['width','立体声',0,1,0.01,v=>`${Math.round(v*100)}%`],
    ['level','返回',0,1.5,0.01,v=>`${Math.round(v*100)}%`]
  ];
  const dialog=openAudioModal('混响 · 总线单块',`<div class="reverb-editor">
    <div class="reverb-models">${REVERB_MODELS.map(model=>`<button class="reverb-pedal ${model.id===reverb.model?'active':''}" data-reverb-model="${model.id}" title="${model.en} · 适合${model.best}"><b>${model.name}</b><small>${model.en}</small>${model.id===recommended?'<i class="reverb-rec" title="适合当前乐器">推荐</i>':''}</button>`).join('')}</div>
    <div class="reverb-sizes"><span>尺寸</span>${REVERB_SIZES.map(size=>`<button class="reverb-size ${size.id===reverb.size?'active':''}" data-reverb-size="${size.id}">${size.name}</button>`).join('')}<span class="reverb-best">${esc(REVERB_MODELS.find(model=>model.id===reverb.model)?.best||'')}</span></div>
    <div class="reverb-slot">
      <div class="reverb-slot-head"><span>${esc(REVERB_MODELS.find(model=>model.id===reverb.model)?.name||'混响')}</span><b id="reverb-title">${esc(REVERB_MODELS.find(model=>model.id===reverb.model)?.en||'')}</b><small class="reverb-method">${reverb.plateModel==='fdn'?'延迟网络':reverb.reflectionModel==='image'?'几何反射＋卷积':['spring','chamber'].includes(reverb.model)?'算法':'卷积'}</small><i class="reverb-led"></i></div>
      <div class="reverb-rows">${rows.map(([key,label,min,max,step,format])=>`<label class="reverb-row"><span>${label}</span><input type="range" data-reverb="${key}" min="${min}" max="${max}" step="${step}" value="${value(key)}" aria-label="${label}"><output data-reverb-out="${key}">${format(value(key))}</output></label>`).join('')}</div>
    </div>
    <div class="eq-hint">发送量在混音台每轨调；改动在下一次播放或导出时生效（不在播放中重建混响，避免爆音）。</div>
  </div>`,'');
  const read=key=>Number(document.querySelector(`[data-reverb="${key}"]`)?.value);
  const paint=()=>{
    for(const [key,,min,max,,format] of rows){
      const out=document.querySelector(`[data-reverb-out="${key}"]`);
      if(out)out.textContent=format(clamp(read(key),min,max));
    }
  };
  const apply=()=>{
    mutate('调整混响',()=>{
      const next={...normalizeReverb(project.reverb)};
      for(const [key,,min,max] of rows)next[key]=clamp(read(key),min,max);
      project.reverb=next;
    });
  };
  document.querySelectorAll('[data-reverb]').forEach(input=>{input.oninput=paint;input.onchange=apply;});
  document.querySelectorAll('[data-reverb-model]').forEach(button=>{
    button.onclick=()=>{
      const next=reverbModelParams(button.dataset.reverbModel,normalizeReverb(project.reverb).size||'medium');
      mutate('切换混响型号',()=>{project.reverb=next;});
      dialog.close();
      openReverbEditor();
    };
  });
  document.querySelectorAll('[data-reverb-size]').forEach(button=>{
    button.onclick=()=>{
      const current=normalizeReverb(project.reverb);
      const next=reverbModelParams(current.model||'plate',button.dataset.reverbSize);
      if(!current.reflectionModel)delete next.reflectionModel;
      if(!current.plateModel)delete next.plateModel;
      mutate('调整混响尺寸',()=>{project.reverb={...current,...next};});
      dialog.close();
      openReverbEditor();
    };
  });
  paint();
}
let eqDrag=null;
function eqBands(track){return normalizeBands(track.mix?.eq||[]);}
function openEqEditor(trackId){
  const track=project.tracks.find(item=>item.id===trackId)||currentTrack();
  if(!track)return;
  const dialog=openAudioModal('参数均衡器 · '+track.name,`<div class="eq-editor">
    <div class="eq-stage"><canvas id="eq-canvas" class="eq-canvas"></canvas></div>
    <div class="eq-toolbar">
      <button class="small-btn" id="eq-back-pedals" title="返回音色链工作台">${icon('pedal')} 返回音色链</button>
      <label class="eq-bypass"><input type="checkbox" id="eq-bypass" ${track.mix?.bypassEq?'checked':''}> 旁路</label>
      <select id="eq-preset">${Object.entries(EQ_PRESETS).map(([key,value])=>`<option value="${key}">${value.name}</option>`).join('')}</select>
      <button class="small-btn" id="eq-add">＋ 添加频段</button>
      <span class="eq-hint">拖动节点调频点与增益 · 节点上滚轮调 Q · 单击空白新增 · 双击删除</span>
    </div>
    <div class="eq-bands" id="eq-bands"></div>
  </div>`,'');
  let bands=eqBands(track);
  let activeIndex=-1, hoverIndex=-1, dragBefore=null, rafId=0;
  const PAD_Y=14;
  const formatFreq=f=>f>=1000?`${(f/1000).toFixed(f>=10000?1:2)} kHz`:`${Math.round(f)} Hz`;
  const gainToY=(db,h)=>h/2-(db/24)*(h/2-PAD_Y);
  const yToGain=(py,h)=>clamp(((h/2-py)/(h/2-PAD_Y))*24,-24,24);

  // 静态网格离屏缓存：只在尺寸变化时重画，拖拽期间零文本/网格重绘开销
  const gridCache=document.createElement('canvas');
  let cacheW=0, cacheH=0, cacheDpr=0;
  const ensureGridCache=(w,h,dpr)=>{
    if(cacheW===w&&cacheH===h&&cacheDpr===dpr)return;
    cacheW=w;cacheH=h;cacheDpr=dpr;
    gridCache.width=Math.round(w*dpr);gridCache.height=Math.round(h*dpr);
    const g=gridCache.getContext('2d');
    g.setTransform(dpr,0,0,dpr,0,0);
    g.fillStyle='#111316';g.fillRect(0,0,w,h);
    g.font='500 10px "SF Mono","Cascadia Mono",Consolas,Menlo,monospace';
    for(const freq of [30,50,100,200,500,1000,2000,5000,10000,20000]){
      const x=Math.round(frequencyToX(freq)*w)+.5;
      g.strokeStyle=freq===1000?'rgba(255,255,255,0.11)':'rgba(255,255,255,0.055)';
      g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();
      g.fillStyle='#6c7686';
      g.fillText(freq>=1000?`${freq/1000}k`:String(freq),x+3,h-5);
    }
    for(const db of [-24,-12,-6,0,6,12,24]){
      const y=Math.round(gainToY(db,h))+.5;
      g.strokeStyle=db===0?'rgba(255,255,255,0.16)':'rgba(255,255,255,0.055)';
      g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();
      if(db%12===0){g.fillStyle='#6c7686';g.fillText(`${db>0?'+':''}${db}`,5,y-3);}
    }
  };

  const syncLiveAudio=()=>{
    track.mix={...normalizeMix(track.mix),eq:bands.map(b=>({...b}))};
    audio.updateTrackLive(track);
  };
  const write=(label)=>{mutate(label,()=>{track.mix={...normalizeMix(track.mix),eq:bands.map(band=>({...band}))};});renderBands();};

  const paintNow=()=>{
    rafId=0;
    const canvas=$('eq-canvas');
    if(!canvas)return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const width=Math.max(360,Math.round(canvas.clientWidth||620));
    const height=Math.max(190,Math.round(canvas.clientHeight||240));
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    }
    ensureGridCache(width,height,dpr);
    const ctx2d=canvas.getContext('2d');
    ctx2d.setTransform(dpr,0,0,dpr,0,0);
    ctx2d.drawImage(gridCache,0,0,width,height);

    // 实时频谱（播放时渲染，拖拽期间复用轻量路径）
    if(audio.running){
      const spectrum=audio.spectrum(track.id,128);
      if(spectrum){
        ctx2d.beginPath();
        ctx2d.moveTo(0,height);
        const step=width/(spectrum.length-1);
        for(let i=0;i<spectrum.length;i++)ctx2d.lineTo(i*step,height-spectrum[i]*height*0.78);
        ctx2d.lineTo(width,height);
        ctx2d.closePath();
        ctx2d.fillStyle='rgba(108, 166, 234, 0.13)';
        ctx2d.fill();
      }
    }

    const zeroY=gainToY(0,height);
    const focusIdx=eqDrag?eqDrag.index:(hoverIndex>=0?hoverIndex:activeIndex);

    // 单段高亮阴影（FabFilter Pro-Q 风格）
    if(focusIdx>=0&&bands[focusIdx]?.enabled){
      const bPts=bandCurvePoints(bands[focusIdx],{points:140});
      ctx2d.beginPath();
      ctx2d.moveTo(0,zeroY);
      for(let i=0;i<bPts.length;i++)ctx2d.lineTo(bPts[i].x*width,gainToY(bPts[i].db,height));
      ctx2d.lineTo(width,zeroY);
      ctx2d.closePath();
      ctx2d.fillStyle='rgba(229, 169, 82, 0.16)';
      ctx2d.fill();
    }

    // 合成频响曲线 + 半透明填充
    const points=curvePoints(bands,{points:200});
    ctx2d.beginPath();
    for(let i=0;i<points.length;i++){
      const px=points[i].x*width, py=gainToY(points[i].db,height);
      if(i===0)ctx2d.moveTo(px,py);else ctx2d.lineTo(px,py);
    }
    ctx2d.save();
    ctx2d.lineTo(width,zeroY);ctx2d.lineTo(0,zeroY);ctx2d.closePath();
    ctx2d.fillStyle='rgba(229, 169, 82, 0.08)';
    ctx2d.fill();
    ctx2d.restore();

    ctx2d.beginPath();
    for(let i=0;i<points.length;i++){
      const px=points[i].x*width, py=gainToY(points[i].db,height);
      if(i===0)ctx2d.moveTo(px,py);else ctx2d.lineTo(px,py);
    }
    ctx2d.strokeStyle=track.mix?.bypassEq?'#6c7686':'#e5a952';
    ctx2d.lineWidth=2.2;
    ctx2d.lineJoin='round';
    ctx2d.lineCap='round';
    ctx2d.stroke();

    // 圆形编号手柄
    for(let idx=0;idx<bands.length;idx++){
      const band=bands[idx];
      const cx=frequencyToX(band.freq)*width;
      const cy=gainToY(EQ_TYPES[band.type]?.hasGain?band.gain:0,height);
      const isFocus=idx===focusIdx;
      if(isFocus){
        ctx2d.beginPath();ctx2d.arc(cx,cy,13,0,Math.PI*2);
        ctx2d.fillStyle='rgba(229, 169, 82, 0.22)';ctx2d.fill();
      }
      ctx2d.beginPath();ctx2d.arc(cx,cy,isFocus?9:7.5,0,Math.PI*2);
      ctx2d.fillStyle=band.enabled?(isFocus?'#f2c174':'#e5a952'):'#4b5360';
      ctx2d.fill();
      ctx2d.strokeStyle='#111316';ctx2d.lineWidth=1.6;ctx2d.stroke();
      ctx2d.fillStyle='#14110c';
      ctx2d.font='700 9.5px "SF Mono","Cascadia Mono",Consolas,Menlo,monospace';
      ctx2d.textAlign='center';ctx2d.textBaseline='middle';
      ctx2d.fillText(String(idx+1),cx,cy+.5);
    }
    ctx2d.textAlign='left';ctx2d.textBaseline='alphabetic';

    // 浮动参数读数 HUD（拖拽或悬停节点时显示）
    if(focusIdx>=0&&bands[focusIdx]){
      const b=bands[focusIdx];
      const cx=frequencyToX(b.freq)*width;
      const cy=gainToY(EQ_TYPES[b.type]?.hasGain?b.gain:0,height);
      const gainStr=EQ_TYPES[b.type]?.hasGain?` · ${b.gain>=0?'+':''}${b.gain.toFixed(1)} dB`:'';
      const hud=`#${focusIdx+1} ${EQ_TYPES[b.type]?.name||b.type} · ${formatFreq(b.freq)}${gainStr} · Q ${b.q.toFixed(2)}`;
      ctx2d.font='500 11px "SF Mono","Cascadia Mono",Consolas,Menlo,monospace';
      const tw=ctx2d.measureText(hud).width+16;
      const bx=clamp(cx-tw/2,8,width-tw-8);
      const by=cy>42?cy-34:cy+18;
      ctx2d.fillStyle='rgba(22, 24, 28, 0.92)';
      ctx2d.strokeStyle='rgba(229, 169, 82, 0.45)';
      ctx2d.lineWidth=1;
      ctx2d.beginPath();ctx2d.roundRect(bx,by,tw,22,5);ctx2d.fill();ctx2d.stroke();
      ctx2d.fillStyle='#eceff4';
      ctx2d.fillText(hud,bx+8,by+14.5);
    }
  };
  const schedulePaint=()=>{if(!rafId)rafId=requestAnimationFrame(paintNow);};

  const syncBandRowInputs=(idx)=>{
    const row=$('eq-bands')?.querySelector(`[data-band="${idx}"]`);
    const b=bands[idx];
    if(!row||!b)return;
    const fEl=row.querySelector(`[data-eq-freq="${idx}"]`);
    const gEl=row.querySelector(`[data-eq-gain="${idx}"]`);
    const qEl=row.querySelector(`[data-eq-q="${idx}"]`);
    if(fEl)fEl.value=String(Math.round(b.freq));
    if(gEl)gEl.value=b.gain.toFixed(1);
    if(qEl)qEl.value=b.q.toFixed(2);
  };

  const renderBands=()=>{
    const box=$('eq-bands');
    if(!box)return;
    box.innerHTML=bands.length?bands.map((band,index)=>`<div class="eq-band ${band.enabled?'':'off'} ${index===activeIndex?'active':''}" data-band="${index}">
      <span class="eq-idx">${index+1}</span>
      <input type="checkbox" data-eq-enable="${index}" ${band.enabled?'checked':''} aria-label="启用频段">
      <select data-eq-type="${index}">${Object.entries(EQ_TYPES).map(([key,value])=>`<option value="${key}" ${band.type===key?'selected':''}>${value.name}</option>`).join('')}</select>
      <label>频率<input type="number" data-eq-freq="${index}" min="20" max="20000" step="10" value="${Math.round(band.freq)}"></label>
      <label>增益<input type="number" data-eq-gain="${index}" min="-24" max="24" step="0.5" value="${Number(band.gain).toFixed(1)}" ${EQ_TYPES[band.type].hasGain?'':'disabled'}></label>
      <label>Q<input type="number" data-eq-q="${index}" min="0.1" max="18" step="0.1" value="${Number(band.q).toFixed(2)}"></label>
      <button class="small-btn" data-eq-remove="${index}" aria-label="删除频段">×</button>
    </div>`).join(''):'<div class="vocal-hint">还没有频段。点“添加频段”或在曲线上单击空白处直接创建。</div>';
    box.querySelectorAll('[data-eq-enable]').forEach(input=>input.onchange=()=>{bands[Number(input.dataset.eqEnable)].enabled=input.checked;write('启用/停用频段');});
    box.querySelectorAll('[data-eq-type]').forEach(select=>select.onchange=()=>{bands[Number(select.dataset.eqType)].type=select.value;write('修改频段类型');});
    box.querySelectorAll('[data-eq-freq]').forEach(input=>input.onchange=()=>{bands[Number(input.dataset.eqFreq)].freq=Math.max(20,Math.min(20000,Number(input.value)||1000));write('修改频段频率');});
    box.querySelectorAll('[data-eq-gain]').forEach(input=>input.onchange=()=>{bands[Number(input.dataset.eqGain)].gain=Math.max(-24,Math.min(24,Number(input.value)||0));write('修改频段增益');});
    box.querySelectorAll('[data-eq-q]').forEach(input=>input.onchange=()=>{bands[Number(input.dataset.eqQ)].q=Math.max(0.1,Math.min(18,Number(input.value)||1));write('修改频段 Q');});
    box.querySelectorAll('[data-eq-remove]').forEach(button=>button.onclick=()=>{bands=bands.filter((_,index)=>index!==Number(button.dataset.eqRemove));activeIndex=-1;write('删除频段');});
    schedulePaint();
  };
  $('eq-back-pedals').onclick=()=>{dialog.close();openPedals();};
  $('eq-bypass').onchange=e=>{mutate('切换 EQ 旁路',()=>{track.mix={...normalizeMix(track.mix),bypassEq:e.target.checked};});schedulePaint();};
  $('eq-add').onclick=()=>{if(bands.length>=EQ_MAX_BANDS){toast('最多 8 个频段。');return;}bands=[...bands,makeBand('bell',1000,0,1)];activeIndex=bands.length-1;write('添加 EQ 频段');};
  $('eq-preset').onchange=e=>{bands=presetBands(e.target.value);activeIndex=-1;write('应用 EQ 预设');};

  const canvas=$('eq-canvas');
  const hitBand=(event)=>{
    const rect=canvas.getBoundingClientRect();
    const px=event.clientX-rect.left, py=event.clientY-rect.top;
    let best=-1, bestDist=Infinity;
    bands.forEach((band,index)=>{
      const bx=frequencyToX(band.freq)*rect.width;
      const by=gainToY(EQ_TYPES[band.type]?.hasGain?band.gain:0,rect.height);
      const d=Math.hypot(bx-px,by-py);
      if(d<bestDist){bestDist=d;best=index;}
    });
    return {index:bestDist<=22?best:-1,px,py,rect};
  };
  canvas.addEventListener('pointerdown',event=>{
    const hit=hitBand(event);
    if(hit.index>=0){
      eqDrag={index:hit.index};activeIndex=hit.index;dragBefore=clone(project);
      canvas.setPointerCapture(event.pointerId);
      schedulePaint();
      return;
    }
    if(bands.length>=EQ_MAX_BANDS){toast('最多 8 个频段。');return;}
    const freq=xToFrequency(clamp(hit.px/hit.rect.width,0,1));
    const gain=yToGain(hit.py,hit.rect.height);
    bands=[...bands,makeBand('bell',freq,gain,1)];
    activeIndex=bands.length-1;
    write('添加 EQ 频段');
  });
  canvas.addEventListener('pointermove',event=>{
    if(!eqDrag){
      const hit=hitBand(event);
      if(hit.index!==hoverIndex){hoverIndex=hit.index;canvas.style.cursor=hoverIndex>=0?'grab':'crosshair';schedulePaint();}
      return;
    }
    const rect=canvas.getBoundingClientRect();
    const x=clamp((event.clientX-rect.left)/rect.width,0,1);
    const py=clamp(event.clientY-rect.top,PAD_Y,rect.height-PAD_Y);
    const band=bands[eqDrag.index];
    if(!band)return;
    band.freq=xToFrequency(x);
    if(EQ_TYPES[band.type]?.hasGain)band.gain=yToGain(py,rect.height);
    syncLiveAudio();
    syncBandRowInputs(eqDrag.index);
    schedulePaint();
  });
  const finish=()=>{
    if(!eqDrag)return;
    const before=dragBefore;
    eqDrag=null;dragBefore=null;
    canvas.style.cursor=hoverIndex>=0?'grab':'crosshair';
    if(before){markChanged(before,'调整 EQ 频段');audio.setProject(project);}
    renderBands();
  };
  canvas.addEventListener('pointerup',finish);
  canvas.addEventListener('pointercancel',finish);
  let wheelBefore=null, wheelCommitTimer=0;
  canvas.addEventListener('wheel',event=>{
    const hit=hitBand(event);
    const idx=eqDrag?eqDrag.index:(hit.index>=0?hit.index:activeIndex);
    if(idx<0||!bands[idx])return;
    event.preventDefault();
    if(!wheelBefore)wheelBefore=clone(project);
    const factor=Math.exp(-clamp(event.deltaY,-60,60)*0.004);
    bands[idx].q=clamp(bands[idx].q*factor,0.1,18);
    syncLiveAudio();
    syncBandRowInputs(idx);
    schedulePaint();
    clearTimeout(wheelCommitTimer);
    wheelCommitTimer=setTimeout(()=>{
      if(wheelBefore){const snap=wheelBefore;wheelBefore=null;markChanged(snap,'调整 EQ Q 值');audio.setProject(project);}
    },260);
  },{passive:false});
  canvas.addEventListener('dblclick',event=>{
    const hit=hitBand(event);
    if(hit.index>=0){bands=bands.filter((_,index)=>index!==hit.index);activeIndex=-1;hoverIndex=-1;write('删除频段');}
  });
  renderBands();
  const timer=setInterval(()=>{
    if(!document.body.contains(canvas)){clearInterval(timer);if(rafId)cancelAnimationFrame(rafId);return;}
    if(audio.running&&!eqDrag)schedulePaint();
  },90);
}
// —— 自动和声：预设 + 半音偏移，生成一条新的和声声部（可撤销、可再调） ——
const HARMONY_PRESETS=[
  {id:'third-below',name:'低三度',semis:-3},
  {id:'third-above',name:'高三度',semis:3},
  {id:'fifth-below',name:'低五度',semis:-5},
  {id:'fifth-above',name:'高五度',semis:5},
  {id:'fourth-above',name:'高四度',semis:4},
  {id:'octave-below',name:'低八度',semis:-12},
  {id:'octave-above',name:'高八度',semis:12},
  {id:'custom',name:'自定义',semis:null}
];
function harmonyTargets(){
  const pattern=currentPattern();
  return state.notes.size?pattern.notes.filter(note=>state.notes.has(note.id)):[...pattern.notes];
}
function harmonyPanel(){
  const targets=harmonyTargets();
  const preset=HARMONY_PRESETS.find(item=>item.id===state.harmonyPreset)||HARMONY_PRESETS[0];
  return `<div class="popover harmony-menu" role="menu" aria-label="自动和声">
    <div class="popover-row"><label>预设</label><select id="harmony-preset">${HARMONY_PRESETS.map(item=>`<option value="${item.id}" ${state.harmonyPreset===item.id?'selected':''}>${item.name}</option>`).join('')}</select></div>
    <div class="popover-row"><label>半音</label><input id="harmony-semitones" type="number" min="-24" max="24" step="1" value="${state.harmonySemitones}"><span class="hint">负数 = 更低</span></div>
    <div class="popover-row"><label>吸附</label><label class="harmony-check"><input type="checkbox" id="harmony-scale" ${state.harmonyInScale?'checked':''}> 吸附到当前音阶</label></div>
    <div class="popover-row"><label>目标</label><span class="hint">${targets.length} 个音符（${state.notes.size?'已选中':'整个 Pattern'}）</span></div>
    <button class="primary" id="harmony-generate">生成和声声部</button>
    <div class="description">会新建一条声部，原声部不动；生成后可继续用混音台调节。</div>
  </div>`;
}
function generateHarmony(){
  const targets=harmonyTargets();
  if(!targets.length){toast('这个 Pattern 里还没有音符。');return;}
  const semis=clamp(Math.round(Number(state.harmonySemitones)||0),-24,24);
  const source=currentTrack();
  const pattern=currentPattern();
  let snapped=0;
  const notes=targets.map(note=>{
    let pitch=note.pitch+semis;
    if(state.harmonyInScale){
      const next=nearestScalePitch(pitch,project.root,project.scale);
      if(next!==pitch)snapped++;
      pitch=next;
    }
    return {start:note.start,duration:note.duration,velocity:Math.max(.2,note.velocity*.86),pitch:clamp(pitch,0,127),...(note.lyric?{lyric:note.lyric}:{})};
  });
  let created=null;
  mutate('生成和声',()=>{
    const track=createTrack(source.name+' · 和声',source.instrument,pattern.length,notes);
    track.color=source.color;track.kind=source.kind;track.gain=Math.max(.3,source.gain*.8);track.pan=source.pan;
    if(source.voice)track.voice={...source.voice};
    if(source.vocal)track.vocal={...source.vocal};
    if(source.synth)track.synth={...source.synth};
    project.tracks.push(track);
    created=track;
    chooseClip(track.id,track.clips[0]?.id||null);
  });
  toast(`已生成 ${notes.length} 个和声音符（${semis>=0?'+':''}${semis} 半音${state.harmonyInScale?` · 吸附修正 ${snapped} 个`:''}）`);
  state.harmonyOpen=false;render();
}

function scalePanel(){
  const current=scaleId(project.scale);
  return `<div class="popover scale-menu" role="menu" aria-label="调式">
    <div class="scale-roots" role="group" aria-label="主音">${['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'].map((name,index)=>`<button class="scale-root ${project.root===index?'active':''}" data-scale-root="${index}" aria-pressed="${project.root===index}" aria-label="主音 ${name}" title="主音 ${name}">${name}</button>`).join('')}</div>
    <div class="scale-modes" role="group" aria-label="调式">${SCALE_CHOICES.map(choice=>`<button class="scale-mode ${current===choice.id?'active':''}" data-scale-mode="${choice.id}" aria-pressed="${current===choice.id}" aria-label="${esc(choice.name)} ${esc(choice.en||'')}" title="${esc(choice.en||'')}"><b>${esc(scaleInfo(choice.id).short||'')}</b><small>${esc(choice.name)}</small></button>`).join('')}</div>
    <div class="scale-foot"><button class="icon-btn ${state.scaleSnap?'active':''}" id="scale-snap" title="新音符吸附到音阶" aria-label="新音符吸附到音阶" aria-pressed="${state.scaleSnap}">${icon('magnet')}</button><button class="icon-btn" id="scale-convert" title="把选中音符转到音阶" aria-label="把选中音符转到音阶">${icon('send')}</button></div>
  </div>`;
}
function toolsPanel(){
  return `<div class="popover tools-panel">
    <div class="popover-row"><label>选择</label><span class="hint">${state.notes.size?state.notes.size+' 个音符':'未选择：按整个 Pattern'}</span></div>
    <button data-tool="legato">连奏（延到下一个音）</button>
    <button data-tool="staccato">断奏（时值 ×0.5）</button>
    <button data-tool="longer">时值 ×1.5</button>
    <div class="popover-row"><label>量化强度</label><input id="quant-strength" type="range" min="0" max="100" value="${Math.round(state.quantStrength*100)}"></div>
    <button data-tool="quantize">按网格量化</button>
    <div class="popover-row"><label>移调</label><button data-tool="up">+1</button><button data-tool="down">-1</button><button data-tool="oct+">+12</button><button data-tool="oct-">-12</button></div>
    <button data-tool="to-scale">限制到音阶</button>
    <div class="popover-row"><label>和弦</label><select id="chord-quality">${Object.entries(CHORD_QUALITIES).map(([key,value])=>`<option value="${key}">${value.name}</option>`).join('')}</select><button data-tool="chord">生成</button></div>
    <button data-tool="arp">琶音（0.25 拍）</button>
    <div class="popover-row"><label>吉他扫弦</label><button data-tool="strum-down">下扫 ↓</button><button data-tool="strum-up">上扫 ↑</button></div>
    <button data-tool="repeat">重复到下一小节</button>
    <div class="popover-row"><label>力度</label><button data-tool="vel+">×1.1</button><button data-tool="vel-">×0.9</button><button data-tool="human">人性化</button></div>
  </div>`;
}
function bindSamplerCanvas(){
  const canvas=$('sampler-wave');
  canvas.addEventListener('click',event=>addSlicePoint(sampleSecondsAt(event.clientX)));
  canvas.addEventListener('contextmenu',event=>{event.preventDefault();removeSliceNear(sampleSecondsAt(event.clientX));});
}
async function sliceByGrid(){
  const sampler=currentSampler();
  const entry=sampler&&await ensureSampleBuffer(sampler.sampleId);
  if(!entry)return;
  mutate('按网格切片',()=>{sampler.slices=gridSlices(entry.duration,project.bpm,Math.max(0.25,state.grid||0.25));});
  requestAnimationFrame(()=>drawSamplerCanvas(currentTrack()));
}
async function sliceByOnset(){
  const sampler=currentSampler();
  const entry=sampler&&await ensureSampleBuffer(sampler.sampleId);
  if(!entry)return;
  const slices=autoSlices(entry.buffer.getChannelData(0),entry.buffer.sampleRate,{sensitivity:0.5,minLength:0.06});
  mutate('自动切片',()=>{sampler.slices=slices;});
  toast(`自动检测到 ${slices.length} 个切片 · 可手动修正`);
  requestAnimationFrame(()=>drawSamplerCanvas(currentTrack()));
}
function previewSlice(index){
  const sampler=currentSampler();
  const slice=sampler?.slices[index];
  if(!slice)return;
  auditionSample(sampler.sampleId,{offset:slice.start,end:slice.end,rate:2**((sampler.tune||0)/12),gain:.9});
}
async function auditionPad(note){
  const sampler=currentSampler();
  const pad=sampler?.pads?.find(item=>item.note===note);
  if(!pad)return;
  await auditionSample(pad.sampleId,{offset:pad.start||0,end:pad.end||null,rate:2**((pad.tune||0)/12),gain:(pad.volume??.9)*.9});
}
function applySliceArrangement(){
  const sampler=currentSampler();
  if(!sampler?.slices?.length){toast('先切出至少一个切片。');return;}
  const mode=$('arrange-mode')?.value||'original';
  const seed=clamp(Math.round(Number($('arrange-seed')?.value)||1),1,99999);
  const baseNote=sampler.baseNote??60;
  const notes=arrangeSlices(sampler.slices,{baseNote,mode,seed,bpm:project.bpm});
  mutate('生成切片 Pattern',()=>{
    const pattern=currentPattern();
    for(const note of notes){
      if(note.start>=pattern.length)continue;
      pattern.notes.push({id:uid(),pitch:note.note,start:note.start,duration:Math.min(note.duration,pattern.length-note.start),velocity:.85});
    }
  });
  toast(`已生成 ${notes.length} 个音符（可编辑、可撤销）`);
}
function soundfontMissing(track){
  const voice=track.voice;
  if(!voice||state.sf2Status!=='ready'||!state.sf2)return false;
  return !state.sf2.font.presets.some(preset=>preset.bank===voice.bank&&preset.program===voice.program);
}
function instrumentFields(track){
  const voice=track.voice||voiceFor(instrumentForLegacy(track.instrument));
  const instrument=getInstrument(voice.instrumentId);
  const category=instrument?categoryOf(instrument):CATEGORIES[0];
  const missing=soundfontMissing(track);
  const libraryMissing=voice.libraryId&&voice.libraryId!=='core'&&!state.banks.has(voice.libraryId);
  return `<div class="field"><label title="乐器">${icon('keys')}<span>乐器</span></label><div class="inspector-row"><button class="small-btn instrument-button" id="open-instruments">${icon('music')}${esc(voice.name||instrument?.name||'选择乐器')}</button></div></div>
  
  ${missing?'<div class="vocal-status warn">当前音色库里没有这个音色，播放会没有声音。请换一个乐器，或重新载入音色库。</div>':''}
  ${libraryMissing?'<div class="vocal-status warn">这个声部引用的用户音色库还没载入（可能已移动或删除）。请在乐器浏览器里导入同名 SF2。</div>':''}
`;
}
function gmVoice(program){
  return {libraryId:'core',bank:0,program,instrumentId:null,name:gmLabel(program),gmProgram:program};
}
function gmProgramRows(){
  const query=(state.instrumentQuery||'').toLowerCase();
  const selected=currentTrack()?.voice;
  const current=selected?.libraryId==='core'&&selected.bank===0?selected.program:null;
  const list=GM_PROGRAMS.filter(item=>!query||item.name.toLowerCase().includes(query)||(item.zh||'').includes(state.instrumentQuery));
  return list.map(item=>{
    return `<div class="instrument-row ${current===item.program?'current':''}" data-gm-program="${item.program}">
      <i style="background:#c8b26a"></i>
      <div class="instrument-name"><b>${String(item.program).padStart(3,'0')} ${esc(item.zh||item.name)}</b><small>${esc(item.name)} · 采样音色</small></div>
      <span class="instrument-program">GM ${item.program}</span>
      <button class="small-btn" data-gm-audition="${item.program}" title="试听">${icon('headphones')}</button>
      <button class="small-btn" data-gm-pick="${item.program}">选择</button>
    </div>`;
  }).join('')||'<div class="vocal-hint">没有匹配的 GM 音色。</div>';
}
const KONTAKT_LIB_THEMES = {
  drums:   { accent: '#e05a52', grad: 'linear-gradient(115deg, rgba(224,90,82,.34) 0%, rgba(28,18,22,.92) 68%)' },
  keys:    { accent: '#c9a962', grad: 'linear-gradient(115deg, rgba(201,169,98,.32) 0%, rgba(26,23,18,.92) 68%)' },
  guitar:  { accent: '#d98a52', grad: 'linear-gradient(115deg, rgba(217,138,82,.32) 0%, rgba(28,20,16,.92) 68%)' },
  bass:    { accent: '#38c7b8', grad: 'linear-gradient(115deg, rgba(56,199,184,.30) 0%, rgba(16,26,26,.92) 68%)' },
  strings: { accent: '#9e8be0', grad: 'linear-gradient(115deg, rgba(158,139,224,.32) 0%, rgba(22,19,30,.92) 68%)' },
  winds:   { accent: '#f2b84b', grad: 'linear-gradient(115deg, rgba(242,184,75,.32) 0%, rgba(28,22,16,.92) 68%)' },
  world:   { accent: '#6ec49c', grad: 'linear-gradient(115deg, rgba(110,196,156,.30) 0%, rgba(16,26,22,.92) 68%)' },
  synth:   { accent: '#66a8f0', grad: 'linear-gradient(115deg, rgba(102,168,240,.32) 0%, rgba(16,22,32,.92) 68%)' }
};
const DRUM_STYLE_CHIPS = [
  { id: '', label: '全部鼓组' },
  { id: 'metal', label: '金属 Metal' },
  { id: 'fusion', label: '融合 Fusion' },
  { id: 'rock', label: '摇滚 Rock' },
  { id: 'jazz', label: '爵士 Jazz' },
  { id: 'electronic', label: '电子 808' }
];
function instrumentToneProfile(instrument){
  const id=instrument?.id||'';
  const cat=instrument?.category||'keys';
  if(id==='zun-trumpet')return {bright:96,body:84,punch:98,engine:'TOUHOU SC-88 DSP'};
  if(isCustomDrumKit(id))return {bright:82,body:90,punch:96,engine:'STUDIO DSP KIT'};
  if(cat==='drums')return {bright:76,body:86,punch:92,engine:'SF2 PERCUSSION'};
  if(cat==='bass')return {bright:52,body:96,punch:84,engine:'SF2 LOW-END'};
  if(cat==='guitar')return {bright:80,body:74,punch:86,engine:'SF2 GUITAR'};
  if(cat==='strings')return {bright:68,body:88,punch:56,engine:'SF2 ORCHESTRA'};
  if(cat==='winds')return {bright:86,body:76,punch:78,engine:'SF2 BRASS / WIND'};
  if(cat==='world')return {bright:84,body:70,punch:72,engine:'SF2 ETHNIC'};
  if(cat==='synth')return {bright:90,body:80,punch:82,engine:'SF2 / SYNTH'};
  return {bright:78,body:82,punch:74,engine:'SF2 STUDIO CORE'};
}
function instrumentRackStripMarkup(instrument, adding){
  if(!instrument)return `<div class="kb-rack-empty">从下方选择音色以预览参数</div>`;
  const fakeTrack={instrument:instrument.category==='drums'?'drums':instrument.category==='bass'?'bass':'keys',voice:{instrumentId:instrument.id,name:instrument.name}};
  const artSvg=trackSlotInstrumentSvg(fakeTrack,trackFamily(fakeTrack));
  const prof=instrumentToneProfile(instrument);
  const tags=(instrument.tags||[]).slice(0,4).map(t=>`<span class="kb-tag">${esc(t)}</span>`).join('');
  return `<div class="kb-rack-strip ${instrument.id==='zun-trumpet'?'is-hero-zun':''}" style="--card-color:${instrument.color}" data-rack-id="${instrument.id}">
    <div class="kb-rack-ear left" aria-hidden="true"><i></i><i></i></div>
    <div class="kb-rack-art">
      <div class="kb-rack-glow"></div>
      ${artSvg}
    </div>
    <div class="kb-rack-meta">
      <div class="kb-rack-title"><i class="kb-led"></i><b>${esc(instrument.name)}</b><span>${esc(instrument.en)}</span></div>
      <div class="kb-rack-tags">${tags}</div>
      <div class="kb-tone-bars" aria-hidden="true">
        <span class="kb-tb"><em>亮</em><i style="--v:${prof.bright}%"></i></span>
        <span class="kb-tb"><em>厚</em><i style="--v:${prof.body}%"></i></span>
        <span class="kb-tb"><em>冲</em><i style="--v:${prof.punch}%"></i></span>
      </div>
    </div>
    <div class="kb-rack-lcd">
      <small>BANK : PROG</small>
      <strong>${String(instrument.bank).padStart(3,'0')} : ${String(instrument.program).padStart(3,'0')}</strong>
      <em>${prof.engine}</em>
    </div>
    <div class="kb-rack-actions">
      <button type="button" class="kb-btn-ghost" data-rack-audition="${instrument.id}" title="试听">${icon('headphones')}<span>试听</span></button>
      <button type="button" class="kb-btn-load" data-rack-load="${instrument.id}">${adding?'载入音轨':'选用音色'}</button>
    </div>
    <div class="kb-rack-ear right" aria-hidden="true"><i></i><i></i></div>
  </div>`;
}
function filteredCoreInstruments(){
  const query=(state.instrumentQuery||'').trim();
  const tag=state.instrumentTag||'';
  let list=searchInstruments(query);
  if(!query&&state.instrumentCategory)list=list.filter(instrument=>instrument.category===state.instrumentCategory);
  if(!query&&tag&&state.instrumentCategory==='drums'){
    list=list.filter(i=>(i.tags||[]).some(t=>t.toLowerCase().includes(tag)));
  }
  return list;
}
function instrumentRows(){
  if(state.browserLibrary==='gm')return gmProgramRows();
  if(state.browserLibrary!=='core'){
    const bank=state.banks.get(state.browserLibrary);
    if(!bank)return '<div class="vocal-hint">正在载入音色库…</div>';
    const query=(state.instrumentQuery||'').toLowerCase();
    const presets=bank.font.presets.filter(preset=>!query||preset.name.toLowerCase().includes(query)).slice(0,200);
    const current=currentTrack()?.voice;
    return presets.length?presets.map(preset=>`<div class="instrument-row ${current?.libraryId===state.browserLibrary&&current?.program===preset.program&&current?.bank===preset.bank?'current':''}" data-user-preset="${preset.bank}:${preset.program}">
      <i style="background:#c8b26a"></i>
      <div class="instrument-name"><b>${esc(preset.name)}</b><small>用户音色库</small></div>
      <span class="instrument-program">${preset.bank}:${preset.program}</span>
      <button class="small-btn" data-pick-user="${preset.bank}:${preset.program}">选择</button>
    </div>`).join(''):'<div class="vocal-hint">这个音色库里没有匹配的音色。</div>';
  }
  const list=filteredCoreInstruments();
  if(!list.length)return '<div class="kb-empty">没有匹配的音色，试试清空搜索或切换左侧音源库。</div>';
  const current=currentTrack()?.voice?.instrumentId;
  return `<div class="kb-grid">${list.map(instrument=>{
    const fakeTrack={instrument:instrument.category==='drums'?'drums':instrument.category==='bass'?'bass':'keys',voice:{instrumentId:instrument.id,name:instrument.name}};
    const artSvg=trackSlotInstrumentSvg(fakeTrack,trackFamily(fakeTrack));
    const badge=instrument.id==='zun-trumpet'?'ZUN DSP':isCustomDrumKit(instrument.id)?'DSP KIT':`${instrument.bank}:${String(instrument.program).padStart(2,'0')}`;
    const shortTags=(instrument.tags||[]).filter(t=>/metal|金属|fusion|融合|rock|摇滚|jazz|爵士|808|双踩|djent|东方|touhou/i.test(t)).slice(0,2);
    return `<div class="instrument-card kb-card ${instrument.id===current?'current':''}" data-instrument="${instrument.id}" data-pick="${instrument.id}" style="--card-color:${instrument.color}" title="点击载入 ${esc(instrument.name)}">
      <div class="kb-card-stripe"></div>
      <div class="ic-top">
        <span class="kb-badge-wrap"><span class="ic-dot"></span><code class="kb-bp">${badge}</code></span>
        <button type="button" class="ic-audition" data-audition="${instrument.id}" title="试听 ${esc(instrument.name)}" aria-label="试听 ${esc(instrument.name)}">${icon('headphones')}</button>
      </div>
      <div class="ic-art">${artSvg}</div>
      <div class="ic-info">
        <b>${esc(instrument.name)}</b>
        <small>${esc(instrument.en)}</small>
      </div>
      ${shortTags.length?`<div class="kb-card-tags">${shortTags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>`:''}
    </div>`;
  }).join('')}</div>`;
}
async function showInstruments(options={}){
  const adding=Boolean(options.add);
  await refreshFonts();
  const userFonts=state.fonts.filter(font=>font.playable);
  if(!state.instrumentCategory)state.instrumentCategory='drums';
  const curId=currentTrack()?.voice?.instrumentId;
  const initialFocus=(curId&&getInstrument(curId))||filteredCoreInstruments()[0]||INSTRUMENTS[0];
  let focusedId=initialFocus?.id||INSTRUMENTS[0].id;
  const libCards=CATEGORIES.map(category=>{
    const theme=KONTAKT_LIB_THEMES[category.id]||KONTAKT_LIB_THEMES.keys;
    const count=INSTRUMENTS.filter(i=>i.category===category.id).length;
    const active=state.browserLibrary==='core'&&!state.instrumentQuery&&category.id===state.instrumentCategory;
    return `<button type="button" class="kb-lib-card ${active?'active':''}" data-cat="${category.id}" style="--lib-accent:${theme.accent};--lib-grad:${theme.grad}">
      <span class="kb-lib-bar"></span>
      <span class="kb-lib-text"><strong>${category.en.toUpperCase()}</strong><small>${category.name}音源库</small></span>
      <em class="kb-lib-count">${String(count).padStart(2,'0')}</em>
    </button>`;
  }).join('');
  const extLibs=[
    `<button type="button" class="kb-lib-card kb-lib-ext ${state.browserLibrary==='gm'?'active':''}" data-lib="gm" style="--lib-accent:#c8b26a;--lib-grad:linear-gradient(115deg,rgba(200,178,106,.24) 0%,rgba(22,22,24,.92) 70%)"><span class="kb-lib-bar"></span><span class="kb-lib-text"><strong>GM 128</strong><small>通用采样库</small></span><em class="kb-lib-count">128</em></button>`,
    ...userFonts.map(font=>`<button type="button" class="kb-lib-card kb-lib-ext ${state.browserLibrary===font.id?'active':''}" data-lib="${esc(font.id)}" style="--lib-accent:#8fa8c9;--lib-grad:linear-gradient(115deg,rgba(143,168,201,.24) 0%,rgba(20,22,26,.92) 70%)"><span class="kb-lib-bar"></span><span class="kb-lib-text"><strong>${esc(font.name)}</strong><small>用户 SF2/SFZ</small></span><em class="kb-lib-count">EXT</em></button>`)
  ].join('');
  const filterChips=()=>state.browserLibrary==='core'&&!state.instrumentQuery&&state.instrumentCategory==='drums'
    ? `<div class="kb-filter-chips">${DRUM_STYLE_CHIPS.map(c=>`<button type="button" class="kb-chip ${(state.instrumentTag||'')===c.id?'active':''}" data-tag="${c.id}">${c.label}</button>`).join('')}</div>`
    : '';
  const dialog=openModal(adding?'HARMONIA · 添加音源 / 乐器':'HARMONIA · 切换音源 / 乐器',`<div class="kb-shell instrument-browser">
    <aside class="kb-sidebar">
      <div class="kb-side-head"><span>LIBRARIES</span><small>${INSTRUMENTS.length} 音色</small></div>
      <div class="kb-lib-list">${libCards}</div>
      <div class="kb-side-head kb-side-sub"><span>EXTERNAL</span><small>SF2 / SFZ</small></div>
      <div class="kb-lib-list kb-ext-list">${extLibs}</div>
      <div class="kb-import-row">
        <button type="button" class="kb-import-btn" id="font-import">+ 导入 SF2</button>
        <button type="button" class="kb-import-btn" id="sfz-import">+ 导入 SFZ</button>
      </div>
    </aside>
    <section class="kb-main">
      <div class="kb-topbar">
        <div class="kb-search-wrap">
          <input id="instrument-search" class="instrument-search kb-search" placeholder="搜索音色：金属 / Fusion / ZUN号 / 钢琴 / 808…" value="${esc(state.instrumentQuery)}" spellcheck="false">
        </div>
        <div id="kb-filter-slot">${filterChips()}</div>
      </div>
      <div id="kb-rack-slot">${state.browserLibrary==='core'?instrumentRackStripMarkup(getInstrument(focusedId),adding):''}</div>
      <div class="instrument-list kb-list" id="instrument-list">${instrumentRows()}</div>
      <div class="kb-mini-kbd" id="kb-mini-kbd" aria-label="Kontakt 2 八度实时试听琴键">${Array.from({length:25},(_,i)=>{const midi=60+i;const blk=[1,3,6,8,10].includes(midi%12);return `<button type="button" class="kb-key ${blk?'blk':'wht'}" data-kb-midi="${midi}" title="${noteName(midi)}">${midi%12===0?noteName(midi):''}</button>`;}).join('')}</div>
      <div class="kb-footer-hint">点击卡片直接${adding?'添加声部':'更换乐器'} · 悬停预览参数 · 直接弹奏下方试听琴键或点耳机听爵士 The Lick</div>
    </section>
  </div>`, '');
  dialog.classList.add('kontakt-browser-dialog');
  const updateRack=(id)=>{
    if(state.browserLibrary!=='core')return;
    const inst=getInstrument(id);if(!inst)return;
    focusedId=inst.id;
    const slot=$('kb-rack-slot');if(!slot)return;
    slot.innerHTML=instrumentRackStripMarkup(inst,adding);
    slot.querySelector('[data-rack-audition]')?.addEventListener('click',()=>auditionInstrument(inst.id));
    slot.querySelector('[data-rack-load]')?.addEventListener('click',()=>{
      if(adding)addTrackWithInstrument(inst.id);else pickInstrument(inst.id);
      dialog.close();
    });
  };
  dialog.querySelectorAll('[data-kb-midi]').forEach(key=>{
    const hit=async()=>{
      const inst=getInstrument(focusedId)||INSTRUMENTS[0];
      const midi=Number(key.dataset.kbMidi);
      key.classList.add('down');
      setTimeout(()=>key.classList.remove('down'),180);
      await ensureSoundFont();
      const fake={id:'kb-preview',instrument:inst.category==='drums'?'drums':inst.category==='bass'?'bass':'keys',gain:0.9,pan:0,voice:voiceFor(inst)};
      audio.preview({pitch:midi,velocity:0.86,duration:0.55},fake).catch(()=>{});
    };
    key.addEventListener('pointerdown',e=>{e.preventDefault();hit();});
  });
  const syncSideActive=()=>{
    dialog.querySelectorAll('.kb-lib-card[data-cat]').forEach(b=>b.classList.toggle('active',state.browserLibrary==='core'&&!state.instrumentQuery&&b.dataset.cat===state.instrumentCategory));
    dialog.querySelectorAll('.kb-lib-card[data-lib]').forEach(b=>b.classList.toggle('active',b.dataset.lib===state.browserLibrary));
  };
  const bindChips=()=>{
    const slot=$('kb-filter-slot');if(!slot)return;
    slot.innerHTML=filterChips();
    slot.querySelectorAll('[data-tag]').forEach(btn=>btn.onclick=()=>{
      state.instrumentTag=btn.dataset.tag;
      refresh();
    });
  };
  const refresh=()=>{
    const list=$('instrument-list');if(list)list.innerHTML=instrumentRows();
    const rackSlot=$('kb-rack-slot');
    if(rackSlot){
      if(state.browserLibrary==='core'){
        const first=filteredCoreInstruments()[0];
        if(first&&!filteredCoreInstruments().some(i=>i.id===focusedId))focusedId=first.id;
        updateRack(focusedId);
      }else rackSlot.innerHTML='';
    }
    bindChips();
    syncSideActive();
    bindRows();
  };
  const bindRows=()=>{
    document.querySelectorAll('[data-gm-pick]').forEach(button=>button.onclick=()=>{
      applyGmProgram(Number(button.dataset.gmPick),adding);
      dialog.close();
    });
    document.querySelectorAll('[data-gm-audition]').forEach(button=>button.onclick=()=>{
      const voice=gmVoice(Number(button.dataset.gmAudition));
      auditionVoice(voice,'keys');
    });
    document.querySelectorAll('[data-pick]').forEach(el=>{
      el.onmouseenter=()=>updateRack(el.dataset.pick);
      el.onclick=e=>{
        if(e.target.closest('[data-audition]'))return;
        if(adding)addTrackWithInstrument(el.dataset.pick);else pickInstrument(el.dataset.pick);
        dialog.close();
      };
    });
    document.querySelectorAll('[data-audition]').forEach(button=>button.onclick=()=>auditionInstrument(button.dataset.audition));
    document.querySelectorAll('[data-pick-user]').forEach(button=>button.onclick=()=>{
      const [bank,program]=button.dataset.pickUser.split(':').map(Number);
      const preset=state.banks.get(state.browserLibrary)?.font.presets.find(item=>item.bank===bank&&item.program===program);
      if(!preset)return;
      if(adding){
        mutate('添加声部',()=>{
          if(project.tracks.length>=64)throw new Error('首版最多支持 64 个声部。');
          const length=Math.min(16,project.bars*4);
          const track=createTrack(preset.name,'keys',length);
          track.voice={libraryId:state.browserLibrary,bank,program,name:preset.name,instrumentId:null};
          project.tracks.push(track);
          chooseClip(track.id,track.clips[0]?.id||null);
        });
        toast('已添加 '+preset.name);
      }else{
        mutate('更换用户音色',()=>{const track=currentTrack();track.voice={libraryId:state.browserLibrary,bank,program,name:preset.name,instrumentId:null};track.instrument='keys';});
        toast('已选择 '+preset.name);
      }
      dialog.close();
    });
  };
  $('font-import').onclick=importSoundFont;
  $('sfz-import').onclick=importSfzInstrument;
  dialog.querySelectorAll('.kb-lib-card[data-cat]').forEach(button=>button.onclick=()=>{
    state.browserLibrary='core';
    state.instrumentCategory=button.dataset.cat;
    state.instrumentTag='';
    state.instrumentQuery='';
    $('instrument-search').value='';
    refresh();
  });
  dialog.querySelectorAll('.kb-lib-card[data-lib]').forEach(button=>button.onclick=async()=>{
    state.browserLibrary=button.dataset.lib;
    try{if(!['core','gm'].includes(state.browserLibrary))await ensureLibrary(state.browserLibrary);}catch(error){toast(error.message);}
    refresh();
  });
  $('instrument-search').oninput=e=>{state.instrumentQuery=e.target.value;refresh();};
  updateRack(focusedId);
  bindChips();
  bindRows();
}
const departingTracks=new Map();
function animateTrackDeletion(trackId){
  const row=document.querySelector(`.track-row[data-track="${CSS.escape(trackId)}"]`);
  const lane=document.querySelector(`.track-lane[data-lane="${CSS.escape(trackId)}"]`);
  if(project.tracks.length<2||!row||matchMedia('(prefers-reduced-motion: reduce)').matches){
    deleteTrackById(trackId);
    return;
  }
  if(departingTracks.get(trackId)===project)return;
  const source=project;
  departingTracks.set(trackId,source);
  const finish=()=>{
    if(departingTracks.get(trackId)!==source)return;
    departingTracks.delete(trackId);
    if(project===source)deleteTrackById(trackId);
  };
  row.addEventListener('animationend',event=>{
    if(event.target===row&&event.animationName==='extract-track')finish();
  });
  row.classList.add('is-leaving');
  lane?.classList.add('is-leaving');
  setTimeout(finish,330);
}
function deleteTrackById(trackId){
  const track=project.tracks.find(item=>item.id===trackId);
  if(!track)return;
  if(project.tracks.length===1){toast('至少保留一个声部。可以选中音符后清空。');return;}
  state.armed.delete(trackId);
  mutate('删除声部',()=>{
    project.tracks=project.tracks.filter(item=>item.id!==trackId);
    if(state.trackId===trackId){
      state.trackId=project.tracks[0].id;
      state.clipId=project.tracks[0].clips[0]?.id||null;
      state.patternId=project.tracks[0].patterns[0].id;
    }
  });
  toast(`已删除「${track.name}」· ⌘Z 撤销`);
}
function applyGmProgram(program,adding=false){
  if(!Number.isInteger(program)||program<0||program>127)return;
  const voice=gmVoice(program);
  const category=kindForProgram(program);
  const instrument=category==='drums'?'keys':category;
  mutate(adding?'添加声部':'更换乐器',()=>{
    if(adding){
      if(project.tracks.length>=64)throw new Error('首版最多支持 64 个声部。');
      const track=createTrack(voice.name,instrument,Math.min(16,project.bars*4));
      track.voice=voice;
      project.tracks.push(track);
      chooseClip(track.id,track.clips[0]?.id||null);
    }else{
      const track=currentTrack();
      track.voice=voice;
      track.instrument=instrument;
    }
  });
  toast(`已选择 ${voice.name}`);
}
function addTrackWithInstrument(instrumentId){
  const instrument=getInstrument(instrumentId);
  if(!instrument)return;
  mutate('添加声部',()=>{
    if(project.tracks.length>=64)throw new Error('首版最多支持 64 个声部。');
    const length=Math.min(16,project.bars*4);
    const kind=instrument.category==='drums'?'drums':instrument.category==='bass'?'bass':instrument.id==='warm-pad'?'pad':'keys';
    const track=createTrack(instrument.name,kind,length);
    track.voice=voiceFor(instrument);
    track.color=instrument.color;
    track.instrument=kind;
    project.tracks.push(track);
    chooseClip(track.id,track.clips[0]?.id||null);
  });
  toast(`已添加 ${instrument.name}`);
}
function pickInstrument(id){
  const instrument=getInstrument(id);
  if(!instrument)return;
  mutate('更换乐器',()=>{
    const track=currentTrack();
    track.voice=voiceFor(instrument);
    track.color=instrument.color;
    track.instrument=instrument.category==='drums'?'drums':instrument.category==='bass'?'bass':(instrument.id==='warm-pad'?'pad':'keys');
  });
  toast(`已选择 ${instrument.name}（${instrument.en}）`);
}
let auditionTimers=[];
function stopAudition(){auditionTimers.forEach(id=>clearTimeout(id));auditionTimers=[];}
function auditionInstrument(id){
  const instrument=getInstrument(id);
  if(!instrument)return;
  const kind=instrument.category==='drums'?'drums':instrument.category==='bass'?'bass':'keys';
  auditionVoice(voiceFor(instrument),kind);
}
function auditionVoice(voice,instrument){
  stopAudition();
  const isZun=voice?.instrumentId==='zun-trumpet';
  const kitId=voice?.instrumentId||'';
  const track={instrument,kind:'midi',voice,gain:isZun?.95:.88,pan:0};
  const drumGrooves={
    // 金属双踩：高速 16 分双踩底鼓 + 重军鼓 + 中国镲炸裂收尾
    'metal-kit':[[0,36,.98,.18],[0,52,.82,.45],[105,36,.90,.16],[210,36,.96,.16],[210,38,.96,.20],[315,36,.88,.16],[420,36,.98,.16],[420,42,.66,.12],[525,36,.92,.16],[630,36,.98,.16],[630,38,1.0,.22],[735,45,.86,.22],[840,41,.92,.26],[960,49,.94,.72],[960,36,1.0,.24]],
    // 现代重金属 / Djent：切分触发底鼓 + 紧实小军鼓 + 强力过门
    'djent-metal-kit':[[0,36,1.0,.14],[0,49,.86,.42],[110,36,.94,.14],[280,38,1.0,.18],[390,36,.96,.14],[500,36,.94,.14],[610,38,1.0,.18],[740,48,.88,.16],[820,45,.90,.18],[900,41,.94,.22],[990,52,.92,.60],[990,36,1.0,.18]],
    // 融合爵士 Fusion：叮叮镲律动 + 军鼓鬼音 + 歌唱性通鼓加花
    'fusion-kit':[[0,36,.82,.22],[0,51,.66,.35],[125,38,.28,.12],[185,53,.62,.28],[280,38,.84,.18],[395,51,.58,.30],[455,36,.72,.20],[550,42,.60,.14],[640,38,.32,.12],[720,50,.76,.22],[805,47,.80,.24],[890,45,.84,.26],[985,36,.88,.22],[985,49,.76,.70]],
    // 摇滚房间鼓：厚重底鼓 + 大房间军鼓 + 通鼓落点
    'rock-room-kit':[[0,36,.94,.24],[0,49,.82,.55],[190,42,.68,.16],[380,38,.96,.24],[570,36,.88,.22],[720,45,.82,.24],[860,41,.88,.28],[1020,38,.98,.26],[1020,57,.88,.72]],
    // 爵士刷鼓：柔和三连音 swing 律动
    'jazz-brush-kit':[[0,51,.56,.52],[0,36,.52,.24],[250,51,.48,.40],[375,38,.58,.28],[500,51,.56,.46],[750,38,.44,.22],[880,44,.52,.20],[1020,49,.48,.65]],
    // 电子 / 808 鼓机：饱满 sub 底鼓 + 拍手军鼓 + 16分踩镲
    'electronic-kit':[[0,36,.96,.22],[0,42,.62,.14],[145,42,.48,.12],[290,38,.90,.20],[290,39,.72,.20],[435,46,.66,.26],[580,36,.92,.22],[725,42,.58,.14],[870,38,.92,.22],[870,39,.76,.22],[1015,49,.78,.58]],
    'tr808-kit':[[0,36,1.0,.42],[0,42,.58,.14],[160,42,.46,.12],[320,39,.92,.24],[320,38,.66,.20],[480,42,.54,.14],[560,56,.62,.18],[640,36,.96,.38],[800,46,.64,.30],[960,39,.94,.26],[960,56,.68,.20]]
  };
  // ZUN号专属试听：东方神主式慷慨激昂铜管主旋律华彩（疾走冲刺 + 高音英雄颤音收尾）；风格鼓组演示标志性律动；其余乐器演奏爵士 The Lick
  const seq=isZun
    ? [
        [0,   64, .92, .16], // E4 起势冲锋
        [105, 66, .94, .16], // F#4
        [210, 67, .96, .18], // G4
        [315, 71, 1.0, .30], // B4! 强力跳进
        [520, 74, .96, .16], // D5
        [625, 76, 1.0, .28], // E5! 激昂冲顶
        [815, 78, .98, .15], // F#5 装饰高音
        [920, 79, 1.0, .32], // G5!! 弹幕展开
        [1135,78, .96, .16], // F#5
        [1240,74, .96, .18], // D5
        [1355,76, 1.0, 1.25] // E5 慷慨激昂神主狂浪长音颤音！
      ]
    : instrument==='drums'
      ? (drumGrooves[kitId] || [
          [0,   36, .88, .22],
          [145, 42, .62, .18],
          [275, 38, .86, .22],
          [420, 42, .68, .18],
          [550, 36, .84, .22],
          [720, 38, .90, .24],
          [880, 49, .82, .65]
        ])
      : (() => {
          const shift=instrument==='bass'?-24:0;
          return [
            [0,   62+shift, .78, .28], // Re (D)
            [145, 64+shift, .82, .26], // Mi (E)
            [275, 65+shift, .86, .28], // Fa (F)
            [420, 67+shift, .92, .26], // Sol (G)
            [550, 64+shift, .88, .44], // Mi (E)
            [770, 60+shift, .74, .26], // Do (C)
            [910, 62+shift, .92, .85]  // Re (D)
          ];
        })();
  for(const [delayMs,pitch,velocity,duration] of seq){
    auditionTimers.push(setTimeout(()=>{
      audio.preview({pitch,velocity,duration},track).catch(errorMessage);
    },delayMs));
  }
}
function inspectorChannelStrip(t){
  const faderPos=Math.round(gainToFaderNorm(t.gain)*1000);
  const dbText=formatDb(t.gain);
  const panPct=((clamp(t.pan||0,-1,1)+1)*50).toFixed(1);
  return `<div class="cubase-strip" aria-label="通道条快捷控制">
    <div class="cs-row"><span class="cs-lbl">GAIN</span><input id="mix-gain" class="cs-fader" type="range" min="0" max="1000" step="1" value="${faderPos}" style="--fill:${(faderPos/10).toFixed(1)}%" title="对数 dB 推子（0 dB 磁吸 · 双击复位 0.0 dB）"><b id="mix-gain-value" class="cs-val ${t.gain>1.005?'is-boost':''}">${dbText}</b></div>
    <div class="cs-row"><span class="cs-lbl">PAN</span><div id="mix-pan" class="cs-pan-bar" data-value="${(t.pan||0).toFixed(3)}" style="--position:${panPct}%" title="左右拖调声像（中心磁吸 · 双击居中 C）"><i class="cs-pan-center"></i><span class="cs-pan-thumb"></span><em class="mix-pan-readout">${formatPanPro(t.pan)}</em></div><button type="button" class="cs-fx-btn" id="insp-open-fx" title="打开 BOSS / Pro-Q / Soundgoodizer 音色链">FX</button></div>
  </div>`;
}
function inspector(){const t=currentTrack(),p=currentPattern(),n=p.notes.find(n=>state.notes.has(n.id));const label=trackLabel(t),family=trackFamily(t);return `<div class="inspector-head"><button class="icon-btn" id="delete-track" aria-label="删除当前声部" title="删除声部">${icon('trash')}</button><span class="head-gap"></span><button class="protect icon-btn ${t.locked?'active':''}" id="protect" title="AI 编曲时保留这一条声部" aria-label="AI 保护声部">${icon(t.locked?'lock':'unlock')}</button></div><div class="instrument-name" data-family="${family}" title="${esc(label)}">${characterPixelMotif(family)}${icon(t.instrument)}<span>${esc(label)}</span></div>${inspectorChannelStrip(t)}${t.kind==='vocal'?vocalFields(t):(t.kind==='audio'?audioFields(t):(t.kind==='sampler'?samplerFields(t):t.synth?`<div class="field synth-inspector"><b>${esc(t.synth.name)}</b><button class="small-btn" id="open-synth" title="编辑模块与声音" aria-label="编辑模块与声音">${icon('workshop')}</button><small>${icon('workshop')}${t.synth.nodes.length}${icon('solo')}${t.synth.voiceLimit}</small></div>`:instrumentFields(t)))}${(n||state.notes.size)?`<div class="note-details"><div title="音高">${icon('music')}<b>${n?noteName(n.pitch):'—'}</b></div><div title="时值 / 拍">${icon('clock')}<b>${n?+n.duration.toFixed(3):'—'}</b></div><div title="力度">${icon('comp')}<b>${n?Math.round(n.velocity*127):'—'}</b></div><div title="已选音符">${icon('check')}<b>${String(state.notes.size).padStart(2,'0')}</b></div></div>`:''}${automationFields(t)}`;}
function pianoRuler(){
  if(!hasCustomMeter(project))return Array.from({length:Math.ceil(editorLength()/4)},(_,i)=>`<span class="piano-bar" style="left:${i*4*state.beatWidth}px;width:${4*state.beatWidth}px">${i+1}</span>`).join('');
  const {bars}=buildBarTable(project),clipOff=currentClip()?.start||0,len=editorLength();
  const out=[];
  for(const b of bars){
    const localStart=b.startBeat-clipOff;
    if(localStart>=len)break;
    if(localStart+b.length<=0)continue;
    out.push(`<span class="piano-bar" style="left:${localStart*state.beatWidth}px;width:${b.length*state.beatWidth}px">${b.bar+1}</span>`);
  }
  return out.join('');
}
function pianoRows(){const isChr=scaleId(project.scale)==='chromatic';const pat=currentPattern();const written=new Set(),selectedPitches=new Set();for(const n of (pat?.notes||[])){const pr=Math.round(n.pitch);written.add(pr);if(state.notes.has(n.id))selectedPitches.add(pr);}return Array.from({length:128},(_,i)=>{const pitch=127-i,deg=scaleDegreeInfo(pitch,project.root,project.scale);const degStyle=deg.inScale&&!isChr?`;--deg-color:${deg.color}`:'';return `<div class="pitch-row ${[1,3,6,8,10].includes(pitch%12)?'black':''} ${deg.isRoot&&!isChr?'root-row':''} ${deg.inScale?'in-scale-row':'out-scale'} ${pitch%12===0?'octave':''} ${written.has(pitch)?'has-notes':''} ${selectedPitches.has(pitch)?'row-selected':''}" data-pitch-row="${pitch}" style="top:${i*18}px${degStyle}"></div>`;}).join('');}
// 幽灵音符（其它声部）的事件表：按 revision/轨道/片段缓存，
// 拖拽过程中不变，避免每帧重建几千个对象。
let ghostCache={key:'',events:[]};
function ghostEvents(){
  const key=[state.revision,state.trackId,state.clipId,state.patternId,state.ghost?1:0].join(':');
  if(ghostCache.key!==key)ghostCache={key,events:state.ghost?eventsForProject(project,{includeMuted:true}):[]};
  return ghostCache.events;
}
// 所有“读布局”的取值都集中在写之前做：写一半再去读 scrollLeft 会逼出一次完整重排。
function viewSnapshot(){
  const scroll=$('piano-scroll'),arrange=$('arrange-scroll');
  return {left:scroll?scroll.scrollLeft:0,width:scroll?scroll.clientWidth:1200,arrangeTop:arrange?arrange.scrollTop:0};
}
const MAX_WINDOW_NOTES=1500;
// 可见窗口：拍范围 + 音高范围，各自带一屏多的余量，滚动时不会看到空档。
function noteWindow(){
  const scroll=$('piano-scroll');
  if(!scroll)return null;
  const width=state.beatWidth,keyboard=54;
  const left=scroll.scrollLeft,top=scroll.scrollTop;
  const viewWidth=scroll.clientWidth||1000,viewHeight=scroll.clientHeight||600;
  const marginX=Math.max(viewWidth*.35,width*4),marginY=viewHeight*.4;
  return {
    fromBeat:Math.max(0,(left-keyboard-marginX)/width),
    toBeat:(left-keyboard+viewWidth+marginX)/width,
    fromPitch:clamp(127-Math.ceil((top+viewHeight+marginY)/18),0,127),
    toPitch:clamp(127-Math.floor((top-marginY)/18),0,127)
  };
}
// 只挂载当前活动轨道可见窗口内的音符；所有背景幽灵音符与多拍号网格由 High-DPI #piano-canvas 绘制，DOM 零负担。
function pianoNotes(){
  const view=noteWindow();
  if(!view)return '';
  const pattern=currentPattern();
  const parts=[];
  let count=0;
  for(const note of pattern.notes){
    if(note.pitch<view.fromPitch||note.pitch>view.toPitch)continue;
    if(note.start+note.duration<view.fromBeat||note.start>view.toBeat)continue;
    parts.push(noteHTML(note));
    if(++count>MAX_WINDOW_NOTES)break;
  }
  return parts.join('');
}
// 手势进行中只改已挂载音符的几何（就几百个），松手后再按新窗口补挂/卸载。
function relayoutMountedNotes(){
  const width=state.beatWidth;
  for(const node of document.querySelectorAll('#note-layer .note')){
    const beat=Number(node.dataset.beat),duration=Number(node.dataset.dur);
    if(!Number.isFinite(beat)||!Number.isFinite(duration))continue;
    const box=Math.max(4,duration*width-1);
    node.style.left=beat*width+'px';
    node.style.width=box+'px';
    const span=node.firstElementChild;
    if(span&&span.tagName==='SPAN')span.style.display=box>LABEL_MIN?'':'none';
  }
}
let noteWindowTimer=0;
function settleNoteWindow(){
  clearTimeout(noteWindowTimer);
  noteWindowTimer=setTimeout(()=>{noteWindowTimer=0;renderNoteLayer();paintLane();},150);
}
let lastCanvasStats={arrange:{drawnClips:0,drawnNotes:0},piano:{drawnGhosts:0,drawnBars:0}};
function repaintArrangeCanvas(){
  const canvas=$('arrange-canvas'),scrollEl=$('arrange-scroll'),lanesEl=$('track-lanes');
  if(!canvas||!scrollEl||!lanesEl)return;
  lastCanvasStats.arrange=paintArrangeCanvas({
    canvas,scrollEl,lanesEl,project,
    timelineBeat:state.timelineBeat,
    rowHeight:arrangeRowHeight(),
    audioBuffers:audio?.audioLibrary?.buffers||null
  });
}
function repaintPianoCanvas(){
  const canvas=$('piano-canvas'),scrollEl=$('piano-scroll'),gridEl=$('note-grid');
  if(!canvas||!scrollEl||!gridEl)return;
  const pat=currentPattern();
  lastCanvasStats.piano=paintPianoCanvas({
    canvas,scrollEl,gridEl,project,
    beatWidth:state.beatWidth,
    keyWidth:currentTrack()?.instrument==='drums'?126:98,
    patternLength:pat?.length||16,
    clipOffset:currentClip()?.start||0,
    trackId:state.trackId,
    showGhost:Boolean(state.ghost),
    ghostEvents:state.ghost?ghostEvents():[]
  });
}
function renderNoteLayer(){
  const layer=$('note-layer');
  if(!layer)return;
  layer.innerHTML=pianoNotes();
  repaintPianoCanvas();
}
function noteHTML(n,ghost=false,ghostInfo=null){
  const width=Math.max(4,n.duration*state.beatWidth-1);
  const track=currentTrack();
  const vocal=(n.kind==='vocal')||(!ghost&&track.kind==='vocal');
  const isDrum=!ghost&&track.instrument==='drums';
  const art=!ghost&&n.articulation&&n.articulation!=='normal'?articulationInfo(n.articulation):null;
  const baseLabel=vocal?(n.lyric||'…'):(isDrum?(drumRowInfo(n.pitch).short||noteName(n.pitch)):noteName(n.pitch));
  const label=art?.badge?`${baseLabel} · ${art.badge}`:baseLabel;
  const attr=ghost?'':` data-note="${n.id}"${art?` data-articulation="${art.id}"`:''} role="button" aria-label="音符 ${noteName(n.pitch)}${art?`（${art.name}）`:''}，第 ${+(n.start+1).toFixed(3)} 拍，时值 ${+n.duration.toFixed(3)} 拍${vocal?'，双击填词':''}"${vocal?' title="双击填词（任意语言）"':art?` title="${esc(art.name)}（${esc(art.en)}）"`:''}`;
  // 背景声部（幽灵音符）用「它自己那条声部」的颜色，而不是统一一种褐色
  const ghostStyle=ghost&&ghostInfo?`--ghost-color:${ghostInfo.color};`:'';
  const ghostTitle=ghost&&ghostInfo?.name?` title="${esc(ghostInfo.name)}"`:'';
  return `<div class="note ${ghost?'ghost':state.notes.has(n.id)?'selected':''}"${attr}${ghostTitle} data-beat="${n.start}" data-dur="${n.duration}" style="left:${n.start*state.beatWidth}px;top:${(127-n.pitch)*18+1}px;width:${width}px;${ghostStyle}opacity:${ghost?1:.55+n.velocity*.45}">${ghost?'':`<span${width>LABEL_MIN?'':' style="display:none"'}>${esc(label)}</span><div class="note-edge left"></div><div class="note-edge"></div>`}</div>`;
}
function lanePoints(){
  const pattern=currentPattern();
  const lane=state.controllerLane;
  if(lane==='pitchBend')return pattern.pitchBend||[];
  if(lane.startsWith('cc'))return pattern.cc?.[lane.slice(2)]||[];
  return [];
}
const LANE_HEIGHT=60; // 与 .velocity 高度匹配：78 - 上 8 - 下 10
const LABEL_MIN=30; // 音名放得下的最小音符宽度（内边距 + 三字符）
function hashHue(text){let h=0;const value=String(text||'kithara');for(let i=0;i<value.length;i++)h=(h*31+value.charCodeAt(i))%360;return h;}
// 像素风歌姬头像：不打包任何第三方形象，用当前声库名做色相，一眼能认出是谁。
function singerAvatarMarkup(){
  const bank=state.voicebank;
  const ready=Boolean(bank);
  const hue=ready?hashHue(bank.name):42;
  if(ready){const index=hashHue(bank.name)%18;return `<span class="singer-face" style="background-position:${-index*36}px 0" role="img" aria-label="像素风声库头像"></span>`;}
  const hair=`hsl(${hue} 52% 44%)`,hairDark=`hsl(${hue} 52% 30%)`,cloth=`hsl(${hue} 38% 26%)`;
  const face=ready?'#efd6b4':'#6d6252',ink=ready?'#2a2118':'#413a30';
  return `<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">
    <rect x="3" y="12" width="10" height="4" fill="${cloth}"/>
    <rect x="1" y="5" width="2" height="7" fill="${hairDark}"/>
    <rect x="13" y="5" width="2" height="7" fill="${hairDark}"/>
    <rect x="4" y="3" width="8" height="2" fill="${hair}"/>
    <rect x="3" y="4" width="10" height="3" fill="${hair}"/>
    <rect x="4" y="5" width="8" height="7" fill="${face}"/>
    <rect x="4" y="5" width="8" height="2" fill="${hair}"/>
    <rect x="5" y="7" width="2" height="2" fill="${ink}"/>
    <rect x="9" y="7" width="2" height="2" fill="${ink}"/>
    <rect x="7" y="10" width="2" height="1" fill="${ink}"/>
    <rect x="4" y="2" width="8" height="1" fill="${hairDark}"/>
    <rect x="2" y="6" width="1" height="3" fill="var(--px-accent)"/>
    <rect x="13" y="6" width="1" height="3" fill="var(--px-accent)"/>
  </svg>`;
}
function laneName(id){return CONTROLLER_LANES.find(lane=>lane.id===id)?.name||'力度';}
function laneMenuMarkup(){
  if(!state.laneOpen)return '';
  return `<div class="lane-menu" role="menu">${CONTROLLER_LANES.map(lane=>`<button role="menuitem" class="lane-option ${state.controllerLane===lane.id?'active':''}" data-lane-pick="${lane.id}"><b>${lane.name}</b><small>${lane.en}</small></button>`).join('')}</div>`;
}
function singerTargets(){
  const pattern=currentPattern();
  if(state.notes.size)return pattern.notes.filter(note=>state.notes.has(note.id));
  const view=noteWindow();
  return pattern.notes.filter(note=>!view||(note.start+note.duration>=view.fromBeat&&note.start<=view.toBeat));
}
function singerNoteRow(note,index){
  const selected=state.notes.has(note.id);
  return `<div class="singer-row ${selected?'selected':''}" data-singer-row="${note.id}">
    <span class="singer-index">${String(index+1).padStart(2,'0')}</span>
    <span class="singer-pitch">${noteName(note.pitch)}</span>
    <span class="singer-dur">${+note.duration.toFixed(2)}</span>
    <input class="singer-lyric" data-lyric-note="${note.id}" value="${esc(note.lyric||'')}" maxlength="40" aria-label="第 ${index+1} 个音符的歌词" placeholder="歌词">
    <span class="singer-phon" title="音素（由歌词推导，声库按这些别名找发音）">${esc(normalizePhonemes(note.phonemes).map(item=>item.symbol).join('·')||phonemize(note.lyric||'',currentTrack()?.vocal?.language||'ja').slice(0,4).join('·'))||'—'}</span>
  </div>`;
}
function singerValueFor(notes,key,fallback){
  const values=notes.map(note=>key==='velocity'?note.velocity:(note[key]??fallback));
  if(!values.length)return fallback;
  return values.reduce((sum,value)=>sum+value,0)/values.length;
}
function singerCurveSvg(note,track){
  if(!note)return '';
  const duration=Math.max(0.01,note.duration*60/project.bpm);
  const [voice]=planPitchCurve([{...note,start:0,duration}],track.vocal?.style);
  const trace=Array.from({length:49},(_,i)=>[i/48*100,50-16*pitchOffsetAt(voice,duration*i/48)]);
  return `<svg class="singer-curve singer-preview-curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="合成音高预览"><path d="${singerPath(trace)}"/></svg>`;
}
function singerPath(points){
  return points.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)},${clamp(y,1,99).toFixed(2)}`).join(' ');
}
function singerCurvePath(points,key){
  const {min,max,neutral}=EXPRESSION_CURVES[key];
  return singerPath([0,...points.map(point=>point.at),1].map(at=>[at*100,(max-curveAt(points,at,neutral))/(max-min)*100]));
}
function singerCurveHandles(points,key){
  const {min,max}=EXPRESSION_CURVES[key];
  const selected=state.curvePoint?.key===key?state.curvePoint.index:-1;
  return points.map(({at,value},index)=>`<rect class="singer-curve-point ${index===selected?'selected':''}" data-singer-curve-point="${index}" x="${clamp(at*100,1.5,98.5)-1.5}" y="${clamp((max-value)/(max-min)*100,7,93)-7}" width="3" height="14" rx="1.5" ry="7" tabindex="0" role="button" aria-label="${Math.round(at*100)}%，数值 ${value}，方向键微调，Delete 删除"></rect>`).join('');
}
// 选中控制点后的精确输入（位置 % + 数值），键盘也能改。
function singerCurveInspector(points,key){
  const {min,max}=EXPRESSION_CURVES[key];
  const selected=state.curvePoint?.key===key?points[state.curvePoint.index]:null;
  const hidden=selected?'':'hidden';
  const at=selected?Math.round(selected.at*1000)/10:0;
  const value=selected?selected.value:(min+max)/2;
  return `<div class="singer-curve-inspector ${hidden}" data-curve-inspector="${key}">
    <span class="singer-curve-count">${points.length} 个控制点</span>
    <label>位置<input type="number" min="0" max="100" step="0.5" value="${at}" data-curve-at="${key}" aria-label="控制点位置百分比"></label><span class="singer-curve-unit">%</span>
    <label>数值<input type="number" min="${min}" max="${max}" step="${(max-min)/100}" value="${value}" data-curve-value="${key}" aria-label="控制点数值"></label>
    <button type="button" class="small-btn" data-curve-delete="${key}" title="删除这个控制点">删除</button>
  </div>`;
}
// 声库别名清单：把“能用什么”直接摆在音素编辑框下面，缺辅音时给出可用的替代写法。
function bankAliasInfo(){
  const entries=state.voicebank?.entries||[];
  const aliases=[];
  const seen=new Set();
  for(const entry of entries){
    const alias=String(entry?.alias||'').trim();
    if(!alias||seen.has(alias))continue;
    seen.add(alias);aliases.push(alias);
  }
  aliases.sort((a,b)=>a.localeCompare(b,'ja'));
  // CV 声库：别名都是“辅音+元音”的整体，单独写 k / s 之类会找不到
  const singles=aliases.filter(alias=>alias.length===1);
  const cvOnly=aliases.length>0&&singles.every(alias=>/^[\u3041-\u3096\u30a1-\u30f6a-z]+$/.test(alias))&&!aliases.some(alias=>/^[b-df-hj-np-tv-z]$/i.test(alias));
  return {aliases,count:aliases.length,hasAlias:name=>seen.has(name),cvOnly};
}
function singerPhonemeTiming(timing){
  return timing.spans.map(({symbol,ms,frames,exactMs})=>{
    const shown=ms==null?'—':`${ms.toFixed(1)} ms`;
    const frameText=frames==null?'':` · ${frames} 帧`;
    const drift=frames==null?'':` <i>（比例 ${exactMs.toFixed(1)} ms，差 ${(ms-exactMs>=0?'+':'')}${(ms-exactMs).toFixed(1)}）</i>`;
    return `<li><b>${esc(symbol)}</b><span>${shown}${frameText}${drift}</span></li>`;
  }).join('');
}
function singerPhonemeTimeline(phonemes,note,track){
  const samples=track.vocal?.engine!=='diffsinger'&&state.voicebank?.sample
    ? '<ul class="singer-sample-windows" aria-label="UTAU 源采样窗口"><li>正在读取源采样…</li></ul>' : '';
  if(!phonemes.length)return `<small>按歌词自动发音。应用手动音素后可编辑时长。</small>${samples}`;
  const engine=track.vocal?.engine==='diffsinger'?'diffsinger':'utau';
  const timing=phonemeTiming(phonemes,note,project.bpm,engine);
  const spans=phonemeSpans(phonemes);
  const hint=timing.frames==null
    ? (engine==='diffsinger'?'音符太短：至少要给每个音素留 1 个声学帧，合成会报错':'分配时长（每个音素一段独立窗口）')
    : `实际分配 · ${timing.frames} 个声学帧（${DIFFSINGER_FPS.toFixed(2)} 帧/秒，按帧取整）`;
  return `<div class="singer-phoneme-timeline">
    <small>${hint} · 拖动分界调整相邻音素</small>
    <div class="singer-phoneme-bar">
      ${spans.map(({symbol,from,to})=>`<span class="singer-phoneme-span" style="width:${(to-from)*100}%">${esc(symbol)}</span>`).join('')}
      ${spans.slice(0,-1).map(({symbol,to},index)=>`<button type="button" class="singer-phoneme-boundary" data-phoneme-boundary="${index}" style="left:${to*100}%" aria-label="调整 ${esc(symbol)} 与 ${esc(spans[index+1].symbol)} 的分界"></button>`).join('')}
    </div>
    <ul class="singer-phoneme-timing">${singerPhonemeTiming(timing)}</ul>
    ${samples}
  </div>`;
}
async function showSingerSampleWindows(list,note,track,bank){
  const secondsPerBeat=60/project.bpm;
  const parts=noteArticulations({ ...note, start:0, duration:note.duration*secondsPerBeat },bank.entries,track.vocal?.language);
  const context=audio.getVocalDecodeContext();
  const rows=await Promise.all(parts.map(async part=>{
    const label=esc(part.entry?.alias||part.lyric);
    if(!part.entry)return `<li><b>${label}</b><small>找不到声库别名</small></li>`;
    const sample=await bank.sample(part.entry,context);
    if(!sample?.data.length)return `<li><b>${label}</b><small>采样缺失或无法解码</small></li>`;
    const {start,end,preutterance}=sampleReadWindow(part,part.entry,sample.data.length,sample.rate);
    if(end-start<64)return `<li><b>${label}</b><small>采样区间为空</small></li>`;
    const ms=value=>(value*1000).toFixed(1);
    const path=peakEnvelope(sample.data,Math.floor(start),Math.ceil(end)-Math.floor(start),16);
    const onset=Math.min(100,Math.max(0,preutterance*sample.rate/(end-start)*100));
    return `<li data-sample-window><b>${label}</b><small>源采样 ${ms(start/sample.rate)}–${ms(end/sample.rate)} ms · 提前发声 ${ms(preutterance)} ms</small><svg viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/><line x1="${onset}" x2="${onset}" y1="0" y2="16"/></svg></li>`;
  }));
  if(list.isConnected&&state.voicebank===bank)list.innerHTML=rows.join('');
}
function singerArticulation(note,track){
  if(!note)return '';
  const phonemes=normalizePhonemes(note.phonemes);
  const bankInfo=bankAliasInfo();
  const checkAliases=track.vocal?.engine!=='diffsinger'&&bankInfo.count>0;
  const missing=checkAliases?phonemes.filter(item=>!bankInfo.hasAlias(item.symbol)).map(item=>item.symbol):[];
  const query=state.aliasQuery||'';
  const matches=bankInfo.aliases.filter(alias=>!query||alias.includes(query)).slice(0,48);
  const rows=phonemes.map(item=>`${item.symbol}${String.fromCharCode(9)}${item.weight}`).join(String.fromCharCode(10));
  const curves=Object.entries(EXPRESSION_CURVES).map(([key])=>{
    const points=normalizeCurve(note[key],key);
    return `<div class="singer-curve-editor"><header><b>${key==='pitCurve'?'PIT · 半音':'VIB · 颤音倍率'}</b>${points.length?'':'<small class="singer-curve-empty">空 · 点一下画第一个点</small>'}<button type="button" class="small-btn" data-clear-singer-curve="${key}">恢复滑杆值</button></header>
      <svg class="singer-curve singer-draw-curve" data-draw-singer-curve="${key}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="${key==='pitCurve'?'编辑音高曲线':'编辑颤音曲线'}"><line x1="0" y1="50" x2="100" y2="50" class="singer-curve-zero"/><path d="${singerCurvePath(points,key)}"/><g class="singer-curve-points">${singerCurveHandles(points,key)}</g></svg>${singerCurveInspector(points,key)}</div>`;
  }).join('');
  return `<div class="singer-section singer-articulation" data-articulation-note="${note.id}">
    <h4>发音与曲线<span>${noteName(note.pitch)} · ${+note.duration.toFixed(2)} 拍</span></h4>
    <label for="singer-phoneme-edit">音素 / 声库别名 · 时长权重</label>
    <textarea id="singer-phoneme-edit" rows="3" maxlength="2400" placeholder="k 18&#10;a 82">${esc(rows)}</textarea>
    <div class="singer-actions"><button id="singer-phoneme-apply" class="small-btn" type="button">应用音素</button></div>
    ${missing.length?`<div class="singer-warn">声库里没有这些别名：<b>${missing.map(esc).join(' ')}</b>。下面列出可用的 ${bankInfo.count} 个别名，点一下插入。</div>`:''}
    ${checkAliases&&bankInfo.cvOnly?`<small class="singer-note">CV 声库使用辅音与元音组合后的录音。可选下面的别名替代缺失的辅音。</small><div class="singer-cv-suggestions"></div>`:''}
    ${checkAliases?`<div class="singer-aliases">
      <input id="singer-alias-query" class="singer-alias-query" placeholder="筛选别名（可用 ${bankInfo.count} 个）" value="${esc(query)}" spellcheck="false">
      <div class="singer-alias-list">${matches.length?matches.map(alias=>`<button type="button" class="singer-alias ${missing.includes(alias)?'ok':''}" data-insert-alias="${esc(alias)}">${esc(alias)}</button>`).join(''):'<small>没有匹配的别名。</small>'}</div>
    </div>`:''}
    <small>每行一个音素，最后的数字为时长权重。留空并应用可恢复按歌词发音。UTAU 使用 oto 别名，DiffSinger 使用模型音素。</small>
    ${singerPhonemeTimeline(phonemes,note,track)}
    ${curves}
    <small>点击空白处加点，划过空白处绘制，拖动圆点调整。用 Delete 或右键删除圆点。</small>
  </div>`;
}
function singerPanel(){
  const track=currentTrack();
  const isVocal=track?.kind==='vocal';
  const bank=state.voicebank;
  const pattern=currentPattern();
  const view=noteWindow();
  const windowNotes=pattern.notes.filter(note=>!view||(note.start+note.duration>=view.fromBeat&&note.start<=view.toBeat)).slice(0,240);
  const targets=singerTargets();
  const focusedNote=pattern.notes.find(note=>state.notes.has(note.id))||windowNotes[0]||null;
  const style=normalizeVocalStyle(track?.vocal?.style);
  const meta=bank?`${VOCAL_LANGUAGES.find(item=>item.id===(track?.vocal?.language||'ja'))?.name||'日语'} · 自动调音就绪`:'尚未选择歌姬';
  const body=!isVocal
    ? `<div class="singer-empty">
        <p>歌姬面板只作用于歌声声部。当前是「${esc(track?.name||'声部')}」。</p>
        <button class="small-btn primary" id="singer-make-vocal">${icon('music')}把这条声部变成歌声轨</button>
      </div>`
    : `<div class="singer-section singer-preset">
        ${singerPresetField(track,'singer-preset')}
      </div>
      <div class="singer-section">
        <h4>填词<span>${pattern.notes.length} 个音符</span></h4>
        <div class="singer-bulk">
          <input id="singer-lyrics" placeholder="把歌词贴进来：用空格或换行分开，按音符顺序填入" value="">
          <button class="small-btn" id="singer-lyrics-apply" title="按顺序把每个词填到每个音符">填入</button>
        </div>
        <div class="singer-rows">${windowNotes.length?windowNotes.map(singerNoteRow).join(''):'<div class="vocal-hint">这一段还没有音符。先在钢琴窗里画几个音，再回来填词。</div>'}</div>
        <div class="singer-actions"><button class="small-btn" id="singer-breath" title="在选中音符前插入一个换气音（歌词「息」，声库没有该发音时会提示未命中）">${icon('plus')}插入换气</button><button class="small-btn" id="singer-audition" title="渲染当前片段并试听">${icon('play')}试听这一段</button></div>
        <div class="vocal-hint">歌词支持假名、罗马音、拼音与英文；点一行可以选中该音符。音素一栏显示手动音素或按歌词推导的发音候选。</div>
      </div>
      <div class="singer-section">
        <h4>表情<span>${state.notes.size?`选中 ${state.notes.size} 个`:`窗口内 ${targets.length} 个`}</span></h4>
        <label class="singer-param"><span>DYN</span><input type="range" data-singer-param="velocity" min="0" max="127" step="1" value="${Math.round(singerValueFor(targets,'velocity',.72)*127)}"><output>${Math.round(singerValueFor(targets,'velocity',.72)*127)}</output></label>
        <label class="singer-param"><span>OPE</span><input type="range" data-singer-param="open" min="0" max="100" step="1" value="${Math.round(singerValueFor(targets,'open',1)*100)}"><output>${Math.round(singerValueFor(targets,'open',1)*100)}</output></label>
        <label class="singer-param"><span>BRE</span><input type="range" data-singer-param="breath" min="0" max="100" step="1" value="${Math.round(singerValueFor(targets,'breath',0)*100)}"><output>${Math.round(singerValueFor(targets,'breath',0)*100)}</output></label>
        <label class="singer-param"><span>PIT</span><input type="range" data-singer-pit="pit" min="-2" max="2" step="0.05" value="${(singerValueFor(targets,'pit',0)).toFixed(2)}"><output>${(singerValueFor(targets,'pit',0)).toFixed(2)}</output></label>
        <label class="singer-param"><span>VIB</span><input type="range" data-singer-pit="vib" min="0" max="200" step="1" value="${Math.round(singerValueFor(targets,'vib',1)*100)}"><output>${Math.round(singerValueFor(targets,'vib',1)*100)}</output></label>
        ${singerCurveSvg(focusedNote,track)}
        <div class="vocal-hint">DYN 音量 · OPE 张口度${track.vocal?.engine==='diffsinger'?'（合成后处理）':''} · BRE 气声 · PIT 音尾弯音（半音）· VIB 颤音倍率。</div>
      </div>
      <details class="singer-pro-drawer" ${focusedNote?.phonemes?.length?'open':''}>
        <summary>高级音素与微调（默认全自动，无需手动）</summary>
        ${singerArticulation(focusedNote,track)}
      </details>
      <div class="singer-section">
        <h4>演唱<span>整条声部</span></h4>
        <label class="singer-param"><span>滑音</span><input type="range" data-track-style="portamento" min="0" max="0.3" step="0.01" value="${style.portamento??0.06}"><output>${(style.portamento??0.06).toFixed(2)} s</output></label>
        <label class="singer-param"><span>颤音</span><input type="range" data-track-style="vibratoDepth" min="0" max="1" step="0.01" value="${style.vibratoDepth??0.22}"><output>${(style.vibratoDepth??0.22).toFixed(2)}</output></label>
      </div>`;
  return `<aside class="singer-panel" id="singer-panel" aria-label="歌姬面板">
    <header class="singer-head">
      <button class="icon-btn" id="singer-close" aria-label="关闭歌姬面板" title="关闭 · Esc">${icon('close')}</button>
      <div class="singer-portrait ${bank?'':'empty'}">${singerAvatarMarkup()}</div>
      <div class="singer-title"><b>${bank?esc(bank.name):'未选择歌姬'}</b><small>${esc(meta)}</small></div>
    </header>
    ${bank?'':`<div class="singer-section"><button class="small-btn primary" id="singer-choose-bank">${icon('folder')}选择声库…</button></div>`}
    ${body}
  </aside>`;
}
function bindSingerPanel(){
  const panel=$('singer-panel');
  if(!panel)return;
  // 同步加 .open：滑入靠 CSS 动画。若用 rAF 才加类，窗口被遮挡（rAF 被节流）时面板会停在屏幕外。
  panel.classList.add('open');
  $('singer-close').onclick=()=>{state.singerOpen=false;render();};
  if($('singer-choose-bank'))$('singer-choose-bank').onclick=pickVoicebank;
  bindVocalPreset('singer-preset');
  if($('singer-make-vocal')){
    $('singer-make-vocal').onclick=()=>mutate('转为歌声轨',()=>{
      const track=currentTrack();
      track.kind='vocal';
      track.vocal={...(track.vocal||{}),language:track.vocal?.language||'ja',bankPitch:track.vocal?.bankPitch??57,style:track.vocal?.style||{...CLEAR_LEAD_STYLE}};
      for(const note of track.patterns.flatMap(pattern=>pattern.notes))if(!note.lyric)note.lyric='あ';
    });
  }
  // 逐音符歌词
  document.querySelectorAll('[data-lyric-note]').forEach(input=>{
    let lyricBefore=null;
    input.onfocus=()=>{lyricBefore=clone(project);state.notes=new Set([input.dataset.lyricNote]);syncSelection();};
    input.oninput=()=>{
      if(!lyricBefore)lyricBefore=clone(project);
      const note=currentPattern().notes.find(item=>item.id===input.dataset.lyricNote);
      if(note)note.lyric=input.value;
    };
    input.onchange=()=>{
      const note=currentPattern().notes.find(item=>item.id===input.dataset.lyricNote);
      if(!note)return;
      const before=lyricBefore||clone(project);
      lyricBefore=null;
      note.lyric=input.value.trim();
      markChanged(before,'填写歌词');
    };
  });
  // 整段填词（智能中/日/英免空格自动分词）
  if($('singer-lyrics-apply')){
    $('singer-lyrics-apply').onclick=()=>{
      const raw=String($('singer-lyrics').value||'');
      const {tokens:words,language}=tokenizeSmartLyrics(raw);
      if(!words.length){toast('先把歌词粘到输入框里。');return;}
      mutate('填入歌词',()=>{
        const notes=[...currentPattern().notes].sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
        notes.forEach((note,index)=>{if(index<words.length)note.lyric=words[index];});
        const track=currentTrack();
        if(track?.vocal)track.vocal.language=language;
        if(words.length<notes.length)toast(`已填 ${words.length} 个音符，后面 ${notes.length-words.length} 个保持原样。`);
      });
      render();
    };
  }
  // 表情滑杆：实时写模型，松手记一次撤销
  document.querySelectorAll('[data-singer-param]').forEach(input=>{
    let before=null;
    const apply=(live)=>{
      const key=input.dataset.singerParam;
      const raw=Number(input.value);
      const value=key==='velocity'?clamp(raw/127,0,1):clamp(raw/100,0,1);
      const targets=singerTargets();
      for(const note of targets){
        if(key==='velocity')note.velocity=value;
        else note[key]=value;
      }
      const out=input.parentElement.querySelector('output');
      if(out)out.textContent=String(Math.round(raw));
      audio.setProject(project);
      if(!live)return;
    };
    input.onpointerdown=()=>{before=clone(project);};
    input.oninput=()=>apply(true);
    input.onchange=()=>{const snapshot=before;before=null;if(snapshot)markChanged(snapshot,'调整歌姬表情');};
  });
  // 逐音符 PIT / VIB
  document.querySelectorAll('[data-singer-pit]').forEach(input=>{
    let before=null;
    const key=input.dataset.singerPit;
    const write=(live)=>{
      const raw=Number(input.value);
      const value=key==='pit'?clamp(raw,-2,2):clamp(raw/100,0,2);
      for(const note of singerTargets())note[key]=value;
      const out=input.parentElement.querySelector('output');
      if(out)out.textContent=key==='pit'?value.toFixed(2):String(Math.round(value*100));
      audio.setProject(project);
      if(live)return;
    };
    input.onpointerdown=()=>{before=clone(project);};
    input.oninput=()=>write(true);
    input.onchange=()=>{const snapshot=before;before=null;if(snapshot)markChanged(snapshot,'调整逐音符表情');};
  });
  const editor=panel.querySelector('[data-articulation-note]');
  const editNote=()=>currentPattern().notes.find(note=>note.id===editor?.dataset.articulationNote);
  const windowList=editor?.querySelector('.singer-sample-windows');
  const selectedNote=editNote();
  if(windowList&&selectedNote)showSingerSampleWindows(windowList,selectedNote,currentTrack(),state.voicebank).catch(()=>{
    if(windowList.isConnected)windowList.innerHTML='<li>无法读取源采样窗口。</li>';
  });
  const phonemeField=$('singer-phoneme-edit');
  const suggestions=editor?.querySelector('.singer-cv-suggestions');
  const phonemeLine=/^(\s*)(.+?)(\s+)(\d+(?:\.\d+)?(?:e[+-]?\d+)?)(\s*)$/i;
  function updateCvSuggestions(){
    if(!suggestions)return;
    const info=bankAliasInfo();
    suggestions.innerHTML=phonemeField.value.split('\n').map((line,index)=>{
      const symbol=line.match(phonemeLine)?.[2];
      if(!symbol||info.hasAlias(symbol))return '';
      const aliases=suggestCvAliases(symbol,info.aliases);
      if(!aliases.length)return '';
      return `<div><small>${esc(symbol)} 可换成</small> ${aliases.map(alias=>`<button type="button" class="singer-alias" data-replace-alias="${esc(alias)}" data-phoneme-line="${index}">${esc(alias)}</button>`).join(' ')}</div>`;
    }).join('');
  }
  if(suggestions){
    phonemeField.addEventListener('input',updateCvSuggestions);
    suggestions.onclick=event=>{
      const button=event.target.closest('[data-replace-alias]');
      if(!button)return;
      const lines=phonemeField.value.split('\n');
      const index=Number(button.dataset.phonemeLine);
      const match=lines[index]?.match(phonemeLine);
      if(!match)return;
      const [,indent,,separator,weight,suffix]=match;
      lines[index]=indent+button.dataset.replaceAlias+separator+weight+suffix;
      phonemeField.value=lines.join('\n');
      phonemeField.focus({preventScroll:true});
      updateCvSuggestions();
    };
    updateCvSuggestions();
  }
  if($('singer-alias-query')){
    const field=$('singer-alias-query');
    field.oninput=()=>{
      state.aliasQuery=field.value;
      const box=document.querySelector('.singer-alias-list');
      const info=bankAliasInfo();
      const matches=info.aliases.filter(alias=>!state.aliasQuery||alias.includes(state.aliasQuery)).slice(0,48);
      if(box)box.innerHTML=matches.length?matches.map(alias=>`<button type="button" class="singer-alias" data-insert-alias="${esc(alias)}">${esc(alias)}</button>`).join(''):'<small>没有匹配的别名。</small>';
      bindAliasInsert();
    };
  }
  const bindAliasInsert=()=>{
    document.querySelectorAll('[data-insert-alias]').forEach(button=>{
      button.onclick=()=>{
        const field=$('singer-phoneme-edit');
        if(!field)return;
        const alias=button.dataset.insertAlias;
        const weight=Math.max(1,Math.round(100/1));
        const line=`${alias} ${weight}`;
        field.value=field.value.trim()?field.value.replace(/\s*$/,'')+String.fromCharCode(10)+line:line;
        field.focus();
        field.setSelectionRange(field.value.length,field.value.length);
        updateCvSuggestions();
      };
    });
  };
  bindAliasInsert();
  const applyPhonemes=$('singer-phoneme-apply');
  if(applyPhonemes)applyPhonemes.onclick=()=>{
    const note=editNote();
    if(!note)return;
    const lines=$('singer-phoneme-edit').value.trim().split(/\n/).map(line=>line.trim()).filter(Boolean);
    const entries=lines.map(line=>{
      const fields=line.match(phonemeLine);
      return fields?{symbol:fields[2],weight:Number(fields[4])}:null;
    });
    const phonemes=normalizePhonemes(entries);
    if(phonemes.length!==lines.length){toast('每行填写别名和大于 0 的时长权重，最多 32 行。','error');return;}
    mutate('编辑音素',()=>{if(phonemes.length)note.phonemes=phonemes;else delete note.phonemes;});
  };
  const phonemeBar=editor?.querySelector('.singer-phoneme-bar');
  phonemeBar?.querySelectorAll('[data-phoneme-boundary]').forEach(button=>{
    const index=Number(button.dataset.phonemeBoundary);
    let drag=null;
    const getEdit=()=>{
      const note=editNote();
      const field=$('singer-phoneme-edit');
      if(!note)return null;
      if(field.value!==field.defaultValue){
        toast('请先应用文本框中的音素编辑。');
        return null;
      }
      return {note,spans:phonemeSpans(normalizePhonemes(note.phonemes))};
    };
    const preview=(spans,note)=>{
      const segments=phonemeBar.querySelectorAll('.singer-phoneme-span');
      const boundaries=phonemeBar.querySelectorAll('[data-phoneme-boundary]');
      spans.forEach(({from,to},i)=>{
        segments[i].style.width=`${(to-from)*100}%`;
        if(boundaries[i])boundaries[i].style.left=`${to*100}%`;
      });
      const engine=currentTrack()?.vocal?.engine==='diffsinger'?'diffsinger':'utau';
      editor.querySelector('.singer-phoneme-timing').innerHTML=singerPhonemeTiming(phonemeTiming(spans,note,project.bpm,engine));
    };
    const commit=(note,phonemes)=>{
      if(!phonemes||editNote()!==note)return;
      const scrollTop=panel.scrollTop;
      mutate('调整音素分界',()=>{note.phonemes=phonemes;});
      const updated=$('singer-panel');
      if(updated)updated.scrollTop=scrollTop;
      updated?.querySelector(`[data-phoneme-boundary="${index}"]`)?.focus({preventScroll:true});
    };
    const move=event=>{
      if(!drag||drag.id!==event.pointerId)return;
      const position=drag.spans[index].to+(event.clientX-drag.x)/drag.width;
      drag.phonemes=movePhonemeBoundary(drag.spans,index,position);
      preview(drag.phonemes?phonemeSpans(drag.phonemes):drag.spans,drag.note);
    };
    button.onpointerdown=event=>{
      if(event.button!==0||drag)return;
      const edit=getEdit();
      const width=phonemeBar.getBoundingClientRect().width;
      if(!edit||!width)return;
      button.focus({preventScroll:true});
      try{button.setPointerCapture(event.pointerId);}catch{}
      drag={...edit,id:event.pointerId,x:event.clientX,width,phonemes:null};
    };
    button.onpointermove=move;
    button.onpointerup=event=>{
      if(!drag||drag.id!==event.pointerId)return;
      move(event);
      const {note,phonemes}=drag;
      drag=null;
      commit(note,phonemes);
    };
    const cancel=event=>{
      if(!drag||drag.id!==event.pointerId)return;
      preview(drag.spans,drag.note);
      drag=null;
    };
    button.onpointercancel=cancel;
    button.onlostpointercapture=cancel;
    button.onkeydown=event=>{
      if(drag||!['ArrowLeft','ArrowRight'].includes(event.key))return;
      event.preventDefault();
      event.stopPropagation();
      const edit=getEdit();
      if(!edit)return;
      const step=(event.shiftKey?0.05:0.01)*(event.key==='ArrowLeft'?-1:1);
      commit(edit.note,movePhonemeBoundary(edit.spans,index,edit.spans[index].to+step));
    };
  });
  panel.querySelectorAll('[data-clear-singer-curve]').forEach(button=>{
    button.onclick=()=>{
      const note=editNote();
      if(note)mutate('清除表情曲线',()=>{delete note[button.dataset.clearSingerCurve];});
    };
  });
  panel.querySelectorAll('[data-draw-singer-curve]').forEach(grid=>{
    const key=grid.dataset.drawSingerCurve;
    const {min,max}=EXPRESSION_CURVES[key];
    const handles=grid.querySelector('.singer-curve-points');
    let stroke=null;
    const preview=points=>{
      grid.querySelector('path').setAttribute('d',singerCurvePath(points,key));
      handles.innerHTML=singerCurveHandles(points,key);
    };
    const commit=(note,points,label,focusIndex)=>{
      const scrollTop=panel.scrollTop;
      mutate(label,()=>{if(points.length)note[key]=points;else delete note[key];});
      const updated=$('singer-panel');
      if(updated)updated.scrollTop=scrollTop;
      if(focusIndex!==undefined)updated?.querySelector(`[data-draw-singer-curve="${key}"] [data-singer-curve-point="${focusIndex}"]`)?.focus({preventScroll:true});
    };
    const removePoint=event=>{
      const target=event.target.closest('[data-singer-curve-point]');
      const note=editNote();
      if(!target||!note||stroke)return;
      event.preventDefault();
      event.stopPropagation();
      const index=Number(target.dataset.singerCurvePoint);
      const points=normalizeCurve(note[key],key).filter((_,i)=>i!==index);
      commit(note,points,'删除曲线控制点',Math.min(index,points.length-1));
    };
    const add=event=>{
      if(!stroke||stroke.id!==event.pointerId)return;
      const box=grid.getBoundingClientRect();
      if(stroke.index!==undefined){
        const {original,index,x,y}=stroke;
        if(event.clientX===x&&event.clientY===y){
          if(stroke.adjusted)preview(original);
          stroke.adjusted=null;
          return;
        }
        const point=original[index];
        const lower=original[index-1]?.at??0;
        const upper=original[index+1]?.at??1;
        const from=index>0?lower+Math.min(1/128,(point.at-lower)/2):0;
        const to=index<original.length-1?upper-Math.min(1/128,(upper-point.at)/2):1;
        const at=clamp(point.at+(event.clientX-x)/box.width,from,to);
        const value=+clamp(point.value-(event.clientY-y)/box.height*(max-min),min,max).toFixed(3);
        stroke.adjusted=original.map((item,i)=>i===index?{at,value}:item);
        preview(stroke.adjusted);
        return;
      }
      const at=Math.round(64*clamp((event.clientX-box.left)/box.width,0,1))/64;
      const value=+(max-clamp((event.clientY-box.top)/box.height,0,1)*(max-min)).toFixed(3);
      if(!stroke.points.has(at)&&stroke.points.size>=65)return;
      const last=stroke.last;
      if(last&&last.at!==at){
        for(const position of stroke.points.keys()){
          if(position>Math.min(last.at,at)&&position<Math.max(last.at,at))stroke.points.delete(position);
        }
      }
      stroke.points.set(at,{at,value});
      stroke.last={at,value};
      preview(normalizeCurve([...stroke.points.values()],key));
    };
    grid.onpointerdown=event=>{
      const note=editNote();
      if(event.button!==0||!note||stroke)return;
      event.preventDefault();
      try{grid.setPointerCapture(event.pointerId);}catch{}
      const original=normalizeCurve(note[key],key);
      const target=event.target.closest('[data-singer-curve-point]');
      if(target){
        target.focus({preventScroll:true});
        selectPoint(Number(target.dataset.singerCurvePoint),original);
        stroke={id:event.pointerId,note,original,index:Number(target.dataset.singerCurvePoint),x:event.clientX,y:event.clientY};
        return;
      }
      selectPoint(-1,original);
      stroke={id:event.pointerId,note,points:new Map(original.map(p=>[p.at,p]))};
      add(event);
    };
    grid.onpointermove=add;
    const cancel=event=>{
      if(!stroke||stroke.id!==event.pointerId)return;
      stroke=null;
      preview(normalizeCurve(editNote()?.[key],key));
    };
    grid.onpointercancel=cancel;
    grid.onlostpointercapture=cancel;
    grid.onpointerup=event=>{
      if(!stroke||stroke.id!==event.pointerId)return;
      add(event);
      const {note,index,adjusted,points}=stroke;
      stroke=null;
      if(editNote()!==note)return;
      if(points)commit(note,normalizeCurve([...points.values()],key),'绘制表情曲线');
      else if(adjusted){commit(note,adjusted,'移动曲线控制点',index);selectPoint(index,adjusted);}
    };
    grid.oncontextmenu=removePoint;
    // 选中控制点：显示精确输入框，并把焦点留在手柄上
    function selectPoint(index,points){
      state.curvePoint=index>=0?{key,index}:null;
      handles.querySelectorAll('[data-singer-curve-point]').forEach(node=>{
        node.classList.toggle('selected',Number(node.dataset.singerCurvePoint)===index);
      });
      const inspector=panel.querySelector(`[data-curve-inspector="${key}"]`);
      if(!inspector)return;
      const point=index>=0?points[index]:null;
      inspector.classList.toggle('hidden',!point);
      const atField=inspector.querySelector(`[data-curve-at="${key}"]`);
      const valueField=inspector.querySelector(`[data-curve-value="${key}"]`);
      const count=inspector.querySelector('.singer-curve-count');
      if(count)count.textContent=`${points.length} 个控制点`;
      if(point&&atField)atField.value=String(Math.round(point.at*1000)/10);
      if(point&&valueField)valueField.value=String(point.value);
    }
    const movePoint=(index,deltaAt,deltaValue,label)=>{
      const note=editNote();
      const points=normalizeCurve(note?.[key],key);
      const point=points[index];
      if(!note||!point)return;
      const {min,max}=EXPRESSION_CURVES[key];
      const lower=points[index-1]?.at??0;
      const upper=points[index+1]?.at??1;
      const at=clamp(point.at+deltaAt,Math.max(0,lower+1/256),Math.min(1,upper-1/256));
      const value=+clamp(point.value+deltaValue,min,max).toFixed(3);
      const next=points.map((item,i)=>i===index?{at,value}:item);
      commit(note,next,label,index);
      selectPoint(index,next);
    };
    grid.onkeydown=event=>{
      if(event.key==='Delete'||event.key==='Backspace'){removePoint(event);return;}
      const target=event.target.closest('[data-singer-curve-point]');
      if(!target)return;
      const index=Number(target.dataset.singerCurvePoint);
      const {min,max}=EXPRESSION_CURVES[key];
      const coarse=event.shiftKey;
      const stepAt=(coarse?4:1)/64;
      const stepValue=(max-min)*(coarse?4:1)/64;
      const moves={
        ArrowLeft:[-stepAt,0,'左移控制点'],
        ArrowRight:[stepAt,0,'右移控制点'],
        ArrowUp:[0,stepValue,'提高控制点数值'],
        ArrowDown:[0,-stepValue,'降低控制点数值']
      };
      const move=moves[event.key];
      if(!move)return;
      event.preventDefault();
      movePoint(index,move[0],move[1],move[2]);
    };
    // 精确输入
    panel.querySelectorAll(`[data-curve-at="${key}"],[data-curve-value="${key}"]`).forEach(field=>{
      field.onchange=()=>{
        const note=editNote();
        const index=state.curvePoint?.key===key?state.curvePoint.index:-1;
        const points=normalizeCurve(note?.[key],key);
        const point=points[index];
        if(!note||!point)return;
        const {min,max}=EXPRESSION_CURVES[key];
        const lower=points[index-1]?.at??0;
        const upper=points[index+1]?.at??1;
        const next=points.map((item,i)=>{
          if(i!==index)return item;
          if(field.dataset.curveAt===key)return {...item,at:clamp(Number(field.value)/100,Math.max(0,lower+1/256),Math.min(1,upper-1/256))};
          return {...item,value:+clamp(Number(field.value),min,max).toFixed(3)};
        });
        commit(note,next,'精确调整曲线控制点',index);
        selectPoint(index,next);
      };
    });
    const deleteButton=panel.querySelector(`[data-curve-delete="${key}"]`);
    if(deleteButton)deleteButton.onclick=()=>{
      const note=editNote();
      const index=state.curvePoint?.key===key?state.curvePoint.index:-1;
      const points=normalizeCurve(note?.[key],key);
      if(!note||index<0||!points[index])return;
      const next=points.filter((_,i)=>i!==index);
      state.curvePoint=null;
      commit(note,next,'删除曲线控制点',Math.min(index,next.length-1));
      selectPoint(-1,next);
    };
  });
  // 插入换气
  if($('singer-breath')){
    $('singer-breath').onclick=()=>{
      const pattern=currentPattern();
      const anchor=pattern.notes.find(note=>state.notes.has(note.id))||[...pattern.notes].sort((a,b)=>a.start-b.start)[0];
      if(!anchor){toast('先在这一段画几个音。');return;}
      const gap=Math.max(.125,Math.min(.5,(state.grid||.25)));
      const start=Math.max(0,anchor.start-gap);
      mutate('插入换气',()=>{
        pattern.notes.push({id:uid(),start,pitch:clamp(anchor.pitch-2,0,127),duration:gap,velocity:.42,lyric:'息',breath:0.85,open:0.5});
      });
      toast('已插入换气音「息」· 声库没有这个发音时会在渲染提示里说明');
    };
  }
  // 试听当前片段
  if($('singer-audition')){
    $('singer-audition').onclick=async()=>{
      const button=$('singer-audition');
      if(button.disabled)return;
      button.disabled=true;
      try{await auditionVocalClip();}catch(error){errorMessage(error);}finally{if($('singer-audition'))$('singer-audition').disabled=false;}
    };
  }
  // 滑音 / 颤音
  document.querySelectorAll('[data-track-style]').forEach(input=>{
    let before=null;
    input.onpointerdown=()=>{before=clone(project);};
    input.oninput=()=>{
      const track=currentTrack();
      track.vocal={...(track.vocal||{}),style:{...(track.vocal?.style||{}),[input.dataset.trackStyle]:Number(input.value)}};
      const out=input.parentElement.querySelector('output');
      if(out)out.textContent=input.dataset.trackStyle==='portamento'?`${Number(input.value).toFixed(2)} s`:Number(input.value).toFixed(2);
      audio.setProject(project);
    };
    input.onchange=()=>{const snapshot=before;before=null;if(snapshot)markChanged(snapshot,'调整演唱风格');};
  });
}
async function auditionVocalClip(){
  const track=currentTrack(),clip=currentClip();
  if(track?.kind!=='vocal'||!clip)throw new Error('当前片段不是歌声片段。');
  const engine=track.vocal?.engine;
  if(!state.voicebank&&!['diffsinger','builtin','vocaloid'].includes(engine)){
    await ensureVoicebankForProject().catch(()=>{});
  }
  const snapshot=clone(project);
  const target=snapshot.tracks.find(item=>item.id===track.id);
  if(!state.voicebank&&!['diffsinger','builtin','vocaloid'].includes(target.vocal?.engine)){
    // 仅在试听快照中兜底内置歌姬，不擅自改写原轨道引擎配置
    target.vocal={...(target.vocal||{}),engine:'builtin',singerId:target.vocal?.singerId||'harmonia-sora'};
  }
  target.clips=[{...target.clips.find(item=>item.id===clip.id)}];
  const pattern=target.patterns.find(item=>item.id===clip.patternId);
  if(!pattern?.notes.length)throw new Error('这一段还没有音符。');
  toast('正在渲染试听…');
  const segments=await buildVocalSegmentsForExport({...snapshot,tracks:[target]});
  const segment=segments.find(item=>item.trackId===target.id);
  if(!segment){toast('没有渲染出音频：检查声库与歌词。','error');return;}
  const ctx=await audio.ensure();
  audio.stop();
  const source=ctx.createBufferSource();
  source.buffer=segment.buffer;
  const gain=ctx.createGain();
  gain.gain.value=Math.min(1,target.gain??1);
  source.connect(gain).connect(ctx.destination);
  source.start();
  const misses=audio.vocalInfo?.misses??0;
  toast(misses?`试听中 · ${misses} 个音符没命中发音`:'试听中 · 这一段');
}
function openSingerPanel(){
  if(!state.voicebank&&currentTrack()?.vocal?.engine!=='diffsinger'&&currentTrack()?.vocal?.engine!=='builtin'){
    state.lowerTab='vocal';
    render();
    return;
  }
  state.singerOpen=true;
  // 歌姬面板与混音台都是浮层：同时打开时面板会压住左侧推子，所以两者互斥。
  state.mixerOpen=false;
  render();
}
function velocityBars(){
  const lane=state.controllerLane;
  if(lane==='velocity'){
    const view=noteWindow();
    if(!view)return '';
    return currentPattern().notes.filter(n=>n.start+n.duration>=view.fromBeat&&n.start<=view.toBeat).map(n=>`<div class="velocity-bar ${state.notes.has(n.id)?'selected':''}" data-beat="${n.start}" style="left:${n.start*state.beatWidth+2}px;height:${(n.velocity*LANE_HEIGHT).toFixed(1)}px"></div>`).join('');
  }
  const points=lanePoints();
  if(!points.length)return `<div class="lane-empty">这一条还没有数据 · 在下方拖动即可绘制</div>`;
  return points.map(point=>{
    const x=point.start??point.beat;
    if(lane==='pitchBend'){
      const half=LANE_HEIGHT/2;
      const height=Math.max(3,Math.abs(point.value)*half);
      const top=half-point.value*half;
      return `<div class="cc-point bend" data-beat="${x}" style="left:${x*state.beatWidth}px;top:${top}px;height:${height}px"></div>`;
    }
    const height=Math.max(3,(point.value/127)*LANE_HEIGHT);
    return `<div class="cc-point" data-beat="${x}" style="left:${x*state.beatWidth}px;height:${height}px"></div>`;
  }).join('');
}
function paintNotes(list){
  const layer=$('note-layer');
  if(!layer)return;
  for(const note of list){
    const element=layer.querySelector(`[data-note="${note.id}"]`);
    if(!element)continue;
    const box=Math.max(4,note.duration*state.beatWidth-1);
    element.style.left=note.start*state.beatWidth+'px';
    element.style.top=(127-note.pitch)*18+1+'px';
    element.style.width=box+'px';
    element.dataset.beat=String(note.start);
    element.dataset.dur=String(note.duration);
    const label=element.querySelector('span');
    if(label)label.style.display=box>LABEL_MIN?'':'none';
  }
}
function syncSelection(){
  const layer=$('note-layer');
  if(!layer)return;
  for(const element of layer.querySelectorAll('[data-note]')){
    const on=state.notes.has(element.dataset.note);
    if(element.classList.contains('selected')!==on)element.classList.toggle('selected',on);
  }
}
function paintLane(){if($('velocity-layer'))$('velocity-layer').innerHTML=velocityBars();}
function refreshNotes(){renderNoteLayer();if($('velocity-layer'))$('velocity-layer').innerHTML=velocityBars();if($('track-lanes')){$('track-lanes').innerHTML=trackLanes();repaintArrangeCanvas();}}
let noteScrollFrame=0;
function scheduleNoteWindow(){
  if(noteScrollFrame)return;
  noteScrollFrame=requestAnimationFrame(()=>{noteScrollFrame=0;renderNoteLayer();repaintArrangeCanvas();});
}
// 播放跟随：视口尺寸缓存起来，避免每帧为了判断“播放头在不在视野内”去读布局
const pianoViewport={left:0,width:1200};
let lastPianoTouch=0;
function followPlayhead(x){
  if(!audio.running)return;
  if(performance.now()-lastPianoTouch<1500)return;
  const scroll=$('piano-scroll');
  if(!scroll)return;
  const keyboard=keyLaneWidth();
  const viewLeft=pianoViewport.left+keyboard;
  const viewRight=pianoViewport.left+pianoViewport.width;
  if(x>=viewLeft+32&&x<=viewRight-72)return;
  scroll.scrollLeft=Math.max(0,x-keyboard-pianoViewport.width*.22);
}
function syncScroll(view){
  if(view&&typeof view.left!=='number')view=null;
  const p=$('piano-scroll');
  if(p){
    const left=view?view.left:p.scrollLeft;
    pianoViewport.left=left;
    pianoViewport.width=(view?view.width:p.clientWidth)||pianoViewport.width;
    $('piano-ruler-inner').style.transform=`translateX(${-left}px)`;
    $('velocity-inner').style.transform=`translateX(${-left}px)`;
    scheduleNoteWindow();
  }
  const a=$('arrange-scroll');
  if(a){$('track-rows').style.transform=`translateY(${-(view?view.arrangeTop:a.scrollTop)}px)`;repaintArrangeCanvas();}
}
function updateStatus(){if($('save-status'))$('save-status').textContent=state.savedText;}
let lastFlashBeat=-1;
function flashTempoBox(accent){
  const box=$('tempo-box');
  if(!box)return;
  box.classList.remove('beat','accent');
  void box.offsetWidth;
  box.classList.add('beat');
  if(accent)box.classList.add('accent');
  clearTimeout(flashTempoBox.timer);
  flashTempoBox.timer=setTimeout(()=>{box.classList.remove('beat','accent');},Math.min(160,Math.max(70,(60/project.bpm)*1000*0.5)));
}
function updatePlayheads(){const beat=audio.position;
  // 用视觉方式打拍子：整拍变化时让 BPM 方框闪一下，小节头更亮
  if(audio.running){const whole=Math.floor(beat+1e-6);if(whole!==lastFlashBeat){lastFlashBeat=whole;flashTempoBox(whole%4===0);}}
  else if(lastFlashBeat!==-1){lastFlashBeat=-1;$('tempo-box')?.classList.remove('beat','accent');}
if($('timecode'))$('timecode').textContent=formatTimecode(project,beat);if($('arrange-playhead'))$('arrange-playhead').style.left=beat*state.timelineBeat+'px';const p=currentPattern(),clip=currentClip();let relative=clip?beat-clip.start:beat;if(relative<0||relative>= (clip?.length||p.length)){$('piano-playhead')?.classList.add('hidden');}else{relative%=p.length;const line=$('piano-playhead');line?.classList.remove('hidden');if(line){const x=relative*state.beatWidth;line.style.left=x+'px';followPlayhead(x);}}}


// ——— 钢琴窗缩放：--beat-width 驱动网格，音符/标尺原地重排，不做整体重绘 ———
const BEAT_MIN=14,BEAT_MAX=132;
let zoomFrame=0,pendingZoom=null;
function updateHoverCell(){
  const cell=$('hover-cell');
  if(!cell)return;
  if(!state.hover){cell.classList.add('hidden');return;}
  const step=state.grid||.25;
  cell.classList.remove('hidden');
  cell.style.left=Math.floor(state.hover.beat/step)*step*state.beatWidth+'px';
  cell.style.top=(127-state.hover.pitch)*18+'px';
  cell.style.width=step*state.beatWidth+'px';
  cell.style.height='18px';
}
// 缩放的代价全在“给每个音符写 left/width”。只写视口内的，滚出来的在 catchUpNotes 补。
function paintBeatGrid(width){
  const vertical=$('note-grid')?.querySelector('.vertical-grid');
  if(vertical)vertical.style.backgroundSize=`${width/4}px 100%,${width}px 100%,${width*4}px 100%`;
  const ruler=$('piano-ruler-inner');
  if(ruler)ruler.style.backgroundSize=`${width}px 7px`;
  const lane=$('velocity-inner');
  if(lane)lane.style.backgroundSize=`${width}px 100%`;
}
function relayoutPiano(view){
  const width=state.beatWidth,length=editorLength(),pattern=currentPattern();
  const grid=$('note-grid');
  if(!grid)return;
  const keyW=currentTrack()?.instrument==='drums'?126:98;
  grid.style.width=Math.max(length*width,686)+'px';
  const content=grid.closest('.piano-content');
  if(content)content.style.width=Math.max(length*width+keyW,740)+'px';
  const lane=$('velocity-inner');
  if(lane)lane.style.width=Math.max(pattern.length*width,686)+'px';
  document.querySelectorAll('#piano-ruler-inner .piano-bar').forEach((bar,index)=>{
    bar.style.left=index*4*width+'px';
    bar.style.width=4*width+'px';
  });
  paintBeatGrid(width);
  renderNoteLayer();
  const end=document.querySelector('.pattern-end');
  if(end)end.style.left=pattern.length*width+'px';
  const laneEnd=document.querySelector('.velocity-end');
  if(laneEnd)laneEnd.style.left=pattern.length*width+'px';
  updateHoverCell();
  updatePlayheads();
  syncLoopOverlay();
  syncScroll(view);
}
function applyBeatWidth(next,anchorBeat){
  const width=clamp(Number(next)||state.beatWidth,BEAT_MIN,BEAT_MAX);
  if(Math.abs(width-state.beatWidth)<.01)return;
  const view=viewSnapshot();
  const previous=state.beatWidth;
  state.beatWidth=width;
  relayoutPiano(view);
  const scroll=$('piano-scroll');
  if(scroll&&Number.isFinite(anchorBeat))scroll.scrollLeft=view.left+anchorBeat*(width-previous);
  settleNoteWindow();
  const slider=$('zoom');
  // 正在拖这根滑杆时不要回写数值（会和手指抢位置）
  if(slider&&document.activeElement!==slider){
    slider.value=String(Math.round(width));
    slider.setAttribute('aria-valuetext',Math.round(width)+' 像素／拍');
  }
}
function scheduleZoom(next,anchorBeat){
  pendingZoom={next,anchorBeat};
  if(zoomFrame)return;
  zoomFrame=requestAnimationFrame(()=>{
    zoomFrame=0;
    const job=pendingZoom;pendingZoom=null;
    if(job)applyBeatWidth(job.next,job.anchorBeat);
  });
}
function beatAtClientX(clientX){
  const grid=$('note-grid');
  if(!grid)return 0;
  const rect=grid.getBoundingClientRect();
  return clamp((clientX-rect.left)/state.beatWidth,0,editorLength());
}
function viewportCenterBeat(){
  const scroll=$('piano-scroll');
  if(!scroll)return 0;
  return beatAtClientX(scroll.getBoundingClientRect().left+scroll.clientWidth/2);
}
function fitPianoZoom(){
  const scroll=$('piano-scroll');
  if(!scroll)return;
  const usable=Math.max(160,scroll.clientWidth-64);
  applyBeatWidth(usable/Math.max(1,currentPattern().length),viewportCenterBeat());
}
// —— 剪刀：在播放头处切开当前片段里的音符 ——
function splitAtPlayhead(){
  const pattern=currentPattern();
  if(!pattern){return;}
  const local=patternBeat(audio.position);
  if(!(local>0.001&&local<pattern.length-0.001)){toast('先把播放头放到片段中间，再按剪刀。');return;}
  let pieces=0;
  mutate('剪切音符',()=>{
    const added=[];
    for(const note of [...pattern.notes]){
      if(local>note.start+1e-6&&local<note.start+note.duration-1e-6){
        added.push({...note,id:uid(),start:local,duration:note.start+note.duration-local});
        note.duration=local-note.start;
        pieces++;
      }
    }
    pattern.notes.push(...added);
  });
  if(pieces)toast(`已切开 ${pieces} 个音符 · 第 ${(local+1).toFixed(2)} 拍`);
}

// —— 双击标尺改小节数 ——
function editBars(){
  const last=Math.max(4,...project.tracks.flatMap(t=>t.clips.map(c=>c.start+c.length)));
  const dialog=openModal('小节数',`<p>当前 ${project.bars} 小节（4/4 拍）。改小会受已有片段限制。</p><label for="bars-input">小节数</label><input id="bars-input" type="number" min="1" max="256" value="${project.bars}"><div class="modal-error" id="bars-error"></div>`,`<button id="bars-cancel">取消</button><button class="primary" id="bars-apply">应用</button>`);
  const apply=()=>{
    const requested=clamp(Math.round(Number($('bars-input').value)||project.bars),1,256);
    if(requested*4<last){$('bars-error').textContent='还有片段在这个范围之后，请先移动或缩短片段。';return;}
    dialog.close();
    mutate('修改工程长度',()=>{project.bars=requested;});
  };
  $('bars-cancel').onclick=()=>dialog.close();
  $('bars-apply').onclick=apply;
  $('bars-input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply();}});
  setTimeout(()=>{$('bars-input')?.focus();$('bars-input')?.select();},30);
}

// —— 编排区（中段）触控板双指捏合缩放时间轴 ——
let arrangeZoomFrame=0,arrangeZoomJob=null;
function scheduleArrangeZoom(next,clientX){
  arrangeZoomJob={next,clientX};
  if(arrangeZoomFrame)return;
  arrangeZoomFrame=requestAnimationFrame(()=>{
    arrangeZoomFrame=0;
    const job=arrangeZoomJob;arrangeZoomJob=null;
    if(!job)return;
    const host=$('arrange-scroll');
    if(!host)return;
    const rect=host.getBoundingClientRect();
    const beat=(job.clientX-rect.left+host.scrollLeft)/state.timelineBeat;
    state.timelineBeat=clamp(Math.round(job.next),8,90);
    render();
    host.scrollLeft=Math.max(0,beat*state.timelineBeat-(job.clientX-rect.left));
  });
}
function bindArrangeZoom(){
  const host=$('arrange-scroll');
  if(!host)return;
  host.addEventListener('wheel',event=>{
    if(!event.ctrlKey&&!event.metaKey)return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?720:1;
    const delta=clamp(event.deltaY*unit,-64,64);
    if(!delta)return;
    scheduleArrangeZoom(state.timelineBeat*Math.exp(-delta*.011),event.clientX);
  },{passive:false});
}

function bindPianoZoom(){
  const host=$('piano-scroll');
  if(!host)return;
  host.addEventListener('pointerdown',()=>{lastPianoTouch=performance.now();},{passive:true});
  // 触控板两指捏合 = ctrl+wheel；⌘+滚轮同理。锚点钉住指针下的那一拍。
  host.addEventListener('wheel',event=>{
    lastPianoTouch=performance.now();
    if(!event.ctrlKey&&!event.metaKey)return;
    event.preventDefault();
    const unit=event.deltaMode===1?16:event.deltaMode===2?720:1;
    const delta=clamp(event.deltaY*unit,-64,64);
    if(!delta)return;
    scheduleZoom(state.beatWidth*Math.exp(-delta*.011),beatAtClientX(event.clientX));
  },{passive:false});
}

// 滑槽“填满”视觉：横向从左填、纵向从下填、声像从中心向一侧填。
function syncRangeFill(input){
  if(!input||input.type!=='range')return;
  const min=Number(input.min||0),max=Number(input.max||100);
  const raw=Number(input.value);
  if(!Number.isFinite(raw)||max<=min)return;
  const ratio=clamp((raw-min)/(max-min),0,1);
  if(input.dataset.fill==='center'){
    const center=(0-min)/(max-min);
    const from=Math.min(center,ratio),to=Math.max(center,ratio);
    input.style.setProperty('--fill-start',(from*100).toFixed(2)+'%');
    input.style.setProperty('--fill-end',(to*100).toFixed(2)+'%');
  }else{
    input.style.setProperty('--fill-start','0%');
    input.style.setProperty('--fill-end',(ratio*100).toFixed(2)+'%');
  }
}
function syncAllRangeFills(){
  document.querySelectorAll('input[type=range]').forEach(syncRangeFill);
}
document.addEventListener('input',event=>{
  const input=event.target;
  if(input&&input.type==='range')syncRangeFill(input);
},true);

function bindUI(){
  $('save').onclick=()=>saveProject();
  // 撤销/重做合成一个按钮：左键撤销，右键或 ⇧+点击重做
  if($('undo')){
    $('undo').onclick=event=>{if(event.shiftKey)redo();else undo();};
    $('undo').oncontextmenu=event=>{event.preventDefault();redo();};
    $('undo').onauxclick=event=>{if(event.button===2){event.preventDefault();redo();}};
  }
  $('project-name').onchange=e=>mutate('重命名作品',()=>{project.name=e.target.value.trim()||'未命名作品';});

  $('pattern-name').onchange=e=>mutate('重命名 Pattern',()=>{currentPattern().name=e.target.value.trim()||'Pattern';});
  $('tempo').onchange=e=>mutate('修改速度',()=>{project.bpm=clamp(Number(e.target.value)||96,30,300);});
  $('bars').onchange=e=>mutate('修改工程长度',()=>{const requested=clamp(Math.round(Number(e.target.value)||8),1,256);const last=Math.max(4,...project.tracks.flatMap(t=>t.clips.map(c=>c.start+c.length)));if(requested*4<last)throw new Error('还有片段在这个范围之后，请先移动或缩短片段。');project.bars=requested;if(state.loopRange&&state.loopRange.end>requested*4){state.loopRange=normalizeLoopRange(state.loopRange.start,Math.min(state.loopRange.end,requested*4),requested*4);audio.setLoopRange(state.loopRange);}});
  if($('open-instruments'))$('open-instruments').onclick=showInstruments;
  if($('harmony-toggle'))$('harmony-toggle').onclick=e=>{e.stopPropagation();const next=!state.harmonyOpen;closeAllPopovers({except:'harmony',rerender:false});state.harmonyOpen=next;render();};
  if($('harmony-preset'))$('harmony-preset').onchange=e=>{const preset=HARMONY_PRESETS.find(item=>item.id===e.target.value);state.harmonyPreset=e.target.value;if(preset&&preset.semis!==null)state.harmonySemitones=preset.semis;render();};
  if($('harmony-semitones'))$('harmony-semitones').onchange=e=>{state.harmonySemitones=clamp(Math.round(Number(e.target.value)||0),-24,24);render();};
  if($('harmony-scale'))$('harmony-scale').onchange=e=>{state.harmonyInScale=Boolean(e.target.checked);};
  if($('harmony-generate'))$('harmony-generate').onclick=generateHarmony;
  if($('scale-toggle'))$('scale-toggle').onclick=e=>{e.stopPropagation();const next=!state.scaleOpen;closeAllPopovers({except:'scale',rerender:false});state.scaleOpen=next;render();};
  if($('tools-toggle'))$('tools-toggle').onclick=e=>{e.stopPropagation();const next=!state.toolsOpen;closeAllPopovers({except:'tools',rerender:false});state.toolsOpen=next;render();};
  document.querySelectorAll('[data-scale-root]').forEach(button=>{button.onclick=event=>{event.stopPropagation();mutate('修改主音',()=>{project.root=Number(button.dataset.scaleRoot);});};});
  document.querySelectorAll('[data-scale-mode]').forEach(button=>{button.onclick=event=>{event.stopPropagation();mutate('修改调式',()=>{project.scale=button.dataset.scaleMode;});};});
  if($('scale-snap'))$('scale-snap').onclick=()=>{state.scaleSnap=!state.scaleSnap;render();};
  if($('scale-convert'))$('scale-convert').onclick=convertSelectionToScale;
  if($('quant-strength'))$('quant-strength').oninput=e=>{state.quantStrength=Number(e.target.value)/100;};
  document.querySelectorAll('[data-tool]').forEach(button=>button.onclick=()=>applyTool(button.dataset.tool));
  bindPanKnobs();
  enhanceParameters(document);
  if($('open-synth'))$('open-synth').onclick=()=>openWorkshop(currentTrack().id);
  if($('open-pedals'))$('open-pedals').onclick=openPedals;
  if($('open-eq'))$('open-eq').onclick=()=>openEqEditor(currentTrack().id);
  document.querySelectorAll('[data-eq]').forEach(button=>button.onclick=()=>openEqEditor(button.dataset.eq));
  document.querySelectorAll('[data-drums]').forEach(button=>button.onclick=()=>openDrumMixer(button.dataset.drums));
  document.querySelectorAll('[data-comp]').forEach(button=>button.onclick=()=>openCompEditor(button.dataset.comp));
  document.querySelectorAll('[data-pedals]').forEach(button=>button.onclick=()=>{const track=project.tracks.find(t=>t.id===button.dataset.pedals);if(track){state.trackId=track.id;openPedals();}});
  if($('open-reverb'))$('open-reverb').onclick=openReverbEditor;
  if($('open-devices'))$('open-devices').onclick=openDeviceSettings;
  if($('open-samples'))$('open-samples').onclick=showSampleBrowser;
  if($('sampler-mode'))$('sampler-mode').onchange=e=>mutate('切换采样模式',()=>{currentSampler().mode=e.target.value;state.samplerTab='slices';});
  document.querySelectorAll('[data-sampler-tab]').forEach(button=>button.onclick=()=>{state.samplerTab=button.dataset.samplerTab;render();});
  if($('sampler-wave'))bindSamplerCanvas();
  if($('slice-grid'))$('slice-grid').onclick=()=>sliceByGrid();
  if($('slice-auto'))$('slice-auto').onclick=()=>sliceByOnset();
  if($('slice-clear'))$('slice-clear').onclick=()=>mutate('清空切片',()=>{currentSampler().slices=[];});
  if($('slice-preview'))$('slice-preview').onclick=()=>previewSlice(0);
  if($('arrange-apply'))$('arrange-apply').onclick=applySliceArrangement;
  if($('sampler-base'))$('sampler-base').onchange=e=>mutate('修改切片基准音',()=>{currentSampler().baseNote=clamp(Math.round(Number(e.target.value)||60),0,127);});
  if($('sampler-tune'))$('sampler-tune').onchange=e=>mutate('修改采样调音',()=>{currentSampler().tune=clamp(Number(e.target.value)||0,-24,24);});
  if($('sampler-root'))$('sampler-root').onchange=e=>mutate('修改采样根音',()=>{currentSampler().rootKey=clamp(Math.round(Number(e.target.value)||60),0,127);});
  document.querySelectorAll('[data-pad-note]').forEach(button=>button.onclick=async()=>{state.selectedPad=Number(button.dataset.padNote);render();await auditionPad(state.selectedPad);});
  if($('pad-note'))$('pad-note').onchange=e=>mutate('修改鼓垫触发音',()=>{const pad=currentSampler().pads.find(item=>item.note===state.selectedPad);if(!pad)return;const next=clamp(Math.round(Number(e.target.value)||36),0,127);pad.note=next;state.selectedPad=next;});
  if($('pad-tune'))$('pad-tune').onchange=e=>mutate('调整鼓垫调音',()=>{const pad=currentSampler().pads.find(item=>item.note===state.selectedPad);if(pad)pad.tune=clamp(Number(e.target.value)||0,-24,24);});
  if($('pad-volume')){
    let padVolBefore=null;
    const padVolEl=$('pad-volume');
    padVolEl.onpointerdown=()=>{if(!padVolBefore)padVolBefore=clone(project);};
    padVolEl.onfocus=()=>{if(!padVolBefore)padVolBefore=clone(project);};
    padVolEl.oninput=e=>{if(!padVolBefore)padVolBefore=clone(project);const pad=currentSampler().pads.find(item=>item.note===state.selectedPad);if(!pad)return;pad.volume=Number(e.target.value)/100;audio.setProject(project);};
    padVolEl.onchange=()=>{const before=padVolBefore||clone(project);padVolBefore=null;markChanged(before,'调整鼓垫音量');};
  }
  if($('pad-choke'))$('pad-choke').onchange=e=>mutate('设置鼓垫互斥组',()=>{const pad=currentSampler().pads.find(item=>item.note===state.selectedPad);if(pad)pad.choke=e.target.value||null;});
  if($('pad-audition'))$('pad-audition').onclick=()=>auditionPad(state.selectedPad);
  if($('audition-instrument'))$('audition-instrument').onclick=()=>{const voice=currentTrack().voice;if(voice?.instrumentId)auditionInstrument(voice.instrumentId);};
  if($('open-vocal-workshop'))$('open-vocal-workshop').onclick=()=>openVocalWorkshop(currentTrack());
  const launchMelodyne=()=>openMelodyneStudio({
    openModal,track:currentTrack(),pattern:currentPattern(),project,state,icon,audio,
    mutate,clone,markChanged,render,toast,auditionClip:auditionVocalClip,openLyric:openLyricEditor
  });
  const syncLowerDock=(tab=state.lowerTab)=>{
    state.lowerTab=tab;
    if(lowerDockCleanup){try{lowerDockCleanup();}catch{}lowerDockCleanup=null;}
    const host=$('lower-dock-host');
    const ruler=document.querySelector('.piano-ruler');
    const scrollEl=$('piano-scroll');
    const velEl=document.querySelector('.velocity');
    const isPiano=tab==='piano';
    document.querySelectorAll('[data-lower-tab]').forEach(b=>b.classList.toggle('active',b.dataset.lowerTab===tab));
    if(host)host.classList.toggle('hidden',isPiano);
    if(ruler)ruler.classList.toggle('hidden',!isPiano);
    if(scrollEl)scrollEl.classList.toggle('hidden',!isPiano);
    if(velEl)velEl.classList.toggle('hidden',!isPiano);
    if(host&&!isPiano){
      const tr=currentTrack(), pat=currentPattern();
      if(tab==='vocal'){
        lowerDockCleanup=mountVocalStudio({
          container:host,track:tr,pattern:pat,project,state,icon,audio,bridge,
          mutate,clone,markChanged,render,toast,auditionClip:auditionVocalClip,
          loadVoicebankPath,chooseVoicebank,switchLowerTab:syncLowerDock,chooseClip,
          openPluginHub:(opts)=>openPluginHubModal(opts),
          openPedals:()=>openPedals()
        });
      }else if(tab==='melodyne'){
        lowerDockCleanup=mountMelodyneStudio({
          container:host,track:tr,pattern:pat,project,state,icon,audio,
          mutate,clone,markChanged,render,toast,auditionClip:auditionVocalClip,openLyric:openLyricEditor,
          docked:true,onOpenFull:launchMelodyne,isActive:()=>state.lowerTab==='melodyne'
        });
      }else if(tab==='rack'){
        lowerDockCleanup=mountStepSequencer({
          container:host,track:tr,pattern:pat,project,audio,state,mutate,clone,markChanged,toast
        });
      }else if(tab==='sampler'){
        lowerDockCleanup=mountSamplerStudio({
          container:host,track:tr,project,state,audio,sampleBuffers,ensureSampleBuffer,
          openSampleBrowser:showSampleBrowser,mutate,clone,markChanged,chooseClip,toast
        });
      }
    }
  };
  document.querySelectorAll('[data-lower-tab]').forEach(btn=>btn.onclick=()=>syncLowerDock(btn.dataset.lowerTab));
  if($('send-audio-to-sampler'))$('send-audio-to-sampler').onclick=()=>{
    syncLowerDock('sampler');
    setTimeout(()=>document.getElementById('smp-grab-audio')?.click(),40);
  };
  if(state.lowerTab!=='piano')syncLowerDock(state.lowerTab);
  if($('open-melodyne'))$('open-melodyne').onclick=launchMelodyne;
  if($('open-cmd-palette'))$('open-cmd-palette').onclick=()=>triggerCommandPalette();
  if($('open-templates'))$('open-templates').onclick=()=>openTemplateGallery();
  if($('insp-open-fx'))$('insp-open-fx').onclick=openPedals;
  document.querySelectorAll('[data-switch-pattern]').forEach(btn=>btn.onclick=()=>{
    const t=currentTrack(), pid=btn.dataset.switchPattern;
    const clip=t.clips.find(c=>c.patternId===pid);
    state.patternId=pid;
    if(clip)state.clipId=clip.id;
    state.notes.clear();render();
  });
  document.querySelectorAll('[data-switch-take]').forEach(btn=>btn.onclick=()=>{
    const clip=currentTrack()?.clips.find(c=>c.id===state.clipId);
    if(!clip)return;
    mutate('切换录音 Take',()=>{switchClipTake(clip,btn.dataset.switchTake);});
    toast('已切换录音 Take');
  });
  document.querySelectorAll('[data-delete-take]').forEach(btn=>btn.onclick=()=>{
    const clip=currentTrack()?.clips.find(c=>c.id===state.clipId);
    if(!clip)return;
    mutate('删除录音 Take',()=>{deleteClipTake(clip,btn.dataset.deleteTake);});
  });
  if($('rec-options-btn'))$('rec-options-btn').onclick=e=>{e.stopPropagation();const next=!state.recPopoverOpen;closeAllPopovers({except:'rec',rerender:false});state.recPopoverOpen=next;render();};
  if(state.recPopoverOpen)bindRecPopover();
  if($('vocal-engine'))$('vocal-engine').onchange=e=>{mutate('切换歌声引擎',()=>{const t=currentTrack();t.vocal={...(t.vocal||{}),engine:e.target.value};});};
  if($('diff-preview'))$('diff-preview').onclick=async()=>{try{await previewDiffSinger(currentTrack());}catch(error){errorMessage(error);}};
  if($('diff-choose'))$('diff-choose').onclick=async()=>{try{const result=await bridge.diffChooseVoicebank();if(result&&!result.canceled){diffStatus=null;render();}}catch(error){errorMessage(error);}};
  if($('diff-badge'))probeDiffSinger().then(info=>{const el=$('diff-badge');if(!el)return;el.textContent=info.available?'DiffSinger 就绪':'DiffSinger 未就绪';el.classList.toggle('ok',Boolean(info.available));el.title=(info.problems||[]).join('；')||info.voicebank||'';});
  if($('vocal-language'))$('vocal-language').onchange=e=>{mutate('切换歌词语言',()=>{const t=currentTrack();t.vocal={...(t.vocal||{}),language:e.target.value};});};
  if($('vocal-portamento'))$('vocal-portamento').onchange=e=>{mutate('调整连音',()=>{const t=currentTrack();t.vocal={...(t.vocal||{}),style:{...(t.vocal?.style||{}),portamento:Number(e.target.value)}};});};
  if($('vocal-vibrato'))$('vocal-vibrato').onchange=e=>{mutate('调整颤音',()=>{const t=currentTrack();t.vocal={...(t.vocal||{}),style:{...(t.vocal?.style||{}),vibratoDepth:Number(e.target.value)}};});};
  if($('open-vocal-stage'))$('open-vocal-stage').onclick=()=>syncLowerDock('vocal');
  if($('vocal-auto-scoop'))$('vocal-auto-scoop').onclick=()=>{mutate('切换自动滑音/换气',()=>{const t=currentTrack();const cur=normalizeVocalStyle(t.vocal?.style);t.vocal={...(t.vocal||{}),style:{...cur,autoScoop:!cur.autoScoop}};});};
  bindVocalPreset('vocal-preset');
  if($('choose-voicebank'))$('choose-voicebank').onclick=pickVoicebank;
  if($('vocal-open-plugins'))$('vocal-open-plugins').onclick=()=>openPluginHubModal({tab:'vocal'});
  if($('audio-melodyne-pitch'))$('audio-melodyne-pitch').onclick=()=>openAudioMelodyneModal();
  if($('audio-comp-modal'))$('audio-comp-modal').onclick=()=>openTakeCompingModal();
  if($('clip-warp-on'))$('clip-warp-on').onchange=e=>{const c=currentTrack()?.clips.find(x=>x.id===state.clipId);if(!c)return;mutate('切换音频 Warp',()=>{c.warp={sourceBpm:project.bpm,semitones:0,...(c.warp||{}),enabled:Boolean(e.target.checked)};});};
  if($('clip-warp-bpm'))$('clip-warp-bpm').onchange=e=>{const c=currentTrack()?.clips.find(x=>x.id===state.clipId);if(!c)return;mutate('设置音频原速 BPM',()=>{c.warp={enabled:true,semitones:0,...(c.warp||{}),sourceBpm:clamp(Number(e.target.value)||project.bpm,30,300)};});};
  if($('clip-warp-semi'))$('clip-warp-semi').onchange=e=>{const c=currentTrack()?.clips.find(x=>x.id===state.clipId);if(!c)return;mutate('设置音频不变速移调',()=>{c.warp={enabled:false,sourceBpm:project.bpm,...(c.warp||{}),semitones:clamp(Math.round(Number(e.target.value)||0),-24,24)};});};
  if($('audio-spectral-denoise'))$('audio-spectral-denoise').onclick=()=>spectralDenoiseCurrentClip();
  if($('audio-open-postfx'))$('audio-open-postfx').onclick=()=>openPedals();
  if($('audio-open-au'))$('audio-open-au').onclick=()=>openPluginHubModal({tab:'effect'});
  bindSplitter();
  if($('automation-param'))$('automation-param').onchange=e=>{state.automationParam=e.target.value;render();};
  if($('add-automation'))$('add-automation').onclick=addAutomationPoint;
  if($('clear-automation'))$('clear-automation').onclick=()=>{
    const track=currentTrack(),param=state.automationParam;
    if(!automationPoints(track,param).length)return;
    mutate('清空自动化曲线',()=>{track.automation={...(track.automation||{}),[param]:[]};});
    toast(`已清空${AUTOMATION_PARAMS[param]?.name||'当前'}自动化曲线`);
  };
  document.querySelectorAll('[data-remove-automation]').forEach(button=>{
    button.onclick=()=>{const index=Number(button.dataset.removeAutomation);const track=currentTrack();const param=state.automationParam;
      mutate('删除自动化点',()=>{const points=automationPoints(track,param);points.splice(index,1);track.automation={...(track.automation||{}),[param]:points};});};
  });
  if($('import-audio-track'))$('import-audio-track').onclick=importAudioToTrack;
  if($('audio-input'))$('audio-input').onchange=e=>selectRecordingInput(e.target.value);
  if($('record-audio-track'))$('record-audio-track').onclick=toggleRecordAudio;
  if($('relocate-audio'))$('relocate-audio').onclick=relocateFirstMissing;
  if($('split-audio-clip'))$('split-audio-clip').onclick=splitAudioClip;
  if($('trim-audio-clip'))$('trim-audio-clip').onclick=trimAudioClip;
  for(const [id,key] of [['clip-offset','sourceOffset'],['clip-fade-in','fadeIn'],['clip-fade-out','fadeOut']])if($(id))$(id).onchange=e=>mutate('修改音频片段',()=>{const clip=currentTrack().clips.find(c=>c.id===state.clipId);if(!clip)return;const value=Math.max(0,Number(e.target.value)||0);clip[key]=value;});
  if($('meter-btn'))$('meter-btn').onclick=()=>openMeterTempoModal();
  if($('collect-assets'))$('collect-assets').onclick=collectAssets;
  if($('bank-pitch'))$('bank-pitch').onchange=e=>mutate('修改声库录音音高',()=>{currentTrack().vocal={...(currentTrack().vocal||{}),bankPitch:clamp(Math.round(Number(e.target.value)||57),12,96)};});
  if($('lyric'))$('lyric').onchange=e=>{
    if(!state.notes.size)return;
    const raw=String(e.target.value||'').trim().slice(0,160);
    mutate('填写歌词',()=>{
      const selected=currentPattern().notes.filter(n=>state.notes.has(n.id)).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
      if(!selected.length)return;
      let tokens=[];
      if(/\s+/.test(raw))tokens=raw.split(/\s+/).filter(Boolean);
      else if(/^[\u3040-\u30ff]+$/.test(raw))tokens=kanaSyllables(raw);
      else if(/[\u3400-\u9fff\uac00-\ud7af]/.test(raw))tokens=[...raw].filter(c=>c.trim());
      if(selected.length>1&&tokens.length>1){
        selected.forEach((note,idx)=>{
          const tok=tokens[idx];
          if(tok!==undefined){note.lyric=tok.slice(0,40);delete note.phonemes;}
        });
      }else{
        for(const note of selected){note.lyric=raw.slice(0,40);delete note.phonemes;}
      }
    });
  };
  if($('tone'))$('tone').onchange=e=>{mutate('切换音色明亮度',()=>{project.soundfontTone=e.target.value;});applyTone();};
  if($('toggle-soundfont'))$('toggle-soundfont').onclick=()=>{mutate('切换采样音色库',()=>{project.soundfont=project.soundfont===false;});applySoundFont();};
  $('protect').onclick=()=>mutate('设置 AI 保护声部',()=>{currentTrack().locked=!currentTrack().locked;});
  $('delete-track').onclick=()=>animateTrackDeletion(state.trackId);
  if($('tap-tempo'))$('tap-tempo').onclick=doTapTempo;
  if($('metronome'))$('metronome').onclick=()=>{state.metronome.on=!state.metronome.on;audio.metronome.on=state.metronome.on;render();};
  if($('metronome-volume'))$('metronome-volume').oninput=e=>{state.metronome.volume=Number(e.target.value)/100;audio.metronome.volume=state.metronome.volume;};
  if($('key-continuous'))$('key-continuous').onclick=()=>{state.keyEdit.continuous=!state.keyEdit.continuous;render();};
  if($('zen-toggle')){$('zen-toggle').onclick=()=>{state.zen=!state.zen;render();};$('zen-toggle').oncontextmenu=event=>{event.preventDefault();if(!state.zen){state.zen=true;render();}openZenKeys();};}

  if($('zen-config'))$('zen-config').onclick=openZenKeys;
  document.querySelectorAll('[data-zen-slot]').forEach(button=>{button.onclick=openZenKeys;});
  $('play').onclick=togglePlay;if($('stop'))$('stop').onclick=()=>{audio.stop();state.previewing=false;audio.setProject(project);};$('loop').onclick=()=>{if(audio.loop){clearLoopRange({turnOffLoop:true,announce:state.loopRange?'已关闭循环并取消循环区间':'已关闭循环'});}else{audio.setLoopEnabled(true);if(state.loopRange){audio.setLoopRange(state.loopRange);if(!audio.running)audio.seek(state.loopRange.start);}render();toast('已开启循环 · 在标尺拖动可框选局部循环，再次点击关闭');}};$('record').onclick=toggleRecording;
  $('toggle-ai').onclick=()=>{state.aiOpen=!state.aiOpen;render();};
  if($('toggle-dancers'))$('toggle-dancers').onclick=()=>{state.dancersOpen=!state.dancersOpen;try{localStorage.setItem('kithara.companion.open.v1',state.dancersOpen?'1':'0');}catch{}if(state.dancersOpen){const d=getDancer(state.companionId);state.companionBubble={text:d.greeting||`你好！我是${d.name}！`,until:Date.now()+4000,kind:'greet'};}render();};
  if(state.dancersOpen)bindDancers();
  if($('toggle-autosave'))$('toggle-autosave').onclick=()=>{state.autoSave=!state.autoSave;try{localStorage.setItem('kithara.autosave.v1',state.autoSave?'1':'0');}catch{}render();toast(state.autoSave?'已开启自动保存（编辑后自动保存）':'已关闭自动保存');};
  if($('toggle-mixer'))$('toggle-mixer').onclick=()=>{state.mixerOpen=!state.mixerOpen;if(state.mixerOpen)state.singerOpen=false;else if(state.expandedPanel==='mixer')state.expandedPanel=null;render();};
  if($('close-mixer'))$('close-mixer').onclick=()=>{state.mixerOpen=false;if(state.expandedPanel==='mixer')state.expandedPanel=null;render();};
  $('piano-expand').onclick=()=>togglePanelExpanded('piano');
  if($('mixer-expand'))$('mixer-expand').onclick=()=>togglePanelExpanded('mixer');
  if($('mixer-rate'))$('mixer-rate').onclick=openDeviceSettings;
  bindMixer();
  bindInspectorMix();
  if(state.singerOpen)bindSingerPanel();
  $('export-menu').onclick=e=>{e.stopPropagation();const pop=$('export-pop');const opening=pop?.classList.contains('hidden');closeAllPopovers({except:'export',rerender:false});pop?.classList.toggle('hidden',!opening);};
  $('export-midi').onclick=()=>doExport('mid');$('export-wav').onclick=()=>doExport('wav');if($('export-stems'))$('export-stems').onclick=()=>doExportStems();if($('export-ustx'))$('export-ustx').onclick=()=>doExportUstx();if($('export-bundle'))$('export-bundle').onclick=()=>{$('export-pop')?.classList.add('hidden');doExportBundle();};if($('export-dialog'))$('export-dialog').onclick=()=>{$('export-pop')?.classList.add('hidden');openExportDialog().catch(errorMessage);};$('import-midi').onclick=()=>doImportMidi();if($('import-ustx'))$('import-ustx').onclick=()=>doImportUstx();$('import-audio').onclick=()=>doImportAudio();
  const addTrack=event=>{event.stopPropagation();let pop=document.querySelector('.track-add-pop');if(pop){pop.remove();return;}closeAllPopovers({except:'track-add',rerender:false});pop=document.createElement('div');pop.className='track-add-pop';pop.innerHTML=`<button data-add="instrument">${icon('music')}选择乐器…<small>${INSTRUMENTS.length} 个内置音色 · 可导入 SF2/SFZ</small></button><button data-add="synth">${icon('workshop')}合成器声部</button><button data-add="vocal">${icon('music')}歌声声部</button><button data-add="audio">${icon('headphones')}音频轨</button><button data-add="sampler">${icon('drums')}采样乐器</button>`;$('app').append(pop);try{const rect=event.currentTarget.getBoundingClientRect();pop.style.position='fixed';pop.style.top=Math.round(rect.bottom+6)+'px';pop.style.left=Math.round(rect.left)+'px';pop.style.right='auto';}catch{}pop.onclick=event=>{const choice=event.target.closest('[data-add]');if(choice){pop.remove();if(choice.dataset.add==='instrument'){showInstruments({add:true});return;}mutate('添加声部',()=>{if(project.tracks.length>=64)throw new Error('首版最多支持 64 个声部。');const length=Math.min(16,project.bars*4);const t=choice.dataset.add==='synth'?Object.assign(createTrack('合成器','keys',length),{synth:defaultSynth()}):choice.dataset.add==='sampler'?createSamplerTrack('采样乐器',{mode:'slice'}):choice.dataset.add==='audio'?createAudioTrack('音频轨',length):choice.dataset.add==='vocal'?createVocalTrack('歌声',length,['き','み','の','こ','え'].map((lyric,start)=>({start:start*.65,pitch:[62,64,65,67,65][start],duration:start===4?1.3:.65,lyric}))):createTrack(LEGACY_INSTRUMENTS[choice.dataset.add].name,choice.dataset.add,length);ensureTrackColors(project);project.tracks.push(t);ensureTrackColors(project);chooseClip(t.id,t.clips[0]?.id||null);});}};};
  const addButton=$('track-add');
  if(addButton){addButton.onclick=addTrack;addButton.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();addTrack(e);}};}
$('track-rows').onclick=e=>{
  const selZone=e.target.closest('[data-select-track-zone]');
  if(selZone){
    e.stopPropagation();
    const t=project.tracks.find(item=>item.id===selZone.dataset.selectTrackZone);
    if(t){chooseClip(t.id,t.clips[0]?.id||null);render();toast(`已选中音轨行：${t.name}`);}
    return;
  }
  const selRowAll=e.target.closest('[data-select-track-row]');
  if(selRowAll){
    e.stopPropagation();
    const t=project.tracks.find(item=>item.id===selRowAll.dataset.selectTrackRow);
    if(!t)return;
    const curPat=t.id===state.trackId?currentPattern():(t.patterns.find(p=>p.id===t.clips[0]?.patternId)||t.patterns[0]);
    const alreadyAll=t.id===state.trackId&&t.kind!=='audio'&&curPat?.notes?.length>0&&state.notes.size===curPat.notes.length&&curPat.notes.every(n=>state.notes.has(n.id));
    if(alreadyAll){
      state.notes.clear();
      render();
      toast(`已取消全选「${t.name}」行`);
      return;
    }
    chooseClip(t.id,t.clips[0]?.id||null);
    const pat=currentPattern();
    if(t.kind!=='audio'&&pat?.notes?.length){
      state.notes=new Set(pat.notes.map(n=>n.id));
      state.lastSurface='piano';
      render();
      toast(`已立刻选中「${t.name}」行全部 ${pat.notes.length} 个音符`);
    }else{
      state.lastSurface='arrange';
      render();
      toast(`已立刻选中「${t.name}」行（${t.clips?.length||0} 个片段）`);
    }
    return;
  }
  const del=e.target.closest('[data-delete-track]');
  if(del){
    e.stopPropagation();
    animateTrackDeletion(del.dataset.deleteTrack);
    return;
  }
  const arm=e.target.closest('[data-arm]');
  if(arm){e.stopPropagation();const id=arm.dataset.arm;if(state.armed.has(id))state.armed.delete(id);else state.armed.add(id);render();return;}
  const swap=e.target.closest('[data-swap]');
  if(swap){e.stopPropagation();const id=swap.dataset.swap;const t=project.tracks.find(item=>item.id===id);if(!t)return;chooseClip(t.id,t.clips[0]?.id||null);if(t.kind==='vocal'){state.lowerTab='vocal';render();}else{showInstruments({add:false});}return;}
  const mute=e.target.closest('[data-mute]'),solo=e.target.closest('[data-solo]');
  if(mute){
    e.stopPropagation();
    const t=project.tracks.find(item=>item.id===mute.dataset.mute);if(!t)return;
    const before=clone(project);t.mute=!t.mute;audio.updateTrackLive(t);markChanged(before,'切换静音');
    document.querySelectorAll(`[data-mute="${t.id}"]`).forEach(b=>{b.classList.toggle('active',t.mute);b.setAttribute('aria-pressed',String(t.mute));});
    document.querySelector(`.track-row[data-track="${t.id}"]`)?.classList.toggle('is-muted',t.mute);
    return;
  }
  if(solo){
    e.stopPropagation();
    const t=project.tracks.find(item=>item.id===solo.dataset.solo);if(!t)return;
    const before=clone(project);t.solo=!t.solo;audio.refreshGraph?.();markChanged(before,'切换独奏');
    document.querySelectorAll(`[data-solo="${t.id}"]`).forEach(b=>{b.classList.toggle('active',t.solo);b.setAttribute('aria-pressed',String(t.solo));});
    return;
  }
  const row=e.target.closest('[data-track]');
  if(row&&!e.target.closest('.char-energy')){
    const input=e.target.closest('[data-rename]');
    if(input&&!input.readOnly)return;
    const t=project.tracks.find(item=>item.id===row.dataset.track);
    if(t){chooseClip(t.id,t.clips[0]?.id||null);render();}
  }
};
$('track-rows').ondblclick=e=>{
  const input=e.target.closest('[data-rename]');
  if(!input)return;
  e.stopPropagation();
  input.readOnly=false;
  input.focus();
  input.select();
};
$('track-rows').addEventListener('blur',e=>{
  const input=e.target.closest?.('[data-rename]');
  if(input)input.readOnly=true;
},true);
// ★ 左侧 RPG 音轨槽：1) 上下拖拽调换音轨顺序；2) 底部 RPG 能量槽直接左右拖拽调节实时音量（零全页重绘）★
{
  let dragTrackId=null;
  $('track-rows').querySelectorAll('.track-row[data-track]').forEach(rowEl=>{
    const tid=rowEl.dataset.track;
    rowEl.ondragstart=e=>{
      if(e.target.closest('input,button,.char-energy')){e.preventDefault();return;}
      dragTrackId=tid;
      rowEl.classList.add('is-dragging');
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',tid);
    };
    rowEl.ondragend=()=>{
      rowEl.classList.remove('is-dragging');
      $('track-rows').querySelectorAll('.track-row.drop-before,.track-row.drop-after').forEach(x=>x.classList.remove('drop-before','drop-after'));
      dragTrackId=null;
    };
    rowEl.ondragover=e=>{
      if(!dragTrackId||dragTrackId===tid)return;
      e.preventDefault();
      const r=rowEl.getBoundingClientRect();
      const after=e.clientY>r.top+r.height/2;
      rowEl.classList.toggle('drop-before',!after);
      rowEl.classList.toggle('drop-after',after);
    };
    rowEl.ondragleave=()=>rowEl.classList.remove('drop-before','drop-after');
    rowEl.ondrop=e=>{
      if(!dragTrackId||dragTrackId===tid)return;
      e.preventDefault();
      const after=rowEl.classList.contains('drop-after');
      rowEl.classList.remove('drop-before','drop-after');
      const fi=project.tracks.findIndex(x=>x.id===dragTrackId);
      if(fi<0)return;
      mutate('调整音轨槽顺序',()=>{
        const [moved]=project.tracks.splice(fi,1);
        let ti=project.tracks.findIndex(x=>x.id===tid);
        if(after)ti+=1;
        project.tracks.splice(Math.max(0,ti),0,moved);
      });
    };
  });
  $('track-rows').querySelectorAll('.char-energy[data-energy-gain]').forEach(bar=>{
    const tid=bar.dataset.energyGain;
    bar.onmousedown=e=>e.stopPropagation();
    const applyGainLive=(t,val)=>{
      const g=clamp(val,0,1.5);
      t.gain=+g.toFixed(3);
      if(t.mute&&g>0.01){t.mute=false;document.querySelectorAll(`[data-mute="${t.id}"]`).forEach(b=>b.classList.remove('active'));}
      audio.updateTrackLive(t);
      const fill=bar.querySelector('i');
      if(fill)fill.style.width=`${Math.round(clamp(g,0,1)*100)}%`;
      const volPct=Math.round(g*100);
      bar.setAttribute('aria-valuenow',String(volPct));
      const lv=bar.closest('.track-row')?.querySelector('.track-slot-lv');
      if(lv)lv.textContent=`LV.${String(volPct).padStart(2,'0')}`;
      syncTrackMirrors(t);
    };
    bar.onpointerdown=e=>{
      if(e.button!==0)return;
      e.preventDefault();e.stopPropagation();
      const t=project.tracks.find(x=>x.id===tid);if(!t)return;
      const before=clone(project);
      bar.setPointerCapture?.(e.pointerId);
      const rect=bar.getBoundingClientRect();
      const setFromX=cx=>{
        const ratio=clamp((cx-rect.left)/Math.max(1,rect.width),0,1);
        const next=ratio;
        applyGainLive(t,next);
      };
      setFromX(e.clientX);
      const onMove=ev=>setFromX(ev.clientX);
      const onUp=()=>{
        window.removeEventListener('pointermove',onMove);
        window.removeEventListener('pointerup',onUp);
        window.removeEventListener('pointercancel',onUp);
        markChanged(before,`调节 ${t.name} 音量`);
      };
      window.addEventListener('pointermove',onMove);
      window.addEventListener('pointerup',onUp);
      window.addEventListener('pointercancel',onUp);
    };
    bar.ondblclick=e=>{
      e.preventDefault();e.stopPropagation();
      const t=project.tracks.find(x=>x.id===tid);if(!t)return;
      const before=clone(project);
      applyGainLive(t,1.0);
      markChanged(before,`复位 ${t.name} 音量 0.0 dB`);
    };
  });
}
// ★ 顶部 BPM 槽支持上下垂直拖动调速（FL Studio / Ableton 级手感）★
if($('tempo')){
  const bpmEl=$('tempo');
  bpmEl.title='点击输入速度 · 按住上下拖动连续调速 · 滚轮微调';
  bpmEl.onpointerdown=e=>{
    if(e.button!==0)return;
    const startY=e.clientY, startBpm=project.bpm||120;
    let dragged=false, before=null;
    const onMove=ev=>{
      const dy=startY-ev.clientY;
      if(!dragged&&Math.abs(dy)<4)return;
      if(!dragged){dragged=true;before=clone(project);bpmEl.blur();}
      const step=ev.shiftKey?0.5:1;
      const next=Math.round(clamp(startBpm+dy*0.4*step,30,300));
      if(next!==project.bpm){
        project.bpm=next;bpmEl.value=String(next);
        audio.setProject(project);
      }
    };
    const onUp=()=>{
      window.removeEventListener('pointermove',onMove);
      window.removeEventListener('pointerup',onUp);
      window.removeEventListener('pointercancel',onUp);
      if(dragged&&before)markChanged(before,`调整速度 ${project.bpm} BPM`);
    };
    window.addEventListener('pointermove',onMove);
    window.addEventListener('pointerup',onUp);
    window.addEventListener('pointercancel',onUp);
  };
}
// 编排区就地改名与 ⌘K 全局命令面板：只绑定一次，避免每次 render 重复注册监听泄漏
if(!window.__harmoniaRenameBound){
  window.__harmoniaRenameBound=true;
  document.addEventListener('change',event=>{
    const input=event.target.closest?.('[data-rename]');
    if(!input)return;
    const id=input.dataset.rename;
    const track=project.tracks.find(item=>item.id===id);
    if(!track)return;
    const value=input.value.trim()||track.name;
    if(value===track.name)return;
    mutate('重命名声部',()=>{track.name=value;});
  });
  document.addEventListener('keydown',event=>{
    if((event.metaKey||event.ctrlKey)&&!event.shiftKey&&!event.altKey&&event.key.toLowerCase()==='k'){
      event.preventDefault();
      triggerCommandPalette();
      return;
    }
    const input=event.target.closest?.('[data-rename]');
    if(!input)return;
    if(event.key==='Enter'){event.preventDefault();input.blur();}
    else if(event.key==='Escape'){event.preventDefault();const track=project.tracks.find(item=>item.id===input.dataset.rename);input.value=track?track.name:'';input.blur();}
  });
  document.addEventListener('pointerdown',event=>{
    const input=event.target.closest?.('[data-rename]');
    if(input&&!input.readOnly)event.stopPropagation();
  },true);
}
  $('new-pattern').onclick=()=>mutate('新建 Pattern',()=>{const track=currentTrack();if(track.patterns.length>=128)throw new Error('当前声部的 Pattern 已达上限。');const length=currentPattern().length;let start=Math.max(0,...track.clips.map(c=>c.start+c.length));if(start+length>1024)throw new Error('工程长度已达上限。');project.bars=Math.max(project.bars,Math.ceil((start+length)/4));const pattern={id:uid(),name:'Pattern '+String.fromCharCode(65+track.patterns.length%26),length,notes:[]};track.patterns.push(pattern);const clip={id:uid(),patternId:pattern.id,start,length};track.clips.push(clip);chooseClip(track.id,clip.id);});
  $('ghost').onclick=()=>{state.ghost=!state.ghost;render();};$('grid').onchange=e=>{state.grid=Number(e.target.value);state.lastNoteDuration=null;e.target.blur();$('piano-scroll')?.focus({preventScroll:true});toast('网格时值：'+gridLabel(state.grid));};
  document.querySelectorAll('[data-set-articulation]').forEach(btn=>btn.onclick=()=>{
    const clicked=btn.dataset.setArticulation||'normal';
    const track=currentTrack();
    const pattern=currentPattern();
    const selected=pattern?pattern.notes.filter(n=>state.notes.has(n.id)):[];
    const currentEffective=selected.length?((selected.every(n=>(n.articulation||'normal')===clicked))?clicked:'normal'):(state.articulation||'normal');
    const artId=(clicked!=='normal'&&currentEffective===clicked)?'normal':clicked;
    const info=articulationInfo(artId);
    state.articulation=artId;
    if(selected.length){
      mutate(`应用技法：${info.name}`,()=>{
        for(const n of selected){
          if(artId==='normal')delete n.articulation;
          else n.articulation=artId;
        }
      });
      const sample=selected[0];
      if(track&&sample)audio.preview(sample,track).catch(errorMessage);
    }else{
      render();
      if(track){
        const demoPitch=track.instrument==='drums'?38:track.instrument==='bass'?40:64;
        audio.preview({pitch:demoPitch,duration:.55,velocity:.82,articulation:artId==='normal'?undefined:artId},track).catch(errorMessage);
      }
    }
    toast(`演奏技法：${info.name}${info.badge?' ('+info.badge+')':''}`);
  });
  if($('zoom')){
    $('zoom').oninput=e=>{applyBeatWidth(Number(e.target.value),viewportCenterBeat());};
    $('zoom').ondblclick=fitPianoZoom;
    $('zoom').title='钢琴窗缩放 · 拖动调整，双击适配整段，触控板双指捏合同样有效';
  }
  bindPianoZoom();bindArrangeZoom();if($('scissors'))$('scissors').onclick=splitAtPlayhead;if($('time-ruler'))$('time-ruler').ondblclick=e=>{if(e.target.closest('#loop-bar')){e.stopPropagation();clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});return;}editBars();};if($('piano-ruler-inner')){$('piano-ruler-inner').onpointerdown=pianoRulerPointerDown;$('piano-ruler-inner').oncontextmenu=e=>e.preventDefault();$('piano-ruler-inner').ondblclick=e=>{if(e.target.closest('#piano-loop-bar')){e.stopPropagation();clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});}};}
  $('quantize').onclick=()=>mutate('量化音符',()=>{const p=currentPattern();for(const n of p.notes){if(!state.notes.size||state.notes.has(n.id)){n.start=clamp(snap(n.start,state.grid||.25),0,p.length-.0625);n.duration=Math.min(Math.max(.0625,snap(n.duration,state.grid||.25)),p.length-n.start);}}});
  if($('help'))$('help').onclick=showHelp;
  $('piano-scroll').onscroll=syncScroll;$('arrange-scroll').onscroll=syncScroll;
  $('keyboard').onpointerdown=e=>{
    const rowSelBtn=e.target.closest('[data-select-pitch-row]');
    if(rowSelBtn&&e.button===0){
      e.preventDefault();e.stopPropagation();
      const pitch=Number(rowSelBtn.dataset.selectPitchRow);
      const pat=currentPattern();
      const hits=(pat?.notes||[]).filter(n=>Math.round(n.pitch)===pitch);
      if(hits.length){
        const t=currentTrack();
        const rowLabel=t.instrument==='drums'?(drumRowInfo(pitch).name||noteName(pitch)):noteName(pitch);
        const alreadyRowOnly=!e.shiftKey&&state.notes.size===hits.length&&hits.every(n=>state.notes.has(n.id));
        const next=e.shiftKey?new Set(state.notes):new Set();
        const allAlready=alreadyRowOnly||(e.shiftKey&&hits.every(n=>next.has(n.id)));
        if(alreadyRowOnly){state.notes=new Set();}
        else if(allAlready){hits.forEach(n=>next.delete(n.id));state.notes=next;}
        else{hits.forEach(n=>next.add(n.id));state.notes=next;}
        state.lastSurface='piano';
        if(!allAlready)audio.preview({pitch,velocity:.7},t).catch(()=>{});
        render();
        toast(allAlready?`已取消选中 ${rowLabel} 行`:`已立刻选中 ${rowLabel} 行 · 共 ${hits.length} 个音符`);
      }
      return;
    }
    const key=e.target.closest('[data-pitch]');
    if(e.button!==0||!key)return;
    key.classList.add('preview-key');
    setTimeout(()=>key.classList.remove('preview-key'),170);
    audio.preview({pitch:Number(key.dataset.pitch),velocity:.65},currentTrack()).catch(errorMessage);
  };
  $('note-grid').onpointerdown=pianoPointerDown;$('note-grid').ondblclick=pianoDoubleClick;$('note-grid').oncontextmenu=e=>e.preventDefault();$('note-grid').onpointermove=pianoHover;$('note-grid').onpointerleave=()=>{state.hover=null;$('hover-cell')?.classList.add('hidden');};
  // FL Studio 经典交互：Alt + 滚轮微调选中或悬停音符力度
  $('note-grid').addEventListener('wheel',e=>{
    if(!e.altKey||e.ctrlKey||e.metaKey)return;
    const pattern=currentPattern();
    const hit=e.target.closest?.('[data-note]');
    const targets=state.notes.size?pattern.notes.filter(n=>state.notes.has(n.id)):(hit?pattern.notes.filter(n=>n.id===hit.dataset.note):[]);
    if(!targets.length)return;
    e.preventDefault();e.stopPropagation();
    const before=clone(project);
    const delta=e.deltaY<0?0.05:-0.05;
    for(const n of targets)n.velocity=clamp(+(n.velocity+delta).toFixed(2),0.08,1);
    refreshNotes();
    markChanged(before,'Alt+滚轮调整力度');
    toast(`力度 ${Math.round(targets[0].velocity*127)} / 127`);
  },{passive:false});
  if($('lane-chip'))$('lane-chip').onclick=event=>{event.stopPropagation();const next=!state.laneOpen;closeAllPopovers({except:'lane',rerender:false});state.laneOpen=next;render();};
  if($('lane-clear'))$('lane-clear').onclick=event=>{
    event.stopPropagation();
    const lane=state.controllerLane;
    if(lane==='velocity')return;
    mutate(`清空${laneName(lane)}控制点`,()=>{
      const pat=currentPattern();
      if(lane==='pitchBend')pat.pitchBend=[];
      else if(lane.startsWith('cc'))pat.cc={...(pat.cc||{}),[lane.slice(2)]:[]};
    });
    toast(`已清空${laneName(lane)}通道`);
  };
  document.querySelectorAll('[data-lane-pick]').forEach(button=>{
    button.onclick=event=>{event.stopPropagation();state.controllerLane=button.dataset.lanePick;state.laneOpen=false;render();};
  });
  if($('singer-dock')){
    $('singer-dock').onclick=()=>{if(!state.voicebank){chooseVoicebank();return;}toast(`当前歌姬：${state.voicebank.name} · 双击打开歌姬面板`);};
    $('singer-dock').ondblclick=()=>openSingerPanel();
  }
  $('velocity-inner').onpointerdown=velocityPointerDown;$('velocity-inner').oncontextmenu=e=>e.preventDefault();$('arrange-inner').onpointerdown=arrangePointerDown;$('arrange-inner').oncontextmenu=e=>e.preventDefault();
  if(state.aiOpen)bindAI();if(state.recording){$('finish-recording').onclick=toggleRecording;if($('cancel-recording'))$('cancel-recording').onclick=cancelRecording;}
}

function beginGesture(event,before,label,move,finish=()=>{}){event.preventDefault();if(gesture)gesture.cancel();const onMove=e=>move(e);const cleanup=()=>{document.removeEventListener('pointermove',onMove);document.removeEventListener('pointerup',onUp);window.removeEventListener('blur',cancel);gesture=null;};const cancel=()=>{cleanup();project=before;render();};const onUp=e=>{cleanup();try{finish(e);selectedIdsValid();markChanged(before,label);render();}catch(error){project=before;render();errorMessage(error);}};gesture={cancel};document.addEventListener('pointermove',onMove);document.addEventListener('pointerup',onUp,{once:true});window.addEventListener('blur',cancel,{once:true});}
function editorLength(){return currentPattern().length;}
function patternBeat(beat){const clip=currentClip();return clip?beat-clip.start:beat;}
function pianoPoint(event,rect){return {beat:clamp((event.clientX-rect.left)/state.beatWidth,0,editorLength()-.0001),pitch:clamp(127-Math.floor((event.clientY-rect.top)/18),0,127),x:event.clientX-rect.left,y:event.clientY-rect.top};}
function pianoHover(event){if(gesture)return;const rect=$('note-grid').getBoundingClientRect(),point=pianoPoint(event,rect);const previous=state.hover;state.hover={beat:point.beat,pitch:point.pitch};
  const grid=state.grid||.25;
  const minDur=state.grid||.0625;
  const cell=pianoCellAt(point.beat,point.pitch);
  const movedCell=!previous||Math.abs(pianoCellAt(previous.beat,previous.pitch).start-cell.start)>.001||previous.pitch!==cell.pitch;
  if(!keyboardEditBlocked()){
    // 按住 Q 移动指针：自然延长当前写入音符的时值（兼容 1/2, 1/4, 1/8, 1/16, 1/32, 1/64, 自由）
    if(state.mouselessHold.q&&state.mouselessHold.qNote){
      const note=state.mouselessHold.qNote;
      const pattern=currentPattern();
      const endBeat=state.grid?snap(point.beat+grid*0.5,grid):point.beat;
      const nextDur=clamp(Math.max(minDur,endBeat-note.start),minDur,pattern.length-note.start);
      if(Math.abs(nextDur-note.duration)>0.001){
        note.duration=nextDur;
        refreshNotes();
        $('tool-hint').textContent=`${noteName(note.pitch)} · 时值 ${+note.duration.toFixed(3)} 拍`;
      }
    }else if(state.mouselessHold.w){
      deleteNoteAtPointerFast();
    }else if(state.mouselessHold.e){
      updateScissorsLine(point.beat);
      splitNoteAtPointerFast();
    }else if(state.mouselessHold.r){
      sweepSelectNoteAtPointer();
    }else if(state.keyEdit.continuous&&state.metaGuard.down&&!state.metaGuard.used&&movedCell){
      writeNoteAtPointer();
    }
  }
  const hoverEl=$('hover-cell');const n=event.target.closest('[data-note]');if(n){hoverEl.classList.add('hidden');const note=currentPattern().notes.find(n=>n.id===event.target.closest('[data-note]').dataset.note);if(note&&!state.mouselessHold.qNote)$('tool-hint').textContent=event.target.classList.contains('note-edge')?`${noteName(note.pitch)} · ${+note.duration.toFixed(2)}`:noteName(note.pitch);}else{hoverEl.classList.remove('hidden');const step=state.grid||.25;hoverEl.style.left=Math.floor(point.beat/step)*step*state.beatWidth+'px';hoverEl.style.top=(127-point.pitch)*18+'px';hoverEl.style.width=step*state.beatWidth+'px';hoverEl.style.height='18px';if(!state.mouselessHold.qNote){const deg=scaleDegreeInfo(point.pitch,project.root,project.scale);$('tool-hint').textContent=deg.inScale?`${noteName(point.pitch)} · ${deg.roman}级${deg.isRoot?'(根)':''}`:`${noteName(point.pitch)} · 调外`;}}}
// —— 双击音符填词 ——
// 任意语言的文本都直接写进 note.lyric；语言只影响「歌词 → 声库别名」的推导（见 vocal/phonemes.mjs）。
let lyricEditor=null;
let lastLyricClick=null;
let lyricWindowBlurred=false;
function closeLyricEditor(){
  if(lyricEditor){
    lyricEditor.remove();
    lyricEditor=null;
    window.removeEventListener('blur',onLyricWindowBlur);
    window.removeEventListener('focus',onLyricWindowFocus);
  }
}
// 区分「窗口整体失焦」和「焦点在页面内挪走」：前者不算用户点别处，编辑器留着。
function onLyricWindowBlur(){lyricWindowBlurred=true;}
function onLyricWindowFocus(){lyricWindowBlurred=false;}
function nextNoteAfter(note,direction=1){
  const notes=[...currentPattern().notes].sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
  const index=notes.findIndex(item=>item.id===note.id);
  return index>=0?notes[index+direction]||null:null;
}
function openLyricEditor(note){
  closeLyricEditor();
  if(!note)return;
  const node=document.querySelector(`#note-layer [data-note="${note.id}"]`);
  const rect=node?.getBoundingClientRect();
  const box=document.createElement('div');
  box.className='lyric-editor';
  box.id='lyric-editor';
  if(rect){
    box.style.left=Math.round(Math.min(Math.max(8,rect.left),Math.max(8,innerWidth-208)))+'px';
    box.style.top=Math.round(Math.min(Math.max(8,rect.top-8),Math.max(8,innerHeight-70)))+'px';
  }else{
    box.style.left='50%';box.style.top='40%';box.style.transform='translate(-50%,-50%)';
  }
  box.innerHTML=`<input id="lyric-editor-input" aria-label="音符歌词（任意语言）" maxlength="40" value="${esc(note.lyric||'')}" placeholder="歌词 · 任意语言" autocomplete="off" spellcheck="false"><span class="lyric-editor-hint">回车 → 下一个音符 · Esc 取消</span>`;
  document.body.appendChild(box);
  lyricEditor=box;
  const input=box.querySelector('input');
  let composing=false;
  let closed=false;
  const finish=(advance)=>{
    if(closed)return;
    closed=true;
    const value=input.value.trim();
    closeLyricEditor();
    const target=currentPattern().notes.find(item=>item.id===note.id);
    if(target&&target.lyric!==value){
      mutate('填写歌词',()=>{target.lyric=value;delete target.phonemes;});
    }else{refreshNotes();}
    if(advance){
      const next=nextNoteAfter(note,advance);
      if(next){state.notes=new Set([next.id]);refreshNotes();syncSelection();openLyricEditor(next);}
    }
  };
  input.addEventListener('compositionstart',()=>{composing=true;});
  input.addEventListener('compositionend',()=>{composing=false;});
  input.addEventListener('keydown',event=>{
    if(event.isComposing||composing)return;
    if(event.key==='Enter'||event.key==='Tab'){event.preventDefault();event.stopPropagation();finish(event.shiftKey?-1:1);}
    else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closed=true;closeLyricEditor();}
  });
  const openedAt=performance.now();
  lyricWindowBlurred=false;
  window.addEventListener('blur',onLyricWindowBlur);
  window.addEventListener('focus',onLyricWindowFocus);
  input.addEventListener('blur',()=>{
    // 刚弹出来就被同一次点击的 pointerup/click 夺走焦点时，别自作主张关掉
    if(performance.now()-openedAt<220){input.focus();return;}
    // 只有「窗口整体失焦」才保留；页面内焦点挪走一律按提交处理
    if(lyricWindowBlurred)return;
    finish(false);
  });
  input.focus();
  input.select();
}
function pianoDoubleClick(event){
  const target=event.target.closest('[data-note]');
  if(!target)return;
  const note=currentPattern().notes.find(item=>item.id===target.dataset.note);
  if(!note)return;
  if(currentTrack().kind!=='vocal'){
    toast('这条声部不是歌声轨：先在检查器里换成歌声声部，才能给音符填词。');
    return;
  }
  event.preventDefault();
  state.notes=new Set([note.id]);
  refreshNotes();
  syncSelection();
  openLyricEditor(note);
}

function editablePianoNote(fields){
  const track=currentTrack();
  const art=track.kind!=='vocal'&&track.kind!=='audio'&&track.kind!=='sampler'?normalizeArticulation(state.articulation):undefined;
  return {id:uid(),...fields,...(track.kind==='vocal'?{lyric:defaultVocalLyric(track)}:{}),...(art?{articulation:art}:{})};
}
function pianoPointerDown(event){if(event.button!==0&&event.button!==2)return;state.lastSurface='piano';const before=clone(project),pattern=currentPattern(),rect=$('note-grid').getBoundingClientRect(),start=pianoPoint(event,rect);const target=event.target.closest('[data-note]');
  if(event.button===2){const erase=e=>{const point=pianoPoint(e,rect);pattern.notes=pattern.notes.filter(n=>!(n.pitch===point.pitch&&point.beat>=n.start&&point.beat<n.start+n.duration));refreshNotes();};erase(event);beginGesture(event,before,'擦除音符',erase);return;}
  if(target){let note=pattern.notes.find(n=>n.id===target.dataset.note);
    // 自己判定双击：手势里的 preventDefault 会让浏览器不再派发原生 dblclick，
    // 所以按「同一个音符、450ms 内第二次按下」来开歌词编辑器。
    const now=performance.now();
    if(lastLyricClick&&lastLyricClick.id===note.id&&now-lastLyricClick.at<450){
      lastLyricClick=null;event.preventDefault();
      if(currentTrack().kind!=='vocal'){toast('这条声部不是歌声轨：先在检查器里换成歌声声部，才能给音符填词。');return;}
      state.notes=new Set([note.id]);refreshNotes();syncSelection();openLyricEditor(note);return;
    }
    lastLyricClick={id:note.id,at:now};state.lastNoteDuration=note.duration;if(event.shiftKey||event.metaKey||event.ctrlKey){if(state.notes.has(note.id))state.notes.delete(note.id);else state.notes.add(note.id);}else if(!state.notes.has(note.id))state.notes=new Set([note.id]);
    const noteRect=target.getBoundingClientRect(),hitX=event.clientX-noteRect.left,edgeSize=Math.min(4,noteRect.width*.22);const edge=hitX<edgeSize?'left':noteRect.width-hitX<edgeSize?'right':null;let moving=pattern.notes.filter(n=>state.notes.has(n.id));if(!moving.length){refreshNotes();return;}
    if(event.altKey&&!edge){moving=moving.map(n=>({...n,id:uid()}));pattern.notes.push(...moving);state.notes=new Set(moving.map(n=>n.id));note=moving[0];}
    const original=moving.map(n=>({...n}));refreshNotes();audio.preview(note,currentTrack()).catch(errorMessage);
    beginGesture(event,before,edge?'调整音符时值':event.altKey?'复制音符':'移动音符',e=>{const point=pianoPoint(e,rect);let delta=snap(point.beat-start.beat,state.grid),pitchDelta=start.pitch===point.pitch?0:point.pitch-start.pitch;
      if(edge==='right'){const minimum=Math.max(...original.map(n=>.0625-n.duration)),maximum=Math.min(...original.map(n=>pattern.length-n.start-n.duration));delta=clamp(delta,minimum,maximum);moving.forEach((n,i)=>{n.duration=Math.max(.0625,original[i].duration+delta);});state.lastNoteDuration=moving[0].duration;}
      else if(edge==='left'){delta=clamp(delta,Math.max(...original.map(n=>-n.start)),Math.min(...original.map(n=>n.duration-.0625)));moving.forEach((n,i)=>{n.start=original[i].start+delta;n.duration=original[i].duration-delta;});state.lastNoteDuration=moving[0].duration;}
      else{delta=clamp(delta,Math.max(...original.map(n=>-n.start)),Math.min(...original.map(n=>pattern.length-n.start-n.duration)));pitchDelta=clamp(pitchDelta,0-Math.min(...original.map(n=>n.pitch)),127-Math.max(...original.map(n=>n.pitch)));moving.forEach((n,i)=>{n.start=original[i].start+delta;n.pitch=original[i].pitch+pitchDelta;});}paintNotes(moving);});return;
  }
  if(event.shiftKey){const initial=(event.metaKey||event.ctrlKey)?new Set(state.notes):new Set();const lasso=$('lasso');lasso.classList.remove('hidden');beginGesture(event,before,'选择音符',e=>{const point=pianoPoint(e,rect),x=Math.min(start.x,point.x),y=Math.min(start.y,point.y),width=Math.abs(point.x-start.x),height=Math.abs(point.y-start.y);Object.assign(lasso.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px'});state.notes=new Set(initial);for(const n of pattern.notes){const nx=n.start*state.beatWidth,ny=(127-n.pitch)*18;if(nx+n.duration*state.beatWidth>=x&&nx<=x+width&&ny+18>=y&&ny<=y+height)state.notes.add(n.id);}syncSelection();});return;}
  const local=start.beat;
  if(local<-1e-9||local>pattern.length){toast('总览模式下请在当前片段范围内落笔（点击片段可切换编辑对象）。');return;}
  const defaultDur=state.lastNoteDuration||state.grid||.25;
  const beat=clamp(snap(local,state.grid),0,pattern.length-(state.grid||.0625));const note=editablePianoNote({start:beat,pitch:start.pitch,duration:Math.min(defaultDur,pattern.length-beat),velocity:.72});pattern.notes.push(note);state.notes=new Set([note.id]);refreshNotes();audio.preview(note,currentTrack()).catch(errorMessage);
  beginGesture(event,before,'写入音符',e=>{const point=pianoPoint(e,rect);const dragEnd=snap(point.beat-beat,state.grid)+(state.grid||.25);if(Math.abs(point.beat-start.beat)>(state.grid||.25)*0.35){note.duration=clamp(dragEnd,state.grid||.0625,pattern.length-beat);state.lastNoteDuration=note.duration;}note.pitch=point.pitch;paintNotes([note]);});
}

function writeLanePoint(beat,value){
  const pattern=currentPattern();
  const lane=state.controllerLane;
  const snapped=Math.max(0,Math.min(pattern.length,snap(beat,state.grid||0.25)));
  if(lane==='pitchBend'){
    const points=[...(pattern.pitchBend||[])];
    const index=points.findIndex(point=>Math.abs(point.beat-snapped)<0.01);
    if(index>=0)points[index]={beat:snapped,value};
    else points.push({beat:snapped,value});
    pattern.pitchBend=points.sort((a,b)=>a.beat-b.beat);
    return;
  }
  const number=lane.slice(2);
  const cc=Number(number);
  const points=[...(pattern.cc?.[number]||[])];
  const index=points.findIndex(point=>Math.abs(point.beat-snapped)<0.01);
  const ccValue=Math.round(Math.max(0,Math.min(127,value)));
  if(index>=0)points[index]={beat:snapped,value:ccValue};
  else points.push({beat:snapped,value:ccValue});
  pattern.cc={...(pattern.cc||{}),[number]:points.sort((a,b)=>a.beat-b.beat)};
}
function eraseLaneNear(beat){
  const pattern=currentPattern();
  const lane=state.controllerLane;
  const tol=Math.max(0.18,(state.grid||0.25)*0.75);
  if(lane==='pitchBend'){
    const prev=pattern.pitchBend||[];
    const next=prev.filter(point=>Math.abs(point.beat-beat)>tol);
    if(next.length!==prev.length)pattern.pitchBend=next;
    return;
  }
  if(lane.startsWith('cc')){
    const number=lane.slice(2);
    const prev=pattern.cc?.[number]||[];
    const next=prev.filter(point=>Math.abs(point.beat-beat)>tol);
    if(next.length!==prev.length)pattern.cc={...(pattern.cc||{}),[number]:next};
  }
}
function controllerPointerDown(event){
  if(event.button!==0&&event.button!==2)return;
  state.lastSurface='piano';
  const rect=$('velocity-inner').getBoundingClientRect(),before=clone(project);
  const lane=state.controllerLane;
  const laneTitle=CONTROLLER_LANES.find(item=>item.id===lane)?.name||'控制器';
  if(event.button===2){
    const erase=e=>{
      const beat=(e.clientX-rect.left)/state.beatWidth;
      eraseLaneNear(beat);
      paintLane();
    };
    erase(event);
    beginGesture(event,before,`擦除${laneTitle}`,erase);
    return;
  }
  const paint=e=>{
    const beat=(e.clientX-rect.left)/state.beatWidth;
    const ratio=Math.max(0,Math.min(1,1-(e.clientY-rect.top)/LANE_HEIGHT));
    const value=lane==='pitchBend'?+(ratio*2-1).toFixed(3):ratio*127;
    writeLanePoint(beat,value);
    paintLane();
  };
  paint(event);
  beginGesture(event,before,`绘制${laneTitle}`,paint);
}
function velocityPointerDown(event){if(event.button!==0&&event.button!==2)return;state.lastSurface='piano';const rect=$('velocity-inner').getBoundingClientRect(),before=clone(project),pattern=currentPattern();
  if(state.controllerLane!=='velocity')return controllerPointerDown(event);
  let lastX=event.clientX-rect.left;
  if(event.button===2){
    const resetVel=e=>{
      const x=e.clientX-rect.left;
      for(const n of pattern.notes){if(n.start*state.beatWidth>=Math.min(lastX,x)-6&&n.start*state.beatWidth<=Math.max(lastX,x)+6&&(!state.notes.size||state.notes.has(n.id)))n.velocity=0.78;}
      lastX=x;paintLane();
    };
    resetVel(event);
    beginGesture(event,before,'复位力度',resetVel);
    return;
  }
  const paint=e=>{const x=e.clientX-rect.left,velocity=clamp(1-(e.clientY-rect.top)/LANE_HEIGHT,.03,1);for(const n of pattern.notes){if(n.start*state.beatWidth>=Math.min(lastX,x)-6&&n.start*state.beatWidth<=Math.max(lastX,x)+6&&(!state.notes.size||state.notes.has(n.id)))n.velocity=velocity;}lastX=x;paintLane();};paint(event);beginGesture(event,before,'绘制力度',paint);}

function startRulerLoopSession(event,{beatAt,total,handleEdge=null,moveBody=false,allowSeek=true}){
  if(activeLoopDragCancel){try{activeLoopDragCancel();}catch{}activeLoopDragCancel=null;}
  event.preventDefault();
  event.stopPropagation();
  const startBeat=beatAt(event),startX=event.clientX;
  const base=state.loopRange?{...state.loopRange}:null;
  const startedInsideExisting=Boolean(base&&startBeat>=base.start-0.5&&startBeat<=base.end+0.5);
  let moved=false,maxExcursion=0;
  const cleanup=()=>{
    document.removeEventListener('pointermove',onMove);
    document.removeEventListener('pointerup',onUp);
    document.removeEventListener('pointercancel',onCancel);
    window.removeEventListener('blur',onCancel);
    if(activeLoopDragCancel===onCancel)activeLoopDragCancel=null;
  };
  const onCancel=()=>{
    cleanup();
    state.loopDraft=null;
    syncLoopOverlay();
  };
  const onMove=e=>{
    const cur=beatAt(e);
    if(handleEdge&&base){
      moved=true;
      const res=resolveLoopEdgeResize(base,handleEdge,cur,total);
      if(res.collapsed){
        const anchor=handleEdge==='left'?base.end:base.start;
        state.loopDraft={start:anchor,end:anchor,collapsing:true};
      }else{
        state.loopDraft={...res.range,collapsing:false};
      }
      syncLoopOverlay();
      return;
    }
    if(moveBody&&base){
      if(!moved&&Math.abs(e.clientX-startX)<4)return;
      moved=true;
      const next=resolveLoopMove(base,cur-startBeat,total);
      state.loopDraft={...next,collapsing:false};
      syncLoopOverlay();
      return;
    }
    if(!moved&&Math.abs(e.clientX-startX)<4)return;
    moved=true;
    const span=Math.abs(cur-startBeat);
    if(span>maxExcursion)maxExcursion=span;
    if(span<1){
      state.loopDraft={start:cur,end:cur,collapsing:true};
    }else{
      state.loopDraft={start:Math.min(startBeat,cur),end:Math.max(startBeat,cur),collapsing:false};
    }
    syncLoopOverlay();
  };
  const onUp=e=>{
    cleanup();
    const cur=beatAt(e);
    if(handleEdge&&base){
      const res=resolveLoopEdgeResize(base,handleEdge,cur,total);
      if(res.collapsed){
        clearLoopRange({turnOffLoop:true,announce:'已拖合取消循环区间'});
      }else{
        applyLoopRange(res.range,{seek:false,announce:`${res.range.start/4+1}–${res.range.end/4} 小节循环`});
      }
      return;
    }
    if(moveBody&&base){
      if(!moved){if(allowSeek)audio.seek(startBeat);return;}
      const next=resolveLoopMove(base,cur-startBeat,total);
      applyLoopRange(next,{seek:false,announce:`循环区间移至第 ${next.start/4+1}–${next.end/4} 小节`});
      return;
    }
    if(!moved){if(allowSeek)audio.seek(startBeat);return;}
    const resolved=resolveLoopDrag(startBeat,cur,total);
    state.loopDraft=null;
    if(resolved){
      applyLoopRange(resolved,{seek:!audio.running,announce:`${resolved.start/4+1}–${resolved.end/4} 小节循环`});
    }else if((maxExcursion>=1.5||startedInsideExisting)&&base){
      clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});
    }else{
      syncLoopOverlay();
    }
  };
  activeLoopDragCancel=onCancel;
  document.addEventListener('pointermove',onMove);
  document.addEventListener('pointerup',onUp);
  document.addEventListener('pointercancel',onCancel);
  window.addEventListener('blur',onCancel,{once:true});
}

function pianoRulerPointerDown(event){
  if(event.button!==0&&event.button!==2)return;
  state.lastSurface='piano';
  const inner=$('piano-ruler-inner');
  if(!inner)return;
  const total=project.bars*4;
  const clipStart=currentClip()?.start||0;
  const patLen=editorLength();
  const rect=inner.getBoundingClientRect();
  const beatAt=e=>clamp(clipStart+clamp((e.clientX-rect.left)/state.beatWidth,0,patLen),0,total);
  if(event.button===2){
    event.preventDefault();event.stopPropagation();
    if(state.loopRange)clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});
    return;
  }
  const handleEl=event.target.closest('[data-piano-loop-handle]');
  if(handleEl&&state.loopRange){
    startRulerLoopSession(event,{beatAt,total,handleEdge:handleEl.dataset.pianoLoopHandle});
    return;
  }
  startRulerLoopSession(event,{beatAt,total});
}

function arrangePointerDown(event){if(event.button!==0&&event.button!==2)return;state.lastSurface='arrange';const ruler=event.target.closest('#time-ruler');if(ruler){
    // 标尺与循环条：轻点定位；拖动框选循环区间；拖左右边缘拉长或拖合取消；点 × 或右键取消。
    if(event.target.closest('#loop-clear-btn')){
      event.preventDefault();event.stopPropagation();
      clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});
      return;
    }
    if(event.button===2){
      event.preventDefault();event.stopPropagation();
      if(state.loopRange)clearLoopRange({turnOffLoop:true,announce:'已取消循环区间'});
      return;
    }
    const rect=ruler.getBoundingClientRect(),total=project.bars*4;
    const beatAt=e=>clamp((e.clientX-rect.left)/state.timelineBeat,0,total);
    const handleEl=event.target.closest('[data-loop-handle]');
    if(handleEl&&state.loopRange){
      startRulerLoopSession(event,{beatAt,total,handleEdge:handleEl.dataset.loopHandle});
      return;
    }
    if(event.target.closest('#loop-bar')&&state.loopRange){
      startRulerLoopSession(event,{beatAt,total,moveBody:true});
      return;
    }
    startRulerLoopSession(event,{beatAt,total});
    return;
  }const lane=event.target.closest('[data-lane]');if(!lane)return;const track=project.tracks.find(t=>t.id===lane.dataset.lane);const rect=lane.getBoundingClientRect();const target=event.target.closest('[data-clip]');const startBeat=snap((event.clientX-rect.left)/state.timelineBeat,1);const before=clone(project);
  if(target){let clip=track.clips.find(c=>c.id===target.dataset.clip);if(event.button===2){mutate('删除编排片段',()=>{track.clips=track.clips.filter(c=>c.id!==clip.id);});return;}chooseClip(track.id,clip.id);render();const original={...clip};const edge=event.target.classList.contains('clip-edge')?(event.target.classList.contains('left')?'left':'right'):null;let copied=false;beginGesture(event,before,edge?'调整片段长度':event.altKey?'关联复制片段':'移动片段',e=>{const delta=snap((e.clientX-event.clientX)/state.timelineBeat,state.grid||.25);if(event.altKey&&!edge&&!copied&&Math.abs(e.clientX-event.clientX)>3){clip={...original,id:uid()};track.clips.push(clip);state.clipId=clip.id;copied=true;}
      if(edge==='right'){clip.length=clamp(original.length+delta,.25,project.bars*4-clip.start);}
      else if(edge==='left'){
        const secondsPerBeat=60/project.bpm;
        if(track.kind==='audio'){
          // 左边缘：起点与源偏移一起移动，音频内容保持贴合时间轴
          const maxIn=original.sourceOffset/(secondsPerBeat||1);
          const bounded=clamp(delta,Math.max(-original.start,original.assetId?-maxIn:-1e9),original.length-.25);
          clip.start=original.start+bounded;clip.length=original.length-bounded;
          clip.sourceOffset=Math.max(0,original.sourceOffset+bounded*secondsPerBeat);
          if(clip.fadeIn>clip.length*secondsPerBeat/2)clip.fadeIn=clip.length*secondsPerBeat/2;
        }else{
          clip.start=original.start+clamp(delta,-original.start,original.length-.25);
          clip.length=original.length-(clip.start-original.start);
        }
      }
      else clip.start=clamp(original.start+delta,0,project.bars*4-clip.length);
      $('track-lanes').innerHTML=trackLanes();updatePlayheads();});return;}
  if(event.button===2)return;const switchedTrack=state.trackId!==track.id;chooseClip(track.id,track.kind==='audio'?(track.clips[0]?.id||null):null);if(track.kind==='audio'){audio.seek(startBeat);if(switchedTrack)render();return;}if(switchedTrack)render();const pattern=track.patterns[0];let created=null;
  const doubleClick=lastLaneClick&&lastLaneClick.trackId===track.id&&Math.abs(lastLaneClick.beat-startBeat)<1&&performance.now()-lastLaneClick.time<420;lastLaneClick={trackId:track.id,beat:startBeat,time:performance.now()};if(event.detail===2||doubleClick){lastLaneClick=null;mutate('放置 Pattern',()=>{const start=clamp(startBeat,0,project.bars*4-.25);created={id:uid(),patternId:pattern.id,start,length:Math.min(pattern.length,project.bars*4-start)};track.clips.push(created);chooseClip(track.id,created.id);});return;}
  audio.seek(startBeat);beginGesture(event,before,'绘制编排片段',e=>{if(Math.abs(e.clientX-event.clientX)<5&&!created)return;if(!created){lastLaneClick=null;created={id:uid(),patternId:pattern.id,start:clamp(startBeat,0,project.bars*4-.25),length:.25};track.clips.push(created);state.clipId=created.id;state.patternId=pattern.id;}created.length=clamp(snap((e.clientX-rect.left)/state.timelineBeat-created.start,1)+1,.25,project.bars*4-created.start);$('track-lanes').innerHTML=trackLanes();});
}

function deleteSelected(){if(state.notes.size){mutate('删除音符',()=>{currentPattern().notes=currentPattern().notes.filter(n=>!state.notes.has(n.id));state.notes.clear();});return;}if(state.lastSurface==='arrange'&&currentClip()){mutate('删除编排片段',()=>{const track=currentTrack();track.clips=track.clips.filter(c=>c.id!==state.clipId);state.clipId=null;});return;}if(!state.notes.size)return;mutate('删除音符',()=>{currentPattern().notes=currentPattern().notes.filter(n=>!state.notes.has(n.id));state.notes.clear();});}
function doTapTempo(){
  const result=tapTempo(tapState);
  if(result.ignored)return;
  if(result.reset&&state.tapBpm)state.tapBpm=null;
  if(result.bpm){
    state.tapBpm=result.bpm;
    state.tapCount=result.count;
    mutate('点按定速',()=>{project.bpm=result.bpm;});
  }else{
    state.tapCount=result.count;
    render();
  }
}
async function togglePlay(){
  if(state.playPreparing){state.playCancelRequested=true;audio.cancelPendingPlay();toast('正在取消播放准备…');return;}
  if(state.busy)return;
  if(audio.running){audio.pause();return;}
  state.previewing=false;
  state.playCancelRequested=false;
  state.busy=true;state.playPreparing=true;
  try{
    for(let attempt=0;attempt<4;attempt++){
      await ensureVoicebankForProject();
      if(state.playCancelRequested){toast('已取消播放准备');return;}
      const revision=state.revision;
      setProgress(attempt?'参数已更新，正在重新合成歌声…':'正在准备播放…',0,0,true);
      const result=await audio.play(project,audio.position,{
        onProgress:({done,total})=>setProgress(`正在合成歌声 ${done}/${total} · 完成后自动播放`,done,total,true),
        shouldCancel:()=>state.playCancelRequested||state.revision!==revision
      });
      if(result?.cancelled){
        if(state.playCancelRequested){toast('已取消播放准备');return;}
        continue;
      }
      const info=audio.vocalInfo||{};
      if(project.tracks.some(t=>t.kind==='vocal')){
        if(!state.voicebank&&project.tracks.some(t=>t.kind==='vocal'&&!['diffsinger','builtin','vocaloid'].includes(t.vocal?.engine)))toast('UTAU 歌声轨需要先选择声库，或在「歌姬舞台」一键切换内置歌姬。');
        if(info.misses)toast(`歌声有 ${info.misses} 项未能渲染 · ${info.details?.[0]?.reason||'请检查歌词和声库'}`);
      }
      const missingAudio=audio.audioInfo?.missing||[];
      if(missingAudio.length)toast(`有 ${missingAudio.length} 个音频素材缺失，该片段不会发声。`);
      return;
    }
  }catch(error){errorMessage(error);}
  finally{state.playCancelRequested=false;state.playPreparing=false;state.busy=false;clearProgress();}
}

audio.setProject(project);audio.onPosition=()=>updatePlayheads();if(project.soundfont!==false)ensureSoundFont();restoreVoicebank();refreshAudioInputs();audio.onRunning=()=>{refreshMixerRate();startMeters();const b=$('play');if(b){b.innerHTML=icon(audio.running?'pause':'play');b.classList.toggle('playing',audio.running);b.setAttribute('aria-label',audio.running?'暂停':'播放');}};

async function importAudioToTrack(){
  if(!bridge){toast('导入音频需要在桌面应用内进行。');return;}
  try{
    const result=await bridge.importAudio();
    if(!result.ok)throw new Error(result.error);
    if(result.canceled)return;
    const asset=result.asset;
    const seconds=await probeAudioDuration(asset.assetId);
    addAudioClipToTrack(asset,seconds);
  }catch(error){errorMessage(error);}
}
async function probeAudioDuration(assetId){
  try{
    const ctx=await audio.ensure();
    const response=await fetch(`museline://audio/${encodeURIComponent(assetId)}`);
    if(!response.ok)return 4;
    const decoded=await ctx.decodeAudioData(await response.arrayBuffer());
    return decoded.duration;
  }catch{return 4;}
}
function addAudioClipToTrack(asset,seconds,sourceOffset=0,startShiftBeats=0){
  mutate('添加音频片段',()=>{
    let track=currentTrack();
    if(track.kind!=='audio'){track=createAudioTrack('音频轨',Math.min(16,project.bars*4));project.tracks.push(track);}
    const start=Math.min(project.bars*4-.25,clipInsertStart(track)+Math.max(0,startShiftBeats||0));
    const length=Math.max(.25,Math.min(project.bars*4-start,seconds*project.bpm/60));
    const clip=audioClip({assetId:asset.assetId,start,length,sourceOffset,fadeIn:.05,fadeOut:.15,name:asset.name});
    clip.takes=[{id:'take-1',name:'Take 1',assetId:asset.assetId,fileName:asset.name,duration:seconds,sourceOffset}];
    clip.activeTakeId='take-1';
    track.clips.push(clip);
    chooseClip(track.id,clip.id);
  });
  toast('音频已加入 · 支持多 Take 切换与延迟补偿');
}
function clipInsertStart(track){
  const last=track.clips.reduce((max,clip)=>Math.max(max,clip.start+clip.length),0);
  return Math.min(project.bars*4-.25,last);
}
async function relocateFirstMissing(){
  const [assetId]=Object.keys(state.audioMissing);
  if(!assetId){toast('没有缺失的素材。');return;}
  try{
    const result=await bridge.relocateAudio({assetId});
    if(!result.ok)throw new Error(result.error);
    if(result.canceled)return;
    delete state.audioMissing[assetId];
    audio.audioLibrary.clear();
    toast('素材已重新定位：'+result.asset.name);
    render();
  }catch(error){errorMessage(error);}
}
async function collectAssets(){
  if(!bridge)return;
  const ids=audioSegmentsAssetIds();
  const sampleIds=samplerSampleIds(project);
  if(!ids.length&&!sampleIds.length){toast('工程里没有音频素材或采样。');return;}
  try{
    let copied=0,missing=0;
    if(ids.length){
      const result=await bridge.collectAudio({assetIds:ids});
      if(!result.ok)throw new Error(result.error);
      if(result.canceled)return;
      copied+=result.copied.length;missing+=result.missing.length;
    }
    if(sampleIds.length){
      const result=await bridge.collectSamples({ids:sampleIds});
      if(!result.ok)throw new Error(result.error);
      if(result.canceled)return;
      copied+=result.copied.length;missing+=result.missing.length;
    }
    toast(`已收集 ${copied} 个素材${missing?`，${missing} 个缺失`:''}`);
  }catch(error){errorMessage(error);}
}
function addAutomationPoint(){
  const track=currentTrack();
  const param=state.automationParam;
  const beat=Math.max(0,Math.min(project.bars*4,audio.position));
  mutate('添加自动化点',()=>{
    const points=automationPoints(track,param);
    if(points.length>=AUTOMATION_MAX_POINTS)throw new Error('这一条自动化的控制点已达上限。');
    const current=automationValueAt(points,beat)??automationBaseValue(track,param);
    const existing=points.findIndex(point=>Math.abs(point.beat-beat)<0.02);
    if(existing>=0)points[existing].value=current;
    else points.push({beat,value:current});
    track.automation={...(track.automation||{}),[param]:sortAutomation(points)};
  });
  toast(`已在第 ${+beat.toFixed(2)} 拍加入${AUTOMATION_PARAMS[param].name}控制点`);
}
function splitAudioClip(){
  const track=currentTrack();
  if(track?.kind!=='audio'){toast('先选中一个音频片段。');return;}
  const clip=track.clips.find(item=>item.id===state.clipId);
  if(!clip){toast('先选中一个音频片段。');return;}
  const beat=audio.position;
  if(beat<=clip.start+0.06||beat>=clip.start+clip.length-0.06){toast('把播放头移到片段内部再切片。');return;}
  mutate('切开音频片段',()=>{
    const secondsPerBeat=60/project.bpm;
    const leftBeats=beat-clip.start;
    const right={...clip,id:uid(),start:beat,length:clip.length-leftBeats,sourceOffset:clip.sourceOffset+leftBeats*secondsPerBeat,fadeIn:0,fadeOut:clip.fadeOut||0};
    clip.length=leftBeats;
    // 切开处的左段不再是“结尾”，不该套用原来的淡出，否则切口会凹一下
    clip.fadeOut=0;
    track.clips.push(right);
    state.clipId=right.id;
  });
  toast('已在播放头切片 · 两段共用同一素材');
}
function trimAudioClip(){
  const track=currentTrack();
  if(track?.kind!=='audio')return;
  const clip=track.clips.find(item=>item.id===state.clipId);
  if(!clip)return;
  const beat=audio.position;
  if(beat<=clip.start+0.06||beat>=clip.start+clip.length-0.06){toast('把播放头移到片段内部再裁剪。');return;}
  mutate('裁剪音频片段',()=>{
    const secondsPerBeat=60/project.bpm;
    const leftBeats=beat-clip.start;
    clip.sourceOffset=clip.sourceOffset+leftBeats*secondsPerBeat;
    clip.start=beat;
    clip.length=clip.length-leftBeats;
    clip.fadeIn=Math.min(clip.fadeIn||0,clip.length*secondsPerBeat/2);
  });
  waveformCache.clear();
}
function audioSegmentsAssetIds(){
  const ids=new Set();
  for(const track of project.tracks)if(track.kind==='audio')for(const clip of track.clips)if(clip.assetId)ids.add(clip.assetId);
  return [...ids];
}
async function refreshAudioStatus(){
  if(!bridge?.audioStatus)return;
  const ids=audioSegmentsAssetIds();
  const sampleIds=samplerSampleIds(project);
  if(sampleIds.length&&bridge.sampleStatus){
    try{const result=await bridge.sampleStatus({ids:sampleIds});if(result.ok){state.sampleMissing=Object.fromEntries(result.missing.map(item=>[item.id,item.reason]));if(result.missing.length)toast(`有 ${result.missing.length} 个采样缺失，可在采样浏览器里重新定位。`);}}catch{}
  }
  if(!ids.length){state.audioMissing={};return;}
  try{
    const result=await bridge.audioStatus({assetIds:ids});
    if(!result.ok)throw new Error(result.error);
    state.audioMissing=Object.fromEntries(result.missing.map(item=>[item.assetId,item.reason]));
    if(result.missing.length)toast(`有 ${result.missing.length} 个音频素材缺失，可在检查器里重新定位。`);
  }catch{}
}
let monitorCtx=null, monitorStream=null, monitorRaf=0, monitorPending=false, monitorSeq=0, recCountInAbort=false;
function stopInputMonitor(){
  monitorSeq+=1;
  monitorPending=false;
  if(monitorRaf)cancelAnimationFrame(monitorRaf);monitorRaf=0;
  try{monitorStream?.getTracks().forEach(t=>t.stop());}catch{}
  monitorStream=null;
  try{monitorCtx?.close();}catch{}
  monitorCtx=null;
  state.inputMonitorActive=false;state.inputLevel=0;
}
async function toggleInputMonitor(){
  if(state.inputMonitorActive||monitorPending){stopInputMonitor();render();return;}
  monitorPending=true;
  const seq=++monitorSeq;
  let localStream=null, localCtx=null;
  try{
    localStream=await openRecordingStream();
    if(seq!==monitorSeq){try{localStream.getTracks().forEach(t=>t.stop());}catch{}return;}
    localCtx=new AudioContext();
    const src=localCtx.createMediaStreamSource(localStream);
    const analyser=localCtx.createAnalyser();analyser.fftSize=512;
    const monGain=localCtx.createGain();monGain.gain.value=0.35;
    src.connect(analyser);
    src.connect(monGain).connect(localCtx.destination);
    monitorCtx=localCtx;monitorStream=localStream;monitorPending=false;state.inputMonitorActive=true;
    const data=new Float32Array(analyser.fftSize);
    const loop=()=>{
      if(!state.inputMonitorActive||!monitorCtx)return;
      analyser.getFloatTimeDomainData(data);
      let peak=0;for(let i=0;i<data.length;i++){const a=Math.abs(data[i]);if(a>peak)peak=a;}
      state.inputLevel=Math.min(1,peak*1.4);
      const bar=$('rec-input-bar'), clip=$('rec-input-clip');
      if(bar)bar.style.width=Math.round(state.inputLevel*100)+'%';
      if(clip)clip.classList.toggle('lit',state.inputLevel>0.94);
      monitorRaf=requestAnimationFrame(loop);
    };
    monitorRaf=requestAnimationFrame(loop);
    render();
    toast('已开启 Cakewalk 输入监听（佩戴耳机可避免啸叫）');
  }catch(err){
    try{localStream?.getTracks().forEach(t=>t.stop());}catch{}
    try{localCtx?.close();}catch{}
    stopInputMonitor();reportRecordingError(err);render();
  }
}
function bindRecPopover(){
  const pop=$('rec-popover');if(!pop)return;
  pop.onclick=e=>e.stopPropagation();
  const inp=$('rec-pop-input');
  if(inp)inp.onchange=e=>{
    selectRecordingInput(e.target.value);
    toast('已切换录音输入声卡：'+(e.target.selectedOptions?.[0]?.textContent||'系统默认'));
  };
  const refBtn=$('rec-pop-refresh');
  if(refBtn)refBtn.onclick=async()=>{
    await refreshAudioInputs();
    render();
    toast(`已刷新音频输入设备（检测到 ${state.audioInputs.length} 个输入声卡/麦克风）`);
  };
  pop.querySelectorAll('[data-rec-countin]').forEach(btn=>btn.onclick=()=>{
    state.recConfig=saveRecordingConfig({...state.recConfig,countInBars:Number(btn.dataset.recCountin)});
    render();
  });
  const punch=$('rec-punch-toggle');
  if(punch)punch.onclick=()=>{
    state.recConfig=saveRecordingConfig({...state.recConfig,punchEnabled:!state.recConfig.punchEnabled});
    render();
  };
  const autoDn=$('rec-autodenoise-toggle');
  if(autoDn)autoDn.onclick=()=>{
    state.recConfig=saveRecordingConfig({...state.recConfig,autoDenoise:!state.recConfig.autoDenoise});
    render();
  };
  const mon=$('rec-monitor-toggle');
  if(mon)mon.onclick=()=>toggleInputMonitor();
  const lat=$('rec-latency-ms');
  if(lat)lat.onchange=e=>{
    state.recConfig=saveRecordingConfig({...state.recConfig,latencyMs:Number(e.target.value)});
  };
  const clrArm=$('rec-clear-armed');
  if(clrArm)clrArm.onclick=()=>{
    state.armed.clear();
    render();
    toast('已取消全部预录声部');
  };
}
function playCountInClick(accent){
  try{
    audio.ensure().then(ctx=>{
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.type='triangle';osc.frequency.value=accent?1280:880;
      g.gain.setValueAtTime(accent?0.24:0.15,ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.045);
      osc.connect(g).connect(ctx.destination);
      osc.start();osc.stop(ctx.currentTime+0.05);
    }).catch(()=>{});
  }catch{}
}
async function toggleRecordAudio(){
  if(state.recordingAudio){audioRecorder?.stop();return;}
  if(state.recCountInText){recCountInAbort=true;state.recCountInText='';render();return;}
  if(state.busy||state.recording||recordingInputPending)return;
  const cfg=state.recConfig;
  const usePunch=Boolean(cfg.punchEnabled&&state.loopRange);
  let stream;
  try{
    stream=await openRecordingStream();
    if(cfg.countInBars>0){
      recCountInAbort=false;
      const ok=await runCountIn({
        bpm:project.bpm,bars:cfg.countInBars,
        playClick:playCountInClick,
        onBeat:({remaining})=>{state.recCountInText=String(remaining);render();},
        isCancelled:()=>recCountInAbort
      });
      state.recCountInText='';
      if(!ok){stream.getTracks().forEach(t=>t.stop());render();return;}
    }
    const chunks=[];
    const recorder=new MediaRecorder(stream);
    audioRecordCanceled=false;
    audioRecorder=recorder;state.recordingAudio=true;render();
    let punchTimer=0;
    if(usePunch){
      const punchBeats=Math.max(1,state.loopRange.end-state.loopRange.start);
      const punchMs=(punchBeats*60/Math.max(30,project.bpm))*1000;
      audio.seek(state.loopRange.start);
      if(!audio.running)await audio.play(project).catch(()=>{});
      if(audioRecorder!==recorder)return;
      punchTimer=setTimeout(()=>{if(audioRecorder===recorder&&recorder.state==='recording')recorder.stop();},punchMs);
    }
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.onstop=async()=>{
      clearTimeout(punchTimer);
      stream.getTracks().forEach(t=>t.stop());
      const wasCanceled=audioRecordCanceled;audioRecordCanceled=false;
      state.recordingAudio=false;audioRecorder=null;render();
      if(wasCanceled){toast('已取消音频录制');return;}
      try{
        const blob=new Blob(chunks,{type:recorder.mimeType});
        const ctx=await audio.ensure();
        const decoded=await ctx.decodeAudioData(await blob.arrayBuffer());
        const wav=encodeAudioBufferToWav(decoded);
        const takeName='录音-'+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'.wav';
        const stored=await bridge.storeAudio({name:takeName,bytes:wav});
        if(!stored.ok)throw new Error(stored.error);
        const {sourceOffset:offsetSec,startShiftBeats}=applyLatencyShift(decoded.duration,cfg.latencyMs,project.bpm);
        const track=currentTrack();
        const existingClip=track?.kind==='audio'?track.clips.find(c=>c.id===state.clipId):null;
        if(existingClip&&(usePunch||existingClip.takes?.length)){
          mutate('录制新 Take',()=>{
            recordTakeToClip(existingClip,{assetId:stored.asset.assetId,name:takeName,duration:decoded.duration,sourceOffset:offsetSec});
            if(startShiftBeats>0)existingClip.start=Math.min(project.bars*4-existingClip.length,existingClip.start+startShiftBeats);
          });
          toast(`已保存至 ${existingClip.takes.at(-1)?.name||'新 Take'}（可在检查器自由切换 Take）`);
        }else{
          addAudioClipToTrack(stored.asset,decoded.duration,offsetSec,startShiftBeats);
        }
        if(cfg.autoDenoise){
          await spectralDenoiseCurrentClip({silent:true});
          toast('录音已保存，并自动完成 FFT 频谱降噪新建干净 Take（原声保留在上一 Take）');
        }
      }catch(error){errorMessage(error);}
    };
    recorder.start();
    toast(usePunch?'Cakewalk 穿插录音中…将在循环终点自动切出':'正在录制到音频轨…再次点击结束');
    watchRecordingInput(stream).catch(()=>{});
  }catch(error){stream?.getTracks().forEach(track=>track.stop());audioRecorder=null;state.recordingAudio=false;state.recCountInText='';render();reportRecordingError(error);}
}
let recordingInputPending=false;
try{state.audioInputId=localStorage.getItem('museline-audio-input')||'';}catch{}
function selectRecordingInput(id){
  state.audioInputId=id;
  try{localStorage.setItem('museline-audio-input',id);}catch{}
}
function recordingInputOptions(){
  const devices=state.audioInputs.filter(device=>device.deviceId&&device.deviceId!=='default');
  const missing=state.audioInputId&&state.audioInputId!=='default'&&!devices.some(device=>device.deviceId===state.audioInputId);
  return `<option value="">系统默认</option>${missing?`<option value="${esc(state.audioInputId)}" selected>上次所选设备（当前不可用）</option>`:''}${devices.map((device,index)=>`<option value="${esc(device.deviceId)}" ${device.deviceId===state.audioInputId?'selected':''}>${esc(device.label||`输入设备 ${index+1}`)}</option>`).join('')}`;
}
async function openRecordingStream(){
  recordingInputPending=true;
  try{
    const stream=await requestRecordingInput(navigator.mediaDevices,state.audioInputId);
    await refreshAudioInputs();
    return stream;
  }finally{recordingInputPending=false;}
}
// 有流但没声音：系统隐私拒绝时 Chromium 会给一条静音轨而不是报错，
// 光看 NotAllowedError 是发现不了的。录到 1.5 秒仍是全零就明确提示。
async function watchRecordingInput(stream){
  if(!stream)return false;
  let context=null;
  try{
    context=new AudioContext();
    const source=context.createMediaStreamSource(stream);
    const analyser=context.createAnalyser();
    analyser.fftSize=1024;
    source.connect(analyser);
    const data=new Float32Array(analyser.fftSize);
    const started=performance.now();
    let peak=0;
    while(performance.now()-started<1500){
      analyser.getFloatTimeDomainData(data);
      for(const value of data){const magnitude=Math.abs(value);if(magnitude>peak)peak=magnitude;}
      if(peak>1e-4)return false;
      if(!stream.active)break;
      await new Promise(resolve=>setTimeout(resolve,60));
    }
    toast(isWindows?'麦克风没有收到声音：检查 Windows「设置 → 隐私和安全性 → 麦克风」是否允许桌面应用访问麦克风，或在设备设置里换一个输入设备。':'麦克风没有收到声音：检查 macOS「隐私与安全性 → 麦克风」是否允许本应用，或在设备设置里换一个输入设备。','error');
    return true;
  }catch{return false;}
  finally{try{await context?.close();}catch{}}
}
function reportRecordingError(error){
  if(error.name==='NotAllowedError')toast(isWindows?'麦克风尚未授权。检查 Windows 隐私设置里的麦克风权限，或导入录好的音频。':'麦克风尚未授权。检查 macOS 麦克风设置，或导入录好的音频。','error');
  else if(['OverconstrainedError','NotFoundError'].includes(error.name))toast('所选录音输入不可用。请重新连接设备，或在设备设置选择系统默认。','error');
  else errorMessage(error);
}
async function refreshAudioInputs(){
  try{
    const devices=await navigator.mediaDevices.enumerateDevices();
    state.audioInputs=devices.filter(device=>device.kind==='audioinput');
  }catch{state.audioInputs=[];}
}
function encodeAudioBufferToWav(buffer){
  const channels=buffer.numberOfChannels,frames=buffer.length,rate=buffer.sampleRate;
  const out=new ArrayBuffer(44+frames*channels*2),view=new DataView(out);
  const write=(offset,text)=>{for(let i=0;i<text.length;i++)view.setUint8(offset+i,text.charCodeAt(i));};
  write(0,'RIFF');view.setUint32(4,out.byteLength-8,true);write(8,'WAVE');write(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);
  view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,frames*channels*2,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
  let offset=44;
  for(let i=0;i<frames;i++)for(let c=0;c<channels;c++){const sample=Math.max(-1,Math.min(1,data[c][i]));view.setInt16(offset,Math.round(sample*(sample<0?32768:32767)),true);offset+=2;}
  return new Uint8Array(out);
}
function applySoundFont(){audio.setSoundFont(project.soundfont===false?null:state.sf2);}
async function applyTone(){if(!state.sf2)return;try{state.sf2=await loadSoundFontBank({toneMode:project.soundfontTone||'faithful'});applySoundFont();}catch(error){errorMessage(error);}}
async function ensureSoundFont(){
  if(state.sf2)return state.sf2;
  if(state.sf2Status==='loading'||state.sf2Status==='error')return null;
  state.sf2Status='loading';updateSoundFontStatus();
  try{state.sf2=await loadSoundFontBank({toneMode:project.soundfontTone||'faithful'});state.sf2Status='ready';state.banks.set('core',state.sf2);audio.setSoundFonts(state.banks);applySoundFont();if(state.sf2.font.presets.length)toast('采样音色已载入 · '+state.sf2.font.presets.length+' 个音色');}
  catch(error){state.sf2Status='error';state.sf2Error=error.message;state.sf2=null;}
  updateSoundFontStatus();render();return state.sf2;
}
function updateSoundFontStatus(){const button=$('toggle-soundfont');if(button){button.innerHTML=icon(project.soundfont===false?'spark':'keys');const label=soundfontLabel();button.title=label;button.setAttribute('aria-label',label);}}
const voiceController=new VoiceController({lang:'zh-CN'});
function agentContext(){
  return {
    project,
    state,
    mutate,
    chooseClip,
    getBlueprint:()=>state.aiBlueprint||project.aiBlueprint||null,
    setBlueprint:bp=>{state.aiBlueprint=bp;project.aiBlueprint=bp;},
    renderMixPcm:async({startBar=0,bars=8}={})=>{
      try{
        await ensureSoundFont();
        const snap=clone(project);
        const startBeat=Math.max(0,Number(startBar)||0)*4;
        const winBars=Math.min(8,Math.max(2,Number(bars)||8));
        const endBeat=Math.min(snap.bars*4,startBeat+winBars*4);
        if(endBeat<=startBeat)return null;
        snap.bars=Math.min(snap.bars,Math.ceil(endBeat/4));
        const buf=await renderProjectBuffer(snap,{
          bank:audio.bank,
          banks:audio.banks,
          sampleRate:22050,
          channels:2,
          masterLimiter:true,
          vocalSegments:audio.vocalSegments,
          audioSegments:audio.audioSegments,
          samplerAssets:audio.samplerBuffers
        });
        if(!buf||buf.length<64)return null;
        const sr=buf.sampleRate||22050;
        const spb=60/(snap.bpm||120);
        const startIdx=Math.min(buf.length,Math.max(0,Math.floor(startBeat*spb*sr)));
        const endIdx=Math.min(buf.length,Math.max(startIdx,Math.ceil(endBeat*spb*sr)));
        if(endIdx-startIdx<64)return null;
        const ch0=buf.getChannelData(0);
        const ch1=buf.numberOfChannels>1?buf.getChannelData(1):ch0;
        return {
          left:ch0.subarray(startIdx,endIdx),
          right:ch1.subarray(startIdx,endIdx),
          sampleRate:sr
        };
      }catch{return null;}
    },
    playAtBar:async bar=>{audio.seek(bar*4);if(!audio.running)await togglePlay();},
    stopAudio:()=>{if(audio.running)audio.pause();},
    undo,
    redo,
    saveOrExport:async fmt=>{
      if(fmt==='midi')return doExport('mid');
      if(fmt==='wav')return doExport('wav');
      return saveProject();
    }
  };
}
if(bridge?.onMcpExec){
  bridge.onMcpExec(async({reqId,tool,args})=>{
    try{
      const result=await executeAgentTool(tool,args||{},agentContext());
      bridge.replyMcpExec(reqId,result);
    }catch(err){
      bridge.replyMcpExec(reqId,{ok:false,error:String(err?.message||err)});
    }
  });
}
function renderAiMarkdown(raw=''){
  const safe=esc(String(raw||''));
  return safe
    .replace(/`([^`\n]+)`/g,'<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>')
    .replace(/^\s*[-•]\s+/gm,'• ')
    .replace(/\n/g,'<br>');
}
async function copyTextToClipboard(text){
  const str=String(text||'');
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(str);return true;}
  }catch{}
  try{
    const ta=document.createElement('textarea');
    ta.value=str;ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();
    const ok=document.execCommand('copy');
    ta.remove();
    return ok;
  }catch{return false;}
}
function aiPanel(){
  const connected=Boolean(state.connection?.model);
  const offset=Math.max(0,state.aiMessages.length-18);
  const msgs=state.aiMessages.slice(offset);
  const steps=state.aiSteps;
  const confirm=state.aiPendingConfirm;
  const bp=state.aiBlueprint||project.aiBlueprint||null;
  const costLabel=state.aiCost.totalTokens
    ? `${state.aiCost.totalTokens.toLocaleString()} tok · ≈ \$${state.aiCost.usd.toFixed(4)}`
    : '本次尚未消耗 API Token';
  const allSkills=getAllSkills();
  const skillChips=allSkills.map(s=>{
    const on=state.aiPinnedSkills.has(s.id);
    return `<button type="button" class="ai-skill-chip ${on?'on':''} ${s.category==='custom'?'custom':''}" data-toggle-skill="${s.id}" title="${esc(s.desc)}">${on?'✦ ':''}${esc(s.short)}</button>`;
  }).join('');
  return `<aside class="ai-panel" aria-label="Harmonia Super Music Agent 2.0">
    <div class="ai-head">
      <button class="icon-btn" id="close-ai" aria-label="关闭 AI 助手">${icon('close')}</button>
      <b class="ai-head-title">${icon('spark')}<span>Music Agent 2.0</span></b>
      <div class="ai-mode-tabs" role="tablist" aria-label="创作模式">
        <button type="button" class="ai-tab ${state.aiMode==='chat'?'active':''}" data-ai-mode="chat">精修编辑</button>
        <button type="button" class="ai-tab ${state.aiMode==='auto'?'active':''}" data-ai-mode="auto">自主制作</button>
      </div>
    </div>
    <div class="connection ${connected?'connected':''}">
      <span><i></i>${esc(connected?`${state.connection.model} · SSE 流式`:'未配置云端模型 · 可用本地乐理 2.0')}</span>
      <button type="button" id="ai-settings">AI / MCP ${icon('arrow')}</button>
    </div>
    <div class="ai-toolbar-mini">
      <button type="button" class="small-btn" id="ai-undo" ${history.undoStack.length?'':'disabled'} title="撤销 AI 执行的上一步操作">${icon('undo')}撤销</button>
      <button type="button" class="small-btn" id="ai-restore-snap" ${state.aiSnapshot?'':'disabled'} title="恢复到本轮 AI 运行前的自动快照">快照</button>
      <button type="button" class="small-btn" id="ai-clear-chat" ${msgs.length?'':'disabled'} title="清空对话记录">清空</button>
      <button type="button" class="small-btn ${state.aiContinuous?'active':''}" id="ai-continuous" title="多角色制作闭环：立蓝图 → 动机作曲 → 混音 → 0-100严苛审听自动返工">多轮闭环</button>
      <button type="button" class="small-btn ${state.aiEcoMode?'active':''}" id="ai-eco" title="仅在开启时走 0 Token 本地直连；关闭时始终调用你配置的云端/本机大模型">⚡0-Tok</button>
      <span class="ai-lock-badge" title="AI 保护声部数">${icon('lock')}${project.tracks.filter(t=>t.locked).length}</span>
    </div>
    <div class="ai-skill-bar" aria-label="12+ 大师 Skill 技能挂载">
      <span class="ai-skill-label" title="12 套大师编曲/人声/混音技能包，支持 + 自定义技能">Skills</span>
      ${skillChips}
      <button type="button" class="ai-skill-chip add-skill" id="ai-add-skill" title="新增自定义编曲/混音 Skill">+ 技能</button>
    </div>
    ${bp?`<div class="ai-blueprint-card" title="持久化创作白板（全程防失忆）">
      <b>📋 ${esc(bp.title||project.name)}</b>
      <span>${esc([bp.style,bp.bpm?`${bp.bpm} BPM`:'',bp.key,bp.progression].filter(Boolean).join(' · '))}</span>
      ${state.aiLastScore!=null?`<em class="ai-score-pill ${state.aiLastScore>=85?'hi':''}">${state.aiLastScore}/100</em>`:''}
    </div>`:''}
    <div class="ai-chat-log" id="ai-chat-log">
      ${msgs.length?msgs.map((m,i)=>{
        const absIdx=offset+i;
        const copied=state.aiCopiedIdx===absIdx;
        return `<div class="ai-msg ai-msg-${m.role}">
          <div class="ai-msg-meta">
            <span class="ai-msg-who">${m.role==='user'?'你':'Harmonia Agent'}${m.skills?.length?` · <em>${esc(m.skills.join(' + '))}</em>`:''}${m.score!=null?` · <b class="ai-msg-score">${m.score}分</b>`:''}</span>
            <span class="ai-msg-actions">
              <button type="button" class="ai-msg-btn ${copied?'copied':''}" data-copy-msg="${absIdx}" title="一键复制此条消息">${copied?'✓ 已复制':'复制'}</button>
              ${m.role==='assistant'&&!state.aiBusy?`<button type="button" class="ai-msg-btn" data-continue-msg="${absIdx}" title="让 AI 基于当前工程继续深化编曲、加声部或混音">继续深化</button>`:''}
            </span>
          </div>
          ${m.reasoning?`<details class="ai-reasoning-box"><summary>🧠 深度思考过程（${m.reasoning.length} 字）</summary><pre>${esc(m.reasoning)}</pre></details>`:''}
          <div class="ai-msg-body">${renderAiMarkdown(m.text)}</div>
          ${m.tools?.length?`<div class="ai-tool-chips">${m.tools.map(t=>`<span class="ai-tool-chip ${t.ok?'ok':'err'}">${t.ok?'✓':'!'} ${esc(t.summary)}</span>`).join('')}</div>`:''}
        </div>`;
      }).join(''):`<div class="ai-empty-guide">
        <b>Super Music Agent 2.0 · 36 项全栈 DAW 能力</b>
        <p>拥有「眼睛」读乐谱、「耳朵」听频谱/LUFS，支持大模型写灵魂动机 + 本地乐理 2.0 展开、AI 歌声填词/疾走电音/Melodyne 调校、Pro-Q/Soundgoodizer/BOSS 混音与六维 0–100 严苛自检闭环。</p>
      </div>`}
      ${state.aiBusy?`<div class="ai-loading-card" role="status" aria-live="polite">
        <div class="ai-loading-row"><span class="spinner"></span><b class="ai-loading-label">${esc(state.aiStatusText||'正在流式推理…')}</b><em class="ai-loading-pct">${Math.round(state.aiProgress)}%</em></div>
        <div class="ai-loading-track"><i class="ai-loading-fill" style="width:${Math.round(state.aiProgress)}%"></i></div>
        <div class="ai-stream-reasoning ${state.aiStreamReasoning?'':'hidden'}" id="ai-stream-reasoning">${esc(state.aiStreamReasoning.slice(-260))}</div>
        <div class="ai-stream-text ${state.aiStreamText?'':'hidden'}" id="ai-stream-text">${esc(state.aiStreamText.slice(-300))}</div>
      </div>`:''}
      ${steps.length?`<div class="ai-progress-box">${steps.map(s=>`<div class="ai-step ${s.done?'done':'running'}"><i></i><span>${esc(s.label)}</span></div>`).join('')}</div>`:''}
    </div>
    ${confirm?`<div class="ai-confirm-card" role="alertdialog" aria-label="破坏性操作确认">
      <b>需要确认：${esc(confirm.summary)}</b>
      <p>该操作会移除工程数据（执行后仍可按 ⌘Z 撤销）。</p>
      <div class="ai-confirm-actions">
        <button type="button" id="ai-confirm-no">取消</button>
        <button type="button" class="primary" id="ai-confirm-yes">确认执行</button>
      </div>
    </div>`:''}
    ${state.aiError?`<div class="ai-error" role="alert">${esc(state.aiError)}</div>`:''}
    <div class="suggestions">
      <button type="button" data-prompt="创作一首东方 Project 弹幕风燃曲（164 BPM 小调）：立蓝图，用 ZUN号 写一段高昂有记忆点的英雄主旋律动机并展开，配 16 分钢琴巴洛克琶音、疾走贝斯与东方鼓组，挂 Pro-Q 和 Soundgoodizer 做完频谱质检后播放试听。">东方 ZUN 燃曲</button>
      <button type="button" data-prompt="创作一首术力口疾走电音摇滚（156 BPM），新建 AI 主唱轨并填日文歌词，配失真吉他强力和弦、拨片贝斯与高速摇滚鼓，开启疾走电音调音与人声通透混音链。">术力口疾走摇滚</button>
      <button type="button" data-prompt="运行真实听觉频谱分析与六维质检，指出当前工程的频段冲突、响度与旋律短板，并直接用 Pro-Q / Soundgoodizer / BOSS 单块和声像调整把综合分修到 85 分以上。">听觉质检 + 精修</button>
    </div>
    <div class="ai-composer">
      <textarea id="ai-prompt" aria-label="向 AI 音乐助手下达指令" maxlength="2000" placeholder="${state.aiListening?'正在聆听语音指令…':'输入创作/编曲/填词/混音指令（回车即发，Shift+回车换行），或点麦克风说话…'}">${esc(state.aiPrompt)}</textarea>
      <div class="ai-composer-actions">
        <button type="button" class="icon-btn ai-mic-btn ${state.aiListening?'listening':''}" id="ai-mic" title="${state.aiListening?'点击停止语音输入':'语音控制（说话下达创作指令）'}" aria-label="语音控制" aria-pressed="${state.aiListening}">${icon('mic')}</button>
        <button type="button" class="ai-fullaccess-btn ${state.aiFullAccess?'on':''}" id="ai-fullaccess" aria-pressed="${state.aiFullAccess}" title="${state.aiFullAccess?'Full Access 已开启：开放全部 36 项全栈 DAW 工具、删除/重建自动放行且自动多轮严苛自检（自动快照随时 ⌘Z 撤销）':'点击开启 Full Access：授权 AI 无确认连续调用全部 36 项 DAW 工具'}"><i></i><span>Full Access: <b>${state.aiFullAccess?'ON':'OFF'}</b></span></button>
        ${state.aiBusy
          ? `<button type="button" class="primary ai-send-btn is-loading" id="generate-ai" disabled><i class="ai-btn-fill" style="width:${Math.round(state.aiProgress)}%"></i><span class="spinner"></span><span class="ai-btn-pct">执行中 ${Math.round(state.aiProgress)}%</span></button><button type="button" class="ai-stop-btn" id="ai-stop">停止</button>`
          : `<button type="button" class="primary ai-send-btn" id="generate-ai">${icon('spark')}<span>执行</span></button>`}
      </div>
    </div>
    <div class="ai-bottom">
      <span class="ai-cost-readout" title="API Token 消耗与参考费用">${esc(costLabel)}</span>
      <span>36 工具 · Live MCP · SSE 流式</span>
    </div>
  </aside>`;
}

let aiProgressTimer=0;
function stopAiProgressTicker(){if(aiProgressTimer){clearInterval(aiProgressTimer);aiProgressTimer=0;}}
function setAiProgress(pct,label){
  state.aiProgress=Math.max(0,Math.min(100,pct));
  if(label)state.aiStatusText=label;
  const pctStr=Math.round(state.aiProgress)+'%';
  const pctEl=document.querySelector('.ai-loading-pct');if(pctEl)pctEl.textContent=pctStr;
  const lblEl=document.querySelector('.ai-loading-label');if(lblEl&&label)lblEl.textContent=label;
  const fillEl=document.querySelector('.ai-loading-fill');if(fillEl)fillEl.style.width=pctStr;
  const btnPct=document.querySelector('.ai-btn-pct');if(btnPct)btnPct.textContent='生成中 '+pctStr;
  const btnFill=document.querySelector('.ai-btn-fill');if(btnFill)btnFill.style.width=pctStr;
}
function startAiProgressTicker(cap=90){
  stopAiProgressTicker();
  aiProgressTimer=setInterval(()=>{
    if(!state.aiBusy){stopAiProgressTicker();return;}
    if(state.aiProgress<cap){
      const step=state.aiProgress<35?3.5:state.aiProgress<65?2.0:0.9;
      setAiProgress(Math.min(cap,state.aiProgress+step));
    }
  },220);
}

async function runAgentTurn(userText){
  const prompt=String(userText||'').trim();
  if(!prompt||state.aiBusy)return;
  state.aiBusy=true;
  state.aiAbortFlag=false;
  state.aiProgress=6;
  state.aiStatusText='正在连接模型与工程上下文…';
  state.aiStreamText='';
  state.aiStreamReasoning='';
  state.aiError='';
  state.aiPendingConfirm=null;
  state.aiSnapshot=clone(project);
  state.aiMessages.push({role:'user',text:prompt});
  state.aiSteps=[{label:'读取工程上下文与意图分析…',done:false}];
  state.aiPrompt='';
  render();
  const scrollChat=()=>{const el=$('ai-chat-log');if(el)el.scrollTop=el.scrollHeight;};
  scrollChat();

  const ctx=agentContext();
  const toolLog=[];
  const reasoningParts=[];
  const unsubDelta=bridge?.onChatDelta?bridge.onChatDelta(delta=>{
    if(!state.aiBusy)return;
    if(delta.reasoning){
      state.aiStreamReasoning=delta.reasoning;
      const rEl=$('ai-stream-reasoning');
      if(rEl){rEl.classList.remove('hidden');rEl.textContent='🧠 '+delta.reasoning.slice(-260);}
    }
    if(delta.content){
      state.aiStreamText=delta.content;
      const tEl=$('ai-stream-text');
      if(tEl){tEl.classList.remove('hidden');tEl.textContent=delta.content.slice(-300);}
    }
    if(delta.phase==='tool'&&delta.toolName){
      setAiProgress(Math.min(90,Math.max(state.aiProgress,32)),`流式规划工具：${delta.toolName}…`);
    }else if(delta.phase==='reasoning'){
      setAiProgress(Math.min(82,Math.max(state.aiProgress,24)),`深度思考中（${delta.reasoningLen||0} 字）…`);
    }else if(delta.phase==='content'){
      setAiProgress(Math.min(92,Math.max(state.aiProgress,45)),`流式生成中（${delta.contentLen||0} 字）…`);
    }
    scrollChat();
  }):null;

  try{
    const hasCloud=Boolean(bridge?.chat&&state.connection?.model);
    const localFast=parseLocalIntent(prompt);
    // 仅当未配置云端模型、或用户显式打开「⚡0-Tok」时走本地直连，绝不劫持强力大模型！
    if(!hasCloud||(state.aiEcoMode&&localFast)){
      setAiProgress(35,'正在调用 Harmonia 本地乐理引擎 2.0（0 Token）…');
      state.aiSteps=[{label:'本地乐理引擎 2.0 直连（0 Token）…',done:false}];
      render();
      if(!localFast){
        setAiProgress(100,'完成');
        state.aiMessages.push({
          role:'assistant',
          text:'当前尚未配置 DeepSeek / OpenAI 或本机模型，本地快速指令未匹配到该句。你可以点击右上角「AI / MCP」填入模型配置并测试连接，或点击下方一键模板直接体验本地乐理 2.0 自主创作引擎。'
        });
      }else{
        setAiProgress(76,'正在生成可编辑多轨 MIDI 工程…');
        const res=await executeAgentTool(localFast.tool,localFast.args,ctx);
        const postAudit=auditProjectForAgent(project,prompt);
        state.aiLastScore=postAudit.score;
        setAiProgress(100,'生成完成');
        toolLog.push({ok:res.ok,summary:`⚡ 0 Token · ${res.summary||res.error}`});
        state.aiMessages.push({
          role:'assistant',
          text:res.ok?`已完成（本地直连 · 0 Token）：${res.summary}。当前六维质检 ${postAudit.score}/100，可立即播放试听，或按 ⌘Z 撤销。`:`执行失败：${res.error}`,
          tools:toolLog,
          score:postAudit.score
        });
      }
      return;
    }

    // 装配 12+ 专业音乐制作 Skill + 持久化创作白板 + 单条合并 system 消息
    const isFull=Boolean(state.aiFullAccess);
    const activeTools=isFull
      ? AGENT_TOOLS
      : selectToolsForPrompt(prompt,state.aiContinuous||state.aiMode==='auto'?'auto':state.aiMode);
    const resolvedSkills=resolveActiveSkills(prompt,state.aiMode,state.aiPinnedSkills);
    const activeSkillNames=resolvedSkills.skills.map(s=>s.short);
    const fullAccessHint=isFull
      ? `\n[Full Access: ON] 你已获得当前 Harmonia 工程的全部 ${AGENT_TOOLS.length} 项全栈 DAW 工具直通权限（读乐谱、听频谱、写动机、建歌声填词/疾走电音/Melodyne、Pro-Q、Soundgoodizer、BOSS、自动混音与自动化），删除/重建无需二次确认且已自动快照备份，请放手连续做出旗舰级成品。`
      : '';
    const continuousHint=(isFull||state.aiContinuous||state.aiMode==='auto')
      ? '\n[多角色制作闭环已开启] 请按「立蓝图(set_song_blueprint) → 写核心灵魂动机(write_motif_notes) → 展开多轨编配与副旋律 → 旗舰混音(Pro-Q/Soundgoodizer/BOSS) → 听觉频谱与六维质检(analyze_mix_audio + audit_musical_quality)」连续调用工具，绝不只输出文字计划。'
      : '';
    const mergedSystem=[
      AGENT_SYSTEM_PROMPT+fullAccessHint+continuousHint,
      resolvedSkills.promptBlock,
      compactProjectContext(project,state,ctx.getBlueprint())
    ].filter(Boolean).join('\n\n');
    const apiMessages=[{role:'system',content:mergedSystem}];
    // 扩大上下文记忆（保留最近 10 轮、每轮最多 1200 字，彻底消灭 360 字失忆）
    for(const m of state.aiMessages.slice(-10)){
      apiMessages.push({role:m.role==='user'?'user':'assistant',content:String(m.text||'').slice(0,1200)});
    }

    const seenCalls=new Set();
    const maxSteps=isFull?MAX_FULL_ACCESS_STEPS:((state.aiContinuous||state.aiMode==='auto')?MAX_CONTINUOUS_STEPS:MAX_AGENT_STEPS);
    const maxSelfChecks=isFull?3:((state.aiContinuous||state.aiMode==='auto')?2:0);
    let finalReply='';
    let autoNudges=0;
    let selfCheckRound=0;
    let transientRetries=0;

    for(let step=0;step<maxSteps;step++){
      if(state.aiAbortFlag)throw new Error('已停止生成');
      state.aiStreamText='';
      state.aiStreamReasoning='';
      setAiProgress(Math.min(88,12+Math.round((step/Math.max(4,maxSteps))*74)),`第 ${step+1} 步 · ${activeSkillNames.length?activeSkillNames[0]+' · ':''}SSE 流式推理中…`);
      state.aiSteps=[...toolLog.map(t=>({label:t.summary,done:true})),{label:`第 ${step+1}/${maxSteps} 步 · 模型流式推理（${activeTools.length} 工具${activeSkillNames.length?' · '+activeSkillNames.join('+'):''}）…`,done:false}];
      render();scrollChat();

      let resp;
      try{
        resp=await bridge.chat({messages:apiMessages,tools:activeTools,stream:true});
      }catch(err){
        if(state.aiAbortFlag||String(err?.message||'').includes('已停止'))throw err;
        if(transientRetries<1){
          transientRetries+=1;
          state.aiSteps.push({label:`遇到临时错误，正在自动重试…`,done:false});
          render();
          continue;
        }
        throw err;
      }
      if(!resp.ok){
        if(transientRetries<1&&!String(resp.error||'').includes('已停止')&&!String(resp.error||'').includes('API Key')){
          transientRetries+=1;
          continue;
        }
        throw new Error(resp.error||'模型调用失败');
      }
      if(resp.reasoning)reasoningParts.push(`[第 ${step+1} 步]\n${resp.reasoning}`);
      if(resp.usage){
        const c=estimateApiCost(resp.usage,resp.model||state.connection?.model);
        state.aiCost={totalTokens:state.aiCost.totalTokens+c.totalTokens,usd:state.aiCost.usd+c.usd};
      }
      const msg=resp.message;
      const nativeCalls=Array.isArray(msg.tool_calls)?msg.tool_calls:[];
      const textCalls=!nativeCalls.length?extractTextToolCalls(msg.content||''):[];
      const calls=nativeCalls.length?nativeCalls:textCalls;
      const usedTextToolProtocol=!nativeCalls.length&&textCalls.length>0;

      apiMessages.push(nativeCalls.length
        ? {role:'assistant',content:msg.content==null?'':String(msg.content),tool_calls:nativeCalls}
        : {role:'assistant',content:String(msg.content||'')});

      if(!calls.length){
        finalReply=String(msg.content||'').trim();
        const looksIncomplete=/接下来|下一步|然后我会|我将为你|可以为你|准备创建|计划如下|首先/.test(finalReply);
        if((isFull||state.aiContinuous||state.aiMode==='auto')&&autoNudges<3&&step<maxSteps-2&&(!toolLog.length||looksIncomplete)){
          autoNudges+=1;
          apiMessages.push({
            role:'user',
            content:`不要只描述计划，请立即调用工具继续执行下一步（当前工程状态：${compactProjectContext(project,state,ctx.getBlueprint())}）。若所有要求已全部完成，请直接回复总结。`
          });
          continue;
        }
        // 六维严苛双维自检闭环（乐理 + 听觉频谱，综合分 < 85 或有缺陷即自动打回返工）
        const isPureQuestion=/^(怎么|如何|什么是|为什么|解释|介绍一下)/.test(prompt.trim())&&!toolLog.length;
        if(maxSelfChecks>0&&selfCheckRound<maxSelfChecks&&step<maxSteps-2&&!isPureQuestion&&toolLog.length>0){
          const audit=auditProjectForAgent(project,prompt);
          state.aiLastScore=audit.score;
          const forceFirstReview=isFull&&selfCheckRound===0&&toolLog.length<3;
          if(!audit.passed||audit.score<85||forceFirstReview){
            selfCheckRound+=1;
            const b=audit.breakdown;
            const issueLines=audit.issues.length
              ? audit.issues.map((x,i)=>`${i+1}. ${x}`).join('\n')
              : '1. 当前尚有提分空间：请检查是否已写入有记忆点的主旋律动机、对位副旋律、自动化起伏与 Pro-Q/Soundgoodizer 精细混音。';
            toolLog.push({ok:true,summary:`🔍 严苛自检第 ${selfCheckRound}/${maxSelfChecks} 轮：${audit.score}/100 分（待修 ${audit.issues.length||1} 项）…`});
            setAiProgress(Math.min(94,state.aiProgress+4),`严苛自检第 ${selfCheckRound}/${maxSelfChecks} 轮（${audit.score}/100）· 正在返工精修…`);
            apiMessages.push({
              role:'user',
              content:`[严苛乐评自检 第 ${selfCheckRound}/${maxSelfChecks} 轮 · 综合分 ${audit.score}/100]\n六维细项：和声${b.harmony} / 旋律${b.melody} / 结构${b.structure} / 编配${b.arrangement} / 混音${b.mix} / 风格${b.style}\n频谱：${audit.mixReport.lufs} LUFS · 峰值 ${audit.mixReport.truePeakDb} dBTP · 5频段 ${JSON.stringify(audit.mixReport.bandsPct)}\n当前工程：${compactProjectContext(project,state,ctx.getBlueprint())}\n缺陷清单：\n${issueLines}\n请立即调用工具逐项修复直到综合分 ≥ 85，修完后再回复最终总结。`
            });
            continue;
          }else{
            toolLog.push({ok:true,summary:`✓ 严苛自检通过：${audit.score}/100 分（${audit.nonEmptyTracks} 轨 · ${audit.mixReport.lufs} LUFS）`});
          }
        }
        if(resp.toolsFallback&&!toolLog.length){
          const local=parseLocalIntent(prompt);
          if(local){
            setAiProgress(90,'模型已响应，正在联动本地乐理引擎 2.0 写入工程…');
            const localRes=await executeAgentTool(local.tool,local.args,ctx);
            toolLog.push({ok:localRes.ok,summary:localRes.summary||localRes.error});
          }
        }
        break;
      }

      const textToolResults=[];
      for(const call of calls){
        if(state.aiAbortFlag)throw new Error('已停止生成');
        const fnName=call.function?.name||'';
        let fnArgs={};
        let parseErr=null;
        try{
          fnArgs=typeof call.function?.arguments==='string'?JSON.parse(call.function.arguments||'{}'):(call.function?.arguments||{});
          if(!fnArgs||typeof fnArgs!=='object'||Array.isArray(fnArgs))throw new Error('工具参数必须是 JSON 对象');
        }catch(err){
          parseErr=String(err?.message||err);
        }
        if(parseErr){
          const bad={ok:false,error:`工具 ${fnName} 参数 JSON 解析失败（${parseErr}），请重新生成合法 JSON 对象后再调用。`};
          toolLog.push({ok:false,summary:`参数解析失败：${fnName}`});
          if(usedTextToolProtocol)textToolResults.push(`${fnName}: ${JSON.stringify(bad)}`);
          else apiMessages.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(bad)});
          continue;
        }
        const sig=fnName+':'+JSON.stringify(fnArgs);
        if(seenCalls.has(sig)){
          const dup={ok:false,error:'检测到重复调用，已阻止循环，请执行其他未完成步骤或总结收尾。'};
          if(usedTextToolProtocol)textToolResults.push(`${fnName}: ${JSON.stringify(dup)}`);
          else apiMessages.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(dup)});
          continue;
        }
        seenCalls.add(sig);

        if(DESTRUCTIVE_TOOLS.has(fnName)&&!isFull){
          const confirmed=await new Promise(resolve=>{
            state.aiPendingConfirm={
              summary:`${fnName} (${JSON.stringify(fnArgs)})`,
              resolve
            };
            render();scrollChat();
          });
          state.aiPendingConfirm=null;
          if(!confirmed){
            toolLog.push({ok:false,summary:`已取消破坏性操作：${fnName}`});
            const cancelled={ok:false,error:'用户取消了该破坏性操作。'};
            if(usedTextToolProtocol)textToolResults.push(`${fnName}: ${JSON.stringify(cancelled)}`);
            else apiMessages.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(cancelled)});
            continue;
          }
        }

        setAiProgress(Math.min(95,state.aiProgress+4),`正在执行：${fnName}…`);
        const result=await executeAgentTool(fnName,fnArgs,ctx);
        toolLog.push({ok:result.ok,summary:result.summary||result.error||fnName});
        if(usedTextToolProtocol)textToolResults.push(`${fnName}: ${JSON.stringify(result)}`);
        else apiMessages.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});
      }
      if(usedTextToolProtocol&&textToolResults.length){
        apiMessages.push({
          role:'user',
          content:`[工具执行结果]\n${textToolResults.join('\n')}\n最新工程状态：${compactProjectContext(project,state,ctx.getBlueprint())}\n若还有未完成的步骤，请继续输出 JSON 工具调用；若全部完成请直接中文总结。`
        });
      }
    }

    const finalAudit=toolLog.length?auditProjectForAgent(project,prompt):null;
    if(finalAudit)state.aiLastScore=finalAudit.score;
    setAiProgress(100,'完成');
    state.aiMessages.push({
      role:'assistant',
      text:finalReply||(toolLog.length?'已按要求连续完成全部工程操作，可播放试听或按 ⌘Z 撤销。':'模型返回了空内容，请检查模型服务是否正常运行。'),
      reasoning:reasoningParts.join('\n\n'),
      tools:toolLog,
      skills:activeSkillNames,
      score:finalAudit?.score
    });
  }catch(error){
    state.aiError=friendlyError(error);
  }finally{
    try{unsubDelta?.();}catch{}
    stopAiProgressTicker();
    state.aiBusy=false;
    state.aiProgress=0;
    state.aiStatusText='';
    state.aiStreamText='';
    state.aiStreamReasoning='';
    state.aiSteps=[];
    state.aiPendingConfirm=null;
    render();scrollChat();
  }
}

function openCustomSkillDialog(){
  const existing=getAllSkills().filter(s=>s.category==='custom');
  openModal('自定义 AI 音乐 Skill 技能包',`
    <div class="field"><label>技能名称</label><input id="cskill-name" placeholder="例如：泽野弘之战斗风 / 我的流行混音配方" maxlength="40"></div>
    <div class="field"><label>自动触发关键词（逗号分隔）</label><input id="cskill-kw" placeholder="例如：战斗,史诗,燃,boss" maxlength="160"></div>
    <div class="field"><label>专业 SOP 规则与偏好（支持 Markdown）</label><textarea id="cskill-prompt" rows="6" placeholder="写明你偏好的 BPM、调式、和弦进行、乐器配器、效果链与混音习惯…"></textarea></div>
    ${existing.length?`<div class="cskill-list">${existing.map(s=>`<div class="cskill-item"><b>${esc(s.name)}</b><button type="button" class="small-btn" data-del-cskill="${esc(s.id)}">删除</button></div>`).join('')}</div>`:''}
  `,`<button type="button" id="cskill-cancel">取消</button><button type="button" class="primary" id="cskill-save">保存并挂载</button>`);
  $('cskill-cancel').onclick=()=>$('modal').close();
  $('cskill-save').onclick=()=>{
    const name=$('cskill-name').value.trim();
    const prompt=$('cskill-prompt').value.trim();
    if(!name||!prompt){toast('请填写技能名称与规则内容','warn');return;}
    const created=saveUserSkill({name,short:name.slice(0,8),keywords:$('cskill-kw').value.trim(),prompt});
    state.aiPinnedSkills.add(created.id);
    $('modal').close();
    toast(`已保存并挂载自定义 Skill「${created.name}」`);
    render();
  };
  document.querySelectorAll('[data-del-cskill]').forEach(btn=>btn.onclick=()=>{
    deleteUserSkill(btn.dataset.delCskill);
    state.aiPinnedSkills.delete(btn.dataset.delCskill);
    openCustomSkillDialog();
    render();
  });
}

function bindAI(){
  $('close-ai').onclick=()=>{voiceController.stop();state.aiListening=false;state.aiOpen=false;render();};
  $('ai-settings').onclick=showSettings;
  $('ai-prompt').oninput=e=>state.aiPrompt=e.target.value;
  $('ai-prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();runAgentTurn($('ai-prompt').value);}};
  document.querySelectorAll('[data-ai-mode]').forEach(btn=>btn.onclick=()=>{state.aiMode=btn.dataset.aiMode;render();});
  document.querySelectorAll('[data-prompt]').forEach(button=>button.onclick=()=>{state.aiPrompt=button.dataset.prompt;$('ai-prompt').value=state.aiPrompt;$('ai-prompt').focus();});
  if($('generate-ai'))$('generate-ai').onclick=()=>runAgentTurn(state.aiPrompt);
  if($('ai-stop'))$('ai-stop').onclick=()=>{
    state.aiAbortFlag=true;
    if(state.aiPendingConfirm){try{state.aiPendingConfirm.resolve(false);}catch{}state.aiPendingConfirm=null;}
    bridge?.abortChat?.();
  };
  if($('ai-undo'))$('ai-undo').onclick=()=>undo();
  if($('ai-restore-snap'))$('ai-restore-snap').onclick=()=>{
    if(!state.aiSnapshot)return;
    const snap=clone(state.aiSnapshot);
    mutate('恢复 AI 运行前快照',()=>{project=validateProject(normalizeProject(snap));chooseClip(project.tracks[0].id,project.tracks[0].clips[0]?.id);});
    state.aiSnapshot=null;
    toast('已恢复到本轮 AI 运行前的工程快照');
  };
  if($('ai-clear-chat'))$('ai-clear-chat').onclick=()=>{state.aiMessages=[];state.aiError='';state.aiCopiedIdx=-1;render();};
  if($('ai-continuous'))$('ai-continuous').onclick=()=>{state.aiContinuous=!state.aiContinuous;render();};
  if($('ai-fullaccess'))$('ai-fullaccess').onclick=()=>{
    state.aiFullAccess=!state.aiFullAccess;
    try{localStorage.setItem('kithara.ai.fullAccess.v1',state.aiFullAccess?'1':'0');}catch{}
    if(state.aiFullAccess){
      state.aiContinuous=true;
      toast('⚡ Full Access: ON · AI 已获全部 DAW 工具直通权限（自动快照保护，随时可 ⌘Z 撤销）');
    }else{
      toast('Full Access: OFF · 已恢复删除操作二次确认保护');
    }
    render();
  };
  if($('ai-eco'))$('ai-eco').onclick=()=>{state.aiEcoMode=!state.aiEcoMode;render();};
  if($('ai-add-skill'))$('ai-add-skill').onclick=openCustomSkillDialog;
  document.querySelectorAll('[data-toggle-skill]').forEach(btn=>btn.onclick=()=>{
    const id=btn.dataset.toggleSkill;
    if(state.aiPinnedSkills.has(id))state.aiPinnedSkills.delete(id);
    else state.aiPinnedSkills.add(id);
    render();
  });
  document.querySelectorAll('[data-copy-msg]').forEach(btn=>btn.onclick=async()=>{
    const idx=Number(btn.dataset.copyMsg);
    const m=state.aiMessages[idx];
    if(!m)return;
    const ok=await copyTextToClipboard(m.text||'');
    if(ok){
      state.aiCopiedIdx=idx;
      render();
      setTimeout(()=>{if(state.aiCopiedIdx===idx){state.aiCopiedIdx=-1;render();}},1600);
    }
  });
  document.querySelectorAll('[data-continue-msg]').forEach(btn=>btn.onclick=()=>{
    if(state.aiBusy)return;
    runAgentTurn('请基于当前工程继续深化编曲、补充层次和单块效果链，并优化混音平衡。');
  });
  if($('ai-confirm-yes'))$('ai-confirm-yes').onclick=()=>state.aiPendingConfirm?.resolve(true);
  if($('ai-confirm-no'))$('ai-confirm-no').onclick=()=>state.aiPendingConfirm?.resolve(false);
  if($('ai-mic'))$('ai-mic').onclick=()=>{
    state.aiError='';
    voiceController.start({
      bridge,
      onState:active=>{state.aiListening=active;render();},
      onInterim:text=>{const ta=$('ai-prompt');if(ta)ta.placeholder=text||'输入创作要求（按回车直接生成，Shift+回车换行），或点击麦克风语音控制…';},
      onFinal:text=>{state.aiPrompt=text;render();runAgentTurn(text);},
      onError:err=>{state.aiError=friendlyError(err);render();}
    });
  };
}

function reportMissingAssets(snapshot,missing,file){
  const label={library:'音色库',audio:'音频素材',sample:'采样素材'};
  const rows=missing.map(item=>{
    const owners=[];
    for(const track of snapshot.tracks||[]){
      let hit=false;
      if(item.kind==='library'&&track.voice?.libraryId===item.id)hit=true;
      if(item.kind==='audio')for(const clip of track.clips||[])if(clip.assetId===item.id)hit=true;
      if(item.kind==='sample'){
        for(const slice of track.slices||[])if(slice.assetId===item.id)hit=true;
        if(track.sampler?.assetId===item.id)hit=true;
      }
      if(hit)owners.push(track.name||track.id);
    }
    const where=owners.length?'（'+owners.join('、')+'）':'';
    return `<li>${label[item.kind]||'资源'} <code>${esc(item.id)}</code>${where} 缺失，该轨不会发声</li>`;
  });
  // 不再弹窗：缺失资源只报数量与受影响声部，细节留在左下角提示里。
  const owners=missing.map(item=>{
    for(const track of snapshot.tracks||[]){
      if(item.kind==='library'&&track.voice?.libraryId===item.id)return track.name||track.id;
      if(item.kind==='audio')for(const clip of track.clips||[])if(clip.assetId===item.id)return track.name||track.id;
    }
    return '';
  }).filter(Boolean);
  toast(`已导出 ${baseName(file)} · ${missing.length} 个资源缺失${owners.length?'（'+owners.join('、')+'）':''}`, 'error');
}
function openModal(title,body,footer='',expandable=false){
  const dialog=$('modal');
  if(dialog.open)dialog.close();
  dialog.classList.remove(
    'panel-dialog-expanded','kontakt-browser-dialog','fl-export-dialog','tpl-dialog',
    'pedalboard-dialog','melodyne-dialog','plugin-hub-dialog','cmd-palette-dialog',
    'is-rendering','is-done','is-closing'
  );
  dialog.innerHTML=keyHints(`<div class="modal-head"><button class="icon-btn" id="modal-close" aria-label="关闭对话框">${icon('close')}</button><h2>${esc(title)}</h2>${expandable?panelExpandButton('modal-expand','面板'):''}</div><div class="modal-body">${body}</div>${footer?`<div class="modal-footer">${footer}</div>`:''}`);
  $('modal-close').onclick=()=>dialog.close();
  const expand=()=>{
    const expanded=dialog.classList.toggle('panel-dialog-expanded');
    const button=$('modal-expand');
    button.outerHTML=panelExpandButton('modal-expand','面板',expanded);
    $('modal-expand').onclick=expand;
    $('modal-expand').focus({preventScroll:true});
  };
  if(expandable)$('modal-expand').onclick=expand;
  dialog.oncancel=event=>{
    if(dialog.classList.contains('panel-dialog-expanded')){event.preventDefault();expand();}
  };
  dialog.showModal();
  enhanceParameters(dialog);
  return dialog;
}
function openAudioModal(title,body,footer=''){return openModal(title,body,footer,true);}

let vocalPreviewSource=null;
function stopVocalPreview(){try{vocalPreviewSource?.stop();}catch{}vocalPreviewSource=null;}
async function renderWorkshopDiff(ctx, notes, { language, style: expression }, bpm, isCurrent, preset) {
  if (!bridge?.diffRender) throw new Error('DiffSinger 只在桌面版可用');
  if (notes.length > 400) throw new Error('请将这段旋律分成每段最多 400 个音符。');
  const secondsPerBeat = 60 / bpm;
  const phrases = [];
  let end = 0;
  for (const note of notes) {
    const start = note.start * secondsPerBeat;
    const duration = note.duration * secondsPerBeat;
    if (start < end - 0.00001) throw new Error('DiffSinger 工坊需要单声部旋律，请移开重叠的音符。');
    if (!phrases.length || start > end + 0.00001) phrases.push({ start, notes: [] });
    phrases.at(-1).notes.push(diffSingerNote(note,duration));
    end = start + duration;
  }
  const parts = [];
  let cached = 0;
  for (const phrase of phrases) {
    if (!isCurrent()) return null;
    const result = await bridge.diffRender({ spec: { language, notes: phrase.notes, expression } });
    if (!isCurrent()) return null;
    if (!result.ok) throw new Error(result.error);
    const bytes = result.bytes;
    const raw = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const decoded = await ctx.decodeAudioData(raw);
    const offset = Math.round(phrase.start * ctx.sampleRate);
    parts.push({ offset, samples: decoded.getChannelData(0) });
    if (result.cached) cached++;
  }
  const frames = Math.max(...parts.map(part => part.offset + part.samples.length));
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const output = buffer.getChannelData(0);
  for (const { offset, samples } of parts) {
    for (let i = 0; i < samples.length; i++) output[offset + i] += samples[i];
  }
  if (preset === CLEAR_LEAD_STYLE.preset) shapeClearLead(output, ctx.sampleRate);
  return { buffer, label: `DiffSinger · ${notes.length} 个音符 · ${cached}/${phrases.length} 句缓存` };
}
async function runVocalWorkshop(track, pattern, bpm, workflow, mode, isCurrent){
  const params = resolveWorkshopRender(workflow, track.vocal?.engine || 'utau');
  if (params.engine === 'utau' && !state.voicebank) {
    throw new Error('还没有选择声库：先用「选择声库」加载本机 UTAU 声库');
  }
  const notes = workshopNotes(pattern, params.text);
  const ctx = await audio.ensure();
  if (!isCurrent()) return;
  let rendered;
  if (params.engine === 'diffsinger') {
    rendered = await renderWorkshopDiff(ctx, notes, params, bpm, isCurrent, track.vocal?.style?.preset);
  } else if (params.engine === 'builtin' || params.engine === 'vocaloid') {
    const { renderBuiltinSingerPhrase } = await import('./vocal/builtin-singers.mjs');
    const spb = 60 / Math.max(30, bpm || 120);
    const secNotes = notes.map((n) => ({ ...n, start: n.start * spb, duration: Math.max(0.05, n.duration * spb) }));
    const singerId = track.vocal?.singerId || 'harmonia-sora';
    const res = renderBuiltinSingerPhrase({
      notes: secNotes,
      singerId,
      sampleRate: 44100,
      lengthSeconds: pattern.length * spb + 0.45,
      language: params.language,
      style: { ...(track.vocal?.style || {}), portamento: params.style.portamento, vibratoDepth: params.style.vibrato, vibratoRate: params.style.vibratoRate }
    });
    const buf = ctx.createBuffer(1, res.samples.length, 44100);
    buf.getChannelData(0).set(res.samples);
    rendered = { buffer: buf, label: `内置歌姬 · ${res.rendered} 个音符` };
  } else {
    const result = await renderVocalClip({
      voicebank: state.voicebank, notes, patternLength: pattern.length, clipStart: 0,
      clipLength: pattern.length, bpm, lengthSeconds: pattern.length * 60 / bpm + 0.4,
      decodeContext: ctx, language: params.language,
      style: { ...track.vocal?.style, portamento: params.style.portamento, vibratoDepth: params.style.vibrato, vibratoRate: params.style.vibratoRate }
    });
    rendered = { buffer: result.buffer, label: `UTAU · ${result.rendered} 个音符 · ${result.misses.length} 个未命中` };
  }
  if (!rendered || !isCurrent()) return;
  const { buffer, label } = rendered;
  const duration = buffer.duration.toFixed(2) + ' 秒';
  if (mode === 'export') {
    const bytes = encodeExport(buffer, { format: 'wav', bitDepth: 16, dither: false }).bytes;
    const name = track.name + ' · 歌声工坊';
    if (bridge) {
      const result = await bridge.exportFile({ type: 'wav', name, bytes });
      if (!result.ok) throw new Error(result.error);
      if (result.canceled) return '已取消保存 WAV';
    } else download(new Blob([bytes], { type: 'audio/wav' }), name + '.wav');
    return `已导出 WAV · ${label} · ${duration}`;
  }
  stopVocalPreview();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.graph?.master || ctx.destination);
  source.start();
  vocalPreviewSource = source;
  return `渲染完成 · ${label} · ${duration}`;
}
let diffPreviewSource=null;
let diffStatus=null;
async function probeDiffSinger(){
  if(diffStatus!==null)return diffStatus;
  try{diffStatus=bridge?.diffProbe?await bridge.diffProbe():{available:false,problems:['仅桌面版支持']};}
  catch(error){diffStatus={available:false,problems:[String(error.message||error)]};}
  return diffStatus;
}
async function previewDiffSinger(track){
  if(!bridge?.diffRender)throw new Error('DiffSinger 只在桌面版可用');
  const pattern=currentPattern();
  if(!pattern.notes.length)throw new Error('当前 Pattern 没有音符');
  const spec={
    language:track.vocal?.language||'ja',
    expression:{portamento:track.vocal?.style?.portamento??0.06,vibrato:track.vocal?.style?.vibratoDepth??0.22,vibratoRate:track.vocal?.style?.vibratoRate??5.4},
    notes:pattern.notes.slice(0,200).map(note=>diffSingerNote(note,Math.max(0.08,note.duration*60/project.bpm)))
  };
  toast('DiffSinger 正在渲染…');
  const result=await bridge.diffRender({spec});
  if(!result.ok)throw new Error(result.error);
  const ctx=await audio.ensure();
  const raw=result.bytes;
  const arrayBuffer=raw instanceof ArrayBuffer?raw:raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
  const buffer=await ctx.decodeAudioData(arrayBuffer);
  try{diffPreviewSource?.stop();}catch{}
  const source=ctx.createBufferSource();
  source.buffer=buffer;
  source.connect(audio.graph?.master||ctx.destination);
  source.start();
  diffPreviewSource=source;
  toast('DiffSinger 试听 · '+buffer.duration.toFixed(2)+' 秒 · '+spec.notes.length+' 个音符'+(result.cached?' · 缓存命中':''));
}
function applyWorkshopToClip(track,sourcePattern,workflow){
  // 用与试听/导出完全相同的解析：校验连线、引擎与歌词数量
  const render=resolveWorkshopRender(workflow,track.vocal?.engine||'utau');
  const notes=workshopNotes(sourcePattern,render.text||'');
  mutate('应用歌声设置到片段',()=>{
    track.vocal={...(track.vocal||{}),workflow:clone(workflow),language:render.language,engine:render.engine,
      style:{...(track.vocal?.style||{}),portamento:render.style.portamento,vibratoDepth:render.style.vibrato,vibratoRate:render.style.vibratoRate}};
    const live=currentPattern();
    if(live&&live.id===sourcePattern.id){
      const byId=new Map(notes.filter(n=>n.id).map(n=>[n.id,n.lyric]));
      const sortedLive=[...live.notes].sort((a,b)=>a.start-b.start);
      sortedLive.forEach((note,index)=>{
        if(note.id&&byId.has(note.id))note.lyric=byId.get(note.id);
        else if(notes[index])note.lyric=notes[index].lyric;
      });
    }
  });
  return `已应用到片段：${notes.length} 个音符 · 语言 ${render.language} · 引擎 ${render.engine}`;
}
function openVocalWorkshop(track){
  const pattern = clone(currentPattern());
  const bpm = project.bpm;
  let workflow = ensureWorkflow(track.vocal?.workflow);
  if (!track.vocal?.workflow) workflow.nodes.find(node => node.type === 'language').params.language = track.vocal?.language || 'ja';
  const initial = { text: '选声库，在歌词节点按音符逐项填写，或留空沿用音符歌词。滑音按秒，颤音深度按半音，速率按 Hz。' };
  const dialog = openModal('歌声工坊 · ' + track.name, workshopMarkup({ workflow, icon, status: initial }));
  let status = initial;
  const setStatus = value => {
    status = value;
    const el = dialog.querySelector('#vw-status');
    if (el) { el.textContent = status.text || ''; el.classList.toggle('error', Boolean(status.error)); }
  };
  const binding = bindWorkshop({
    dialog, icon, initialStatus: initial, getWorkflow: () => workflow, setWorkflow: value => { workflow = value; },
    onChange: value => { workflow = value; binding.refresh(); },
    onRun: (value, mode, isCurrent) => runVocalWorkshop(track, pattern, bpm, value, mode, isCurrent),
    onCancel: stopVocalPreview,
    onChooseBank: async () => {
      if (!bridge?.diffChooseVoicebank) throw new Error('DiffSinger 只在桌面版可用');
      const result = await bridge.diffChooseVoicebank();
      if (!result.ok) throw new Error(result.error);
      if (result.canceled) return;
      diffStatus = result.probe || null;
      if (!diffStatus?.available) throw new Error(diffStatus?.problems?.join('；') || '声库未就绪');
      const voice = workflow.nodes.find(node => node.type === 'voicebank');
      if (voice) voice.params.engine = 'diffsinger';
      return '已选择 DiffSinger 声库 · ' + baseName(result.path);
    },
    onSave: value => mutate('保存歌声工作流', () => {
      track.vocal = { ...(track.vocal || {}), workflow: clone(value) };
    }),
    onApply: value => applyWorkshopToClip(track, pattern, value),
    setStatus
  });
  dialog.addEventListener('close', stopVocalPreview, { once: true });
  return dialog;
}
// —— 鼓件混音：底鼓/军鼓/通鼓/镲各自一条总线，音量、声像、三段 EQ 独立 ——
function drumMixerMarkup(track){
  const drums=normalizeDrums(track.drums);
  const rows=DRUM_PIECES.map(piece=>{
    const value=drums.pieces[piece.id];
    const row=(key,label,min,max,step,current,unit,fill)=>{
      const shown=key==='gain'?`${Math.round(current*100)}%`:(key==='pan'?panShort(current):`${current>0?'+':''}${current.toFixed(1)}${unit}`);
      const inputValue=key==='gain'?Math.round(current*100):(key==='pan'?Math.round(current*100):current);
      return `<label class="drum-cell"><span>${label}</span><input type="range" data-drum="${key}" data-piece-id="${piece.id}" ${fill?'data-fill="center"':''} min="${min}" max="${max}" step="${step}" value="${inputValue}" aria-label="${piece.name} ${label}"><output>${shown}</output></label>`;
    };
    return `<div class="drum-piece" data-piece="${piece.id}">
      <div class="drum-piece-name"><b>${piece.name}</b><small>${piece.en}</small></div>
      ${row('gain','音量',0,200,1,value.gain,'%')}
      ${row('pan','声像',-100,100,1,value.pan,'',true)}
      ${row('low','低',-12,12,0.5,value.low,'dB')}
      ${row('mid','中',-12,12,0.5,value.mid,'dB')}
      ${row('high','高',-12,12,0.5,value.high,'dB')}
    </div>`;
  }).join('');
  return `<div class="drum-mixer">
    <p class="drum-mixer-hint">每一件鼓单独走一条总线：音量、声像、三段 EQ 都只影响这一个部件，最后汇入「${esc(track.name)}」的轨道链（轨道推子、音色链、混响仍然整体生效）。</p>
    <div class="drum-mixer-grid">${rows}</div>
    <div class="drum-mixer-foot"><button class="small-btn" id="drum-reset">全部复位</button><span class="hint">双击任意推子回到中点</span></div>
  </div>`;
}
function openDrumMixer(trackId){
  const track=project.tracks.find(item=>item.id===trackId);
  if(!track)return;
  const dialog=openModal('鼓件混音 · '+track.name,drumMixerMarkup(track));
  bindDrumMixer(dialog,track);
  return dialog;
}
function bindDrumMixer(dialog,track){
  let before=null;
  const label=(input,key,value)=>{
    const out=input.parentElement.querySelector('output');
    if(!out)return;
    if(key==='gain')out.textContent=Math.round(value*100)+'%';
    else if(key==='pan')out.textContent=panShort(value);
    else out.textContent=`${value>0?'+':''}${value.toFixed(1)}dB`;
  };
  const write=(input)=>{
    const key=input.dataset.drum,id=input.dataset.pieceId;
    if(!before)before=clone(project);
    const drums=normalizeDrums(track.drums);
    const raw=Number(input.value);
    const value=key==='gain'?raw/100:key==='pan'?raw/100:raw;
    drums.pieces[id][key]=value;
    track.drums=drums;
    label(input,key,value);
    audio.setProject(project);
    syncRangeFill(input);
  };
  dialog.querySelectorAll('[data-drum]').forEach(input=>{
    input.addEventListener('input',()=>write(input));
    input.addEventListener('change',()=>{if(before){const snapshot=before;before=null;markChanged(snapshot,'调整鼓件');}});
    input.addEventListener('dblclick',()=>{
      const snapshot=clone(project);
      const key=input.dataset.drum;
      const id=input.dataset.pieceId;
      const drums=normalizeDrums(track.drums);
      drums.pieces[id][key]=key==='gain'?1:0;
      track.drums=drums;
      input.value=key==='gain'?100:0;
      label(input,key,drums.pieces[id][key]);
      audio.setProject(project);
      syncRangeFill(input);
      markChanged(snapshot,'复位鼓件');
    });
  });
  const reset=dialog.querySelector('#drum-reset');
  if(reset)reset.onclick=()=>{
    const snapshot=clone(project);
    track.drums=normalizeDrums();
    audio.setProject(project);
    markChanged(snapshot,'复位鼓件');
    dialog.close();
    openDrumMixer(track.id);
  };
}

async function openAudioMelodyneModal(){
  const track=currentTrack();
  const clip=track?.kind==='audio'?(track.clips.find(c=>c.id===state.clipId)||track.clips[0]):null;
  if(!clip?.assetId){toast('请先选中包含音频的「音频轨」片段。','warn');return;}
  try{
    toast('正在用 YIN 算法分析真人录音音高泡泡…');
    const ctx=await audio.ensure();
    let entry=audio.audioLibrary.buffers.get(clip.assetId);
    if(!entry?.buffer){
      const resp=await fetch(`museline://audio/${encodeURIComponent(clip.assetId)}`);
      if(!resp.ok)throw new Error('无法读取音频素材');
      const decoded=await ctx.decodeAudioData(await resp.arrayBuffer());
      entry={buffer:decoded,duration:decoded.duration};
    }
    let blobs=analyzeAudioBlobs(entry.buffer);
    if(!blobs.length){toast('未检测到明显单音人声/旋律音高（可能为纯鼓组或过低电平）。','warn');return;}
    const renderRows=()=>`<div style="display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px">
        <span>已检出 <b>${blobs.length}</b> 粒真实人声泡泡（${entry.buffer.duration.toFixed(2)} 秒 · 原音保留）</span>
        <button type="button" class="small-btn primary" id="am-snap-all">一键归正到工程调式</button>
      </div>
      <div style="max-height:280px;overflow:auto;display:flex;flex-direction:column;gap:4px">${blobs.map((b,i)=>`<div class="field" style="gap:6px;align-items:center;font-size:12px">
        <span style="min-width:84px;opacity:.75">${b.startSec.toFixed(2)}–${b.endSec.toFixed(2)}s</span>
        <span style="min-width:68px">检出 ${noteName(Math.round(b.detectedMidi))}</span>
        <span>→ 目标</span>
        <input type="number" min="24" max="108" value="${b.targetMidi}" data-am-midi="${i}" style="width:58px">
        <span>(${noteName(b.targetMidi)})</span>
        <input type="number" min="-50" max="50" value="${b.pitchCents}" data-am-cents="${i}" style="width:56px"><span>¢</span>
      </div>`).join('')}</div>
    </div>`;
    const dialog=openModal('真人录音 Melodyne 修音 · '+(clip.name||track.name),renderRows(),'<button id="am-apply" class="primary">WSOLA 重合成并存为新 Take</button><button id="am-close">取消</button>');
    const bindInner=()=>{
      const body=dialog.querySelector('.modal-body')||dialog;
      const snapBtn=body.querySelector('#am-snap-all');
      if(snapBtn)snapBtn.onclick=()=>{blobs=snapAudioBlobsToScale(blobs,{root:project.root,scale:project.scale,strength:1});body.innerHTML=renderRows();bindInner();};
      body.querySelectorAll('[data-am-midi]').forEach(el=>el.onchange=()=>{blobs[Number(el.dataset.amMidi)].targetMidi=clamp(Math.round(Number(el.value)||60),24,108);body.innerHTML=renderRows();bindInner();});
      body.querySelectorAll('[data-am-cents]').forEach(el=>el.onchange=()=>{blobs[Number(el.dataset.amCents)].pitchCents=clamp(Math.round(Number(el.value)||0),-50,50);});
    };
    bindInner();
    $('am-apply').onclick=async()=>{
      try{
        toast('正在非破坏性 WSOLA 重合成修音人声…');
        const outBuf=resynthesizeAudioBlobs(ctx,entry.buffer,blobs);
        const wavBytes=encodeWav(outBuf);
        if(!bridge?.storeAudio){toast('桌面版支持自动写入新 Take。','warn');dialog.close();return;}
        const stored=await bridge.storeAudio({name:(clip.name||'vocal').replace(/\.wav$/i,'')+'-修音.wav',bytes:wavBytes});
        if(!stored?.ok)throw new Error(stored?.error||'保存修音音频失败');
        const asset=stored.asset||stored;
        mutate('真人录音 Melodyne 修音',()=>{recordTakeToClip(clip,{assetId:asset.assetId,name:asset.name,duration:outBuf.duration,sourceOffset:0});});
        audio.setProject(project);
        dialog.close();
        toast('真人录音修音完成，已无损存为新 Take！');
      }catch(err){errorMessage(err);}
    };
    $('am-close').onclick=()=>dialog.close();
  }catch(err){errorMessage(err);}
}

function openTakeCompingModal(){
  const track=currentTrack();
  const clip=track?.kind==='audio'?track.clips.find(c=>c.id===state.clipId):null;
  if(!clip||!Array.isArray(clip.takes)||clip.takes.length<2){toast('至少需要 2 条 Take 才能进行选段拼贴（Comping）。');return;}
  const renderBody=()=>{
    const regs=Array.isArray(clip.compRegions)&&clip.compRegions.length?clip.compRegions:[{startBeat:0,endBeat:clip.length,takeId:clip.activeTakeId||clip.takes[0].id}];
    const takeOpts=clip.takes.map(tk=>`<option value="${esc(tk.id)}">${esc(tk.name)} (${+(tk.duration||0).toFixed(1)}s)</option>`).join('');
    return `<div style="display:flex;flex-direction:column;gap:10px;font-size:12px">
      <div class="field" style="gap:6px;align-items:center">
        <span>区间第</span><input id="comp-s" type="number" min="0" max="${clip.length}" step="0.5" value="0" style="width:64px">
        <span>拍 至</span><input id="comp-e" type="number" min="0.5" max="${clip.length}" step="0.5" value="${Math.min(clip.length,4)}" style="width:64px">
        <span>拍 采用</span><select id="comp-tk">${takeOpts}</select>
        <button type="button" class="small-btn primary" id="comp-add">设定区间</button>
      </div>
      <div><b>当前拼贴分段（自动附带 15 ms 等功率交叉淡化）：</b>
        <div style="margin-top:6px;display:flex;flex-direction:column;gap:4px">${regs.map(r=>{const tk=clip.takes.find(x=>x.id===r.takeId);return `<div style="padding:4px 8px;background:rgba(255,255,255,.05);border-radius:4px">第 ${r.startBeat}–${r.endBeat} 拍 → <b>${esc(tk?.name||r.takeId)}</b></div>`;}).join('')}</div>
      </div>
    </div>`;
  };
  const dialog=openModal('Multi-Take Swipe Comping 选段拼贴',renderBody(),'<button id="comp-clear">还原为单一 Take</button><button id="comp-close" class="primary">完成</button>');
  const bindInner=()=>{
    const body=dialog.querySelector('.modal-body')||dialog;
    const addBtn=body.querySelector('#comp-add');
    if(addBtn)addBtn.onclick=()=>{
      const s=Number(body.querySelector('#comp-s')?.value)||0;
      const e=Number(body.querySelector('#comp-e')?.value)||0;
      const takeId=body.querySelector('#comp-tk')?.value;
      mutate('更新 Take 选段拼贴',()=>{setCompRegion(clip,{startBeat:s,endBeat:e,takeId});});
      body.innerHTML=renderBody();bindInner();
    };
  };
  bindInner();
  $('comp-clear').onclick=()=>{mutate('清除 Take 拼贴',()=>{clearCompRegions(clip);});dialog.close();};
  $('comp-close').onclick=()=>dialog.close();
}

async function spectralDenoiseCurrentClip({silent=false}={}){
  const track=currentTrack();
  const clip=track?.kind==='audio'?(track.clips.find(c=>c.id===state.clipId)||track.clips[0]):null;
  if(!clip?.assetId){
    if(!silent)toast('请先选中一条包含录音或音频片段的「音频轨」，再执行离线 FFT 频谱降噪。','warn');
    return false;
  }
  if(!bridge?.storeAudio){
    if(!silent)toast('离线频谱降噪保存需要在桌面应用中运行。','warn');
    return false;
  }
  try{
    if(!silent)toast('正在执行离线 FFT 频谱减法降噪…');
    const ctx=await audio.ensure();
    let entry=audio.audioLibrary.buffers.get(clip.assetId);
    if(!entry?.buffer){
      const resp=await fetch(`museline://audio/${encodeURIComponent(clip.assetId)}`);
      if(!resp.ok)throw new Error('无法读取音频片段原始素材');
      const decoded=await ctx.decodeAudioData(await resp.arrayBuffer());
      entry={buffer:decoded,duration:decoded.duration};
    }
    const pf=normalizePostFx(track.postFx);
    const cleanedBuf=denoiseAudioBuffer(ctx,entry.buffer,{
      amount:Math.max(0.45,pf.denoise.amount||0.65),
      rumbleHz:pf.denoise.rumbleHz||85,
      humMode:pf.denoise.humMode==='off'?'50hz':pf.denoise.humMode
    });
    const wavBytes=encodeAudioBufferToWav(cleanedBuf);
    const cleanName=`${(clip.name||'录音').replace(/\.wav$/i,'')}-降噪.wav`;
    const stored=await bridge.storeAudio({name:cleanName,bytes:wavBytes});
    if(!stored?.ok)throw new Error(stored?.error||'保存降噪音频失败');
    mutate('离线 FFT 频谱降噪',()=>{
      recordTakeToClip(clip,{
        assetId:stored.asset.assetId,
        name:cleanName,
        duration:cleanedBuf.duration,
        sourceOffset:clip.sourceOffset||0
      });
    });
    audio.setProject(project);
    if(!silent)toast(`✨ 离线 FFT 频谱降噪完成！已创建干净新 Take（可在检查器与原声自由对比）`);
    return true;
  }catch(err){
    if(!silent)errorMessage(err);
    return false;
  }
}

function openPluginHubModal({tab='all'}={}){
  return openThirdPartyPluginHub({
    openModal,bridge,project,state,audio,mutate,clone,markChanged,
    chooseClip,
    switchLowerTab:(nextTab)=>{state.lowerTab=nextTab;render();},
    encodeAudioBufferToWav,
    toast,
    initialTab:tab
  });
}

const pedalBypassSnapshots=new Map();
function openPedals(){
  const track=currentTrack();
  const dialog=openAudioModal('音色链工作台 · '+track.name,pedalboardMarkup(track,icon,project.reverb||{}));
  dialog.classList.add('pedalboard-dialog');
  bindPedals(dialog,track);
  return dialog;
}
function bindPedals(dialog,track){
  let repaintFabFilter=null;
  const applyPathValues=(path,value)=>{
    const pedals=normalizePedals(track.pedals);
    if(path.startsWith('comp.')){
      const key={threshold:'compThreshold',ratio:'compRatio',makeup:'compMakeup',mix:'compMix'}[path.slice(5)];
      track.mix={...(track.mix||{}),[key]:Number(value)};
    }else if(path.startsWith('reverb.')){
      const amount=Number(value);
      track.mix={...(track.mix||{}),send:amount};
      pedals.reverb={on:amount>0.001};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('adsr.')){
      pedals.adsr={...pedals.adsr,[path.slice(5)]:Number(value)};
      track.pedals=pedals;
      if(track.synth)applyAdsr(track,pedals.adsr);
    }else if(path.startsWith('amp.')){
      pedals.amp={...pedals.amp,[path.slice(4)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('gate.')){
      pedals.gate={...pedals.gate,[path.slice(5)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('eq3.')){
      pedals.eq3={...pedals.eq3,[path.slice(4)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:true});
      repaintFabFilter?.();
    }else if(path.startsWith('chorus.')){
      pedals.chorus={...pedals.chorus,[path.slice(7)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('phaser.')){
      pedals.phaser={...pedals.phaser,[path.slice(7)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('tremolo.')){
      pedals.tremolo={...pedals.tremolo,[path.slice(8)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('delay.')){
      pedals.delay={...pedals.delay,[path.slice(6)]:Number(value)};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
    }else if(path.startsWith('post.denoise.')){
      const key=path.slice(13);
      const pf=normalizePostFx(track.postFx);
      pf.denoise={...pf.denoise,[key]:Number(value),on:true};
      track.postFx=normalizePostFx(pf);
      const dPanel=dialog.querySelector('.pf-denoise-panel');
      if(dPanel)dPanel.classList.add('on');
      const dBtn=dialog.querySelector('#pf-denoise-toggle');
      if(dBtn){dBtn.classList.add('on');dBtn.setAttribute('aria-pressed','true');const sp=dBtn.querySelector('span');if(sp)sp.textContent='已开启';}
      const badge=dialog.querySelector('#pf-summary-badge');
      if(badge)badge.textContent=postFxSummary(track.postFx);
    }else if(path.startsWith('post.scene.')){
      const key=path.slice(11);
      const pf=normalizePostFx(track.postFx);
      pf.scene={...pf.scene,[key]:Number(value),on:true};
      track.postFx=normalizePostFx(pf);
      const sPanel=dialog.querySelector('.pf-scene-panel');
      if(sPanel)sPanel.classList.add('on');
      const sBtn=dialog.querySelector('#pf-scene-toggle');
      if(sBtn){sBtn.classList.add('on');sBtn.setAttribute('aria-pressed','true');const sp=sBtn.querySelector('span');if(sp)sp.textContent='已开启';}
      const badge=dialog.querySelector('#pf-summary-badge');
      if(badge)badge.textContent=postFxSummary(track.postFx);
    }else if(path==='goodizer.amount'){
      const amount=Number(value);
      pedals.goodizer={...pedals.goodizer,amount,on:amount>0.005?true:pedals.goodizer.on};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
      const sgBox=dialog.querySelector('.soundgoodizer-dock');
      if(sgBox){
        sgBox.classList.toggle('on',pedals.goodizer.on);
        const pctEl=sgBox.querySelector('.sg-pct');
        if(pctEl)pctEl.textContent=pedals.goodizer.on?`${Math.round(amount*100)}% 激励中`:'点击旋钮或 A/B/C/D 启用';
        const pwr=sgBox.querySelector('[data-pedal-switch="goodizer"]');
        if(pwr){pwr.classList.toggle('on',pedals.goodizer.on);pwr.setAttribute('aria-pressed',String(pedals.goodizer.on));const sp=pwr.querySelector('span');if(sp)sp.textContent=pedals.goodizer.on?'ON':'OFF';}
      }
    }
    track.pedalPreset=null;
  };
  dialog.querySelectorAll('[data-pedal-path]').forEach(input=>{
    let knobBefore=null;
    const snap=()=>{if(!knobBefore)knobBefore=clone(project);};
    input.addEventListener('pointerdown',snap);
    input.addEventListener('focus',snap);
    input.addEventListener('input',()=>{snap();applyPathValues(input.dataset.pedalPath,input.value);audio.updateTrackLive(track);});
    input.addEventListener('change',()=>{
      const before=knobBefore||clone(project);
      knobBefore=null;
      applyPathValues(input.dataset.pedalPath,input.value);
      audio.updateTrackLive(track);
      markChanged(before,'调整踏板');
    });
  });
  const syncPedalSwitchVisual=(id,isOn)=>{
    const pedalKey=id==='eq3'?'eq':id;
    const card=dialog.querySelector(`.pedal[data-pedal="${pedalKey}"]`);
    if(card)card.classList.toggle('on',isOn);
    const sw=dialog.querySelector(`[data-pedal-switch="${id}"]`);
    if(sw){
      sw.classList.toggle('on',isOn);
      sw.setAttribute('aria-pressed',String(isOn));
      const lbl=sw.querySelector('.stomp-foot-label');
      if(lbl)lbl.textContent=`HARMONIA · ${isOn?'ON':'OFF'}`;
      const sp=sw.querySelector('span');
      if(id==='goodizer'&&sp)sp.textContent=isOn?'ON':'OFF';
    }
    const flowNode=dialog.querySelector(`[data-flow-node="${pedalKey}"]`);
    if(flowNode)flowNode.classList.toggle('on',isOn);
    const anyOn=Boolean(dialog.querySelector('.pedal.on'));
    const abBtn=dialog.querySelector('#pedal-bypass-all');
    if(abBtn){
      abBtn.classList.toggle('wet',anyOn);abBtn.classList.toggle('dry',!anyOn);
      const sp=abBtn.querySelector('span');
      if(sp)sp.textContent=anyOn?'A/B · 效果开启':'A/B · 全链直通';
    }
  };
  const abBtn=dialog.querySelector('#pedal-bypass-all');
  if(abBtn){
    abBtn.onclick=()=>{
      const anyOn=Boolean(dialog.querySelector('.pedal.on,.postfx-dock.on'));
      const savedBypassSnapshot=pedalBypassSnapshots.get(track.id)||null;
      if(anyOn){
        pedalBypassSnapshots.set(track.id,{pedals:clone(normalizePedals(track.pedals)),mix:clone(track.mix||{}),postFx:clone(normalizePostFx(track.postFx))});
        mutate('A/B 全链旁通对比',()=>{
          const p=normalizePedals(track.pedals);
          for(const k of ['gate','amp','chorus','phaser','tremolo','delay','eq3','reverb','goodizer'])if(p[k])p[k]={...p[k],on:false};
          track.mix={...(track.mix||{}),bypassEq:true,compRatio:1,send:0};
          const pf=normalizePostFx(track.postFx);
          track.postFx={denoise:{...pf.denoise,on:false},scene:{...pf.scene,on:false}};
          applyPedalsToTrack(track,p,{syncEq3:false});
        });
        toast('A/B 对比：已切换至全链干声直通');
      }else if(savedBypassSnapshot){
        const snap=savedBypassSnapshot;
        pedalBypassSnapshots.delete(track.id);
        mutate('A/B 恢复效果链',()=>{
          track.mix=clone(snap.mix);
          if(snap.postFx)track.postFx=clone(snap.postFx);
          applyPedalsToTrack(track,clone(snap.pedals),{syncEq3:false});
        });
        toast('A/B 对比：已恢复湿声效果链');
      }else{
        mutate('A/B 激活效果链',()=>{
          const p=normalizePedals(track.pedals);
          p.eq3={...p.eq3,on:true};p.goodizer={...p.goodizer,on:true};
          track.mix={...(track.mix||{}),bypassEq:false};
          applyPedalsToTrack(track,p,{syncEq3:false});
        });
      }
      openPedals();
    };
  }
  dialog.querySelectorAll('[data-pedal-switch]').forEach(button=>{
    button.onclick=()=>{
      const id=button.dataset.pedalSwitch;
      let nextState=false;
      const before=clone(project);
      const pedals=normalizePedals(track.pedals);
      if(id==='comp'){const on=(track.mix?.compRatio??1)>1;nextState=!on;track.mix={...(track.mix||{}),compRatio:on?1:3,compThreshold:on?-18:(track.mix?.compThreshold??-18)};}
      else if(id==='reverb'){const on=(track.mix?.send??0)>0.001;nextState=!on;track.mix={...(track.mix||{}),send:on?0:0.22};pedals.reverb={on:nextState};applyPedalsToTrack(track,pedals,{syncEq3:false});}
      else if(id==='adsr'){nextState=!pedals.adsr.on;pedals.adsr={...pedals.adsr,on:nextState};applyPedalsToTrack(track,pedals,{syncEq3:false});}
      else if(id==='eq3'){nextState=!pedals.eq3.on;pedals.eq3={...pedals.eq3,on:nextState};track.mix={...(track.mix||{}),bypassEq:!nextState};applyPedalsToTrack(track,pedals,{syncEq3:false});}
      else if(id==='goodizer'){nextState=!pedals.goodizer.on;pedals.goodizer={...pedals.goodizer,on:nextState};applyPedalsToTrack(track,pedals,{syncEq3:false});}
      else {nextState=!pedals[id].on;pedals[id]={...pedals[id],on:nextState};applyPedalsToTrack(track,pedals,{syncEq3:false});}
      audio.updateTrackLive(track);
      markChanged(before,'切换踏板');
      syncPedalSwitchVisual(id,nextState);
    };
  });
  dialog.querySelectorAll('[data-goodizer-mode]').forEach(button=>{
    button.onclick=()=>{
      const mode=button.dataset.goodizerMode;
      const before=clone(project);
      const pedals=normalizePedals(track.pedals);
      const amt=pedals.goodizer.amount<0.05?0.45:pedals.goodizer.amount;
      pedals.goodizer={...pedals.goodizer,on:true,mode,amount:amt};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
      audio.updateTrackLive(track);
      markChanged(before,'切换 Soundgoodizer 模式');
      dialog.querySelectorAll('[data-goodizer-mode]').forEach(b=>b.classList.toggle('active',b.dataset.goodizerMode===mode));
      const sgBox=dialog.querySelector('.soundgoodizer-dock');
      if(sgBox){
        const m=GOODIZER_MODES[mode]||GOODIZER_MODES.A;
        const pill=sgBox.querySelector('.sg-mode-pill');
        if(pill)pill.textContent=`${m.id} · ${m.name}`;
        const pctEl=sgBox.querySelector('.sg-pct');
        if(pctEl)pctEl.textContent=`${Math.round(amt*100)}% 激励中`;
      }
      syncPedalSwitchVisual('goodizer',true);
    };
  });
  dialog.querySelectorAll('[data-ff-preset]').forEach(button=>{
    button.onclick=()=>{
      const key=button.dataset.ffPreset;
      mutate('应用 Pro-Q 曲线预设',()=>{
        const bands=presetBands(key);
        track.mix={...normalizeMix(track.mix),eq:bands,bypassEq:false};
        const pedals=normalizePedals(track.pedals);
        pedals.eq3={...pedals.eq3,on:true};
        applyPedalsToTrack(track,pedals,{syncEq3:false});
      });
      openPedals();
    };
  });
  // 嵌入式 FabFilter Pro-Q 实时可视化交互均衡器（支持直接拖拽节点、滚轮调 Q、点击加点、双击删除、播放时实时频谱）
  const ffCanvas=dialog.querySelector('#pedal-fabfilter-canvas');
  if(ffCanvas){
    const BAND_COLORS=['#f5b84b','#5fd4ff','#6de09f','#ff7c98','#c296ff','#ff9f54','#68e8d8','#f2e274'];
    const PAD_Y=10;
    let activeIdx=-1, hoverIdx=-1, dragBefore=null, raf=0;
    const gainToY=(db,h)=>h/2-(db/24)*(h/2-PAD_Y);
    const yToGain=(py,h)=>clamp(((h/2-py)/(h/2-PAD_Y))*24,-24,24);
    const readBands=()=>normalizeBands(track.mix?.eq||[]);
    const paintFF=()=>{
      raf=0;
      if(!ffCanvas.isConnected||!dialog.open)return;
      const bands=readBands();
      const dpr=Math.min(2,window.devicePixelRatio||1);
      const w=Math.max(260,Math.round(ffCanvas.clientWidth||460));
      const h=Math.max(108,Math.round(ffCanvas.clientHeight||122));
      if(ffCanvas.width!==Math.round(w*dpr)||ffCanvas.height!==Math.round(h*dpr)){
        ffCanvas.width=Math.round(w*dpr);ffCanvas.height=Math.round(h*dpr);
      }
      const g=ffCanvas.getContext('2d');
      g.setTransform(dpr,0,0,dpr,0,0);
      // 午夜玻璃渐变底色
      const bg=g.createLinearGradient(0,0,0,h);
      bg.addColorStop(0,'#0d1118');bg.addColorStop(1,'#080a0f');
      g.fillStyle=bg;g.fillRect(0,0,w,h);
      // 对数频率网格
      g.font='600 9px "SF Mono",Consolas,Menlo,monospace';
      for(const f of [50,100,200,500,1000,2000,5000,10000,20000]){
        const x=Math.round(frequencyToX(f)*w)+0.5;
        g.strokeStyle=f===1000?'rgba(255,255,255,0.11)':'rgba(255,255,255,0.045)';
        g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();
        g.fillStyle='#5c6678';
        g.fillText(f>=1000?`${f/1000}k`:String(f),x+2,h-4);
      }
      for(const db of [-12,0,12]){
        const y=Math.round(gainToY(db,h))+0.5;
        g.strokeStyle=db===0?'rgba(255,255,255,0.16)':'rgba(255,255,255,0.045)';
        g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();
      }
      // 实时 60fps 对数 FFT 动态频谱瀑布 + 峰值保持包络（FabFilter Pro-Q 招牌灵魂）
      const fftData=audio.running?audio.channelFft(track.id):null;
      if(fftData&&fftData.bins?.length){
        const {bins,sampleRate}=fftData;
        const binHz=(sampleRate*0.5)/bins.length;
        if(!ffCanvas._peakHold||ffCanvas._peakHold.length!==bins.length){
          ffCanvas._peakHold=new Float32Array(bins.length);
        }
        const peaks=ffCanvas._peakHold;
        const pts=[];
        const peakPts=[];
        for(let i=1;i<bins.length;i++){
          const hz=i*binHz;
          if(hz<20||hz>20000)continue;
          const x=frequencyToX(hz)*w;
          const norm=bins[i]/255;
          peaks[i]=norm>=peaks[i]?norm:Math.max(0,peaks[i]-0.008);
          pts.push([x,h-norm*h*0.86]);
          peakPts.push([x,h-peaks[i]*h*0.86]);
        }
        if(pts.length>2){
          g.beginPath();g.moveTo(pts[0][0],h);
          for(const [x,y] of pts)g.lineTo(x,y);
          g.lineTo(pts[pts.length-1][0],h);g.closePath();
          const sg=g.createLinearGradient(0,0,0,h);
          sg.addColorStop(0,'rgba(95,212,255,0.34)');
          sg.addColorStop(0.55,'rgba(245,184,75,0.14)');
          sg.addColorStop(1,'rgba(95,212,255,0.02)');
          g.fillStyle=sg;g.fill();

          g.beginPath();
          peakPts.forEach(([x,y],i)=>{if(i===0)g.moveTo(x,y);else g.lineTo(x,y);});
          g.strokeStyle='rgba(128,224,255,0.45)';
          g.lineWidth=1;
          g.stroke();
        }
      }
      const bypassed=Boolean(track.mix?.bypassEq);
      // 单频段彩色半透明光晕填充（FabFilter Pro-Q 招牌视觉）
      const midY=gainToY(0,h);
      bands.forEach((b,idx)=>{
        if(b.enabled===false)return;
        const pts=bandCurvePoints(b,{points:110});
        const col=BAND_COLORS[idx%BAND_COLORS.length];
        g.beginPath();g.moveTo(0,midY);
        for(const pt of pts)g.lineTo(pt.x*w,gainToY(clamp(pt.db,-24,24),h));
        g.lineTo(w,midY);g.closePath();
        g.fillStyle=col+(idx===activeIdx||idx===hoverIdx?'30':'16');
        g.fill();
      });
      // 总频响发光金线
      const total=curvePoints(bands.filter(b=>b.enabled!==false),{points:160});
      g.beginPath();
      total.forEach((pt,i)=>{
        const x=pt.x*w, y=gainToY(clamp(pt.db,-24,24),h);
        if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
      });
      g.save();
      g.strokeStyle=bypassed?'rgba(140,150,168,0.45)':'#ffd066';
      g.lineWidth=bypassed?1.4:2.2;
      if(!bypassed){g.shadowColor='rgba(255,204,88,0.65)';g.shadowBlur=8;}
      g.stroke();
      g.restore();
      // 可拖拽编号圆点
      bands.forEach((b,idx)=>{
        const x=frequencyToX(b.freq)*w;
        const y=gainToY(EQ_TYPES[b.type]?.hasGain===false?0:b.gain,h);
        const col=BAND_COLORS[idx%BAND_COLORS.length];
        const focused=idx===activeIdx||idx===hoverIdx;
        g.beginPath();g.arc(x,y,focused?7.5:5.8,0,Math.PI*2);
        g.fillStyle=focused?col:'#12161f';
        g.fill();
        g.lineWidth=focused?2:1.6;
        g.strokeStyle=col;
        g.stroke();
        g.fillStyle=focused?'#0b0d12':'#edf2fa';
        g.font='700 8.5px "SF Mono",Consolas,monospace';
        g.textAlign='center';g.textBaseline='middle';
        g.fillText(String(idx+1),x,y+0.5);
        g.textAlign='start';g.textBaseline='alphabetic';
        if(focused){
          const fTxt=b.freq>=1000?`${(b.freq/1000).toFixed(2)}kHz`:`${Math.round(b.freq)}Hz`;
          const gTxt=`${b.gain>=0?'+':''}${(b.gain||0).toFixed(1)}dB`;
          const qTxt=`Q ${(b.q||1).toFixed(2)}`;
          const tip=`${fTxt} · ${gTxt} · ${qTxt}`;
          const tw=g.measureText(tip).width+12;
          const bx=clamp(x-tw/2,4,w-tw-4);
          const by=y>28?y-24:y+12;
          g.fillStyle='rgba(11,14,20,0.92)';
          g.strokeStyle=col;g.lineWidth=1;
          g.fillRect(bx,by,tw,16);g.strokeRect(bx,by,tw,16);
          g.fillStyle='#f4f6fa';
          g.fillText(tip,bx+6,by+11);
        }
      });
      if(audio.running&&dialog.open&&ffCanvas.isConnected){
        raf=requestAnimationFrame(paintFF);
      }
    };
    const schedulePaint=()=>{if(!raf&&ffCanvas.isConnected&&dialog.open)raf=requestAnimationFrame(paintFF);};
    repaintFabFilter=schedulePaint;
    const hitBand=(mx,my,w,h)=>{
      const bands=readBands();
      let best=-1,bestD=14;
      bands.forEach((b,idx)=>{
        const x=frequencyToX(b.freq)*w, y=gainToY(EQ_TYPES[b.type]?.hasGain===false?0:b.gain,h);
        const d=Math.hypot(mx-x,my-y);
        if(d<bestD){bestD=d;best=idx;}
      });
      return best;
    };
    const commitBands=(bands,label)=>{
      track.mix={...normalizeMix(track.mix),eq:bands.map(b=>({...b})),bypassEq:false};
      const pedals=normalizePedals(track.pedals);
      pedals.eq3={...pedals.eq3,on:true};
      applyPedalsToTrack(track,pedals,{syncEq3:false});
      if(dragBefore){markChanged(dragBefore,label);dragBefore=null;}
      else audio.updateTrackLive(track);
      const sub=dialog.querySelector('.ff-sub');
      if(sub)sub.textContent=`${bands.filter(b=>b.enabled!==false).length} 频段生效`;
      schedulePaint();
    };
    ffCanvas.addEventListener('pointerdown',e=>{
      const r=ffCanvas.getBoundingClientRect();
      const mx=e.clientX-r.left, my=e.clientY-r.top;
      const bands=readBands();
      let idx=hitBand(mx,my,r.width,r.height);
      dragBefore=clone(project);
      if(idx<0&&bands.length<EQ_MAX_BANDS){
        const f=Math.round(xToFrequency(mx/r.width));
        const db=+yToGain(my,r.height).toFixed(1);
        bands.push(makeBand('bell',f,db,1.1));
        idx=bands.length-1;
        track.mix={...normalizeMix(track.mix),eq:bands,bypassEq:false};
        audio.updateTrackLive(track);
      }
      if(idx<0){dragBefore=null;return;}
      activeIdx=idx;
      ffCanvas.setPointerCapture(e.pointerId);
      const move=ev=>{
        const bandsNow=readBands();
        const b=bandsNow[activeIdx];if(!b)return;
        const nx=clamp((ev.clientX-r.left)/r.width,0,1);
        b.freq=Math.round(xToFrequency(nx));
        if(EQ_TYPES[b.type]?.hasGain!==false)b.gain=+yToGain(ev.clientY-r.top,r.height).toFixed(1);
        track.mix={...normalizeMix(track.mix),eq:bandsNow,bypassEq:false};
        audio.updateTrackLive(track);
        schedulePaint();
      };
      const up=()=>{
        ffCanvas.removeEventListener('pointermove',move);
        ffCanvas.removeEventListener('pointerup',up);
        ffCanvas.removeEventListener('pointercancel',up);
        commitBands(readBands(),'调整 Pro-Q 曲线');
      };
      ffCanvas.addEventListener('pointermove',move);
      ffCanvas.addEventListener('pointerup',up);
      ffCanvas.addEventListener('pointercancel',up);
      schedulePaint();
    });
    ffCanvas.addEventListener('pointermove',e=>{
      if(dragBefore)return;
      const r=ffCanvas.getBoundingClientRect();
      const next=hitBand(e.clientX-r.left,e.clientY-r.top,r.width,r.height);
      if(next!==hoverIdx){hoverIdx=next;ffCanvas.style.cursor=hoverIdx>=0?'grab':'crosshair';schedulePaint();}
    });
    ffCanvas.addEventListener('dblclick',e=>{
      const r=ffCanvas.getBoundingClientRect();
      const idx=hitBand(e.clientX-r.left,e.clientY-r.top,r.width,r.height);
      if(idx<0)return;
      dragBefore=clone(project);
      const bands=readBands();bands.splice(idx,1);
      activeIdx=-1;hoverIdx=-1;
      commitBands(bands,'删除 Pro-Q 频段');
    });
    ffCanvas.addEventListener('wheel',e=>{
      const r=ffCanvas.getBoundingClientRect();
      const idx=hitBand(e.clientX-r.left,e.clientY-r.top,r.width,r.height);
      if(idx<0)return;
      e.preventDefault();
      const before=clone(project);
      const bands=readBands();
      const b=bands[idx];
      b.q=+clamp(b.q*(e.deltaY<0?1.14:0.88),0.2,14).toFixed(2);
      track.mix={...normalizeMix(track.mix),eq:bands,bypassEq:false};
      audio.updateTrackLive(track);
      markChanged(before,'调整 Pro-Q 带宽 Q');
      schedulePaint();
    },{passive:false});
    const specTimer=setInterval(()=>{if(!dialog.open||!ffCanvas.isConnected){clearInterval(specTimer);if(raf){cancelAnimationFrame(raf);raf=0;}return;}if(audio.running)schedulePaint();},60);
    dialog.addEventListener('close',()=>{clearInterval(specTimer);if(raf){cancelAnimationFrame(raf);raf=0;}},{once:true});
    raf=requestAnimationFrame(paintFF);
  }
  dialog.querySelectorAll('[data-pedal-cab]').forEach(select=>{
    select.onchange=()=>{mutate('切换箱体',()=>{const pedals=normalizePedals(track.pedals);pedals.amp={...pedals.amp,cab:select.value};applyPedalsToTrack(track,pedals);});};
  });
  dialog.querySelectorAll('[data-pedal-rev-model]').forEach(button=>{
    button.onclick=()=>{
      const model=button.dataset.pedalRevModel;
      const size=project.reverb?.size||'medium';
      mutate('切换混响型号',()=>{
        project.reverb=reverbModelParams(model,size);
        if((track.mix?.send??0)<0.001){track.mix={...(track.mix||{}),send:0.22};}
      });
      openPedals();
    };
  });
  dialog.querySelectorAll('[data-pedal-rev-size]').forEach(button=>{
    button.onclick=()=>{
      const model=project.reverb?.model||'plate';
      const size=button.dataset.pedalRevSize;
      mutate('切换混响尺寸',()=>{project.reverb=reverbModelParams(model,size);});
      openPedals();
    };
  });
  // ★ BOSS 单块效果器槽拖拽排序（支持跨行自由拖动调整串联顺序并即时更新跳线与信号流）★
  let dragPedalId=null;
  dialog.querySelectorAll('.pedal.stomp-box[data-pedal-slot]').forEach(box=>{
    const pid=box.dataset.pedalSlot;
    box.ondragstart=e=>{
      if(e.target.closest('input,select,button,.knob')){e.preventDefault();return;}
      dragPedalId=pid;
      box.classList.add('is-dragging');
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain',pid);
    };
    box.ondragend=()=>{
      box.classList.remove('is-dragging');
      dialog.querySelectorAll('.pedal.stomp-box.drop-left,.pedal.stomp-box.drop-right').forEach(el=>el.classList.remove('drop-left','drop-right'));
      dragPedalId=null;
    };
    box.ondragover=e=>{
      if(!dragPedalId||dragPedalId===pid)return;
      e.preventDefault();
      const r=box.getBoundingClientRect();
      const after=e.clientX>r.left+r.width/2;
      box.classList.toggle('drop-left',!after);
      box.classList.toggle('drop-right',after);
    };
    box.ondragleave=()=>box.classList.remove('drop-left','drop-right');
    box.ondrop=e=>{
      if(!dragPedalId||dragPedalId===pid)return;
      e.preventDefault();
      const after=box.classList.contains('drop-right');
      box.classList.remove('drop-left','drop-right');
      const def=['gate','comp','amp','chorus','phaser','tremolo','delay','eq','reverb'];
      const cur=Array.isArray(track.pedals?.order)&&track.pedals.order.length
        ?[...track.pedals.order,...def.filter(k=>!track.pedals.order.includes(k))]
        :[...def];
      const fi=cur.indexOf(dragPedalId);if(fi<0)return;
      cur.splice(fi,1);
      let ti=cur.indexOf(pid);if(ti<0)return;
      if(after)ti+=1;
      cur.splice(ti,0,dragPedalId);
      mutate('调整单块效果器串联顺序',()=>{
        track.pedals={...(track.pedals||{}),order:cur};
      });
      openPedals();
    };
  });
  dialog.querySelectorAll('[data-pedal-preset]').forEach(button=>{
    button.onclick=()=>{
      mutate('载入音色预设',()=>{applyPreset(track,button.dataset.pedalPreset);});
      openPedals();
    };
  });
  // ★ 声音后期实验室（智能降噪 + 电话亭/收音机/对讲机/扩音器等 12 款场景音效 + 离线频谱降噪 + 第三方 AU 插件）★
  const pfDnBtn=dialog.querySelector('#pf-denoise-toggle');
  if(pfDnBtn){
    pfDnBtn.onclick=()=>{
      const before=clone(project);
      const pf=normalizePostFx(track.postFx);
      pf.denoise={...pf.denoise,on:!pf.denoise.on};
      track.postFx=normalizePostFx(pf);
      audio.updateTrackLive(track);
      markChanged(before,pf.denoise.on?'开启智能降噪':'关闭智能降噪');
      openPedals();
    };
  }
  const pfScBtn=dialog.querySelector('#pf-scene-toggle');
  if(pfScBtn){
    pfScBtn.onclick=()=>{
      const before=clone(project);
      const pf=normalizePostFx(track.postFx);
      if(!pf.scene.on&&pf.scene.preset==='off'){
        applyPostFxScene(track,'telephone');
      }else{
        pf.scene={...pf.scene,on:!pf.scene.on};
        track.postFx=normalizePostFx(pf);
      }
      audio.updateTrackLive(track);
      markChanged(before,track.postFx.scene.on?'开启场景声学模拟':'关闭场景声学模拟');
      openPedals();
    };
  }
  dialog.querySelectorAll('[data-pf-hum]').forEach(btn=>{
    btn.onclick=()=>{
      const mode=btn.dataset.pfHum;
      const before=clone(project);
      const pf=normalizePostFx(track.postFx);
      pf.denoise={...pf.denoise,humMode:mode,on:mode!=='off'?true:pf.denoise.on};
      track.postFx=normalizePostFx(pf);
      audio.updateTrackLive(track);
      markChanged(before,`电流声陷波：${mode}`);
      openPedals();
    };
  });
  dialog.querySelectorAll('[data-pf-scene]').forEach(btn=>{
    btn.onclick=()=>{
      const sid=btn.dataset.pfScene;
      const before=clone(project);
      applyPostFxScene(track,sid);
      audio.updateTrackLive(track);
      markChanged(before,`应用场景音效：${btn.querySelector('b')?.textContent||sid}`);
      toast(`已应用场景声学后期：${btn.querySelector('b')?.textContent||sid}`);
      openPedals();
    };
  });
  const pfSpecBtn=dialog.querySelector('#pf-spectral-denoise');
  if(pfSpecBtn){
    pfSpecBtn.onclick=async()=>{
      await spectralDenoiseCurrentClip();
    };
  }
  const pfAuBtn=dialog.querySelector('#pf-open-au-hub');
  if(pfAuBtn){
    pfAuBtn.onclick=()=>{
      dialog.close();
      openPluginHubModal({tab:'effect'});
    };
  }
  dialog.querySelectorAll('[data-pedal-detail]').forEach(button=>{
    button.onclick=()=>{
      const kind=button.dataset.pedalDetail;
      dialog.close();
      if(kind==='comp')openCompEditor(track.id);
      else if(kind==='eq')openEqEditor(track.id);
      else if(kind==='reverb')openReverbEditor();
    };
  });
  const workshop=dialog.querySelector('#pedal-workshop');
  if(workshop)workshop.onclick=()=>{
    dialog.close();
    if(!track.synth){
      mutate('启用合成器音源',()=>{track.synth=defaultSynth();});
    }
    openWorkshop(track.id);
  };
}
function openWorkshop(trackId){
  if(!trackId){
    mutate('添加合成器',()=>{if(project.tracks.length>=64)throw new Error('最多 64 个声部。');const t=createTrack('合成器','keys',Math.min(16,project.bars*4));t.synth=defaultSynth();project.tracks.push(t);chooseClip(t.id,t.clips[0].id);trackId=t.id;});
  }
  if(!project.tracks.find(t=>t.id===trackId)?.synth)return;
  openSynthWorkshop({openModal,trackId,getTrack:id=>project.tracks.find(t=>t.id===id),
    change:(id,design,label)=>mutate(label,()=>{const track=project.tracks.find(t=>t.id===id);if(!track)throw new Error('声部已移除。');track.synth=design;}),
    preview:async id=>{const track=project.tracks.find(t=>t.id===id);if(!track)return;await audio.ensure();audio.setProject(project);for(const pitch of [60,64,67])await audio.preview({pitch,velocity:.7},track);},
    exportDesign:async design=>{const bytes=new TextEncoder().encode(JSON.stringify(design,null,2));if(bridge){const r=await bridge.exportFile({type:'json',name:design.name,bytes});if(!r.ok)throw new Error(r.error);}else{const url=URL.createObjectURL(new Blob([bytes],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=design.name+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}},notify:errorMessage});
}
function showHelp(){openModal('把注意力留给音乐',keyHints(`<p>同一支智能笔，根据你落下的位置完成编辑。关联的 Pattern 会一起更新，线性编排里的位置与长度可以独立调整。</p><div class="shortcuts"><span>空白处拖动</span><kbd>写音符</kbd><span>拖音符中部</span><kbd>移动</kbd><span>拖音符左右边缘</span><kbd>改时值</kbd><span>右键点击 / 扫过</span><kbd>擦除</kbd><span>Shift + 拖动空白处</span><kbd>框选</kbd><span>Option + 拖动音符 / 片段</span><kbd>复制 / 关联复制</kbd><span>力度区拖动</span><kbd>绘制力度</kbd><span>指针定位后单独按 ⌘</span><kbd>落笔</kbd><span>指针下删除</span><kbd>Delete</kbd><span>连续落笔</span><kbd>⌘ + 移动</kbd><span>点按定速</span><kbd>T</kbd><span>网格吸附</span><kbd>G / ⇧G</kbd><span>播放 / 暂停</span><kbd>Space</kbd><span>撤销 / 重做</span><kbd>⌘Z / ⇧⌘Z</kbd><span>全选音符 / 删除</span><kbd>⌘A / Delete</kbd><span>保存 / 打开 / 新建</span><kbd>⌘S / ⌘O / ⌘N</kbd><span>钢琴窗缩放 / 适配</span><kbd>⌘+ ⌘− / ⌘0 · 双指捏合</kbd><span>声部音量 / 声像</span><kbd>拖声部行里的滑杆与 C</kbd></div><p class="description" style="margin-top:22px">首版使用内置合成音源。哼唱转写适合干净、单声部录音，需要你确认音高和节奏。模型编曲需自行配置服务。</p>`));}
function openTemplateGallery(){
  const cards=PROJECT_TEMPLATES.map(t=>`<button type="button" class="tpl-card" data-tpl="${t.id}" style="--tpl-col:${t.accent}">
    <div class="tpl-top"><b>${esc(t.name)}</b><span class="tpl-tag">${esc(t.tag)}</span></div>
    <p>${esc(t.desc)}</p>
  </button>`).join('');
  const dialog=openModal('HARMONIA · 旗舰风格工程模板库',`<div class="tpl-grid">${cards}</div>`,'');
  dialog.classList.add('tpl-dialog');
  dialog.querySelectorAll('[data-tpl]').forEach(btn=>btn.onclick=async()=>{
    const id=btn.dataset.tpl;
    dialog.close();
    try{
      if(!(await confirmReplace()))return;
      const next=await buildTemplateProject(id);
      try{await bridge?.resetPath();}catch{}
      await replaceProject(next,`已载入模板：${PROJECT_TEMPLATES.find(x=>x.id===id)?.name||id}`);
    }catch(error){errorMessage(error);}
  });
}
function doExportUstx(){
  $('export-pop')?.classList.add('hidden');
  const vocal=currentTrack()?.kind==='vocal'?currentTrack():project.tracks.find(t=>t.kind==='vocal');
  if(!vocal){toast('当前工程没有歌声轨，请先新建或选中一条歌声轨','warn');return;}
  const text=exportTrackToUstx(project,vocal);
  const bytes=new TextEncoder().encode(text);
  const url=URL.createObjectURL(new Blob([bytes],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download=`${(project.name||'harmonia').replace(/[\\/:*?"<>|]/g,'_')}-${vocal.name}.ustx`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  toast(`已导出 OpenUtau 工程：${vocal.name}.ustx`);
}
function doImportUstx(){
  $('export-pop')?.classList.add('hidden');
  const inp=document.createElement('input');
  inp.type='file';inp.accept='.ustx,.yaml,.yml,.json';
  inp.onchange=async()=>{
    const file=inp.files?.[0];if(!file)return;
    try{
      const text=await file.text();
      const parsed=parseUstx(text);
      const track=ustxToVocalTrack(parsed);
      mutate(`导入 OpenUtau 工程「${parsed.name}」`,()=>{
        if(parsed.bpm)project.bpm=Math.round(parsed.bpm);
        project.bars=Math.max(project.bars,Math.ceil((track.patterns[0]?.length||16)/4));
        ensureTrackColors(project);
        project.tracks.push(track);
        chooseClip(track.id,track.clips[0]?.id||null);
      });
      toast(`已导入 OpenUtau 歌声轨（${track.patterns[0].notes.length} 个带词音符）`);
    }catch(err){errorMessage(err);}
  };
  inp.click();
}
function triggerCommandPalette(){
  const actions=[
    {category:'视图',label:'切换底部工作区：钢琴窗 (Piano Roll)',shortcut:'1',keywords:'piano roll midi',run:()=>{if(lowerDockCleanup){try{lowerDockCleanup();}catch{}lowerDockCleanup=null;}state.lowerTab='piano';render();}},
    {category:'视图',label:'切换底部工作区：歌姬舞台 (多歌姬画廊 / 14 款调音 / 情绪 XY 盘)',shortcut:'2',keywords:'vocal studio singer teto sora lumi tuning',run:()=>{state.lowerTab='vocal';render();}},
    {category:'视图',label:'切换底部工作区：音高精修工作台 (Pitch Studio)',shortcut:'3',keywords:'melodyne vocal pitch',run:()=>{state.lowerTab='melodyne';render();}},
    {category:'视图',label:'切换底部工作区：16 步步进音序器',shortcut:'4',keywords:'fl step sequencer drum rack',run:()=>{state.lowerTab='rack';render();}},
    {category:'视图',label:'切换底部工作区：Pro Sampler 采样剪裁与电音切片机',shortcut:'5',keywords:'sampler slicer chop edm glitch',run:()=>{state.lowerTab='sampler';render();}},
    {category:'歌声',label:'打开歌声节点工坊（高级专家模式）',keywords:'vocal workshop graph node',run:()=>{const t=currentTrack();if(t?.kind==='vocal')openVocalWorkshop(t);else toast('请先选中一条歌声轨');}},
    {category:'混音',label:'打开 / 关闭广播级 Pro 调音台（6 槽 Insert + LUFS）',keywords:'mixer console fader lufs',run:()=>{state.mixerOpen=!state.mixerOpen;render();}},
    {category:'效果器',label:'打开声音后期实验室（智能降噪 / 电话亭 / 老式收音机 / 对讲机 / 扩音器）',keywords:'denoise telephone booth radio megaphone post fx 降噪 电话亭',run:()=>openPedals()},
    {category:'插件',label:'打开第三方插件与歌姬接口中心（洛天依 VOCALOID5 / AU / VST3 / CLAP）',keywords:'vocaloid luo tianyi 洛天依 plugin au vst3 clap fabfilter serum 第三方插件',run:()=>openPluginHubModal({tab:'all'})},
    {category:'编曲',label:'拍号与曲中变速曲线（Tempo Map / 3/4 · 6/8 · 7/8）',keywords:'meter time signature tempo map bpm 拍号 变速 渐慢 渐快 3/4 6/8 7/8',run:()=>openMeterTempoModal()},
    {category:'硬件',label:'MIDI Learn 硬件旋钮 / 推子映射管理',keywords:'midi learn cc knob fader controller 硬件 旋钮 映射',run:()=>openMidiLearnModal()},
    {category:'文件',label:'导出自包含便携工程包 (.harmonia)',keywords:'bundle zip portable export harmonia 便携 工程包 跨机',run:()=>doExportBundle()},
    {category:'系统',label:'检查 HARMONIA 新版本更新',keywords:'update release version 更新 检查版本',run:()=>checkForUpdates({silent:false})},
    {category:'效果器',label:'打开 BOSS 单块 × FabFilter Pro-Q × FL Soundgoodizer 工作台',keywords:'pedalboard boss proq soundgoodizer fx',run:()=>openPedals()},
    {category:'乐器',label:'打开 Kontakt 旗舰音源库（含东方 ZUN 号 + 试听琴键）',keywords:'kontakt instrument zunpet brass',run:()=>showInstruments({add:false})},
    {category:'AI Agent',label:'打开 Super Music Agent 2.0 创作助手',shortcut:'⇧⌘A',keywords:'ai agent deepseek mcp',run:()=>{state.aiOpen=true;render();}},
    {category:'AI Agent',label:'一键广播级智能混音（增益分层 + 声像 + Pro-Q 去泥浊）',keywords:'auto mix ai',run:()=>executeAgentTool('auto_mix_project',{},agentContext()).then(r=>{if(r?.ok)toast(r.summary);})},
    {category:'AI Agent',label:'运行六维 0-100 严苛乐评与声学频谱质检',keywords:'audit quality lufs spectrum',run:async()=>{const r=await executeAgentTool('audit_musical_quality',{},agentContext());toast(`${r.summary} · ${r.data?.issues?.[0]||'全部维度达标！'}`);}},
    {category:'模板',label:'从 5 套旗舰风格工程模板新建作品…',keywords:'template touhou vocaloid jrock citypop ballad',run:()=>openTemplateGallery()},
    {category:'示例曲',label:'打开示例曲 1 · Alice Maestra（东方交响摇滚 · 日语 Teto）',keywords:'demo alice maestra touhou teto 示例曲',run:()=>doNew(true)},
    {category:'示例曲',label:'打开示例曲 2 · 千灯破晓录（黄金中文术力口 × 东方 ZUN号 · 中文 Teto）',keywords:'demo2 cn chinese guofeng zunpet teto 千灯破晓录 九九八十一 勾指起誓 达拉崩吧 示例曲',run:()=>doNew('cn')},
    {category:'歌声',label:'导入 OpenUtau (.ustx) 歌声工程',keywords:'openutau ustx import vocal',run:()=>doImportUstx()},
    {category:'歌声',label:'导出当前歌声轨为 OpenUtau (.ustx)',keywords:'openutau ustx export vocal',run:()=>doExportUstx()},
    {category:'设置',label:'偏好设置：AI 模型 / Live MCP 配置',shortcut:'⌘,',keywords:'settings api key mcp deepseek',run:()=>showSettings()},
    {category:'设置',label:'偏好设置：音频设备 / 采样率 / 平滑滚动',keywords:'audio device sample rate smooth scroll',run:()=>openDeviceSettings()},
    {category:'导出',label:'打开 FL 风格多格式导出渲染中心（WAV / MP3 / FLAC / M4A / DSD64 / MIDI / 分轨）',shortcut:'⌘R',keywords:'export fl studio mp3 wav flac m4a dsd stems midi 导出',run:()=>openExportDialog().catch(errorMessage)}
  ];
  openCommandPalette({openModal,actions});
}
const midiLearn=new MidiLearnController({
  getProject:()=>project,
  onBind:mapping=>{
    mutate('绑定 MIDI Learn 映射',()=>{
      if(!Array.isArray(project.midiMappings))project.midiMappings=[];
      project.midiMappings=project.midiMappings.filter(m=>!(m.param===mapping.param&&m.trackId===mapping.trackId));
      project.midiMappings.push(mapping);
    });
    toast(`MIDI Learn 绑定成功：CC #${mapping.cc} → ${mapping.label}`);
  },
  onApply:(_mapping,applied)=>{
    if(applied.scope==='track'&&applied.track){
      audio.updateTrackLive(applied.track);
      syncTrackMirrors(applied.track);
    }else if(applied.param==='masterGain'){
      audio.setMasterGainLive(applied.value);
    }else if(applied.param==='bpm'){
      audio.setProject(project);
      if($('tempo'))$('tempo').value=String(project.bpm);
    }
  }
});
function openMidiLearnModal(){
  const renderBody=()=>{
    const list=Array.isArray(project.midiMappings)?project.midiMappings:[];
    const trackOpts=project.tracks.map(t=>`<option value="${esc(t.id)}" ${t.id===state.trackId?'selected':''}>${esc(t.name)}</option>`).join('');
    const paramOpts=Object.entries(MIDI_LEARN_PARAMS).map(([k,v])=>`<option value="${k}">${esc(v.label)}</option>`).join('');
    const rows=list.length?list.map((m,i)=>{
      const tr=project.tracks.find(t=>t.id===m.trackId);
      return `<div class="field" style="justify-content:space-between;font-size:12px;padding:4px 8px;background:rgba(255,255,255,.05);border-radius:4px">
        <span><b>CC #${m.cc}</b>${m.channel>=0?` (Ch ${m.channel+1})`:''} → ${esc(tr?tr.name+' · ':'')}${esc(m.label)}</span>
        <button type="button" class="small-btn" data-ml-del="${i}">解绑</button>
      </div>`;
    }).join(''):'<div style="opacity:.65;font-size:12px">暂无绑定。选好目标参数点「开始学习」，然后拧动外接 MIDI 旋钮/推子即可自动映射。</div>';
    return `<div style="display:flex;flex-direction:column;gap:10px">
      <div class="field" style="gap:6px;align-items:center">
        <select id="ml-track">${trackOpts}</select>
        <select id="ml-param">${paramOpts}</select>
        <button type="button" class="small-btn primary" id="ml-start">${midiLearn.pending?'等待拧动 MIDI 旋钮…':'开始 MIDI 学习'}</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px">${rows}</div>
    </div>`;
  };
  const dialog=openModal('MIDI Learn · 硬件控制器旋钮映射',renderBody(),'<button id="ml-close" class="primary">完成</button>');
  const bindInner=()=>{
    const body=dialog.querySelector('.modal-body')||dialog;
    const startBtn=body.querySelector('#ml-start');
    if(startBtn)startBtn.onclick=()=>{
      const tid=body.querySelector('#ml-track')?.value||state.trackId;
      const param=body.querySelector('#ml-param')?.value||'gain';
      const spec=MIDI_LEARN_PARAMS[param];
      const tr=project.tracks.find(t=>t.id===tid);
      midiLearn.startLearn({trackId:tid,param,label:spec?.scope==='track'&&tr?`${tr.name} · ${spec.label}`:spec?.label});
      toast('MIDI Learn 已激活：请旋转外接 MIDI 控制器任意旋钮或推子…');
      body.innerHTML=renderBody();bindInner();
    };
    body.querySelectorAll('[data-ml-del]').forEach(btn=>btn.onclick=()=>{
      mutate('移除 MIDI 映射',()=>{if(Array.isArray(project.midiMappings))project.midiMappings.splice(Number(btn.dataset.mlDel),1);});
      body.innerHTML=renderBody();bindInner();
    });
  };
  bindInner();
  dialog.addEventListener('close',()=>midiLearn.cancelLearn(),{once:true});
  $('ml-close').onclick=()=>dialog.close();
}
if(!window.__harmoniaMidiInit){
  window.__harmoniaMidiInit=true;
  initWebMidi({
    onDevicesChange:list=>{
      state.midiInputs=list;
      const led=$('t-midi-led');
      if(led){led.classList.toggle('connected',list.length>0);led.title=list.length?`已连接 MIDI：${list.join(', ')}`:'外接 MIDI 键盘即插即用';}
    },
    onControlChange:({channel,cc,value})=>{
      const led=$('t-midi-led');
      if(led){led.classList.add('pulse');clearTimeout(led._t);led._t=setTimeout(()=>led.classList.remove('pulse'),120);}
      midiLearn.handleCc({channel,cc,value});
    },
    onNoteOn:(pitch,velocity)=>{
      const led=$('t-midi-led');
      if(led){led.classList.add('pulse');clearTimeout(led._t);led._t=setTimeout(()=>led.classList.remove('pulse'),160);}
      const track=currentTrack();
      if(track)audio.preview({pitch,velocity,duration:0.45},track).catch(()=>{});
    }
  });
}

async function showSettings(){
  if(!bridge){toast('模型设置在桌面应用中使用。');return;}
  const result=await bridge.settings();if(!result.ok){toast(result.error);return;}state.connection=result;
  const mcp=await bridge.mcpStatus?.().catch(()=>null);
  const mcpSnippet=mcp?.serverScript?JSON.stringify({mcpServers:{harmonia:{command:'node',args:[mcp.serverScript]}}},null,2):'';
  const presets=[
    {name:'DeepSeek',endpoint:'https://api.deepseek.com/v1',model:'deepseek-chat'},
    {name:'DeepSeek R1',endpoint:'https://api.deepseek.com/v1',model:'deepseek-reasoner'},
    {name:'OpenAI',endpoint:'https://api.openai.com/v1',model:'gpt-4o-mini'},
    {name:'本地 Ollama',endpoint:'http://127.0.0.1:11434/v1',model:'qwen2.5:14b'}
  ];
  const dialog=openModal('AI 音乐创作服务与 Live MCP 配置',`<p>支持 DeepSeek、OpenAI 兼容接口及本地模型（全自动 SSE 流式与深度思考链）。不配置 API 时不影响本地乐理 2.0 引擎。</p>
    <div class="ai-provider-presets">${presets.map(p=>`<button type="button" class="small-btn" data-ai-preset-ep="${p.endpoint}" data-ai-preset-model="${p.model}">${p.name}</button>`).join('')}</div>
    <label for="endpoint">API Base URL</label><input id="endpoint" value="${esc(result.endpoint||'https://api.deepseek.com/v1')}" placeholder="https://api.deepseek.com/v1" spellcheck="false">
    <div class="description">填写到 /v1（如 DeepSeek、OpenAI、Ollama 或 LM Studio）。</div>
    <label for="model-id">模型名称</label><input id="model-id" value="${esc(result.model)}" placeholder="例如 deepseek-chat / deepseek-reasoner" spellcheck="false">
    <label for="api-key">API Key</label><input id="api-key" type="password" placeholder="${result.hasKey?'已通过系统安全凭据加密保存 · 留空则保持不变':'请输入你的 DeepSeek / OpenAI API Key（本地模型可留空）'}" autocomplete="off">
    <div class="description">使用系统安全凭据存储（safeStorage）加密保存，绝不明文写入工程文件、日志或前端代码。</div>
    ${result.hasKey?'<label class="custom-check-row"><input type="checkbox" id="clear-key"><span>移除已保存的密钥</span></label>':''}
    ${mcp?`<div class="mcp-status-box">
      <div class="mcp-status-top"><b class="mcp-dot ${mcp.running?'on':''}"></b><span>Live MCP Bridge（36 项实时 DAW 工具）</span><em>${mcp.running?`已就绪 · 127.0.0.1:${mcp.port}`:'待机'}</em><button type="button" class="small-btn" id="copy-mcp-cfg">复制 MCP 配置</button></div>
    </div>`:''}
    <div class="ai-test-status" id="settings-test-status" aria-live="polite"></div>
    <div class="modal-error" id="settings-error"></div>`,
    `<button type="button" id="settings-test">测试连接</button><button type="button" id="settings-cancel">取消</button><button type="button" class="primary" id="settings-save">保存设置</button>`);
  if($('copy-mcp-cfg'))$('copy-mcp-cfg').onclick=async()=>{
    await copyTextToClipboard(mcpSnippet);
    $('copy-mcp-cfg').textContent='✓ 已复制 JSON';
    toast('已复制 Live MCP Server 配置，可粘贴至 Claude Desktop / Cursor / Antigravity');
  };
  dialog.querySelectorAll('[data-ai-preset-ep]').forEach(btn=>btn.onclick=()=>{
    $('endpoint').value=btn.dataset.aiPresetEp;
    $('model-id').value=btn.dataset.aiPresetModel;
    $('settings-error').textContent='';
  });
  $('settings-test').onclick=async()=>{
    const btn=$('settings-test'),status=$('settings-test-status'),err=$('settings-error');
    btn.disabled=true;err.textContent='';status.textContent='正在测试 API 连接…';status.className='ai-test-status';
    try{
      const res=await bridge.testConnection({endpoint:$('endpoint').value.trim(),model:$('model-id').value.trim(),apiKey:$('api-key').value});
      if(!res.ok)throw new Error(res.error);
      status.textContent=`✓ ${res.message}（${res.model}）`;
      status.className='ai-test-status ok';
    }catch(error){
      status.textContent='';
      err.textContent=friendlyError(error);
    }finally{btn.disabled=false;}
  };
  $('settings-cancel').onclick=()=>dialog.close();
  $('settings-save').onclick=async()=>{
    const button=$('settings-save');button.disabled=true;
    const saved=await bridge.saveSettings({endpoint:$('endpoint').value.trim(),model:$('model-id').value.trim(),apiKey:$('api-key').value,clearKey:$('clear-key')?.checked||false});
    if(!saved.ok){$('settings-error').textContent=saved.error;button.disabled=false;return;}
    const updated=await bridge.settings();state.connection=updated;dialog.close();render();toast('AI 服务配置已加密保存');
  };
}

async function confirmReplace(){if(!state.dirty)return true;return new Promise(resolve=>{const dialog=openModal('保留当前作品的修改？','<p>可以先保存，再开始下一份作品。自动恢复只保留最近一次编辑。</p>','<button id="replace-cancel">取消</button><button id="replace-discard">不保存</button><button class="primary" id="replace-save">保存</button>');let resolved=false;const finish=value=>{if(resolved)return;resolved=true;dialog.close();resolve(value);};$('replace-cancel').onclick=()=>finish(false);$('replace-discard').onclick=()=>finish(true);$('replace-save').onclick=async()=>{const saved=await saveProject();if(saved)finish(true);};dialog.addEventListener('close',()=>{if(!resolved){resolved=true;resolve(false);}},{once:true});});}
let openedFromSystem=false;
async function restoreRecovery(){
  const recovery=await bridge.recovery(true);
  if(!recovery?.ok||!recovery.project)throw new Error(recovery?.error||'自动恢复草稿已不可用。');
  await replaceProject(recovery.project,'已恢复上次编辑');
  state.dirty=true;
  bridge.dirty(true);
  render();
}
function shortPath(file){
  const raw=String(file||''),sep=raw.includes('\\')?'\\':'/';
  const parts=raw.split(/[\\/]/).filter(Boolean);
  return parts.length<=3?raw:'…'+sep+parts.slice(-2).join(sep);
}
async function startupGate(){
  const [draft,history]=await Promise.allSettled([bridge.recovery(),bridge.recentProjects?.()]);
  if(openedFromSystem)return;
  const recovery=draft.value?.ok&&draft.value?.project?draft.value:null;
  const items=Array.isArray(history.value?.items)?history.value.items:[];
  showWelcome(recovery,items);
}
function showWelcome(recovery,items){
  const dialog=$('welcome');
  const last=items[0];
  const when=recovery?.savedAt?new Date(recovery.savedAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
  const recentButton=item=>`<button class="recent-item" data-open-recent="${esc(item.path)}" title="${esc(item.path)}">${icon('folder')}<span><b>${esc(item.name||baseName(item.path))}</b><small>${esc(shortPath(item.path))}</small></span>${icon('arrow')}</button>`;
  const rest=recovery?items:items.slice(1);
  dialog.innerHTML=keyHints(`
    <div class="welcome-art" aria-hidden="true">
      <img src="assets/brand/harmonia-welcome.webp" alt="">
      <div class="welcome-art-vignette"></div>
      <span class="welcome-badge">v${APP_VERSION}</span>
      <i class="welcome-star"></i>
    </div>
    <section class="welcome-content">
      <button class="icon-btn welcome-close" aria-label="进入工作台" title="进入工作台 · Esc">${icon('close')}</button>
      <header class="welcome-heading">
        <div class="welcome-brand-row">${logo}<div class="welcome-title-block"><h1 id="welcome-title">${wordmark}</h1><p>和律 · 音乐工作站 <span class="welcome-ver">v${APP_VERSION}</span></p></div></div>
      </header>
      <div class="welcome-projects">
        ${recovery||last?`<button class="welcome-resume" id="welcome-resume">${icon('play')}<span><b>继续上次工程</b><small>${esc(recovery?recovery.project.name:last.name||shortPath(last.path))}</small></span>${recovery?`<time>${esc(when)}</time>`:''}</button>`:''}
        <h2>内置示例曲</h2>
        <div class="welcome-demos">
          <button class="welcome-demo-card featured" id="welcome-demo-cn" title="黄金年代中文术力口 × 东方 ZUN号 · 重音 Teto 中文主唱 · 108 小节 162 BPM">
            ${icon('music')}
            <span><b>千灯破晓录 · 九重幻夜 <em class="welcome-demo-tag">NEW · 中文</em></b><small>中文术力口 × 东方 ZUN号 · 重音 Teto 中文 · 162 BPM</small></span>
            ${icon('arrow')}
          </button>
          <button class="welcome-demo-card" id="welcome-demo" title="东方交响摇滚 · Alice Maestra · 日语 Teto · 141 小节 147 BPM">
            ${icon('music')}
            <span><b>Alice Maestra · 爱丽丝的魔法</b><small>东方幻想交响 · 日语 Teto · 147 BPM</small></span>
            ${icon('arrow')}
          </button>
        </div>
        ${rest.length?`<h2>最近工程</h2><div class="welcome-recents">${rest.map(recentButton).join('')}</div>`:`<div class="welcome-empty-hint">选择示例曲直接试听，或新建/拖入 .teamo / MIDI 文件开始创作</div>`}
        <p class="welcome-error" role="status" hidden></p>
      </div>
      <footer class="welcome-actions">
        <button id="welcome-new" class="${recovery||last?'':'primary'}">${icon('plus')} 新建工程</button>
        <button id="welcome-open">${icon('folder')} 打开文件</button>
      </footer>
    </section>`);
  const errorText=dialog.querySelector('.welcome-error');
  let busy=false;
  dialog.oncancel=event=>{if(busy)event.preventDefault();};
  function bind(selector,action){
    dialog.querySelectorAll(selector).forEach(button=>{
      button.onclick=async()=>{
        if(busy)return;
        busy=true;
        button.disabled=true;
        errorText.hidden=true;
        try{
          if(await action(button)!==false&&dialog.open)dialog.close();
        }catch(error){
          errorText.textContent=error.message||String(error);
          errorText.hidden=false;
        }
        finally{busy=false;button.disabled=false;}
      };
    });
  }
  dialog.querySelector('.welcome-close').onclick=()=>{if(!busy)dialog.close();};
  bind('#welcome-resume',()=>recovery?restoreRecovery():doOpenPath(last.path));
  bind('[data-open-recent]',button=>doOpenPath(button.dataset.openRecent));
  bind('#welcome-new',()=>doNew());
  bind('#welcome-open',()=>doOpen());
  bind('#welcome-demo',()=>doNew(true));
  bind('#welcome-demo-cn',()=>doNew('cn'));
  dialog.showModal();
  (dialog.querySelector('#welcome-resume')||$('welcome-new')).focus({preventScroll:true});
}

async function saveProject(saveAs=false){
  try{if(bridge){const result=await bridge.saveProject({project:clone(project),saveAs});if(!result.ok)throw new Error(result.error);if(result.canceled)return false;state.savedText='已保存 · '+baseName(result.path);}else{download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),projectFilename(project.name));state.savedText='已下载工程文件';}clearTimeout(autosaveTimer);state.dirty=false;bridge?.dirty(false);render();return true;}catch(error){errorMessage(error);return false;}
}
async function replaceProject(next,message,focusTrackId=null){
  ensureTrackColors(next);
  clearTimeout(autosaveTimer);clearTimeout(fileAutoSaveTimer);
  if(state.aiPendingConfirm){try{state.aiPendingConfirm.resolve(false);}catch{}state.aiPendingConfirm=null;}
  state.armed.clear();
  state.aiSnapshot=null;
  state.aiBlueprint=null;
  waveformCache.clear();
  state.audioMissing={};audio.audioLibrary.clear();
  setTimeout(()=>{refreshAudioStatus().catch(()=>{});},50);audio.stop();project=validateProject(normalizeProject(next));history.clear();state.loopRange=null;state.loopDraft=null;audio.setLoopRange(null);state.notes.clear();state.revision++;state.proposal=null;state.aiError='';state.dirty=false;state.savedText=message;const focus=project.tracks.find(track=>track.id===focusTrackId)||project.tracks[0];chooseClip(focus.id,focus.clips[0]?.id);bridge?.dirty(false);audio.setProject(project);if(focusTrackId&&focus.clips[0])audio.seek(focus.clips[0].start);ensureVoicebankForProject();render();}
async function doNew(demo=false){
  if(!await confirmReplace())return false;
  await bridge?.resetPath();
  const isCn=demo==='cn'||demo==='demo2';
  const isDemo=Boolean(demo);
  const nextProj=isCn?await loadDemoSong('cn'):isDemo?await loadDemoSong('alice'):newProject();
  const statusMsg=isCn?'千灯破晓录 · 中文术力口 × 东方 ZUN号 · 第 9 小节开始歌声':isDemo?'Alice Maestra · 完整示范 · 第 5 小节开始歌声':'新作品 · 尚未保存';
  const focusId=isCn?DEMO_CN_VOCAL_ID:isDemo?DEMO_VOCAL_ID:null;
  await replaceProject(nextProj,statusMsg,focusId);
  if(isDemo&&!state.voicebank&&bridge?.voicebankLibrary){
    const openedDemo=project;
    try {
      const library=await bridge.voicebankLibrary();
      const teto=library.banks?.find(bank=>/テト|teto/i.test(bank.name+' '+bank.folder)&&bank.aliases>=100);
      if(teto&&project===openedDemo&&!state.voicebank){
        const result=await bridge.voicebankLoad(teto.path);
        if(result.ok){await applyVoicebank(result);render();}
      }
    } catch {}
  }
}

async function chooseBrowserFile(accept){return new Promise(resolve=>{const input=document.createElement('input');input.type='file';input.accept=accept;input.onchange=async()=>resolve(input.files[0]?{ok:true,name:input.files[0].name,bytes:new Uint8Array(await input.files[0].arrayBuffer())}:{ok:true,canceled:true});input.oncancel=()=>resolve({ok:true,canceled:true});input.click();});}
async function doOpenPath(file){
  if(!bridge?.openPath)return false;
  try{
    const result=await bridge.openPath(file);
    if(!result.ok)throw new Error(result.error);
    await replaceProject(validateProject(result.project),'已打开 · '+baseName(file));
    return true;
  }catch(error){if($('welcome').open)throw error;errorMessage(error);return false;}
}
bridge?.onOpenPath?.(async path=>{
  try{
    if(await doOpenPath(path)){
      openedFromSystem=true;
      if($('welcome').open)$('welcome').close();
    }
  }catch(error){
    const warning=$('welcome').querySelector('.welcome-error');
    if(!warning){errorMessage(error);return;}
    warning.textContent=error.message||String(error);
    warning.hidden=false;
  }
});
async function doOpen(){if(!await confirmReplace())return false;try{const result=bridge?await bridge.openProject():await chooseBrowserFile(PROJECT_FILE_ACCEPT);if(!result.ok)throw new Error(result.error);if(result.canceled)return false;const data=result.project||JSON.parse(new TextDecoder().decode(result.bytes));const extra=result.bundled?` · 已还原 ${result.restoredAssets||0} 个内嵌音频`:'';await replaceProject(data,'已打开 · '+(baseName(result.path)||data.name)+extra);return true;}catch(error){if($('welcome').open)throw error;errorMessage(error);return false;}}
function openMeterTempoModal(){
  const sig=normalizeTimeSig(project.timeSig);
  const tMap=normalizeTempoMap(project.tempoMap,project.bpm);
  const mMap=normalizeMeterMap(project.meterMap,sig);
  const renderBody=()=>{
    const presets=TIME_SIG_PRESETS.map(p=>`<button type="button" class="small-btn ${p.num===sig.num&&p.den===sig.den?'primary':''}" data-ts-preset="${p.num}/${p.den}" title="${esc(p.desc)}">${p.label}</button>`).join('');
    const tRows=tMap.map((pt,i)=>`<div class="field" style="gap:6px;align-items:center">
      <span>第</span><input type="number" min="0" max="${Math.round(totalBeatsForProject(project))}" step="1" value="${pt.beat}" data-tm-beat="${i}" style="width:68px"><span>拍</span>
      <input type="number" min="30" max="300" step="0.5" value="${pt.bpm}" data-tm-bpm="${i}" style="width:74px"><span>BPM</span>
      <select data-tm-curve="${i}" style="width:92px"><option value="step" ${pt.curve==='step'?'selected':''}>阶跃变速</option><option value="linear" ${pt.curve==='linear'?'selected':''}>线性渐快/慢</option></select>
      ${i>0?`<button type="button" class="small-btn" data-tm-del="${i}">删除</button>`:'<span style="opacity:.55;font-size:11px">起始</span>'}
    </div>`).join('');
    const mRows=mMap.map((m,i)=>`<div class="field" style="gap:6px;align-items:center">
      <span>第</span><input type="number" min="1" max="${project.bars}" step="1" value="${m.bar+1}" data-mm-bar="${i}" style="width:64px"><span>小节起</span>
      <input type="number" min="1" max="16" step="1" value="${m.num}" data-mm-num="${i}" style="width:52px"><span>/</span>
      <select data-mm-den="${i}" style="width:56px">${[2,4,8,16].map(d=>`<option value="${d}" ${m.den===d?'selected':''}>${d}</option>`).join('')}</select>
      ${i>0?`<button type="button" class="small-btn" data-mm-del="${i}">删除</button>`:'<span style="opacity:.55;font-size:11px">起始</span>'}
    </div>`).join('');
    return `<div style="display:flex;flex-direction:column;gap:12px">
      <div><b style="font-size:12px;opacity:.85">全局起始拍号预设</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${presets}</div></div>
      <div><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px;opacity:.85">曲中变速曲线（Tempo Map）</b><button type="button" class="small-btn" id="tm-add">+ 添加变速点</button></div><div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">${tRows}</div></div>
      <div><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px;opacity:.85">分段拍号变换（Meter Map）</b><button type="button" class="small-btn" id="mm-add">+ 添加变拍点</button></div><div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">${mRows}</div></div>
    </div>`;
  };
  const dialog=openModal('拍号与曲中变速曲线（Tempo & Meter Map）',renderBody(),'<button id="mt-apply" class="primary">应用到工程</button><button id="mt-close">关闭</button>');
  const bindInner=()=>{
    const body=dialog.querySelector('.modal-body')||dialog;
    body.querySelectorAll('[data-ts-preset]').forEach(btn=>btn.onclick=()=>{
      const [n,d]=btn.dataset.tsPreset.split('/').map(Number);
      sig.num=n;sig.den=d;mMap[0]={bar:0,num:n,den:d};
      body.innerHTML=renderBody();bindInner();
    });
    body.querySelectorAll('[data-tm-beat]').forEach(el=>el.onchange=()=>{tMap[Number(el.dataset.tmBeat)].beat=Math.max(0,Number(el.value)||0);});
    body.querySelectorAll('[data-tm-bpm]').forEach(el=>el.onchange=()=>{tMap[Number(el.dataset.tmBpm)].bpm=clamp(Number(el.value)||project.bpm,30,300);});
    body.querySelectorAll('[data-tm-curve]').forEach(el=>el.onchange=()=>{tMap[Number(el.dataset.tmCurve)].curve=el.value==='linear'?'linear':'step';});
    body.querySelectorAll('[data-tm-del]').forEach(el=>el.onclick=()=>{tMap.splice(Number(el.dataset.tmDel),1);body.innerHTML=renderBody();bindInner();});
    const tmAdd=body.querySelector('#tm-add');
    if(tmAdd)tmAdd.onclick=()=>{const last=tMap[tMap.length-1]||{beat:0,bpm:project.bpm};tMap.push({beat:Math.min(totalBeatsForProject(project),Math.round(last.beat+8)),bpm:clamp(last.bpm+10,30,300),curve:'linear'});body.innerHTML=renderBody();bindInner();};
    body.querySelectorAll('[data-mm-bar]').forEach(el=>el.onchange=()=>{mMap[Number(el.dataset.mmBar)].bar=Math.max(0,Math.min(project.bars-1,(Number(el.value)||1)-1));});
    body.querySelectorAll('[data-mm-num]').forEach(el=>el.onchange=()=>{mMap[Number(el.dataset.mmNum)].num=clamp(Math.round(Number(el.value)||4),1,16);});
    body.querySelectorAll('[data-mm-den]').forEach(el=>el.onchange=()=>{mMap[Number(el.dataset.mmDen)].den=Number(el.value)||4;});
    body.querySelectorAll('[data-mm-del]').forEach(el=>el.onclick=()=>{mMap.splice(Number(el.dataset.mmDel),1);body.innerHTML=renderBody();bindInner();});
    const mmAdd=body.querySelector('#mm-add');
    if(mmAdd)mmAdd.onclick=()=>{const last=mMap[mMap.length-1]||{bar:0,num:4,den:4};mMap.push({bar:Math.min(project.bars-1,last.bar+4),num:3,den:4});body.innerHTML=renderBody();bindInner();};
  };
  bindInner();
  $('mt-apply').onclick=()=>{
    mutate('更新拍号与变速曲线',()=>{
      const normSig=normalizeTimeSig(sig);
      project.timeSig=normSig;
      const normT=normalizeTempoMap(tMap,project.bpm);
      project.bpm=normT[0].bpm;
      if(normT.length>1)project.tempoMap=normT; else delete project.tempoMap;
      const normM=normalizeMeterMap(mMap,normSig);
      if(normM.length>1)project.meterMap=normM; else delete project.meterMap;
    });
    dialog.close();
    toast(`已应用拍号 ${sig.num}/${sig.den}${tMap.length>1?` · ${tMap.length} 个变速点`:''}`);
  };
  $('mt-close').onclick=()=>dialog.close();
}

async function doExportBundle(){
  if(!bridge?.exportBundle){toast('便携工程包 (.harmonia) 仅在桌面应用中可用');return;}
  try{
    const res=await bridge.exportBundle(project);
    if(!res.ok)throw new Error(res.error);
    if(res.canceled)return;
    const miss=res.missing?.length?`（另有 ${res.missing.length} 个缺失素材未打包）`:'';
    toast(`已导出便携工程包：${baseName(res.path)} · 含 ${res.bundledAssets||0} 个音频素材${miss}`);
  }catch(error){errorMessage(error);}
}
async function checkForUpdates({silent=false}={}){
  if(!bridge?.checkUpdate){if(!silent)toast('当前为网页模式，请访问官网查看最新版本');return;}
  try{
    const res=await bridge.checkUpdate();
    if(!res?.ok){
      if(!silent)toast('暂时无法连接 GitHub 检查更新（已安全跳过）');
      return;
    }
    if(!res.hasUpdate){
      if(!silent)toast(`当前已是最新版本 v${res.currentVersion}`);
      return;
    }
    if(silent){
      toast(`发现新版本 ${res.tagName}（当前 v${res.currentVersion}）· 可在菜单「检查更新」查看`);
      return;
    }
    const dialog=openModal('发现新版本 · '+res.tagName,`<div class="update-box">
      <p>当前版本：<b>v${esc(res.currentVersion)}</b> → 最新版本：<b>${esc(res.tagName)}</b></p>
      <p>${esc(res.title||'')}</p>
      <pre class="update-notes" style="max-height:220px;overflow:auto;white-space:pre-wrap;font-size:12px;opacity:.9;padding:8px;background:rgba(0,0,0,.25);border-radius:6px">${esc(res.notes||'请前往官网或 GitHub Release 查看完整更新日志。')}</pre>
    </div>`,'<button id="upd-web" class="primary">打开官网下载</button><button id="upd-gh">打开 GitHub Release</button><button id="upd-close">稍后</button>');
    $('upd-web').onclick=()=>{bridge.openExternal?.(res.downloadPage);dialog.close();};
    $('upd-gh').onclick=()=>{bridge.openExternal?.(res.releaseUrl);dialog.close();};
    $('upd-close').onclick=()=>dialog.close();
  }catch(error){if(!silent)errorMessage(error);}
}
function rateOptions(name,rates,current,outputLabel=''){
  return rates.map(rate=>{
    const label=outputLabel||(rate?rateLabel(rate):'跟随系统');
    return `<label class="rate-choice"><input type="radio" name="${name}" value="${rate}" ${rate===current?'checked':''}><span>${label}</span></label>`;
  }).join('');
}
function pickedRate(name){
  return Number(document.querySelector(`input[name="${name}"]:checked`)?.value);
}
function liveSampleRateLabel(){
  return audio.context?rateLabel(audio.context.sampleRate):(audio.requestedSampleRate?rateLabel(audio.requestedSampleRate):'自动');
}
function refreshMixerRate(){
  const rate=$('mixer-rate');
  if(rate)rate.textContent=liveSampleRateLabel();
}
async function openDeviceSettings(){
  await refreshAudioInputs();
  const rates=[0,...PCM_SAMPLE_RATES];
  const dialog=openAudioModal('设备与运行状态',`<div class="device-panel">
    <div class="device-grid">
      <div><span>当前引擎采样率</span><b id="device-active-rate"></b></div>
      <div><span>基础延迟</span><b id="device-latency"></b></div>
      <div><span>输入设备</span><b>${state.audioInputs.length?state.audioInputs.length+' 个':'未授权或未连接'}</b></div>
      <div><span>MIDI 输入</span><b>${state.midiInputs?.length?esc(state.midiInputs.join('、')):(typeof navigator!=='undefined'&&typeof navigator.requestMIDIAccess==='function'?'已就绪 · 未连接外接键盘':'当前环境不支持 Web MIDI')}</b></div>
    </div>
    <fieldset class="rate-picker" id="playback-rate" ${state.recording||state.recordingAudio?'disabled':''}><legend>实时引擎采样率</legend><div>${rateOptions('engine-rate',rates,audio.requestedSampleRate)}</div></fieldset>
    <div id="device-rate-message" class="vocal-hint" role="status"></div>
    <div class="vocal-hint">${isWindows?'硬件输出由 Windows 声音设置控制。':'硬件输出由 macOS 控制。'}设备与引擎采样率不同时，系统链路会重采样。DSD64 在导出里选择。</div>
    <div class="field"><label for="device-input">录音输入设备</label><select id="device-input">${recordingInputOptions()}</select></div>
    <div class="setting-row">
      <div class="setting-copy">
        <label for="setting-smooth-scroll">平滑滚动</label>
        <small>${prefersReducedMotion()?'系统已开启减少动态效果，平滑滚动已自动暂停':'启用阻尼平滑滚轮（拖拽滚动条与键盘翻页仍即时响应）'}</small>
      </div>
      <label class="switch"><input type="checkbox" id="setting-smooth-scroll" ${smoothScroll.getSetting()?'checked':''}><i></i></label>
    </div>
    <div class="popover-row"><button class="small-btn" id="device-test-tone">测试发声 (440 Hz)</button><button class="small-btn" id="device-refresh">刷新设备列表</button><button class="small-btn" id="device-panic">紧急停止全部发声</button></div>
  </div>`,'<button id="device-close">关闭</button>');
  const rateField=$('playback-rate'),message=$('device-rate-message');
  const activeRate=$('device-active-rate'),latency=$('device-latency');
  const refresh=()=>{
    activeRate.textContent=audio.context?rateLabel(audio.context.sampleRate):'尚未启动音频';
    const delay=audio.context?.baseLatency;
    latency.textContent=Number.isFinite(delay)?Math.round(delay*1000)+' ms':'—';
    refreshMixerRate();
  };
  refresh();
  rateField.onchange=async()=>{
    const requested=pickedRate('engine-rate');
    const running=audio.running;
    rateField.disabled=true;
    message.textContent='正在切换音频引擎…';
    try {
      const current=await audio.setSampleRate(requested);
      stopVocalPreview();
      state.previewing=false;
      try { localStorage.setItem(playbackRateKey,String(requested)); } catch {}
      message.textContent=`已切换到 ${rateLabel(current)}${running?' · 播放已暂停，位置已保留':''}`;
    } catch(error) {
      rateField.querySelector(`[value="${audio.requestedSampleRate}"]`).checked=true;
      message.textContent='无法切换采样率 · '+(error.message||error);
    } finally {
      refresh();
      rateField.disabled=false;
    }
  };
  $('device-close').onclick=()=>dialog.close();
  $('device-test-tone').onclick=async()=>{
    try{
      const ctx=await audio.ensure();
      const now=ctx.currentTime;
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.type='sine';osc.frequency.value=440;
      g.gain.setValueAtTime(0.0001,now);
      g.gain.exponentialRampToValueAtTime(0.22,now+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,now+0.35);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);osc.stop(now+0.36);
      refresh();
      message.textContent=`已发送 440 Hz 测试音（引擎 ${ctx.state} · ${rateLabel(ctx.sampleRate)}）。若仍听不到声音，请检查系统音量与默认输出设备。`;
    }catch(err){message.textContent='测试发声失败 · '+(err.message||err);}
  };
  $('device-refresh').onclick=()=>{dialog.close();openDeviceSettings();};
  $('device-panic').onclick=()=>{audio.stopAll();message.textContent='已停止全部发声';};
  $('device-input').onchange=e=>{selectRecordingInput(e.target.value);message.textContent='下次录音将使用所选输入设备';};
  const smoothToggle=$('setting-smooth-scroll');
  if(smoothToggle)smoothToggle.onchange=e=>{smoothScroll.setSetting(e.target.checked);message.textContent=e.target.checked?'已开启平滑滚动':'已关闭平滑滚动';};
}

function progressBar(){
  const percent=state.progress.total?Math.round((state.progress.done/state.progress.total)*100):null;
  return `<div class="progress-bar" role="progressbar" aria-label="${esc(state.progress.label||'正在处理')}" ${percent!==null?`aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"`:''}>
    <span class="progress-icon">${icon('export')}</span>
    <span class="progress-label">${esc(state.progress.label||'正在处理')}</span>
    <span class="progress-track"><i style="width:${percent===null?35:percent}%"></i></span>
    ${percent!==null?`<span class="progress-value">${percent}%</span>`:''}
    ${state.progress.cancelable?`<button class="small-btn" id="progress-cancel">取消</button>`:''}
  </div>`;
}
function setProgress(label,done=0,total=0,cancelable=false){state.progress={label,done,total,cancelable};const box=document.querySelector('.progress-bar');if(box){box.outerHTML=progressBar();bindProgress();}else{render();}}
function clearProgress(){state.progress=null;const box=document.querySelector('.progress-bar');if(box)box.remove();}
function bindProgress(){const button=$('progress-cancel');if(button)button.onclick=async()=>{if(state.playPreparing){audio.cancelPendingPlay();toast('正在取消播放准备…');return;}state.exportCanceled=true;toast('正在取消…');try{await bridge?.cancelExport?.();}catch{}};}
async function openExportDialog(initialFormat = null){
  let m4aAvailable=isMac,mp3Available=false,m4aEncoder=isMac?'afconvert':'',mp3Encoder='';
  if(bridge?.capabilities){
    try{
      const cap=await bridge.capabilities();
      if(cap.ok){
        m4aAvailable=Boolean(cap.m4a);
        mp3Available=Boolean(cap.mp3);
        m4aEncoder=cap.m4aEncoder||'';
        mp3Encoder=cap.mp3Encoder||'';
      }
    }catch{}
  }
  const defaultFmt=initialFormat&&( ['wav','mp3','flac','m4a','dsf','mid'].includes(initialFormat) )?initialFormat:'wav';
  const hasLoop=Boolean(state.loopRange&&state.loopRange.end>state.loopRange.start);
  const loopStartBar=hasLoop?Math.max(0,Math.floor(state.loopRange.start/4)):0;
  const loopEndBar=hasLoop?Math.min(project.bars,Math.ceil(state.loopRange.end/4)):project.bars;
  const secPerBar=(4*60)/(project.bpm||120);
  const formatBytes=(bytes)=>{
    if(!Number.isFinite(bytes)||bytes<=0)return '—';
    if(bytes<1024*1024)return `≈ ${Math.max(1,Math.round(bytes/1024))} KB`;
    return `≈ ${(bytes/(1024*1024)).toFixed(1)} MB`;
  };
  const formatClock=(sec)=>{
    const s=Math.max(0,Math.round(sec));
    return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
  };

  const fmtCards=[
    {id:'wav',label:'WAV',sub:'无损母带 PCM',tag:'无损',avail:true},
    {id:'mp3',label:'MP3',sub:'通用发行有损',tag:mp3Available?'LAME':'需FFmpeg',avail:mp3Available},
    {id:'flac',label:'FLAC',sub:'无损归档压缩',tag:'无损',avail:true},
    {id:'m4a',label:'M4A',sub:'AAC 高效音频',tag:m4aAvailable?'AAC':'不可用',avail:m4aAvailable},
    {id:'dsf',label:'DSD64',sub:'1-bit Hi-Res',tag:'2.8MHz',avail:true},
    {id:'mid',label:'MIDI',sub:'标准多轨乐谱',tag:'.mid',avail:true}
  ];

  const dialog=openModal('HARMONIA · 导出渲染中心',`<div class="fl-export-studio">
    <div class="fl-exp-lcd">
      <div class="fl-exp-lcd-main">
        <span class="fl-exp-lcd-badge" id="fl-exp-badge">WAV</span>
        <div class="fl-exp-lcd-title">
          <b>${esc(project.name||'未命名工程')}</b>
          <small id="fl-exp-spec">24-bit · 48 kHz · 立体声</small>
        </div>
      </div>
      <div class="fl-exp-lcd-stats">
        <div><span>小节范围</span><b id="fl-exp-bars-stat">1–${project.bars} (${project.bars} 小节)</b></div>
        <div><span>预计时长</span><b id="fl-exp-time-stat">${formatClock(project.bars*secPerBar)}</b></div>
        <div><span>估算体积</span><b id="fl-exp-size-stat">—</b></div>
      </div>
    </div>

    <div class="fl-exp-render-stage" id="fl-exp-render-stage" aria-live="polite">
      <div class="fl-exp-render-inner">
        <div class="fl-rotor-wrap">
          <div class="fl-rotor-halo"></div>
          <div class="fl-rotor-outer"></div>
          <div class="fl-rotor-inner"></div>
          <svg class="fl-rotor-svg" viewBox="0 0 100 100" aria-hidden="true">
            <circle class="fl-rotor-track" cx="50" cy="50" r="42"></circle>
            <circle class="fl-rotor-arc" id="fl-rotor-arc" cx="50" cy="50" r="42" stroke-dasharray="263.89" stroke-dashoffset="263.89"></circle>
          </svg>
          <div class="fl-rotor-core">
            <b id="fl-rotor-pct">0%</b>
            <span class="fl-rotor-check" aria-hidden="true">✓</span>
          </div>
        </div>
        <div class="fl-render-meta">
          <div class="fl-render-status-row">
            <span class="fl-eq-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
            <b id="fl-render-stage-txt">正在准备离线渲染引擎…</b>
          </div>
          <small id="fl-render-sub-txt">请选择导出文件保存路径，渲染将自动高速运行</small>
          <div class="fl-render-bar"><i id="fl-render-bar-fill"></i></div>
        </div>
      </div>
    </div>

    <div class="fl-exp-collapsible" id="fl-exp-collapsible">
      <div class="fl-exp-collapsible-inner">
    <div class="fl-exp-presets" role="group" aria-label="快捷母带预设">
      <span class="fl-exp-presets-lbl">快捷预设</span>
      <button type="button" class="fl-exp-preset" data-exp-preset="master-wav">发歌母带 · WAV 24b/48k</button>
      <button type="button" class="fl-exp-preset" data-exp-preset="release-mp3" ${mp3Available?'':'disabled'}>平台成品 · MP3 320k</button>
      <button type="button" class="fl-exp-preset" data-exp-preset="archive-flac">无损归档 · FLAC 24b</button>
      <button type="button" class="fl-exp-preset" data-exp-preset="stream-m4a" ${m4aAvailable?'':'disabled'}>轻量分享 · M4A 256k</button>
    </div>

    <div class="fl-exp-grid">
      <section class="fl-exp-panel">
        <h3 class="fl-exp-sec-title">1 · 工程范围与输出格式</h3>
        <div class="fl-exp-row">
          <span class="fl-exp-lbl">渲染模式</span>
          <div class="fl-exp-seg" id="fl-exp-mode-seg">
            <button type="button" data-exp-mode="full" class="active">整首曲目</button>
            <button type="button" data-exp-mode="range">小节区间</button>
            <button type="button" data-exp-mode="stems">分轨 Stems (${project.tracks.length})</button>
          </div>
        </div>
        <div class="fl-exp-range-box hidden" id="fl-exp-range-box">
          <label>起始小节<input id="export-start-bar" type="number" min="0" max="${project.bars}" step="1" value="0"></label>
          <span class="fl-exp-range-sep">→</span>
          <label>结束小节<input id="export-end-bar" type="number" min="0" max="${project.bars}" step="1" value="${project.bars}" placeholder="${project.bars}"></label>
        </div>
        <div class="fl-exp-row" id="fl-exp-tail-row">
          <span class="fl-exp-lbl">尾部处理</span>
          <div class="fl-exp-seg" id="fl-exp-tail-seg">
            <button type="button" data-exp-tail="leave" class="active" title="保留末尾混响与乐器自然衰减">保留尾音</button>
            <button type="button" data-exp-tail="cut" title="严格按小节边界裁切，适合无缝循环">截断尾音</button>
          </div>
        </div>
        <div class="fl-exp-fmt-head">
          <span class="fl-exp-lbl">输出格式</span>
          <select id="export-format" class="sr-only" aria-label="输出格式">
            <option value="wav">WAV</option>
            <option value="mp3" ${mp3Available?'':'disabled'}>MP3</option>
            <option value="flac">FLAC</option>
            <option value="m4a" ${m4aAvailable?'':'disabled'}>M4A</option>
            <option value="dsf">DSD64</option>
            <option value="mid">MIDI</option>
          </select>
        </div>
        <div class="fl-exp-formats" id="fl-exp-formats">
          ${fmtCards.map(f=>`<button type="button" class="fl-fmt-card ${f.id===defaultFmt?'active':''} ${f.avail?'':'unavailable'}" data-fmt="${f.id}" ${f.avail?'':'disabled'}>
            <div class="fl-fmt-top"><b>${f.label}</b><span>${f.tag}</span></div>
            <small>${f.sub}</small>
          </button>`).join('')}
        </div>
      </section>

      <section class="fl-exp-panel" id="fl-exp-quality-panel">
        <h3 class="fl-exp-sec-title">2 · 音质与母带处理</h3>
        <div class="fl-exp-stems-note hidden" id="fl-exp-stems-note">
          <b>分轨批处理模式（Split Mixer Tracks）</b>
          <p>将为当前工程的全部 <b>${project.tracks.length}</b> 条轨道分别渲染独立立体声 WAV 分轨文件，并保存到你指定的文件夹，方便导入其他混音台或交付给母带师。</p>
        </div>
        <div class="fl-exp-midi-note hidden" id="fl-exp-midi-note">
          <b>标准多轨 MIDI 导出（SMF Type 1）</b>
          <p>保留全部旋律/伴奏轨音符、力度、音色号（GM Program）、曲速（${project.bpm} BPM）与拍号，可无缝导入 FL Studio、Logic Pro、Cubase 等宿主。</p>
        </div>
        <div id="fl-exp-audio-controls">
          <fieldset class="rate-picker fl-exp-rate-picker" id="export-rate"><legend>采样率 (Sample Rate)</legend><div id="export-rate-options"></div></fieldset>
          <div class="fl-exp-two-col">
            <label id="fl-exp-depth-wrap">位深 (Bit Depth)<select id="export-depth"></select></label>
            <label class="export-bitrate-field hidden" id="fl-exp-bitrate-wrap">压缩码率 (Bitrate)<select id="export-audio-bitrate"><option value="128">128 kbps</option><option value="192">192 kbps</option><option value="256">256 kbps</option><option value="320" selected>320 kbps · 极高</option></select></label>
            <label>声道模式<select id="export-channels"><option value="2" selected>立体声 (Stereo)</option><option value="1">单声道 (Mono)</option></select></label>
          </div>
          <div class="fl-exp-master-box">
            <span class="fl-exp-lbl">母带安全保护 (Mastering)</span>
            <div class="fl-exp-checks">
              <label class="fl-exp-chk"><span>峰值归一化到 -1 dBFS</span><select id="export-normalize"><option value="on" selected>开启</option><option value="off">关闭</option></select></label>
              <label class="fl-exp-chk" id="fl-exp-tp-wrap"><span>真峰值限幅 (-1 dBTP)</span><select id="export-truepeak"><option value="on" selected>开启</option><option value="off">关闭</option></select></label>
              <label class="fl-exp-chk" id="fl-exp-dither-wrap"><span>TPDF 抖动（整数位深）</span><select id="export-dither"><option value="on" selected>开启</option><option value="off">关闭</option></select></label>
            </div>
          </div>
        </div>
        <div class="eq-hint fl-exp-hint" id="export-format-hint"></div>
      </section>
    </div>
      </div>
    </div>
  </div>`,`<span class="fl-exp-encoder-pill" id="fl-exp-encoder-pill"></span><div class="fl-exp-foot-btns"><button id="export-cancel">取消</button><button class="primary fl-exp-start-btn" id="export-run" title="开始渲染导出" aria-label="开始导出">${icon('play')} 开始渲染导出</button></div>`);
  dialog.classList.add('fl-export-dialog');

  let mode='full';
  let tailMode='leave';
  let currentFormat=defaultFmt;
  if(currentFormat==='mp3'&&!mp3Available)currentFormat='wav';
  if(currentFormat==='m4a'&&!m4aAvailable)currentFormat='wav';
  $('export-format').value=currentFormat;

  const updateSummary=()=>{
    const isStems=mode==='stems';
    const isMidi=currentFormat==='mid'&&!isStems;
    const sBar=mode==='range'?clamp(Number($('export-start-bar').value)||0,0,project.bars):0;
    const eBar=mode==='range'?clamp(Number($('export-end-bar').value)||project.bars,0,project.bars):project.bars;
    const activeBars=(mode==='range'&&eBar>sBar)?(eBar-sBar):project.bars;
    const durSec=activeBars*secPerBar+(tailMode==='leave'&&!isMidi?0.8:0);
    const rate=pickedRate('render-rate')||48000;
    const ch=Number($('export-channels').value)||2;
    const depthVal=$('export-depth').value;
    const kbps=Number($('export-audio-bitrate').value)||320;

    $('fl-exp-bars-stat').textContent=mode==='range'&&eBar>sBar?`${sBar+1}–${eBar} (${activeBars} 小节)`:`1–${project.bars} (${project.bars} 小节)`;
    $('fl-exp-time-stat').textContent=formatClock(durSec);

    if(isStems){
      const est=durSec*44100*2*2*project.tracks.length;
      $('fl-exp-badge').textContent='STEMS';
      $('fl-exp-spec').textContent=`${project.tracks.length} 条独立立体声 WAV 分轨 · 44.1 kHz`;
      $('fl-exp-size-stat').textContent=formatBytes(est);
      $('fl-exp-encoder-pill').textContent='引擎：HARMONIA 64-bit 分轨离线渲染';
      return;
    }
    if(isMidi){
      $('fl-exp-badge').textContent='MIDI';
      $('fl-exp-spec').textContent=`SMF Type 1 · ${project.tracks.length} 轨 · ${project.bpm} BPM`;
      $('fl-exp-size-stat').textContent='≈ 15–80 KB';
      $('fl-exp-encoder-pill').textContent='引擎：标准多轨 MIDI 导出器';
      return;
    }

    const fmtUpper=currentFormat==='dsf'?'DSD64':currentFormat.toUpperCase();
    $('fl-exp-badge').textContent=fmtUpper;
    const chLabel=ch===2?'立体声':'单声道';
    const rateLabelTxt=currentFormat==='dsf'?'2.8224 MHz':`${(rate/1000).toFixed(rate%1000?1:0)} kHz`;
    let estBytes=0;
    if(currentFormat==='mp3'||currentFormat==='m4a'){
      estBytes=(kbps*1000/8)*durSec;
      $('fl-exp-spec').textContent=`${kbps} kbps · ${rateLabelTxt} · ${chLabel}`;
      $('fl-exp-encoder-pill').textContent=currentFormat==='mp3'?`编码器：${mp3Encoder||'FFmpeg (libmp3lame)'}`:`编码器：${m4aEncoder||'系统 AAC'}`;
    }else if(currentFormat==='dsf'){
      estBytes=(2822400/8)*ch*durSec;
      $('fl-exp-spec').textContent=`1-bit DSD64 · 2.8224 MHz · ${chLabel}`;
      $('fl-exp-encoder-pill').textContent='引擎：176.4 kHz → ΔΣ DSD64 调制器';
    }else{
      const bps=depthVal==='float32'?4:(Number(depthVal)||24)/8;
      estBytes=rate*ch*bps*durSec*(currentFormat==='flac'?0.98:1);
      $('fl-exp-spec').textContent=`${depthVal==='float32'?'32-bit 浮点':depthVal+'-bit'} · ${rateLabelTxt} · ${chLabel}`;
      $('fl-exp-encoder-pill').textContent=currentFormat==='flac'?'编码器：内置无损 FLAC 编码器':'编码器：内置 64-bit PCM WAV 编码器';
    }
    $('fl-exp-size-stat').textContent=formatBytes(estBytes);
  };

  const syncUi=()=>{
    const isStems=mode==='stems';
    const isMidi=currentFormat==='mid'&&!isStems;
    const isLossy=currentFormat==='mp3'||currentFormat==='m4a';
    $('export-format').value=currentFormat;
    dialog.querySelectorAll('.fl-fmt-card').forEach(btn=>{
      btn.classList.toggle('active',!isStems&&btn.dataset.fmt===currentFormat);
      btn.disabled=isStems||btn.classList.contains('unavailable');
    });
    dialog.querySelectorAll('#fl-exp-mode-seg button').forEach(btn=>btn.classList.toggle('active',btn.dataset.expMode===mode));
    dialog.querySelectorAll('#fl-exp-tail-seg button').forEach(btn=>btn.classList.toggle('active',btn.dataset.expTail===tailMode));
    $('fl-exp-range-box').classList.toggle('hidden',mode!=='range');
    $('fl-exp-tail-row').classList.toggle('hidden',isStems||isMidi);
    $('fl-exp-stems-note').classList.toggle('hidden',!isStems);
    $('fl-exp-midi-note').classList.toggle('hidden',!isMidi);
    $('fl-exp-audio-controls').classList.toggle('hidden',isStems||isMidi);

    if(!isStems&&!isMidi){
      const info=formatInfo(currentFormat),rate=$('export-rate-options'),depth=$('export-depth');
      const chosenRate=pickedRate('render-rate')||(currentFormat==='mp3'?44100:48000);
      const selected=info.sampleRates.includes(chosenRate)?chosenRate:info.sampleRates[0];
      rate.innerHTML=rateOptions('render-rate',info.sampleRates,selected,currentFormat==='dsf'?'2.8224 MHz · DSD64':'');
      rate.querySelectorAll('input').forEach(inp=>{inp.onchange=updateSummary;});
      $('export-rate').disabled=info.sampleRates.length===1;
      depth.innerHTML=info.depths.map(value=>`<option value="${value}">${value==='float32'?'32-bit 浮点':(`${value}-bit`)}</option>`).join('');
      depth.value=String(info.depths.includes(24)?24:info.defaultDepth);
      depth.disabled=info.depths.length===1;

      $('fl-exp-depth-wrap').classList.toggle('hidden',isLossy);
      $('fl-exp-bitrate-wrap').classList.toggle('hidden',!isLossy);
      if(isLossy){
        $('export-audio-bitrate').value=String(currentFormat==='mp3'?320:256);
      }
      $('fl-exp-dither-wrap').classList.toggle('hidden',isLossy||currentFormat==='dsf');
      $('fl-exp-tp-wrap').classList.toggle('hidden',currentFormat==='m4a');
    }

    let hint='';
    if(currentFormat==='dsf')hint='从 176.4 kHz 高精 PCM 混音经 ΔΣ 调制编码为 1-bit DSD64 (.dsf)。';
    else if(currentFormat==='mp3'&&!mp3Available)hint='未检测到 FFmpeg：macOS 可运行 brew install ffmpeg 开启 MP3 导出，或直接选用 WAV / FLAC / M4A。';
    else if(currentFormat==='mp3')hint='使用 24-bit 无损母带渲染后经 FFmpeg (libmp3lame) 编码，自带 ID3 曲目标签，适合发歌与直接分享。';
    else if(currentFormat==='m4a'&&!m4aAvailable)hint='当前平台未检测到 AAC 编码器，请安装 FFmpeg 或改用 WAV / FLAC。';
    $('export-format-hint').textContent=hint;
    $('export-run').innerHTML=isStems?`${icon('slice')} 开始分轨导出`:isMidi?`${icon('music')} 导出 MIDI 文件`:`${icon('play')} 开始渲染导出 (${currentFormat==='dsf'?'DSD64':currentFormat.toUpperCase()})`;
    updateSummary();
  };

  let renderingNow=false;
  let closingNow=false;
  const smoothClose=()=>{
    if(closingNow||!dialog.open)return;
    closingNow=true;
    dialog.classList.add('is-closing');
    setTimeout(()=>{
      dialog.classList.remove('is-closing','is-rendering','is-done');
      if(dialog.open)dialog.close();
      closingNow=false;
    },260);
  };
  const setRenderVisual=(ratio,stageText,subText='')=>{
    const pct=Math.max(0,Math.min(100,Math.round((Number(ratio)||0)*100)));
    const arc=$('fl-rotor-arc');
    if(arc)arc.style.strokeDashoffset=String((263.89*(1-pct/100)).toFixed(2));
    if($('fl-rotor-pct'))$('fl-rotor-pct').textContent=`${pct}%`;
    if($('fl-render-bar-fill'))$('fl-render-bar-fill').style.width=`${pct}%`;
    if(stageText&&$('fl-render-stage-txt'))$('fl-render-stage-txt').textContent=stageText;
    if(subText&&$('fl-render-sub-txt'))$('fl-render-sub-txt').textContent=subText;
  };
  const enterRenderView=(stageText,subText)=>{
    renderingNow=true;
    dialog.classList.remove('is-done');
    dialog.classList.add('is-rendering');
    setRenderVisual(0.03,stageText,subText);
    $('export-run').disabled=true;
    $('export-cancel').textContent='取消渲染';
  };
  const restoreConfigView=()=>{
    renderingNow=false;
    dialog.classList.remove('is-rendering','is-done');
    $('export-run').disabled=false;
    $('export-cancel').textContent='取消';
  };
  const finishRenderView=(fileLabel)=>{
    renderingNow=false;
    dialog.classList.add('is-done');
    setRenderVisual(1,'渲染导出完成！',fileLabel||'文件已写入磁盘');
    $('export-cancel').textContent='完成';
    setTimeout(()=>{if(dialog.open&&dialog.classList.contains('is-done'))smoothClose();},1150);
  };

  $('modal-close').onclick=async()=>{
    if(renderingNow){
      state.exportCanceled=true;
      setRenderVisual(0,'正在中止渲染…','请稍候');
      try{await bridge?.cancelExport?.();}catch{}
      return;
    }
    smoothClose();
  };
  $('export-cancel').onclick=async()=>{
    if(renderingNow){
      state.exportCanceled=true;
      setRenderVisual(0,'正在中止渲染…','请稍候');
      try{await bridge?.cancelExport?.();}catch{}
      return;
    }
    smoothClose();
  };
  $('export-format').onchange=()=>{currentFormat=$('export-format').value;syncUi();};
  dialog.querySelectorAll('.fl-fmt-card').forEach(btn=>{
    btn.onclick=()=>{if(btn.disabled)return;currentFormat=btn.dataset.fmt;syncUi();};
  });
  dialog.querySelectorAll('#fl-exp-mode-seg button').forEach(btn=>{
    btn.onclick=()=>{
      mode=btn.dataset.expMode;
      if(mode==='range'){
        $('export-start-bar').value=String(loopStartBar);
        $('export-end-bar').value=String(loopEndBar);
      }
      syncUi();
    };
  });
  dialog.querySelectorAll('#fl-exp-tail-seg button').forEach(btn=>{
    btn.onclick=()=>{tailMode=btn.dataset.expTail;syncUi();};
  });
  dialog.querySelectorAll('[data-exp-preset]').forEach(btn=>{
    btn.onclick=()=>{
      mode='full';
      const p=btn.dataset.expPreset;
      if(p==='master-wav'){currentFormat='wav';syncUi();const r=dialog.querySelector('input[name="render-rate"][value="48000"]');if(r)r.checked=true;$('export-depth').value='24';$('export-normalize').value='on';$('export-truepeak').value='on';$('export-dither').value='on';}
      else if(p==='release-mp3'&&mp3Available){currentFormat='mp3';syncUi();const r=dialog.querySelector('input[name="render-rate"][value="44100"]');if(r)r.checked=true;$('export-audio-bitrate').value='320';$('export-normalize').value='on';$('export-truepeak').value='on';}
      else if(p==='archive-flac'){currentFormat='flac';syncUi();const r=dialog.querySelector('input[name="render-rate"][value="48000"]');if(r)r.checked=true;$('export-depth').value='24';$('export-normalize').value='on';$('export-truepeak').value='on';$('export-dither').value='on';}
      else if(p==='stream-m4a'&&m4aAvailable){currentFormat='m4a';syncUi();const r=dialog.querySelector('input[name="render-rate"][value="44100"]');if(r)r.checked=true;$('export-audio-bitrate').value='256';$('export-normalize').value='on';}
      updateSummary();
    };
  });
  ['export-depth','export-audio-bitrate','export-channels','export-start-bar','export-end-bar'].forEach(id=>{
    const el=$(id);if(el)el.onchange=el.oninput=updateSummary;
  });
  syncUi();

  $('export-run').onclick=async()=>{
    if(renderingNow)return;
    if(mode==='stems'){
      enterRenderView('正在启动分轨批量渲染…',`准备独立渲染 ${project.tracks.length} 条轨道`);
      await new Promise(r=>setTimeout(r,260));
      const outcome=await doExportStems({onProgress:(stage,done,total)=>setRenderVisual(done/Math.max(1,total),stage,`共 ${project.tracks.length} 条分轨`)});
      if(outcome?.completed)finishRenderView(outcome.label);
      else restoreConfigView();
      return;
    }
    if(currentFormat==='mid'){
      enterRenderView('正在编码标准 MIDI 乐谱…',`${project.tracks.length} 轨 · ${project.bpm} BPM`);
      await new Promise(r=>setTimeout(r,260));
      const outcome=await doExport('mid');
      if(outcome?.completed)finishRenderView(outcome.label);
      else restoreConfigView();
      return;
    }
    const format=currentFormat;
    const isLossy=format==='mp3'||format==='m4a';
    const sampleRate=pickedRate('render-rate')||48000;
    const channels=Number($('export-channels').value)||2;
    let bitDepth=$('export-depth').value;
    if(format==='flac'&&bitDepth==='float32')bitDepth='24';
    const normalize=$('export-normalize').value==='on';
    const dither=!isLossy&&format!=='dsf'&&$('export-dither').value==='on';
    const truePeak=format!=='m4a'&&$('export-truepeak').value==='on';
    const audioBitrate=Number($('export-audio-bitrate')?.value)||(format==='mp3'?320:256);
    const startBar=mode==='range'?(Number($('export-start-bar').value)||0):0;
    const endBar=mode==='range'?(Number($('export-end-bar').value)||0):0;

    enterRenderView(`正在初始化 ${format==='dsf'?'DSD64':format.toUpperCase()} 渲染…`,'请在弹出的窗口选择保存路径，随后将自动离线渲染');
    await new Promise(r=>setTimeout(r,280));
    const outcome=await runExport(
      {format,sampleRate,channels,bitDepth:isLossy?24:(bitDepth==='float32'?'float32':Number(bitDepth)),normalize,dither,truePeak,startBar,endBar,audioBitrate,tailMode},
      {onProgress:(stage,done,total)=>setRenderVisual(done/Math.max(1,total),stage,`${format==='dsf'?'DSD64':format.toUpperCase()} · ${isLossy?audioBitrate+' kbps':(bitDepth==='float32'?'32-bit float':bitDepth+'-bit')} · ${(sampleRate/1000).toFixed(sampleRate%1000?1:0)} kHz`)}
    );
    if(outcome?.completed)finishRenderView(outcome.label);
    else restoreConfigView();
  };
}
async function runExport(options, { foreground = false, onProgress = null } = {}){
  if(state.busy)return { completed: false, canceled: true };
  state.busy=true;state.exportCanceled=false;
  const snapshot=clone(project);
  const report=(stage,done=0,total=1)=>{setProgress(stage,done,total,true);onProgress?.(stage,done,total);};
  try{
    if(!foreground && bridge?.exportBackground){
      // 后台导出：先确保歌声库就绪，并附带内存中的采样器波形，避免后台进程丢歌声/丢采样轨
      report('正在准备导出资源…',0.04,1);
      if(snapshot.tracks.some(track=>track.kind==='vocal'&&!['diffsinger','builtin','vocaloid'].includes(track.vocal?.engine))&&!state.voicebank){
        await ensureVoicebankForProject().catch(()=>{});
      }
      const inlineSamples={};
      if(snapshot.tracks.some(track=>track.kind==='sampler')){
        for(const id of samplerSampleIds(snapshot)){
          const entry=audio.samplerBuffers?.get(id);
          if(entry?.buffer){
            try{inlineSamples[id]=encodeWav(entry.buffer);}catch{}
          }
        }
      }
      report('请选择保存路径并开始后台渲染…',0.06,1);
      const off=bridge.onExportProgress?.((payload)=>{report(`后台导出：${payload.stage||'渲染中'}`,payload.done||0,payload.total||1);});
      let result;
      try{
        const voicebank=state.voicebank?{name:state.voicebank.name,entries:state.voicebank.entries,files:state.voicebank.files,otoText:state.voicebank.otoText,prefixMapText:state.voicebank.prefixMapText||'',bankPitch:state.voicebank.bankPitch}:null;
        result=await bridge.exportBackground({project:snapshot,options,voicebank,inlineSamples});
      }finally{off?.();}
      if(!result.ok)throw new Error(result.error);
      if(result.canceled){toast('已取消导出');return { completed: false, canceled: true };}
      const missing=[...(result.missingAudio||[]),...(result.missingLibraries||[]).map(id=>({kind:'library',id}))];
      const label='已导出 · '+baseName(result.path);
      if(missing.length)reportMissingAssets(snapshot,missing,result.path);
      else toast(label);
      return { completed: true, label, path: result.path };
    }
    report('正在渲染导出…',0.1,1);
    let vocalSegments = [];
    if(snapshot.tracks.some(track=>track.kind==='vocal')){
      if(!state.voicebank)await ensureVoicebankForProject().catch(()=>{});
      report('正在合成歌声…',0.25,1);
      vocalSegments = await buildVocalSegmentsForExport(snapshot);
    }
    if(snapshot.tracks.some(track=>track.kind==='audio'))await audio.prepareAudio(snapshot);
    if(snapshot.tracks.some(track=>track.kind==='sampler'))await audio.prepareSampler(snapshot);
    const bank=snapshot.soundfont===false?null:(state.banks?.size?state.banks:(state.sf2||await ensureSoundFont()));
    let buffer=await renderProjectBuffer(snapshot,{bank,sampleRate:options.sampleRate,channels:options.channels,vocalSegments,audioSegments:audio.audioSegments,samplerAssets:audio.samplerBuffers,onRenderProgress:(done,total)=>report('正在分段渲染…',0.3+0.55*(done/Math.max(1,total)),1),shouldCancel:()=>state.exportCanceled});
    if(options.endBar>options.startBar){
      const secondsPerBar=240/snapshot.bpm;
      const tailSec=options.tailMode==='cut'?0:0.8;
      buffer=sliceBuffer(buffer,options.startBar*secondsPerBar,options.endBar*secondsPerBar+tailSec);
    }else if(options.tailMode==='cut'){
      buffer=sliceBuffer(buffer,0,snapshot.bars*240/snapshot.bpm);
    }
    if(options.normalize)normalizeBuffer(buffer,-1);
    if(options.truePeak)limitTruePeak(buffer,-1);
    if(state.exportCanceled)throw new Error('已取消导出。');
    report('正在编码音频…',0.92,1);
    const encoded=encodeExport(buffer,{format:options.format,bitDepth:options.bitDepth,dither:options.dither});
    if (foreground && bridge) {
      const result = await bridge.exportFile({ type: options.format, name: snapshot.name, bytes: encoded.bytes });
      if (!result.ok) throw new Error(result.error);
      if (result.canceled) return { completed: false, canceled: true };
      const label = '已导出 · ' + baseName(result.path);
      toast(label);
      return { completed: true, label, path: result.path };
    } else {
      const fname = snapshot.name + '.' + encoded.ext;
      download(new Blob([encoded.bytes], { type: encoded.mime }), fname);
      return { completed: true, label: '已下载 · ' + fname };
    }
  }catch(error){if(!/已取消/.test(error.message||''))errorMessage(error);return { completed: false, error };}
  finally{state.busy=false;clearProgress();}
}
async function doExportStems({ onProgress = null } = {}){
  if(state.busy)return { completed: false, canceled: true };
  state.busy=true;state.exportCanceled=false;$('export-pop')?.classList.add('hidden');
  const report=(stage,done,total)=>{setProgress(stage,done,total,true);onProgress?.(stage,done,total);};
  report('正在渲染分轨…',0,project.tracks.length+1);
  try{
    const snapshot=clone(project);
    const bank=project.soundfont===false?null:(state.banks?.size?state.banks:(state.sf2||await ensureSoundFont()));
    let vocalSegments = [];
    if(snapshot.tracks.some(track=>track.kind==='vocal')){
      if(!state.voicebank)await ensureVoicebankForProject().catch(()=>{});
      report('正在合成歌声…',0.2,project.tracks.length+1);
      vocalSegments = await buildVocalSegmentsForExport(snapshot, { skipMuted: false });
    }
    if(snapshot.tracks.some(track=>track.kind==='audio'))await audio.prepareAudio(snapshot);
    if(snapshot.tracks.some(track=>track.kind==='sampler'))await audio.prepareSampler(snapshot);
    const progressHook=(done,total)=>{report(`正在渲染分轨 ${done}/${total}`,done,total);};
    progressHook.canceled=()=>state.exportCanceled;
    const stems=await renderStems(snapshot,{bank,vocalSegments,audioSegments:audio.audioSegments,samplerAssets:audio.samplerBuffers,onProgress:progressHook});
    if(bridge){
      const result=await bridge.exportStems({name:project.name,stems:stems.map(stem=>({name:stem.name,bytes:stem.bytes}))});
      if(!result.ok)throw new Error(result.error);
      if(result.canceled)return { completed: false, canceled: true };
      const label='分轨已导出 · '+baseName(result.dir);
      toast(label);
      return { completed: true, label };
    }else{for(const stem of stems)download(new Blob([stem.bytes],{type:'audio/wav'}),`${project.name} - ${stem.name}.wav`);toast('分轨已下载');return { completed: true, label: '分轨已下载' };}
  }catch(error){errorMessage(error);return { completed: false, error };}finally{state.busy=false;clearProgress();}
}
const CORE_PRESETS = [
  [0,0,'Grand Piano'],[0,4,'Tine Electric Piano'],[0,16,'Drawbar Organ'],[0,19,'Church Organ'],
  [0,24,'Nylon String Guitar'],[0,25,'Steel String Guitar'],[0,27,'Clean Guitar'],[0,30,'Distortion Guitar'],
  [0,33,'Fingered Bass'],[0,38,'Synth Bass 1'],[0,40,'Violin'],[0,48,'Strings Fast'],[0,56,'Trumpet'],
  [0,61,'Brass Section'],[0,65,'Alto Sax'],[0,73,'Flute'],[0,80,'Square Lead'],[0,81,'Saw Lead'],
  [0,89,'Warm Pad'],[0,90,'Polysynth'],[128,0,'Standard']
].map(([bank,program,name])=>({bank,program,name,libraryId:'core'}));

function availablePresets(){
  // 内置库 + 用户导入的 SF2：先核心，再用户库，保证同名时优先内置
  const fromBanks=[];
  if(state.banks instanceof Map){
    for(const [libraryId,bank] of state.banks){
      for(const preset of bank?.font?.presets||[])fromBanks.push({bank:preset.bank,program:preset.program,name:preset.name,libraryId});
    }
  }
  return fromBanks.length?fromBanks:CORE_PRESETS;
}

/** 导入后：按 GM program 把每个声部指到现有音源上，并给出分配摘要。 */
function autoAssignInstruments(project){
  const report=assignPresets(project.tracks,availablePresets());
  for(const item of report){
    const track=project.tracks.find(t=>t.name===item.track);
    if(track&&(!track.name||/^声部 \d+$/.test(track.name)))track.name=presetLabel(item.preset);
  }
  return report;
}

function instrumentSummary(report){
  const byPreset=new Map();
  for(const item of report){
    const key=item.preset;
    byPreset.set(key,(byPreset.get(key)||0)+1);
  }
  return [...byPreset].map(([name,count])=>count>1?presetLabel(name)+'×'+count:presetLabel(name)).join(' · ');
}
async function handleDroppedFile(file){
  const name=file?.name||'';
  const lower=name.toLowerCase();
  const droppedPath=bridge?.getPathForFile?.(file)||'';
  try{
    if(lower.endsWith('.mid')||lower.endsWith('.midi')){
      if(!await confirmReplace())return;
      const bytes=new Uint8Array(await file.arrayBuffer());
      const data=importMidi(bytes,name);
      const report=autoAssignInstruments(data);
      try{await bridge?.resetPath();}catch{}
      await replaceProject(data,'已拖入 MIDI · '+name+' · '+instrumentSummary(report));
      toast('已识别 '+report.length+' 个声部：'+instrumentSummary(report));
      return true;
    }
    if(isProjectPath(lower)){
      if(!await confirmReplace())return false;
      // 桌面版优先走主进程打开，这样保留工程路径，保存时原位写回而不是另存为新文件。
      if(droppedPath&&bridge?.openPath)return doOpenPath(droppedPath);
      const project=validateProject(JSON.parse(await file.text()));
      try{await bridge?.resetPath();}catch{}
      await replaceProject(project,'已拖入工程 · '+name);
      return true;
    }
    toast('这个文件暂时不能拖进来：'+name,'error');
  }catch(error){errorMessage(error);}
  return false;
}
function installDropTarget(){
  const hint=document.getElementById('drop-hint');
  let depth=0;
  const hasFiles=event=>Array.from(event.dataTransfer?.types||[]).includes('Files');
  window.addEventListener('dragenter',event=>{if(!hasFiles(event))return;event.preventDefault();depth+=1;if(hint)hint.hidden=false;});
  window.addEventListener('dragover',event=>{if(!hasFiles(event))return;event.preventDefault();event.dataTransfer.dropEffect='copy';});
  window.addEventListener('dragleave',event=>{if(!hasFiles(event))return;depth=Math.max(0,depth-1);if(!depth&&hint)hint.hidden=true;});
  window.addEventListener('drop',event=>{
    if(!event.dataTransfer?.files?.length)return;
    event.preventDefault();depth=0;if(hint)hint.hidden=true;
    handleDroppedFile(event.dataTransfer.files[0]);
  });
}
installDropTarget();
async function doImportMidi(){if(!await confirmReplace())return;try{const result=bridge?await bridge.readMidi():await chooseBrowserFile('.mid,.midi');if(!result.ok)throw new Error(result.error);if(result.canceled)return;const data=importMidi(new Uint8Array(result.bytes),result.name);
    const report=autoAssignInstruments(data);
    await bridge?.resetPath();await replaceProject(data,'已导入 MIDI · '+result.name+' · '+instrumentSummary(report));state.dirty=true;bridge?.dirty(true);render();scheduleRecovery();}catch(error){errorMessage(error);}}
function download(blob,name){const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function buildVocalSegmentsForExport(snapshot, { skipMuted = true } = {}){
  const info=await audio.prepareVocals(snapshot, { skipMuted });
  if(!audio.vocalSegments.length&&info.details?.length&&snapshot.tracks.every(track=>track.kind==='vocal'&&track.vocal?.engine==='diffsinger')){
    throw new Error(info.details[0].reason);
  }
  return audio.vocalSegments;
}

async function doExport(type) {
  if (state.busy) return;
  $('export-pop')?.classList.add('hidden');
  if (type === 'wav') {
    // 走后台渲染（独立隐藏窗口 + 分块写盘）：整首离线渲染要好几分钟，前台渲染期间界面只能干等，
    // 后台这条路有进度、能取消、还有看门狗，和导出对话框里点「导出」是同一条。
    return runExport({ format: 'wav', sampleRate: 44100, channels: 2, bitDepth: 16 });
  }
  state.busy = true;
  toast('正在导出 MIDI…');
  try {
    const snapshot = clone(project);
    const bytes = exportMidi(snapshot);
    if (bridge) {
      const result = await bridge.exportFile({ type, name: snapshot.name, bytes });
      if (!result.ok) throw new Error(result.error);
      if (result.canceled) return { completed: false, canceled: true };
      const label = '已导出 MIDI · ' + baseName(result.path);
      toast(label);
      return { completed: true, label };
    } else {
      download(new Blob([bytes], { type: 'audio/midi' }), snapshot.name + '.mid');
      toast('已导出 MIDI');
      return { completed: true, label: '已下载 · ' + snapshot.name + '.mid' };
    }
  } catch (error) {
    errorMessage(error);
  } finally {
    state.busy = false;
  }
}

async function transcribeAudio(bytes,name,sourceAudio=null){
  if(state.busy)throw new Error('正在处理上一段音频，请稍候。');state.busy=true;audio.stop();toast('正在提取单声部旋律…');let worker;
  try{const ctx=await audio.ensure();const data=bytes instanceof ArrayBuffer?bytes:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);const decoded=await ctx.decodeAudioData(data);if(decoded.duration>60)throw new Error('首版转写支持 60 秒以内的单声部旋律。');const offline=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000),src=offline.createBufferSource();src.buffer=decoded;src.connect(offline.destination);src.start();const mono=await offline.startRendering();const samples=mono.getChannelData(0).slice();worker=new Worker(new URL('build/pitch-worker.js',document.baseURI));
    const result=await new Promise((resolve,reject)=>{worker.onmessage=e=>{if(e.data.error)reject(new Error(e.data.error));if(e.data.result)resolve(e.data.result);};worker.onerror=e=>reject(new Error(e.message||'旋律转写失败。'));worker.postMessage({samples:samples.buffer,sampleRate:16000},[samples.buffer]);});
    if(!result.notes.length)throw new Error('没有识别到稳定的单声部音高。可以试试更安静、清晰的哼唱。');
    const length=Math.min(512,Math.max(4,Math.ceil(result.duration*project.bpm/60/4)*4));const notes=result.notes.map(n=>({pitch:n.pitch,start:snap(n.startSeconds*project.bpm/60,state.grid||.125),duration:Math.max(state.grid||.125,snap(n.durationSeconds*project.bpm/60,state.grid||.125)),velocity:n.velocity})).filter(n=>n.start<length).map(n=>({...n,duration:Math.min(n.duration,length-n.start)}));
    // 有预录声部就录进它们（同一次哼唱，所有预录声部同步开始）；没有就按老规矩新建一条。
    const targets=[...state.armed].map(id=>project.tracks.find(t=>t.id===id)).filter(Boolean);
    mutate('导入哼唱旋律',()=>{
      if(targets.length){
        project.bars=Math.max(project.bars,length/4);
        for(const track of targets){
          const pattern=track.patterns[0];
          if(!pattern)continue;
          pattern.notes=notes.map(note=>({...note,id:uid(),...(track.kind==='vocal'?{lyric:note.lyric||'あ'}:{})}));
          pattern.length=Math.max(pattern.length,length);
          if(track.clips[0])track.clips[0].length=Math.max(track.clips[0].length,length);
          track.locked=true;
          if(sourceAudio)track.sourceAudio=sourceAudio;
        }
        chooseClip(targets[0].id,targets[0].clips[0]?.id||null);
      }else{
        if(project.tracks.length>=64)throw new Error('声部数量已达上限。');
        project.bars=Math.max(project.bars,length/4);
        const track=createTrack('哼唱 · '+name.replace(/\.[^.]+$/,''),'keys',length,notes);
        track.locked=true;if(sourceAudio)track.sourceAudio=sourceAudio;
        project.tracks.push(track);chooseClip(track.id,track.clips[0].id);
      }
    });
    toast(targets.length?`已写入 ${targets.length} 条预录声部 · ${notes.length} 个音符`:`已提取 ${notes.length} 个音符 · 请在钢琴窗确认音高与节奏`);
  }finally{worker?.terminate();state.busy=false;}
}
async function doImportAudio(){try{const result=bridge?await bridge.readAudio():await chooseBrowserFile('audio/*');if(!result.ok)throw new Error(result.error);if(result.canceled)return;let sourceAudio=null;if(bridge){const stored=await bridge.storeRecording({bytes:new Uint8Array(result.bytes),name:result.name,type:'original'});if(!stored.ok)throw new Error(stored.error);sourceAudio={name:result.name,path:stored.path};}await transcribeAudio(new Uint8Array(result.bytes),result.name,sourceAudio);}catch(error){errorMessage(error);}}
function recordingBanner(){return `<div class="recording-banner"><i></i><span>正在录制哼唱</span><span class="mono" id="record-time">00:00</span><button type="button" id="finish-recording">完成并提取旋律</button><button type="button" class="rec-cancel-btn" id="cancel-recording" title="取消本次录制（Esc）">取消</button></div>`;}
function cancelRecording(){
  if(state.recording){recordCanceled=true;try{recorder?.stop();}catch{state.recording=false;render();}return true;}
  if(state.recCountInText){recCountInAbort=true;state.recCountInText='';render();toast('已取消录音预备拍');return true;}
  if(state.recordingAudio){audioRecordCanceled=true;try{audioRecorder?.stop();}catch{state.recordingAudio=false;render();}return true;}
  return false;
}
async function toggleRecording(){
  if(state.recording){recordCanceled=false;recorder?.stop();return;}
  if(state.recordingAudio||state.recCountInText){toggleRecordAudio();return;}
  if(state.busy||recordingInputPending)return;
  try{audio.stop();recordStream=await openRecordingStream();const chunks=[];recordCanceled=false;recorder=new MediaRecorder(recordStream);recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=async()=>{clearInterval(recordTimer);recordStream.getTracks().forEach(t=>t.stop());const wasCanceled=recordCanceled;recordCanceled=false;state.recording=false;render();if(wasCanceled){toast('已取消哼唱录制');return;}try{const bytes=new Uint8Array(await new Blob(chunks,{type:recorder.mimeType}).arrayBuffer());let sourceAudio=null;const name='哼唱 '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});if(bridge){const stored=await bridge.storeRecording({bytes,name:name+'.webm',type:'webm'});if(!stored.ok)throw new Error(stored.error);sourceAudio={name,path:stored.path};}await transcribeAudio(bytes,name,sourceAudio);}catch(error){errorMessage(error);}};
    recorder.start(200);state.recording=true;state.recordStarted=Date.now();render();watchRecordingInput(recordStream).catch(()=>{});recordTimer=setInterval(()=>{const seconds=Math.floor((Date.now()-state.recordStarted)/1000);if($('record-time'))$('record-time').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');if(seconds>=30&&recorder.state==='recording')recorder.stop();},250);
  }catch(error){recordStream?.getTracks().forEach(t=>t.stop());state.recording=false;render();reportRecordingError(error);}
}

function cycleGrid(direction=1){
  state.grid=nextGrid(state.grid,direction);
  render();
  toast(`网格吸附 ${gridLabel(state.grid)}${state.grid?'（'+(1/state.grid)+' 份/拍）':'（不吸附）'}`);
}

async function command(name){
  if($('welcome').open){
    const startupAction={open:'welcome-open',new:'welcome-new',demo:'welcome-demo',demo2:'welcome-demo-cn'}[name];
    if(startupAction){$(startupAction).click();return;}
    if(name!=='settings'&&name!=='help')return;
  }
  const textInput=/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)&&!['range','number'].includes(document.activeElement?.type);
  if(name==='save'||name==='save-as')return saveProject(name==='save-as');
  if(name==='save-close'){if(await saveProject())bridge?.finishClose();else bridge?.cancelClose();return;}
  if(name==='new')return doNew();if(name==='demo')return doNew(true);if(name==='demo2')return doNew('cn');if(name==='open')return doOpen();
  if(name==='undo'){if(textInput)document.execCommand('undo');else undo();return;}if(name==='redo'){if(textInput)document.execCommand('redo');else redo();return;}
  if(name==='select-all'){if(textInput)document.activeElement.select();else{state.notes=new Set(currentPattern().notes.map(n=>n.id));state.lastSurface='piano';render();}return;}
  if(name==='settings')return showSettings();if(name==='help')return showHelp();if(name==='ai'){state.aiOpen=!state.aiOpen;render();return;}
  if(name==='import-midi')return doImportMidi();if(name==='import-audio')return doImportAudio();if(name==='export-dialog')return openExportDialog().catch(errorMessage);if(name==='export-stems')return doExportStems();if(name==='export-midi')return doExport('mid');if(name==='export-wav')return openExportDialog('wav').catch(errorMessage);if(name==='export-bundle')return doExportBundle();if(name==='check-update')return checkForUpdates({silent:false});
}
// —— 触控板定位 + 键盘执行 ——
// 单独按 Command（不搭配其它键）在指针所在格落笔；Delete 删除指针下的音符。
// 输入框、弹窗、输入法组字、应用失焦时一律不响应，避免误写误删。
function keyboardEditBlocked(event){
  if($('modal')?.open||$('welcome').open)return true;
  if(event?.isComposing||event?.keyCode===229)return true;
  const tag=document.activeElement?.tagName;
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(tag))return true;
  if(document.activeElement?.isContentEditable)return true;
  if(document.activeElement?.closest?.('[role="slider"]'))return true;
  if(!state.hover)return true;
  const track=currentTrack();
  return !track||track.kind==='audio';
}
function pianoCellAt(beat,pitch){
  const step=state.grid||.25;
  const pattern=currentPattern();
  const start=state.grid
    ? clamp(Math.floor(beat/step)*step,0,Math.max(0,pattern.length-step))
    : clamp(beat,0,Math.max(0,pattern.length-.0625));
  return {start,pitch:clamp(pitch,0,127),duration:Math.min(step,pattern.length-start)};
}
function zenBar(){
  return `<div class="zen-bar" role="toolbar" aria-label="禅定快捷操作">${ZEN_SLOTS.map(slot=>{
    const action=state.zenKeymap[slot]||'none';
    const active=action!=='none';
    return `<button class="zen-key ${active?'':'idle'}" data-zen-slot="${slot}" title="${actionLabel(action)} · ${slotLabel(slot)}" aria-label="${actionLabel(action)}"><kbd>${slotLabel(slot)}</kbd><i>${icon(actionIcon(action))}</i><span>${actionLabel(action)}</span></button>`;
  }).join('')}<button class="zen-key zen-config" id="zen-config" title="自定义快捷键" aria-label="自定义快捷键">${icon('settings')}</button></div>`;
}
function openZenKeys(){
  const rows=ZEN_SLOTS.map(slot=>{
    const action=state.zenKeymap[slot]||'none';
    return `<label class="zen-row"><kbd>${slotLabel(slot)}</kbd><select data-zen-assign="${slot}" aria-label="${slotLabel(slot)} 的动作">${ZEN_ACTIONS.map(item=>`<option value="${item.id}" ${item.id===action?'selected':''}>${item.label}</option>`).join('')}</select></label>`;
  }).join('');
  const dialog=openModal('禅定快捷键',`<div class="zen-editor">${rows}</div>`,'<button id="zen-reset">恢复默认</button><button class="primary" id="zen-save">保存</button>');
  $('zen-save').onclick=()=>{
    const next={...state.zenKeymap};
    dialog.querySelectorAll('[data-zen-assign]').forEach(select=>{next[select.dataset.zenAssign]=select.value;});
    state.zenKeymap=saveZenKeymap(next);
    dialog.close();render();
  };
  $('zen-reset').onclick=()=>{
    state.zenKeymap=saveZenKeymap({...DEFAULT_ZEN_KEYMAP});
    dialog.close();render();
  };
}
function zenTargetNotes(){
  const pattern=currentPattern();
  const selected=pattern.notes.filter(note=>state.notes.has(note.id));
  if(selected.length)return selected;
  if(!state.hover)return [];
  return pattern.notes.filter(note=>note.pitch===state.hover.pitch&&state.hover.beat>=note.start-.001&&state.hover.beat<note.start+note.duration-1e-6);
}
function runZenAction(action){
  const pattern=currentPattern();
  switch(action){
    case 'write':{ if(!writeNoteAtPointer())toast('把指针移到钢琴窗上再落笔'); return; }
    case 'delete':{ if(deleteNoteAtPointer())return; deleteSelected(); return; }
    case 'longer':{ const notes=zenTargetNotes(); if(!notes.length)return; mutate('延长时值',()=>{notes.forEach(note=>{note.duration=Math.min(pattern.length-note.start,note.duration*2);});}); return; }
    case 'shorter':{ const notes=zenTargetNotes(); if(!notes.length)return; mutate('缩短时值',()=>{notes.forEach(note=>{note.duration=Math.max(.0625,note.duration/2);});}); return; }
    case 'octave-up': case 'octave-down':{ const notes=zenTargetNotes(); if(!notes.length)return; const delta=action==='octave-up'?12:-12; mutate(action==='octave-up'?'升高八度':'降低八度',()=>{notes.forEach(note=>{note.pitch=clamp(note.pitch+delta,0,127);});}); return; }
    case 'duplicate':{ const notes=zenTargetNotes(); if(!notes.length)return; const beat=1; mutate('复制到下一拍',()=>{const copies=notes.map(note=>({...note,id:uid(),start:clamp(note.start+beat,0,pattern.length-.0625)}));pattern.notes.push(...copies);state.notes=new Set(copies.map(note=>note.id));}); return; }
    case 'quantize':{ const notes=zenTargetNotes(); const list=notes.length?notes:pattern.notes; if(!list.length)return; mutate('量化音符',()=>{list.forEach(note=>{note.start=clamp(snap(note.start,state.grid||.25),0,pattern.length-.0625);note.duration=Math.max(.0625,snap(note.duration,state.grid||.25));});}); return; }
    case 'velocity-up': case 'velocity-down':{ const notes=zenTargetNotes(); if(!notes.length)return; const delta=action==='velocity-up'?.08:-.08; mutate(action==='velocity-up'?'力度增加':'力度减少',()=>{notes.forEach(note=>{note.velocity=clamp(note.velocity+delta,.05,1);});}); return; }
    default: return;
  }
}
function writeNoteAtPointer(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const cell=pianoCellAt(state.hover.beat,state.hover.pitch);
  if(cell.duration<=0)return false;
  const existing=pattern.notes.find(note=>note.pitch===cell.pitch&&cell.start>=note.start-.001&&cell.start<note.start+note.duration-.001);
  if(existing){state.notes=new Set([existing.id]);refreshNotes();if(currentTrack().kind==='vocal')audio.preview(existing,currentTrack()).catch(errorMessage);return false;}
  const pitch=state.scaleSnap?nearestScalePitch(cell.pitch,project.root,project.scale):cell.pitch;
  const note=editablePianoNote({start:cell.start,pitch,duration:cell.duration,velocity:.72});
  mutate('键盘落笔',()=>{pattern.notes.push(note);});
  state.notes=new Set([note.id]);
  audio.preview(note,currentTrack()).catch(()=>{});
  refreshNotes();
  return true;
}
function startMouselessWrite(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const cell=pianoCellAt(state.hover.beat,state.hover.pitch);
  if(cell.duration<=0)return false;
  const existing=pattern.notes.find(note=>note.pitch===cell.pitch&&cell.start>=note.start-.001&&cell.start<note.start+note.duration-.001);
  if(existing){
    state.notes=new Set([existing.id]);
    refreshNotes();
    audio.preview(existing,currentTrack()).catch(()=>{});
    return false;
  }
  const before=clone(project);
  const pitch=state.scaleSnap?nearestScalePitch(cell.pitch,project.root,project.scale):cell.pitch;
  const note=editablePianoNote({start:cell.start,pitch,duration:cell.duration,velocity:.76});
  pattern.notes.push(note);
  state.notes=new Set([note.id]);
  state.mouselessHold.qNote=note;
  state.mouselessHold.qBefore=before;
  // 零延迟立即发声与局部重绘，不触发整页 render()
  audio.preview(note,currentTrack()).catch(()=>{});
  refreshNotes();
  return true;
}
function finishMouselessWrite(){
  const before=state.mouselessHold.qBefore;
  state.mouselessHold.q=false;
  state.mouselessHold.qNote=null;
  state.mouselessHold.qBefore=null;
  if(before){
    try{selectedIdsValid();markChanged(before,'键盘写入音符');}catch(e){project=before;render();errorMessage(e);}
  }
}
function deleteNoteAtPointerFast(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const b=state.hover.beat;
  const target=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
  if(!target)return false;
  if(!state.mouselessHold.wBefore)state.mouselessHold.wBefore=clone(project);
  pattern.notes=pattern.notes.filter(note=>note.id!==target.id);
  state.notes.delete(target.id);
  state.mouselessHold.wDeleted=true;
  refreshNotes();
  return true;
}
function updateScissorsLine(beat){
  const line=$('scissors-line');
  if(!line)return;
  if(beat==null){line.classList.add('hidden');$('note-grid')?.classList.remove('scissors-active');return;}
  const step=state.grid||.25;
  const cut=state.grid?snap(beat,step):beat;
  line.style.left=(cut*state.beatWidth)+'px';
  line.classList.remove('hidden');
  $('note-grid')?.classList.add('scissors-active');
}
function finishMouselessErase(){
  const before=state.mouselessHold.wBefore,deleted=state.mouselessHold.wDeleted;
  state.mouselessHold.w=false;
  state.mouselessHold.wBefore=null;
  state.mouselessHold.wDeleted=false;
  if(before&&deleted){
    try{selectedIdsValid();markChanged(before,'键盘擦除音符');}catch(e){project=before;render();errorMessage(e);}
  }
}
function splitNoteAtPointerFast(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const step=state.grid||.25;
  const b=state.hover.beat;
  const hovered=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
  if(!hovered||state.mouselessHold.eCutIds.has(hovered.id))return false;
  let cut=state.grid?snap(b,step):b;
  if(cut<=hovered.start+0.02||cut>=hovered.start+hovered.duration-0.02)cut=hovered.start+hovered.duration/2;
  if(cut<=hovered.start+0.015||cut>=hovered.start+hovered.duration-0.015)return false;
  if(!state.mouselessHold.eBefore)state.mouselessHold.eBefore=clone(project);
  const rightDur=hovered.start+hovered.duration-cut;
  hovered.duration=cut-hovered.start;
  const right={...hovered,id:uid(),start:cut,duration:rightDur};
  pattern.notes.push(right);
  state.mouselessHold.eCutIds.add(hovered.id);
  state.mouselessHold.eCutIds.add(right.id);
  state.notes=new Set([right.id]);
  refreshNotes();
  return true;
}
function finishMouselessSplit(){
  updateScissorsLine(null);
  const before=state.mouselessHold.eBefore,hadCut=state.mouselessHold.eCutIds.size>0;
  state.mouselessHold.e=false;
  state.mouselessHold.eBefore=null;
  state.mouselessHold.eCutIds.clear();
  if(before&&hadCut){
    try{selectedIdsValid();markChanged(before,'键盘裁剪音符');}catch(e){project=before;render();errorMessage(e);}
  }
}
function sweepSelectNoteAtPointer(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const b=state.hover.beat;
  const target=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
  if(!target||state.notes.has(target.id))return false;
  state.notes.add(target.id);
  audio.preview(target,currentTrack()).catch(()=>{});
  refreshNotes();
  return true;
}
function fastMutateNotes(label,fn){
  if(!state.mouselessHold.editBefore){
    state.mouselessHold.editBefore=clone(project);
    state.mouselessHold.editLabel=label;
  }
  fn();
  refreshNotes();
  clearTimeout(state.mouselessHold.editTimer);
  state.mouselessHold.editTimer=setTimeout(flushFastNoteEdit,320);
}
function flushFastNoteEdit(){
  clearTimeout(state.mouselessHold.editTimer);
  state.mouselessHold.editTimer=0;
  const before=state.mouselessHold.editBefore,label=state.mouselessHold.editLabel||'键盘编辑音符';
  state.mouselessHold.editBefore=null;
  state.mouselessHold.editLabel='';
  if(before){
    try{selectedIdsValid();markChanged(before,label);}catch(e){project=before;render();errorMessage(e);}
  }
}
function deleteNoteAtPointer(){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const b=state.hover.beat;
  const target=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
  if(!target)return false;
  mutate('删除指针下音符',()=>{pattern.notes=pattern.notes.filter(note=>note.id!==target.id);});
  return true;
}
function splitNoteAtPointer(){
  const pattern=currentPattern();
  const step=state.grid||.25;
  if(state.hover){
    const b=state.hover.beat;
    const hovered=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
    if(hovered){
      let cut=state.grid?snap(b,step):b;
      if(cut<=hovered.start+0.02||cut>=hovered.start+hovered.duration-0.02)cut=hovered.start+hovered.duration/2;
      if(cut<=hovered.start+0.015||cut>=hovered.start+hovered.duration-0.015){toast('该音符过短，无法继续裁剪');return true;}
      mutate('小剪刀裁剪音符',()=>{
        const rightDur=hovered.start+hovered.duration-cut;
        hovered.duration=cut-hovered.start;
        const right={...hovered,id:uid(),start:cut,duration:rightDur};
        pattern.notes.push(right);
        state.notes=new Set([right.id]);
      });
      toast('已裁剪音符');
      return true;
    }
    const selected=pattern.notes.filter(n=>state.notes.has(n.id));
    const cut=state.grid?snap(b,step):b;
    const crossing=selected.filter(n=>cut>n.start+0.02&&cut<n.start+n.duration-0.02);
    if(crossing.length){
      mutate('小剪刀批量裁剪音符',()=>{
        const created=[];
        for(const n of crossing){
          const rightDur=n.start+n.duration-cut;
          n.duration=cut-n.start;
          const right={...n,id:uid(),start:cut,duration:rightDur};
          pattern.notes.push(right);
          created.push(right.id);
        }
        state.notes=new Set(created);
      });
      toast(`已裁剪 ${crossing.length} 个音符`);
      return true;
    }
  }
  const selected=pattern.notes.filter(n=>state.notes.has(n.id));
  if(selected.length){
    mutate('对半裁剪选中音符',()=>{
      const created=[];
      for(const n of selected){
        if(n.duration<0.0625)continue;
        const half=n.duration/2;
        n.duration=half;
        const right={...n,id:uid(),start:n.start+half,duration:half};
        pattern.notes.push(right);
        created.push(right.id);
      }
      if(created.length)state.notes=new Set(created);
    });
    toast(`已对半裁剪 ${selected.length} 个音符`);
    return true;
  }
  $('scissors')?.click();
  return true;
}
function selectNoteAtPointer(toggle=false){
  if(!state.hover)return false;
  const pattern=currentPattern();
  const b=state.hover.beat;
  const target=pattern.notes.find(note=>note.pitch===state.hover.pitch&&b>=note.start-.001&&b<note.start+note.duration-1e-6);
  if(!target)return false;
  if(toggle){
    if(state.notes.has(target.id))state.notes.delete(target.id);
    else state.notes.add(target.id);
  }else{
    state.notes=new Set([target.id]);
  }
  audio.preview(target,currentTrack()).catch(()=>{});
  refreshNotes();
  return true;
}
function stepTrackSelection(delta){
  if(!project.tracks.length)return;
  const idx=project.tracks.findIndex(t=>t.id===state.trackId);
  const next=project.tracks[(idx+delta+project.tracks.length)%project.tracks.length];
  if(next){chooseClip(next.id,next.clips[0]?.id);render();toast(`已切换音轨：${next.name}`);}
}
const standaloneModifier=isMac?'Meta':'Control';
document.addEventListener('keydown',event=>{
  if(event.key===standaloneModifier&&!event.repeat){
    // Windows 的 AltGr 会同时报 Control+Alt，不能当成独立修饰键。
    state.metaGuard=event.altKey?{down:false,used:true}:{down:true,used:false};
    return;
  }
  if(state.metaGuard.down&&event.key!==standaloneModifier)state.metaGuard.used=true;
  if(event.key==='Delete'||event.key==='Backspace'){
    if(!keyboardEditBlocked(event)&&state.hover&&deleteNoteAtPointer()){event.preventDefault();return;}
  }
  if(event.key==='Escape'&&!event.defaultPrevented&&state.singerOpen){state.singerOpen=false;render();return;}
  if($('modal').open||$('welcome').open)return;
  const field=/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if(state.zen&&!field){const slot=zenSlotFor(event);if(slot){const action=state.zenKeymap[slot];if(action&&action!=='none'){event.preventDefault();runZenAction(action);return;}}}
  if(event.key==='Escape'){
    if(event.defaultPrevented)return;
    if(activeLoopDragCancel){event.preventDefault();activeLoopDragCancel();return;}
    if(gesture){event.preventDefault();gesture.cancel();return;}
    if(cancelRecording()){event.preventDefault();return;}
    if(closeAllPopovers()){event.preventDefault();return;}
    if(state.singerOpen){event.preventDefault();state.singerOpen=false;render();return;}
    if(state.expandedPanel){event.preventDefault();togglePanelExpanded(state.expandedPanel);return;}
    if(state.notes.size){state.notes.clear();refreshNotes();}
    return;
  }
  if((event.metaKey||event.ctrlKey)&&!bridge){const key=event.key.toLowerCase();const action={s:event.shiftKey?'save-as':'save',o:'open',n:'new',z:event.shiftKey?'redo':'undo',a:'select-all',',':'settings','/':'help'}[key];if(action){event.preventDefault();command(action);return;}}
  if(field||document.activeElement?.closest?.('[role="slider"]'))return;
  if((event.metaKey||event.ctrlKey)&&!event.altKey&&!event.shiftKey){
    if(event.key==='='||event.key==='+'){event.preventDefault();scheduleZoom(state.beatWidth*1.18,viewportCenterBeat());return;}
    if(event.key==='-'||event.key==='_'){event.preventDefault();scheduleZoom(state.beatWidth/1.18,viewportCenterBeat());return;}
    if(event.key==='0'){event.preventDefault();fitPianoZoom();return;}
  }
  if(event.code==='Space'){event.preventDefault();togglePlay();}
  if((event.key==='t'||event.key==='T')&&!event.metaKey&&!event.ctrlKey&&!event.altKey){event.preventDefault();doTapTempo();return;}
  // G / ⇧G：快速调网格吸附（1/4 → 1/8 → 1/16 → 1/32 → 自由 循环）
  if((event.key==='g'||event.key==='G')&&!event.metaKey&&!event.ctrlKey&&!event.altKey){event.preventDefault();cycleGrid(event.shiftKey?-1:1);return;}
  // 无鼠标左手快捷操作（不按修饰键，不与输入框冲突）
  if(!event.metaKey&&!event.ctrlKey&&!event.altKey){
    const k=event.key.toLowerCase();
    // Q：写入音符（0延迟，等效触控板点击；按住 Q 向右滑动自然延长时值）
    if(k==='q'){
      event.preventDefault();
      if(!event.repeat){
        state.mouselessHold.q=true;
        if(!keyboardEditBlocked()){startMouselessWrite();}
        else if(!state.hover){toast('将指针移到钢琴窗上按 Q 即可写入，按住向右滑可延长');}
      }
      return;
    }
    // W：删除（0延迟，优先删指针下音符，否则删选中音符；按住 W 划过连删）
    if(k==='w'){
      event.preventDefault();
      if(!event.repeat){
        state.mouselessHold.w=true;
        if(!keyboardEditBlocked()&&deleteNoteAtPointerFast())return;
        deleteSelected();
      }
      return;
    }
    // E：小剪刀裁剪（0延迟，显示小剪刀标线，在指针拍位裁剪音符；按住 E 划过可连续裁剪多个音符）
    if(k==='e'){
      event.preventDefault();
      if(!event.repeat){
        state.mouselessHold.e=true;
        state.mouselessHold.eCutIds.clear();
        if(state.hover)updateScissorsLine(state.hover.beat);
        if(!keyboardEditBlocked()&&splitNoteAtPointerFast())return;
        splitNoteAtPointer();
      }
      return;
    }
    // A：全选当前 Pattern 音符（Shift+A 取消全选）
    if(k==='a'&&!event.repeat){
      event.preventDefault();
      if(event.shiftKey){state.notes.clear();refreshNotes();toast('已取消全选');}
      else{state.notes=new Set(currentPattern().notes.map(n=>n.id));refreshNotes();toast(`已全选 ${state.notes.size} 个音符`);}
      return;
    }
    // R：轻选指针下音符（Shift+R 多选切换；按住 R 划过音符可连续扫选）
    if(k==='r'){
      event.preventDefault();
      if(!event.repeat){
        state.mouselessHold.r=true;
        if(!selectNoteAtPointer(event.shiftKey))toast('将指针移到音符上按 R 选中，按住 R 划过可连续多选');
      }
      return;
    }
    // D：复制选中或指针下音符到下一格/拍（0延迟）
    if(k==='d'&&!event.repeat){
      event.preventDefault();
      const notes=zenTargetNotes();
      if(!notes.length)return;
      const pattern=currentPattern();
      const span=Math.max(state.grid||.25,Math.max(...notes.map(n=>n.start+n.duration))-Math.min(...notes.map(n=>n.start)));
      fastMutateNotes('复制音符',()=>{
        const copies=notes.map(n=>({...n,id:uid(),start:clamp(n.start+span,0,pattern.length-.0625)}));
        pattern.notes.push(...copies);
        state.notes=new Set(copies.map(n=>n.id));
      });
      flushFastNoteEdit();
      return;
    }
    // Z / X：缩短 / 延长音符时值（0延迟，支持长按平滑连调；Shift 减半/翻倍）
    if(k==='z'||k==='x'){
      event.preventDefault();
      const notes=zenTargetNotes();
      if(!notes.length)return;
      const pattern=currentPattern(),step=state.grid||.25;
      fastMutateNotes(k==='x'?'延长时值':'缩短时值',()=>{
        notes.forEach(n=>{
          const nextDur=event.shiftKey?(k==='x'?n.duration*2:n.duration/2):(k==='x'?n.duration+step:n.duration-step);
          n.duration=clamp(nextDur,.0625,pattern.length-n.start);
        });
      });
      return;
    }
    // C / V：力度减小 / 增大（0延迟，支持长按平滑连调）
    if(k==='c'||k==='v'){
      event.preventDefault();
      const notes=zenTargetNotes();
      if(!notes.length)return;
      const delta=k==='v'?.06:-.06;
      fastMutateNotes(k==='v'?'力度增加':'力度减少',()=>{
        notes.forEach(n=>{n.velocity=clamp(n.velocity+delta,.05,1);});
      });
      return;
    }
    // [ / ]：切换上一条 / 下一条音轨
    if(event.key==='['||event.key===']'){
      event.preventDefault();
      stepTrackSelection(event.key===']'?1:-1);
      return;
    }
    // M / S：静音 / 独奏当前音轨
    if((k==='m'||k==='s')&&!event.repeat){
      event.preventDefault();
      const t=currentTrack();
      if(!t)return;
      mutate(k==='m'?'切换静音':'切换独奏',()=>{if(k==='m')t.mute=!t.mute;else t.solo=!t.solo;});
      return;
    }
    // 1 / 2：降低 / 升高一个八度（0延迟）
    if((event.key==='1'||event.key==='2')&&!event.repeat){
      event.preventDefault();
      const notes=zenTargetNotes();
      if(!notes.length)return;
      const delta=event.key==='2'?12:-12;
      fastMutateNotes(delta>0?'升高八度':'降低八度',()=>{
        notes.forEach(n=>{n.pitch=clamp(n.pitch+delta,0,127);});
      });
      audio.preview(notes[0],currentTrack()).catch(()=>{});
      return;
    }
  }
  if(event.key==='Backspace'||event.key==='Delete'){event.preventDefault();deleteSelected();}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)&&state.notes.size){
    event.preventDefault();
    const notes=currentPattern().notes.filter(n=>state.notes.has(n.id)),pattern=currentPattern();
    const pitchDelta=event.key==='ArrowUp'?(event.shiftKey?12:1):event.key==='ArrowDown'?(event.shiftKey?-12:-1):0;
    let timeDelta=event.key==='ArrowRight'?(state.grid||.25):event.key==='ArrowLeft'?-(state.grid||.25):0;
    timeDelta=clamp(timeDelta,Math.max(...notes.map(n=>-n.start)),Math.min(...notes.map(n=>pattern.length-n.start-n.duration)));
    fastMutateNotes('微调音符',()=>{
      for(const n of notes){n.pitch=clamp(n.pitch+pitchDelta,0,127);n.start+=timeDelta;}
    });
    if(pitchDelta&&notes[0])audio.preview(notes[0],currentTrack()).catch(()=>{});
  }
});
// Command 抬起：只有“单独按、没搭配其它键”才落笔
document.addEventListener('keyup',event=>{
  const k=String(event.key||'').toLowerCase();
  if(k==='q')finishMouselessWrite();
  if(k==='w')finishMouselessErase();
  if(k==='e')finishMouselessSplit();
  if(k==='r')state.mouselessHold.r=false;
  if(['z','x','c','v','1','2','arrowup','arrowdown','arrowleft','arrowright'].includes(k))flushFastNoteEdit();
  if(event.key!==standaloneModifier)return;
  const wasAlone=state.metaGuard.down&&!state.metaGuard.used&&!event.altKey;
  state.metaGuard={down:false,used:false};
  if(!wasAlone)return;
  if(keyboardEditBlocked(event))return;
  if(writeNoteAtPointer())toast(isMac?'已落笔 · 继续移动指针再按 ⌘':'已落笔 · 继续移动指针再按 Ctrl');
});
window.addEventListener('blur',()=>{state.metaGuard={down:false,used:false};finishMouselessWrite();finishMouselessErase();finishMouselessSplit();state.mouselessHold.r=false;flushFastNoteEdit();});
// 按住 ⌘／Ctrl 点击、框选或滚轮缩放后抬手，不应误落笔。
document.addEventListener('pointerdown',()=>{if(state.metaGuard.down)state.metaGuard.used=true;},true);
document.addEventListener('wheel',()=>{if(state.metaGuard.down)state.metaGuard.used=true;},{capture:true,passive:true});
document.addEventListener('click',event=>{
  let changed=false;
  if(state.laneOpen&&!event.target.closest('.lane-menu')&&!event.target.closest('#lane-chip')){state.laneOpen=false;changed=true;}
  if(state.scaleOpen&&!event.target.closest('.scale-menu')&&!event.target.closest('#scale-toggle')){state.scaleOpen=false;changed=true;}
  if(state.harmonyOpen&&!event.target.closest('.harmony-menu')&&!event.target.closest('#harmony-toggle')){state.harmonyOpen=false;changed=true;}
  if(state.toolsOpen&&!event.target.closest('.tools-panel')&&!event.target.closest('#tools-toggle')){state.toolsOpen=false;changed=true;}
  if(state.recPopoverOpen&&!event.target.closest('.rec-cluster')){state.recPopoverOpen=false;changed=true;}
  if(state.dancerPickerOpen&&!event.target.closest('.companion-picker')&&!event.target.closest('#dancer-roster-btn')&&!event.target.closest('#companion-actor')){state.dancerPickerOpen=false;changed=true;}
  if(!event.target.closest('.export-wrap'))$('export-pop')?.classList.add('hidden');
  if(!event.target.closest('.track-add-pop')&&!event.target.closest('#track-add'))document.querySelector('.track-add-pop')?.remove();
  if(changed)render();
});
let clipboard=null;
for(const type of ['copy','cut'])document.addEventListener(type,event=>{if(/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)||!state.notes.size)return;clipboard=clone(currentPattern().notes.filter(n=>state.notes.has(n.id)));event.clipboardData?.setData('text/plain',JSON.stringify({muselineNotes:clipboard}));event.preventDefault();if(type==='cut')deleteSelected();else toast('已复制 '+clipboard.length+' 个音符');});
document.addEventListener('paste',event=>{if(/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName))return;let notes=clipboard;try{const data=JSON.parse(event.clipboardData?.getData('text/plain')||'{}');if(Array.isArray(data.muselineNotes))notes=data.muselineNotes;}catch{}if(!notes?.length)return;event.preventDefault();mutate('粘贴音符',()=>{const p=currentPattern(),first=Math.min(...notes.map(n=>n.start)),where=snap((audio.position-(currentClip()?.start||0))%p.length,state.grid);const copied=notes.map(n=>({id:uid(),pitch:n.pitch,velocity:n.velocity,start:n.start-first+Math.max(0,where),duration:n.duration})).filter(n=>n.start>=0&&n.start<p.length).map(n=>({...n,duration:Math.min(n.duration,p.length-n.start)}));p.notes.push(...copied);state.notes=new Set(copied.map(n=>n.id));});});
window.addEventListener('beforeunload',()=>{recordStream?.getTracks().forEach(t=>t.stop());stopInputMonitor();});
bridge?.onCommand(name=>Promise.resolve(command(name)).catch(errorMessage));
installContextHelp({format:keyHints});
smoothScroll.install();
restoreArrangeHeight();
render();
// 调试/验收钩子：脚本可以量缩放与重排的耗时（不参与界面逻辑）
window.__kithara={get state(){return state;},get project(){return project;},get graph(){return audio.graph;},get audio(){return audio;},get history(){return history;},get canvasStats(){return lastCanvasStats;},get running(){return Boolean(audio.running);},get lastTouch(){return lastPianoTouch;},get viewport(){return {...pianoViewport};},relayoutPiano,renderNoteLayer,repaintArrangeCanvas,repaintPianoCanvas,noteWindow,applyBeatWidth,scheduleZoom,fitPianoZoom,followPlayhead,render,smoothScroll,
  // 验收钩子：脚本可以走真实的“打开工程”和“替换工程”路径（不改变任何界面行为）
  openProjectFile:file=>doOpenPath(file),replaceProject:(next,message)=>replaceProject(next,message),
  audioPrepareVocals:project=>audio.prepareVocals(project),vocalSegments:()=>audio.vocalSegments||[],watchRecordingInput};
if(bridge){bridge.settings().then(result=>{if(result.ok){state.connection=result;if(state.aiOpen)render();}});startupGate();setTimeout(()=>{checkForUpdates({silent:true}).catch(()=>{});},12000);}else{try{const saved=localStorage.getItem('museline-draft-v1');if(saved){project=validateProject(JSON.parse(saved));chooseClip(project.tracks[0].id,project.tracks[0].clips[0]?.id);audio.setProject(project);state.dirty=true;state.savedText='已恢复本地草稿';render();}}catch{}}
