import { newProject, createTrack } from '../src/model.mjs';
import { defaultSynth } from '../src/synth.mjs';
import { renderProjectBuffer } from '../src/audio.mjs';
import { encodeWav } from '../src/export.mjs';
const rms = (data,a,b,rate) => {let sum=0;const from=Math.floor(a*rate),to=Math.min(data.length,Math.floor(b*rate));for(let i=from;i<to;i++)sum+=data[i]**2;return Math.sqrt(sum/Math.max(1,to-from));};
const check = (ok,message) => {if(!ok)throw new Error(message);};
export async function run() {
  const project = newProject();project.bars=2;project.bpm=120;
  project.tracks=[createTrack('工坊测试','keys',8,[{pitch:69,start:0,duration:2,velocity:.8}])];
  project.tracks[0].synth=defaultSynth();project.tracks[0].synth.nodes[0].wave='sine';project.tracks[0].synth.nodes[1].frequency=18000;
  const outputs={},metrics=[];
  for(const sampleRate of [44100,48000,96000]){
    const audio = await renderProjectBuffer(project,{sampleRate});const data=audio.getChannelData(0);
    check(data.every(Number.isFinite),'nonfinite audio');const sustain=rms(data,.2,.8,sampleRate),tail=rms(data,2,2.5,sampleRate);
    let crossings=0;for(let i=Math.floor(.2*sampleRate)+1;i<Math.floor(.8*sampleRate);i++)if(data[i-1]<0&&data[i]>=0)crossings++;
    const hz=crossings/.6;check(sustain>.0001,'synth rendered silence');check(tail<.0001,'stuck synth after release');check(Math.abs(hz-440)<4,'wrong oscillator pitch');
    metrics.push({sampleRate,sustain,tail,hz});if(sampleRate===48000)outputs['synth-440.wav']=encodeWav(audio,{bitDepth:24});
  }
  project.tracks[0].synth=defaultSynth('bass');project.tracks[0].synth.voiceLimit=1;
  project.tracks[0].patterns[0].notes.push({id:'overlap',pitch:72,start:.25,duration:.5,velocity:.7});
  const mono=await renderProjectBuffer(project,{sampleRate:48000});check(mono.getChannelData(0).every(Number.isFinite),'voice steal failed');
  return {metrics,voiceStealingFinite:true,wavFiles:outputs};
}
