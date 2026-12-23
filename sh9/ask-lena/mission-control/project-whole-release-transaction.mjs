// Whole-project deployment transaction. Only trusted, independently verified
// server adapters can perform a merge or restoration. No blind retries.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {evaluateProjectRelease} from './project-release-policy.mjs';
import {sha256} from './project-dispatcher.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)},git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
export function createWholeProjectTransaction({directory,readInputs,readMain,mergeExact,observeDeployment,restoreExact,now=Date.now}){
 guard([readInputs,readMain,mergeExact,observeDeployment,restoreExact,now].every(f=>typeof f==='function'),'TRUSTED_RELEASE_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);
 guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 const file=id=>{guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');return join(directory,id+'.json')};
 const sync=()=>{const f=openSync(directory,'r');try{fsyncSync(f)}finally{closeSync(f)}};
 function get(id){
  const p=file(id);if(!existsSync(p))return null;
  const s=lstatSync(p);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<100000,'UNSAFE_RELEASE_STATE');
  const e=JSON.parse(readFileSync(p,'utf8'));guard(typeof e.payload==='string'&&sha256(e.payload)===e.sha256,'RELEASE_STATE_CORRUPT');
  const v=JSON.parse(e.payload);guard(v.requestId===id&&v.version===1&&git(v.base)&&git(v.head)&&typeof v.manifestSha256==='string','INVALID_RELEASE_STATE');return v;
 }
 function save(v,fields){const x={...v,...fields,updatedAt:now()},payload=JSON.stringify(x),tmp=join(directory,randomUUID()+'.tmp'),fd=openSync(tmp,'wx',0o600);
  try{try{writeFileSync(fd,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(fd)}finally{closeSync(fd)}
   renameSync(tmp,file(x.requestId));sync();return x;
  }finally{if(existsSync(tmp))unlinkSync(tmp)}
 }
 async function locked(id,fn){const p=file(id)+'.lock';let f;try{f=openSync(p,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('RELEASE_LOCKED_REVIEW_REQUIRED');throw e}
  try{return await fn()}finally{closeSync(f);unlinkSync(p);sync()}
 }
 function sameReceipt(v,r){return v.requestId===r.requestId&&v.base===r.base&&v.head===r.head&&v.manifestSha256===r.manifestSha256&&v.executionDigest===r.executionDigest}
 function bound(v,o){return o?.commit===v.mergeCommit&&o.manifestSha256===v.manifestSha256&&o.requestId===v.requestId}
 return {get,async start(id){return locked(id,async()=>{
  guard(!get(id),'RELEASE_ALREADY_EXISTS_REVIEW_REQUIRED');
  const input=await readInputs(id),r=input.receipt,gate=evaluateProjectRelease(input);
  guard(gate.ready===true&&r.requestId===id,'WHOLE_PROJECT_RELEASE_GATE_HOLD');
  guard(await readMain()===r.base,'BASE_CHANGED_REVIEW_REQUIRED');
  // Durable intent before any external write. A timeout is uncertain, not failure.
  let v=save({version:1,requestId:id,base:r.base,head:r.head,manifestSha256:r.manifestSha256,executionDigest:r.executionDigest,rollbackCommit:input.evidence.rollback.commit,mergeCommit:null},{stage:'merge-intent'});
  try{
   const fresh=await readInputs(id);
   guard(evaluateProjectRelease(fresh).ready&&sameReceipt(v,fresh.receipt)&&fresh.evidence.rollback.commit===v.rollbackCommit&&await readMain()===v.base,'RELEASE_INPUT_CHANGED');
   const m=await mergeExact({requestId:id,base:v.base,head:v.head,manifestSha256:v.manifestSha256});
   guard(m?.merged===true&&git(m.commit)&&m.base===v.base&&m.head===v.head&&await readMain()===m.commit,'MERGE_READBACK_UNVERIFIED');
   return save(v,{stage:'deploying',mergeCommit:m.commit});
  }catch{return save(v,{stage:'hold',reason:'MERGE_OUTCOME_REVIEW_REQUIRED'})}
 })},
 async poll(id){return locked(id,async()=>{
  let v=get(id);guard(v,'RELEASE_NOT_STARTED');
  if(!['deploying','restoring'].includes(v.stage))return v;
  try{
   if(v.stage==='restoring'){
    const o=await observeDeployment({requestId:id,commit:v.restoreCommit,manifestSha256:v.restoreManifestSha256,kind:'rollback'});
    if(o?.status==='PENDING')return v;
    guard(o?.status==='PASS'&&o.requestId===id&&o.commit===v.restoreCommit&&o.manifestSha256===v.restoreManifestSha256&&o.originalBytesVerified===true&&await readMain()===v.restoreCommit,'ROLLBACK_DEPLOY_NOT_VERIFIED');
    return save(v,{stage:'rolled-back'});
   }
   const o=await observeDeployment({requestId:id,commit:v.mergeCommit,manifestSha256:v.manifestSha256,kind:'release'});
   guard(bound(v,o),'DEPLOYMENT_EVIDENCE_UNBOUND');
   if(o.status==='PENDING')return v;
   if(o.status==='PASS'){
    guard(o.publishedBytesVerified===true&&await readMain()===v.mergeCommit,'PUBLISHED_CONTENT_UNVERIFIED');
    return save(v,{stage:'published'});
   }
   guard(o.status==='FAIL'&&o.terminal===true&&o.independentlyVerified===true&&await readMain()===v.mergeCommit,'ROLLBACK_NOT_SAFE');
   v=save(v,{stage:'rollback-intent'});
   const r=await restoreExact({requestId:id,expectedMain:v.mergeCommit,originalBase:v.base,verifiedRollbackCommit:v.rollbackCommit,manifestSha256:v.manifestSha256});
   guard(r?.restored===true&&git(r.commit)&&r.originalBase===v.base&&r.expectedMain===v.mergeCommit&&/^[a-f0-9]{64}$/.test(r.originalManifestSha256??'')&&await readMain()===r.commit,'ROLLBACK_READBACK_UNVERIFIED');
   return save(v,{stage:'restoring',restoreCommit:r.commit,restoreManifestSha256:r.originalManifestSha256});
  }catch{return save(v,{stage:'hold',reason:'DEPLOYMENT_OR_ROLLBACK_REVIEW_REQUIRED'})}
 })}
 };
}
