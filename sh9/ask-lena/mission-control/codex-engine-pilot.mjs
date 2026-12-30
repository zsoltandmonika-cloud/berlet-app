// Narrow Mission Control worker acceptance pilot, not general-purpose execution.
// One fixed synthetic mission, one local owner grant, one durable provider intent.
// Nothing in this module enables the installed server or creates an owner grant.
import {createDynamicMissions,normalizeDraft,scopeDigest,promptFor} from './dynamic-missions.mjs';
import {task as fixture,smokeSourceAllowed,independentPreflight} from './oracle-independent-qa-preflight.mjs';
import {assessPlanPreflight} from './codex-plan-usage.mjs';
import {checkDynamic} from './dynamic-qa.mjs';
import {lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const rawDraft={project:'Mission Control',name:'MC-ENGINE-PILOT-001',objective:'Verify one owner-approved live Codex candidate through the Mission Control worker and independent QA.',
 inScope:'One synthetic standalone pure JavaScript function, one model turn, local candidate and QA receipt only.',
 outOfScope:'Mail, personal data, repository edits, deployment, legacy missions, paid fallback, retries, arbitrary code execution.',
 tasks:[{name:'Engine integration acceptance',target:'sh9/qa/engine-pilot.mjs',mode:'create',exportName:'solve',brief:'Export function solve(n) with one return expression: two times n plus one; no imports, I/O, globals or other code.',
 cases:fixture.cases.map(c=>({...c,throws:false}))}]};
export const pilotDraft=()=>normalizeDraft(rawDraft);
export const pilotDigest=scopeDigest(rawDraft);
const approvedPrompt=promptFor(pilotDraft(),pilotDraft().tasks[0],null);
const idOK=x=>typeof x==='string'&&/^m-[a-f0-9-]{36}$/.test(x);
function privateDir(d){const s=lstatSync(d);need(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'PILOT_DIRECTORY_UNSAFE')}
function readJson(d,name){
 privateDir(d);const p=join(d,name),s=lstatSync(p);
 need(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=20000,'PILOT_FILE_UNSAFE');
 return JSON.parse(readFileSync(p,'utf8'))
}
function syncDir(d){const fd=openSync(d,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function exclusive(d,name,value){
 privateDir(d);const fd=openSync(join(d,name),'wx',0o600);
 try{writeFileSync(fd,JSON.stringify(value)+'\n');fsyncSync(fd)}finally{closeSync(fd)}
 syncDir(d)
}
function grantFor(d,m,now){
 need(m&&idOK(m.id)&&m.digest===pilotDigest,'PILOT_SCOPE_MISMATCH');
 need(!existsSync(join(d,'dispatch-intent.json')),'PILOT_ALREADY_ATTEMPTED');
 need(existsSync(join(d,'grant.json')),'PILOT_OWNER_GRANT_REQUIRED');
 const g=readJson(d,'grant.json');
 need(g.version===1&&g.missionId===m.id&&g.digest===m.digest&&g.maxTurns===1&&g.extraBudgetHuf===0&&
 g.ownerAttestedAutomaticReloadOff===true&&g.ownerAttestedSmokeBillingChecked===true&&g.ownerAttestedNoExtraCharge===true&&
 Number.isSafeInteger(g.issuedAt)&&Number.isSafeInteger(g.expiresAt)&&g.issuedAt<=now&&g.expiresAt>now&&g.expiresAt-g.issuedAt<=15*60000,
 'PILOT_OWNER_GRANT_INVALID');
 return g
}
// Executor receives the fixed prompt and a synchronous trusted authorize callback.
// The production executor must call authorize with fresh same-process provider usage
// before turn/start. The UI never supplies cost/QA evidence.
export function createPilotWorker({directory,grantDirectory,execute,now=Date.now,precheck=independentPreflight,check=checkDynamic}){
 need(typeof execute==='function','PILOT_EXECUTOR_REQUIRED');
 privateDir(grantDirectory);
 let worker,qaReady=false;
 const current=()=>worker.active?worker.get(worker.active):null;
 const eligible=m=>m&&m.status==='running'&&m.digest===pilotDigest&&m.approvedDigest===m.digest&&m.approvalExpiresAt>now()&&m.completed===0&&m.control===null;
 worker=createDynamicMissions({directory,now,
  precheck:async()=>{
   // Existing worker sets active after run() reaches its first await.
   await Promise.resolve();
   qaReady=false;const m=current();need(eligible(m)&&m.operation===null,'PILOT_NOT_ADMITTED');
   grantFor(grantDirectory,m,now());
   const q=await precheck();need(q?.status==='INDEPENDENT_QA_PREFLIGHT_PASS'&&q.positiveCases===6&&q.negativeControl==='PASS'&&q.hostCanaryIsolation==='PASS','PILOT_QA_UNVERIFIED');
   qaReady=true;
  },
  generate:async prompt=>{
   const m=current();need(qaReady&&eligible(m)&&m.operation?.step===1&&prompt===approvedPrompt,'PILOT_NOT_ADMITTED');
   const g=grantFor(grantDirectory,m,now());let authorized=false;
   const result=await execute({prompt,authorize:({usage,now:observed})=>{
    const t=now(),fresh=current();
    if(authorized||!qaReady||!eligible(fresh)||fresh.id!==m.id||fresh.operation?.id!==m.operation.id||!Number.isSafeInteger(observed)||Math.abs(t-observed)>1000)return null;
    const verified=grantFor(grantDirectory,fresh,t);
    if(JSON.stringify(verified)!==JSON.stringify(g)||!assessPlanPreflight(usage,{now:t,autoReloadDisabled:true}).preflightPassed)return null;
    exclusive(grantDirectory,'dispatch-intent.json',{version:1,missionId:fresh.id,digest:fresh.digest,operationId:fresh.operation.id,createdAt:t,usageBefore:usage,incrementalCost:'UNVERIFIED'});
    authorized=true;
    return {missionApproved:true,independentQaReady:true,costPolicyVerified:true,autoReloadDisabled:true,expiresAt:Math.min(g.expiresAt,fresh.approvalExpiresAt)};
   }});
   qaReady=false;
   need(authorized&&result?.status==='SOURCE_CANDIDATE'&&result.inferenceDispatched===true&&smokeSourceAllowed(result.source),'PILOT_SOURCE_UNVERIFIED');
   const c=result.usageAfter?.credits;
   need(result.usageAfter?.status==='observed'&&c?.hasCredits===false&&c.unlimited===false&&/^0+(?:\.0+)?$/.test(c.balance??''),'PILOT_POST_CREDIT_UNVERIFIED');
   exclusive(grantDirectory,'provider-result.json',{version:1,missionId:m.id,operationId:m.operation.id,sourceSha256:hash(result.source),usageAfter:result.usageAfter,tokenUsage:result.tokenUsage??null,incrementalCost:'UNVERIFIED'});
   return result.source
  },
  check:async(source,t)=>{
   need(smokeSourceAllowed(source),'PILOT_SOURCE_UNVERIFIED');
   const e=await check(source,t);
   need(e?.qa==='PASS'&&e.cases===6&&e.sourceSha256===hash(source),'PILOT_QA_FAILED');
   return e
  }
 });
 for(const m of worker.list())need(m.digest===pilotDigest,'PILOT_STORE_NOT_CLEAN');
 need(worker.list().length<=1,'PILOT_STORE_NOT_CLEAN');
 return {
  list:worker.list,get:worker.get,get active(){return worker.active},artifact:worker.artifact,close:worker.close,
  canStart(){try{const m=worker.list()[0];if(worker.active||m?.status!=='queued')return false;grantFor(grantDirectory,m,now());return true}catch{return false}},
  create(d){need(worker.list().length===0&&scopeDigest(d)===pilotDigest,'PILOT_SCOPE_ONLY');return worker.create(d)},
  command(id,cmd,revision,approval){
   const m=worker.get(id);need(m.digest===pilotDigest,'PILOT_SCOPE_MISMATCH');
   if(cmd==='start')grantFor(grantDirectory,m,now());
   if(cmd==='resume'||cmd==='pause')throw Error('PILOT_SINGLE_TURN_ONLY');
   return worker.command(id,cmd,revision,approval)
  }
 }
}
