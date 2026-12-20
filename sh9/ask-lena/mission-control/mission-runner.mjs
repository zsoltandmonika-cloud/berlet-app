// Durable single-owner runner for a separately authorized, trusted host adapter.
// No client-provided grants, model-generated shell commands, or fabricated test receipts.
import {randomUUID} from 'node:crypto';
import {engineEligibility} from './engine-policy.mjs';
import {authorizeOperation,canonicalScope} from './scope-guardian.mjs';
import {transition} from './workflow-state.mjs';

const err=(code,status=409)=>Object.assign(Error(code),{status});
const ref=x=>typeof x==='string'&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(x);
const terminal=new Set(['completed','failed','stopped']);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;
const mission=(s,id)=>{const m=own(s.missions,id);if(!m)throw err('MISSION_NOT_FOUND',404);return m};
function requested(project,scope){
 return !!project&&scope.resources.every(r=>(project.requests??[]).some(a=>a.projectId===scope.projectId&&a.provider===r.provider&&a.resourceId===r.resourceId&&(!r.read||a.read)&&(!r.write||a.write)));
}
function locked(m,project){
 return !!m.locked&&m.locked.canonical===canonicalScope(m.scope)&&m.scope.extraBudgetHuf===0&&requested(project,m.scope);
}
export function recoverInterrupted(store){
 return store.transact(s=>{
  let count=0;
  for(const m of Object.values(s.missions)){
   if(['running','testing'].includes(m.workflow.status)){
    // No claim that an operation continued after the last durable checkpoint.
    const checkpoint=Number.isSafeInteger(m.execution?.at)&&m.execution.at>=m.workflow.updatedAt&&m.execution.at<=Date.now()?m.execution.at:m.workflow.updatedAt;
    m.workflow=transition(m.workflow,{id:randomUUID(),type:'block',at:checkpoint,expectedVersion:m.workflow.version});
    m.execution={phase:'uncertain',reason:'HOST_RESTART_RECONCILIATION_REQUIRED',at:m.workflow.updatedAt};count++;
   }
  }
  return count;
 });
}
export function createMissionRunner({store,runtime,clock=Date.now}={}){
 let active=null,closing=false;
 const connected=!!runtime&&['prepare','execute','verify'].every(k=>typeof runtime[k]==='function');
 function record(id,type,proof=null,execution=null){
  return store.transact(s=>{
   const m=mission(s,id),at=Math.max(clock(),m.workflow.updatedAt);
   m.workflow=transition(m.workflow,{id:randomUUID(),type,at,expectedVersion:m.workflow.version});
   m.execution=execution;
   if(type==='pause'||terminal.has(m.workflow.status))m.control=null;
   if(proof){m.receipts??=[];m.receipts.push({at,type,...proof})}
   return m;
  });
 }
 function block(id,reason){
  const m=store.read(s=>mission(s,id));
  if(['running','testing'].includes(m.workflow.status))record(id,'block',null,{phase:'uncertain',reason,at:clock()});
 }
 function current(id){return store.read(s=>{const m=mission(s,id);return {m,project:own(s.projects,m.scope.projectId)}})}
 async function run(id){
  try{
   while(!closing){
    const {m,project}=current(id);
    if(m.workflow.status!=='running')return;
    if(m.control==='stop'){record(id,'stop');return}
    if(m.control==='pause'){record(id,'pause');return}
    if(!locked(m,project)){block(id,'SCOPE_OR_REQUEST_CHANGED');return}
    const milestone=m.scope.milestones[m.workflow.index];
    const opId=randomUUID();
    let prepared;
    try{prepared=await runtime.prepare({scope:m.scope,locked:m.locked,milestone,operationId:opId,workflowVersion:m.workflow.version})}catch{block(id,'ADAPTER_PREPARE_FAILED');return}
    const op=prepared?.operation;
    const fresh=current(id);
    if(fresh.m.control==='stop'){record(id,'stop');return}
    if(fresh.m.control==='pause'){record(id,'pause');return}
    if(fresh.m.workflow.version!==m.workflow.version||!locked(fresh.m,fresh.project)||!engineEligibility(m.scope.engine,prepared?.engineEvidence).allowed||op?.id!==opId||op?.milestoneId!==milestone.id||!authorizeOperation(m.locked,op,prepared?.evidence,clock()).allowed){block(id,'OPERATION_NOT_AUTHORIZED');return}
    // Persist intent BEFORE calling the adapter. An uncertain operation is never replayed.
    const executionStart=clock();
    store.transact(s=>{const x=mission(s,id);if(x.workflow.version!==m.workflow.version||x.control)throw err('CONTROL_CHANGED');x.execution={phase:'executing',operationId:opId,at:executionStart}});
    const result=await runtime.execute({scope:m.scope,operation:op,idempotencyKey:opId});
    const executionEnd=clock();
    if(result?.scopeVerified!==true||result?.operationId!==opId||!ref(result?.candidateRef)){block(id,'EXECUTION_RECEIPT_UNVERIFIED');return}
    record(id,'begin_test',{operationId:opId,candidateRef:result.candidateRef,measuredDevelopmentMs:Math.max(0,executionEnd-executionStart)},{phase:'testing',operationId:opId,at:clock()});
    const qaStart=clock();
    const checked=await runtime.verify({scope:m.scope,operation:op,candidateRef:result.candidateRef});
    const qaEnd=clock();
    if(checked?.independent!==true||checked?.scopeVerified!==true||checked?.candidateRef!==result.candidateRef||!ref(checked?.evidenceRef)||!['pass','fail'].includes(checked?.result)){block(id,'INDEPENDENT_QA_UNVERIFIED');return}
    const next=record(id,checked.result==='pass'?'test_pass':'test_fail',{operationId:opId,candidateRef:result.candidateRef,evidenceRef:checked.evidenceRef,independent:true,measuredTestingMs:Math.max(0,qaEnd-qaStart)});
    if(terminal.has(next.workflow.status))return;
    // A verified failed candidate is not silently retried by a model.
    if(checked.result==='fail'){block(id,'QA_FAILED_REVIEW_REQUIRED');return}
   }
   block(id,'HOST_SHUTDOWN');
  }catch{block(id,'OPERATION_UNCERTAIN')}
 }
 function launch(id){const promise=run(id).finally(()=>{if(active?.id===id)active=null});active={id,promise};return promise}
 return Object.freeze({
  connected,
  get active(){return active?.id??null},
  start(id,expectedVersion){
   if(!connected)throw err('M0_UNVERIFIED');
   if(closing||active)throw err('WORKER_BUSY');
   store.transact(s=>{
    const m=mission(s,id);if(m.workflow.version!==expectedVersion)throw err('VERSION_CONFLICT');
    if(!locked(m,own(s.projects,m.scope.projectId)))throw err('APPROVED_SCOPE_REQUIRED');
    if(m.workflow.status!=='queued')throw err('START_NOT_AVAILABLE');
    m.workflow=transition(m.workflow,{id:randomUUID(),type:'start',at:Math.max(clock(),m.workflow.updatedAt),expectedVersion});
    m.control=null;m.execution=null;
   });
   launch(id);
  },
  command(id,command,expectedVersion){
   if(!['pause','resume','stop'].includes(command))throw err('INVALID_COMMAND',400);
   if(command==='resume'){
    if(!connected||closing||active)throw err('WORKER_BUSY');
    store.transact(s=>{const m=mission(s,id);if(m.workflow.version!==expectedVersion)throw err('VERSION_CONFLICT');
     if(m.workflow.status!=='paused'||!locked(m,own(s.projects,m.scope.projectId)))throw err('RESUME_NOT_AVAILABLE');
     m.workflow=transition(m.workflow,{id:randomUUID(),type:'resume',at:Math.max(clock(),m.workflow.updatedAt),expectedVersion});m.control=null});
    launch(id);return;
   }
   store.transact(s=>{
    const m=mission(s,id);if(m.workflow.version!==expectedVersion)throw err('VERSION_CONFLICT');
    if(terminal.has(m.workflow.status))throw err('TERMINAL');
    if(['running','testing'].includes(m.workflow.status)){
     if(active?.id!==id)throw err('EXECUTION_STATE_UNCERTAIN');
     m.control=command;return;
    }
    if(command==='pause')throw err('PAUSE_NOT_AVAILABLE');
    if(m.execution?.phase==='uncertain')throw err('RECONCILIATION_REQUIRED');
    m.workflow=transition(m.workflow,{id:randomUUID(),type:'stop',at:Math.max(clock(),m.workflow.updatedAt),expectedVersion});m.control=null;
   });
  },
  async close(){closing=true;await active?.promise}
 });
}

// Sum only completed, server-measured adapter intervals; an interrupted phase is not estimated.
export function measuredIntervals(receipts=[]){
 const d=receipts.filter(r=>Number.isSafeInteger(r.measuredDevelopmentMs)&&r.measuredDevelopmentMs>=0);
 const t=receipts.filter(r=>Number.isSafeInteger(r.measuredTestingMs)&&r.measuredTestingMs>=0);
 return {developmentMs:d.length?d.reduce((a,r)=>a+r.measuredDevelopmentMs,0):null,testingMs:t.length?t.reduce((a,r)=>a+r.measuredTestingMs,0):null,developmentSamples:d.length,testingSamples:t.length};
}
