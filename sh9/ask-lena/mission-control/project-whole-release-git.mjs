// Exact whole-project git release adapter. A candidate and its rollback
// must already have been staged and independently verified. No forced reset.
import {execFileSync} from 'node:child_process';
import {sha256,repository} from './project-workspace.mjs';
const ids=['MC-002','MC-003'],git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const remoteUrl='https://github.com/'+repository+'.git';
const pathOk=p=>typeof p==='string'&&/^sh9\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(p)&&p.split('/').every(s=>s!=='.'&&s!=='..');
export function createExactGitRelease({readReceipt,readRollbackCommit,readMain,pushExact,readParents,readTree,readChangedPaths,readBlob}){
 guard([readReceipt,readRollbackCommit,readMain,pushExact,readParents,readTree,readChangedPaths,readBlob].every(f=>typeof f==='function'),'TRUSTED_GIT_RELEASE_ADAPTERS_REQUIRED');
 async function verified(id,base,head,manifest){
  guard(ids.includes(id)&&git(base)&&git(head)&&base!==head,'RELEASE_GIT_BINDING_INVALID');
  const r=await readReceipt(id);
  guard(r?.kind==='whole-project'&&r.requestId===id&&r.base===base&&r.head===head&&r.manifestSha256===manifest&&Array.isArray(r.files)&&r.files.length>0&&r.files.every(f=>pathOk(f.path))&&new Set(r.files.map(f=>f.path)).size===r.files.length&&sha256(JSON.stringify(r.files))===manifest,'RELEASE_GIT_MANIFEST_INVALID');
  const parents=await readParents(head),changed=await readChangedPaths(base,head);
  guard(JSON.stringify(parents)===JSON.stringify([base])&&Array.isArray(changed)&&JSON.stringify([...changed].sort())===JSON.stringify(r.files.map(f=>f.path).sort()),'RELEASE_GIT_SCOPE_DRIFT');
  for(const f of r.files){
   const old=await readBlob(base,f.path),next=await readBlob(head,f.path);
   guard((old===null?null:sha256(old))===f.originalSha256&&next!==null&&sha256(next)===f.sha256,'RELEASE_GIT_FILE_DRIFT');
  }
  const rollback=await readRollbackCommit(id);
  guard(git(rollback)&&JSON.stringify(await readParents(rollback))===JSON.stringify([head])&&await readTree(rollback)===await readTree(base),'ROLLBACK_TREE_NOT_VERIFIED');
  return {r,rollback};
 }
 return {readMain,async mergeExact({requestId,base,head,manifestSha256}){
  await verified(requestId,base,head,manifestSha256);
  guard(await readMain()===base,'BASE_CHANGED_REVIEW_REQUIRED');
  await pushExact({expected:base,commit:head});
  guard(await readMain()===head,'MERGE_READBACK_UNVERIFIED');
  return {merged:true,base,head,commit:head};
 },async restoreExact({requestId,expectedMain,originalBase,verifiedRollbackCommit,manifestSha256}){
  const {r,rollback}=await verified(requestId,originalBase,expectedMain,manifestSha256);
  guard(verifiedRollbackCommit===rollback&&await readMain()===expectedMain,'ROLLBACK_BASE_CHANGED');
  await pushExact({expected:expectedMain,commit:rollback});
  guard(await readMain()===rollback,'ROLLBACK_READBACK_UNVERIFIED');
  const originalManifest=r.files.map(f=>({path:f.path,sha256:f.originalSha256}));
  return {restored:true,expectedMain,originalBase,commit:rollback,originalManifestSha256:sha256(JSON.stringify(originalManifest))};
 }};
}
export function createOracleGitRelease({repo,readReceipt,readRollbackCommit}){
 guard(typeof repo==='string'&&repo.startsWith('/home/ubuntu/')&&process.platform==='linux'&&process.getuid()!==0,'OWNER_LOCAL_LINUX_REQUIRED');
 function run(args,buffer=false){
  return execFileSync('git',['-C',repo,'-c','core.hooksPath=/dev/null',...args],{env:{...process.env,GIT_TERMINAL_PROMPT:'0'},timeout:45000,maxBuffer:16000000,stdio:['ignore','pipe','ignore'],...(buffer?{}:{encoding:'utf8'})});
 }
 function remote(){
  guard(run(['remote','get-url','origin']).trim()===remoteUrl&&run(['remote','get-url','--push','origin']).trim()===remoteUrl,'RELEASE_REMOTE_UNVERIFIED');
 }
 const readMain=async()=>{remote();const m=/^([a-f0-9]{40})\trefs\/heads\/main\s*$/.exec(run(['ls-remote','--refs','origin','refs/heads/main']));guard(m,'MAIN_REF_UNVERIFIED');return m[1]};
 return createExactGitRelease({readReceipt,readRollbackCommit,readMain,
  readParents:async ref=>{guard(git(ref),'GIT_REF_INVALID');const a=run(['rev-list','--parents','-n','1',ref]).trim().split(' ');guard(a.shift()===ref&&a.every(git),'GIT_PARENT_INVALID');return a},
  readTree:async ref=>{guard(git(ref),'GIT_REF_INVALID');const x=run(['rev-parse',ref+'^{tree}']).trim();guard(git(x),'GIT_TREE_INVALID');return x},
  readChangedPaths:async(base,head)=>{guard(git(base)&&git(head),'GIT_REF_INVALID');return run(['diff','--name-only','--no-renames','-z',base,head,'--']).split('\0').filter(Boolean)},
  readBlob:async(ref,p)=>{
   guard(git(ref)&&pathOk(p),'GIT_BLOB_PATH_INVALID');
   const raw=run(['ls-tree','-z',ref,'--',p]);if(!raw)return null;
   const m=/^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(raw);
   guard(m&&m[2]===p,'GIT_BLOB_MODE_INVALID');return run(['cat-file','blob',m[1]],true);
  },
  pushExact:async({expected,commit})=>{
   guard(git(expected)&&git(commit)&&run(['rev-list','--parents','-n','1',commit]).trim()===commit+' '+expected,'GIT_NON_FAST_FORWARD_DENIED');
   remote();
   // Explicit lease is atomic at the remote; the parent check above ensures
   // this is a fast-forward even though git's lease option permits forcing.
   run(['push','--porcelain','--force-with-lease=refs/heads/main:'+expected,'origin',commit+':refs/heads/main']);
  }
 });
}
