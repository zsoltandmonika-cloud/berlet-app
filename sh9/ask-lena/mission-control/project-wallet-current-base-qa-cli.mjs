// Explicit owner-local QA only. Does not arm projects, generate or publish.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openSync,closeSync,unlinkSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {readCurrentWalletQa} from './project-wallet-current-base-qa.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)};
try{
 guard(process.platform==='linux'&&process.getuid()!==0&&process.argv.length===2,'OWNER_LOCAL_LINUX_REQUIRED');process.umask(0o077);
 const home=homedir(),directory=join(home,'.local/state/sho-mc-project-execution'),runtime=createOracleAutonomousRuntime({home}),id='MC-003';
 const suspended=()=>guard(runtime.status().every(x=>['not-armed','paused'].includes(x.state)&&!x.operationActive),'PROJECT_NOT_SUSPENDED');
 suspended();guard(!existsSync(join(directory,id+'.lock')),'PROJECT_EXECUTION_LOCKED');
 const lock=join(directory,id+'-current-base-qa.lock');let fd;
 try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('WALLET_REVALIDATION_LOCKED');throw e}
 try{
  const binding=await runtime.walletBinding(id),qa=await runtime.check(id);
  guard(qa.offlineEvidence.m2==='PASS'&&qa.offlineEvidence.m3==='PASS','REVALIDATION_HISTORICAL_QA_REQUIRED');
  for(const phase of ['M2','M3']){
   suspended();guard(!existsSync(join(directory,id+'.lock')),'PROJECT_EXECUTION_LOCKED');
   guard(JSON.stringify(await runtime.walletBinding(id))===JSON.stringify(binding),'WALLET_MAIN_OR_SCOPE_CHANGED');
   let x=readCurrentWalletQa({directory,binding,phase});
   if(x.status==='NOT_STARTED'){
    const child=spawnSync(process.execPath,[fileURLToPath(new URL('./project-wallet-aggregate-browser-qa.cjs',import.meta.url)),'--revalidate-'+phase.toLowerCase(),binding.baseCommit,binding.executionDigest],{stdio:'inherit',timeout:1200000});
    guard(child.status===0&&!child.error,'CURRENT_WALLET_BROWSER_QA_FAILED');
    x=readCurrentWalletQa({directory,binding,phase});
   }
   guard(x.status==='PASS','CURRENT_WALLET_QA_REVIEW_REQUIRED');
   guard(JSON.stringify(await runtime.walletBinding(id))===JSON.stringify(binding),'WALLET_MAIN_OR_SCOPE_CHANGED');suspended();
   console.log('CURRENT_WALLET_MILESTONE='+JSON.stringify(x));
  }
  console.log('WALLET_CURRENT_BASE_QA=PASS M2=PASS M3=PASS HISTORICAL_CANDIDATES_UNCHANGED=YES AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO RELEASE=BLOCKED');
 }finally{closeSync(fd);unlinkSync(lock)}
}catch(e){console.error('WALLET_CURRENT_BASE_QA=HOLD '+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'REVALIDATION_UNAVAILABLE'));process.exitCode=1}
