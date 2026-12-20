export function estimatePitch(frame,sampleRate,minHz=65,maxHz=1000){
  let mean=0,energy=0;for(const value of frame)mean+=value;mean/=frame.length;const centered=new Float32Array(frame.length);for(let i=0;i<frame.length;i++){centered[i]=frame[i]-mean;energy+=centered[i]**2;}const rms=Math.sqrt(energy/frame.length);if(rms<.008)return null;
  const minLag=Math.max(2,Math.floor(sampleRate/maxHz)),maxLag=Math.min(Math.floor(sampleRate/minHz),Math.floor(frame.length/2));const difference=new Float32Array(maxLag+1);let running=0;
  for(let lag=1;lag<=maxLag;lag++){let sum=0;for(let i=0;i<frame.length-maxLag;i++){const delta=centered[i]-centered[i+lag];sum+=delta*delta;}running+=sum;difference[lag]=running?sum*lag/running:1;}
  let best=-1;
  for(let lag=minLag;lag<maxLag;lag++){if(difference[lag]<.15){while(lag+1<=maxLag&&difference[lag+1]<difference[lag])lag++;best=lag;break;}}
  if(best<0)return null;const prev=difference[best-1]??difference[best],current=difference[best],next=difference[best+1]??current;const divisor=2*(2*current-next-prev);const precise=best+(Math.abs(divisor)>1e-9?(next-prev)/divisor:0);const frequency=sampleRate/precise;return {frequency,midi:69+12*Math.log2(frequency/440),confidence:1-current,rms};
}

export function transcribeMono(samples,sampleRate,onProgress=()=>{}){
  const windowSize=1024,hop=256,frames=[];
  for(let offset=0;offset+windowSize<samples.length;offset+=hop){const pitch=estimatePitch(samples.subarray(offset,offset+windowSize),sampleRate);frames.push(pitch&&pitch.midi>=36&&pitch.midi<=90?{pitch:Math.round(pitch.midi),confidence:pitch.confidence,rms:pitch.rms}:null);if(frames.length%200===0)onProgress(offset/samples.length);}
  // Repair one-frame gaps and isolated pitch glitches before segmenting.
  for(let i=1;i<frames.length-1;i++){if(frames[i-1]&&frames[i+1]&&frames[i-1].pitch===frames[i+1].pitch&&frames[i]?.pitch!==frames[i-1].pitch)frames[i]={...frames[i-1]};}
  const notes=[];let current=null;
  const finish=end=>{if(current&&(end-current.index)*hop/sampleRate>=.085){notes.push({pitch:current.pitch,startSeconds:current.index*hop/sampleRate,durationSeconds:(end-current.index)*hop/sampleRate,velocity:Math.max(.35,Math.min(.95,.4+Math.sqrt(current.rms/current.frames)*1.5)),confidence:current.confidence/current.frames});}current=null;};
  frames.forEach((frame,index)=>{if(!frame){finish(index);return;}if(current?.pitch!==frame.pitch){finish(index);current={pitch:frame.pitch,index,rms:0,confidence:0,frames:0};}current.rms+=frame.rms**2;current.confidence+=frame.confidence;current.frames++;});finish(frames.length);
  return {notes,duration:samples.length/sampleRate,meanConfidence:notes.length?notes.reduce((sum,n)=>sum+n.confidence,0)/notes.length:0};
}
