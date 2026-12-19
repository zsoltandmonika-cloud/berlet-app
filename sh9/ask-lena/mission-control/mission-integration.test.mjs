// M7: synthetic cross-module tests. No provider, database, network or actual execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import {engineEligibility} from './engine-policy.mjs';
import {createRegistry} from './project-registry.mjs';
import {createWorkflow,transition,replay} from './workflow-state.mjs';
import {canonicalScope,lockScope,authorizeOperation,parkChange} from './scope-guardian.mjs';
import {deriveMonitoring} from './mission-monitor.mjs';
import {createConversation,appendEntry,readConversation} from './mission-chat.mjs';
function setup(){
 const registry=createRegistry(),p=registry.add('Synthetic A'),other=registry.add('Synthetic B');
 const r=registry.request(p.id,'github','example/repo:feature',true,true).requests[0];
 const draft={missionId:'mission-1',projectId:p.id,revision:1,name:'Synthetic mission',objective:'Test sample',inScope:'Feature branch only',outOfScope:'Main branch',acceptanceCriteria:'Tests pass',instructions:'No cost',engine:'hybrid',extraBudgetHuf:0,milestones:[{id:'one',name:'Test',expectedOutcome:'Validated result'}],resources:[r]};
 const locked=lockScope(draft,{verified:true,decision:'approve',approvalId:'approval-1',approvedBy:'owner-1',approvedAt:100,canonical:canonicalScope(draft)});
 const cfg={id:draft.missionId,milestoneIds:locked.scope.milestones.map(m=>m.id),createdAt:100};
 const op={id:'op-1',missionId:draft.missionId,projectId:p.id,revision:1,milestoneId:'one',provider:r.provider,resourceId:r.resourceId,action:'write',destructive:false,permissionChange:false};
 const ev={scopeCanonical:locked.canonical,operationId:op.id,withinApprovedTask:true,costVerified:true,incrementalCostHuf:0,spentHuf:0,grant:{...r,verified:true,revoked:false,issuedAt:100,expiresAt:200}};
 const actor={id:'owner-1',role:'owner',verified:true,projectId:p.id,missionId:draft.missionId};
 const msg={id:'msg-1',projectId:p.id,missionId:draft.missionId,kind:'change_request',to:'both',body:'Include main branch',at:120,expectedVersion:0};
 return {registry,p,other,locked,cfg,op,ev,actor,msg};
}
const step=(s,type,at)=>transition(s,{id:'event-'+s.version,type,at,expectedVersion:s.version});
test('approved scope and permission cannot substitute for engine eligibility',()=>{const x=setup();assert.equal(authorizeOperation(x.locked,x.op,x.ev,150).allowed,true);assert.equal(engineEligibility(x.locked.scope.engine,{}).allowed,false)});
test('request planning never confers an actual grant',()=>{const x=setup();assert.equal(authorizeOperation(x.locked,x.op,{...x.ev,grant:null},150).allowed,false)});
test('cross-project scope and messages remain separate',()=>{const x=setup();assert.equal(authorizeOperation(x.locked,{...x.op,projectId:x.other.id},x.ev,150).allowed,false);assert.throws(()=>readConversation(createConversation({...x.actor,createdAt:100}),{...x.actor,projectId:x.other.id}))});
test('chat change request has no scope or lifecycle side effect',()=>{const x=setup(),s=step(createWorkflow(x.cfg),'start',110);const l=appendEntry(createConversation({...x.actor,createdAt:100}),x.msg,x.actor);assert.equal(l.entries[0].status,'parked');assert.equal(l.entries[0].executionEffect,'none');assert.equal(s.status,'running');assert.equal(x.locked.scope.revision,1);assert.equal(authorizeOperation(x.locked,{...x.op,resourceId:'example/repo:main'},x.ev,150).allowed,false)});
test('parked changes preserve acceptance criteria',()=>{const x=setup(),c=parkChange(x.locked,{id:'cr-1',description:'Lower criteria',requestedAt:120});assert.equal(c.applied,false);assert.equal(x.locked.scope.acceptanceCriteria,'Tests pass')});
test('revoked or expired provider evidence blocks work despite locked scope',()=>{const x=setup();assert.equal(authorizeOperation(x.locked,x.op,{...x.ev,grant:{...x.ev.grant,revoked:true}},150).allowed,false);assert.equal(authorizeOperation(x.locked,x.op,x.ev,200).allowed,false)});
test('observed workflow progress and recovered state agree after replay',()=>{const x=setup();let s=createWorkflow(x.cfg);for(const [type,at] of [['start',110],['block',120],['recover',130],['begin_test',140],['test_pass',150]])s=step(s,type,at);const restored=replay(x.cfg,s.events),m=deriveMonitoring(x.cfg,s.events,170);assert.deepEqual(restored,s);assert.equal(m.status,s.status);assert.equal(m.progressPercent,100);assert.equal(m.elapsedMs,50);assert.equal(m.blockedMs,10);assert.equal(m.activeMs,30)});
test('paused workflow keeps receiving messages without advancing progress',()=>{const x=setup();let s=step(step(createWorkflow(x.cfg),'start',110),'pause',115);const l=appendEntry(createConversation({...x.actor,createdAt:100}),x.msg,x.actor);assert.equal(l.version,1);const m=deriveMonitoring(x.cfg,s.events,140);assert.equal(m.status,'paused');assert.equal(m.activeMs,5);assert.equal(m.progressPercent,0)});
