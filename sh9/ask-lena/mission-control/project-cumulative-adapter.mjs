// Durable continuation; a persisted intent without a candidate is never replayed.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256,verifyProjectRegistryRow} from './project-dispatcher.mjs';
import {buildCumulativeCandidate,verifyCumulativeFiles,encodeCandidateFiles,decodeCandidateFiles} from './project-cumulative-candidate.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function createCumulativeAdapter({directory,readVerifiedPlan,readRegistry,readOriginal,readParent,readHero,generate,readFunding,readIndependentQa}){
 guard([readVerifiedPlan,readRegistry,readOriginal,readParent,readHero,generate,readFunding,readIndependentQa].every(f=>typeof f==='function'),'TRUSTED_CONTINUATION_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 function file(id,phase,suffix){guard(['MC-002','MC-003'].includes(id)&&['M3','M4'].includes(phase)&&!(id==='MC-003'&&phase==='M3'),'CONTINUATION_PHASE_INVALID');return join(directory,id+'-'+phase+'-'+suffix+'.json')}
 function read(path){
  if(!existsSync(path))return null;
  const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<24000000,'CONTINUATION_RECORD_UNSAFE');
  const e=JSON.parse(readFileSync(path,'utf8'));guard(typeof e.payload==='string'&&sha256(e.payload)===e.sha256,'CONTINUATION_RECORD_CORRUPT');return JSON.parse(e.payload);
 }
 function put(path,record){
  const payload=JSON.stringify(record),tmp=join(directory,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{try{writeFileSync(fd,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(fd)}finally{closeSync(fd)}
   linkSync(tmp,path);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
 }
 async function bind(id,phase,v){
  file(id,phase,'candidate');
  const r=await readVerifiedPlan(id),p=r?.plan,row=await readRegistry(id),reg=verifyProjectRegistryRow(row);
  guard(r?.requestId===id&&r.status==='plan-verified'&&p?.requestId===id&&p.registryDigest===v.registryDigest&&p.executionDigest===v.executionDigest&&p.targetBaseCommit===v.baseCommit&&reg.registryDigest===p.registryDigest&&reg.sourceBaseCommit===p.sourceBaseCommit,'CONTINUATION_PLAN_CHANGED');
  return {p,reg};
 }
 async function parentFor(id,phase,p){
  const previous=phase==='M3'?'M2':'M3',a=await readParent(id,previous,p);
  guard(a?.requestId===id&&a.phase===previous&&a.status==='PASS'&&a.registryDigest===p.registryDigest&&a.executionDigest===p.executionDigest&&a.baseCommit===p.targetBaseCommit&&hash(a.evidenceSha256)&&a.productionWrites===false&&a.releaseAuthorized===false,'CUMULATIVE_PARENT_QA_REQUIRED');
  guard(await verifyCumulativeFiles({plan:p,files:a.files,readOriginal,requireHero:previous==='M3'})===a.candidateSha256,'CUMULATIVE_PARENT_CHANGED');return a;
 }
 async function loadCandidate(id,phase,v){
  const {p}=await bind(id,phase,v),a=read(file(id,phase,'candidate'));
  if(!a)return null;
  const parent=await parentFor(id,phase,p),files=decodeCandidateFiles(a.files);
  guard(a.requestId===id&&a.phase===phase&&a.status==='candidate-ready'&&a.registryDigest===p.registryDigest&&a.executionDigest===p.executionDigest&&a.baseCommit===p.targetBaseCommit&&a.parentCandidateSha256===parent.candidateSha256&&a.parentEvidenceSha256===parent.evidenceSha256&&a.productionWrites===false&&a.releaseAuthorized===false&&await verifyCumulativeFiles({plan:p,files,readOriginal,requireHero:true})===a.candidateSha256,'CONTINUATION_CANDIDATE_CHANGED');
  if(phase==='M4')guard(files.find(f=>f.path===p.assetTargets[0].path)?.sha256===parent.files.find(f=>f.path===p.assetTargets[0].path)?.sha256,'CUMULATIVE_HERO_REPLACEMENT_DENIED');
  return {...a,files};
 }
 async function inspect(id,phase,v){
  const a=await loadCandidate(id,phase,v);
  if(!a)return {status:read(file(id,phase,'intent'))?'UNVERIFIED':'NOT_STARTED'};
  const b={requestId:id,phase,registryDigest:a.registryDigest,executionDigest:a.executionDigest,baseCommit:a.baseCommit,candidateSha256:a.candidateSha256,releaseAuthorized:false,productionWrites:false};
  const qa=await readIndependentQa(b,{plan:(await bind(id,phase,v)).p,files:a.files});
  if(!qa)return {...b,status:'PENDING_QA'};
  guard(Object.keys(b).every(k=>qa[k]===b[k])&&qa.independent===true&&hash(qa.evidenceSha256),'CONTINUATION_QA_BINDING_INVALID');
  return qa.status==='PASS'?{...b,status:'PASS',evidenceSha256:qa.evidenceSha256}:{...b,status:'UNVERIFIED',reason:'CONTINUATION_QA_FAILED'};
 }
 async function execute(id,phase,v){
  guard(v.operation?.phase===phase,'CONTINUATION_NOT_AUTHORIZED');
  const lock=file(id,phase,'intent')+'.lock';let fd;try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('CONTINUATION_LOCKED');throw e}
  try{
   guard(!read(file(id,phase,'intent'))&&!read(file(id,phase,'candidate')),'CONTINUATION_REPLAY_DENIED');
   const {p,reg}=await bind(id,phase,v),parent=await parentFor(id,phase,p);
   const refs=reg.scope.references,docs=[];
   for(const path of [refs.goldenStandard,refs.screenGroup,refs.unifiedDock]){
    const ref=path===refs.goldenStandard?reg.sourceBaseCommit:refs.goldenStandardReferenceCommit,source=await readOriginal(ref,path);
    guard(typeof source==='string'&&source.trim(),'GOLDEN_STANDARD_REFERENCE_MISSING');docs.push({path,ref,source});
   }
   const manifest=JSON.parse(docs[0].source);guard(manifest?.reference?.commit===refs.goldenStandardReferenceCommit&&manifest.reference.mainPageRevision===23,'GOLDEN_STANDARD_MANIFEST_MISMATCH');
   const assertFresh=async()=>{const f=await bind(id,phase,v);guard(JSON.stringify(f.p)===JSON.stringify(p),'CONTINUATION_PLAN_CHANGED')};
   const intent={requestId:id,phase,baseCommit:p.targetBaseCommit,executionDigest:p.executionDigest,parentCandidateSha256:parent.candidateSha256,parentEvidenceSha256:parent.evidenceSha256,productionWrites:false,releaseAuthorized:false};
   put(file(id,phase,'intent'),intent);
   const heroFile=phase==='M3'?await readHero(id,p):null;
   const candidate=await buildCumulativeCandidate({plan:p,phase,parent,heroFile,readOriginal,generate,readFunding,assertFresh,referenceText:JSON.stringify(docs),onBatch:async x=>{put(file(id,phase,'batch-'+x.batchId+'-'+x.state),{...intent,...x})}});
   const freshParent=await parentFor(id,phase,p);guard(freshParent.candidateSha256===parent.candidateSha256&&freshParent.evidenceSha256===parent.evidenceSha256,'CUMULATIVE_PARENT_CHANGED');
   put(file(id,phase,'candidate'),{...candidate,files:encodeCandidateFiles(candidate.files)});
   guard(await loadCandidate(id,phase,v),'CONTINUATION_READBACK_FAILED');
  }finally{closeSync(fd);unlinkSync(lock)}
 }
 async function accepted(id,phase,v){const qa=await inspect(id,phase,v);guard(qa.status==='PASS','CONTINUATION_QA_REQUIRED');const a=await loadCandidate(id,phase,v);return {...a,status:'PASS',evidenceSha256:qa.evidenceSha256}}
 return {inspect,execute,accepted,loadCandidate};
}
