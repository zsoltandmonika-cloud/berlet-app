// Readiness report only. Never starts an AI turn, arms projects, stages or publishes.
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {lstatSync} from 'node:fs';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {createConfiguredOracleAutonomy} from './project-oracle-integrated-autonomy.mjs';
import {loadSourcePublicKey} from './project-oracle-execution-sources.mjs';
import {generateProjectSource} from './project-codex-adapter.mjs';
const code=e=>/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:e?.code==='ENOENT'?'FILE_NOT_FOUND':'CHECK_UNAVAILABLE';
export async function collectOracleReadiness({checks}){
 const results=[];
 for(const [name,check] of Object.entries(checks)){
  try{const detail=await check();results.push({name,status:detail?.ready===true?'PASS':'HOLD',reason:detail?.reason??null})}
  catch(e){results.push({name,status:'HOLD',reason:code(e)})}
 }
 return {checks:results,readyForActivation:results.every(x=>x.status==='PASS'),activationEnabled:false,productionWrites:false,aiCallsStarted:false};
}
async function main(){
 if(process.platform!=='linux'||process.getuid()===0||process.argv.length!==2)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const home=homedir(),repo=join(home,'sho-mc-dynamic.jtRHhd'),state=join(home,'.local/state'),config=join(home,'.config/sho-mc-independent-sources');
 const runtime=createOracleAutonomousRuntime({home}),ids=['MC-002','MC-003'];
 if(runtime.status().some(x=>!['not-armed','paused'].includes(x.state)||x.operationActive))throw Error('PROJECT_NOT_SUSPENDED');
 const pass=()=>({ready:true});
 let configured;
 const checks={
  observerTimer:()=>{execFileSync('systemctl',['is-active','--quiet','sho-mc-autonomous-observer-v1.timer'],{timeout:5000,stdio:'ignore'});return pass()},
  dynamicServer:()=>{execFileSync('systemctl',['is-active','--quiet','sho-mc-dynamic-v1'],{timeout:5000,stdio:'ignore'});return pass()},
  registryAndMain:async()=>{for(const id of ids){const x=await runtime.check(id);if(x.baselineFilesVerified!==true)throw Error('BASELINE_NOT_VERIFIED');console.log('PROJECT_BASELINE='+JSON.stringify({requestId:id,baseCommit:x.baseCommit,executionDigest:x.executionDigest,baseReconciliationRequired:x.baseReconciliationRequired,offlineEvidence:x.offlineEvidence}));}return pass()},
  reconciliation:async()=>{for(const id of ids)await runtime.readVerifiedPlan(id);return pass()},
  codex:async()=>{if(await generateProjectSource('',{preflightOnly:true})!=='PREFLIGHT_OK')throw Error('CODEX_PREFLIGHT_FAILED');return pass()},
  browser:async()=>{
   const require=createRequire(import.meta.url),{chromium}=require('playwright');
   const b=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-pings']});
   try{const page=await b.newPage({serviceWorkers:'block'});await page.setContent('<title>SHO offline readiness</title>');if(await page.title()!=='SHO offline readiness')throw Error('BROWSER_SMOKE_FAILED')}finally{await b.close()}
   return pass();
  },
  fundingKey:()=>{loadSourcePublicKey(join(config,'funding.pub.pem'));return pass()},
  candidateQaKey:()=>{loadSourcePublicKey(join(config,'candidate-qa.pub.pem'));return pass()},
  deviceUatKey:()=>{loadSourcePublicKey(join(config,'device-uat.pub.pem'));return pass()},
  releaseQaKey:()=>{loadSourcePublicKey(join(config,'release-qa.pub.pem'));return pass()},
  configuredRuntime:()=>{configured=createConfiguredOracleAutonomy({home,activationEnabled:false});if(configured.adapterStatus().some(x=>x.missing.length||!x.fundingAdapterInstalled))throw Error('LIVE_ADAPTER_CHAIN_INCOMPLETE');return pass()},
  funding:async()=>{if(!configured)return {ready:false,reason:'SOURCE_CONFIGURATION_REQUIRED'};for(const id of ids){const f=await configured.execution.readFunding(id);if(f.verified!==true)return {ready:false,reason:f.reason??'FUNDING_NOT_VERIFIED'}}return pass()},
  walletHistory:async()=>{const p=await runtime.check('MC-003');return {ready:p.offlineEvidence.m2==='PASS'&&p.offlineEvidence.m3==='PASS',reason:p.offlineEvidence.m2==='PASS'&&p.offlineEvidence.m3==='PASS'?null:'WALLET_HISTORICAL_QA_REQUIRED'}},
  travelHero:async()=>{if(!configured)return {ready:false,reason:'SOURCE_CONFIGURATION_REQUIRED'};await configured.execution.readHero('MC-002',(await runtime.readVerifiedPlan('MC-002')).plan);return pass()},
  evidenceDirectories:()=>{for(const name of ['sho-mc-independent-sources','sho-mc-independent-acceptance']){const s=lstatSync(join(state,name));if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('PRIVATE_EVIDENCE_DIRECTORY_REQUIRED')}return pass()},
  offlineObservationWorker:()=>{
   const unit='sho-mc-candidate-observation-v1';
   execFileSync('systemctl',['is-active','--quiet',unit+'.timer'],{timeout:5000,stdio:'ignore'});
   const info=Object.fromEntries(execFileSync('systemctl',['show',unit+'.service','--property=Result,PrivateNetwork,ProtectHome,NoNewPrivileges,User,ExecStart,ExecStartPre'],{timeout:5000,encoding:'utf8'}).trim().split('\n').map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)]}));
   const s=lstatSync('/opt/'+unit+'/project-candidate-observation-worker.mjs');
   if(!s.isFile()||s.isSymbolicLink()||s.uid!==0||(s.mode&0o022)!==0||info.PrivateNetwork!=='yes'||info.ProtectHome!=='tmpfs'||info.NoNewPrivileges!=='yes'||info.User!=='ubuntu'||info.Result!=='success'||!info.ExecStart?.includes('/opt/'+unit+'/project-candidate-observation-worker.mjs')||!info.ExecStartPre?.includes('--smoke'))return {ready:false,reason:'OFFLINE_WORKER_RUNTIME_UNVERIFIED'};
   return pass();
  },
  // A configured reader and an enrolled public key are NOT a verified worker.
  independentWorkers:()=>({ready:false,reason:'INDEPENDENT_QA_AND_DEVICE_PRODUCERS_NOT_VERIFIED'}),
 };
 const result=await collectOracleReadiness({checks});
 for(const x of result.checks)console.log('ORACLE_READINESS='+JSON.stringify(x));
 console.log('ORACLE_INTEGRATED_PREFLIGHT='+JSON.stringify(result));
 console.log('PILOTS_SUSPENDED=YES AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO ACTIVATION=DISABLED');
 if(!result.readyForActivation)process.exitCode=2;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))main().catch(e=>{console.error('ORACLE_INTEGRATED_PREFLIGHT=HOLD '+code(e));process.exitCode=1});
