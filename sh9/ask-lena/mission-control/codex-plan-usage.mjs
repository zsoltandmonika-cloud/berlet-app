// Owner-local read-only Codex 0.179 account/allowance boundary.
// No credential extraction, token copying, custom provider, inference or remote listener.
// A successful preflight is NOT authorization to dispatch a mission.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';

const unavailable=reason=>({source:'codex-app-server',status:'unavailable',reason});
const emailKey=x=>typeof x==='string'&&x.length<=320?x.trim().toLowerCase():'';
const expectedAccount=(a,email)=>!!emailKey(email)&&a?.type==='chatgpt'&&a.planType==='plus'&&emailKey(a.email)===emailKey(email);
const tri=x=>typeof x==='boolean'?x:null;
const durationKinds=new Map([[300,'fiveHour'],[10080,'weekly']]);
const isZero=x=>typeof x==='string'&&/^0+(?:\.0+)?$/.test(x);
function windowValue(w){
 const kind=durationKinds.get(w?.windowDurationMins);
 if(!kind||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100)return null;
 const resetAtMs=Number.isSafeInteger(w.resetsAt)&&w.resetsAt>0&&Number.isSafeInteger(w.resetsAt*1000)?w.resetsAt*1000:null;
 return {kind,windowDurationMins:w.windowDurationMins,usedPercent:w.usedPercent,remainingPercent:100-w.usedPercent,resetAtMs};
}
export function projectPlanUsage({before,after,response,expectedEmail,observedAt}={}){
 if(!expectedAccount(before,expectedEmail)||!expectedAccount(after,expectedEmail)||before.workspaceName!==after.workspaceName)return unavailable('ACCOUNT_UNVERIFIED');
 if(!Number.isSafeInteger(observedAt)||observedAt<=0||!response?.rateLimits)return unavailable('USAGE_UNAVAILABLE');
 const raw=response.rateLimits;
 if(raw.planType!=null&&raw.planType!=='plus')return unavailable('PLAN_MISMATCH');
 if(raw.limitId!=null&&raw.limitId!=='codex')return unavailable('BUCKET_UNVERIFIED');
 const windows={fiveHour:null,weekly:null};
 for(const w of [raw.primary,raw.secondary]){
  const v=windowValue(w);
  if(!v)continue;
  if(windows[v.kind])return unavailable('DUPLICATE_WINDOW');
  windows[v.kind]=v;
 }
 const c=raw.credits;
 const credits=c&&typeof c.hasCredits==='boolean'&&typeof c.unlimited==='boolean'?
  {hasCredits:c.hasCredits,unlimited:c.unlimited,balance:typeof c.balance==='string'&&/^\d{1,20}(?:\.\d{1,8})?$/.test(c.balance)?c.balance:null}:null;
 // Never return account identity, raw RPC, credentials, or infer a missing quota.
 return {source:'codex-app-server',status:'observed',plan:'plus',observedAt,windows,credits,
  ordinaryUsageAllowed:tri(response.ordinaryUsageAllowed),spendControlReached:tri(raw.spendControlReached)};
}
export function gaugeWindow(snapshot,kind,now=Date.now(),maxAgeMs=60000){
 const w=snapshot?.windows?.[kind];
 if(snapshot?.status!=='observed'||!Number.isSafeInteger(snapshot.observedAt)||now<snapshot.observedAt||now-snapshot.observedAt>maxAgeMs||!w||!Number.isSafeInteger(w.resetAtMs)||w.resetAtMs<=now)return {status:'unknown',remainingPercent:null,usedPercent:null,resetAtMs:null};
 const r=w.remainingPercent;
 return {status:r<=10?'critical':r<=25?'warning':'healthy',remainingPercent:r,usedPercent:w.usedPercent,resetAtMs:w.resetAtMs};
}
export function assessPlanPreflight(snapshot,{now=Date.now(),autoReloadDisabled=false,reservePercent=25}={}){
 const reasons=[];
 if(snapshot?.status!=='observed'||snapshot.plan!=='plus')reasons.push('ACCOUNT_OR_USAGE_UNVERIFIED');
 if(snapshot?.ordinaryUsageAllowed!==true)reasons.push('INCLUDED_USAGE_NOT_CONFIRMED');
 if(snapshot?.spendControlReached!==false)reasons.push('SPEND_CONTROL_UNVERIFIED_OR_REACHED');
 const c=snapshot?.credits;
 if(c?.hasCredits!==false||c?.unlimited!==false||!isZero(c?.balance))reasons.push('PAID_CREDIT_STATE_NOT_ZERO');
 if(autoReloadDisabled!==true)reasons.push('AUTO_RELOAD_NOT_CONFIRMED_OFF');
 if(!Number.isFinite(reservePercent)||reservePercent<0||reservePercent>100)reasons.push('INVALID_RESERVE');
 for(const k of ['fiveHour','weekly']){
  const w=gaugeWindow(snapshot,k,now,30000);
  if(w.status==='unknown')reasons.push(k+':UNKNOWN_OR_STALE');
  else if(w.remainingPercent<=reservePercent)reasons.push(k+':RESERVE_REACHED');
 }
 // Model/permission/owner approval/independent QA/live cost checks remain separate.
 return {preflightPassed:reasons.length===0,executionAuthorized:false,reasons};
}
export function inspectPlanUsage(child,{expectedEmail,timeoutMs=30000,now=Date.now}={}){
 return new Promise(resolve=>{
  let stage=1,done=false,before,usage,lines=0;
  const reader=createInterface({input:child.stdout,crlfDelay:Infinity});
  child.stderr?.resume();
  const timer=setTimeout(()=>finish(unavailable('TIMEOUT')),timeoutMs);
  function finish(result){
   if(done)return;done=true;clearTimeout(timer);reader.close();
   try{child.stdin.end()}catch{}try{child.kill()}catch{}resolve(result);
  }
  function send(m){if(!done)try{child.stdin.write(JSON.stringify(m)+'\n')}catch{finish(unavailable('TRANSPORT_ERROR'))}}
  child.on('error',()=>finish(unavailable('PROCESS_UNAVAILABLE')));
  child.on('exit',()=>finish(unavailable('PROCESS_EXIT')));
  child.stdin.on('error',()=>finish(unavailable('TRANSPORT_ERROR')));
  reader.on('line',line=>{
   if(done)return;
   if(++lines>1000||line.length>1024*1024)return finish(unavailable('PROTOCOL_LIMIT'));
   let m;try{m=JSON.parse(line)}catch{return finish(unavailable('PROTOCOL_ERROR'))}
   if(m?.method&&m.id!==undefined)return finish(unavailable('UNEXPECTED_SERVER_REQUEST'));
   if(m?.id===undefined)return; // Notifications are not evidence of fresh authorization.
   if(m.id!==stage||m.error||!m.result)return finish(unavailable('RPC_ERROR'));
   if(stage===1){
    stage=2;send({method:'initialized'});send({id:2,method:'account/read',params:{refreshToken:false}});
   }else if(stage===2){
    before=m.result.account;
    if(!expectedAccount(before,expectedEmail))return finish(unavailable('ACCOUNT_UNVERIFIED'));
    stage=3;send({id:3,method:'account/rateLimits/read'});
   }else if(stage===3){
    usage=m.result;stage=4;send({id:4,method:'account/read',params:{refreshToken:false}});
   }else if(stage===4){
    finish(projectPlanUsage({before,after:m.result.account,response:usage,expectedEmail,observedAt:now()}));
   }
  });
  if(!emailKey(expectedEmail))return finish(unavailable('EXPECTED_ACCOUNT_REQUIRED'));
  send({id:1,method:'initialize',params:{clientInfo:{name:'sho-mc-plan-probe',version:'1.0.0'}}});
 });
}
export async function readLocalPlanUsage({expectedEmail}={}){
 if(process.platform!=='linux'||process.getuid?.()===0||!emailKey(expectedEmail))return unavailable('OWNER_LOCAL_ACCOUNT_REQUIRED');
 const home=homedir(),bin=join(home,'.local/node/bin'),cwd=await mkdtemp(join(tmpdir(),'sho-mc-plan-probe-'));
 try{
  // Use the official installed CLI and its normal owner login, never read auth files.
  // Allowlisted environment excludes provider keys, custom base URLs and app tokens.
  const child=spawn(join(bin,'codex'),['app-server','--listen','stdio://'],{
   cwd,shell:false,stdio:['pipe','pipe','pipe'],env:{HOME:home,CODEX_HOME:join(home,'.codex'),PATH:bin+':/usr/bin:/bin',LANG:'C.UTF-8'}
  });
  return await inspectPlanUsage(child,{expectedEmail});
 }catch{return unavailable('LOCAL_PROBE_FAILED')}
 finally{await rm(cwd,{recursive:true,force:true})}
}
