// Single-flight scheduler for explicitly armed projects. The controller owns
// durable checkpoints; the scheduler never arms projects or overrides holds.
import {mkdirSync,lstatSync,openSync,closeSync,unlinkSync,fsyncSync} from 'node:fs';
import {join} from 'node:path';
const ids=['MC-002','MC-003'];
const code=e=>/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'SCHEDULER_UNCERTAIN';
export function createProjectScheduler({directory,controller,log=()=>{}}){
 if(typeof controller?.get!=='function'||typeof controller?.tick!=='function'||typeof log!=='function')throw Error('TRUSTED_SCHEDULER_ADAPTER_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const st=lstatSync(directory);
 if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED');
 const lock=join(directory,'scheduler.lock');
 const emit=x=>{log(x);return x};
 return {async cycle(){
  let fd;
  try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')return emit({status:'HOLD',reason:'SCHEDULER_LOCKED_REVIEW_REQUIRED',productionWrites:false});throw e}
  try{
   // Observe every project before choosing any action. Never run a second
   // project while an interrupted in-flight operation is unresolved.
   const states=ids.map(id=>({id,state:controller.get(id)}));
   if(states.some(x=>x.state?.operation))return emit({status:'HOLD',reason:'AMBIGUOUS_OPERATION_REVIEW_REQUIRED',productionWrites:false});
   const eligible=states.filter(x=>['queued','awaiting-qa'].includes(x.state?.status)).sort((a,b)=>Number(a.state.status==='awaiting-qa')-Number(b.state.status==='awaiting-qa')||a.state.updatedAt-b.state.updatedAt||a.id.localeCompare(b.id));
   if(!eligible.length)return emit({status:'IDLE',reason:'NO_ARMED_PROJECT',productionWrites:false});
   const {id}=eligible[0];
   const v=await controller.tick(id);
   return emit({status:'TICK',requestId:id,projectStatus:v?.status??'unknown',completedMilestones:v?.receipts?.length??0,reason:v?.reason??null,productionWrites:false});
  }catch(e){return emit({status:'HOLD',reason:code(e),productionWrites:false})}
  finally{closeSync(fd);unlinkSync(lock);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}}
 }};
}
