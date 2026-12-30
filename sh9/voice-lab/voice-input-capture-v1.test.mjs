import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {startVoiceCapture} from './voice-input-capture-v1.mjs';
function fake(){
 const state={stops:0,closed:0,disconnected:0};
 const track={stop(){state.stops++},addEventListener(){}};
 const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
 const basic=()=>({connect(){},disconnect(){state.disconnected++}});
 const env={
  navigator:{mediaDevices:{async getUserMedia(opts){assert.equal(opts.video,false);return stream}}},
  AudioContext:class{
   constructor(opts){this.sampleRate=opts.sampleRate;this.audioWorklet={async addModule(url){assert.match(url.pathname,/voice-input-pcm-worklet-v1.js$/)}};this.destination={}}
   createMediaStreamSource(){return basic()}
   createGain(){return {...basic(),gain:{value:1}}}
   async resume(){}
   async close(){state.closed++}
  },
  AudioWorkletNode:class{
   constructor(){Object.assign(this,basic());state.node=this;this.port={onmessage:null,close(){},postMessage(m){assert.equal(m,'stop');this.onmessage?.({data:{type:'finished',reason:'stopped'}})}}}
  }
 };
 return {env,state,stream};
}
test('capture returns PCM only, stop releases microphone and context',async()=>{
 const {env,state}=fake(),chunks=[];
 const capture=await startVoiceCapture({env,onChunk:x=>chunks.push(x)});
 state.node.port.onmessage({data:{type:'pcm',bytes:new ArrayBuffer(4800)}});
 assert.equal(chunks[0].length,4800);
 assert.deepEqual(await capture.stop(),{bytes:4800,reason:'stopped'});
 assert.equal(state.stops,1);assert.equal(state.closed,1);
});
test('permission failure closes audio context',async()=>{
 const {env,state}=fake();env.navigator.mediaDevices.getUserMedia=async()=>{throw Error('denied')};
 await assert.rejects(startVoiceCapture({env,onChunk(){}}),/denied/);
 assert.equal(state.closed,1);
});
test('cancel during pending permission releases a late microphone stream',async()=>{
 const {env,state,stream}=fake(),controller=new AbortController();let grant;
 env.navigator.mediaDevices.getUserMedia=()=>new Promise(r=>grant=r);
 const pending=startVoiceCapture({env,signal:controller.signal,onChunk(){assert.fail('cancelled audio')}});
 controller.abort();grant(stream);await assert.rejects(pending,/voice_cancelled/);
 assert.equal(state.stops,1);assert.equal(state.closed,1);
});
test('invalid frame and late events cannot produce transcript audio',async()=>{
 const {env,state}=fake(),errors=[];
 const cap=await startVoiceCapture({env,onChunk(){assert.fail('invalid audio')},onError:e=>errors.push(e.message)});
 const late=state.node.port.onmessage;
 late({data:{type:'pcm',bytes:new ArrayBuffer(4801)}});
 await assert.rejects(cap.finished,/voice_pcm_invalid/);
 late({data:{type:'pcm',bytes:new ArrayBuffer(4800)}});
 assert.deepEqual(errors,['voice_pcm_invalid']);assert.equal(state.stops,1);
});
test('worklet sends little endian PCM, stereo downmix and flushes final partial frame',()=>{
 const frames=[];let Processor;
 class Base{constructor(){this.port={postMessage:m=>frames.push(m)}}}
 vm.runInNewContext(readFileSync(new URL('./voice-input-pcm-worklet-v1.js',import.meta.url),'utf8'),{AudioWorkletProcessor:Base,registerProcessor:(name,p)=>{assert.equal(name,'sho-voice-pcm-v1');Processor=p}});
 const p=new Processor();p.process([[Float32Array.from([-1,1,.5]),Float32Array.from([-1,1,-.5])]]);
 p.port.onmessage({data:'stop'});
 const view=new DataView(frames[0].bytes);assert.equal(view.byteLength,6);
 assert.equal(view.getInt16(0,true),-32768);assert.equal(view.getInt16(2,true),32767);assert.equal(view.getInt16(4,true),0);
 assert.equal(frames[1].reason,'stopped');assert.equal(p.process([]),false);
});
