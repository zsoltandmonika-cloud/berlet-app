// Local Git-only whole-project staging. No working tree/index/main changes,
// network operations or release authorization. Input is trusted verified plan
// and candidate bytes, not browser/model instructions.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyProjectRegistryRow,sha256} from './project-dispatcher.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},git=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const pathOk=p=>typeof p==='string'&&p.length<240&&/^sh9\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(p)&&p.split('/').every(s=>s!=='.'&&s!=='..');
const roots={'MC-002':'sh9/smart-travel/','MC-003':'sh9/wallet/'};
export function stageWholeProject({repo,row,plan,files}){
 const v=verifyProjectRegistryRow(row),id=v.requestId,base=plan?.targetBaseCommit;
 guard(plan?.requestId===id&&plan.registryDigest===v.registryDigest&&plan.sourceBaseCommit===v.sourceBaseCommit&&git(base)&&/^[a-f0-9]{64}$/.test(plan.executionDigest??'')&&Array.isArray(plan.editablePaths)&&Array.isArray(plan.assetTargets)&&plan.assetTargets.length===1,'STAGE_PLAN_NOT_VERIFIED');
 const asset=plan.assetTargets[0];
 guard(asset.path===v.heroTarget&&asset.dimensions===v.heroDimensions&&asset.generateNew===true,'STAGE_ASSET_SCOPE_INVALID');
 guard(Array.isArray(files)&&files.length>1&&files.length<=plan.editablePaths.length+1&&new Set(files.map(f=>f.path)).size===files.length&&files.some(f=>f.path===asset.path),'STAGE_MANIFEST_INVALID');
 const temp=mkdtempSync(join(tmpdir(),'sho-mc-stage-'));
 // Remove ambient repository/index overrides; never use caller's active index.
 const env={...process.env};for(const k of Object.keys(env))if(k.startsWith('GIT_'))delete env[k];
 Object.assign(env,{GIT_INDEX_FILE:join(temp,'index'),GIT_TERMINAL_PROMPT:'0',GIT_AUTHOR_NAME:'SHO Mission Control',GIT_AUTHOR_EMAIL:'mission-control@users.noreply.github.com',GIT_COMMITTER_NAME:'SHO Mission Control',GIT_COMMITTER_EMAIL:'mission-control@users.noreply.github.com'});
 function run(args,{input,buffer=false}={}){
  return execFileSync('git',['-C',repo,'-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false',...args],{env,input,timeout:30000,maxBuffer:16000000,stdio:['pipe','pipe','pipe'],...(buffer?{}:{encoding:'utf8'})});
 }
 function blob(ref,p){
  const raw=run(['ls-tree','-z',ref,'--',p]);if(!raw)return null;
  const m=/^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(raw);
  guard(m&&m[2]===p,'STAGE_SOURCE_MODE_INVALID');return run(['cat-file','blob',m[1]],{buffer:true});
 }
 try{
  guard(run(['rev-parse',base+'^{commit}']).trim()===base,'STAGE_BASE_UNVERIFIED');
  const prepared=[];
  for(const f of files){
   guard(pathOk(f.path),'STAGE_PATH_INVALID');
   const isAsset=f.path===asset.path;
   guard(isAsset||(f.path.startsWith(roots[id])&&/\.(html|css)$/.test(f.path)&&plan.editablePaths.includes(f.path)),'STAGE_PATH_OUTSIDE_SCOPE');
   const old=blob(base,f.path);
   if(isAsset){
    guard(old===null&&f.originalSha256===null&&Buffer.isBuffer(f.content),'STAGE_ASSET_CONFLICT');
    const b=f.content,[w,h]=asset.dimensions.split('x').map(Number);
    guard(b.length>32&&b.length<4000000&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)===w&&b.readUInt32BE(20)===h,'STAGE_ASSET_DIMENSIONS_INVALID');
   }else{
    guard(old!==null&&typeof f.content==='string'&&!f.content.includes('\0')&&Buffer.byteLength(f.content)<=300000&&sha256(old)===f.originalSha256&&f.originalSha256===plan.fileHashes?.[f.path],'STAGE_ORIGINAL_BYTES_CHANGED');
   }
   const bytes=Buffer.isBuffer(f.content)?f.content:Buffer.from(f.content);
   guard(sha256(bytes)===f.sha256&&f.sha256!==f.originalSha256,'STAGE_CANDIDATE_BYTES_INVALID');
   prepared.push({path:f.path,originalSha256:f.originalSha256,sha256:f.sha256,bytes});
  }
  prepared.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const manifest=prepared.map(({bytes,...f})=>f),manifestSha256=sha256(JSON.stringify(manifest));
  const originalTree=run(['rev-parse',base+'^{tree}']).trim();
  run(['read-tree',base]);
  for(const f of prepared){
   const b=run(['hash-object','-w','--stdin'],{input:f.bytes}).trim();guard(git(b),'STAGE_BLOB_INVALID');
   run(['update-index','--add','--cacheinfo','100644',b,f.path]);
  }
  const tree=run(['write-tree']).trim();guard(git(tree)&&tree!==originalTree,'STAGE_TREE_INVALID');
  // Deterministic objects for identical input. No refs are advanced by commit-tree.
  const date=run(['show','-s','--format=%cI',base]).trim();guard(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(date),'STAGE_DATE_INVALID');
  env.GIT_AUTHOR_DATE=date;env.GIT_COMMITTER_DATE=date;
  const head=run(['commit-tree',tree,'-p',base,'-m','SHO '+id+' candidate '+manifestSha256]).trim();
  const rollbackCommit=run(['commit-tree',originalTree,'-p',head,'-m','SHO '+id+' rollback '+manifestSha256]).trim();
  guard(git(head)&&git(rollbackCommit)&&run(['rev-parse',rollbackCommit+'^{tree}']).trim()===originalTree,'STAGE_ROLLBACK_TREE_INVALID');
  const changed=run(['diff','--name-only','--no-renames','-z',base,head,'--']).split('\0').filter(Boolean).sort();
  guard(JSON.stringify(changed)===JSON.stringify(manifest.map(f=>f.path)),'STAGE_SCOPE_DRIFT');
  for(const f of manifest)guard(sha256(blob(head,f.path))===f.sha256,'STAGE_READBACK_FAILED');
  // Pin immutable objects locally to prevent GC. Atomic create of both refs,
  // or accept a previously created identical pair. No remote branches touched.
  const ref='refs/sho-mc/staged/'+id+'/'+manifestSha256+'/'+base;
  const existing=name=>{try{return run(['show-ref','--verify','--hash',name]).trim()}catch(e){if(e.status===1||e.status===128)return null;throw e}};
  const oldHead=existing(ref+'/candidate'),oldRollback=existing(ref+'/rollback');
  if(oldHead||oldRollback)guard(oldHead===head&&oldRollback===rollbackCommit,'STAGE_LOCAL_REF_CONFLICT');
  else run(['update-ref','--stdin'],{input:'start\ncreate '+ref+'/candidate '+head+'\ncreate '+ref+'/rollback '+rollbackCommit+'\nprepare\ncommit\n'});
  guard(existing(ref+'/candidate')===head&&existing(ref+'/rollback')===rollbackCommit,'STAGE_LOCAL_REF_READBACK_FAILED');
  return {receipt:{kind:'whole-project',requestId:id,base,head,executionDigest:plan.executionDigest,files:manifest,manifestSha256},rollbackCommit,rollbackTree:originalTree,localOnly:true,releaseAuthorized:false,productionWrites:false};
 }finally{rmSync(temp,{recursive:true,force:true})}
}
