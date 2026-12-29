import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {readbackText,matchesReadback,validateReadbackRequest,creditGate} from './readback-policy.mjs';
import {runSignatureReadback} from './readback-transport.mjs';
const voice='voice_fixture',sample='A próba működik. Köszönöm.'; const requestId='e7d02173-f4a7-42c0-8d15-f59aa5e747c0';
test('explicit short text only, z profile, no arbitrary voice or mode',()=>{
 assert.equal(validateReadbackRequest({requestId,profile:'z',action:'readback',text:' A próba működik.\nKöszönöm. '}).text,sample);
 for(const x of [{requestId,profile:'m',action:'readback',text:sample},{requestId,profile:'z',action:'readback',text:sample,voice:'other'},{requestId,profile:'z',action:'readback',text:'a'.repeat(261)},{profile:'z',action:'readback',text:sample},{requestId:'bad',profile:'z',action:'readback',text:sample}])assert.throws(()=>validateReadbackRequest(x));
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
test('altered text is not delivered as verified audio',async()=>{await assert.rejects(runSignatureReadback({voiceId:voice,text:sample,approved:true,connect:()=>mock('Megváltozott szöveg.')}),/transcript_mismatch/)});
test('unapproved requests cannot connect',async()=>{await assert.rejects(runSignatureReadback({voiceId:voice,text:sample,connect:()=>assert.fail()}),/audition_not_authorized/)});

test('English remains the original source language',async()=>{const english='This is an English paragraph.';await runSignatureReadback({voiceId:voice,text:english,approved:true,connect:()=>mock(english,e=>{assert.match(e.session.instructions,/do not translate Hungarian or English/);assert.equal(e.session.input[1].content[0].text,english)})})});

test('provider audio is forwarded while the session is still open',async()=>{
 let socket,delivered=0;const p=runSignatureReadback({voiceId:voice,text:sample,approved:true,onAudio(b){delivered+=b.length},connect(){socket=new EventEmitter();socket.terminate=()=>{};socket.send=()=>{};return socket}});
 socket.emit('open');socket.emit('message',JSON.stringify({type:'session.started',session:{model:'gpt-live-1.2',audio:{output:{voice:{id:voice}}}}}));socket.emit('message',JSON.stringify({type:'session.output_audio.delta',delta:Buffer.alloc(4800).toString('base64')}));assert.equal(delivered,4800);
 socket.emit('message',JSON.stringify({type:'session.output_transcript.delta',delta:sample}));socket.emit('message',JSON.stringify({type:'session.closed',usage:{seconds:1}}));assert.equal((await p).transcriptExact,true);
});
test('abort terminates provider socket',async()=>{const ctrl=new AbortController();let closed=false;const p=runSignatureReadback({voiceId:voice,text:sample,approved:true,signal:ctrl.signal,connect(){const s=new EventEmitter();s.send=()=>{};s.terminate=()=>{closed=true};return s}});ctrl.abort();await assert.rejects(p,/cancelled/);assert.equal(closed,true)});
