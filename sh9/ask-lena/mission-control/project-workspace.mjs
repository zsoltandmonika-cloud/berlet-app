// Trusted multi-file staging. Model output is data, never a command or filesystem path.
// One pinned repository and explicitly owner-approved browser asset paths.
// QA, workflow definitions, worker/auth code, dependencies and secrets are protected.
import {createHash} from 'node:crypto';
export const repository='zsoltandmonika-cloud/berlet-app';
export const sha256=x=>createHash('sha256').update(x).digest('hex');
const isSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
function validPath(p){
 return typeof p==='string'&&p.length<=180&&/^sh9\/[A-Za-z0-9_-]+\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:html|css|mjs|js)$/.test(p)&&
 !p.split('/').some(s=>['qa','mission-control','native-oracle-poc','node_modules','vendor','config','auth','central-vault'].includes(s.toLowerCase()))&&
 !/(?:^|\/)(?:config|auth|credentials|sw|service-worker|package|secret|token)(?:[._-]|$)/i.test(p);
}
export function normalizeProjectBatch(s){
 if(!s||s.repository!==repository||!isSha(s.baseCommit)||typeof s.requestId!=='string'||!/^MC-[A-Z0-9-]{1,48}$/.test(s.requestId)||s.extraBudgetHuf!==0||
 !Number.isInteger(s.milestone)||s.milestone<1||s.milestone>8||typeof s.requirements!=='string'||!s.requirements.trim()||s.requirements.length>12000||
 !Array.isArray(s.paths)||s.paths.length<2||s.paths.length>12||!s.paths.every(validPath)||new Set(s.paths).size!==s.paths.length)throw Error('INVALID_PROJECT_SCOPE');
 return {repository,requestId:s.requestId,baseCommit:s.baseCommit,milestone:s.milestone,requirements:s.requirements,paths:[...s.paths],extraBudgetHuf:0};
}
export function projectBatchDigest(s){return sha256(JSON.stringify(normalizeProjectBatch(s)))}
function text(s,max=300000){if(typeof s!=='string'||s.includes('\0')||Buffer.byteLength(s)>max)throw Error('INVALID_PROJECT_TEXT');return s}
export function buildProjectPatch(scope,originals,patch){
 const s=normalizeProjectBatch(scope);
 if(!(originals instanceof Map)||originals.size!==s.paths.length||s.paths.some(p=>!originals.has(p)))throw Error('PINNED_SNAPSHOT_REQUIRED');
 if(!patch||patch.version!==1||!Array.isArray(patch.changes)||patch.changes.length<1||patch.changes.length>24||Buffer.byteLength(JSON.stringify(patch))>12000)throw Error('INVALID_PATCH_BUNDLE');
 const after=new Map();
 for(const p of s.paths){const v=originals.get(p);after.set(p,v===null?null:text(v))}
 for(const change of patch.changes){
  if(!change||!after.has(change.path))throw Error('PATH_OUTSIDE_SCOPE');
  const current=after.get(change.path);
  if(change.operation==='create'){
   if(current!==null||Object.keys(change).sort().join(',')!=='content,operation,path')throw Error('CREATE_CONFLICT');
   after.set(change.path,text(change.content,12000));
  }else if(change.operation==='replace'){
   if(current===null||Object.keys(change).sort().join(',')!=='new,old,operation,path')throw Error('REPLACE_CONFLICT');
   const old=text(change.old,12000),replacement=text(change.new,12000),i=current.indexOf(old);
   if(!old||old===replacement||i<0||current.indexOf(old,i+1)>=0)throw Error('PATCH_ANCHOR_NOT_UNIQUE');
   after.set(change.path,text(current.slice(0,i)+replacement+current.slice(i+old.length)));
  }else throw Error('UNSUPPORTED_PATCH_OPERATION');
 }
 const files=[];
 for(const p of s.paths){
  const before=originals.get(p),content=after.get(p);
  if(content!==before)files.push({path:p,originalSha256:before===null?null:sha256(before),sha256:sha256(content),content})
 }
 if(files.length===0||files.reduce((n,f)=>n+Buffer.byteLength(f.content),0)>600000)throw Error('PROJECT_CHANGE_LIMIT');
 const manifest=files.map(({content,...f})=>f);
 return {scopeDigest:projectBatchDigest(s),baseCommit:s.baseCommit,files,manifestSha256:sha256(JSON.stringify(manifest))};
}
export function projectPrompt(scope,originals){
 const s=normalizeProjectBatch(scope),data=s.paths.map(p=>({path:p,source:originals.get(p)}));
 if(Buffer.byteLength(JSON.stringify(data))>650000)throw Error('PROJECT_CONTEXT_LIMIT');
 return 'Prepare a multi-file text patch as JSON inside the source string. No tools, commands, dependency changes, secrets, workflow or test edits. Use only explicit allowed paths. Each replacement must contain one unique exact old literal and its replacement. New files use operation create and content. Output {"version":1,"changes":[{"path":"...","operation":"replace","old":"...","new":"..."}]}. Never claim tests passed. Requirements: '+JSON.stringify(s)+'\nPinned sources: '+JSON.stringify(data);
}
export async function generateProjectCandidate({scope,approvedDigest,readOriginal,generate,allowEmpty=false}){
 const s=normalizeProjectBatch(scope);
 if(approvedDigest!==projectBatchDigest(s))throw Error('SCOPE_NOT_APPROVED');
 const originals=new Map();
 for(const p of s.paths)originals.set(p,await readOriginal(s.baseCommit,p));
 const raw=await generate(projectPrompt(s,originals));
 let patch;try{patch=JSON.parse(raw)}catch{throw Error('PATCH_JSON_INVALID')}
 if(allowEmpty===true&&patch?.version===1&&Array.isArray(patch.changes)&&patch.changes.length===0&&Object.keys(patch).sort().join(',')==='changes,version')return {scopeDigest:approvedDigest,baseCommit:s.baseCommit,files:[],manifestSha256:sha256('[]')};
 return buildProjectPatch(s,originals,patch)
}
