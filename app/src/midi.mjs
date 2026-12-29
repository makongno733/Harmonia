import midiPackage from '@tonejs/midi';
import {createTrack,newProject,INSTRUMENTS,eventsForProject,clamp,programForTrack,bankForTrack,normalizeProject} from './model.mjs';
import {expandControl,expandPitchBend} from './expression.mjs';
import {instrumentForLegacy,voiceFor} from './instruments.mjs';
import {normalizeTimeSig,normalizeMeterMap,normalizeTempoMap,barStartBeat,barBeats,bpmAtBeat} from './tempo-map.mjs';
const {Midi}=midiPackage;
// @tonejs/midi 写文本事件时按单字节截断，中文轨道名会变成乱码。
// 这里在生成后重写 track name 的 payload 为 UTF-8，并修正长度。
function readVarint(bytes, offset) {
  let value = 0, count = 0, byte;
  do {
    byte = bytes[offset + count++];
    value = (value << 7) | (byte & 0x7f);
  } while (byte & 0x80 && count < 4);
  return { value, length: count };
}

function writeVarint(value) {
  const out = [value & 0x7f];
  value >>= 7;
  while (value > 0) { out.unshift((value & 0x7f) | 0x80); value >>= 7; }
  return out;
}

function writeTrackText(bytes, names, lyricsByTrack, projectName = '') {
  const encoder = new TextEncoder();
  const out = [];
  const readU32 = (offset) => ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  const headerEnd = 8 + readU32(4);
  // 文件里的轨道数可能比 tonejs 的 track 列表多（它会在前面补一条指挥轨），
  // 多出来的轨道不该占用名称，否则所有轨道名会整体错位一格；同时把指挥轨 0 的工程名也写成 UTF-8。
  const declaredTracks = (bytes[10] << 8) | bytes[11];
  const extra = Math.max(0, declaredTracks - names.length);
  for (let i = 0; i < headerEnd; i++) out.push(bytes[i]);

  let offset = headerEnd;
  let trackIndex = 0;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    const length = readU32(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(bytes.length, bodyStart + length);

    if (id !== 'MTrk') {
      for (let i = offset; i < bodyEnd; i++) out.push(bytes[i]);
      offset = bodyEnd;
      continue;
    }

    const body = [];
    let position = bodyStart;
    let running = 0, sourceTick = 0, writtenTick = 0, lyricIndex = 0;
    const lyrics = trackIndex >= extra ? (lyricsByTrack[trackIndex - extra] || []) : [];
    const trackName = trackIndex < extra ? (trackIndex === 0 ? projectName : '') : names[trackIndex - extra];
    while (position < bodyEnd) {
      const delta = readVarint(bytes, position);
      position += delta.length;
      sourceTick += delta.value;
      while (lyrics[lyricIndex]?.ticks <= sourceTick) {
        const {ticks, text} = lyrics[lyricIndex++];
        const encoded = encoder.encode(text);
        body.push(...writeVarint(ticks-writtenTick), 0xff, 0x05, ...writeVarint(encoded.length), ...encoded);
        writtenTick = ticks;
      }
      body.push(...writeVarint(sourceTick-writtenTick));
      writtenTick = sourceTick;

      let status = bytes[position];
      if (status & 0x80) {
        if (status < 0xf0) running = status;
        position++;
      } else {
        status = running;
      }
      body.push(status);

      if (status === 0xff) {
        const type = bytes[position++];
        body.push(type);
        const meta = readVarint(bytes, position);
        const metaLengthStart = position;
        position += meta.length;
        const payloadStart = position;
        position = Math.min(bodyEnd, position + meta.value);
        if (type === 0x03 && trackName) {
          const encoded = encoder.encode(trackName);
          for (const value of writeVarint(encoded.length)) body.push(value);
          for (const value of encoded) body.push(value);
        } else {
          for (let i = metaLengthStart; i < position; i++) body.push(bytes[i]);
        }
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const sysex = readVarint(bytes, position);
        for (let i = position; i < position + sysex.length; i++) body.push(bytes[i]);
        position += sysex.length;
        const end = Math.min(bodyEnd, position + sysex.value);
        for (let i = position; i < end; i++) body.push(bytes[i]);
        position = end;
        continue;
      }

      const kind = status & 0xf0;
      const dataBytes = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      const end = Math.min(bodyEnd, position + dataBytes);
      for (let i = position; i < end; i++) body.push(bytes[i]);
      position = end;
    }

    out.push(0x4d, 0x54, 0x72, 0x6b);
    const size = body.length;
    out.push((size >>> 24) & 0xff, (size >>> 16) & 0xff, (size >>> 8) & 0xff, size & 0xff);
    for (const value of body) out.push(value);
    offset = bodyEnd;
    trackIndex++;
  }
  return new Uint8Array(out);
}

