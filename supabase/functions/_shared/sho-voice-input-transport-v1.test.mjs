import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {transcribePcmTurn,TRANSCRIPTION_URL} from './sho-voice-input-transport-v1.mjs';
import {transcriptionSession} from './sho-voice-foundation-v1.mjs';
function fixture({text='Jó reggelt! Good morning.',mode='normal'}={}){
 const receipts=[],sent=[];let connections=0;
 const claim=async request=>({allowed:true,finalize:async r=>receipts.push({...r,request})});
 class Socket extends EventEmitter{
  readyState=0;
  constructor(){super();queueMicrotask(()=>{this.readyState=1;this.emit('open')})}
  event(event){queueMicrotask(()=>{if(this.readyState===1)this.emit('message',JSON.stringify(event),false)})}
  send(raw){
   const m=JSON.parse(raw);sent.push(m);
   if(m.type==='session.update'){
    const session=transcriptionSession().session;
    if(mode==='wrong_model')session.audio.input.transcription.model='wrong';
    this.event({type:'session.updated',session});
   }
   if(m.type==='input_audio_buffer.commit'&&mode!=='silent'){
    this.event({type:'conversation.item.input_audio_transcription.completed',item_id:'foreign',content_index:0,transcript:'wrong'});
    this.event({type:'conversation.item.input_audio_transcription.completed',item_id:'ok',content_index:0,transcript:text});
    this.event({type:'input_audio_buffer.committed',item_id:'ok'});
   }
  }
  close(code){this.readyState=3;queueMicrotask(()=>this.emit('close',code))}
  terminate(){this.readyState=3;queueMicrotask(()=>this.emit('close',1006))}
 }
 return {receipts,sent,claim,connect:url=>{assert.equal(url,TRANSCRIPTION_URL);connections++;return new Socket()},connections:()=>connections};
}
test('verified HU/EN session and correlated result, close confirmed',async()=>{
 const f=fixture();
 const r=await transcribePcmTurn({pcm:new Uint8Array(14400),connect:f.connect,claim:f.claim});
 assert.deepEqual(r,{text:'Jó reggelt! Good morning.',seconds:.3,sessionClosed:true});
 assert.equal(f.connections(),1);
 assert.deepEqual(f.sent.map(m=>m.type),['session.update','input_audio_buffer.append','input_audio_buffer.append','input_audio_buffer.commit']);
 assert.deepEqual(f.sent[0].session.audio.input.transcription.languages,['hu','en']);
 assert.equal(f.receipts[0].outcome,'completed');assert.equal(f.receipts[0].seconds,.3);
});
test('invalid input or refused reservation never connects',async()=>{
 const f=fixture();
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(3),connect:f.connect,claim:f.claim}),/invalid_pcm/);
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(4800),connect:f.connect,claim:async()=>({allowed:false})}),/voice_credit_denied/);
 assert.equal(f.connections(),0);
});
test('unexpected provider configuration sends no audio; claim remains ambiguous',async()=>{
 const f=fixture({mode:'wrong_model'});
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(4800),connect:f.connect,claim:f.claim}),/voice_provider_protocol_failed/);
 assert.deepEqual(f.sent.map(m=>m.type),['session.update']);
 assert.equal(f.receipts[0].outcome,'ambiguous');
});
test('timeout terminates without retry; ambiguous claim retained',async()=>{
 const f=fixture({mode:'silent'});
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(4800),connect:f.connect,claim:f.claim,timeoutMs:100}),/voice_timeout/);
 assert.equal(f.connections(),1);assert.equal(f.receipts[0].outcome,'ambiguous');
});
test('cancel after reservation and before network releases only unstarted claim',async()=>{
 const f=fixture(),ctrl=new AbortController();
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(4800),connect:f.connect,signal:ctrl.signal,claim:async x=>{const r=await f.claim(x);ctrl.abort();return r}}),/voice_cancelled/);
 assert.equal(f.connections(),0);assert.equal(f.receipts[0].outcome,'not_started');
});
test('failed accounting never returns successful transcript',async()=>{
 const f=fixture();
 await assert.rejects(transcribePcmTurn({pcm:new Uint8Array(4800),connect:f.connect,claim:async()=>({allowed:true,finalize:async()=>{throw Error('accounting_failed')}})}),/accounting_failed/);
 assert.equal(f.connections(),1);
});
