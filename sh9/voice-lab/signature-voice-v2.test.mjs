import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {signatureSession,runSignatureAudition,SIGNATURE_SAMPLE,SIGNATURE_SETTINGS} from './signature-voice-v2.mjs';
const id='voice_test_fixture';
test('selected voice is server-supplied, exact model and approved settings',()=>{
 assert.deepEqual(SIGNATURE_SETTINGS,{pitch:70,loudness:50,speechRate:60,distinctiveness:70});
 const p=signatureSession(id);
 assert.deepEqual(p.session.audio.output.voice,{id});
 assert.equal(p.session.model,'gpt-live-1.2');
 assert.equal(p.session.delegation,undefined);
 assert.ok(p.session.input[0].content[0].text.endsWith(SIGNATURE_SAMPLE));
 assert.throws(()=>signatureSession('marin'));
 assert.equal(signatureSession(id,'conversation').session.input,undefined);
});
test('unapproved audition never connects',async()=>{
 await assert.rejects(runSignatureAudition({voiceId:id,connect:()=>assert.fail()}),/audition_not_authorized/);
});
function mock(voice=id){
 const ws=new EventEmitter();ws.terminate=()=>{};ws.send=raw=>{
  const e=JSON.parse(raw);
  if(e.type==='session.start')queueMicrotask(()=>{
   ws.emit('message',JSON.stringify({type:'session.started',session:{model:'gpt-live-1.2',audio:{output:{voice:{id:voice}}}}}));
   ws.emit('message',JSON.stringify({type:'session.output_audio.delta',delta:Buffer.alloc(4800).toString('base64')}));
   ws.emit('message',JSON.stringify({type:'session.output_transcript.delta',delta:SIGNATURE_SAMPLE}));
   ws.emit('message',JSON.stringify({type:'session.closed',usage:{seconds:1}}));
  });
 };queueMicrotask(()=>ws.emit('open'));return ws;
}
test('returns bounded PCM only after resolved custom voice and close',async()=>{
 const r=await runSignatureAudition({voiceId:id,connect:()=>mock(),approved:true});
 assert.equal(r.sessionClosed,true);assert.equal(r.usageSeconds,1);assert.equal(r.seconds,.1);assert.equal(r.transcript,SIGNATURE_SAMPLE);
});
test('fails closed on wrong voice',async()=>{
 await assert.rejects(runSignatureAudition({voiceId:id,connect:()=>mock('voice_other'),approved:true}),/voice_not_confirmed/);
});
test('unresponsive transport is terminated without retry',async()=>{
 let count=0,terminated=false;
 await assert.rejects(runSignatureAudition({voiceId:id,approved:true,timeoutMs:150,connect:()=>{count++;const s=new EventEmitter();s.terminate=()=>{terminated=true};s.send=()=>{};return s}}),/audition_timeout/);
 assert.equal(count,1);assert.equal(terminated,true);
});
