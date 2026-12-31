import test from 'node:test';
import assert from 'node:assert/strict';
import {createSmartReplyService} from './smart-reply-service.mjs';
import {admitSearchTask} from './edge-admission.mjs';
import {createSharedTaskCoordinator} from './controller.mjs';
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',gid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd',fence='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const policy={draftOnly:true,permitted:true,mailConsent:true,generationEntitled:true,budgetAuthorized:true,maxCostFt:0,
 zeroIncrementalCost:true,creditUse:false,paidFallback:false,autoPurchase:false,autoReset:false,retries:0,tools:false,
 externalContext:false,retention:false,training:false,contentLogging:false};
const request=makeRequest({requestId:rid,message:'Could you send more details?',instruction:'Ask for the agenda.',language:'en',tone:'neutral',length:'brief'});
const wire={version:VERSION,requestId:rid,draft:'Thank you. Could you share the agenda?',missingFacts:[]};
function fixture(overrides={}){
 let held=null,redeemed=false,workerCalls=0,revoked=false,redeemCalls=0;
 const rpc=async(name,p)=>{
  assert.equal(name,'sho_lena_shared_task_v1');
  if(p.p_op==='acquire'){if(held)return {ok:false,code:'busy'};held={...p,p_fence:fence};return {ok:true,fence}}
  if(!held||!['p_uid','p_profile','p_kind','p_request','p_fence'].every(k=>held[k]===p[k]))return {ok:false};
  held=null;return {ok:true};
 };
 function attest(b){assert.deepEqual(Object.keys(b).sort(),['deadline','grantId','operation','ownerId','profile','requestId','sessionId','version']);return {...b,allowed:!revoked,policy}}
 const authority={inspect:async b=>({...attest(b),allowed:!revoked&&!redeemed}),redeem:async b=>{
   redeemCalls++;if(redeemed||revoked)return {allowed:false};redeemed=true;return {...attest(b),redeemed:true}},
   confirm:async b=>({...attest(b),allowed:!revoked&&redeemed}),...overrides.authority};
 const service=createSmartReplyService({coordinator:createSharedTaskCoordinator(rpc),authority,
  generateDraft:async(r,s)=>{workerCalls++;assert.deepEqual(Object.keys(r).sort(),['instruction','language','length','operation','preview','requestId','tone','untrusted','version']);
   assert.ok(s instanceof AbortSignal);return overrides.worker?overrides.worker(r,s):{terminal:true,response:wire}}});
 const run=(extra={})=>service({identity:{ownerId:uid,sessionId:sid,profile:'monika'},grantId:gid,deadline:Date.now()+14000,request,signal:new AbortController().signal,...extra});
 const search=()=>admitSearchTask({rpc,ownerId:uid,profile:'zsolt',requestId:sid,signal:new AbortController().signal,authorize:async()=>true});
 return {run,search,held:()=>held,calls:()=>workerCalls,redeems:()=>redeemCalls,revoke:()=>{revoked=true}};
}
test('search blocks reply; busy does not redeem grant or dispatch; manual retry succeeds',async()=>{
 const x=fixture(),g=await x.search();const branch=g.activity.begin();
 assert.equal((await x.run()).code,'busy');assert.equal(x.redeems(),0);assert.equal(x.calls(),0);
 branch.finish({terminal:true});assert.equal((await g.finish()).ok,true);
 assert.deepEqual(await x.run(),{ok:true,response:wire});assert.equal(x.calls(),1);assert.equal(x.held(),null);
 assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),1);
});
test('reply blocks other profile search until verified terminal response',async()=>{
 let enter,finish;const started=new Promise(r=>enter=r);
 const x=fixture({worker:()=>{enter();return new Promise(r=>finish=r)}});
 const pending=x.run();await started;
 assert.equal((await x.search()).code,'busy');finish({terminal:true,response:wire});
 assert.equal((await pending).ok,true);const g=await x.search();assert.equal(g.ok,true);await g.finish();
});
test('wrong scope, missing policy and paid entitlement fail before dispatch',async()=>{
 for(const patch of [b=>({...b,profile:'zsolt',allowed:true,policy}),b=>({...b,allowed:true,policy:{...policy,creditUse:true}}),b=>({...b,allowed:true,policy:{...policy,maxCostFt:1}}),b=>({...b,allowed:true,policy:Object.create(policy)})]){
  const x=fixture({authority:{inspect:async b=>patch(b)}});assert.equal((await x.run()).code,'denied');assert.equal(x.calls(),0);assert.equal(x.redeems(),0);
 }
});
test('invalid request and expired deadline fail closed',async()=>{
 const x=fixture();assert.equal((await x.run({request:{...request,history:[]}})).code,'invalid_request');
 assert.equal((await x.run({deadline:Date.now()-1})).code,'denied');assert.equal(x.calls(),0);
});
test('derived facts are recomputed server-side and no identity leaks to worker',async()=>{
 const x=fixture({worker:r=>{assert.deepEqual(r.untrusted.facts,request.untrusted.facts);return {terminal:true,response:wire}}});
 assert.equal((await x.run({request:{...request,untrusted:{message:request.untrusted.message,facts:{dates:['invented']}}}})).ok,true);
});
test('revocation after generation drops response and frees confirmed terminal slot',async()=>{
 let x;x=fixture({worker:()=>{x.revoke();return {terminal:true,response:wire}}});
 assert.equal((await x.run()).code,'denied');assert.equal(x.held(),null);
});
test('invalid Lilli result is rejected; unknown provider state retains global slot',async()=>{
 const x=fixture({worker:()=>({terminal:true,response:{...wire,draft:'Visit https://example.invalid'}})});
 assert.equal((await x.run()).code,'invalid_response');assert.equal(x.held(),null);
 for(const worker of [()=>({terminal:false}),()=>{throw Error('private data')}]){
  const y=fixture({worker});assert.equal((await y.run()).code,'terminal_unverified');assert.ok(y.held());
  assert.equal((await y.search()).code,'busy');
 }
});
test('cancelled in-flight request never frees slot before worker termination',async()=>{
 const ctrl=new AbortController();let enter,finish;const started=new Promise(r=>enter=r);
 const x=fixture({worker:()=>{enter();return new Promise(r=>finish=r)}});
 const pending=x.run({signal:ctrl.signal});await started;ctrl.abort();assert.equal((await x.search()).code,'busy');
 finish({terminal:true,response:wire});assert.equal((await pending).code,'cancelled');assert.equal(x.held(),null);
});
test('no approved worker or authority means no generation',async()=>{
 assert.deepEqual(await createSmartReplyService()(),{ok:false,code:'unavailable'});
});
