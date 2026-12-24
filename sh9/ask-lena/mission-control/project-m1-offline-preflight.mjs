// Actual approved-plan M1 measurement, deliberately separate from activation.
// prepare/verify have read-only registry access; measure runs network-denied.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {lstatSync,readFileSync,writeFileSync,existsSync,mkdirSync,linkSync,openSync,fsyncSync,closeSync} from 'node:fs';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {createM1BaselineAdapter} from './project-m1-baseline-adapter.mjs';
import {createGitBaselineReader,captureProjectBaseline} from './project-m1-browser-baseline.mjs';
import {sha256} from './project-dispatcher.mjs';
const ids=['MC-002','MC-003'],guard=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const code=e=>/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:/^E[A-Z0-9_]{2,30}$/.test(e?.code??'')?e.code:e?.name==='TimeoutError'?'BROWSER_TIMEOUT':Number.isInteger(e?.status)?'GIT_SUBPROCESS_FAILED':'M1_PREFLIGHT_UNAVAILABLE';
function diagnostic(e,stage){
 return {stage,reason:code(e),errorType:typeof e?.name==='string'&&/^[A-Za-z]{1,40}$/.test(e.name)?e.name:'Error',...(Number.isInteger(e?.status)?{exitStatus:e.status}:{})};
}
function privateDir(dir){const s=lstatSync(dir);guard(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'M1_PRIVATE_DIRECTORY_REQUIRED')}
function readEnvelope(path){const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<24000000,'M1_PRIVATE_INPUT_REQUIRED');const x=JSON.parse(readFileSync(path,'utf8'));guard(typeof x.payload==='string'&&sha256(x.payload)===x.sha256,'M1_INPUT_CORRUPT');return {record:JSON.parse(x.payload),digest:x.sha256}}
function writeEnvelope(path,record){const payload=JSON.stringify(record);writeFileSync(path,JSON.stringify({payload,sha256:sha256(payload)}),{flag:'wx',mode:0o600})}
function suspended(runtime){guard(runtime.status().every(x=>x.state==='not-armed'&&!x.operationActive),'PROJECT_NOT_SUSPENDED')}
async function livePlan(runtime,id,reconcile=false){
 suspended(runtime);
 if(reconcile)await runtime.reconcileBaseline(id);
 const p=await runtime.readVerifiedPlan(id);
 guard(p.requestId===id&&p.status==='plan-verified'&&p.plan.requestId===id&&p.plan.targetBaseCommit===p.targetCommit,'M1_PLAN_UNVERIFIED');
 return p;
}
function binding(p){return {requestId:p.requestId,registryDigest:p.plan.registryDigest,executionDigest:p.plan.executionDigest,baseCommit:p.plan.targetBaseCommit}}
async function main(){
 guard(process.platform==='linux'&&process.getuid()!==0&&process.argv.length===5,'OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const [mode,work,repo]=process.argv.slice(2);
 guard(['prepare','measure','verify'].includes(mode),'M1_PREFLIGHT_MODE_INVALID');privateDir(work);
 const input=join(work,'input'),out=join(work,'evidence');privateDir(input);privateDir(out);
 if(mode==='prepare'){
  const runtime=createOracleAutonomousRuntime();
  for(const id of ids){
   try{const p=await livePlan(runtime,id,true);const sourceReader=createGitBaselineReader({repo});
    // Hydrate the exact approved route/CSS and reference blobs on the owner side
    // before entering the network-denied browser sandbox.
    for(const path of [...new Set([...p.plan.editablePaths,...p.plan.readOnlyPaths])]){
     const bytes=sourceReader(p.plan.targetBaseCommit,path);
     if(p.plan.editablePaths.includes(path))guard(Buffer.isBuffer(bytes)&&sha256(bytes)===p.plan.fileHashes[path],'M1_APPROVED_BLOB_MISSING');
    }
    writeEnvelope(join(input,id+'.json'),p);console.log('M1_APPROVED_PLAN='+JSON.stringify(binding(p)))}
   catch(e){console.log('M1_PREPARE_HOLD='+JSON.stringify({requestId:id,reason:code(e)}));process.exitCode=2}
  }
  return;
 }
 const readBlob=createGitBaselineReader({repo});
 const readPlan=async id=>readEnvelope(join(input,id+'.json')).record;
 const adapter=createM1BaselineAdapter({directory:out,readVerifiedPlan:readPlan,captureBaseline:mode==='measure'?plan=>captureProjectBaseline({plan,readBlob}):()=>{throw Error('M1_VERIFY_NO_BROWSER')},readDependencyHash:async(ref,path)=>{const bytes=readBlob(ref,path);return bytes===null?null:sha256(bytes)}});
 if(mode==='measure'){
  for(const id of ids){
   let stage='READ_APPROVED_INPUT';
   try{
    const p=await readPlan(id),v=binding(p);
    guard(p.requestId===id&&p.plan.requestId===id,'M1_REQUEST_MISMATCH');
    stage='VERIFY_LOCAL_GIT';
    for(const path of p.plan.editablePaths){const b=readBlob(v.baseCommit,path);guard(Buffer.isBuffer(b)&&sha256(b)===p.plan.fileHashes[path],'M1_APPROVED_BLOB_MISSING');}
    console.log('M1_LOCAL_GIT=PASS '+id);
    stage='BROWSER_AND_REPORT';
    const r=await adapter.prepareOffline(id,v);
    console.log('M1_MEASURED='+JSON.stringify({requestId:id,...r}));if(r.status!=='PASS')process.exitCode=2;
   }catch(e){console.log('M1_MEASURE_HOLD='+JSON.stringify({requestId:id,...diagnostic(e,stage)}));process.exitCode=2}
  }
  return;
 }
 const runtime=createOracleAutonomousRuntime(),dest=join(homedir(),'.local/state/sho-mc-project-m1-baselines');
 mkdirSync(dest,{recursive:true,mode:0o700});privateDir(dest);
 for(const id of ids){
  try{
   const p=await readPlan(id),v=binding(p),fresh=await livePlan(runtime,id);
   guard(same(p,fresh),'M1_APPROVED_PLAN_CHANGED');
   const r=await adapter.inspect(id,'M1',v);
   guard(r.status==='PASS','M1_BASELINE_DEFECTS_REQUIRE_REVIEW');
   const name=id+'-'+v.baseCommit+'-'+v.executionDigest+'.json',source=join(out,name),target=join(dest,name),e=readEnvelope(source);
   guard(e.digest===r.evidenceSha256,'M1_REPORT_CHANGED');
   if(existsSync(target))guard(readEnvelope(target).digest===e.digest,'M1_EXISTING_EVIDENCE_CONFLICT');
   else {linkSync(source,target);const d=openSync(dest,'r');try{fsyncSync(d)}finally{closeSync(d)}}
   suspended(runtime);
   console.log('M1_VERIFIED='+JSON.stringify({requestId:id,status:'PASS',baseCommit:v.baseCommit,evidenceSha256:e.digest,cases:e.record.cases.length,metrics:e.record.metrics,releaseAuthorized:false,productionWrites:false}));
  }catch(e){console.log('M1_VERIFY_HOLD='+JSON.stringify({requestId:id,...diagnostic(e,'VERIFY_FRESH_APPROVAL_AND_REPORT')}));process.exitCode=2}
 }
 console.log('PILOTS_SUSPENDED=YES AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO RELEASE=BLOCKED');
}
main().catch(e=>{console.error('M1_PREFLIGHT_HOLD='+code(e));process.exitCode=1});
