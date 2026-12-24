import { createVocalTrack } from './model.mjs';
import { legato } from './tools.mjs';

export const DEMO_VOCAL_ID = 'alice-maestra-vocal';

// The sections preserve the original pickups and instrumental passages.
const SECTIONS = [
  [5, 8, '月の窓、影が踊る、夢へ', 'つきのまど かげがおどる ゆめへ'],
  [9, 12, '銀の糸、遠い空へ、風に乗せ', 'ぎんのいと とおいそらへ かぜにのせ'],
  [13, 16, '眠る庭、薔薇の香り、かすか', 'ねむるにわ ばらのかおり かすか'],
  [17, 20, '鍵の音、誰もいない、時を越え', 'かぎのおと だれもいない ときをこえ'],
  [21, 24, '月明かり、白い扉、ひとり、夜をゆく', 'つきあかり しろいとびら ひとり よるをゆく'],
  [29, 32, '見えない声が、胸の奥に響く、朝が来るまで', 'みえないこえが むねのおくにひびく あさがくるまで'],
  [49, 51, '風が止み、夢を見てる', 'かぜがやみ ゆめをみてる'],
  [61, 64, '夜明け色、窓の向こう、静かな魔法', 'よあけいろ まどのむこう しずかなまほう'],
  [69, 72, '手を伸ばせば、遠い星が、いまここにある', 'てをのばせば とおいほしが いまここにある'],
  [97, 99, '月が消え、夢の先へ', 'つきがきえ ゆめのさきへ'],
  [105, 107, '光だけが、まだ残る', 'ひかりだけが まだのこる']
];
const PARTICLES = { へ: 'え', を: 'お' };
const EQ = (type, freq, gain, q=.75) => ({type, freq, gain, q});

const INSTRUMENT_MIX = [
  { gain:.55, pan:0, send:.035, eq:[EQ('lowshelf',95,1),EQ('bell',310,-2)], compThreshold:-20, compRatio:2.2 },
  { gain:.42, pan:-.31, send:.16, eq:[EQ('lowcut',142,0),EQ('bell',2450,-2.8)] },
  { gain:.38, pan:.29, send:.18, eq:[EQ('lowcut',155,0),EQ('bell',2400,-2.8)] },
  { gain:.47, pan:-.12, send:.16, eq:[EQ('lowcut',100,0),EQ('bell',280,-1.4),EQ('bell',2600,-2.2)] },
  { gain:.37, pan:.15, send:.17, eq:[EQ('lowcut',125,0),EQ('bell',280,-1.8),EQ('bell',2600,-2.2)] },
  { gain:.31, pan:.11, send:.10, eq:[EQ('lowcut',150,0),EQ('bell',2200,-3.0)] },
  { gain:.38, pan:0, send:.22, eq:[EQ('lowcut',136,0),EQ('bell',2600,-2.4),EQ('highshelf',6000,-.9)] },
  { gain:.26, pan:-.15, send:.16, eq:[EQ('lowcut',330,0)] },
  { gain:.54, pan:0, send:.06, eq:[EQ('bell',325,-1.5)], compThreshold:-19, compRatio:2.1, compMix:.6 }
];

function upperNotes(notes, from, to) {
  const upper = new Map();
  for (const note of notes) {
    if (note.start < from || note.start >= to) continue;
    if (note.pitch > (upper.get(note.start)?.pitch ?? -1)) upper.set(note.start,note);
  }
  return [...upper.values()].sort((a,b)=>a.start-b.start);
}

export function addAliceVocal(project) {
  const lead = project.tracks.find(track=>track.name==='钢琴 A');
  const source = lead?.patterns[0]?.notes;
  if (!source) return project;
  const vocal = createVocalTrack('歌声 · 月の窓',16);
  vocal.id = DEMO_VOCAL_ID;
  vocal.gain = 1.45;
  vocal.color = '#dca0b9';
  vocal.mix = { ...vocal.mix, send:.20, eq:[EQ('lowcut',105,0),EQ('bell',300,-1.8),EQ('bell',2750,2.8),EQ('highshelf',7500,1.2)],
    compThreshold:-20, compRatio:3.0, compAttack:.011, compRelease:.10, compKnee:7, compMix:.85 };
  vocal.pedals = { ...(vocal.pedals || {}), goodizer: { on: true, mode: 'B', amount: 0.28 } };
  vocal.mix.eq=vocal.mix.eq.map((band,index)=>({id:`${DEMO_VOCAL_ID}-eq-${index}`,...band}));
  vocal.vocal.language = 'ja';
  vocal.patterns = [];
  vocal.clips = [];

  for (const [first,last,name,kana] of SECTIONS) {
    const from=(first-1)*4, to=last*4;
    const melody=upperNotes(source,from,to);
    const syllables=[...kana.replaceAll(' ','')];
    if(melody.length!==syllables.length)throw new Error(`示范曲第 ${first} 小节歌词与 MIDI 数量不一致：${melody.length} / ${syllables.length}`);

    const joined=legato(melody,to);
    const patternId=`${DEMO_VOCAL_ID}-pattern-${first}`;
    const notes=melody.map((note,index)=>{
      const next=melody[index+1];
      const extension=joined[index].duration-note.duration;
      if(next&&extension>0&&extension<.13)note.duration=joined[index].duration;
      const lyric=syllables[index], phoneme=PARTICLES[lyric];
      return {
        id:`${patternId}-${index}`,
        start:note.start-from,
        duration:Math.min(note.duration,to-note.start),
        pitch:note.pitch-12+(note.pitch<67?12:0),
        lyric,
        velocity:Math.min(.93,.50+note.velocity*.43),
        ...(phoneme?{phonemes:[{symbol:phoneme,weight:1}]}:{}),
        ...(index===melody.length-1?{vib:.70}:{}),
      };
    });
    vocal.patterns.push({id:patternId,name,length:to-from,notes});
    vocal.clips.push({id:`${DEMO_VOCAL_ID}-clip-${first}`,patternId,start:from,length:to-from});
  }

  for(const [index,track] of project.tracks.entries()){
    const settings=INSTRUMENT_MIX[index];
    if(!settings)continue;
    const {gain,pan,...mix}=settings;
    track.gain=gain;
    track.pan=pan;
    track.mix={...track.mix,...mix,eq:mix.eq.map((band,index)=>({id:`alice-mix-${track.id}-${index}`,...band}))};
  }
  project.masterGain=.81;
  project.reverb={model:'plate',size:'medium',seconds:1.9,decay:2.7,damping:.48,predelay:.021,width:.84,level:.63};
  project.tracks.push(vocal);
  return project;
}
