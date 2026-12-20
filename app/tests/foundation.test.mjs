import test from 'node:test';
import assert from 'node:assert/strict';
import {demoProject, clone, uid} from '../src/model.mjs';
import {migrateV1Project,validateSession,getAssetPackagingPlan,SessionStore,RevisionConflict,tickToSeconds,secondsToTick,EngineRegistry,CapabilityUnavailable,createDefaultRegistry,JobQueue} from '../src/foundation/index.mjs';

const session = () => migrateV1Project(demoProject());
const asset = (kind='voicebank') => ({id:uid(),kind,name:'User installed bank',sha256:'a'.repeat(64),location:{type:'external',path:'/Users/example/Voicebank'},license:{identifier:'LicenseRef-UserBank',redistribution:'forbidden',sourceURL:'https://kasaneteto.jp/utau/'}});

test('v1 migration preserves linked placements, timing and untouched original', () => {
  const original=demoProject(), before=JSON.stringify(original), migrated=migrateV1Project(original);
  assert.equal(JSON.stringify(original),before);
  assert.equal(migrated.version,2);
  assert.equal(migrated.tracks[0].patterns[0].notes[1].startTick,960);
  assert.equal(migrated.tracks[0].clips[0].patternId,migrated.tracks[0].clips[1].patternId);
  assert.equal(migrated.tracks[0].clips[1].startTick,16*960);
  assert.equal(migrated.tracks[0].locked,true);
  assert.deepEqual(validateSession(JSON.parse(JSON.stringify(migrated))),migrated);
});

test('migration keeps reusable patterns longer than a short arrangement and preserves silence', () => {
  const legacy=demoProject(); legacy.bars=1;
  for(const track of legacy.tracks) {track.clips=[{...track.clips[0],length:4}];track.gain=0;}
  const migrated=migrateV1Project(legacy);
  assert.equal(migrated.timeline.lengthTicks,4*960);
  assert.equal(migrated.tracks[0].patterns[0].lengthTicks,16*960);
  assert.equal(migrated.tracks[0].mix.gainDb,-96);
});

test('tempo map converts both ways across a change without flattening musical time', () => {
  const timeline={ppq:960,tempos:[{tick:0,bpm:120},{tick:1920,bpm:60},{tick:3840,bpm:90}]};
  assert.equal(tickToSeconds(timeline,1920),1);
  assert.equal(tickToSeconds(timeline,3840),3);
  for (const tick of [0,120,1919,1920,2400,3840,16000]) assert.ok(Math.abs(secondsToTick(timeline,tickToSeconds(timeline,tick))-tick)<1e-8);
  assert.throws(()=>tickToSeconds({...timeline,tempos:[{tick:1,bpm:120}]},10));
});

test('expression, controller data and vocal lyrics survive serialization', () => {
  const p=session(), track=p.tracks[0], bank=asset(); p.assets.push(bank);
  track.kind='vocal'; track.instrumentId=null;
  track.vocal={engineId:'openutau',voicebankAssetId:bank.id,language:'ja',phonemizerId:'pending',phrases:[{id:uid(),patternId:track.patterns[0].id,renderAssetId:null,cacheKey:null}]};
  const note=track.patterns[0].notes[0]; note.lyric='あ'; note.phonemes=['a']; note.articulation='legato'; note.expression.pitchCents=[{tick:0,value:-20},{tick:200,value:0}];
  track.patterns[0].events.push({id:uid(),type:'cc',tick:0,controller:64,value:1},{id:uid(),type:'pitchBend',tick:200,value:.2},{id:uid(),type:'program',tick:0,program:1,bankMSB:0,bankLSB:0});
  assert.deepEqual(validateSession(JSON.parse(JSON.stringify(p))),p);
  const invalid=clone(p); invalid.tracks[0].patterns[0].notes[0].expression.pitchCents[1].tick=999999;
  assert.throws(()=>validateSession(invalid));
});

test('audio references and license policy distinguish own recordings from restricted banks', () => {
  const p=session(), bank=asset(), recording={...asset('audio'),name:'Own recording',location:{type:'project',path:'assets/recording.wav'},license:{identifier:'LicenseRef-OwnRecording',redistribution:'allowed',sourceURL:null}};
  p.assets.push(bank,recording);
  p.tracks.push({id:uid(),name:'Audio',kind:'audio',color:'#aabbcc',locked:false,mute:false,solo:false,instrumentId:null,mix:clone(p.tracks[1].mix),patterns:[],clips:[{id:uid(),kind:'audio',assetId:recording.id,startTick:0,lengthTicks:960,sourceOffsetSeconds:0,playbackRate:1}]});
  assert.deepEqual(getAssetPackagingPlan(p).map(a=>a.action),['reference-only','eligible-for-copy']);
  const bad=clone(p); bad.assets[1].location.path='../recording.wav'; assert.throws(()=>validateSession(bad));
  const missing=clone(p); missing.assets.pop(); assert.throws(()=>validateSession(missing));
});

test('bus sends reject direct and indirect audio feedback', () => {
  const p=session(), bus={id:uid(),name:'Reverb',gainDb:0,pan:0,outputBusId:'master',sends:[],effects:[]}; p.buses.push(bus);
  p.tracks[0].mix.sends=[{busId:bus.id,gainDb:-12,position:'post'}];
  assert.doesNotThrow(()=>validateSession(p));
  p.buses[0].sends=[{busId:bus.id,gainDb:-12,position:'post'}]; assert.throws(()=>validateSession(p),/feedback/);
  p.buses[0].sends=[]; bus.outputBusId=bus.id; assert.throws(()=>validateSession(p),/feedback/);
});

