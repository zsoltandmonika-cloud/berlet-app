import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nativeTextResponse } from './native-response-adapter.mjs';
const type='application/x-ndjson';
const delta=text=>({type:'delta',text});
const done=chars=>({type:'done',chars,ttft_ms:10,total_ms:20});
const ndjson=events=>events.map(x=>JSON.stringify(x)).join('\n')+'\n';
function response(events){return new Response(ndjson(events),{headers:{'Content-Type':type}});}
test('UTF-8 byte splitting, cumulative previews, final text and no fabricated evidence',async()=>{
  const a='Árvíz ',b='tűrő 🙂';const data=new TextEncoder().encode(ndjson([delta(a),delta(b),done((a+b).length)]));
  let i=0;const stream=new ReadableStream({pull(c){if(i<data.length)c.enqueue(data.slice(i,i+=1));else c.close();}});const previews=[];
  const result=await nativeTextResponse(new Response(stream,{headers:{'Content-Type':type}}),{onPreview:x=>previews.push(x)});
  assert.deepEqual(previews,[a,a+b]);assert.equal(result.answer,a+b);assert.deepEqual(result.nativeTiming,{ttft_ms:10,total_ms:20});assert.equal(result.validation,'partial');assert.equal(result.privateMode,true);assert.deepEqual(result.media,[]);assert.equal(result.sources,undefined);
});
test('missing completion, wrong length, error event and trailing event rejected',async()=>{
  for(const events of [[delta('x')],[delta('x'),done(2)],[delta('x'),{type:'error',code:'STREAM_HOLD'}],[delta('x'),done(1),delta('y')]])await assert.rejects(nativeTextResponse(response(events)));
});
test('wrong status, content type, invalid JSON and size rejected',async()=>{
  await assert.rejects(nativeTextResponse(new Response('unavailable',{status:503,headers:{'Content-Type':type}})));
  await assert.rejects(nativeTextResponse(new Response('hello')));
  await assert.rejects(nativeTextResponse(new Response('{bad\n',{headers:{'Content-Type':type}})));
  await assert.rejects(nativeTextResponse(response([delta('abcd'),done(4)]),{maxChars:3}));
});
test('cancellation interrupts pending read without accepting a final result',async()=>{
  const ctrl=new AbortController();let cancelled=false;const stream=new ReadableStream({cancel(){cancelled=true;}});
  const result=nativeTextResponse(new Response(stream,{headers:{'Content-Type':type}}),{signal:ctrl.signal});ctrl.abort();
  await assert.rejects(result,{name:'AbortError'});assert.equal(cancelled,true);
});