export function exportMidi(project){const midi=new Midi();midi.name=project.name;const tMap=normalizeTempoMap(project.tempoMap,project.bpm);if(tMap.length<=1){midi.header.setTempo(tMap[0].bpm);}else{midi.header.tempos=[];for(let i=0;i<tMap.length;i++){const cur=tMap[i],next=tMap[i+1];midi.header.tempos.push({ticks:Math.round(cur.beat*midi.header.ppq),bpm:cur.bpm});if(next&&cur.curve==='linear'&&Math.abs(next.bpm-cur.bpm)>0.2){const step=0.5;for(let b=cur.beat+step;b<next.beat-1e-6;b+=step){midi.header.tempos.push({ticks:Math.round(b*midi.header.ppq),bpm:bpmAtBeat(project,b)});}}}midi.header.update();}const meters=normalizeMeterMap(project.meterMap,project.timeSig);midi.header.timeSignatures=meters.map(m=>({ticks:Math.round(barStartBeat(project,m.bar)*midi.header.ppq),timeSignature:[m.num,m.den],measures:m.bar}));const events=eventsForProject(project,{includeMuted:true});for(const track of project.tracks){const output=midi.addTrack();output.name=track.name;output.channel=track.instrument==='drums'?9:Math.min(15,project.tracks.indexOf(track)%15);if(output.channel===9&&track.instrument!=='drums')output.channel=15;output.instrument.number=track.kind==='vocal'?52:programForTrack(track);
if(bankForTrack(track)===128)output.channel=9;
    // 控制器与弯音：把 Pattern 曲线展开到工程拍再写入 MIDI（tonejs 用 0..1 归一化值）
    for(let cc=0;cc<128;cc++){
      const points=expandControl(project,track,cc);
      // tonejs 的 addCC 要归一化 0..1（内部乘 127 写数据字节）
      for(const point of points)output.addCC({number:cc,value:Math.max(0,Math.min(1,point.value/127)),ticks:Math.round(point.beat*midi.header.ppq)});
    }
    for(const point of expandPitchBend(project,track)){
      // 弯音要原始 -8192..8191
      output.addPitchBend({value:Math.max(-8192,Math.min(8191,Math.round(point.value*8192))),ticks:Math.round(point.beat*midi.header.ppq)});
    }for(const note of events.filter(n=>n.trackId===track.id))output.addNote({midi:note.pitch,ticks:Math.round(note.start*midi.header.ppq),durationTicks:Math.max(1,Math.round(note.duration*midi.header.ppq)),velocity:note.velocity});}// tonejs 导出时会插入一条不含音符的指挥轨，名称必须按实际轨序对齐
  const exportNames=midi.tracks.map(track=>track.name||'');
  const lyricsByTrack=project.tracks.map(track=>track.kind==='vocal'
    ?events.filter(note=>note.trackId===track.id&&note.lyric?.trim()).map(note=>({ticks:Math.round(note.start*midi.header.ppq),text:note.lyric}))
    :[]);
  return writeTrackText(midi.toArray(),exportNames,lyricsByTrack,project.name||'');}
