import midiPackage from '@tonejs/midi';
import {createTrack,newProject,INSTRUMENTS,eventsForProject,clamp,programForTrack,bankForTrack,normalizeProject} from './model.mjs';
import {expandControl,expandPitchBend} from './expression.mjs';
import {instrumentForLegacy,voiceFor} from './instruments.mjs';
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

function writeTrackText(bytes, names, lyricsByTrack) {
  const encoder = new TextEncoder();
  const out = [];
  const readU32 = (offset) => ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
  const headerEnd = 8 + readU32(4);
  // 文件里的轨道数可能比 tonejs 的 track 列表多（它会在前面补一条指挥轨），
  // 多出来的轨道不该占用名称，否则所有轨道名会整体错位一格。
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
    const lyrics = lyricsByTrack[trackIndex-extra] || [];
    const trackName = names[trackIndex-extra];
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

export function exportMidi(project){const midi=new Midi();midi.name=project.name;midi.header.setTempo(project.bpm);midi.header.timeSignatures.push({ticks:0,timeSignature:[4,4],measures:0});const events=eventsForProject(project,{includeMuted:true});for(const track of project.tracks){const output=midi.addTrack();output.name=track.name;output.channel=track.instrument==='drums'?9:Math.min(15,project.tracks.indexOf(track)%15);if(output.channel===9&&track.instrument!=='drums')output.channel=15;output.instrument.number=track.kind==='vocal'?52:programForTrack(track);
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
  return writeTrackText(midi.toArray(),exportNames,lyricsByTrack);}
export function importMidi(bytes,name='导入的 MIDI'){const midi=new Midi(bytes);const project=newProject();project.name=(midi.name||name).replace(/\.midi?$/i,'');project.bpm=clamp(Math.round(midi.header.tempos[0]?.bpm||96),30,300);const ppq=midi.header.ppq;const end=Math.max(4,...midi.tracks.flatMap(t=>t.notes.map(n=>(n.ticks+n.durationTicks)/ppq)));if(end>1024)throw new Error('首版支持最多 256 小节的 MIDI，请先分段。');project.bars=Math.ceil(end/4);project.tracks=midi.tracks.filter(t=>t.notes.length).slice(0,64).map((track,i)=>{let instrument=track.instrument.percussion?'drums':track.instrument.family==='bass'?'bass':track.instrument.family==='synth pad'?'pad':'keys';const notes=track.notes.map(n=>({pitch:n.midi,start:n.ticks/ppq,duration:Math.max(.015625,n.durationTicks/ppq),velocity:Math.max(.01,n.velocity)}));const created=createTrack(track.name||'声部 '+(i+1),instrument,project.bars*4,notes);
      const program=track.instrument?.number;
      if(Number.isInteger(program))created.voice={...voiceFor(instrumentForLegacy(instrument)),bank:bankForTrack(created),program,name:track.name||created.voice.name};
      // 控制器与弯音写回 Pattern（导入时按拍换算，超出 Pattern 长度的丢弃）
      const pattern=created.patterns[0];
      const cc={};
      for(const [number,list] of Object.entries(track.controlChanges||{})){
        const points=(list||[]).map(change=>({beat:change.ticks/ppq,value:Math.round(Math.max(0,Math.min(1,change.value))*127)}))
          .filter(point=>point.beat<=pattern.length).sort((a,b)=>a.beat-b.beat);
        if(points.length)cc[String(number)]=points;
      }
      if(Object.keys(cc).length)pattern.cc=cc;
      const bends=(track.pitchBends||[]).map(bend=>({beat:bend.ticks/ppq,value:Math.max(-1,Math.min(1,bend.value))}))
        .filter(point=>point.beat<=pattern.length).sort((a,b)=>a.beat-b.beat);
      if(bends.length)pattern.pitchBend=bends;
      return created;});if(!project.tracks.length)throw new Error('这个 MIDI 文件里没有可导入的音符。');return project;}