test('automation retains parameter values and rejects missing targets and invalid order', () => {
  const p=session(); p.automation.push({id:uid(),target:'track.gainDb',targetId:p.tracks[0].id,interpolation:'linear',points:[{tick:0,value:-12},{tick:960,value:-3}]});
  assert.doesNotThrow(()=>validateSession(p));
  const bad=clone(p); bad.automation[0].targetId='missing'; assert.throws(()=>validateSession(bad));
  const order=clone(p); order.automation[0].points.reverse(); assert.throws(()=>validateSession(order));
});

test('transactions are atomic, isolate snapshots and reject stale proposals after undo', () => {
  const store=new SessionStore(session()), initial=store.snapshot();
  initial.session.name='external mutation'; assert.notEqual(store.snapshot().session.name,initial.session.name);
  assert.throws(()=>store.transact({expectedRevision:0,label:'Invalid'},p=>{p.name='Should roll back';p.tracks[0].patterns[0].notes[0].pitch=999;}));
  assert.equal(store.revision,0); assert.notEqual(store.snapshot().session.name,'Should roll back');
  store.transact({expectedRevision:0,label:'Rename'},p=>{p.name='Saved take';});
  assert.equal(store.revision,1); const undo=store.undo(); assert.equal(undo.revision,2);
  assert.throws(()=>store.transact({expectedRevision:0,label:'Stale'},()=>{}),RevisionConflict);
  assert.equal(store.redo().session.name,'Saved take');
});

test('assistant cannot unlock melody or modify data outside explicit track scope', () => {
  const store=new SessionStore(session()), initial=store.snapshot(), melody=initial.session.tracks[0].id, harmony=initial.session.tracks[1].id;
  assert.throws(()=>store.transact({expectedRevision:0,label:'Unlock',origin:'assistant',scopeTrackIds:[melody]},p=>{p.tracks[0].locked=false;}),/protected/);
  assert.throws(()=>store.transact({expectedRevision:0,label:'Other track',origin:'assistant',scopeTrackIds:[harmony]},p=>{p.tracks[2].name='Changed';}),/scope/);
  assert.throws(()=>store.transact({expectedRevision:0,label:'Global',origin:'assistant',scopeTrackIds:[harmony]},p=>{p.name='Changed';}),/session-wide/);
  store.transact({expectedRevision:0,label:'Scoped edit',origin:'assistant',scopeTrackIds:[harmony]},p=>{p.tracks[1].patterns[0].notes[0].velocity=.5;});
  assert.equal(store.revision,1);
  assert.deepEqual(store.snapshot().session.tracks[0],initial.session.tracks[0]);
});

test('unimplemented sample/vocal backends cannot advertise successful rendering', () => {
  const registry=new EngineRegistry();let creations=0;
  registry.register({id:'test-engine',capabilities:['test'],create:()=>{creations++;return {realAdapter:true};}});
  assert.equal(registry.require('test-engine','test').realAdapter,true);
  registry.require('test-engine','test');assert.equal(creations,1);
  assert.throws(()=>registry.require('sfizz','sfz.render'),CapabilityUnavailable);
  assert.throws(()=>registry.require('test-engine','vocal.render'),CapabilityUnavailable);
  assert.equal(createDefaultRegistry().list().some(entry=>entry.id==='openutau'),false);
});

test('render jobs serialize work and discard a cancelled stale result', async () => {
  const queue=new JobQueue(), order=[];let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const first=queue.submit({kind:'render',revision:2,run:async({signal,progress})=>{order.push('first');progress(.4);await gate;assert.equal(signal.aborted,true);return 'must not apply';}});
  const rejected=assert.rejects(first.result,{name:'AbortError'});
  const second=queue.submit({kind:'render',revision:3,run:()=>{order.push('second');return 'new result';}});
  await Promise.resolve(); assert.deepEqual(order,['first']); assert.equal(queue.status(first.id).progress,.4);
  first.cancel(); release(); await rejected;
  assert.equal(await second.result,'new result'); assert.deepEqual(order,['first','second']);
  assert.equal(queue.status(first.id).state,'cancelled'); assert.equal(queue.status(second.id).revision,3);
});

test('queued cancellation never executes work and failures do not block the next job', async () => {
  const queue=new JobQueue();let release,executed=false;
  const gate=new Promise(resolve=>{release=resolve;});
  const first=queue.submit({kind:'render',revision:0,run:()=>gate});
  const cancelled=queue.submit({kind:'vocal',revision:0,run:()=>{executed=true;}});
  const rejected=assert.rejects(cancelled.result,{name:'AbortError'}); cancelled.cancel();
  const failure=queue.submit({kind:'analysis',revision:0,run:()=>{throw new Error('engine failed');}});
  const failed=assert.rejects(failure.result,/engine failed/);
  const last=queue.submit({kind:'analysis',revision:0,run:()=>42});
  release(); await first.result; await rejected; await failed; assert.equal(await last.result,42);
  assert.equal(executed,false); assert.equal(queue.status(failure.id).state,'failed');
  assert.equal(queue.forget(cancelled.id),true);
});
