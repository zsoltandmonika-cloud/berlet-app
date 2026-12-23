// Bind the actual Git staging output to a durable, immutable release input.
// Staging is not acceptance; independent QA and physical UAT remain mandatory.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256,verifyProjectRegistryRow} from './project-dispatcher.mjs';
import {stageWholeProject} from './project-whole-release-stage.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
export function createWholeStageStore({directory,repo,readRegistry,readVerifiedPlan,readMain,readFinalCandidate}){
 guard([readRegistry,readVerifiedPlan,readMain,readFinalCandidate].every(f=>typeof f==='function'),'TRUSTED_STAGE_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);
 guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 const file=id=>{guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');return join(directory,id+'.json')};
 function get(id){
  const p=file(id);if(!existsSync(p))return null;
  const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<100000,'UNSAFE_STAGE_RECORD');
  const x=JSON.parse(readFileSync(p,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'STAGE_RECORD_CORRUPT');
  const r=JSON.parse(x.payload),q=r.receipt;
  guard(r.version===1&&r.requestId===id&&hash(r.registryDigest)&&hash(r.finalCandidateSha256)&&q?.requestId===id&&q.kind==='whole-project'&&git(q.head)&&git(q.base)&&hash(q.executionDigest)&&hash(q.manifestSha256)&&Array.isArray(q.files)&&sha256(JSON.stringify(q.files))===q.manifestSha256&&git(r.rollbackCommit)&&git(r.rollbackTree)&&r.localOnly===true&&r.releaseAuthorized===false&&r.productionWrites===false,'STAGE_RECORD_INVALID');
  return r;
 }
 async function inputs(id){
  const row=await readRegistry(id),v=verifyProjectRegistryRow(row),r=await readVerifiedPlan(id),p=r?.plan,c=await readFinalCandidate(id);
  guard(v.requestId===id&&r?.status==='plan-verified'&&r.requestId===id&&r.registryDigest===v.registryDigest&&p?.requestId===id&&p.registryDigest===v.registryDigest&&r.targetCommit===p.targetBaseCommit&&await readMain()===p.targetBaseCommit,'STAGE_PLAN_BINDING_CHANGED');
  guard(c?.requestId===id&&c.phase==='M4'&&c.status==='candidate-ready'&&c.registryDigest===p.registryDigest&&c.executionDigest===p.executionDigest&&c.baseCommit===p.targetBaseCommit&&c.productionWrites===false&&c.releaseAuthorized===false&&Array.isArray(c.files)&&hash(c.candidateSha256),'FINAL_M4_CANDIDATE_REQUIRED');
  const digest=sha256(JSON.stringify(c.files.map(f=>({path:f.path,originalSha256:f.originalSha256,sha256:f.sha256}))));
  guard(digest===c.candidateSha256,'FINAL_CANDIDATE_MANIFEST_INVALID');
  return {row,p,c};
 }
 async function stage(id){
  const path=file(id),lock=path+'.lock';let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('STAGING_LOCKED_REVIEW_REQUIRED');throw e}
  try{
   const {row,p,c}=await inputs(id),previous=get(id);
   if(previous)guard(previous.registryDigest===p.registryDigest&&previous.receipt.base===p.targetBaseCommit&&previous.receipt.executionDigest===p.executionDigest&&previous.finalCandidateSha256===c.candidateSha256,'STAGE_RECORD_CONFLICT');
   // Even an idempotent retry checks the real local Git refs and candidate bytes.
   const staged=stageWholeProject({repo,row,plan:p,files:c.files}),fresh=await inputs(id);
   guard(fresh.p.executionDigest===p.executionDigest&&fresh.c.candidateSha256===c.candidateSha256&&fresh.p.registryDigest===p.registryDigest,'STAGE_INPUT_CHANGED');
   const record={version:1,requestId:id,registryDigest:p.registryDigest,finalCandidateSha256:c.candidateSha256,...staged};
   if(previous){guard(JSON.stringify(previous)===JSON.stringify(record),'STAGE_RECORD_CONFLICT');return previous}
   const payload=JSON.stringify(record),tmp=join(directory,randomUUID()+'.tmp'),f=openSync(tmp,'wx',0o600);
   try{try{writeFileSync(f,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(f)}finally{closeSync(f)}
    linkSync(tmp,path);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
   }finally{if(existsSync(tmp))unlinkSync(tmp)}
   guard(JSON.stringify(get(id))===payload,'STAGE_RECORD_READBACK_FAILED');return record;
  }finally{closeSync(fd);unlinkSync(lock)}
 }
 return {get,stage};
}
