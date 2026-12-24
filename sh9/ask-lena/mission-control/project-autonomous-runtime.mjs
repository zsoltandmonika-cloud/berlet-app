// Owner VM integration preflight. Existing project artifacts remain immutable.
import {join} from 'node:path';
import {homedir} from 'node:os';
import {lstatSync,readFileSync,mkdirSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRegistryReader,createPublicRepositoryReader,loadMachineKey} from './project-registry-reader.mjs';
import {verifyProjectRegistryRow,resolveProjectRecipe,sha256} from './project-dispatcher.mjs';
import {createProjectControlStatus} from './project-control-status.mjs';
import {createAutonomousController} from './project-autonomous-controller.mjs';
import {createProjectScheduler} from './project-autonomous-scheduler.mjs';
import {createAutonomousM2Adapter} from './project-autonomous-m2-adapter.mjs';
import {createWalletRevalidationAdapter,readAcceptedWalletM3} from './project-wallet-current-base-qa.mjs';
import {createCumulativeAdapter} from './project-cumulative-adapter.mjs';
import {createFinalAcceptanceAdapter} from './project-final-acceptance.mjs';
import {createM1BaselineAdapter} from './project-m1-baseline-adapter.mjs';
import {captureProjectBaseline,createGitBaselineReader} from './project-m1-browser-baseline.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)};
function readPlan(root,id){
 const path=join(root,'sho-mc-project-plans',id+'.json');
 const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<2000000,'UNSAFE_PROJECT_PLAN');
 const e=JSON.parse(readFileSync(path,'utf8'));guard(e.version===1&&typeof e.payload==='string'&&sha256(e.payload)===e.digest,'PROJECT_PLAN_CORRUPT');
 const r=JSON.parse(e.payload);guard(r.requestId===id&&r.status==='plan-verified'&&r.executionStarted===false&&r.productionWrites===false&&r.plan?.requestId===id&&r.targetCommit===r.plan.targetBaseCommit&&r.registryDigest===r.plan.registryDigest,'INVALID_PROJECT_PLAN');return r;
}
export function composeAutonomousRuntime({stateRoot,readRegistry,readTargetCommit,readSource,readDependencyHash,readStatus,execution=null,developmentOnly=false,now=Date.now,log=()=>{}}){
 guard([readRegistry,readTargetCommit,readSource,readDependencyHash,readStatus,now,log].every(f=>typeof f==='function'),'TRUSTED_ORACLE_ADAPTERS_REQUIRED');
 async function checkedPlan(id){
  guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');
  const r=readPlan(stateRoot,id),row=await readRegistry(id),v=verifyProjectRegistryRow(row);
  guard(v.requestId===id&&row.revision===r.registryRevision&&v.registryDigest===r.registryDigest&&v.sourceBaseCommit===r.plan.sourceBaseCommit,'ORCHESTRATION_INPUT_CHANGED');
  const head=await readTargetCommit(),fresh=await resolveProjectRecipe({row,targetCommit:head,readSource});
  guard(JSON.stringify(fresh.editablePaths)===JSON.stringify(r.plan.editablePaths)&&JSON.stringify(fresh.fileHashes)===JSON.stringify(r.plan.fileHashes)&&JSON.stringify(fresh.readOnlyPaths)===JSON.stringify(r.plan.readOnlyPaths)&&JSON.stringify(fresh.assetTargets)===JSON.stringify(r.plan.assetTargets),'ORCHESTRATION_SCOPE_CHANGED');
  const dependencies=[];
  for(const p of fresh.readOnlyPaths){
   const [before,after]=await Promise.all([readDependencyHash(r.targetCommit,p),readDependencyHash(head,p)]);
   guard(before===after,'PROJECT_READONLY_DEPENDENCY_DRIFT');
   dependencies.push({path:p,sha256:after});
  }
  const status=readStatus(id),again=await readRegistry(id);
  guard(again.revision===row.revision&&again.scope_sha256===row.scope_sha256&&await readTargetCommit()===head,'ORCHESTRATION_INPUT_CHANGED');
  const summary={requestId:id,approved:true,autoContinue:true,budgetHuf:0,registryDigest:v.registryDigest,executionDigest:fresh.executionDigest,baseCommit:head,historicalBase:r.targetCommit,baselineFilesVerified:true,planSha256:sha256(JSON.stringify(r)),baselineManifestSha256:sha256(JSON.stringify({editable:fresh.fileHashes,dependencies,assets:fresh.assetTargets})),baseReconciliationRequired:r.targetCommit!==head,offlineEvidence:{m2:status?.progress?.m2OfflineQa??'NOT_RUN',m3:status?.progress?.m3OfflineQa??'NOT_RUN'},releaseAuthorized:false,productionWrites:false};
  return {summary,record:{...r,targetCommit:head,plan:fresh}};
 }
 async function check(id){return (await checkedPlan(id)).summary}
 // Record compatibility separately from historical execution/QA evidence.
 // A receipt is bound to the exact main and does not migrate or authorize candidates.
 async function reconcileBaseline(id){
  const first=await check(id),second=await check(id);
  guard(JSON.stringify(first)===JSON.stringify(second),'ORCHESTRATION_INPUT_CHANGED');
  const dir=join(stateRoot,'sho-mc-project-reconciliation');mkdirSync(dir,{recursive:true,mode:0o700});
  const st=lstatSync(dir);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
  const record={version:1,kind:'baseline-reconciliation',requestId:id,registryDigest:second.registryDigest,sourcePlanSha256:second.planSha256,historicalBase:second.historicalBase,currentBase:second.baseCommit,currentExecutionDigest:second.executionDigest,baselineManifestSha256:second.baselineManifestSha256,offlineEvidence:second.offlineEvidence,candidateRebind:'NOT_PERFORMED',releaseAuthorized:false,productionWrites:false};
  const payload=JSON.stringify(record),digest=sha256(payload),path=join(dir,id+'-'+second.baseCommit+'.json');
  const verify=()=>{const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<100000,'UNSAFE_RECONCILIATION_RECEIPT');const x=JSON.parse(readFileSync(path,'utf8'));guard(x.payload===payload&&x.sha256===digest,'RECONCILIATION_RECEIPT_CONFLICT')};
  if(existsSync(path)){verify();return {record,digest}}
  const tmp=join(dir,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{
   try{writeFileSync(fd,JSON.stringify({payload,sha256:digest}));fsyncSync(fd)}finally{closeSync(fd)}
   try{linkSync(tmp,path)}catch(e){if(e.code!=='EEXIST')throw e}
   verify();const d=openSync(dir,'r');try{fsyncSync(d)}finally{closeSync(d)}
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
  return {record,digest};
 }
 // A historical plan is never overwritten. Require an exact reconciliation
 // record for the current main before any adapter may use a derived plan.
 function verifyReconciliation(a){
  const path=join(stateRoot,'sho-mc-project-reconciliation',a.requestId+'-'+a.baseCommit+'.json');
  guard(existsSync(path),'BASE_RECONCILIATION_REQUIRED');
  const st=lstatSync(path);guard(st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size<100000,'UNSAFE_RECONCILIATION_RECEIPT');
  const x=JSON.parse(readFileSync(path,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'RECONCILIATION_RECEIPT_CONFLICT');
  const r=JSON.parse(x.payload);
  guard(r.version===1&&r.kind==='baseline-reconciliation'&&r.requestId===a.requestId&&r.registryDigest===a.registryDigest&&r.sourcePlanSha256===a.planSha256&&r.historicalBase===a.historicalBase&&r.currentBase===a.baseCommit&&r.currentExecutionDigest===a.executionDigest&&r.baselineManifestSha256===a.baselineManifestSha256&&r.releaseAuthorized===false&&r.productionWrites===false,'RECONCILIATION_RECEIPT_CONFLICT');return x.sha256;
 }
 async function verifiedPlan(id){const x=await checkedPlan(id);if(x.summary.baseReconciliationRequired)verifyReconciliation(x.summary);return x.record}
 const m2=execution&&['readFunding','generateSource','readIndependentM2Qa'].every(k=>typeof execution[k]==='function')?createAutonomousM2Adapter({directory:join(stateRoot,'sho-mc-project-execution'),readVerifiedPlan:verifiedPlan,readRegistry,readTargetCommit,readSource,readFunding:execution.readFunding,generateSource:execution.generateSource,readIndependentQa:execution.readIndependentM2Qa,now}):null;
 async function walletBinding(id){
  guard(id==='MC-003','UNAPPROVED_PROJECT_REQUEST');
  const a=await check(id),reconciliationSha256=verifyReconciliation(a);
  return {requestId:id,baseCommit:a.baseCommit,executionDigest:a.executionDigest,registryDigest:a.registryDigest,reconciliationSha256};
 }
 const wallet=typeof execution?.runWalletBrowserQa==='function'?createWalletRevalidationAdapter({directory:join(stateRoot,'sho-mc-project-execution'),readBinding:walletBinding,readStatus,runBrowserQa:execution.runWalletBrowserQa}):null;
 const baseline=typeof execution?.captureBaseline==='function'&&typeof execution?.readBaselineResourceHash==='function'?createM1BaselineAdapter({directory:join(stateRoot,'sho-mc-project-m1-baselines'),readVerifiedPlan:verifiedPlan,captureBaseline:execution.captureBaseline,readDependencyHash:execution.readBaselineResourceHash}):null;
 const continuation=execution&&['readHero','generateSource','readFunding','readIndependentContinuationQa'].every(k=>typeof execution[k]==='function')?createCumulativeAdapter({directory:join(stateRoot,'sho-mc-project-continuations'),readVerifiedPlan:verifiedPlan,readRegistry,readOriginal:readSource,readHero:execution.readHero,generate:execution.generateSource,readFunding:execution.readFunding,readIndependentQa:execution.readIndependentContinuationQa,readParent:async(id,phase,p)=>{
  const v={requestId:id,baseCommit:p.targetBaseCommit,executionDigest:p.executionDigest,registryDigest:p.registryDigest};
  if(id==='MC-002'&&phase==='M2'){guard(m2,'LIVE_M2_ADAPTER_REQUIRED');return m2.accepted(id,v)}
  if(id==='MC-002'&&phase==='M3')return continuation.accepted(id,phase,v);
  if(id==='MC-003'&&phase==='M3')return readAcceptedWalletM3({directory:join(stateRoot,'sho-mc-project-execution'),binding:await walletBinding(id)});
  throw Error('CONTINUATION_PARENT_UNAVAILABLE');
 }}):null;
 async function readFinalCandidate(id){
  guard(continuation,'LIVE_CONTINUATION_ADAPTER_REQUIRED');
  const p=(await verifiedPlan(id)).plan,v={requestId:id,baseCommit:p.targetBaseCommit,executionDigest:p.executionDigest,registryDigest:p.registryDigest};
  const a=await continuation.accepted(id,'M4',v);return {...a,status:'candidate-ready'};
 }
 const finalAcceptance=continuation&&typeof execution?.readFunding==='function'&&['stage','readStaged','readEvidence'].every(k=>typeof execution?.finalAcceptance?.[k]==='function')?createFinalAcceptanceAdapter({directory:join(stateRoot,'sho-mc-project-final-acceptance'),readVerifiedPlan:verifiedPlan,readFinalCandidate,readFunding:execution.readFunding,...execution.finalAcceptance}):null;
 const handler=(id,phase)=>finalAcceptance&&['M5','M6'].includes(phase)?finalAcceptance:phase==='M1'&&baseline?baseline:phase==='M2'&&id==='MC-002'?m2:id==='MC-003'&&['M2','M3'].includes(phase)?wallet:continuation&&(phase==='M4'||id==='MC-002'&&phase==='M3')?continuation:execution?.milestones?.[id]?.[phase];
 const phaseReady=(id,phase)=>typeof handler(id,phase)?.inspect==='function'&&typeof handler(id,phase)?.execute==='function';
 const ready=id=>!!execution&&typeof execution.readFunding==='function'&&(developmentOnly?['M1','M2','M3','M4']:['M1','M2','M3','M4','M5','M6']).every(phase=>phaseReady(id,phase));
 const controller=createAutonomousController({directory:join(stateRoot,'sho-mc-autonomous-controller'),readApproval:async id=>{
  const a=await check(id);if(a.baseReconciliationRequired)verifyReconciliation(a);
  guard(ready(id),'LIVE_MILESTONE_ADAPTERS_REQUIRED');return a;
 },readFunding:async id=>ready(id)?execution.readFunding(id):({verified:false,planOnly:false,extraSpendHuf:null}),
 inspectMilestone:async(id,phase,v)=>{guard(ready(id),'LIVE_MILESTONE_ADAPTERS_REQUIRED');guard(!developmentOnly||!['M5','M6'].includes(phase),'FINAL_RELEASE_ACCEPTANCE_REQUIRED');guard(phaseReady(id,phase),'LIVE_PHASE_ADAPTER_REQUIRED');const result=await handler(id,phase).inspect(id,phase,v);if(developmentOnly&&id==='MC-002'&&phase==='M3'&&result.status==='NOT_STARTED')await execution.readHero(id,(await verifiedPlan(id)).plan);return result},
 executeMilestone:async(id,phase,v)=>{guard(ready(id)&&phaseReady(id,phase)&&(!developmentOnly||!['M5','M6'].includes(phase)),'LIVE_MILESTONE_ADAPTERS_REQUIRED');return handler(id,phase).execute(id,phase,v)},requiresFunding:(id,phase)=>!developmentOnly||phase==='M4'||id==='MC-002'&&['M2','M3'].includes(phase),now});
 const scheduler=createProjectScheduler({directory:join(stateRoot,'sho-mc-autonomous-scheduler'),controller,log});
 return {check,reconcileBaseline,walletBinding,readVerifiedPlan:verifiedPlan,readFinalCandidate,readReleaseEvidence:async id=>{guard(finalAcceptance,'LIVE_FINAL_ACCEPTANCE_ADAPTER_REQUIRED');const v=controller.get(id);guard(v?.status==='release-review','FINAL_ALL_MILESTONES_REQUIRED');return finalAcceptance.readReleaseEvidence(id,v)},adapterStatus:()=>ids.map(requestId=>({requestId,missing:['M1','M2','M3','M4','M5','M6'].filter(phase=>typeof handler(requestId,phase)?.inspect!=='function'||typeof handler(requestId,phase)?.execute!=='function'),fundingAdapterInstalled:typeof execution?.readFunding==='function'})),cycle:()=>scheduler.cycle(),arm:async id=>{if(developmentOnly)await reconcileBaseline(id);return controller.arm(id)},pause:(id,revision)=>controller.pause(id,revision),resume:(id,revision)=>controller.resume(id,revision),status:()=>ids.map(id=>{const v=controller.get(id);return {requestId:id,state:v?.status??'not-armed',revision:v?.revision??null,completedMilestones:v?.receipts.length??0,operationActive:!!v?.operation,adaptersReady:ready(id),...(v?.reason?{reason:v.reason}:{})}})};
}
export function createOracleAutonomousRuntime({home=homedir(),log,execution=null,developmentOnly=false}={}){
 const stateRoot=join(home,'.local/state'),key=loadMachineKey(join(home,'.config/sho-mc-project-reader/identity.pem'));
 const status=createProjectControlStatus({stateRoot});
 const repo=join(home,'sho-mc-dynamic.jtRHhd'),readBlob=createGitBaselineReader({repo});
 const adapters=execution?{...execution,captureBaseline:plan=>captureProjectBaseline({plan,readBlob}),readBaselineResourceHash:async(ref,p)=>{const bytes=readBlob(ref,p);return bytes===null?null:sha256(bytes)}}:null;
 return composeAutonomousRuntime({stateRoot,readRegistry:createRegistryReader({key}),...createPublicRepositoryReader(),readStatus:id=>status.get(id),execution:adapters,developmentOnly,log});
}
