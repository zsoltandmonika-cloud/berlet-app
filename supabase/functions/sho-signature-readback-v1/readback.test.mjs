import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readbackText,matchesReadback,validateReadbackRequest,creditGate} from './readback-policy.mjs';
import {runSignatureReadback} from './readback-transport.mjs';
const voice='voice_fixture',sample='A próba működik. Köszönöm.';
test('explicit short text only, z profile, no arbitrary voice or mode',()=>{
 assert.equal(validateReadbackRequest({profile:'z',action:'readback',text:' A próba működik.\nKöszönöm. '}).text,sample);
 for(const x of [{profile:'m',action:'readback',text:sample},{profile:'z',action:'readback',text:sample,voice:'other'},{profile:'z',action:'readback',text:'a'.repeat(261)}])assert.throws(()=>validateReadbackRequest(x));
 assert.equal(matchesReadback(sample,'A próba működik. Köszönöm.'),true);assert.equal(matchesReadback(sample,'A próba nem működik. Köszönöm.'),false);
});
test('existing shared credit gate fails closed',()=>{
 const now=Date.now(),x={creditStatus:'ESTIMATED',estimatedRemainingNano:250000000,checkedAt:new Date(now).toISOString()};
 assert.equal(creditGate(x,now),true);assert.equal(creditGate({...x,estimatedRemainingNano:249999999},now),false);assert.equal(creditGate({...x,checkedAt:new Date(now-600001).toISOString()},now),false);
});
function mock(transcript,inspect){const w=new EventEmitter();w.terminate=()=>{};w.send=raw=>{const e=JSON.parse(raw);if(e.type==='session.start'){inspect?.(e);queueMicrotask(()=>{w.emit('message',JSON.stringify({type:'session.started',session:{model:'gpt-live-1.2',audio:{output:{voice:{id:voice}}}}}));w.emit('message',JSON.stringify({type:'session.output_audio.delta',delta:Buffer.alloc(4800).toString('base64')}));w.emit('message',JSON.stringify({type:'session.output_transcript.delta',delta:transcript}));w.emit('message',JSON.stringify({type:'session.closed',usage:{seconds:1}}))})}};queueMicrotask(()=>w.emit('open'));return w}
test('same approved custom voice; data remains user text; returns exact transcript only',async()=>{
 const r=await runSignatureReadback({voiceId:voice,text:sample,approved:true,connect:()=>mock(sample,e=>{assert.equal(e.session.input[1].role,'user');assert.equal(e.session.input[1].content[0].text,sample);assert.equal(e.session.delegation,undefined);assert.equal(e.session.store,false)})});
 assert.equal(r.transcriptExact,true);assert.equal(r.sessionClosed,true);assert.equal(r.usageSeconds,1);
});
test('altered text is not delivered as verified audio',async()=>{await assert.rejects(runSignatureReadback({voiceId:voice,text:sample,approved:true,connect:()=>mock('Megváltozott szöveg.')}),/audition_incomplete/)});
test('unapproved requests cannot connect',async()=>{await assert.rejects(runSignatureReadback({voiceId:voice,text:sample,connect:()=>assert.fail()}),/audition_not_authorized/)});
