// Bind the pinned browser baseline to the exact approved execution recipe.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,closeSync,fsyncSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sha256} from './project-dispatcher.mjs';
import {baselineViewports} from './project-m1-browser-baseline.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function createM1BaselineAdapter({directory,readVerifiedPlan,captureBaseline,readDependencyHash}){
 guard([readVerifiedPlan,captureBaseline,readDependencyHash].every(f=>typeof f==='function'),'TRUSTED_M1_ADAPTERS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});const st=lstatSync(directory);
 guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0,'PRIVATE_DIRECTORY_REQUIRED');
 async function bind(id,phase,v){
  guard(['MC-002','MC-003'].includes(id)&&phase==='M1','M1_BINDING_INVALID');
  const r=await readVerifiedPlan(id),p=r?.plan;
  guard(r?.requestId===id&&r.status==='plan-verified'&&p?.requestId===id&&p.registryDigest===v.registryDigest&&p.executionDigest===v.executionDigest&&p.targetBaseCommit===v.baseCommit,'M1_PLAN_BINDING_CHANGED');
  return p;
 }
 async function validate(p,cases){
  const expected=p.routes.flatMap(route=>baselineViewports.flatMap(([width,height])=>['m','z'].map(profile=>[route,width,height,profile].join(':'))));
  guard(Array.isArray(cases)&&cases.length===expected.length&&JSON.stringify(cases.map(c=>[c.route,c.width,c.height,c.profile].join(':')))===JSON.stringify(expected),'M1_ROUTE_COVERAGE_INVALID');
  const resources=new Map();
  for(const c of cases){
   guard(c.theme==='original'&&typeof c.profileControl==='boolean'&&typeof c.overflow==='boolean'&&Number.isInteger(c.nodeCount)&&c.nodeCount>0&&c.nodeCount<=2500&&Number.isInteger(c.pageErrors)&&c.pageErrors>=0&&Number.isInteger(c.blockedRequests)&&c.blockedRequests>=0&&hash(c.domSha256)&&Array.isArray(c.resources)&&c.resources.length>0&&new Set(c.resources.map(x=>x.path)).size===c.resources.length,'M1_DOM_EVIDENCE_INVALID');
   guard(c.resources.some(x=>x.path===c.route&&x.sha256===p.fileHashes[c.route]),'M1_ROUTE_BYTES_INVALID');
   for(const x of c.resources){
    guard(typeof x.path==='string'&&/^(sh9|healthhub)\/[A-Za-z0-9_./ -]+$/.test(x.path)&&x.path.split('/').every(s=>s&&s!=='.'&&s!=='..')&&hash(x.sha256),'M1_RESOURCE_INVALID');
    if(resources.has(x.path))guard(resources.get(x.path)===x.sha256,'M1_RESOURCE_DRIFT');else resources.set(x.path,x.sha256);
   }
  }
  for(const [path,digest] of resources)guard(await readDependencyHash(p.targetBaseCommit,path)===digest,'M1_RESOURCE_BYTES_INVALID');
  return {pageErrors:cases.reduce((n,c)=>n+c.pageErrors,0),overflowCases:cases.filter(c=>c.overflow).length,missingProfileControl:cases.filter(c=>!c.profileControl).length};
 }
 const path=(id,p)=>join(directory,id+'-'+p.targetBaseCommit+'-'+p.executionDigest+'.json');
 function read(file){
  if(!existsSync(file))return null;
  const s=lstatSync(file);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<24000000,'M1_EVIDENCE_UNSAFE');
  const x=JSON.parse(readFileSync(file,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'M1_EVIDENCE_CORRUPT');
  return {record:JSON.parse(x.payload),digest:x.sha256};
 }
 async function inspect(id,phase,v){
  const p=await bind(id,phase,v),x=read(path(id,p));
  if(!x)return {status:'NOT_STARTED'};
  const a=x.record,b={requestId:id,phase,registryDigest:p.registryDigest,executionDigest:p.executionDigest,baseCommit:p.targetBaseCommit,releaseAuthorized:false,productionWrites:false};
  guard(a.version===1&&a.kind==='pinned-dom-baseline'&&a.offlineOnly===true&&Object.keys(b).every(k=>a[k]===b[k]),'M1_EVIDENCE_BINDING_INVALID');
  const metrics=await validate(p,a.cases);
  guard(JSON.stringify(metrics)===JSON.stringify(a.metrics),'M1_EVIDENCE_METRICS_INVALID');
  // Record pre-existing layout defects without falsely calling them fixed.
  // A baseline with JS errors or no profile control cannot certify the route.
  if(metrics.pageErrors||metrics.missingProfileControl)return {...b,status:'UNVERIFIED',reason:'M1_BASELINE_DEFECTS_REQUIRE_REVIEW'};
  return {...b,status:'PASS',evidenceSha256:x.digest};
 }
 async function collect(id,phase,v){
  const p=await bind(id,phase,v),out=path(id,p),lock=out+'.lock';let fd;
  try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('M1_BASELINE_LOCKED');throw e}
  try{
   guard(!existsSync(out),'M1_BASELINE_ALREADY_EXISTS');
   const cases=await captureBaseline(p),metrics=await validate(p,cases),fresh=await bind(id,phase,v);
   guard(JSON.stringify(fresh)===JSON.stringify(p),'M1_PLAN_BINDING_CHANGED');
   const a={version:1,kind:'pinned-dom-baseline',requestId:id,phase,registryDigest:p.registryDigest,executionDigest:p.executionDigest,baseCommit:p.targetBaseCommit,offlineOnly:true,releaseAuthorized:false,productionWrites:false,cases,metrics};
   const payload=JSON.stringify(a),tmp=join(directory,randomUUID()+'.tmp'),f=openSync(tmp,'wx',0o600);
   try{try{writeFileSync(f,JSON.stringify({payload,sha256:sha256(payload)}));fsyncSync(f)}finally{closeSync(f)}
    linkSync(tmp,out);const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
   }finally{if(existsSync(tmp))unlinkSync(tmp)}
   guard((await inspect(id,phase,v)).status==='PASS','M1_BASELINE_DEFECTS_REQUIRE_REVIEW');
  }finally{closeSync(fd);unlinkSync(lock)}
 }
 async function execute(id,phase,v){
  guard(v.operation?.phase===phase,'M1_EXECUTION_NOT_AUTHORIZED');
  return collect(id,phase,v);
 }
 // Read-only preparation of the same evidence, without arming a controller.
 // The caller must independently verify the approved plan and isolate the browser.
 async function prepareOffline(id,v){
  const before=await inspect(id,'M1',v);
  if(before.status==='NOT_STARTED'){
   try{await collect(id,'M1',v)}catch(e){if(e.message!=='M1_BASELINE_DEFECTS_REQUIRE_REVIEW')throw e}
  }
  const p=await bind(id,'M1',v),x=read(path(id,p)),verified=await inspect(id,'M1',v);
  guard(x&&['PASS','UNVERIFIED'].includes(verified.status),'M1_OFFLINE_REPORT_REQUIRED');
  return {status:verified.status,evidenceSha256:x.digest,metrics:x.record.metrics,cases:x.record.cases.length,baseCommit:p.targetBaseCommit,executionDigest:p.executionDigest,releaseAuthorized:false,productionWrites:false};
 }
 return {inspect,execute,prepareOffline};
}
