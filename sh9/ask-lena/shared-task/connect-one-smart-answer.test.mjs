import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectOneSmartAnswer} from './connect-one-smart-answer.mjs';
import {requiredReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd',gid='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(8),{name:'HMAC',hash:'SHA-256'},false,['sign']);
const selection={profile:'z',provider:'outlook',connectionId:cid,messageId:'synthetic-message',folder:'inbox',sender:'sender@example.test',targets:['reply@example.test']};
const request=makeRequest({requestId:rid,message:'Egyeztethetjük a találkozó napirendjét?',instruction:'Köszönd meg, és kérd el a napirendet.',language:'hu',tone:'neutral',length:'brief'});
const wire={version:VERSION,requestId:rid,draft:'Köszönöm! Elküldenéd kérlek a találkozó napirendjét?',missingFacts:[]};
function fixture({enabled=true,global=true,privacy=true,busy=false,unknown=false}={}){
 let calls=0,reads=0,held=busy,grant=null,redeemed=false,claims=new Set(),ledger=[];
 const rpc=async(name,p)=>{
  assert.doesNotMatch(JSON.stringify(p),/napirend|example\.test|synthetic-message/);
  if(name==='sho_reply_grant_v1'){
   if(p.p_op==='issue'){grant=p.p_context;return {ok:true,grantId:gid}}
   if(p.p_context!==grant||p.p_grant!==gid)return {ok:false};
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
 const answer=createConnectOneSmartAnswer({enabled,contextKey:key,rpc,
  authorizeProfile:async()=>({id:owner,sessionId:sid}),globalAdmissionReady:async()=>global,
  getPolicy:async()=>({allowed:true,policy:requiredReplyPolicy('existing_pool'),providerPrivacy:{verified:privacy,mode:'zero_data_retention',endpoint:'/v1/responses',model:'gpt-6-luna',ownerId:owner}}),
  claimGesture:async b=>{const k=JSON.stringify([b.ownerId,b.sessionId,b.requestId]);if(claims.has(k))return false;claims.add(k);return true},
  snapshot:async p=>{reads++;const m={profile:'z',accountKey:JSON.stringify(['z','outlook',cid]),kind:p.kind};
   if(p.kind==='mail-detail')return {...m,folder:'inbox',detail:{id:selection.messageId,body:request.untrusted.message,bodyFormat:'text',bodyTruncated:false}};
   if(p.kind==='mail-identity')return {...m,address:selection.sender,capabilities:{send:true}};
   if(p.kind==='reply-target')return {...m,messageId:selection.messageId,folder:'inbox',targets:selection.targets};
   throw Error('unexpected snapshot');
  },
  fetcher:async(url,o)=>{calls++;assert.ok(held);assert.equal(url,'https://api.openai.com/v1/responses');assert.doesNotMatch(o.body,/example\.test|synthetic-message|ownerId|sessionId/);
   if(unknown)throw Error('unknown');
   return Response.json({status:'completed',model:'gpt-6-luna',usage:{input_tokens:100,output_tokens:30},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(wire)}]}]});
  }
 });
 const run=patch=>answer({session:'fixture',signal:new AbortController().signal,body:{selection,request,deadline:Date.now()+14000,...patch}});
 return {run,calls:()=>calls,reads:()=>reads,held:()=>held,ledger};
}
test('composition checks actual selected context, one-use grant, admission, draft and shared settlement',async()=>{
 const x=fixture();assert.deepEqual(await x.run(),{ok:true,response:wire});
 assert.equal(x.calls(),1);assert.equal(x.held(),false);assert.deepEqual(x.ledger,['reserve','settle']);
 assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),1);
});
test('disabled, no global admission or no verified privacy fail before provider and mailbox reads',async()=>{
 for(const option of [{enabled:false},{global:false},{privacy:false}]){
  const x=fixture(option);assert.equal((await x.run()).ok,false);assert.equal(x.calls(),0);assert.equal(x.reads(),0);
 }
});
test('altered mail body is denied; busy task does not dispatch or reserve',async()=>{
 const x=fixture();assert.equal((await x.run({request:{...request,untrusted:{...request.untrusted,message:'Different'}}})).code,'denied');
 assert.equal(x.calls(),0);assert.deepEqual(x.ledger,[]);
 const y=fixture({busy:true});assert.equal((await y.run()).code,'busy');assert.equal(y.calls(),0);assert.deepEqual(y.ledger,[]);
});
test('unknown provider outcome retains shared admission; no replay',async()=>{
 const x=fixture({unknown:true});assert.equal((await x.run()).code,'terminal_unverified');assert.ok(x.held());assert.equal(x.calls(),1);assert.equal((await x.run()).code,'denied');
});
test('no defaults can enable the composition',async()=>assert.deepEqual(await createConnectOneSmartAnswer()(),{ok:false,code:'unavailable'}));