// 从原始 SMF 字节流中按 UTF-8 解析每条 MTrk 的轨名 (0xFF 0x03) 与歌词 (0xFF 0x05)，
// 绕过 @tonejs/midi 按 Latin-1 解码导致中文轨名乱码与丢弃歌词的问题。
function readSmfTextMeta(rawBytes) {
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  const decoder = new TextDecoder('utf-8');
  const readU32 = (off) => ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;
  if (bytes.length < 14) return [];
  const headerEnd = 8 + readU32(4);
  const result = [];
  let offset = headerEnd;
  while (offset + 8 <= bytes.length) {
    const id = String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
    const length = readU32(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(bytes.length, bodyStart + length);
    if (id !== 'MTrk') { offset = bodyEnd; continue; }
    let pos = bodyStart, running = 0, tick = 0;
    let name = '';
    const lyrics = [];
    while (pos < bodyEnd) {
      const delta = readVarint(bytes, pos);
      pos += delta.length;
      tick += delta.value;
      if (pos >= bodyEnd) break;
      let status = bytes[pos];
      if (status & 0x80) {
        if (status < 0xf0) running = status;
        pos += 1;
      } else {
        status = running;
      }
      if (status === 0xff) {
        const type = bytes[pos++];
        const meta = readVarint(bytes, pos);
        pos += meta.length;
        const end = Math.min(bodyEnd, pos + meta.value);
        if (type === 0x03 && !name) {
          name = decoder.decode(bytes.subarray(pos, end)).replace(/\u0000+$/, '').trim();
        } else if (type === 0x05) {
          const text = decoder.decode(bytes.subarray(pos, end)).replace(/\u0000+$/, '').trim();
          if (text) lyrics.push({ ticks: tick, text });
        }
        pos = end;
        continue;
      }
      if (status === 0xf0 || status === 0xf7) {
        const sysex = readVarint(bytes, pos);
        pos = Math.min(bodyEnd, pos + sysex.length + sysex.value);
        continue;
      }
      const kind = status & 0xf0;
      const dataBytes = kind === 0xc0 || kind === 0xd0 ? 1 : 2;
      pos = Math.min(bodyEnd, pos + dataBytes);
    }
    result.push({ name, lyrics });
    offset = bodyEnd;
  }
  return result;
}

function decimatePoints(points, maxPoints = 512) {
  if (points.length <= maxPoints) return points;
  const out = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    out.push(points[Math.round(i * step)]);
  }
  return out;
}

