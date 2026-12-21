// Owner-local dynamic source missions. Explicit scope, independent owner test cases,
// one bounded plan call per milestone; no provider write, deploy or automatic retry.
import {randomUUID,createHash} from 'node:crypto';
import {mkdirSync,lstatSync,readFileSync,writeFileSync,openSync,closeSync,fsyncSync,renameSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const digest=x=>createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
const id=x=>typeof x==='string'&&/^m-[a-f0-9-]{36}$/.test(x);
const text=(x,max,optional=false)=>{if(typeof x!=='string'||(!optional&&!x.trim())||x.length>max||x.includes('\0'))throw Error('INVALID_SCOPE_TEXT');return x.trim()};
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const terminal=new Set(['completed','stopped','blocked']);
function jsonValue(v,depth=0){
 if(depth>12)throw Error('TEST_DEPTH_LIMIT');
 if(v===null||typeof v==='boolean'||typeof v==='string'&&v.length<=8000||typeof v==='number'&&Number.isFinite(v))return;
 if(Array.isArray(v)){if(v.length>100)throw Error('TEST_SIZE_LIMIT');v.forEach(x=>jsonValue(x,depth+1));return}
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){const entries=Object.entries(v);if(entries.length>100)throw Error('TEST_SIZE_LIMIT');for(const [k,x] of entries){if(k.length>160)throw Error('TEST_SIZE_LIMIT');jsonValue(x,depth+1)}return}
 throw Error('INVALID_TEST_VALUE');
}
function taskSpec(t){
 if(!t||typeof t!=='object'||Array.isArray(t))throw Error('INVALID_TASK');
 // These are artifact labels, never filesystem paths to write.
 const target=text(t.target,180);
 if(!/^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.mjs$/.test(target)||target.split('/').some(x=>x==='.'||x==='..'||x.startsWith('.')))throw Error('INVALID_TARGET');
 const exportName=text(t.exportName,64);
 if(!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(exportName)||['default','__proto__','constructor','prototype'].includes(exportName))throw Error('INVALID_EXPORT_NAME');
 const mode=t.mode??'create';
 if(!['create','edit'].includes(mode))throw Error('INVALID_SOURCE_MODE');
 const baseCommit=mode==='edit'?text(t.baseCommit,40):null;
 if(mode==='edit'&&!/^[a-f0-9]{40}$/.test(baseCommit))throw Error('PINNED_COMMIT_REQUIRED');
 if(mode==='edit'&&!target.startsWith('sh9/'))throw Error('REPO_PATH_OUTSIDE_APPROVED_SCOPE');
 if(!Array.isArray(t.cases)||t.cases.length<3||t.cases.length>24)throw Error('THREE_TO_24_TESTS_REQUIRED');
 const cases=t.cases.map(c=>{
  if(!c||typeof c!=='object'||Array.isArray(c)||!Object.hasOwn(c,'input')||typeof c.throws!=='boolean'||(c.throws?Object.hasOwn(c,'expected'):!Object.hasOwn(c,'expected')))throw Error('INVALID_TEST_CASE');
  jsonValue(c.input);if(!c.throws)jsonValue(c.expected);
  return c.throws?{input:c.input,throws:true}:{input:c.input,throws:false,expected:c.expected}
 });
 if(new Set(cases.map(c=>JSON.stringify(c.input))).size!==cases.length||!cases.some(c=>!c.throws)||Buffer.byteLength(JSON.stringify(cases))>40000)throw Error('INVALID_TEST_SET');
 return {name:text(t.name,160),target,mode,baseCommit,exportName,brief:text(t.brief,5000),cases};
}
export function normalizeDraft(d){
 if(!d||typeof d!=='object'||Array.isArray(d)||!Array.isArray(d.tasks)||d.tasks.length<1||d.tasks.length>6)throw Error('ONE_TO_SIX_MILESTONES_REQUIRED');
 const tasks=d.tasks.map(taskSpec);
 if(new Set(tasks.map(t=>t.target)).size!==tasks.length)throw Error('DUPLICATE_TARGET');
 const draft={project:text(d.project,160),name:text(d.name,160),objective:text(d.objective,5000),inScope:text(d.inScope,5000),outOfScope:text(d.outOfScope,5000,true),tasks,engine:'codex',extraBudgetHuf:0};
 if(Buffer.byteLength(JSON.stringify(draft))>180000)throw Error('SCOPE_SIZE_LIMIT');
 return draft;
}
export function scopeDigest(d){return digest(JSON.stringify(normalizeDraft(d)))}
function privateDir(dir){mkdirSync(dir,{recursive:true,mode:0o700});const st=lstatSync(dir);if(!st.isDirectory()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0)throw Error('PRIVATE_DIRECTORY_REQUIRED')}
function safeRead(p,max=1000000){const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>max)throw Error('UNSAFE_FILE');return readFileSync(p,'utf8')}
function saveFile(path,bytes){
 const tmp=path+'.'+randomUUID()+'.tmp',fd=openSync(tmp,'wx',0o600);
 try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}
 renameSync(tmp,path);const d=openSync(join(path,'..'),'r');try{fsyncSync(d)}finally{closeSync(d)}
}
function exclusiveFile(path,bytes){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}const d=openSync(join(path,'..'),'r');try{fsyncSync(d)}finally{closeSync(d)}}
export function promptFor(scope,task,original){
 // The independent test inputs/expected results are deliberately withheld.
 return ['Develop one standalone synchronous JavaScript ES module. Return JSON with source string only. Do not execute anything, use tools, make network calls, import dependencies, or access files. The exported function must accept one JSON value, return JSON or throw on invalid input, and not mutate input.',
  'Project: '+scope.project,'Mission: '+scope.name,'Objective: '+scope.objective,'Approved scope: '+scope.inScope,'Excluded: '+scope.outOfScope,
  'Target artifact: '+task.target,'Required named export: '+task.exportName,'Milestone requirements: '+task.brief,
  original===null?'Create the module.':'Modify the supplied original module, preserving all behavior outside the approved scope. Original source follows:\n'+original,
  'No test-case answers are provided. Do not include markdown. The candidate will be independently tested and reviewed.'].join('\n');
}
// Explicitly requested public repo source only; immutable commit and approved path.
// No credentials, arbitrary URL, redirects or production writes.
export async function loadOriginal(task){
 if(task.mode==='create')return null;
 const uri='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/'+task.baseCommit+'/'+task.target.split('/').map(encodeURIComponent).join('/');
 const response=await fetch(uri,{redirect:'error',signal:AbortSignal.timeout(12000),headers:{accept:'text/plain'}});
 if(!response.ok||!response.body)throw Error('PINNED_SOURCE_UNAVAILABLE');
 let size=0;const chunks=[];for await(const c of response.body){size+=c.byteLength;if(size>12000)throw Error('BASE_SOURCE_LIMIT');chunks.push(Buffer.from(c))}
 const original=Buffer.concat(chunks).toString('utf8');if(!original.trim()||original.includes('\0'))throw Error('BASE_SOURCE_INVALID');
 return original;
}
export function createDynamicMissions({directory,generate,check,precheck,sourceLoader=loadOriginal,now=Date.now}){
 privateDir(directory);const file=join(directory,'missions.json');
 let state={version:1,missions:[]};
 if(existsSync(file))state=JSON.parse(safeRead(file,4000000));
 if(state.version!==1||!Array.isArray(state.missions)||state.missions.length>20)throw Error('INVALID_STORE');
 let active=null,closing=false;
 function validate(m){
  if(!id(m.id)||!Number.isSafeInteger(m.revision)||!['queued','running','paused','completed','stopped','blocked'].includes(m.status)||m.digest!==scopeDigest(m.scope)||!Number.isInteger(m.completed)||m.completed<0||m.completed>m.scope.tasks.length||!Array.isArray(m.receipts)||m.receipts.length!==m.completed||m.receipts.some((r,i)=>r.step!==i+1||r.qa!=='PASS'||!sha(r.sourceSha256)||!sha(r.evidenceSha256)))throw Error('INVALID_MISSION_STATE');
 }
 for(const m of state.missions)validate(m);
 function persist(next){saveFile(file,JSON.stringify(next));state=next}
 function get(id0){const m=state.missions.find(x=>x.id===id0);if(!m)throw Error('MISSION_NOT_FOUND');return m}
 function update(id0,patch){
  const next=copy(state),i=next.missions.findIndex(x=>x.id===id0);if(i<0)throw Error('MISSION_NOT_FOUND');
  next.missions[i]={...next.missions[i],...patch,revision:next.missions[i].revision+1,updatedAt:now()};validate(next.missions[i]);persist(next);return copy(next.missions[i])
 }
 if(!existsSync(file))persist(state);
 for(const m of [...state.missions])if(m.status==='running')update(m.id,{status:'blocked',reason:'HOST_RESTART_REVIEW_REQUIRED',control:null});
 function boundary(id0){const m=get(id0);if(closing)return true;if(m.control==='stop'){update(id0,{status:'stopped',control:null});return true}if(m.control==='pause'){update(id0,{status:'paused',control:null});return true}return false}
 async function run(id0){
  try{
   while(!closing){
    let m=get(id0);if(m.status!=='running')return;
    if(m.completed===m.scope.tasks.length){update(id0,{status:'completed',phase:'review',operation:null,control:null});return}
    if(boundary(id0))return;
    if(m.approvalExpiresAt<=now())throw Error('PLAN_APPROVAL_EXPIRED');
    if(m.approvedDigest!==m.digest||m.operation!==null)throw Error('RECONCILIATION_REQUIRED');
    const task=m.scope.tasks[m.completed],step=m.completed+1;
    update(id0,{phase:'preflight'});await precheck();if(boundary(id0))return;
    const original=await sourceLoader(task);if(boundary(id0))return;
    m=get(id0);if(m.approvalExpiresAt<=now())throw Error('PLAN_APPROVAL_EXPIRED');
    const operationId=randomUUID(),out=join(directory,id0+'-'+operationId);
    privateDir(out);if(original!==null)exclusiveFile(join(out,'original.mjs'),original);
    // Persist intent BEFORE the one permitted inference. An interrupted intent is never replayed.
    const start=now();update(id0,{phase:'generation',operation:{id:operationId,step,startedAt:start}});
    const source=await generate(promptFor(m.scope,task,original));if(closing)return;
    if(typeof source!=='string'||source.length<20||Buffer.byteLength(source)>12000||source.includes('\0'))throw Error('SOURCE_LIMIT');
    exclusiveFile(join(out,'candidate.mjs'),source);
    const genMs=now()-start;
    // Once a call starts, finish its independent QA before honoring pause/stop.
    update(id0,{phase:'qa'});const qaStart=now(),evidence=await check(source,task);if(closing)return;
    if(evidence?.qa!=='PASS'||evidence.sourceSha256!==digest(source)||evidence.cases!==task.cases.length)throw Error('QA_UNVERIFIED');
    const evidenceBytes=JSON.stringify(evidence);exclusiveFile(join(out,'qa.json'),evidenceBytes);
    m=get(id0);
    update(id0,{completed:step,phase:'verified',operation:null,receipts:[...m.receipts,{step,operationId,target:task.target,baseCommit:task.baseCommit,sourceSha256:digest(source),originalSha256:original===null?null:digest(original),evidenceSha256:digest(evidenceBytes),qa:'PASS',cases:evidence.cases,generationMs:genMs,qaMs:now()-qaStart,finishedAt:now()}]});
   }
  }catch(e){if(!closing)update(id0,{status:'blocked',reason:/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'EXECUTION_UNCERTAIN',control:null})}
 }
 function launch(id0){const promise=run(id0).finally(()=>{active=null});active={id:id0,promise}}
 function snapshot(m){return {...copy(m),total:m.scope.tasks.length,observedAt:now()}}
 return {
  list:()=>state.missions.map(snapshot),get:id0=>snapshot(get(id0)),get active(){return active?.id??null},
  create(d){
   if(closing||state.missions.length>=20)throw Error('MISSION_LIMIT');
   const scope=normalizeDraft(d),id0='m-'+randomUUID(),at=now();
   const m={id:id0,revision:0,scope,digest:scopeDigest(scope),approvedDigest:null,status:'queued',phase:'draft',completed:0,createdAt:at,startedAt:null,updatedAt:at,approvalExpiresAt:null,control:null,reason:null,operation:null,receipts:[]};
   validate(m);persist({...state,missions:[...state.missions,m]});return snapshot(m)
  },
  command(id0,cmd,revision,approval){
   const m=get(id0);if(closing||m.revision!==revision)throw Error('VERSION_CONFLICT');
   if(cmd==='start'){
    if(active||m.status!=='queued'||approval?.planOnly!==true||approval?.digest!==m.digest)throw Error('APPROVAL_OR_IDLE_REQUIRED');
    update(id0,{status:'running',phase:'preflight',approvedDigest:m.digest,startedAt:now(),approvalExpiresAt:now()+30*60000});launch(id0)
   }else if(cmd==='resume'){
    if(active||m.status!=='paused'||m.operation!==null||m.approvalExpiresAt<=now())throw Error('RESUME_NOT_AVAILABLE');
    update(id0,{status:'running',control:null});launch(id0)
   }else if(cmd==='pause'||cmd==='stop'){
    if(m.status==='running'&&active?.id===id0)update(id0,{control:cmd});
    else if(cmd==='stop'&&['paused','queued'].includes(m.status))update(id0,{status:'stopped',control:null});
    else throw Error('COMMAND_NOT_AVAILABLE')
   }else throw Error('UNKNOWN_COMMAND');
   return snapshot(get(id0))
  },
  artifact(id0,step,kind){
   const m=get(id0),r=m.receipts.find(x=>x.step===step);
   if(!r||!['candidate','original','qa'].includes(kind)||kind==='original'&&!r.originalSha256)throw Error('ARTIFACT_NOT_AVAILABLE');
   const bytes=safeRead(join(directory,id0+'-'+r.operationId,kind==='qa'?'qa.json':kind+'.mjs'),24000);
   if(digest(bytes)!==(kind==='qa'?r.evidenceSha256:kind==='original'?r.originalSha256:r.sourceSha256))throw Error('ARTIFACT_CHANGED');
   return {target:r.target,kind,content:bytes}
  },
  async close(){closing=true;if(active&&get(active.id).status==='running')update(active.id,{status:'blocked',reason:'HOST_SHUTDOWN_REVIEW_REQUIRED',control:null});await active?.promise}
 };
}
