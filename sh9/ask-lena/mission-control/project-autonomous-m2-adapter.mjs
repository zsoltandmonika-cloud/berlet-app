// Wire the existing durable candidate generator to orchestration without
// conflating generated files with independent acceptance. Server-only.
import {join} from 'node:path';
import {isPlanExecutionAuthorized} from './project-plan-authorization.mjs';
import {lstatSync,readFileSync} from 'node:fs';
import {createProjectExecutor} from './project-executor.mjs';
import {createBatchScope,sha256} from './project-dispatcher.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function artifact(path){
 const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<4000000,'UNSAFE_CANDIDATE_ARTIFACT');
 const x=JSON.parse(readFileSync(path,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'CANDIDATE_ARTIFACT_CORRUPT');return JSON.parse(x.payload);
}
export function createAutonomousM2Adapter({directory,readVerifiedPlan,readRegistry,readTargetCommit,readSource,readFunding,generateSource,readIndependentQa,now=Date.now}){
 guard([readVerifiedPlan,readRegistry,readTargetCommit,readSource,readFunding,generateSource,readIndependentQa,now].every(f=>typeof f==='function'),'TRUSTED_M2_ADAPTERS_REQUIRED');
 // The old Wallet run has a distinct five-batch continuation and hero evidence
 // chain. Never invoke the legacy one-batch generator over that history.
 async function planFor(id,v){
  guard(id==='MC-002','WALLET_CANDIDATE_REBIND_REQUIRED');
  const r=await readVerifiedPlan(id),p=r?.plan;
  guard(r?.requestId===id&&r.status==='plan-verified'&&r.executionStarted===false&&r.productionWrites===false&&p?.requestId===id&&p.registryDigest===v.registryDigest&&p.executionDigest===v.executionDigest&&p.targetBaseCommit===v.baseCommit&&await readTargetCommit()===v.baseCommit,'M2_PLAN_BINDING_CHANGED');return r;
 }
 async function funding(id){
  const f=await readFunding(id);
  return isPlanExecutionAuthorized(f);
 }
 function executor(id,v,plan){return createProjectExecutor({directory,preparePlan:async x=>{guard(x===id,'UNAPPROVED_PROJECT_REQUEST');const latest=await planFor(id,v);guard(same(latest,plan),'M2_PLAN_BINDING_CHANGED');return latest},readRegistry,readTargetCommit,readSource,assertZeroCost:()=>funding(id),generate:async prompt=>{guard(await funding(id),'ZERO_COST_NOT_VERIFIED');return generateSource(prompt,id)},now})}
 async function inspect(id,phase,v,includeFiles=false){
  guard(phase==='M2','M2_ADAPTER_PHASE_INVALID');
  if(id==='MC-003')return {status:'UNVERIFIED',reason:'WALLET_CANDIDATE_REBIND_REQUIRED'};
  const r=await planFor(id,v),p=r.plan,e=executor(id,v,r).get(id);
  if(!e)return {status:'NOT_STARTED'};
  guard(e.requestId===id&&e.milestone==='M2'&&e.registryDigest===v.registryDigest&&e.executionDigest===v.executionDigest&&e.baseCommit===v.baseCommit&&e.releaseAuthorized===false&&e.productionWrites===false,'M2_EXECUTION_BINDING_INVALID');
  if(e.status!=='candidate-ready'||e.operation!==null)return {status:'UNVERIFIED',reason:'M2_EXECUTION_RECONCILIATION_REQUIRED'};
  guard(Array.isArray(e.receipts)&&e.receipts.length===p.batches.length&&new Set(e.receipts.map(x=>x.batchId)).size===p.batches.length,'M2_BATCH_EVIDENCE_INVALID');
  const manifests=[],files=[];
  for(const [i,b] of p.batches.entries()){
   const receipt=e.receipts[i],{approvedDigest}=createBatchScope(p,b,'M2');
   guard(receipt.batchId===b.id&&receipt.scopeDigest===approvedDigest&&receipt.qa==='NOT_RUN','M2_BATCH_EVIDENCE_INVALID');
   const a=artifact(join(directory,id+'-'+b.id+'-M2.json'));
   guard(a.baseCommit===v.baseCommit&&a.scopeDigest===approvedDigest&&a.manifestSha256===receipt.manifestSha256&&Array.isArray(a.files)&&a.files.length>0&&new Set(a.files.map(f=>f.path)).size===a.files.length&&same(a.files.map(f=>({path:f.path,sha256:f.sha256})),receipt.files)&&sha256(JSON.stringify(a.files.map(({content,...f})=>f)))===a.manifestSha256,'M2_BATCH_EVIDENCE_INVALID');
   for(const f of a.files)guard(b.paths.includes(f.path)&&f.originalSha256===p.fileHashes[f.path]&&typeof f.content==='string'&&sha256(f.content)===f.sha256&&sha256(await readSource(v.baseCommit,f.path))===f.originalSha256,'M2_FILE_EVIDENCE_INVALID');
   files.push(...a.files);
   manifests.push({batchId:b.id,scopeDigest:approvedDigest,manifestSha256:a.manifestSha256});
  }
  const candidateSha256=sha256(JSON.stringify({requestId:id,baseCommit:v.baseCommit,executionDigest:v.executionDigest,manifests}));
  const binding={requestId:id,phase,registryDigest:v.registryDigest,executionDigest:v.executionDigest,baseCommit:v.baseCommit,candidateSha256,releaseAuthorized:false,productionWrites:false};
  const qa=await readIndependentQa(binding,{plan:p,files,manifests});
  if(!qa)return {...binding,status:'PENDING_QA'};
  guard(Object.keys(binding).every(k=>qa[k]===binding[k])&&qa.independent===true&&/^[a-f0-9]{64}$/.test(qa.evidenceSha256??''),'M2_INDEPENDENT_QA_BINDING_INVALID');
  if(qa.status!=='PASS')return {...binding,status:'UNVERIFIED',reason:'INDEPENDENT_QA_FAILED'};
  return {...binding,status:'PASS',evidenceSha256:qa.evidenceSha256,...(includeFiles?{files}: {})};
 }
 async function execute(id,phase,v){
  guard(phase==='M2'&&id==='MC-002'&&v.operation?.phase==='M2','M2_EXECUTION_NOT_AUTHORIZED');
  const r=await planFor(id,v);guard(await funding(id),'ZERO_COST_NOT_VERIFIED');
  const ex=executor(id,v,r);guard(ex.get(id)===null,'M2_EXISTING_EXECUTION_REVIEW_REQUIRED');await ex.run(id);
 }
 async function accepted(id,v){
  const a=await inspect(id,'M2',v,true);guard(a.status==='PASS','M2_INDEPENDENT_QA_REQUIRED');
  const files=a.files.sort((x,y)=>x.path<y.path?-1:x.path>y.path?1:0);
  return {...a,sourceCandidateSha256:a.candidateSha256,candidateSha256:sha256(JSON.stringify(files.map(({content,...f})=>f))),files};
 }
 return {inspect,execute,accepted};
}
