import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplyGrantAuthority} from './reply-grant-authority.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const contextTag='ab'.repeat(32);
const policy={draftOnly:true,permitted:true,mailConsent:true,generationEntitled:true,budgetAuthorized:true,maxCostFt:0,zeroIncrementalCost:true,
 creditUse:false,paidFallback:false,autoPurchase:false,autoReset:false,retries:0,tools:false,externalContext:false,retention:false,training:false,contentLogging:false};
const context=()=>({ownerId:a,sessionId:b,profile:'zsolt',requestId:a,operation:'generate',version:'MAIL_ASSISTED_REPLY_V1',deadline:Date.now()+14000});
function fixture(verifyContext=async()=>({allowed:true,contextTag,policy})){
 let calls=[];
 const authority=createReplyGrantAuthority({verifyContext,rpc:async(name,p)=>{
  assert.equal(name,'sho_reply_grant_v1');calls.push(p);
  assert.deepEqual(Object.keys(p).sort(),['p_context','p_deadline','p_grant','p_op','p_operation','p_profile','p_request','p_session','p_uid']);
  assert.equal(p.p_context,contextTag);return {ok:true,grantId:c};
 }});
 return {authority,calls};
}
test('missing verifier denies, no client policy or context can enable it',async()=>{
 const x=createReplyGrantAuthority({rpc:async()=>{throw Error('must not call')}});
 assert.deepEqual(await x.issue({...context(),policy,contextTag}),{allowed:false});
});
test('issue, inspect, redeem, confirm bind exact server scope; no raw mail or context proof returned',async()=>{
 const x=fixture(),base=context(),issued=await x.authority.issue({...base,body:'private',contextTag:'client'});
 assert.equal(issued.allowed,true);assert.equal(issued.grantId,c);assert.equal(Object.hasOwn(issued,'contextTag'),false);
 const binding={...base,grantId:c};
 assert.equal((await x.authority.inspect(binding)).allowed,true);
 assert.equal((await x.authority.redeem(binding)).redeemed,true);
 assert.equal((await x.authority.confirm(binding)).allowed,true);
 assert.deepEqual(x.calls.map(p=>p.p_op),['issue','inspect','redeem','confirm']);
});
test('paid, absent, inherited or malformed policy/context proof deny before RPC',async()=>{
 for(const v of [{allowed:true,contextTag,policy:{...policy,creditUse:true}},{allowed:true,contextTag,policy:Object.create(policy)},
   {allowed:true,contextTag:'invalid',policy},{allowed:false,contextTag,policy}]){
  const x=fixture(async()=>v);assert.equal((await x.authority.issue(context())).allowed,false);assert.equal(x.calls.length,0);
 }
});
test('expired, missing grant, wrong operation and identity are denied',async()=>{
 const x=fixture();assert.equal((await x.authority.issue({...context(),deadline:Date.now()-1})).allowed,false);
 assert.equal((await x.authority.inspect(context())).allowed,false);
 assert.equal((await x.authority.issue({...context(),ownerId:'x'})).allowed,false);
 assert.equal((await x.authority.issue({...context(),operation:'send'})).allowed,false);
 assert.equal(x.calls.length,0);
});
