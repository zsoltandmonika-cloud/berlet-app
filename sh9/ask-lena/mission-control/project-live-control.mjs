// Production status composition for the deployed, network-denied observer.
 // No pilot activation and no credential or source data exposed to the PWA.
import {join} from 'node:path';
import {homedir} from 'node:os';
import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {createProjectCommandService} from './project-command-service.mjs';
const ids=['MC-002','MC-003'];
const hash=x=>createHash('sha256').update(x).digest('hex');
export function readObserverHealth({stateRoot,now=Date.now}){
 const unavailable={mode:'observation-only',status:'UNAVAILABLE',observedAt:null};
 try{
  const path=join(stateRoot,'sho-mc-autonomous-observer','heartbeat.json'),s=lstatSync(path);
  if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>16000)return unavailable;
  const e=JSON.parse(readFileSync(path,'utf8'));if(typeof e.payload!=='string'||hash(e.payload)!==e.sha256)return unavailable;
  const v=JSON.parse(e.payload);
  if(v.version!==1||v.mode!=='observation-only'||!['IDLE','HOLD'].includes(v.status)||v.productionWrites!==false||v.releaseAuthorized!==false||v.executionAdaptersReady!==false||!Number.isSafeInteger(v.observedAt)||v.observedAt>now())return unavailable;
  if(v.status==='IDLE'&&(!Array.isArray(v.projects)||v.projects.length!==2||v.projects.some((p,i)=>p.requestId!==ids[i]||!['not-armed','paused'].includes(p.state))))return unavailable;
  return {mode:v.mode,status:now()-v.observedAt>150000?'STALE':v.status,observedAt:v.observedAt};
 }catch{return unavailable}
}
export function createLiveProjectControl({home=homedir(),runtime=createOracleAutonomousRuntime({home}),now=Date.now}={}){
 const service=createProjectCommandService({runtime,activationEnabled:false});
 return {list:service.list,observer:()=>readObserverHealth({stateRoot:join(home,'.local/state'),now}),command:async()=>{throw Error('LIVE_MILESTONE_ADAPTERS_REQUIRED')}};
}

// The production API and any future scheduler share this exact composed stack.
// Do not treat installed code or enrolled keys as permission to activate it.
export function composeSuspendedLiveControl({home=homedir(),runtime,readTrust,createConfigured,now=Date.now}){
 const stateRoot=join(home,'.local/state');
 const fallback=createLiveProjectControl({home,runtime,now});
 let integrated=null,reason='TRUST_SOURCES_NOT_ENROLLED',enrolled=0;
 try{
  const trust=readTrust();
  enrolled=trust.roles.filter(x=>x.status==='ENROLLED').length;
  if(trust.allEnrolled===true){
   integrated=createConfigured({home,activationEnabled:false});
   if(integrated.adapterStatus().some(x=>x.missing.length||x.fundingAdapterInstalled!==true)){
    integrated=null;reason='LIVE_ADAPTER_CHAIN_INCOMPLETE';
   }else reason='ACTIVATION_DISABLED_PENDING_ACCEPTANCE';
  }
 }catch{integrated=null;reason='TRUST_OR_RUNTIME_CONFIGURATION_UNVERIFIED'}
 function integration(){
  return {mode:'suspended-integration',configured:!!integrated,enrolledTrustRoles:enrolled,requiredTrustRoles:4,activationEnabled:false,producerOperationVerified:false,productionWrites:false,reason};
 }
 return {list:()=>integrated?integrated.stack.list():fallback.list(),observer:fallback.observer,integration,
  command:async()=>{throw Error('LIVE_MILESTONE_ADAPTERS_REQUIRED')},
  cycle:async()=>integrated?integrated.stack.cycle():{status:'HOLD',reason}};
}
export async function createProductionProjectControl({home=homedir(),now=Date.now}={}){
 const {readTrustEnrollment}=await import('./project-trust-enrollment.mjs');
 const {createConfiguredOracleAutonomy}=await import('./project-oracle-integrated-autonomy.mjs');
 return composeSuspendedLiveControl({home,now,runtime:createOracleAutonomousRuntime({home}),readTrust:()=>readTrustEnrollment(join(home,'.config/sho-mc-independent-sources')),createConfigured:createConfiguredOracleAutonomy});
}
