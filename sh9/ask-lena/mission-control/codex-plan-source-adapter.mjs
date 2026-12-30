// Candidate adapter: official owner login, one isolated source-text turn.
// Not installed or selected by any worker. Caller must establish durable owner approval,
// zero-incremental-cost policy and independent QA; a CLI login alone is not authorization.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,rm} from 'node:fs/promises';
import {projectPlanUsage,assessPlanPreflight} from './codex-plan-usage.mjs';

export const MODEL='gpt-6.3-astra';
const profile='fixture-only';
const isId=x=>typeof x==='string'&&x.length>0&&x.length<=200;
const accountMatches=(a,email)=>typeof email==='string'&&!!email.trim()&&a?.type==='chatgpt'&&a.planType==='plus'&&typeof a.email==='string'&&a.email.trim().toLowerCase()===email.trim().toLowerCase();
// Compare canonical user/workspace metadata when provided; never export the identifiers.
const identitySnapshot=r=>JSON.stringify([r?.userId??null,r?.workspaceRouting?.chatgptAccountId??null,r?.workspaceRouting?.backendOrigin??null,r?.workspaceRouting?.accountRoutingOverride??null]);
const schema={type:'object',additionalProperties:false,required:['source'],properties:{source:{type:'string'}}};
export function planThreadParams(cwd){
 return {cwd,model:MODEL,modelProvider:'openai',serviceTier:'default',approvalPolicy:'never',permissions:profile,ephemeral:true,
 environments:[],isolatedDynamicTools:true,dynamicTools:[],
 baseInstructions:'Produce only the requested source-code candidate as JSON. No tools or filesystem operations.',
 developerInstructions:'Return exactly the requested JSON object with source text. Do not execute anything.'};
}
export function localArgs(cwd){
 return ['app-server','--listen','stdio://','-c','forced_login_method="chatgpt"','-c','model_provider="openai"',
 '-c','approval_policy="never"','-c','default_permissions="fixture-only"',
 '-c','permissions.fixture-only.filesystem={":minimal"="read",'+JSON.stringify(cwd)+'="read"}',
 '-c','permissions.fixture-only.network.enabled=false',
 '-c','features.shell_tool=false','-c','features.hooks=false','-c','features.plugins=false'];
}
function policyVerified(r){
 return isId(r?.thread?.id)&&r.model===MODEL&&r.modelProvider==='openai'&&r.approvalPolicy==='never'&&
 r.activePermissionProfile?.id===profile&&r.activePermissionProfile?.extends===null&&r.isolatedDynamicTools===true&&
 (r.serviceTier===null||r.serviceTier==='default');
}
// A trusted runtime must independently check the durable mission ID/digest, expiry,
// auto-reload-off evidence and the real external QA boundary before it supplies authorize.
// No caller-controlled PWA flags may be passed directly as this callback.
export function runPlanProtocol(child,{cwd,expectedEmail,taskPrompt,authorize,dryRun=true,now=Date.now,timeoutMs=150000}={}){
 return new Promise((resolve,reject)=>{
  let stage=1,done=false,lines=0,before,beforeIdentity,usage,threadId,turnId,answer=null,tokenUsage=null,dispatched=false;
  let preflightSnapshot=null;
  const reader=createInterface({input:child.stdout,crlfDelay:Infinity});
  child.stderr?.resume();
  const timer=setTimeout(()=>hold('CODEX_TIMEOUT'),timeoutMs);
  function close(){if(done)return false;done=true;clearTimeout(timer);reader.close();try{child.stdin.end()}catch{}try{child.kill()}catch{}return true}
  function hold(code){if(close()){const e=Error(code);e.dispatched=dispatched;reject(e)}}
  function finish(r){if(close())resolve(r)}
  function send(m){if(!done)try{child.stdin.write(JSON.stringify(m)+'\n')}catch{hold('CODEX_TRANSPORT_FAILED')}}
  function getAccount(id){send({id,method:'account/read',params:{refreshToken:false}})}
  child.on('error',()=>hold('CODEX_PROCESS_UNAVAILABLE'));
  child.on('exit',()=>hold('CODEX_PROCESS_EXIT'));
  child.stdin.on('error',()=>hold('CODEX_TRANSPORT_FAILED'));
  function handleItem(p){
   if(p?.threadId!==threadId||!isId(p.turnId)||(turnId&&p.turnId!==turnId))return hold('CODEX_EVENT_SCOPE_MISMATCH');
   if(!turnId)turnId=p.turnId;
   const item=p.item;
   // Strict source-only allowlist: anything beyond conversation/reasoning is rejected.
   if(!['userMessage','agentMessage','reasoning'].includes(item?.type))return hold('UNEXPECTED_TOOL_OR_ITEM');
   return true;
  }
  reader.on('line',line=>{
   if(done)return;
   if(++lines>12000||line.length>1024*1024)return hold('CODEX_PROTOCOL_LIMIT');
   let m;try{m=JSON.parse(line)}catch{return hold('CODEX_PROTOCOL_ERROR')}
   if(m?.method&&m.id!==undefined)return hold('UNEXPECTED_SERVER_REQUEST');
   if(m?.id!==undefined){
    if(m.id!==stage||m.error||!m.result)return hold('CODEX_RPC_FAILED_'+stage);
    const r=m.result;
    if(stage===1){stage=2;send({method:'initialized'});getAccount(2)}
    else if(stage===2){
     before=r.account;beforeIdentity=identitySnapshot(r);if(!accountMatches(before,expectedEmail))return hold('ACCOUNT_UNVERIFIED');
     stage=3;send({id:3,method:'thread/start',params:planThreadParams(cwd)});
    }else if(stage===3){
     if(!policyVerified(r))return hold('CODEX_POLICY_NOT_CONFIRMED');
     threadId=r.thread.id;stage=4;send({id:4,method:'account/rateLimits/read'});
    }else if(stage===4){usage=r;stage=5;getAccount(5)}
    else if(stage===5){
     if(identitySnapshot(r)!==beforeIdentity)return hold('ACCOUNT_IDENTITY_CHANGED');
     preflightSnapshot=projectPlanUsage({before,after:r.account,response:usage,expectedEmail,observedAt:now()});
     if(preflightSnapshot.status!=='observed')return hold('ACCOUNT_OR_USAGE_UNVERIFIED');
     if(dryRun)return finish({status:'THREAD_PREFLIGHT_PASS',model:MODEL,provider:'openai',approval:'never',profile,isolatedTools:true,usage:preflightSnapshot,inferenceDispatched:false});
     // Authorization is deliberately supplied by a trusted server adapter; not implemented here.
     let proof;try{proof=authorize?.({usage:preflightSnapshot,now:now()})}catch{return hold('OWNER_APPROVAL_UNVERIFIED')}
     if(proof?.missionApproved!==true||proof?.independentQaReady!==true||proof?.costPolicyVerified!==true||!Number.isSafeInteger(proof.expiresAt)||proof.expiresAt<=now())return hold('OWNER_APPROVAL_UNVERIFIED');
     const gate=assessPlanPreflight(preflightSnapshot,{now:now(),autoReloadDisabled:proof.autoReloadDisabled===true});
     if(!gate.preflightPassed)return hold('PLAN_PREFLIGHT_HOLD');
     stage=6;dispatched=true;
     send({id:6,method:'turn/start',params:{threadId,input:[{type:'text',text:taskPrompt}],outputSchema:schema}});
    }else if(stage===6){
     if(!isId(r.turn?.id)||(turnId&&turnId!==r.turn.id))return hold('CODEX_TURN_INVALID');
     turnId=r.turn.id;stage=7;
    }else if(stage===8){
     usage=r;stage=9;getAccount(9);
    }else if(stage===9){
     if(identitySnapshot(r)!==beforeIdentity)return hold('ACCOUNT_IDENTITY_CHANGED');
     const post=projectPlanUsage({before,after:r.account,response:usage,expectedEmail,observedAt:now()});
     const c=post.credits;
     if(post.status!=='observed'||c?.hasCredits!==false||c?.unlimited!==false||typeof c.balance!=='string'||!/^0+(?:\.0+)?$/.test(c.balance))return hold('POST_TURN_CREDIT_STATE_UNVERIFIED');
     finish({status:'SOURCE_CANDIDATE',source:answer,model:MODEL,usageBefore:preflightSnapshot,usageAfter:post,tokenUsage,independentQa:'PENDING',inferenceDispatched:true,incrementalCost:'UNVERIFIED'});
    }
    return;
   }
   // v0.179 sends workspaceRoutingReady on newly initialized saved-login sessions.
   // This is a readiness notification, not login/switch evidence or authorization.
   // Only before dispatch, and still require subsequent account/usage readback.
   if(m?.method==='account/updated'){
    if(!dispatched&&m.params?.reason==='workspaceRoutingReady')return;
    return hold('CODEX_ACCOUNT_UPDATE_HOLD_STAGE_'+stage);
   }
   if(m?.method==='error')return hold('CODEX_RUNTIME_ERROR_STAGE_'+stage);
   if(m?.method==='model/rerouted')return hold('CODEX_MODEL_REROUTED_STAGE_'+stage);
   if(!dispatched){
    if(/^item\/(started|completed)$|^turn\/(started|completed)$/.test(m?.method??''))return hold('UNEXPECTED_TURN_EVENT');
    return;
   }
   const p=m.params;
   if(m.method==='item/started'||m.method==='item/completed'){
    if(!handleItem(p)||done)return;
    if(m.method==='item/completed'&&p.item.type==='agentMessage'&&p.item.phase!=='commentary'){
     const text=p.item.text;
     if(typeof text!=='string'||text.length>16000)return hold('SOURCE_LIMIT');
     // A partial answer is never accepted as the final source.
     if(p.item.phase!=='partial_answer')answer=text;
    }
   }else if(m.method==='thread/tokenUsage/updated'){
    if(p?.threadId!==threadId||(turnId&&p.turnId!==turnId))return hold('CODEX_EVENT_SCOPE_MISMATCH');
    const t=p.tokenUsage?.total?.totalTokens;
    if(Number.isSafeInteger(t)&&t>=0)tokenUsage=t;
   }else if(m.method==='turn/started'){
    if(p?.threadId!==threadId||!isId(p.turn?.id)||(turnId&&turnId!==p.turn.id))return hold('CODEX_EVENT_SCOPE_MISMATCH');
    turnId=p.turn.id;
   }else if(m.method==='turn/completed'){
    if(stage!==7||p?.threadId!==threadId||p.turn?.id!==turnId||p.turn?.status!=='completed'||typeof answer!=='string')return hold('CODEX_TURN_NOT_COMPLETED');
    let parsed;try{parsed=JSON.parse(answer)}catch{return hold('SOURCE_JSON_INVALID')}
    if(!parsed||Object.keys(parsed).length!==1||typeof parsed.source!=='string'||parsed.source.length<30||Buffer.byteLength(parsed.source)>12000||parsed.source.includes('\0'))return hold('SOURCE_CANDIDATE_INVALID');
    answer=parsed.source;stage=8;send({id:8,method:'account/rateLimits/read'});
   }
  });
  if(typeof cwd!=='string'||typeof expectedEmail!=='string'||!expectedEmail.trim())return hold('OWNER_ACCOUNT_REQUIRED');
  if(!dryRun&&(typeof authorize!=='function'||typeof taskPrompt!=='string'||!taskPrompt.trim()||Buffer.byteLength(taskPrompt)>65536))return hold('MISSION_SCOPE_REQUIRED');
  send({id:1,method:'initialize',params:{clientInfo:{name:'sho-mc-plan-source-candidate',version:'1.0.0'},capabilities:{experimentalApi:true}}});
 });
}
// Only this owner-local dry-run entry point is intentionally exposed for host validation.
// No production adapter selection or live source-turn invocation is shipped.
export async function inspectLocalThread({expectedEmail}={}){
 if(process.platform!=='linux'||process.getuid?.()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 if(typeof expectedEmail!=='string'||!expectedEmail.trim())throw Error('OWNER_ACCOUNT_REQUIRED');
 const home=homedir(),bin=join(home,'.local/node/bin'),cwd=await mkdtemp(join(tmpdir(),'sho-mc-plan-thread-'));
 try{
  const child=spawn(join(bin,'codex'),localArgs(cwd),{cwd,shell:false,stdio:['pipe','pipe','pipe'],
   env:{HOME:home,CODEX_HOME:join(home,'.codex'),PATH:bin+':/usr/bin:/bin',LANG:'C.UTF-8'}});
  return await runPlanProtocol(child,{cwd,expectedEmail,dryRun:true});
 }finally{await rm(cwd,{recursive:true,force:true})}
}
