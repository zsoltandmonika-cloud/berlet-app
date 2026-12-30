import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {runPlanProtocol,planThreadParams,localArgs,MODEL} from './codex-plan-source-adapter.mjs';
const now=1800000000000,email='owner@example.invalid',cwd='/tmp/synthetic-fixture',account={type:'chatgpt',planType:'plus',email};
const quota=()=>({ordinaryUsageAllowed:true,rateLimits:{limitId:'codex',primary:{windowDurationMins:300,usedPercent:2,resetsAt:now/1000+3600},secondary:{windowDurationMins:10080,usedPercent:4,resetsAt:now/1000+604800},credits:{hasCredits:false,unlimited:false,balance:'0'},spendControlReached:false}});
const goodThread={thread:{id:'thr-fixture'},model:MODEL,modelProvider:'openai',approvalPolicy:'never',serviceTier:'default',activePermissionProfile:{id:'fixture-only',extends:null},isolatedDynamicTools:true};
const source='export function sum(a,b){return a+b;}';
const proof=()=>({missionApproved:true,independentQaReady:true,costPolicyVerified:true,autoReloadDisabled:true,expiresAt:now+60000});
function fixture({thread=goodThread,after=account,credits,postCredits,tool=false,malformed=false,request=false,reroute=false,notice=null,identityChange=false,postNotice=null}={}){
 const c=new EventEmitter();c.stdout=new PassThrough();c.stderr=new PassThrough();c.calls=[];c.kill=()=>true;
 const emit=m=>c.stdout.write(JSON.stringify(m)+'\n');
 c.stdin=new Writable({write(chunk,enc,cb){
  const m=JSON.parse(chunk.toString());c.calls.push(m);
  queueMicrotask(()=>{
   if(m.id===undefined)return;
   const q=quota();if(m.id===4&&credits)q.rateLimits.credits=credits;if(m.id===8&&postCredits)q.rateLimits.credits=postCredits;
   const result=m.id===1?{ok:true}:m.id===2?{account}:m.id===3?thread:m.id===4||m.id===8?q:m.id===5||m.id===9?{account:after}:{turn:{id:'turn-fixture'}};
   if(m.id===2&&notice)emit({method:'account/updated',params:{reason:notice==='switch'?null:notice}});
   if(m.id===2||m.id===5||m.id===9){result.userId=m.id!==2&&identityChange?'other-fixture':'owner-fixture';result.workspaceRouting={chatgptAccountId:'fixture-workspace'};}
   emit({id:m.id,result});
   if(m.id===6){
    if(postNotice)return emit({method:'account/updated',params:{reason:postNotice}});
    if(request)return emit({id:99,method:'item/commandExecution/requestApproval'});
    if(reroute)return emit({method:'model/rerouted',params:{}});
    const p={threadId:'thr-fixture',turnId:'turn-fixture'};
    if(tool)return emit({method:'item/started',params:{...p,item:{type:'commandExecution'}}});
    emit({method:'item/completed',params:{...p,item:{type:'agentMessage',phase:'final_answer',text:malformed?'bad':JSON.stringify({source})}}});
    emit({method:'thread/tokenUsage/updated',params:{...p,tokenUsage:{total:{totalTokens:321}}}});
    emit({method:'turn/completed',params:{...p,turn:{id:'turn-fixture',status:'completed'}}});
   }
  });cb()
 }});
 return c;
}
const run=(child,extra={})=>runPlanProtocol(child,{cwd,expectedEmail:email,now:()=>now,...extra});
const live={dryRun:false,taskPrompt:'Fixture source request only.',authorize:proof};
test('exact host-verified isolated profile, explicit standard speed and no capability roots',()=>{
 const p=planThreadParams(cwd);assert.equal(p.approvalPolicy,'never');assert.equal(p.serviceTier,'default');assert.deepEqual(p.environments,[]);assert.ok(!('selectedCapabilityRoots' in p));assert.equal(p.isolatedDynamicTools,true);
 assert.ok(localArgs(cwd).includes('forced_login_method="chatgpt"'));assert.ok(!localArgs(cwd).join(' ').includes('ACCESS_TOKEN'));
});
test('dry run checks account, thread policy and allowance; no inference',async()=>{
 const c=fixture(),r=await run(c);assert.equal(r.status,'THREAD_PREFLIGHT_PASS');assert.equal(r.inferenceDispatched,false);assert.equal(r.usage.windows.fiveHour.remainingPercent,98);assert.ok(!JSON.stringify(r).includes(email));
 assert.deepEqual(c.calls.map(m=>m.method),['initialize','initialized','account/read','thread/start','account/rateLimits/read','account/read']);
});
test('each policy mismatch blocks before turn',async()=>{
 for(const patch of [{approvalPolicy:'on-request'},{modelProvider:'other'},{model:'other'},{serviceTier:'fast'},{isolatedDynamicTools:false},{activePermissionProfile:{id:'other',extends:null}}]){
  const c=fixture({thread:{...goodThread,...patch}});await assert.rejects(run(c,live),/CODEX_POLICY_NOT_CONFIRMED/);assert.ok(!c.calls.some(m=>m.method==='turn/start'));
 }
});
test('account changes, paid credits and absent durable approval block before turn',async()=>{
 for(const [opts,over] of [[{after:{...account,email:'other@example.invalid'}},{}],[{credits:{hasCredits:true,unlimited:false,balance:'1'}},{}],[{},{authorize:()=>null}],[{},{authorize:()=>({...proof(),autoReloadDisabled:false})}],[{},{authorize:()=>({...proof(),expiresAt:now})}]]){
  const c=fixture(opts);await assert.rejects(run(c,{...live,...over}));assert.ok(!c.calls.some(m=>m.method==='turn/start'));
 }
});
test('single synthetic turn returns source not executed, pending QA and unverified cost',async()=>{
 const c=fixture(),r=await run(c,live);assert.equal(r.source,source);assert.equal(r.tokenUsage,321);assert.equal(r.independentQa,'PENDING');assert.equal(r.incrementalCost,'UNVERIFIED');assert.equal(c.calls.filter(m=>m.method==='turn/start').length,1);assert.equal(c.calls.at(-1).method,'account/read');
});
test('tool attempt, approval request, reroute, malformed output and paid post-state hold without retry',async()=>{
 for(const opts of [{tool:true},{request:true},{reroute:true},{malformed:true},{postCredits:{hasCredits:true,unlimited:false,balance:'1'}}]){
  const c=fixture(opts);await assert.rejects(run(c,live),e=>e.dispatched===true);assert.equal(c.calls.filter(m=>m.method==='turn/start').length,1);
 }
});

test('documented startup workspaceRoutingReady is not an account switch',async()=>{
 const c=fixture({notice:'workspaceRoutingReady'}),r=await run(c);assert.equal(r.status,'THREAD_PREFLIGHT_PASS');assert.equal(r.inferenceDispatched,false);
 assert.equal(c.calls.filter(m=>m.method==='account/read').length,2);
});
test('real account update, unknown reason and changed canonical identity fail closed',async()=>{
 for(const opts of [{notice:'switch'},{notice:'unknown'},{notice:'workspaceRoutingReady',identityChange:true}]){
  const c=fixture(opts);await assert.rejects(run(c,live));assert.ok(!c.calls.some(m=>m.method==='turn/start'));
 }
});
test('even routing readiness after dispatch blocks and never retries',async()=>{
 const c=fixture({postNotice:'workspaceRoutingReady'});await assert.rejects(run(c,live),e=>e.dispatched===true&&e.message.startsWith('CODEX_ACCOUNT_UPDATE_HOLD_STAGE_'));assert.equal(c.calls.filter(m=>m.method==='turn/start').length,1);
});
