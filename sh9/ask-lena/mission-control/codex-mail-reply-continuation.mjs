// Three explicit milestones with durable one-turn-per-step intents.
import {createDynamicMissions,scopeDigest} from './dynamic-missions.mjs';
import {independentPreflight} from './oracle-independent-qa-preflight.mjs';
import {assessPlanPreflight} from './codex-plan-usage.mjs';
import {checkDynamic} from './dynamic-qa.mjs';
import {createPilotWorker as createM1Worker,pilotDigest as m1Digest} from './codex-mail-reply-pilot.mjs';
import {continuationDraft,continuationDigest,approvedPrompts,sourceAllowed,predecessorSourceAllowed,handoverPrompt} from './mail-reply-continuation-contract.mjs';
import {lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const hash=x=>createHash('sha256').update(x).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const count=approvedPrompts.length;
const idOK=x=>typeof x==='string'&&/^m-[a-f0-9-]{36}$/.test(x);
function privateDir(d){const s=lstatSync(d);need(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'CHAIN_DIRECTORY_UNSAFE')}
function readJson(d,name){privateDir(d);const p=join(d,name),s=lstatSync(p);need(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=20000,'CHAIN_FILE_UNSAFE');return JSON.parse(readFileSync(p,'utf8'))}
function exclusive(d,name,v){privateDir(d);const f=openSync(join(d,name),'wx',0o600);try{writeFileSync(f,JSON.stringify(v)+'\n');fsyncSync(f)}finally{closeSync(f)}const dd=openSync(d,'r');try{fsyncSync(dd)}finally{closeSync(dd)}}
const zero=x=>x?.status==='observed'&&x.credits?.hasCredits===false&&x.credits?.unlimited===false&&/^0+(?:\.0+)?$/.test(x.credits.balance??'');
const M1_ID='m-4d76a5a4-15bc-40a2-bc8b-0d167fbf8365';
function previousM1(root,expectedId=M1_ID){
 // Inspect terminal state BEFORE opening the old worker. Never recover or
 // mutate a running predecessor. The previous grant cannot dispatch here.
 privateDir(root);const dir=join(root,'missions'),gdir=join(root,'grant');privateDir(dir);privateDir(gdir);
 const p=join(dir,'missions.json'),s=lstatSync(p);
 need(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=4000000,'M1_STORE_UNSAFE');
 const old=JSON.parse(readFileSync(p,'utf8')),m=old.missions?.[0];
 need(old.version===1&&old.missions?.length===1&&m?.id===expectedId&&m.digest===m1Digest&&m.status==='completed'&&m.completed===1&&m.operation===null&&m.receipts?.length===1,'M1_NOT_COMPLETED');
 const w=createM1Worker({directory:dir,grantDirectory:gdir,execute:async()=>{throw Error('M1_READ_ONLY')}});
 const r=m.receipts[0],source=w.artifact(m.id,1,'candidate').content,qa=JSON.parse(w.artifact(m.id,1,'qa').content);
 const intent=readJson(gdir,'dispatch-intent.json'),provider=readJson(gdir,'provider-result.json');
 need(r.qa==='PASS'&&r.cases===10&&predecessorSourceAllowed(0,source)&&hash(source)===r.sourceSha256&&qa.qa==='PASS'&&qa.cases===10&&qa.sourceSha256===r.sourceSha256&&intent.missionId===m.id&&intent.operationId===r.operationId&&provider.missionId===m.id&&provider.operationId===r.operationId&&provider.sourceSha256===r.sourceSha256&&zero(provider.usageAfter),'M1_EVIDENCE_UNVERIFIED');
 return {w,m:w.get(m.id),sourceSha256:r.sourceSha256,source}
}
export const inspectM1=(root,expectedId=M1_ID)=>{const p=previousM1(root,expectedId);return {missionId:p.m.id,sourceSha256:p.sourceSha256,qa:'PASS',cases:10}};
export function createContinuationWorker({directory,grantDirectory,m1Root,m1ExpectedId=M1_ID,execute,now=Date.now,precheck=independentPreflight,check=checkDynamic}){
 need(typeof execute==='function','CHAIN_EXECUTOR_REQUIRED');privateDir(grantDirectory);
 const old=previousM1(m1Root,m1ExpectedId);
 let worker,readyStep=-1;
 const current=()=>worker.active?worker.get(worker.active):null;
 const eligible=m=>m&&m.status==='running'&&m.digest===continuationDigest&&m.approvedDigest===m.digest&&m.approvalExpiresAt>now()&&m.completed<count&&m.control===null;
 const filename=(kind,i)=>kind+'-'+(i+1)+'.json';
 function grant(m){
  need(m&&idOK(m.id)&&m.digest===continuationDigest,'CHAIN_SCOPE_MISMATCH');
  const g=readJson(grantDirectory,'grant.json'),t=now();
  need(g.version===1&&g.missionId===m.id&&g.digest===m.digest&&g.maxTurns===count&&g.extraBudgetHuf===0&&g.predecessorMissionId===old.m.id&&g.predecessorSourceSha256===old.sourceSha256&&g.ownerAttestedAutomaticReloadOff===true&&g.ownerAttestedSmokeBillingChecked===true&&g.ownerAttestedNoExtraCharge===true&&Number.isSafeInteger(g.issuedAt)&&Number.isSafeInteger(g.expiresAt)&&g.issuedAt<=t&&g.expiresAt>t&&g.expiresAt-g.issuedAt<=15*60000,'CHAIN_OWNER_GRANT_INVALID');
  return g
 }
 function predecessors(m){
  const first=previousM1(m1Root,m1ExpectedId);need(first.sourceSha256===old.sourceSha256,'M1_EVIDENCE_CHANGED');
  let prior=first.sourceSha256,source=first.source;
  for(let i=0;i<m.completed;i++){
   const r=m.receipts[i],intent=readJson(grantDirectory,filename('dispatch-intent',i)),provider=readJson(grantDirectory,filename('provider-result',i));
   const src=worker.artifact(m.id,i+1,'candidate').content,qa=JSON.parse(worker.artifact(m.id,i+1,'qa').content);
   need(r.step===i+1&&r.qa==='PASS'&&r.cases===continuationDraft().tasks[i].cases.length&&sourceAllowed(i,src)&&hash(src)===r.sourceSha256&&qa.qa==='PASS'&&qa.sourceSha256===r.sourceSha256&&qa.cases===r.cases&&intent.missionId===m.id&&intent.operationId===r.operationId&&intent.predecessorSourceSha256===prior&&provider.missionId===m.id&&provider.operationId===r.operationId&&provider.sourceSha256===r.sourceSha256&&zero(provider.usageAfter),'CHAIN_PREDECESSOR_UNVERIFIED');
   prior=r.sourceSha256;source=src
  }
  for(let i=m.completed;i<count;i++)need(!existsSync(join(grantDirectory,filename('dispatch-intent',i)))&&!existsSync(join(grantDirectory,filename('provider-result',i))),'CHAIN_ALREADY_ATTEMPTED');
  return {sha:prior,source}
 }
 worker=createDynamicMissions({directory,now,
  precheck:async()=>{
   await Promise.resolve();readyStep=-1;const m=current();need(eligible(m)&&m.operation===null,'CHAIN_NOT_ADMITTED');
   grant(m);predecessors(m);const q=await precheck();need(q?.status==='INDEPENDENT_QA_PREFLIGHT_PASS'&&q.positiveCases===6&&q.negativeControl==='PASS'&&q.hostCanaryIsolation==='PASS','CHAIN_QA_UNVERIFIED');readyStep=m.completed
  },
  generate:async prompt=>{
   const m=current(),i=m?.completed;
   need(eligible(m)&&readyStep===i&&m.operation?.step===i+1&&prompt===approvedPrompts[i],'CHAIN_NOT_ADMITTED');
   const g=grant(m),prior=predecessors(m);let authorized=false;
   const result=await execute({prompt:handoverPrompt(i,prior.source),authorize:({usage,now:observed})=>{
    const t=now(),fresh=current();
    if(authorized||readyStep!==i||!eligible(fresh)||fresh.id!==m.id||fresh.completed!==i||fresh.operation?.id!==m.operation.id||!Number.isSafeInteger(observed)||Math.abs(t-observed)>1000)return null;
    const verified=grant(fresh);
    if(JSON.stringify(verified)!==JSON.stringify(g)||predecessors(fresh).sha!==prior.sha||!assessPlanPreflight(usage,{now:t,autoReloadDisabled:true}).preflightPassed)return null;
    exclusive(grantDirectory,filename('dispatch-intent',i),{version:1,missionId:fresh.id,digest:fresh.digest,operationId:fresh.operation.id,step:i+1,predecessorSourceSha256:prior.sha,createdAt:t,usageBefore:usage,incrementalCost:'UNVERIFIED'});
    authorized=true;return {missionApproved:true,independentQaReady:true,costPolicyVerified:true,autoReloadDisabled:true,expiresAt:Math.min(g.expiresAt,fresh.approvalExpiresAt)}
   }});
   readyStep=-1;
   need(authorized&&result?.status==='SOURCE_CANDIDATE'&&result.inferenceDispatched===true&&sourceAllowed(i,result.source),'CHAIN_SOURCE_UNVERIFIED');
   need(zero(result.usageAfter),'CHAIN_POST_CREDIT_UNVERIFIED');
   exclusive(grantDirectory,filename('provider-result',i),{version:1,missionId:m.id,operationId:m.operation.id,step:i+1,sourceSha256:hash(result.source),usageAfter:result.usageAfter,tokenUsage:result.tokenUsage??null,incrementalCost:'UNVERIFIED'});
   return result.source
  },
  check:async(source,t)=>{
   const m=current(),i=m?.completed;need(m&&sourceAllowed(i,source)&&t.target===continuationDraft().tasks[i].target,'CHAIN_SOURCE_UNVERIFIED');
   const e=await check(source,t);need(e?.qa==='PASS'&&e.cases===t.cases.length&&e.sourceSha256===hash(source),'CHAIN_QA_FAILED');return e
  }
 });
 for(const m of worker.list())need(m.digest===continuationDigest,'CHAIN_STORE_NOT_CLEAN');
 need(worker.list().length<=1,'CHAIN_STORE_NOT_CLEAN');
 return {
  list:()=>[...worker.list(),...old.w.list()],get:id=>id===old.m.id?old.w.get(id):worker.get(id),
  get active(){return worker.active},
  artifact:(id,step,kind)=>id===old.m.id?old.w.artifact(id,step,kind):worker.artifact(id,step,kind),
  async close(){await worker.close();await old.w.close()},
  canStart(){try{const m=worker.list()[0];if(worker.active||m?.status!=='queued')return false;grant(m);predecessors(m);return true}catch{return false}},
  create(d){need(worker.list().length===0&&scopeDigest(d)===continuationDigest,'CHAIN_SCOPE_ONLY');return worker.create(d)},
  command(id,cmd,revision,approval){
   need(id!==old.m.id,'M1_READ_ONLY');const m=worker.get(id);need(m.digest===continuationDigest,'CHAIN_SCOPE_MISMATCH');
   if(cmd==='start'){grant(m);predecessors(m)}
   if(cmd==='resume'||cmd==='pause')throw Error('CHAIN_REVIEW_REQUIRED');
   return worker.command(id,cmd,revision,approval)
  }
 }
}
