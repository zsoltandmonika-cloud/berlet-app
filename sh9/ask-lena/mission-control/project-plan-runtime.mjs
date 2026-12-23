// Owner-local, durable planning adapter. No inference, registry writes or release.
// The registry reader must be a trusted server-side source, never client-supplied rows.
import {randomUUID} from 'node:crypto';
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {verifyProjectRegistryRow,resolveProjectRecipe,createBatchScope,sha256} from './project-dispatcher.mjs';
const approvedId=id=>{if(!['MC-002','MC-003'].includes(id))throw Error('UNAPPROVED_PROJECT_REQUEST');return id};
function privateDir(dir){
 mkdirSync(dir,{recursive:true,mode:0o700});
 const st=lstatSync(dir);
 if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED');
}
function save(dir,path,bytes){
 const tmp=join(dir,randomUUID()+'.tmp');
 try{
  const fd=openSync(tmp,'wx',0o600);
  try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
  renameSync(tmp,path);
  const d=openSync(dir,'r');try{fsyncSync(d)}finally{closeSync(d)}
 }finally{if(existsSync(tmp))unlinkSync(tmp)}
}
function read(path){
 if(!existsSync(path))return null;
 const st=lstatSync(path);
 if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>2000000)throw Error('UNSAFE_PROJECT_PLAN');
 const record=JSON.parse(readFileSync(path,'utf8'));
 if(record.version!==1||typeof record.payload!=='string'||sha256(record.payload)!==record.digest)throw Error('PROJECT_PLAN_CORRUPT');
 return JSON.parse(record.payload);
}
export function createProjectPlanRuntime({directory,readRegistry,readTargetCommit,readSource,now=Date.now}){
 if([readRegistry,readTargetCommit,readSource,now].some(x=>typeof x!=='function'))throw Error('TRUSTED_PROJECT_ADAPTERS_REQUIRED');
 privateDir(directory);
 const pending=new Set();
 const pathFor=id=>join(directory,approvedId(id)+'.json');
 async function verifiedRow(id){
  const row=await readRegistry(id);
  if(!row||row.request_id!==id||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('TRUSTED_REGISTRY_ROW_REQUIRED');
  verifyProjectRegistryRow(row);
  return row;
 }
 return {
  // Read only: a persisted plan is historical evidence, NOT permission to dispatch.
  get(id){const result=read(pathFor(id));if(result&&result.requestId!==id)throw Error('PROJECT_PLAN_ID_MISMATCH');return result},
  async prepare(id){
   const path=pathFor(id);
   if(pending.has(id))throw Error('PROJECT_PLAN_BUSY');
   pending.add(id);
   try{
    const row=await verifiedRow(id),targetCommit=await readTargetCommit();
    const plan=await resolveProjectRecipe({row,targetCommit,readSource});
    // Validate every planned batch against every approved milestone before saving.
    for(const milestone of plan.milestones)for(const batch of plan.batches)createBatchScope(plan,batch,milestone.id);
    // Re-read trusted approvals and main to detect changes during asynchronous planning.
    const fresh=await verifiedRow(id);
    if(fresh.revision!==row.revision||fresh.scope_sha256!==row.scope_sha256||await readTargetCommit()!==targetCommit)throw Error('PROJECT_PLAN_INPUT_CHANGED');
    const result={version:1,requestId:id,registryRevision:row.revision,registryDigest:row.scope_sha256,targetCommit,preparedAt:now(),status:'plan-verified',executionStarted:false,productionWrites:false,plan};
    const payload=JSON.stringify(result);
    save(directory,path,JSON.stringify({version:1,payload,digest:sha256(payload)}));
    return result;
   }finally{pending.delete(id)}
  }
 };
}
