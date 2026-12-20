import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nativeUnifiedResponse} from './native-unified-response-adapter.mjs';

const delta={type:'delta',text:'Árvíztűrő tükörfúrógép'};
const evidence=mode=>({type:'evidence',mode,sources:mode==='text'?[]:[{url:'https://example.org/',title:'Source'}],media:[],webCalls:mode==='text'?0:1,searchStatus:mode==='text'?'not_requested':'verified_events',mediaStatus:mode==='visual'?'missing':'not_requested'});
const done=(mode,ev=evidence(mode))=>({type:'done',mode,answerReady:true,chars:delta.text.length,searchStatus:ev.searchStatus,mediaStatus:ev.mediaStatus,ttft_ms:100,total_ms:200});
function response(events){
  const bytes=new TextEncoder().encode(events.map(e=>JSON.stringify(e)).join('\n')+'\n');
  let i=0;
  return new Response(new ReadableStream({pull(c){if(i>=bytes.length){c.close();return;}c.enqueue(bytes.slice(i,i+7));i+=7;}}),{headers:{'Content-Type':'application/x-ndjson; charset=utf-8'}});
}
test('fragmented UTF-8 and cumulative streaming preview',async()=>{
  const preview=[];
  const r=await nativeUnifiedResponse(response([delta,evidence('text'),done('text')]),{onPreview:x=>preview.push(x)});
  assert.equal(r.answer,delta.text);assert.deepEqual(preview,[delta.text]);assert.equal(r.privateMode,true);assert.equal(r.mediaStatus,'not_requested');
});
test('web citations preserved without asserting factual validation',async()=>{
  const r=await nativeUnifiedResponse(response([delta,evidence('web'),done('web')]),{mode:'web'});
  assert.equal(r.sources.length,1);assert.equal(r.searchStatus,'verified_events');assert.equal(r.validation,'partial');
});
test('missing visual data never blocks valid answer',async()=>{
  const r=await nativeUnifiedResponse(response([delta,evidence('visual'),done('visual')]),{mode:'visual'});
  assert.equal(r.answer,delta.text);assert.equal(r.mediaStatus,'missing');assert.deepEqual(r.media,[]);
});
test('valid images and provenance preserved',async()=>{
  const ev={...evidence('visual'),mediaStatus:'available',media:[{image:'https://example.org/a.jpg',source:'https://example.org/page',caption:'Photo'}]};
  const r=await nativeUnifiedResponse(response([delta,ev,done('visual',ev)]),{mode:'visual'});
  assert.equal(r.media.length,1);assert.equal(r.media[0].source,'https://example.org/page');
});
test('private mode evidence and cross-mode response rejected',async()=>{
  await assert.rejects(nativeUnifiedResponse(response([delta,evidence('web'),done('web')]),{mode:'text'}));
  await assert.rejects(nativeUnifiedResponse(response([delta,{...evidence('text'),webCalls:1},done('text')])),/PRIVATE_MODE_EVIDENCE/);
});
test('unverified sources and invalid links never promoted',async()=>{
  const ev={...evidence('web'),sources:[{url:'javascript:bad'},{url:'https://127.0.0.1/'}],searchStatus:'unverified'};
  const r=await nativeUnifiedResponse(response([delta,ev,done('web',ev)]),{mode:'web'});
  assert.equal(r.searchStatus,'unverified');assert.deepEqual(r.sources,[]);
  await assert.rejects(nativeUnifiedResponse(response([delta,{...ev,searchStatus:'verified_events'},done('web')]),{mode:'web'}),/EVIDENCE_MISMATCH/);
});
test('truncation, error frames, late deltas and wrong counts rejected',async()=>{
  for(const rows of [[delta,evidence('text')],[delta,{type:'error'}],[delta,evidence('text'),done('text'),delta],[delta,evidence('text'),{...done('text'),chars:1}]]){
    await assert.rejects(nativeUnifiedResponse(response(rows)));
  }
});
test('aborted stream and HTTP error fail closed',async()=>{
  const ctrl=new AbortController();ctrl.abort();
  await assert.rejects(nativeUnifiedResponse(response([delta,evidence('text'),done('text')]),{signal:ctrl.signal}));
  await assert.rejects(nativeUnifiedResponse(new Response('no',{status:503})),/NATIVE_STREAM_UNAVAILABLE/);
});
