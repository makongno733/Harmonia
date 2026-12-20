import {transcribeMono} from './pitch.mjs';
self.onmessage=event=>{try{const result=transcribeMono(new Float32Array(event.data.samples),event.data.sampleRate,progress=>self.postMessage({progress}));self.postMessage({result});}catch(error){self.postMessage({error:error.message});}};
