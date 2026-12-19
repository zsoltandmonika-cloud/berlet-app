import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeScope,canonicalScope,lockScope,authorizeOperation,parkChange} from './scope-guardian.mjs';
const draft=()=>({missionId:'mission-1',projectId:'project-1',revision:1,name:'Synthetic mission',objective:'Improve sample',inScope:'Sample branch',outOfScope:'Production',acceptanceCriteria:'Tests pass',instructions:'No cost',engine:'hybrid',extraBudgetHuf:0,milestones:[{id:'m1',name:'Test',expectedOutcome:'Verified result'}],resources:[{projectId:'project-1',provider:'github',resourceId:'sample/repo:feature',read:true,write:true}]});
const approval=d=>({verified:true,decision:'approve',approvalId:'approval-1',approvedBy:'owner-1',approvedAt:100,canonical:canonicalScope(d)});
const locked=()=>{const d=draft();return lockScope(d,approval(d))};
const op=()=>({id:'op-1',missionId:'mission-1',projectId:'project-1',revision:1,milestoneId:'m1',provider:'github',resourceId:'sample/repo:feature',action:'write',destructive:false,permissionChange:false});
const evidence=l=>({scopeCanonical:l.canonical,operationId:'op-1',withinApprovedTask:true,costVerified:true,incrementalCostHuf:0,spentHuf:0,grant:{...l.scope.resources[0],verified:true,revoked:false,issuedAt:100,expiresAt:200}});
const check=(patch={},ev={},expected='AUTHORIZED')=>{const l=locked();assert.equal(authorizeOperation(l,{...op(),...patch},{...evidence(l),...ev},150).reason,expected)};
const fixtures=[
 ['canonical deterministic',()=>assert.equal(canonicalScope(draft()),canonicalScope(draft()))],
 ['immutable snapshot',()=>{const d=draft(),l=lockScope(d,approval(d));d.milestones[0].name='Changed';assert.equal(l.scope.milestones[0].name,'Test');assert.equal(Object.isFrozen(l.scope.milestones[0]),true)}],
 ['approval required',()=>assert.throws(()=>lockScope(draft(),null))],
 ['unverified approval denied',()=>{const d=draft();assert.throws(()=>lockScope(d,{...approval(d),verified:false}))}],
 ['changed criteria invalidate approval',()=>{const d=draft(),a=approval(d);d.acceptanceCriteria='Less strict';assert.throws(()=>lockScope(d,a))}],
 ['changed revision invalidates approval',()=>{const d=draft(),a=approval(d);d.revision++;assert.throws(()=>lockScope(d,a))}],
 ['positive budget rejected',()=>assert.throws(()=>normalizeScope({...draft(),extraBudgetHuf:1}))],
 ['cross project resource rejected',()=>{const d=draft();d.resources[0].projectId='other';assert.throws(()=>normalizeScope(d))}],
 ['wildcard rejected',()=>{const d=draft();d.resources[0].resourceId='*';assert.throws(()=>normalizeScope(d))}],
 ['duplicate resources rejected',()=>{const d=draft();d.resources.push({...d.resources[0]});assert.throws(()=>normalizeScope(d))}],
 ['fully evidenced operation authorized',()=>check()],
 ['wrong mission blocked',()=>check({missionId:'other'}, {},'OUT_OF_SCOPE')],
 ['wrong project blocked',()=>check({projectId:'other'}, {},'OUT_OF_SCOPE')],
 ['wrong revision blocked',()=>check({revision:2}, {},'OUT_OF_SCOPE')],
 ['wrong milestone blocked',()=>check({milestoneId:'other'}, {},'OUT_OF_SCOPE')],
 ['wrong resource blocked',()=>check({resourceId:'sample/repo:main'}, {},'OUT_OF_SCOPE')],
 ['unsupported action blocked',()=>check({action:'delete'}, {},'REVIEW_REQUIRED')],
 ['destructive write blocked',()=>check({destructive:true}, {},'REVIEW_REQUIRED')],
 ['permission escalation blocked',()=>check({permissionChange:true}, {},'REVIEW_REQUIRED')],
 ['missing task review blocked',()=>check({}, {withinApprovedTask:false},'TASK_REVIEW_REQUIRED')],
 ['unrelated task evidence blocked',()=>check({}, {operationId:'other'},'TASK_REVIEW_REQUIRED')],
 ['unknown cost blocked',()=>check({}, {costVerified:false},'BUDGET_BLOCKED')],
 ['positive cost blocked',()=>check({}, {incrementalCostHuf:1},'BUDGET_BLOCKED')],
 ['negative cost blocked',()=>check({}, {incrementalCostHuf:-1},'BUDGET_BLOCKED')],
 ['prior spending blocked',()=>check({}, {spentHuf:1},'BUDGET_BLOCKED')],
 ['missing grant blocked',()=>check({}, {grant:null},'ACCESS_DENIED')],
 ['read-only grant blocks write',()=>{const l=locked();check({}, {grant:{...evidence(l).grant,write:false}},'ACCESS_DENIED')}],
 ['tampered scope blocked',()=>{const l=locked();assert.equal(authorizeOperation({...l,scope:{...l.scope,objective:'Changed'}},op(),evidence(l),150).reason,'SCOPE_UNVERIFIED')}],
 ['change parked without applying',()=>{const l=locked(),c=parkChange(l,{id:'cr-1',description:'New feature',requestedAt:120});assert.equal(c.applied,false);assert.equal(c.status,'parked');assert.equal(l.scope.revision,1)}],
 ['empty acceptance criteria rejected',()=>assert.throws(()=>normalizeScope({...draft(),acceptanceCriteria:''}))]
];for(const [name,fn] of fixtures)test(name,fn);
