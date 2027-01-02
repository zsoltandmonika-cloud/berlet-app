import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredReplyPolicy,matchesReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {createExistingPoolDraftWorker} from './existing-pool-draft-worker.mjs';
import {createSmartReplyService} from './smart-reply-service.mjs';
import {createReplyGrantAuthority} from './reply-grant-authority.mjs';
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',session='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',requestId='cccccccc-cccc-4ccc-8ccc-cccccccccccc',grant='dddddddd-dddd-4ddd-8ddd-dddddddddddd',hold='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const identity={ownerId:owner,sessionId:session,profile:'zsolt'};
const policy=requiredReplyPolicy('existing_pool');
const request=makeRequest({requestId,message:'Egyeztethetjük a találkozó napirendjét?',instruction:'Köszönd meg, és kérd el a napirendet.',language:'hu',tone:'neutral',length:'brief'});
const wire={version:VERSION,requestId,draft:'Köszönöm! Elküldenéd kérlek a találkozó napirendjét?',missingFacts:[]};
function fixture({privacy=true,uncertain=false,wrong=false,withdraw=false,adaptive=false}={}){
 const requestForRun=adaptive?makeRequest({...request,message:request.untrusted.message,length:'standard'}):request;
 let calls=0,events=[],held=false,spent=false;
 const rpc=async(name,p)=>{
  events.push([name,p.p_op,p.p_amount]);
  if(name==='sho_lena2_server'){assert.equal(p.p_uid,owner);return {ready:true,credential:'sk-fixture-not-a-real-key'}}
  if(name==='sho_lena_ulc_v1_guard'){
   assert.equal(p.p_uid,owner);assert.equal(p.p_profile,'zsolt');
   if(p.p_op==='reserve'){assert.ok(p.p_amount>0);return {ok:true,id:hold}}
   assert.equal(p.p_op,'settle');assert.equal(p.p_id,hold);return {ok:true};
  }
  if(name==='sho_reply_grant_v1'){if(p.p_op==='redeem'){if(spent)return {ok:false};spent=true}return {ok:true,grantId:grant}}
  throw Error('unexpected RPC');
 };
 const verifyContext=async()=>({allowed:privacy&&!(withdraw&&calls),policy,contextTag:'ab'.repeat(32)});
 const fetcher=async(url,o)=>{
  calls++;assert.equal(url,'https://api.openai.com/v1/responses');
  assert.equal(o.headers.Authorization,'Bearer sk-fixture-not-a-real-key');
  const p=JSON.parse(o.body);assert.equal(p.store,false);assert.equal(p.model,'gpt-6-luna');assert.equal(p.tools,undefined);assert.equal(p.reasoning.effort,adaptive?'medium':'low');assert.equal(p.max_output_tokens,adaptive?2500:1200);assert.match(p.instructions,/cheerful, clever, kind/);assert.match(p.instructions,/Smart Adaptive/);
  assert.doesNotMatch(o.body,/ownerId|sessionId|connectionId|sk-fixture/);
  if(uncertain)throw Error('unknown');
  return Response.json({status:'completed',model:p.model,usage:{input_tokens:100,output_tokens:30},output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(wrong?{...wire,draft:'Holnap fizetek.'}:wire)}]}]});
 };
 const authority=createReplyGrantAuthority({rpc,verifyContext,billingMode:'existing_pool'});
 const worker=createExistingPoolDraftWorker({identity,rpc,verifyContext,fetcher});
 const coordinator={acquire:async()=>{assert.equal(held,false);held=true;return {ok:true,fence:hold}},release:async()=>{held=false;return {ok:true}}};
 const service=createSmartReplyService({coordinator,authority,generateDraft:worker,verifyRequest:async r=>JSON.stringify(r)===JSON.stringify(requestForRun),billingMode:'existing_pool'});
 const run=()=>service({identity,grantId:grant,deadline:Date.now()+14000,request:requestForRun,signal:new AbortController().signal});
 return {run,events,calls:()=>calls,held:()=>held};
}
test('paid policy explicitly existing pool, no fallback, privacy still mandatory',()=>{
 assert.equal(matchesReplyPolicy(policy,requiredReplyPolicy()),false);
 for(const patch of [{retention:true},{creditUse:false},{sameLedger:false},{billingRoute:'other'},{paidFallback:true}])
  assert.equal(matchesReplyPolicy({...policy,...patch},requiredReplyPolicy('existing_pool')),false);
});
test('existing-pool grant, admission, real worker adapter, existing reserve/settle, actual Hungarian draft',async()=>{
 const x=fixture();assert.deepEqual(await x.run(),{ok:true,response:wire});
 assert.equal(x.calls(),1);assert.equal(x.held(),false);
 assert.deepEqual(x.events.filter(e=>e[0]==='sho_lena_ulc_v1_guard').map(e=>e[1]),['reserve','settle']);
 // Preserve v50 conservative Math.ceil including floating-point rounding.
 assert.equal(x.events.find(e=>e[1]==='settle')[2],30251);
});
test('no verified privacy means no provider or ledger activity',async()=>{
 const x=fixture({privacy:false});assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),0);
 assert.equal(x.events.length,0);assert.equal(x.held(),false);
});
test('unknown provider terminal retains global slot, no repeat',async()=>{
 const x=fixture({uncertain:true});assert.equal((await x.run()).code,'terminal_unverified');assert.equal(x.calls(),1);assert.ok(x.held());
});
test('unsupported draft or withdrawal is discarded after settlement',async()=>{
 for(const option of [{wrong:true},{withdraw:true}]){
  const x=fixture(option);assert.equal((await x.run()).ok,false);assert.equal(x.calls(),1);assert.equal(x.held(),false);
  assert.equal(x.events.filter(e=>e[1]==='settle').length,1);
 }
});


test('adaptive mode preserves existing pool and one model request',async()=>{
 const x=fixture({adaptive:true});assert.deepEqual(await x.run(),{ok:true,response:wire});assert.equal(x.calls(),1);assert.equal(x.held(),false);
});
