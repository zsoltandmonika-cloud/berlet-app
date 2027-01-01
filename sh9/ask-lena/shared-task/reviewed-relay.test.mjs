import test from 'node:test';
import assert from 'node:assert/strict';
import {createOracleReviewedAnswer} from '../../connect-one/server/smart-answer-reviewed-relay.mjs';
import {createReviewedRelayService,relayTag} from './reviewed-relay.mjs';
import {REVIEWED_CONSENT} from '../../connect-one/reviewed-standard-privacy.mjs';
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
const ownerId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd',gid='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const identity={ownerId,sessionId,profile:'zsolt'},selection={profile:'z',provider:'outlook',connectionId:cid,messageId:'synthetic-message',folder:'inbox',sender:'sender@example.test',targets:['reply@example.test']};
const request=makeRequest({requestId:rid,message:'Please send the agenda.',instruction:'Ask for the agenda.',language:'en',tone:'neutral',length:'brief'});
const wire={version:VERSION,requestId:rid,draft:'Could you send the agenda?',missingFacts:[]};
const contextKey=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
function fixture({enabled=true,tamper=false,busy=false,profile='z',wrongProfile=false}={}){
 const selectionForProfile={...selection,profile};
 const activeIdentity={...identity,profile:profile==='m'?'monika':'zsolt'};
 let relayIdentity=activeIdentity;
 let reads=0,calls=0,held=busy,issued=null,redeemed=false,relayCalls=0,ledger=[];
 const rpc=async(name,p)=>{
  assert.doesNotMatch(JSON.stringify(p),/agenda|example\.test|synthetic-message/);
  if(name==='sho_reply_relay_access_v1')return {ok:enabled};
  if(name==='sho_reply_grant_v1'){
   if(p.p_context!==issued?.tag||p.p_grant!==gid||p.p_profile!==issued?.b.profile)return {ok:false};
   if(p.p_op==='inspect')return {ok:!redeemed};
   if(p.p_op==='redeem'){if(redeemed)return {ok:false};redeemed=true;return {ok:true}}
   if(p.p_op==='confirm')return {ok:redeemed};
  }
  if(name==='sho_lena_shared_task_v1'){
   if(p.p_op==='acquire'){if(held)return {ok:false,code:'busy'};held=true;return {ok:true,fence:gid}}
   assert.equal(p.p_fence,gid);held=false;return {ok:true};
  }
  if(name==='sho_lena2_server')return {ready:true,credential:'sk-fixture-only'};
  if(name==='sho_lena_ulc_v1_guard'){ledger.push(p.p_op);return {ok:true,id:gid}}
  throw Error('unexpected RPC');
 };
 const edge=createReviewedRelayService({rpc,verifyIdentity:async()=>relayIdentity,fetcher:async(url,o)=>{calls++;assert.ok(held);assert.equal(url,'https://api.openai.com/v1/responses');assert.doesNotMatch(o.body,/example\.test|synthetic-message|ownerId|sessionId|nonce/);return Response.json({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:30},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(wire)}]}]})}});
 const answer=createOracleReviewedAnswer({contextKey,inertDocument:{createElement(){throw Error('text-only fixture')}},
  authorizeProfile:async(_session,p)=>p===profile?{id:ownerId,sessionId}:null,access:async()=>enabled,
  issue:async(b,tag)=>{if(issued)return {ok:false};issued={b,tag};return {ok:true,grantId:gid}},
  snapshot:async p=>{reads++;const m={profile,accountKey:JSON.stringify([profile,'outlook',cid]),kind:p.kind};
   if(p.kind==='mail-detail')return {...m,folder:'inbox',detail:{id:selection.messageId,body:'Hello.\nPlease send the agenda.\nRegards, sender@example.test',bodyFormat:'text',bodyTruncated:false}};
   if(p.kind==='mail-identity')return {...m,address:selection.sender,capabilities:{send:true}};
   return {...m,messageId:selection.messageId,folder:'inbox',targets:selection.targets}},
  sendRelay:async(session,body,signal)=>{relayCalls++;assert.deepEqual(Object.keys(body).sort(),['deadline','grantId','nonce','profile','request']);assert.doesNotMatch(JSON.stringify(body),/example\.test|synthetic-message|ownerId|sessionId/);if(wrongProfile)body={...body,profile:profile==='m'?'zsolt':'monika'};if(tamper)body={...body,request:{...body.request,instruction:'Write a different reply.'}};relayIdentity={...activeIdentity,profile:body.profile};return edge({body,signal})}
 });
 return {run:patch=>answer({session:{accessToken:'fixture.jwt'},signal:new AbortController().signal,body:{selection:selectionForProfile,request,privacyConsent:REVIEWED_CONSENT,deadline:Date.now()+14000,...patch}}),reads:()=>reads,calls:()=>calls,relayCalls:()=>relayCalls,held:()=>held,ledger};
}
test('real Oracle selected excerpt and narrow relay use existing grant, slot and pool, not credential on Oracle',async()=>{
 const x=fixture();assert.deepEqual(await x.run(),{ok:true,response:wire});assert.equal(x.calls(),1);assert.equal(x.held(),false);assert.deepEqual(x.ledger,['reserve','settle']);
 assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),1);
});
test('disabled policy or absent consent prevents any source reads or relay',async()=>{
 const x=fixture({enabled:false});assert.equal((await x.run()).ok,false);assert.equal(x.reads(),0);assert.equal(x.relayCalls(),0);
 const y=fixture();assert.equal((await y.run({privacyConsent:undefined})).ok,false);assert.equal(y.reads(),0);
});
test('changed instruction after grant or busy slot cannot reach provider',async()=>{
 for(const option of [{tamper:true},{busy:true}]){const x=fixture(option);assert.equal((await x.run()).ok,false);assert.equal(x.calls(),0);assert.deepEqual(x.ledger,[])}
});

test('Monika scoped request succeeds; swapped relay profile cannot reach provider',async()=>{
 const m=fixture({profile:'m'});assert.deepEqual(await m.run(),{ok:true,response:wire});assert.equal(m.calls(),1);
 for(const profile of ['z','m']){const x=fixture({profile,wrongProfile:true});assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),0);assert.deepEqual(x.ledger,[]);}
});
test('Monika selected context cannot use Zsolt authorizer',async()=>{
 const x=fixture();assert.equal((await x.run({selection:{...selection,profile:'m'}})).ok,false);assert.equal(x.reads(),0);assert.equal(x.calls(),0);
});
