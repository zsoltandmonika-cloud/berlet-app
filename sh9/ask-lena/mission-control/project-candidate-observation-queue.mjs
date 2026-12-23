// Immutable, private offline QA job queue and measured reports. No automatic
// full-acceptance signature is issued from a partial browser observation.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256} from './project-dispatcher.mjs';
import {encodeCandidateFiles,decodeCandidateFiles,candidateManifest} from './project-cumulative-candidate.mjs';
import {runCandidateObservation,verifyQaInput} from './project-independent-candidate-observation.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function createCandidateObservationQueue({directory,readBlob,capture}){
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_QA_DIRECTORY_REQUIRED');
 const stem=b=>{guard(['MC-002','MC-003'].includes(b?.requestId)&&['M2','M3','M4'].includes(b.phase)&&hash(b.candidateSha256),'QA_JOB_BINDING_INVALID');return b.requestId+'-'+b.phase+'-'+b.candidateSha256};
 const path=(b,s)=>join(directory,stem(b)+'-'+s+'.json');
 function read(p){
  if(!existsSync(p))return null;
  const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<64000000,'QA_JOB_FILE_UNSAFE');
  const e=JSON.parse(readFileSync(p,'utf8'));guard(typeof e.payload==='string'&&sha256(e.payload)===e.sha256,'QA_JOB_CORRUPT');return {record:JSON.parse(e.payload),digest:e.sha256};
 }
 function put(p,record){
  const payload=JSON.stringify(record),digest=sha256(payload),previous=read(p);
  if(previous){guard(previous.digest===digest,'QA_JOB_CONFLICT');return previous}
  const tmp=join(directory,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{
   try{writeFileSync(fd,JSON.stringify({payload,sha256:digest}));fsyncSync(fd)}finally{closeSync(fd)}
   try{linkSync(tmp,p)}catch(e){if(e.code!=='EEXIST')throw e}
   const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
  const x=read(p);guard(x.digest===digest,'QA_JOB_CONFLICT');return x;
 }
 function enqueue(binding,{plan,files,manifests=null}){
  guard(plan?.requestId===binding.requestId&&plan.targetBaseCommit===binding.baseCommit&&plan.registryDigest===binding.registryDigest&&plan.executionDigest===binding.executionDigest,'QA_JOB_PLAN_BINDING_INVALID');
  return put(path(binding,'request'),{version:1,kind:'offline-candidate-observation-request',binding,plan,files:encodeCandidateFiles(files),manifests,productionWrites:false,releaseAuthorized:false}).digest;
 }
 function pending(){
  return readdirSync(directory).filter(n=>/^MC-00[23]-M[234]-[a-f0-9]{64}-request\.json$/.test(n)).sort().map(n=>read(join(directory,n))).filter(x=>!read(path(x.record.binding,'report'))).map(x=>x.record.binding);
 }
 async function run(binding){
  guard(typeof readBlob==='function','QA_GIT_READER_REQUIRED');
  const req=read(path(binding,'request'));guard(req&&req.record.kind==='offline-candidate-observation-request'&&JSON.stringify(req.record.binding)===JSON.stringify(binding),'QA_JOB_REQUEST_INVALID');
  const out=path(binding,'report'),previous=read(out);if(previous)return previous;
  const lock=path(binding,'run.lock');let fd;
  try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('QA_JOB_LOCKED_REVIEW_REQUIRED');throw e}
  try{
   const {plan,manifests}=req.record,files=decodeCandidateFiles(req.record.files);
   await verifyQaInput({binding,plan,files,manifests,readBlob});
   const report=await runCandidateObservation({binding,plan,files,manifests,readBlob,...(capture?{capture}:{})});
   guard(read(path(binding,'request')).digest===req.digest,'QA_JOB_INPUT_CHANGED');
   return put(out,{...report,requestSha256:req.digest});
  }finally{closeSync(fd);unlinkSync(lock)}
 }
 function readVerifiedReport(b){
  const q=read(path(b,'request')),x=read(path(b,'report'));
  if(!x)return null;
  const r=x.record;
  guard(q?.record?.version===1&&q.record.kind==='offline-candidate-observation-request'&&JSON.stringify(q.record.binding)===JSON.stringify(b)&&q.record.productionWrites===false&&q.record.releaseAuthorized===false,'QA_OBSERVATION_REQUEST_MISSING_OR_CHANGED');
  const files=candidateManifest(decodeCandidateFiles(q.record.files));
  guard(r.version===1&&r.kind==='offline-candidate-observation'&&JSON.stringify(r.binding)===JSON.stringify(b)&&r.requestSha256===q.digest&&JSON.stringify(r.files)===JSON.stringify(files)&&r.manifestSha256===sha256(JSON.stringify(files))&&r.offlineOnly===true&&r.fullAcceptance===false&&r.physicalUat===false&&r.securityAuditComplete===false&&r.designAcceptanceComplete===false&&r.productionWrites===false&&r.releaseAuthorized===false&&Array.isArray(r.findings)&&['PASS','FAIL'].includes(r.status)&&(r.status==='PASS')===(r.findings.length===0),'QA_OBSERVATION_REPORT_UNBOUND');
  if(r.status==='PASS'){
   guard(['original','quietLuxury'].every(t=>Array.isArray(r.matrices?.[t]?.base)&&r.matrices[t].base.length>0&&Array.isArray(r.matrices[t].candidate)&&r.matrices[t].candidate.length===r.matrices[t].base.length),'QA_OBSERVATION_MATRIX_MISSING');
  }
  return x;
 }
 return {enqueue,pending,run,readReport:b=>read(path(b,'report')),readVerifiedReport};
}
