// Durable project orchestration. Trusted server adapters only. No implicit
// inference retry, release permission, or browser-provided evidence.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {isPlanExecutionAuthorized} from './project-plan-authorization.mjs';
import {randomUUID,createHash} from 'node:crypto';
const ids=['MC-002','MC-003'],phases=['M1','M2','M3','M4','M5','M6'];
const sha=x=>createHash('sha256').update(x).digest('hex');
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const reason=e=>/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'PROJECT_ADAPTER_UNCERTAIN';
export function createAutonomousController({directory,readApproval,readFunding,inspectMilestone,executeMilestone,requiresFunding=()=>true,now=Date.now}){
 guard([readApproval,readFunding,inspectMilestone,executeMilestone,requiresFunding,now].every(f=>typeof f==='function'),'TRUSTED_ORCHESTRATION_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const st=lstatSync(directory);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 const file=id=>{guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');return join(directory,id+'.json')};
 const sync=()=>{const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}};
 function load(id){
  const p=file(id);if(!existsSync(p))return null;
  const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<100000,'UNSAFE_ORCHESTRATION_STATE');
  const x=JSON.parse(readFileSync(p,'utf8'));guard(typeof x.payload==='string'&&sha(x.payload)===x.sha256,'ORCHESTRATION_STATE_CORRUPT');
  const v=JSON.parse(x.payload);guard(v.requestId===id&&v.version===1&&v.releaseAuthorized===false&&v.productionWrites===false&&Number.isSafeInteger(v.revision)&&Array.isArray(v.receipts)&&v.receipts.length<=6&&v.receipts.every((r,i)=>r.phase===phases[i]&&hash(r.evidenceSha256))&&(!v.pendingQa||(v.pendingQa.phase===phases[v.receipts.length]&&hash(v.pendingQa.candidateSha256)))&&(!v.pendingQa||!v.operation),'INVALID_ORCHESTRATION_STATE');return v;
 }
 function save(v){
  const payload=JSON.stringify(v),tmp=join(directory,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{writeFileSync(fd,JSON.stringify({payload,sha256:sha(payload)}));fsyncSync(fd)}finally{closeSync(fd)}
  try{renameSync(tmp,file(v.requestId));sync()}finally{if(existsSync(tmp))unlinkSync(tmp)}
 }
 async function locked(id,fn){
  const path=file(id)+'.lock';let fd;try{fd=openSync(path,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('ORCHESTRATION_LOCKED_REVIEW_REQUIRED');throw e}
  try{return await fn()}finally{closeSync(fd);unlinkSync(path);sync()}
 }
 function update(v,fields){const x={...v,...fields,revision:v.revision+1,updatedAt:now()};save(x);return x}
 async function approval(id){
  const a=await readApproval(id);
  guard(a?.requestId===id&&a.approved===true&&a.autoContinue===true&&a.budgetHuf===0&&hash(a.registryDigest)&&hash(a.executionDigest)&&git(a.baseCommit),'AUTONOMOUS_APPROVAL_NOT_VERIFIED');
  return {registryDigest:a.registryDigest,executionDigest:a.executionDigest,baseCommit:a.baseCommit};
 }
 async function fresh(v){const a=await approval(v.requestId);guard(Object.keys(a).every(k=>a[k]===v[k]),'ORCHESTRATION_INPUT_CHANGED')}
 function bound(v,phase,e){
  return e?.requestId===v.requestId&&e.phase===phase&&e.registryDigest===v.registryDigest&&e.executionDigest===v.executionDigest&&e.baseCommit===v.baseCommit&&e.productionWrites===false&&e.releaseAuthorized===false;
 }
 function evidence(v,phase,e){
  return bound(v,phase,e)&&e.status==='PASS'&&hash(e.evidenceSha256)&&(!v.pendingQa||e.candidateSha256===v.pendingQa.candidateSha256);
 }
 function pending(v,phase,e){return bound(v,phase,e)&&e.status==='PENDING_QA'&&hash(e.candidateSha256)&&(!v.pendingQa||e.candidateSha256===v.pendingQa.candidateSha256)}
 function wait(v,phase,e){
  if(v.status==='awaiting-qa'&&v.pendingQa?.candidateSha256===e.candidateSha256)return v;
  return update(v,{status:'awaiting-qa',operation:null,pendingQa:{phase,candidateSha256:e.candidateSha256},reason:'INDEPENDENT_QA_PENDING'});
 }
 return {
  get:load,
  async arm(id){return locked(id,async()=>{
   const existing=load(id);guard(!existing,'ORCHESTRATION_ALREADY_EXISTS');
   const a=await approval(id);
   const v={version:1,requestId:id,...a,status:'queued',revision:0,receipts:[],operation:null,reason:null,updatedAt:now(),releaseAuthorized:false,productionWrites:false};
   save(v);return v;
  })},
  async pause(id,revision){return locked(id,async()=>{const v=load(id);guard(v&&v.revision===revision&&['queued','awaiting-qa'].includes(v.status)&&!v.operation,'ORCHESTRATION_PAUSE_NOT_ALLOWED');return update(v,{status:'paused'})})},
  async resume(id,revision){return locked(id,async()=>{const v=load(id);guard(v&&v.revision===revision&&v.status==='paused'&&!v.operation,'ORCHESTRATION_RESUME_NOT_ALLOWED');await fresh(v);return update(v,{status:v.pendingQa?'awaiting-qa':'queued'})})},
  async tick(id){return locked(id,async()=>{
   let v=load(id);if(!v||!['queued','awaiting-qa'].includes(v.status))return v;
   if(v.operation)return update(v,{status:'blocked',reason:'AMBIGUOUS_OPERATION_REVIEW_REQUIRED'});
   const phase=phases[v.receipts.length];
   if(!phase)return update(v,{status:'release-review',reason:'INDEPENDENT_RELEASE_ADAPTER_REQUIRED'});
   try{
    await fresh(v);
    let e=await inspectMilestone(id,phase,{...v});
    if(pending(v,phase,e))return wait(v,phase,e);
    if(!evidence(v,phase,e)){
     // A candidate awaiting QA must never be regenerated, even if its evidence disappears.
     guard(!v.pendingQa,'PENDING_CANDIDATE_EVIDENCE_CHANGED');
     // Existing mismatched evidence cannot be silently replaced or replayed.
     guard(e?.status==='NOT_STARTED','MILESTONE_EVIDENCE_NOT_VERIFIED');
     if(requiresFunding(id,phase)){const f=await readFunding(id);guard(isPlanExecutionAuthorized(f),'ZERO_COST_NOT_VERIFIED');}
     await fresh(v);
     v=update(v,{operation:{phase,attemptId:randomUUID(),startedAt:now()}});
     await executeMilestone(id,phase,{...v});
     await fresh(v);
     e=await inspectMilestone(id,phase,{...v});
     if(pending(v,phase,e))return wait(v,phase,e);
     guard(evidence(v,phase,e),'MILESTONE_EVIDENCE_NOT_VERIFIED');
    }
    const receipts=[...v.receipts,{phase,evidenceSha256:e.evidenceSha256}];
    return update(v,{receipts,operation:null,pendingQa:null,status:receipts.length===6?'release-review':'queued',reason:receipts.length===6?'INDEPENDENT_RELEASE_ADAPTER_REQUIRED':null});
   }catch(e){return update(v,{status:'blocked',reason:reason(e),...(!requiresFunding(id,phase)?{operation:null}:{})})}
  })}
 };
}
