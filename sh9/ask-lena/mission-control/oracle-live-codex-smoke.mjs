// One owner-local acceptance turn ONLY. No service wiring, GitHub writes or project intake.
import {spawn,spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {homedir,tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {mkdtempSync,mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,rmSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {MODEL,localArgs,runPlanProtocol} from './codex-plan-source-adapter.mjs';
import {assessPlanPreflight} from './codex-plan-usage.mjs';
import {independentPreflight,task,smokeSourceAllowed} from './oracle-independent-qa-preflight.mjs';
import {checkDynamic} from './dynamic-qa.mjs';
const home=homedir(),bin=join(home,'.local/node/bin'),binary=join(bin,'codex');
const root=join(home,'.local/state/sho-mc-live-smoke-v1');
const attempt=join(root,'attempt.json');
export const approvalText='OFF SMOKE';
export const taskPrompt='Return only JSON with a source string containing one JavaScript module: export a function named solve with exactly one parameter n; return 2 times n plus 1. Use only one return expression, no imports, I/O, globals, tools or other code. Do not execute anything.';
const digest=x=>createHash('sha256').update(x).digest('hex');
const taskDigest=digest(JSON.stringify({version:1,model:MODEL,task,taskPrompt}));
function need(ok,code){if(!ok)throw Error(code)}
function privateDir(p){const s=lstatSync(p);need(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'PRIVATE_DIRECTORY_UNSAFE')}
export function readOwner(){
 const d=join(home,'.config/sho-mc-gauge'),f=join(d,'owner-email');privateDir(d);
 const s=lstatSync(f);need(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=320,'OWNER_FILE_UNSAFE');
 const email=readFileSync(f,'utf8').trim();need(/^[^@\s]+@[^@\s]+$/.test(email),'OWNER_EMAIL_INVALID');return email
}
function syncDir(p){const fd=openSync(p,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function createPrivateFile(p,obj){
 const fd=openSync(p,'wx',0o600);try{writeFileSync(fd,JSON.stringify(obj,null,2)+'\n');fsyncSync(fd)}finally{closeSync(fd)}syncDir(root)
}
function updateReceipt(obj){
 const p=join(root,'receipt-next.json');createPrivateFile(p,obj);renameSync(p,attempt);syncDir(root)
}
const offFeatures=['unified_exec','shell_snapshot','shell_snapshot_v2','apps','plugins','multi_agent','multi_agent_v2','goals','hooks','tool_search','request_permissions','apply_patch_freeform','standalone_web_search'];
export function smokeArgs(cwd){
 return [...localArgs(cwd),...offFeatures.flatMap(k=>['-c','features.'+k+'=false']),
 '-c','features.skip_host_skill_discovery=true','-c','web_search="disabled"','-c','project_doc_max_bytes=0',
 '-c','model_reasoning_effort="low"','-c','service_tier="default"','-c','mcp_servers={}']
}
// No auth/token inspection. Reject active custom user config rather than editing it.
const configCheck="import os,pathlib,sys,tomllib,stat\nh=pathlib.Path(sys.argv[1]); ch=h/\".codex\"; uid=os.getuid()\ndef fail():print(\"USER_CONFIG_REVIEW_REQUIRED\");sys.exit(1)\ntry:\n    if any(os.path.lexists(p) for p in (ch/\"AGENTS.md\",ch/\"AGENTS.override.md\",pathlib.Path(\"/etc/codex/config.toml\"),pathlib.Path(\"/tmp/AGENTS.md\"),pathlib.Path(\"/tmp/.codex/config.toml\"))):fail()\n    p=ch/\"config.toml\"\n    if os.path.lexists(p):\n        s=p.lstat()\n        if not stat.S_ISREG(s.st_mode) or s.st_uid!=uid or s.st_size>65536 or s.st_mode&0o022:fail()\n        d=tomllib.loads(p.read_text())\n        ordinary={\"model\",\"model_reasoning_effort\",\"model_reasoning_summary\",\"model_verbosity\",\"personality\",\"approval_policy\",\"sandbox_mode\",\"service_tier\",\"cli_auth_credentials_store\",\"forced_login_method\",\"model_provider\",\"check_for_update_on_startup\",\"notice\",\"tui\",\"projects\",\"features\",\"mcp_servers\",\"plugins\"}\n        if set(d)-ordinary:fail()\n        if d.get(\"model_provider\",\"openai\")!=\"openai\" or d.get(\"forced_login_method\",\"chatgpt\")!=\"chatgpt\":fail()\n        if d.get(\"mcp_servers\") or d.get(\"plugins\"):fail()\n        if any(set(v)-{\"trust_level\"} for v in d.get(\"projects\",{}).values()):fail()\n        if any(v is not False and k not in set(sys.argv[2:]) for k,v in d.get(\"features\",{}).items()):fail()\n    print(\"USER_CONFIG_CHECK_PASS\")\nexcept Exception:fail()";
export function verifyConfig(){
 const r=spawnSync('/usr/bin/python3',['-I','-c',configCheck,home,...offFeatures,'shell_tool','skip_host_skill_discovery'],{encoding:'utf8',timeout:10000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
 need(r.status===0&&r.stdout.trim()==='USER_CONFIG_CHECK_PASS','USER_CONFIG_REVIEW_REQUIRED')
}
export async function main(){
 process.umask(0o077);
 need(process.platform==='linux'&&process.getuid()!==0&&process.stdin.isTTY&&process.stdout.isTTY,'OWNER_TTY_REQUIRED');
 if(existsSync(root)){privateDir(root);need(!existsSync(attempt)&&!existsSync(join(root,'receipt-next.json')),'SMOKE_ALREADY_ATTEMPTED_REVIEW_RECEIPT')}
 const expectedEmail=readOwner();
 verifyConfig();
 const env={HOME:home,CODEX_HOME:join(home,'.codex'),PATH:bin+':/usr/bin:/bin',LANG:'C.UTF-8'};
 const version=spawnSync(binary,['--version'],{env,encoding:'utf8',timeout:10000});
 need(version.status===0&&/\b0\.179\.0\b/.test(version.stdout),'CODEX_VERSION_CHANGED');
 const qa=await independentPreflight();need(qa.status==='INDEPENDENT_QA_PREFLIGHT_PASS','QA_UNVERIFIED');
 console.log('INDEPENDENT_QA_PREFLIGHT_PASS');
 console.log('One synthetic source-only turn: solve(n) = 2*n+1. No mail, repo data, tools or deployment.');
 console.log('Check the Plus account Usage & billing now: automatic reload OFF and purchased credits 0. No paid fallback or paid reset.');
 const rl=createInterface({input:process.stdin,output:process.stdout});
 let consent;try{consent=(await rl.question('Only if checked and you approve this one turn, type OFF SMOKE: ')).trim()}finally{rl.close()}
 if(consent!==approvalText){console.log('CANCELLED_NO_INFERENCE');return}
 const expiresAt=Date.now()+180000;
 verifyConfig();
 const cwd=mkdtempSync(join(tmpdir(),'sho-mc-live-smoke-'));
 let committed=false,receipt=null;
 try{
  const child=spawn(binary,smokeArgs(cwd),{cwd,shell:false,stdio:['pipe','pipe','pipe'],env});
  const result=await runPlanProtocol(child,{cwd,expectedEmail,taskPrompt,dryRun:false,timeoutMs:150000,
   authorize({usage,now}){
    if(committed||now>=expiresAt||!assessPlanPreflight(usage,{now,autoReloadDisabled:true}).preflightPassed)return null;
    if(!existsSync(root)){try{mkdirSync(root,{mode:0o700});syncDir(dirname(root))}catch(e){if(e.code!=='EEXIST')throw e}}
    privateDir(root);
    receipt={version:1,mission:'MC-LIVE-SMOKE-001',scopeSha256:taskDigest,model:MODEL,status:'DISPATCH_INTENT',approvedAt:expiresAt-180000,
     expiresAt,ownerAttestedAutomaticReloadOff:true,independentQaPreflight:qa,usageBefore:usage,productionWrites:false,incrementalCost:'UNVERIFIED'};
    // Fixed one-shot path, exclusive durable intent BEFORE sending turn/start.
    createPrivateFile(attempt,receipt);committed=true;
    return {missionApproved:true,independentQaReady:true,costPolicyVerified:true,autoReloadDisabled:true,expiresAt}
   }});
  need(committed&&result.status==='SOURCE_CANDIDATE'&&result.inferenceDispatched===true,'LIVE_CANDIDATE_UNVERIFIED');
  need(smokeSourceAllowed(result.source),'SMOKE_SOURCE_REJECTED');
  const evidence=await checkDynamic(result.source,task);
  need(evidence.qa==='PASS'&&evidence.cases===6&&evidence.sourceSha256===digest(result.source),'INDEPENDENT_QA_FAILED');
  receipt={...receipt,status:'LIVE_CODEX_SMOKE_PASS',finishedAt:Date.now(),usageAfter:result.usageAfter,tokenUsage:result.tokenUsage,
   inferenceDispatched:true,independentQa:evidence,source:result.source,incrementalCost:'UNVERIFIED'};
  updateReceipt(receipt);
  console.log(JSON.stringify({status:receipt.status,model:MODEL,inferenceDispatched:true,qa:evidence.qa,cases:evidence.cases,
   fiveHourBefore:receipt.usageBefore.windows.fiveHour.remainingPercent,fiveHourAfter:receipt.usageAfter.windows.fiveHour.remainingPercent,
   weeklyBefore:receipt.usageBefore.windows.weekly.remainingPercent,weeklyAfter:receipt.usageAfter.windows.weekly.remainingPercent,
   purchasedCreditsBefore:receipt.usageBefore.credits.balance,purchasedCreditsAfter:receipt.usageAfter.credits.balance,
   incrementalCost:'UNVERIFIED',receipt:attempt,productionWrites:false,executionEnabled:false},null,2));
 }catch(e){
  const reason=typeof e.message==='string'&&/^[A-Z_0-9]+$/.test(e.message)?e.message:'LIVE_SMOKE_FAILED';
  if(committed){try{updateReceipt({...receipt,status:'HOLD',reason,finishedAt:Date.now(),inferenceMayHaveDispatched:true})}catch{}
   console.error('NO_RETRY_REVIEW_DURABLE_RECEIPT')}
  else console.error('NO_DISPATCH_INTENT_RECORDED');
  throw Error(reason)
 }finally{rmSync(cwd,{recursive:true,force:true})}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await main()}catch(e){console.error('HOLD='+(/^[A-Z_0-9]+$/.test(e.message)?e.message:'LIVE_SMOKE_FAILED'));process.exitCode=1}
}
