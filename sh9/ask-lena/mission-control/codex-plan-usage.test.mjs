import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {projectPlanUsage,gaugeWindow,assessPlanPreflight,inspectPlanUsage} from './codex-plan-usage.mjs';

const now=1800000000000;
const expectedEmail='fixture@example.invalid';
const account={type:'chatgpt',planType:'plus',email:expectedEmail,workspaceName:'Personal'};
const fixture=()=>({ordinaryUsageAllowed:true,rateLimits:{limitId:'codex',planType:'plus',primary:{usedPercent:2,windowDurationMins:300,resetsAt:now/1000+3600},secondary:{usedPercent:4,windowDurationMins:10080,resetsAt:now/1000+604800},credits:{hasCredits:false,unlimited:false,balance:'0'},spendControlReached:false}});
const project=(response=fixture(),before=account,after=account)=>projectPlanUsage({before,after,response,expectedEmail,observedAt:now});
const admit=s=>assessPlanPreflight(s,{now,autoReloadDisabled:true});
test('provider-derived two independent windows; no identity leakage',()=>{
 const s=project();assert.equal(s.status,'observed');assert.equal(s.windows.fiveHour.remainingPercent,98);assert.equal(s.windows.weekly.remainingPercent,96);
 assert.ok(!JSON.stringify(s).includes(expectedEmail));assert.deepEqual(admit(s),{preflightPassed:true,executionAuthorized:false,reasons:[]});
});
test('account or workspace changed; Free and API key rejected',()=>{
 for(const a of [{...account,email:'other@example.invalid'},{...account,workspaceName:'Other'},{...account,planType:'free'},{type:'apiKey'}])assert.equal(project(fixture(),account,a).status,'unavailable');
});
test('windows identified by provider duration, not position',()=>{
 const f=fixture();[f.rateLimits.primary,f.rateLimits.secondary]=[f.rateLimits.secondary,f.rateLimits.primary];assert.equal(project(f).windows.fiveHour.remainingPercent,98);
});
test('no invented window, reset, or percent',()=>{
 const f=fixture();f.rateLimits.secondary=null;f.rateLimits.primary.resetsAt=null;
 const s=project(f);assert.equal(s.windows.weekly,null);assert.equal(gaugeWindow(s,'fiveHour',now).status,'unknown');assert.equal(admit(s).preflightPassed,false);
});
test('unknown, out-of-range and duplicate windows fail closed',()=>{
 const f=fixture();f.rateLimits.primary.usedPercent=101;assert.equal(project(f).windows.fiveHour,null);
 f.rateLimits.primary.usedPercent=2;f.rateLimits.secondary.windowDurationMins=300;assert.equal(project(f).status,'unavailable');
});
test('stale, future or elapsed reset never displays automatic recovery',()=>{
 const s=project();assert.equal(gaugeWindow(s,'fiveHour',now+61000).remainingPercent,null);assert.equal(gaugeWindow(s,'fiveHour',now-1).status,'unknown');
 s.windows.fiveHour.resetAtMs=now;assert.equal(admit(s).preflightPassed,false);
});
test('reserve and RAG thresholds',()=>{
 for(const [used,status] of [[74,'healthy'],[75,'warning'],[90,'critical'],[100,'critical']]){
  const f=fixture();f.rateLimits.primary.usedPercent=used;const s=project(f);assert.equal(gaugeWindow(s,'fiveHour',now).status,status);assert.equal(admit(s).preflightPassed,used<75);
 }
});
test('explicit ordinary permission, zero credits, spend control and auto reload check required',()=>{
 const s=project();assert.equal(assessPlanPreflight(s,{now}).preflightPassed,false);
 for(const mutate of [f=>f.ordinaryUsageAllowed=null,f=>f.rateLimits.spendControlReached=null,f=>f.rateLimits.spendControlReached=true,f=>f.rateLimits.credits=null,f=>f.rateLimits.credits.hasCredits=true,f=>f.rateLimits.credits.unlimited=true,f=>f.rateLimits.credits.balance='1',f=>f.rateLimits.credits.balance=null]){
  const f=fixture();mutate(f);assert.equal(admit(project(f)).preflightPassed,false);
 }
});
test('unknown provider bucket and plan mismatch rejected',()=>{
 const f=fixture();f.rateLimits.limitId='other';assert.equal(project(f).status,'unavailable');f.rateLimits.limitId='codex';f.rateLimits.planType='free';assert.equal(project(f).status,'unavailable');
});
function fakeChild({after=account,fail=false,serverRequest=false}={}){
 const c=new EventEmitter();c.stdout=new PassThrough();c.stderr=new PassThrough();c.calls=[];c.kill=()=>true;
 c.stdin=new Writable({write(chunk,enc,cb){
  for(const l of chunk.toString().trim().split('\n')){
   const m=JSON.parse(l);c.calls.push(m.method);
   if(m.id===undefined)continue;
   const reply=serverRequest?{id:99,method:'approval/request'}:fail?{id:m.id,error:{code:-1,message:'raw secret-like text'}}:{id:m.id,result:m.id===1?{ok:true}:m.id===2?{account}:m.id===3?fixture():{account:after}};
   queueMicrotask(()=>c.stdout.write(JSON.stringify(reply)+'\n'));
  }cb();
 }});
 return c;
}
test('real protocol shape; read-only methods only; no turn or token requests',async()=>{
 const child=fakeChild();const s=await inspectPlanUsage(child,{expectedEmail,now:()=>now});assert.equal(s.status,'observed');
 assert.deepEqual(child.calls,['initialize','initialized','account/read','account/rateLimits/read','account/read']);
});
test('account switched during readback is rejected',async()=>{
 const s=await inspectPlanUsage(fakeChild({after:{...account,email:'another@example.invalid'}}),{expectedEmail,now:()=>now});assert.equal(s.status,'unavailable');
});
test('RPC error or server request fails without raw payload exposure',async()=>{
 for(const c of [fakeChild({fail:true}),fakeChild({serverRequest:true})]){
  const s=await inspectPlanUsage(c,{expectedEmail,now:()=>now});assert.equal(s.status,'unavailable');assert.ok(!JSON.stringify(s).includes('secret-like'));
 }
});