export function importMidi(bytes,name='导入的 MIDI'){
  const midi=new Midi(bytes);
  const textMeta=readSmfTextMeta(bytes);
  const project=newProject();
  // @tonejs/midi 在解析带独立指挥轨的 SMF 时，midi.tracks 可能比原始 MTrk 少 1 条（extra > 0），
  // 必须按 extra 偏移对齐每条音轨的 UTF-8 轨名与歌词，避免错位读到指挥轨名称。
  const extra=Math.max(0,textMeta.length-midi.tracks.length);
  const conductorName=extra>0
    ?(textMeta[0]?.name||'')
    :(midi.tracks.length&&!midi.tracks[0].notes?.length&&textMeta[0]?.name?textMeta[0].name:'');
  const rawProjectName=(conductorName||midi.name||name).replace(/\.midi?$/i,'').trim()||'导入的 MIDI';
  project.name=rawProjectName.slice(0,160);
  project.bpm=clamp(Math.round(midi.header.tempos[0]?.bpm||96),30,300);
  const ppq=Math.max(1,midi.header.ppq||480);
  const firstSig=midi.header.timeSignatures?.[0]?.timeSignature;
  if(Array.isArray(firstSig)&&firstSig.length>=2){
    const num=Math.round(Number(firstSig[0]));
    const den=Math.round(Number(firstSig[1]));
    if(num>=1&&num<=16&&[2,4,8,16].includes(den)&&(num!==4||den!==4)){
      project.timeSig={num,den};
    }
  }
  if(Array.isArray(midi.header.timeSignatures)&&midi.header.timeSignatures.length>1){
    const mList=[];
    let prevTicks=0,prevBar=0,prevNum=project.timeSig?.num||4,prevDen=project.timeSig?.den||4;
    for(const ts of midi.header.timeSignatures){
      const arr=ts.timeSignature;
      if(!Array.isArray(arr)||arr.length<2)continue;
      const num=Math.round(Number(arr[0])),den=Math.round(Number(arr[1]));
      if(!(num>=1&&num<=16&&[2,4,8,16].includes(den)))continue;
      const dtBeats=Math.max(0,(ts.ticks-prevTicks)/ppq);
      const prevLen=prevNum*(4/prevDen);
      const bar=prevBar+Math.round(dtBeats/prevLen);
      mList.push({bar:Math.max(0,bar),num,den});
      prevTicks=ts.ticks;prevBar=bar;prevNum=num;prevDen=den;
    }
    if(mList.length>1)project.meterMap=mList;
  }
  const bpb=barBeats(project.timeSig);
  let end=bpb;
  for(const t of midi.tracks){
    for(const n of t.notes||[]){
      const noteEnd=(n.ticks+Math.max(1,n.durationTicks))/ppq;
      if(noteEnd>end)end=noteEnd;
    }
  }
  if(end>bpb*256)throw new Error('支持最多 256 小节的 MIDI，请先分段。');
  project.bars=Math.max(1,Math.min(256,Math.ceil(end/bpb)));
  const maxLen=project.bars*bpb;
  if(Array.isArray(midi.header.tempos)&&midi.header.tempos.length>1){
    const seen=new Map();
    for(const tp of midi.header.tempos){
      const beat=clamp(Math.round((tp.ticks/ppq)*1000)/1000,0,maxLen);
      const bpm=clamp(Math.round(tp.bpm*10)/10,30,300);
      seen.set(beat,{beat,bpm,curve:'step'});
    }
    const list=[...seen.values()].sort((a,b)=>a.beat-b.beat).slice(0,256);
    if(list.length>1)project.tempoMap=list;
  }
  const tracksWithIndex=midi.tracks.map((track,rawIdx)=>({track,rawIdx})).filter(({track})=>track.notes?.length).slice(0,64);
  project.tracks=tracksWithIndex.map(({track,rawIdx},i)=>{
    const meta=textMeta[rawIdx+extra]||{name:'',lyrics:[]};
    const trackName=(meta.name||track.name||('声部 '+(i+1))).slice(0,160);
    const instrument=track.instrument.percussion?'drums':track.instrument.family==='bass'?'bass':track.instrument.family==='synth pad'?'pad':'keys';
    const lyricQueue=meta.lyrics?[...meta.lyrics]:[];
    let lyrCursor=0;
    const notes=track.notes.map(n=>{
      const start=clamp(n.ticks/ppq,0,Math.max(0,maxLen-0.015625));
      const maxDur=Math.max(0.015625,maxLen-start);
      const duration=clamp(Math.max(0.015625,n.durationTicks/ppq),0.015625,maxDur);
      const velocity=clamp(Number.isFinite(n.velocity)?n.velocity:0.75,0.01,1);
      const item={pitch:Math.round(clamp(n.midi,0,127)),start,duration,velocity};
      while(lyrCursor<lyricQueue.length&&lyricQueue[lyrCursor].ticks<n.ticks-ppq*0.15)lyrCursor+=1;
      if(lyrCursor<lyricQueue.length&&Math.abs(lyricQueue[lyrCursor].ticks-n.ticks)<=ppq*0.15){
        item.lyric=lyricQueue[lyrCursor++].text.slice(0,40);
      }
      return item;
    });
    const created=createTrack(trackName,instrument,maxLen,notes);
    const program=track.instrument?.number;
    if(Number.isInteger(program))created.voice={...voiceFor(instrumentForLegacy(instrument)),bank:bankForTrack(created),program:clamp(program,0,127),name:trackName||created.voice.name};
    // 控制器与弯音写回 Pattern（严格限制 <= 16 路、每路 <= 512 点，保证任何真实 MIDI 均可通过 validateProject）
    const pattern=created.patterns[0];
    const ccEntries=Object.entries(track.controlChanges||{})
      .map(([number,list])=>{
        const num=Number(number);
        if(!Number.isInteger(num)||num<0||num>127)return null;
        const points=(list||[]).map(change=>({beat:clamp(change.ticks/ppq,0,pattern.length),value:Math.round(clamp(change.value,0,1)*127)}))
          .filter(point=>point.beat>=0&&point.beat<=pattern.length).sort((a,b)=>a.beat-b.beat);
        if(!points.length)return null;
        return [String(num),decimatePoints(points,512)];
      })
      .filter(Boolean)
      .sort((a,b)=>{
        const prio=(k)=>({11:4,1:3,64:3,7:2,10:2}[Number(k)]||0);
        return prio(b[0])-prio(a[0])||b[1].length-a[1].length;
      })
      .slice(0,16);
    if(ccEntries.length)pattern.cc=Object.fromEntries(ccEntries);
    const bends=decimatePoints((track.pitchBends||[]).map(bend=>({beat:clamp(bend.ticks/ppq,0,pattern.length),value:clamp(bend.value,-1,1)}))
      .filter(point=>point.beat>=0&&point.beat<=pattern.length).sort((a,b)=>a.beat-b.beat),512);
    if(bends.length)pattern.pitchBend=bends;
    return created;
  });
  if(!project.tracks.length)throw new Error('这个 MIDI 文件里没有可导入的音符。');
  return project;
}
