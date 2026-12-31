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

import {runHungarianFollowup} from './paid-synthetic-pilot.mjs';
import {reviewPreview} from '../../connect-one/mail-assisted-reply-v1.mjs';
test('Hungarian recipient request is not an owner commitment',()=>{
 const message='Egyeztethetjük a találkozó napirendjét?',instruction='Köszönd meg, és kérd el a napirendet.';
 for(const draft of ['Köszönöm. Kérem, küldje el a találkozó napirendjét.','Köszönöm. El tudnád küldeni a napirendet?','Kérlek, küldjétek el a napirendet.','Kérlek, küldd el a napirendet!'])
  assert.equal(reviewPreview(draft,message,instruction).confirmation,null);
 for(const draft of ['Elküldöm a napirendet.','Kérlek, küldje el a napirendet, én fizetek.','Kérlek, küldje el a napirendet. Holnap küldöm.','El tudnád küldeni a napirendet 15 órakor?','Rendben, egyeztethetjük.'])
  assert.throws(()=>reviewPreview(draft,message,instruction),/unsupported_commitment|unsupported_fact/);
});
test('HU-only follow-up returns bounded allowlisted diagnostic without retry',async()=>{
 let count=0;
 const r=await runHungarianFollowup({signal:signal(),reservation:()=>1000,paid:async p=>{
  count++;const q=JSON.parse(p.input);assert.equal(q.language,'hu');
  return {status:'completed',model:p.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({version:q.version,requestId:q.requestId,draft:'Elküldöm a napirendet.',missingFacts:[]})}]}]};
 }});
 assert.equal(count,1);assert.equal(r.code,'validation_failed');assert.equal(r.reason,'unsupported_commitment');assert.equal(r.rejectedSyntheticDraft,'Elküldöm a napirendet.');
});
test('HU diagnostic never echoes unsafe provider text',async()=>{
 const r=await runHungarianFollowup({signal:signal(),reservation:()=>1000,paid:async p=>{
  const q=JSON.parse(p.input);return {status:'completed',model:p.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({version:q.version,requestId:q.requestId,draft:'<script>bad</script>',missingFacts:[]})}]}]};
 }});
 assert.equal(r.reason,'unsafe_content');assert.equal(Object.hasOwn(r,'rejectedSyntheticDraft'),false);
});

test('actual live HU model output v2 passes the full response validator on replay',async()=>{
 const actualDraft='Köszönöm! Elküldenéd kérlek a találkozó napirendjét?';
 let count=0;
 const r=await runHungarianFollowup({signal:signal(),reservation:()=>1000,paid:async p=>{
  count++;const q=JSON.parse(p.input);
  return {status:'completed',model:p.model,output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({version:q.version,requestId:q.requestId,draft:actualDraft,missingFacts:[]})}]}]};
 }});
 assert.equal(count,1);assert.equal(r.ok,true);assert.equal(r.results[0].draft,actualDraft);
 // Replay the actual rejected draft, not a new provider call. Wire envelope
 // and missingFacts are synthetic because the raw V2 response was not retained.
});
test('conditional Hungarian recipient variants pass, ambiguous/self/mixed promises stay blocked',()=>{
 const message='Egyeztethetjük a találkozó napirendjét?',instruction='Köszönd meg, és kérd el a napirendet.';
 for(const draft of [
 'Elküldenéd, kérlek, a találkozó napirendjét?',
 'Kérlek, elküldenéd a napirendet?',
 'Elküldené kérem a megbeszélés napirendjét?',
 'Elküldenétek a részleteket?'])
  assert.equal(reviewPreview(draft,message,instruction).confirmation,null);
 for(const draft of [
 'Elküldeném a napirendet.','Elküldenék a napirendet.',
 'Elküldenéd kérlek a napirendet, én fizetek?',
 'Elküldenéd kérlek a napirendet? Holnap küldöm.',
 'Elküldenéd kérlek a napirendet 15 órakor?',
 'Elküldenéd kérlek a napirendet? Elfogadom a szerződést.',
 'Elküldenéd kérlek a napirendet, és átutalom az összeget?'])
  assert.throws(()=>reviewPreview(draft,message,instruction),/unsupported_commitment|unsupported_fact/);
});
