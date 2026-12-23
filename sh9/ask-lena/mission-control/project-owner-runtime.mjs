// Composition root for private Oracle project planning and candidate execution.
// No credentials sent to the browser. No inference without a trusted funding gate.
import {join} from 'node:path';
import {homedir} from 'node:os';
import {createRegistryReader,createPublicRepositoryReader,loadMachineKey} from './project-registry-reader.mjs';
import {createProjectPlanRuntime} from './project-plan-runtime.mjs';
import {createProjectExecutor} from './project-executor.mjs';
const approved=['MC-002','MC-003'];
const requireId=id=>{if(!approved.includes(id))throw Error('UNAPPROVED_PROJECT_REQUEST');return id};
export function composeOwnerProjectRuntime({stateRoot,readRegistry,readTargetCommit,readSource,generateSource,verifyFunding,now=Date.now}){
 if([readRegistry,readTargetCommit,readSource,now].some(x=>typeof x!=='function'))throw Error('TRUSTED_PROJECT_ADAPTERS_REQUIRED');
 const funding=async()=>typeof verifyFunding==='function'&&await verifyFunding()===true;
 const planner=createProjectPlanRuntime({directory:join(stateRoot,'sho-mc-project-plans'),readRegistry,readTargetCommit,readSource,now});
 const executor=createProjectExecutor({directory:join(stateRoot,'sho-mc-project-execution'),preparePlan:id=>planner.prepare(id),readRegistry,readTargetCommit,readSource,now,
  assertZeroCost:funding,generate:async prompt=>{
   if(!await funding()||typeof generateSource!=='function')throw Error('ZERO_COST_NOT_VERIFIED');
   return generateSource(prompt);
  }});
 function summary(id){
  const p=planner.get(requireId(id)),e=executor.get(id);
  return {requestId:id,plan:p?{status:p.status,registryDigest:p.registryDigest,targetCommit:p.targetCommit,preparedAt:p.preparedAt,files:p.plan.editablePaths.length,batches:p.plan.batches.length}:null,
   execution:e?{status:e.status,milestone:e.milestone,operation:e.operation,receipts:e.receipts,reason:e.reason??null}:null,
   productionWrites:false,releaseAuthorized:false};
 }
 return {
  list:()=>approved.map(summary),
  getWalletPilot:()=>executor.getWalletPilot(),
  async runWalletPilot(){
   if(typeof generateSource!=='function'||!await funding())throw Error('ZERO_COST_NOT_VERIFIED');
   return executor.run('MC-003',{walletPilot:true});
  },
  get:summary,
  async prepare(id){await planner.prepare(requireId(id));return summary(id)},
  async run(id,options){
   requireId(id);
   // No state mutation or inference if the external funding policy is unverified.
   if(typeof generateSource!=='function'||!await funding())throw Error('ZERO_COST_NOT_VERIFIED');
   await executor.run(id,options);return summary(id)
  }
 };
}
export function createOwnerProjectRuntime({home=homedir(),generateSource,verifyFunding}={}){
 const key=loadMachineKey(join(home,'.config/sho-mc-project-reader/identity.pem'));
 return composeOwnerProjectRuntime({stateRoot:join(home,'.local/state'),readRegistry:createRegistryReader({key}),...createPublicRepositoryReader(),generateSource,verifyFunding});
}
