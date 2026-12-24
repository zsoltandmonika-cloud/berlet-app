// Single composition for mobile commands, milestone scheduling and release.
import {mkdirSync,lstatSync,openSync,closeSync,unlinkSync,fsyncSync} from 'node:fs';
import {join} from 'node:path';
import {createProjectCommandService} from './project-command-service.mjs';
const ids=['MC-002','MC-003'];
const guard=(ok,code)=>{if(!ok)throw Error(code)};
export function createAutonomyStack({directory,runtime,release=null,activationEnabled=false,developmentOnly=false}){
 guard(typeof runtime?.cycle==='function'&&typeof runtime?.status==='function','TRUSTED_RUNTIME_REQUIRED');
 guard(activationEnabled!==true||developmentOnly===true||['get','start','poll'].every(k=>typeof release?.[k]==='function'),'TRUSTED_RELEASE_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);
 guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 const commands=createProjectCommandService({runtime,release,activationEnabled,developmentOnly}),lock=join(directory,'stack.lock');
 async function exclusive(fn){let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('AUTONOMY_BUSY_OR_RECOVERY_REQUIRED');throw e}
  try{return await fn()}finally{closeSync(fd);unlinkSync(lock);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}}
 }
 return {list:commands.list,command:(id,body)=>exclusive(()=>commands.command(id,body)),
  cycle:()=>exclusive(async()=>{
   const states=runtime.status();
   if(activationEnabled!==true)return {status:states.every(x=>['not-armed','paused'].includes(x.state))?'IDLE':'HOLD',reason:'ACTIVATION_DISABLED'};
   if(states.some(x=>x.operationActive))return {status:'HOLD',reason:'AMBIGUOUS_OPERATION_REVIEW_REQUIRED'};
   if(developmentOnly===true)return runtime.cycle();
   const txs=ids.map(id=>({id,tx:release.get(id)}));
   if(txs.some(({tx})=>tx&&['hold','merge-intent','rollback-intent'].includes(tx.stage)))return {status:'HOLD',reason:'RELEASE_RECOVERY_REQUIRED'};
   const inFlight=txs.filter(({tx})=>tx&&['deploying','restoring'].includes(tx.stage));
   if(inFlight.length>1)return {status:'HOLD',reason:'MULTIPLE_RELEASES_REVIEW_REQUIRED'};
   if(inFlight.length===1)return {status:'RELEASE',transaction:await release.poll(inFlight[0].id)};
   const next=states.find(x=>x.state==='release-review'&&x.adaptersReady===true&&x.completedMilestones===6&&!release.get(x.requestId));
   if(next)return {status:'RELEASE',transaction:await release.start(next.requestId)};
   return runtime.cycle();
  })
 };
}
