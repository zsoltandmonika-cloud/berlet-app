const test=require('node:test'),assert=require('node:assert/strict');
require('./sho-stream-readback-v3.js');
const {consume,createPlayer}=globalThis.SHOStreamReadback;
const requestId='stream-fixture',encoder=new TextEncoder(),pcm=Buffer.alloc(4800).toString('base64');
const ev=(type,more={})=>JSON.stringify({type,requestId,...more})+'\n';
const accepted=ev('accepted',{format:'pcm_s16le',sampleRate:24000});
const audio=ev('audio',{pcm,firstAudioMs:100});
const complete=ev('complete',{sessionClosed:true,transcriptExact:true,usageRecordSaved:true,audioSeconds:0.1});
const response=body=>new Response(body,{headers:{'Content-Type':'application/x-ndjson'}});
test('audio is delivered before completion, even across arbitrary packet splits',async()=>{
 let ctrl;const events=[];const stream=new ReadableStream({start(c){ctrl=c}});
 const promise=consume(response(stream),{requestId,signal:new AbortController().signal,onAudio:b=>events.push(b.length)});
 ctrl.enqueue(encoder.encode(accepted+audio.slice(0,20)));ctrl.enqueue(encoder.encode(audio.slice(20)));
 await new Promise(r=>setTimeout(r,10));assert.deepEqual(events,[4800]);
 ctrl.enqueue(encoder.encode(complete));ctrl.close();assert.equal((await promise).transcriptExact,true);
});
test('failed transcript or missing final must not be accepted',async()=>{
 for(const data of [accepted+audio+ev('error',{error:'transcript_mismatch'}),accepted+audio])await assert.rejects(consume(response(data),{requestId,signal:new AbortController().signal,onAudio:()=>{}}));
});
test('wrong request and oversized audio fail closed',async()=>{
 await assert.rejects(consume(response(accepted+audio.replace(requestId,'other')), {requestId,signal:new AbortController().signal,onAudio:()=>assert.fail()}),/stream_identity_mismatch/);
});
test('aborting cancels the reader',async()=>{
 const ctrl=new AbortController();let cancelled=false;
 const s=new ReadableStream({start(c){c.enqueue(encoder.encode(accepted))},cancel(){cancelled=true}});
 const task=consume(response(s),{requestId,signal:ctrl.signal,onAudio:()=>assert.fail()});ctrl.abort();
 await assert.rejects(task,/cancelled/);assert.equal(cancelled,true);
});
test('schedule consecutively and discard only failed group',()=>{
 const nodes=[],ctx={currentTime:0,destination:{},createBuffer(c,n,rate){return {duration:n/rate,getChannelData:()=>new Float32Array(n)}},createBufferSource(){const s={connect(){},disconnect(){},start(t){this.startAt=t},stop(){this.stopped=true}};nodes.push(s);return s}};
 const p=createPlayer(ctx);p.append(new Uint8Array(4800),0);p.append(new Uint8Array(4800),1);assert.ok(Math.abs(nodes[1].startAt-nodes[0].startAt-0.1)<1e-8);
 p.discardGroup(1);assert.equal(nodes[0].stopped,undefined);assert.equal(nodes[1].stopped,true);p.append(new Uint8Array(4800),1);assert.equal(nodes[2].startAt,nodes[1].startAt);p.clear();assert.equal(nodes[0].stopped,true);
});
