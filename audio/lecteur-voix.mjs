import {createPiperPhonemize} from 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/piper-o91UDS6e.js';
import * as ort from 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort.wasm.min.mjs';

const wasm='https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/';
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
const base='https://huggingface.co/rhasspy/piper-voices/resolve/8906ee338f2b6ae9049217f711d93875525f4eb6/fr/fr_FR/';
let model, current='', assets;
async function get(url,kind){
 const response=await fetch(url,{credentials:'omit'});
 if(!response.ok)throw Error('Téléchargement de la voix indisponible.');
 return response[kind]();
}
async function voice(id){
 if(model&&current===id)return model;
 if(model){await model.session.release();model=null;}
 const path=base+id+'/medium/fr_FR-'+id+'-medium.onnx';
 const [config,bytes]=await Promise.all([get(path+'.json?download=true','json'),get(path+'?download=true','arrayBuffer')]);
 const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
 current=id;return model={config,session};
}
async function render(id,text){
 const {config,session}=await voice(id);
 let ids=[];
 const [binary,pack]=await (assets??=Promise.all([
  get(wasm+'piper_phonemize.wasm','arrayBuffer'),get(wasm+'piper_phonemize.data','arrayBuffer')
 ]).catch(e=>{assets=null;throw e;}));
 const phonemizer=await createPiperPhonemize({
  wasmBinary:binary, getPreloadedPackage:()=>pack,
  print:line=>{const parsed=JSON.parse(line);if(parsed.phoneme_ids)ids.push(...parsed.phoneme_ids);},
  printErr:()=>{}
 });
 phonemizer.callMain(['-l',config.espeak.voice,'--input',JSON.stringify([{text}]),'--espeak_data','/espeak-ng-data']);
 if(!ids.length)throw Error('Impossible de prononcer ce passage.');
 const inference=config.inference, int64=(values,size)=>new ort.Tensor('int64',BigInt64Array.from(values,BigInt),size);
 const {output}=await session.run({
  input:int64(ids,[1,ids.length]),input_lengths:int64([ids.length],[1]),
  scales:new ort.Tensor('float32',[inference.noise_scale,inference.length_scale,inference.noise_w],[3])
 });
 return wav(output.data,config.audio.sample_rate);
}
function wav(pcm,rate){
 const b=new ArrayBuffer(44+pcm.length*2),d=new DataView(b);
 const label=(offset,s)=>[...s].forEach((c,i)=>d.setUint8(offset+i,c.charCodeAt(0)));
 label(0,'RIFF');d.setUint32(4,b.byteLength-8,true);label(8,'WAVE');label(12,'fmt ');
 d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);
 d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);label(36,'data');
 d.setUint32(40,pcm.length*2,true);
 pcm.forEach((value,i)=>d.setInt16(44+2*i,Math.round(Math.max(-1,Math.min(1,value))*32767),true));
 return b;
}
let work=Promise.resolve();
self.onmessage=({data:{request,voice,text}})=>{
 if(!['siwis','tom'].includes(voice)||typeof text!=='string'||text.length>1400)return;
 work=work.catch(()=>{}).then(async()=>{
  try{const buffer=await render(voice,text);self.postMessage({request,buffer},[buffer]);}
  catch(error){self.postMessage({request,error:error.message||'La voix n’a pas pu démarrer.'});}
 });
};
