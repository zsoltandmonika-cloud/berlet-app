// Trusted release adapter. The model never sees the GitHub credential.
// All writes are exact-scope candidate branch operations, never arbitrary shell.
// Deployment requires fresh GitHub proof and separately trusted acceptance evidence.
import {repository,normalizeProjectBatch,projectBatchDigest,sha256} from './project-workspace.mjs';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const api='https://api.github.com/repos/'+repository;
const isBranch=x=>typeof x==='string'&&/^mc-project\/mc-[a-z0-9-]{1,48}-[a-f0-9]{12}$/.test(x);
const encodePath=p=>p.split('/').map(encodeURIComponent).join('/');
export function createProjectPublisher({token,fetcher=globalThis.fetch,verifyAcceptance}){
 if(typeof token!=='string'||token.length<24)throw Error('PROJECT_GITHUB_CREDENTIAL_REQUIRED');
 async function request(path,method='GET',body){
  if(typeof path!=='string'||!path.startsWith('/')||path.startsWith('//')||path.includes('\0'))throw Error('GITHUB_PATH_INVALID');
  const url=api+path;
  const r=await fetcher(url,{method,headers:{accept:'application/vnd.github+json',authorization:'Bearer '+token,'x-github-api-version':'2022-11-28',...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(r.status===404&&method==='GET')return null;
  if(!r.ok)throw Error('GITHUB_REQUEST_'+r.status);
  const bytes=await r.text();if(Buffer.byteLength(bytes)>4000000)throw Error('GITHUB_RESPONSE_LIMIT');
  try{return JSON.parse(bytes)}catch{throw Error('GITHUB_RESPONSE_INVALID')}
 }
 async function file(ref,path){
  if(!sha(ref))throw Error('PINNED_COMMIT_REQUIRED');
  const x=await request('/contents/'+encodePath(path)+'?ref='+ref);
  if(x===null)return null;
  if(x.type!=='file'||x.encoding!=='base64'||typeof x.content!=='string'||!Number.isInteger(x.size)||x.size>300000)throw Error('GITHUB_FILE_UNSUPPORTED');
  const b=Buffer.from(x.content.replace(/\s/g,''),'base64');if(b.length!==x.size)throw Error('GITHUB_FILE_SIZE_MISMATCH');
  return new TextDecoder('utf-8',{fatal:true}).decode(b)
 }
 async function stage({scope,approvedDigest,candidate}){
  const s=normalizeProjectBatch(scope),digest=projectBatchDigest(s);
  if(approvedDigest!==digest||candidate?.scopeDigest!==digest||candidate.baseCommit!==s.baseCommit||!Array.isArray(candidate.files)||candidate.files.length<1||new Set(candidate.files.map(f=>f.path)).size!==candidate.files.length)throw Error('CANDIDATE_SCOPE_MISMATCH');
  const manifest=candidate.files.map(({content,...f})=>f);
  if(candidate.manifestSha256!==sha256(JSON.stringify(manifest)))throw Error('CANDIDATE_MANIFEST_MISMATCH');
  for(const f of candidate.files){
   if(!s.paths.includes(f.path)||typeof f.content!=='string'||sha256(f.content)!==f.sha256)throw Error('CANDIDATE_FILE_MISMATCH');
   const old=await file(s.baseCommit,f.path);
   if((old===null?null:sha256(old))!==f.originalSha256)throw Error('PINNED_SOURCE_CHANGED');
  }
  const main=await request('/git/ref/heads/main');
  if(main?.object?.sha!==s.baseCommit)throw Error('BASE_CHANGED_REVIEW_REQUIRED');
  const branch='mc-project/'+s.requestId.toLowerCase()+'-'+digest.slice(0,12);
  if(!isBranch(branch)||await request('/git/ref/heads/'+encodePath(branch)))throw Error('CANDIDATE_BRANCH_EXISTS_RECONCILE');
  const parent=await request('/git/commits/'+s.baseCommit);
  if(!sha(parent?.tree?.sha))throw Error('BASE_TREE_UNAVAILABLE');
  const tree=await request('/git/trees','POST',{base_tree:parent.tree.sha,tree:candidate.files.map(f=>({path:f.path,mode:'100644',type:'blob',content:f.content}))});
  if(!sha(tree?.sha))throw Error('TREE_WRITE_UNVERIFIED');
  const commit=await request('/git/commits','POST',{message:s.requestId+' M'+s.milestone+' · candidate '+candidate.manifestSha256.slice(0,12),tree:tree.sha,parents:[s.baseCommit]});
  if(!sha(commit?.sha))throw Error('COMMIT_WRITE_UNVERIFIED');
  await request('/git/refs','POST',{ref:'refs/heads/'+branch,sha:commit.sha});
  const readback=await request('/git/ref/heads/'+encodePath(branch));
  if(readback?.object?.sha!==commit.sha)throw Error('BRANCH_WRITE_UNVERIFIED');
  const pr=await request('/pulls','POST',{title:s.requestId+' · M'+s.milestone+' project candidate',head:branch,base:'main',body:'Owner-approved bounded source candidate. Scope SHA-256: '+digest+'\nManifest SHA-256: '+candidate.manifestSha256+'\nRelease requires independent QA and acceptance. No paid fallback.',draft:false});
  if(!Number.isSafeInteger(pr?.number)||pr.head?.sha!==commit.sha||pr.base?.sha!==s.baseCommit)throw Error('PR_WRITE_UNVERIFIED');
  return {repository,requestId:s.requestId,scopeDigest:digest,manifestSha256:candidate.manifestSha256,branch,head:commit.sha,base:s.baseCommit,pr:pr.number,files:manifest,stage:'candidate'};
 }
 // A reviewed workflow and its required independent jobs are fixed here, not in model output.
 // This is the existing Cognitive MAX QA; it cannot replace actual native/mobile UAT.
 async function verifyQA(receipt){
  if(receipt?.repository!==repository||!isBranch(receipt.branch)||!sha(receipt.head)||!sha(receipt.base)||!Number.isSafeInteger(receipt.pr)||receipt.pr<1)throw Error('RELEASE_RECEIPT_INVALID');
  const pr=await request('/pulls/'+receipt.pr);
  if(pr?.state!=='open'||pr.head?.sha!==receipt.head||pr.base?.sha!==receipt.base||pr.base?.ref!=='main'||pr.head?.ref!==receipt.branch)throw Error('PR_CHANGED_REVIEW_REQUIRED');
  const runs=await request('/actions/workflows/sho-cognitive-max-qa.yml/runs?event=pull_request&branch='+encodeURIComponent(receipt.branch)+'&per_page=30');
  const matching=(runs?.workflow_runs??[]).filter(r=>r.path==='.github/workflows/sho-cognitive-max-qa.yml'&&r.event==='pull_request'&&r.head_sha===receipt.head&&r.pull_requests?.some(p=>p.number===receipt.pr&&p.head?.sha===receipt.head&&p.base?.sha===receipt.base));
  matching.sort((a,b)=>b.id-a.id);const run=matching[0];
  if(!run||run.status!=='completed'||run.conclusion!=='success')throw Error('INDEPENDENT_QA_NOT_PASS');
  const jobs=await request('/actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
  for(const name of ['regression','chromium'])if(!(jobs?.jobs??[]).some(j=>j.name===name&&j.status==='completed'&&j.conclusion==='success'))throw Error('REQUIRED_QA_JOB_NOT_PASS');
  return {qa:'PASS',runId:run.id,head:receipt.head,base:receipt.base,pr:receipt.pr,scopeDigest:receipt.scopeDigest};
 }
 async function release(receipt){
  // MC-002/003 are whole-project requests; this single-batch publisher must never merge them.
  if(['MC-002','MC-003'].includes(receipt?.requestId))throw Error('WHOLE_PROJECT_RELEASE_ADAPTER_REQUIRED');
  if(typeof verifyAcceptance!=='function')throw Error('LIVE_ACCEPTANCE_GATE_NOT_CONFIGURED');
  const qa=await verifyQA(receipt);
  // Only a separately trusted runtime/owner verifier may authorize the release.
  const gate=await verifyAcceptance({receipt,qa});
  if(gate?.approved!==true||gate.scopeDigest!==receipt.scopeDigest||gate.head!==receipt.head||gate.base!==receipt.base||gate.planOnly!==true||gate.liveUat!==true||gate.mobileUat!==true)throw Error('LIVE_ACCEPTANCE_NOT_VERIFIED');
  const main=await request('/git/ref/heads/main');if(main?.object?.sha!==receipt.base)throw Error('BASE_CHANGED_REVIEW_REQUIRED');
  const result=await request('/pulls/'+receipt.pr+'/merge','PUT',{sha:receipt.head,merge_method:'merge',commit_title:receipt.requestId+' · verified project release'});
  if(result?.merged!==true||!sha(result.sha))throw Error('MERGE_NOT_VERIFIED');
  const readback=await request('/git/ref/heads/main');if(readback?.object?.sha!==result.sha)throw Error('MERGE_READBACK_MISMATCH');
  return {...receipt,stage:'merged',merge:result.sha,qaRun:qa.runId};
 }
 async function verifyPages(release){
  if(release?.stage!=='merged'||!sha(release.merge)||!Array.isArray(release.files)||!release.files.length)throw Error('MERGED_RELEASE_REQUIRED');
  const runs=await request('/actions/runs?head_sha='+release.merge+'&event=push&per_page=30');
  const matches=(runs?.workflow_runs??[]).filter(r=>r.name==='pages build and deployment'&&r.head_sha===release.merge&&r.event==='push').sort((a,b)=>b.id-a.id);
  if(!matches[0]||matches[0].status!=='completed'||matches[0].conclusion!=='success')throw Error('PAGES_DEPLOY_NOT_VERIFIED');
  for(const f of release.files){
   const url='https://zsoltandmonika-cloud.github.io/berlet-app/'+encodePath(f.path)+'?mc='+release.merge;
   const r=await fetcher(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
   if(!r.ok||sha256(Buffer.from(await r.arrayBuffer()))!==f.sha256)throw Error('PUBLISHED_FILE_MISMATCH');
  }
  return {...release,stage:'published',pagesRun:matches[0].id};
 }
 return {file,stage,verifyQA,release,verifyPages};
}
