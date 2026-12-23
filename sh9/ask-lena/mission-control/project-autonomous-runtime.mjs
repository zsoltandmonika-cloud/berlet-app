// Owner VM integration preflight. Existing project artifacts remain immutable.
import {join} from 'node:path';
import {homedir} from 'node:os';
import {lstatSync,readFileSync} from 'node:fs';
import {createRegistryReader,createPublicRepositoryReader,loadMachineKey} from './project-registry-reader.mjs';
import {verifyProjectRegistryRow,resolveProjectRecipe,sha256} from './project-dispatcher.mjs';
import {createProjectControlStatus} from './project-control-status.mjs';
import {createAutonomousController} from './project-autonomous-controller.mjs';
import {createProjectScheduler} from './project-autonomous-scheduler.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)};
function readPlan(root,id){
 const path=join(root,'sho-mc-project-plans',id+'.json');
 const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<2000000,'UNSAFE_PROJECT_PLAN');
 const e=JSON.parse(readFileSync(path,'utf8'));guard(e.version===1&&typeof e.payload==='string'&&sha256(e.payload)===e.digest,'PROJECT_PLAN_CORRUPT');
 const r=JSON.parse(e.payload);guard(r.requestId===id&&r.status==='plan-verified'&&r.executionStarted===false&&r.productionWrites===false&&r.plan?.requestId===id&&r.targetCommit===r.plan.targetBaseCommit&&r.registryDigest===r.plan.registryDigest,'INVALID_PROJECT_PLAN');return r;
}
export function composeAutonomousRuntime({stateRoot,readRegistry,readTargetCommit,readSource,readDependencyHash,readStatus,now=Date.now,log=()=>{}}){
 guard([readRegistry,readTargetCommit,readSource,readDependencyHash,readStatus,now,log].every(f=>typeof f==='function'),'TRUSTED_ORACLE_ADAPTERS_REQUIRED');
 async function check(id){
  guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');
  const r=readPlan(stateRoot,id),row=await readRegistry(id),v=verifyProjectRegistryRow(row);
  guard(v.requestId===id&&row.revision===r.registryRevision&&v.registryDigest===r.registryDigest&&v.sourceBaseCommit===r.plan.sourceBaseCommit,'ORCHESTRATION_INPUT_CHANGED');
  const head=await readTargetCommit(),fresh=await resolveProjectRecipe({row,targetCommit:head,readSource});
  guard(JSON.stringify(fresh.editablePaths)===JSON.stringify(r.plan.editablePaths)&&JSON.stringify(fresh.fileHashes)===JSON.stringify(r.plan.fileHashes)&&JSON.stringify(fresh.readOnlyPaths)===JSON.stringify(r.plan.readOnlyPaths)&&JSON.stringify(fresh.assetTargets)===JSON.stringify(r.plan.assetTargets),'ORCHESTRATION_SCOPE_CHANGED');
  for(const p of fresh.readOnlyPaths){
   const [before,after]=await Promise.all([readDependencyHash(r.targetCommit,p),readDependencyHash(head,p)]);
   guard(before===after,'PROJECT_READONLY_DEPENDENCY_DRIFT');
  }
  const status=readStatus(id),again=await readRegistry(id);
  guard(again.revision===row.revision&&again.scope_sha256===row.scope_sha256&&await readTargetCommit()===head,'ORCHESTRATION_INPUT_CHANGED');
  return {requestId:id,approved:true,autoContinue:true,budgetHuf:0,registryDigest:v.registryDigest,executionDigest:fresh.executionDigest,baseCommit:head,historicalBase:r.targetCommit,baselineFilesVerified:true,baseReconciliationRequired:r.targetCommit!==head,offlineEvidence:{m2:status?.progress?.m2OfflineQa??'NOT_RUN',m3:status?.progress?.m3OfflineQa??'NOT_RUN'},releaseAuthorized:false,productionWrites:false};
 }
 // No automatic promotion of historical offline checks into milestone receipts.
 // Actual milestone/funding adapters must be independently installed before arming.
 const controller=createAutonomousController({directory:join(stateRoot,'sho-mc-autonomous-controller'),readApproval:async id=>{
  const a=await check(id);guard(!a.baseReconciliationRequired,'BASE_RECONCILIATION_REQUIRED');throw Error('LIVE_MILESTONE_ADAPTERS_REQUIRED');
 },readFunding:async()=>({verified:false,planOnly:false,extraSpendHuf:null}),inspectMilestone:async()=>({status:'UNVERIFIED'}),executeMilestone:async()=>{throw Error('LIVE_MILESTONE_ADAPTERS_REQUIRED')},now});
 const scheduler=createProjectScheduler({directory:join(stateRoot,'sho-mc-autonomous-scheduler'),controller,log});
 return {check,cycle:()=>scheduler.cycle(),status:()=>ids.map(id=>({requestId:id,state:controller.get(id)?.status??'not-armed'}))};
}
export function createOracleAutonomousRuntime({home=homedir(),log}={}){
 const stateRoot=join(home,'.local/state'),key=loadMachineKey(join(home,'.config/sho-mc-project-reader/identity.pem'));
 const status=createProjectControlStatus({stateRoot});
 return composeAutonomousRuntime({stateRoot,readRegistry:createRegistryReader({key}),...createPublicRepositoryReader(),readStatus:id=>status.get(id),log});
}
