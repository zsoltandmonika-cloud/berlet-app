import test from 'node:test';
import assert from 'node:assert/strict';
import {runSyntheticReplyPilot,syntheticReplyPayloads} from './paid-synthetic-pilot.mjs';
const signal=()=>new AbortController().signal;
test('two fixed fixtures, no tools, existing paid adapter only, sequential calls',async()=>{
 const seen=[];let active=0;
 const r=await runSyntheticReplyPilot({signal:signal(),reservation:p=>{
  assert.equal(p.model,'gpt-6-luna');assert.equal(p.store,false);assert.equal(p.tools,undefined);return 1000000;
 },paid:async(p,web,s,onEvent,label)=>{
  assert.equal(active++,0);assert.equal(web,false);assert.equal(label,'smart_reply_synthetic');
  const q=JSON.parse(p.input);seen.push(q.language);await Promise.resolve();active--;
  return {status:'completed',model:p.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({version:q.version,requestId:q.requestId,draft:q.language==='hu'?'Köszönöm. Kérem a napirendet.':'Thank you. Could you share the agenda?',missingFacts:[]})}]}]};
 }});
 assert.equal(r.ok,true);assert.deepEqual(seen,['en','hu']);assert.equal(r.reservedNano,2000000);
});
test('pilot ceiling denies before dispatch; no new balance',async()=>{
 assert.deepEqual(await runSyntheticReplyPilot({signal:signal(),reservation:()=>30000000,paid:async()=>{throw Error('must not dispatch')}}),{ok:false,code:'pilot_bound'});
});
test('unknown outcome stops; no fallback or retry',async()=>{
 let count=0;const r=await runSyntheticReplyPilot({signal:signal(),reservation:()=>1000,paid:async()=>{count++;throw Error('private')}});
 assert.equal(r.code,'provider_or_accounting');assert.equal(count,1);
});
test('no client mail or provider input is accepted',()=>{
 const p=syntheticReplyPayloads();assert.equal(p.length,2);
 for(const x of p)assert.deepEqual(Object.keys(x.payload).sort(),['input','instructions','max_output_tokens','model','reasoning','service_tier','store','text']);
});
