// M5/M6 acceptance requests and independent signed evidence. A request
// is not a test result. Only exact, separately verified final-head evidence
// may advance the controller. No browser or generator can submit PASS.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID,createPublicKey,verify} from 'node:crypto';
import {sha256} from './project-dispatcher.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const phases=['M1','M2','M3','M4','M5','M6'];
function safeRead(path,max=2000000){
 const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,'ACCEPTANCE_FILE_UNSAFE');return JSON.parse(readFileSync(path,'utf8'));
}
export function createSignedAcceptanceReader({directory,deviceKey,independentKey}){
 const key=k=>k?.type==='public'?k:createPublicKey(k);
 const keys={M5:key(deviceKey),M6:key(independentKey)};
 guard(Object.values(keys).every(k=>k.asymmetricKeyType==='ed25519')&&!keys.M5.export({type:'spki',format:'der'}).equals(keys.M6.export({type:'spki',format:'der'})),'DISTINCT_ACCEPTANCE_KEYS_REQUIRED');
 return async request=>{
  guard(ids.includes(request?.requestId)&&['M5','M6'].includes(request.phase)&&hash(request.requestSha256),'ACCEPTANCE_REQUEST_INVALID');
  const p=join(directory,request.requestId+'-'+request.phase+'-'+request.requestSha256+'.json');
  if(!existsSync(p))return null;
  const e=safeRead(p);guard(typeof e.payload==='string'&&typeof e.signature==='string'&&/^[A-Za-z0-9_-]{86}$/.test(e.signature)&&verify(null,Buffer.from('SHO-FINAL-ACCEPTANCE-V1\n'+e.payload),keys[request.phase],Buffer.from(e.signature,'base64url')),'ACCEPTANCE_SIGNATURE_INVALID');
  return {record:JSON.parse(e.payload),evidenceSha256:sha256(e.payload)};
 };
}
export function createFinalAcceptanceAdapter({directory,readVerifiedPlan,readFinalCandidate,stage,readStaged,readEvidence,readFunding}){
 guard([readVerifiedPlan,readFinalCandidate,stage,readStaged,readEvidence,readFunding].every(f=>typeof f==='function'),'TRUSTED_FINAL_ACCEPTANCE_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 function file(id,phase){guard(ids.includes(id)&&['M5','M6'].includes(phase),'FINAL_PHASE_INVALID');return join(directory,id+'-'+phase+'-request.json')}
 function put(path,record){
  const payload=JSON.stringify(record),tmp=join(directory,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{try{writeFileSync(fd,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(fd)}finally{closeSync(fd)}
   linkSync(tmp,path);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
 }
 function request(id,phase){
  const p=file(id,phase);if(!existsSync(p))return null;
  const e=safeRead(p);guard(typeof e.payload==='string'&&sha256(e.payload)===e.sha256,'ACCEPTANCE_REQUEST_CORRUPT');
  return {...JSON.parse(e.payload),requestSha256:e.sha256};
 }
 async function bind(id,phase,v){
  file(id,phase);
  const r=await readVerifiedPlan(id),p=r?.plan,c=await readFinalCandidate(id);
  guard(r?.requestId===id&&r.status==='plan-verified'&&p?.requestId===id&&p.registryDigest===v.registryDigest&&p.executionDigest===v.executionDigest&&p.targetBaseCommit===v.baseCommit&&c?.requestId===id&&c.phase==='M4'&&c.status==='candidate-ready'&&c.registryDigest===v.registryDigest&&c.executionDigest===v.executionDigest&&c.baseCommit===v.baseCommit&&hash(c.candidateSha256)&&hash(c.evidenceSha256)&&c.releaseAuthorized===false&&c.productionWrites===false,'FINAL_ACCEPTANCE_BINDING_CHANGED');
  const count=phase==='M5'?4:5,prior=v.receipts?.slice(0,count);
  guard(Array.isArray(prior)&&prior.length===count&&prior.every((x,i)=>x.phase===phases[i]&&hash(x.evidenceSha256))&&prior[3].evidenceSha256===c.evidenceSha256,'FINAL_PRIOR_MILESTONES_UNVERIFIED');
  const s=readStaged(id);
  if(s)guard(s.requestId===id&&s.registryDigest===v.registryDigest&&s.finalCandidateSha256===c.candidateSha256&&s.receipt?.requestId===id&&s.receipt.base===v.baseCommit&&s.receipt.executionDigest===v.executionDigest&&s.receipt.manifestSha256===c.candidateSha256&&git(s.receipt.head)&&git(s.rollbackCommit)&&git(s.rollbackTree)&&s.localOnly===true&&s.productionWrites===false&&s.releaseAuthorized===false,'FINAL_STAGE_BINDING_CHANGED');
  return {p,c,s,prior};
 }
 function expected(id,phase,b){
  const s=b.s;guard(s,'WHOLE_PROJECT_STAGE_REQUIRED');
  return {version:1,kind:'final-acceptance-request',requestId:id,phase,registryDigest:b.p.registryDigest,executionDigest:b.p.executionDigest,baseCommit:b.p.targetBaseCommit,head:s.receipt.head,manifestSha256:s.receipt.manifestSha256,rollbackCommit:s.rollbackCommit,rollbackTree:s.rollbackTree,priorMilestones:b.prior,routes:b.p.routes,releaseAuthorized:false,productionWrites:false};
 }
 async function evidenceFor(id,phase,v,b){
  const req=request(id,phase);if(!req)return null;
  const exp=expected(id,phase,b);
  guard(req.requestSha256===sha256(JSON.stringify(exp))&&same(req,{...exp,requestSha256:req.requestSha256}),'FINAL_ACCEPTANCE_REQUEST_CHANGED');
  const signed=await readEvidence(req);if(!signed)return {pending:true};
  const e=signed.record;
  guard(hash(signed.evidenceSha256)&&sha256(JSON.stringify(e))===signed.evidenceSha256&&e.version===1&&e.requestId===id&&e.phase===phase&&e.requestSha256===req.requestSha256&&e.head===req.head&&e.base===req.baseCommit&&e.executionDigest===req.executionDigest&&e.manifestSha256===req.manifestSha256&&['PASS','FAIL'].includes(e.status)&&hash(e.reportSha256),'FINAL_ACCEPTANCE_EVIDENCE_UNBOUND');
  if(e.status==='FAIL')return {failed:true};
  if(phase==='M5'){
   const routeMatrix=req.routes.flatMap(route=>[412,768,1280].flatMap(width=>['m','z'].map(profile=>({route,width,profile,status:'PASS'}))));
   guard(e.physicalDevice===true&&e.deviceClass==='Samsung Galaxy S24 Ultra'&&e.liveFunctions===true&&same(e.profiles,['m','z'])&&same(e.routeMatrix,routeMatrix)&&e.functionalChecks===true&&e.syntheticDataOnly===true&&e.securityRegression===false&&e.unapprovedColors===false,'FINAL_PHYSICAL_UAT_INCOMPLETE');
  }else{
   guard(e.independent===true&&Number.isSafeInteger(e.runId)&&e.runId>0&&e.fullRelevantCi===true&&e.finalCandidateRegression===true&&same(e.priorMilestones,req.priorMilestones)&&e.rollbackCommit===req.rollbackCommit&&e.rollbackTree===req.rollbackTree&&e.verifiedRestore===true&&e.planOnly===true&&e.extraSpendHuf===0&&hash(e.fundingEvidenceSha256),'FINAL_INDEPENDENT_QA_INCOMPLETE');
   const f=await readFunding(id);guard(f?.verified===true&&f.planOnly===true&&f.extraSpendHuf===0&&f.evidenceSha256===e.fundingEvidenceSha256,'FINAL_FUNDING_NOT_VERIFIED');
  }
  return {e,digest:signed.evidenceSha256};
 }
 async function inspect(id,phase,v){
  const b=await bind(id,phase,v),req=request(id,phase);
  if(!req)return {status:'NOT_STARTED'};
  const x={requestId:id,phase,registryDigest:v.registryDigest,executionDigest:v.executionDigest,baseCommit:v.baseCommit,candidateSha256:b.c.candidateSha256,productionWrites:false,releaseAuthorized:false};
  const result=await evidenceFor(id,phase,v,b);
  if(result?.pending)return {...x,status:'PENDING_QA'};
  if(result?.failed)return {...x,status:'UNVERIFIED',reason:'FINAL_ACCEPTANCE_FAILED'};
  guard(result?.digest,'FINAL_ACCEPTANCE_EVIDENCE_REQUIRED');
  return {...x,status:'PASS',evidenceSha256:result.digest};
 }
 async function execute(id,phase,v){
  guard(v.operation?.phase===phase,'FINAL_ACCEPTANCE_NOT_AUTHORIZED');
  let b=await bind(id,phase,v);
  guard(!request(id,phase),'FINAL_ACCEPTANCE_ALREADY_REQUESTED');
  if(phase==='M5'){
   await stage(id);b=await bind(id,phase,v);
  }else{
   const m5=await inspect(id,'M5',v);guard(m5.status==='PASS'&&m5.evidenceSha256===v.receipts[4].evidenceSha256,'FINAL_M5_EVIDENCE_CHANGED');
  }
  put(file(id,phase),expected(id,phase,b));
 }
 async function readReleaseEvidence(id,v){
  guard(v.receipts?.length===6&&v.receipts.every((r,i)=>r.phase===phases[i]&&hash(r.evidenceSha256)),'FINAL_ALL_MILESTONES_REQUIRED');
  const b5=await bind(id,'M5',v),b6=await bind(id,'M6',v),m5=await evidenceFor(id,'M5',v,b5),m6=await evidenceFor(id,'M6',v,b6);
  guard(m5?.digest===v.receipts[4].evidenceSha256&&m6?.digest===v.receipts[5].evidenceSha256,'FINAL_ACCEPTANCE_CHAIN_CHANGED');
  const r=b6.s.receipt,b={head:r.head,base:r.base,executionDigest:r.executionDigest,manifestSha256:r.manifestSha256,status:'PASS'};
  // The M6 verifier explicitly revalidated all preceding milestones on this
  // final head, so the prior receipt chain can be bound to the staged commit.
  return {milestones:v.receipts.map(x=>({...b,id:x.phase,evidenceSha256:x.evidenceSha256})),independentQa:{...b,independent:true,runId:m6.e.runId,evidenceSha256:m6.digest},liveUat:{...b,physicalDevice:true,liveFunctions:true,profiles:m5.e.profiles,evidenceSha256:m5.digest},rollback:{...b,commit:b6.s.rollbackCommit,verifiedRestore:true,evidenceSha256:m6.digest},funding:{...b,planOnly:true,extraSpendHuf:0,evidenceSha256:m6.e.fundingEvidenceSha256}};
 }
 return {inspect,execute,request,readReleaseEvidence};
}
