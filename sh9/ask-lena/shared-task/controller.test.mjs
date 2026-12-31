import test from 'node:test';
import assert from 'node:assert/strict';
import {runSharedTask,createSharedTaskCoordinator} from './controller.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',fence='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ask={ownerId:a,requestId:a,profile:'zsolt',kind:'ask'};
const reply={ownerId:b,requestId:b,profile:'monika',kind:'smart_reply'};
const policy={mailConsent:true,generationEntitled:true,zeroIncrementalCost:true,creditUse:false,paidFallback:false,autoPurchase:false,autoReset:false,retries:0,tools:false,externalContext:false,retention:false,training:false,contentLogging:false,draftOnly:true};
const auth=async()=>({allowed:true,policy});
function fixture(){
 let held=null,starts=0;
 const rpc=async(name,p)=>{
  assert.equal(name,'sho_lena_shared_task_v1');
  assert.deepEqual(Object.keys(p).sort(),['p_fence','p_kind','p_op','p_profile','p_request','p_uid']);
  if(p.p_op==='acquire'){
   if(held)return {ok:false,code:'busy'};
   held={...p,p_fence:fence};return {ok:true,fence};
  }
  const same=held&&['p_uid','p_profile','p_kind','p_request','p_fence'].every(k=>held[k]===p[k]);
  if(!same)return {ok:false};
  held=null;return {ok:true};
 };
 const run=(scope,extra={})=>runSharedTask({scope,signal:new AbortController().signal,authorize:auth,
   coordinator:createSharedTaskCoordinator(rpc),execute:async()=>{starts++;return {terminal:true,value:'draft'}},...extra});
 return {run,held:()=>held,starts:()=>starts,rpc};
}
test('one slot across modules and profiles; busy request is not dispatched',async()=>{
 const x=fixture();let finish,entered;const started=new Promise(r=>entered=r);
 const pending=x.run(ask,{execute:()=>{entered();return new Promise(r=>finish=r)}});
 await started;assert.deepEqual(await x.run(reply),{ok:false,code:'busy'});
 assert.equal(x.starts(),0);finish({terminal:true,value:'search'});
 assert.equal((await pending).value,'search');assert.equal((await x.run(reply)).value,'draft');
 assert.equal(x.starts(),1);assert.equal(x.held(),null);
});
test('paid or inherited policy is denied without acquiring',async()=>{
 const x=fixture();for(const p of [{...policy,creditUse:true},Object.create(policy),{...policy,zeroIncrementalCost:false}]){
  assert.equal((await x.run(reply,{authorize:async()=>({allowed:true,policy:p})})).code,'denied');
  assert.equal(x.held(),null);
 }assert.equal(x.starts(),0);
});
test('revocation after acquiring releases before any dispatch',async()=>{
 const x=fixture();let n=0;assert.equal((await x.run(reply,{authorize:async()=>++n===1?{allowed:true,policy}:{allowed:false}})).code,'denied');
 assert.equal(x.held(),null);assert.equal(x.starts(),0);
});
test('abort before dispatch releases; abort in flight never starts a second job',async()=>{
 const x=fixture(),ctrl=new AbortController();let finish,entered;const started=new Promise(r=>entered=r);
 const pending=x.run(ask,{signal:ctrl.signal,execute:()=>{entered();return new Promise(r=>finish=r)}});
 await started;ctrl.abort();assert.equal((await x.run(reply)).code,'busy');
 finish({terminal:true,value:'discard'});assert.equal((await pending).code,'cancelled');
 assert.equal(x.held(),null);
 const early=new AbortController();early.abort();assert.equal((await x.run(reply,{signal:early.signal})).code,'cancelled');
});
test('unverified terminal state or exception quarantines slot; no timeout unlock',async()=>{
 for(const execute of [async()=>({terminal:false}),async()=>{throw Error('private data')}]) {
  const x=fixture();assert.equal((await x.run(ask,{execute})).code,'terminal_unverified');
  assert.equal((await x.run(reply)).code,'busy');assert.ok(x.held());
 }
});
test('wrong release fence or owner cannot clear lock',async()=>{
 const x=fixture(),c=createSharedTaskCoordinator(x.rpc);
 const g=await c.acquire(ask);assert.equal((await c.release(reply,g.fence)).ok,false);
 assert.equal((await c.release(ask,b)).ok,false);assert.ok(x.held());
 assert.equal((await c.release(ask,g.fence)).ok,true);
});
test('coordinator failure is fail closed, no execute or unsafe retry',async()=>{
 const x=fixture();assert.equal((await x.run(ask,{coordinator:{acquire:async()=>{throw Error('unknown')},release:async()=>({ok:true})}})).code,'coordinator_unknown');
 assert.equal(x.starts(),0);
});
test('release failure suppresses result',async()=>{
 const x=fixture();const c=createSharedTaskCoordinator(x.rpc);
 assert.equal((await x.run(ask,{coordinator:{acquire:c.acquire,release:async()=>({ok:false})}})).code,'coordinator_unknown');
 assert.ok(x.held());
});
