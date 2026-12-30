import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuditionHandler,SAMPLE} from './audition-handler.mjs';
import {Buffer} from 'node:buffer';
const origin='https://zsoltandmonika-cloud.github.io';
const requestId='00000000-0000-4000-8000-000000000001';
const audition={action:'audition',profile:'z',requestId,consent:true};
const req=(data,changes={})=>new Request('https://fixture.invalid/functions/v1/sho-signature-readback-v4',{method:'POST',headers:{origin,authorization:'Bearer fixture','content-type':'application/json'},body:JSON.stringify(data),...changes});
function fixture(overrides={}){
 const calls=[];
 const handler=createAuditionHandler({enabled:true,voiceId:'voice_fixture_v4',
  authorize:async()=>({owner:'fixture_owner',credential:'fixture_secret'}),
  checkLedger:async()=>{calls.push('ledger');return {fixture:true}},
  claim:async x=>{calls.push(['claim',x.requestId]);return 'claimed'},
  settle:async x=>{calls.push(['settle',x.status]);return true},
  connect:()=>{calls.push('connect');return {}},
  run:async o=>{
   assert.equal(o.text,SAMPLE);
   if(await o.claim({maxSeconds:60,reservedNano:100000000})!=='claimed')throw Error('voice_credit_denied');
   o.connect('wss://api.openai.com/v1/live/sessions');
   o.onAudio(Buffer.alloc(4800),200);
   assert.equal(await o.settle({status:'completed',usageSeconds:20}),true);
   return {sessionClosed:true,transcriptExact:true,usageSeconds:20,audioSeconds:.1,firstAudioMs:200,humanReviewRequired:true};
  },...overrides});
 return {handler,calls};
}
test('status never claims, generates or returns credentials',async()=>{
 const f=fixture();const r=await f.handler(req({action:'status',profile:'z'}));assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.sample,SAMPLE);assert.ok(data.sample.length>260);
 assert.equal(data.inferenceCalls,0);assert.equal(data.reserveNano,100000000);assert.equal(f.calls.length,0);
 assert.doesNotMatch(JSON.stringify(data),/fixture_secret|voice_fixture/);
});
test('reject arbitrary text, nonapproved profile, invalid consent and unknown origins',async()=>{
 const f=fixture();
 for(const x of [{...audition,text:'private content'},{...audition,profile:'m'},{...audition,consent:false},{...audition,requestId:'bad'},{...audition,extra:'x'.repeat(600)}])assert.equal((await f.handler(req(x))).status,400);
 assert.equal((await f.handler(req(audition,{headers:{origin:'https://other.invalid',authorization:'Bearer fixture','content-type':'application/json'}}))).status,403);
 assert.equal((await f.handler(req(audition,{headers:{origin,'content-type':'application/json'}}))).status,401);
 assert.equal(f.calls.length,0);
});
test('disabled and unauthorized pilot cannot generate',async()=>{
 for(const [opts,status] of [[{enabled:false},409],[{authorize:async()=>null},403]]){
  const f=fixture(opts);assert.equal((await f.handler(req(audition))).status,status);assert.equal(f.calls.length,0);
 }
});
test('ordered NDJSON stream and completion only after saved usage',async()=>{
 const f=fixture();const r=await f.handler(req(audition));assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/ndjson/);
 const events=(await r.text()).trim().split('\n').map(JSON.parse);
 assert.deepEqual(events.map(x=>x.type),['accepted','audio','complete']);
 assert.ok(events.every(e=>e.requestId===requestId));
 assert.equal(events.at(-1).usageRecordSaved,true);
 assert.deepEqual(f.calls,['ledger',['claim',requestId],'connect',['settle','completed']]);
});
test('credit denial and unverified settlement emit error, never successful completion',async()=>{
 for(const opts of [{claim:async()=> 'voice_busy'},{run:async()=>{throw Error('usage_record_failed')}}]){
  const f=fixture(opts);const r=await f.handler(req(audition));const events=(await r.text()).trim().split('\n').map(JSON.parse);
  assert.equal(events.length,1);assert.equal(events[0].type,'error');assert.equal(f.calls.includes('connect'),false);
 }
});
