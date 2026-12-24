// Cumulative M3/M4 candidate builder. All source hashes remain anchored to
// the approved main; previous milestone bytes become the patch input.
import {sha256,createBatchScope} from './project-dispatcher.mjs';
import {isPlanExecutionAuthorized} from './project-plan-authorization.mjs';
import {generateProjectCandidate} from './project-workspace.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function candidateManifest(files){return files.map(f=>({path:f.path,originalSha256:f.originalSha256,sha256:f.sha256})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0)}
export function encodeCandidateFiles(files){return files.map(f=>Buffer.isBuffer(f.content)?{...f,content:f.content.toString('base64'),encoding:'base64'}:{...f,encoding:'utf8'})}
export function decodeCandidateFiles(files){guard(Array.isArray(files),'CUMULATIVE_FILES_INVALID');return files.map(({encoding,content,...f})=>{guard(typeof content==='string'&&['base64','utf8'].includes(encoding),'CUMULATIVE_ENCODING_INVALID');const bytes=encoding==='base64'?Buffer.from(content,'base64'):content;guard(encoding!=='base64'||bytes.toString('base64')===content,'CUMULATIVE_ENCODING_INVALID');return {...f,content:bytes}})}
export async function verifyCumulativeFiles({plan,files,readOriginal,requireHero}){
 guard(Array.isArray(files)&&files.length>0&&files.length<=plan.editablePaths.length+1&&new Set(files.map(f=>f.path)).size===files.length,'CUMULATIVE_FILES_INVALID');
 const hero=plan.assetTargets[0];guard(plan.assetTargets.length===1&&hero.generateNew===true,'CUMULATIVE_HERO_SCOPE_INVALID');
 for(const f of files){
  guard(hash(f.sha256)&&sha256(f.content)===f.sha256&&f.originalSha256!==f.sha256,'CUMULATIVE_FILE_HASH_INVALID');
  if(f.path===hero.path){
   const b=f.content,[w,h]=hero.dimensions.split('x').map(Number);
   guard(Buffer.isBuffer(b)&&b.length>32&&b.length<4000000&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)===w&&b.readUInt32BE(20)===h&&f.originalSha256===null&&await readOriginal(plan.targetBaseCommit,f.path)===null,'CUMULATIVE_HERO_INVALID');
  }else{
   guard(plan.editablePaths.includes(f.path)&&/\.(html|css)$/.test(f.path)&&typeof f.content==='string'&&!f.content.includes('\0')&&Buffer.byteLength(f.content)<=300000&&f.originalSha256===plan.fileHashes[f.path]&&hash(f.originalSha256),'CUMULATIVE_PATH_OUTSIDE_SCOPE');
   const original=await readOriginal(plan.targetBaseCommit,f.path);guard(typeof original==='string'&&sha256(original)===f.originalSha256,'CUMULATIVE_BASE_DRIFT');
  }
 }
 guard(files.some(f=>f.path===hero.path)===requireHero,'CUMULATIVE_HERO_PHASE_INVALID');
 return sha256(JSON.stringify(candidateManifest(files)));
}
export async function buildCumulativeCandidate({plan,phase,parent,heroFile=null,readOriginal,generate,readFunding,assertFresh,referenceText,onBatch}){
 guard(['M3','M4'].includes(phase)&&[readOriginal,generate,readFunding,assertFresh,onBatch].every(f=>typeof f==='function')&&typeof referenceText==='string'&&referenceText.length>0&&Buffer.byteLength(referenceText)<=180000,'CUMULATIVE_ADAPTERS_REQUIRED');
 const previous=phase==='M3'?'M2':'M3',hero=plan.assetTargets[0];
 guard(parent?.requestId===plan.requestId&&parent.phase===previous&&parent.registryDigest===plan.registryDigest&&parent.executionDigest===plan.executionDigest&&parent.baseCommit===plan.targetBaseCommit&&parent.status==='PASS'&&hash(parent.evidenceSha256)&&parent.productionWrites===false&&parent.releaseAuthorized===false,'CUMULATIVE_PARENT_QA_REQUIRED');
 const parentDigest=await verifyCumulativeFiles({plan,files:parent.files,readOriginal,requireHero:phase==='M4'});
 guard(parentDigest===parent.candidateSha256,'CUMULATIVE_PARENT_CHANGED');
 const map=new Map(parent.files.map(f=>[f.path,{...f}]));
 if(phase==='M3'){
  guard(heroFile?.path===hero.path,'CUMULATIVE_HERO_REQUIRED');
  map.set(hero.path,heroFile);await verifyCumulativeFiles({plan,files:[...map.values()],readOriginal,requireHero:true});
 }else guard(heroFile===null,'CUMULATIVE_HERO_REPLACEMENT_DENIED');
 const pinnedHero=map.get(hero.path).sha256;
 let changed=0;
 for(const batch of plan.batches){
  await assertFresh();
  const {scope,approvedDigest}=createBatchScope(plan,batch,phase);
  const local=new Map();
  for(const p of batch.paths){
   const original=await readOriginal(plan.targetBaseCommit,p);guard(typeof original==='string'&&sha256(original)===plan.fileHashes[p],'CUMULATIVE_BASE_DRIFT');
   local.set(p,map.get(p)?.content??original);
  }
  await onBatch({batchId:batch.id,state:'intent',scopeDigest:approvedDigest});
  const result=await generateProjectCandidate({scope,approvedDigest,readOriginal:async(_ref,p)=>local.get(p),generate:async prompt=>{
   await assertFresh();const f=await readFunding(plan.requestId);guard(isPlanExecutionAuthorized(f),'ZERO_COST_NOT_VERIFIED');
   // The existing patch engine checks anchors against the preceding phase,
   // not the old main. Explicit empty patch = no changes required in this batch.
   const raw=await generate(prompt+'\nPrior milestone '+previous+' verified: '+parent.evidenceSha256+'\nHero asset (preserve exact bytes): '+hero.path+'\nPinned design references: '+referenceText+'\nIf this batch needs no change, return {"version":1,"changes":[]}.',plan.requestId);
   let x;try{x=JSON.parse(raw)}catch{throw Error('PATCH_JSON_INVALID')}
   if(x?.version===1&&Array.isArray(x.changes)&&x.changes.length===0&&Object.keys(x).sort().join(',')==='changes,version')return raw;
   return raw;
  },allowEmpty:true});
  await assertFresh();
  for(const f of result.files){
   guard(typeof f.content==='string'&&f.originalSha256===sha256(local.get(f.path)),'CUMULATIVE_PATCH_PARENT_INVALID');
   const originalSha256=plan.fileHashes[f.path];
   if(f.sha256===originalSha256)map.delete(f.path);else map.set(f.path,{...f,originalSha256});
   changed++;
  }
  await onBatch({batchId:batch.id,state:'done',scopeDigest:approvedDigest,manifestSha256:result.manifestSha256});
 }
 guard(map.get(hero.path)?.sha256===pinnedHero,'CUMULATIVE_HERO_REPLACEMENT_DENIED');
 const files=[...map.values()].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const candidateSha256=await verifyCumulativeFiles({plan,files,readOriginal,requireHero:true});
 return {requestId:plan.requestId,phase,status:'candidate-ready',registryDigest:plan.registryDigest,executionDigest:plan.executionDigest,baseCommit:plan.targetBaseCommit,parentCandidateSha256:parentDigest,parentEvidenceSha256:parent.evidenceSha256,candidateSha256,files,changed,productionWrites:false,releaseAuthorized:false};
}
