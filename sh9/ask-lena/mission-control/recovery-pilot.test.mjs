import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflow} from './workflow-state.mjs';
import {runRecoveryPilot} from './recovery-pilot.mjs';
const branch='feature/sho-mc002-travel-redesign';
const valid={authenticated:true,supportedRuntime:true,planEntitlement:true,zeroExtraCost:true,liveTestPassed:true};
const commit='a'.repeat(40), proof='b'.repeat(40);
function fixture({eligible=true,fail=false,uncertain=false}={}){
 let state=createWorkflow({id:'MC-002',milestoneIds:['inventory','golden','root'],createdAt:1000}),now=1000,dispatch=0,checks=0,locked=false;
 const records=[];
 const store={
  async withLease(m,fn){assert.equal(m,'MC-002');assert.equal(locked,false);locked=true;try{return await fn('lease')}finally{locked=false}},
  async load(m,l){assert.equal(l,'lease');return state},
  async compareAndSwap({lease,expectedVersion,next,proof}){assert.equal(locked,true);assert.equal(lease,'lease');assert.equal(expectedVersion,state.version);state=next;records.push({status:state.status,proof})}
 };
 const adapter={
  async authorize(){return {engine:'codex',scopeLocked:true,extraBudgetHuf:0,branch,evidence:{codex:eligible?valid:{...valid,liveTestPassed:false}}}},
  async execute({branch:b,idempotencyKey}){assert.equal(b,branch);assert.match(idempotencyKey,/^MC-002:/);dispatch++;if(uncertain)throw Error('connection lost');return {branch,commit,scopeVerified:true,changed:true}},
  async verify(){checks++;return {independent:true,scopeVerified:true,commit,evidence:proof,result:fail?'fail':'pass'}}
 };
 return {store,adapter,clock:()=>++now,records,get:()=>({state,dispatch,checks})};
}
test('three synthetic cycles advance with atomic evidence',async()=>{
 const f=fixture(),r=await runRecoveryPilot(f);
 assert.equal(r.outcome,'completed');assert.equal(r.cycles,3);
 assert.equal(f.get().dispatch,3);assert.equal(f.get().checks,3);
 assert.deepEqual(f.records.map(x=>x.status),['running','testing','running','testing','running','testing','completed']);
 assert.equal(f.records.filter(x=>x.proof?.evidence===proof).length,3);
});
test('unverified engine never dispatches',async()=>{
 const f=fixture({eligible:false}),r=await runRecoveryPilot(f);
 assert.equal(r.outcome,'ENGINE_OR_SCOPE_UNVERIFIED');assert.equal(f.get().dispatch,0);assert.equal(f.records.length,0);
});
test('failed independent verification stops autonomous progression',async()=>{
 const f=fixture({fail:true}),r=await runRecoveryPilot(f);
 assert.equal(r.outcome,'blocked');assert.equal(r.cycles,1);assert.equal(f.get().dispatch,1);assert.equal(f.get().state.index,0);
});
test('uncertain execution blocks without retry',async()=>{
 const f=fixture({uncertain:true}),r=await runRecoveryPilot(f);
 assert.equal(r.outcome,'blocked');assert.equal(r.cycles,0);assert.equal(f.get().dispatch,1);assert.equal(f.get().checks,0);
 assert.equal((await runRecoveryPilot(f)).outcome,'NOT_SAFE_TO_DISPATCH');assert.equal(f.get().dispatch,1);
});
test('bounded batch resumes only after verified safe boundary',async()=>{
 const f=fixture();assert.equal((await runRecoveryPilot({...f,maxCycles:1})).cycles,1);
 assert.equal((await runRecoveryPilot(f)).cycles,2);assert.equal(f.get().state.status,'completed');
});
test('rejects invalid cycle budget',async()=>{await assert.rejects(runRecoveryPilot({...fixture(),maxCycles:4}),/INVALID_PILOT/)});
