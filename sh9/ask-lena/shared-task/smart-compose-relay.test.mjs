import test from 'node:test';
import assert from 'node:assert/strict';
import {createOracleSmartCompose} from '../../connect-one/server/smart-compose-runtime.mjs';
import {createSmartComposeRelayService,composeRelayTag,composeRelayBinding,relayNonce} from './smart-compose-relay.mjs';
import {createSmartComposeHttp} from './smart-compose-http.mjs';
import {makeComposeRequest,COMPOSE_CONSENT,COMPOSE_VERSION} from '../../connect-one/mail-smart-compose.mjs';
const ownerId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd',gid='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const request=makeComposeRequest({requestId:rid,instruction:'Write a short thank you note.',language:'en',tone:'warm',length:'brief',preview:null});
const wire={version:COMPOSE_VERSION,requestId:rid,draft:'Thank you for your help.',missingFacts:[]};
function fixture({profile='z',enabled=true,sendAllowed=true,tamper=false,swapProfile=false,busy=false,unknown=false,revoke=false}={}){
 const identity={ownerId,sessionId,profile:profile==='z'?'zsolt':'monika'},selection={profile,provider:'outlook',connectionId:cid};
 let issued=null,redeemed=false,held=busy,allowed=enabled,reads=0,providerCalls=0,relayCalls=0,ledger=[];
 const rpc=async(name,p)=>{
  assert.doesNotMatch(JSON.stringify(p),/thank you|example\.test|instruction/i);
  if(name==='sho_compose_relay_access_v1')return {ok:allowed};
  if(name==='sho_reply_grant_v1'){
   if(p.p_context!==issued?.tag||p.p_grant!==gid||p.p_profile!==issued?.b.profile)return {ok:false};
   if(p.p_op==='inspect')return {ok:!redeemed};
   if(p.p_op==='redeem'){if(redeemed)return {ok:false};redeemed=true;return {ok:true}}
   if(p.p_op==='confirm')return {ok:redeemed};
  }
  if(name==='sho_lena_shared_task_v1'){
   assert.equal(p.p_kind,'smart_reply');
   if(p.p_op==='acquire'){if(held)return {ok:false,code:'busy'};held=true;return {ok:true,fence:gid}}
   assert.equal(p.p_fence,gid);held=false;return {ok:true};
  }
  if(name==='sho_lena2_server')return {ready:true,credential:'sk-fixture-only'};
  if(name==='sho_lena_ulc_v1_guard'){ledger.push(p.p_op);return {ok:true,id:gid}}
  throw Error('unexpected RPC '+name);
 };
 const edge=createSmartComposeRelayService({rpc,verifyIdentity:async()=>identity,fetcher:async(url,o)=>{
  providerCalls++;assert.ok(held);assert.equal(url,'https://api.openai.com/v1/responses');
  assert.deepEqual(JSON.parse(JSON.parse(o.body).input),request);
  assert.doesNotMatch(o.body,/example\.test|ownerId|sessionId|connectionId|nonce|untrusted/);
  if(unknown)throw Error('network');
  if(revoke)allowed=false;
  return Response.json({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:30},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(wire)}]}]});
 }});
 const answer=createOracleSmartCompose({
  authorizeProfile:async(_s,p)=>p===profile?{id:ownerId,sessionId}:null,
  access:async()=>allowed,
  snapshot:async p=>{reads++;assert.equal(p.kind,'mail-identity');return {profile,accountKey:JSON.stringify([profile,'outlook',cid]),kind:p.kind,address:'sender@example.test',capabilities:{send:sendAllowed}}},
  issue:async(b,tag)=>{if(issued)return {ok:false};issued={b,tag};return {ok:true,grantId:gid}},
  sendRelay:async(_s,body,signal)=>{relayCalls++;assert.deepEqual(Object.keys(body).sort(),['deadline','grantId','nonce','profile','request']);
   assert.doesNotMatch(JSON.stringify(body),/example\.test|connectionId|ownerId|sessionId/);
   if(tamper)body={...body,request:{...body.request,instruction:'Write a different note.'}};
   if(swapProfile)body={...body,profile:profile==='z'?'monika':'zsolt'};
   return edge({body,signal});
  }});
 return {run:patch=>answer({session:{accessToken:'fixture.jwt'},signal:new AbortController().signal,body:{selection,request,privacyConsent:COMPOSE_CONSENT,deadline:Date.now()+14000,...patch}}),state:()=>({reads,providerCalls,relayCalls,held,ledger:[...ledger]})};
}
test('both profiles use the existing pool and only explicit new-mail text, with replay denied',async()=>{
 for(const profile of ['z','m']){const f=fixture({profile});assert.deepEqual(await f.run(),{ok:true,response:wire});
  assert.deepEqual(f.state(),{reads:2,providerCalls:1,relayCalls:1,held:false,ledger:['reserve','settle']});
  assert.equal((await f.run()).code,'denied');assert.equal(f.state().providerCalls,1);}
});
test('policy, explicit consent, sender capability and cross-profile checks fail closed',async()=>{
 for(const [opts,patch] of [[{enabled:false},{}],[{}, {privacyConsent:'reviewed_standard_v1'}],[{sendAllowed:false},{}],[{}, {selection:{profile:'m',provider:'outlook',connectionId:cid}}],[{tamper:true},{}],[{swapProfile:true},{}],[{busy:true},{}]]){
  const f=fixture(opts);assert.equal((await f.run(patch)).ok,false);assert.equal(f.state().providerCalls,0);assert.deepEqual(f.state().ledger,[]);
 }
});
test('unknown inference retains shared admission; revoked policy discards output after settlement',async()=>{
 const x=fixture({unknown:true});assert.equal((await x.run()).code,'terminal_unverified');assert.equal(x.state().held,true);assert.deepEqual(x.state().ledger,['reserve']);
 const y=fixture({revoke:true});assert.equal((await y.run()).ok,false);assert.equal(y.state().held,false);assert.deepEqual(y.state().ledger,['reserve','settle']);
});
test('route defaults disabled, requires explicit consent, leaves reply route untouched',async()=>{
 const options={allowedOrigin:'https://fixture.test',rateLimit:async()=>true,existingHandler:async()=>new Response('existing')};
 const req=(path,body)=>new Request('https://api.fixture.test/connect-one/v1/'+path,{method:'POST',headers:{origin:options.allowedOrigin,authorization:'Bearer fixture.jwt','content-type':'application/json'},body:JSON.stringify(body)});
 const body={profile:'z',selection:{profile:'z',provider:'outlook',connectionId:cid},request,privacyConsent:COMPOSE_CONSENT,deadline:Date.now()+14000};
 assert.equal((await createSmartComposeHttp(options)(req('smart-compose',body))).status,503);
 assert.equal(await (await createSmartComposeHttp(options)(req('smart-answer',body))).text(),'existing');
 let calls=0;const h=createSmartComposeHttp({...options,enabled:true,answer:async()=>{calls++;return {ok:true,response:wire}}});
 assert.equal((await h(req('smart-compose',{...body,privacyConsent:'bad'}))).status,400);assert.equal(calls,0);
 assert.equal((await h(req('smart-compose',body))).status,200);assert.equal(calls,1);
});
