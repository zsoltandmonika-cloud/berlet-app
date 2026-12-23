// Systemd one-shot worker. This deployment is deliberately observation-only
// until real milestone adapters and a separate activation gate are installed.
import {mkdirSync,lstatSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
const ids=['MC-002','MC-003'];
const code=e=>/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'SCHEDULER_SERVICE_UNAVAILABLE';
export async function runObserver({runtime,directory,now=Date.now}){
 if(typeof runtime?.status!=='function'||typeof runtime?.cycle!=='function')throw Error('TRUSTED_RUNTIME_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const st=lstatSync(directory);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED');
 const lock=join(directory,'observer.lock');let fd;
 try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('OBSERVER_LOCKED_REVIEW_REQUIRED');throw e}
 try{
  let result;
  try{
   const projects=runtime.status();
   if(!Array.isArray(projects)||projects.length!==2||projects.some((x,i)=>x.requestId!==ids[i]||!['not-armed','paused'].includes(x.state)||x.adaptersReady!==false))throw Error('OBSERVER_PROJECT_NOT_SUSPENDED');
   const cycle=await runtime.cycle();
   if(cycle?.status!=='IDLE'||cycle.reason!=='NO_ARMED_PROJECT'||cycle.productionWrites!==false)throw Error('OBSERVER_SCHEDULER_NOT_IDLE');
   result={status:'IDLE',reason:'NO_ARMED_PROJECT',projects:projects.map(({requestId,state})=>({requestId,state}))};
  }catch(e){result={status:'HOLD',reason:code(e),projects:[]}}
  const record={version:1,observedAt:now(),mode:'observation-only',...result,executionAdaptersReady:false,releaseAuthorized:false,productionWrites:false};
  const payload=JSON.stringify(record),digest=createHash('sha256').update(payload).digest('hex'),tmp=join(directory,randomUUID()+'.tmp'),out=join(directory,'heartbeat.json');
  try{const f=openSync(tmp,'wx',0o600);try{writeFileSync(f,JSON.stringify({payload,sha256:digest}));fsyncSync(f)}finally{closeSync(f)}
   renameSync(tmp,out);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
  return record;
 }finally{closeSync(fd);unlinkSync(lock)}
}
async function main(){
 if(process.platform!=='linux'||process.getuid()===0||process.argv.length!==2)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const record=await runObserver({runtime:createOracleAutonomousRuntime(),directory:join(homedir(),'.local/state/sho-mc-autonomous-observer')});
 console.log('AUTONOMOUS_SERVICE='+JSON.stringify(record));
 if(record.status!=='IDLE')process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error('AUTONOMOUS_SERVICE_HOLD='+code(e));process.exitCode=1});
