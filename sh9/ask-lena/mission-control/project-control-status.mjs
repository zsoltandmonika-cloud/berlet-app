// Read-only owner-local status: never exposes credentials, paths, source, or artifact payloads.
import {readFileSync,lstatSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {homedir} from 'node:os';
const sha=x=>createHash('sha256').update(x).digest('hex');
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const ids=['MC-002','MC-003'],hash64=x=>/^[a-f0-9]{64}$/.test(x??'');
function load(path,key='sha256'){
 let s;try{s=lstatSync(path)}catch(e){if(e.code==='ENOENT')return null;throw e}
 guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<4000000,'UNSAFE_PROJECT_EVIDENCE');
 const x=JSON.parse(readFileSync(path,'utf8'));
 guard(typeof x.payload==='string'&&sha(x.payload)===x[key],'PROJECT_EVIDENCE_CORRUPT');return JSON.parse(x.payload)
}
const safeReason=x=>/^[A-Z_]{1,100}$/.test(x??'')?x:null;
export function verifyW5BrowserEvidence({plan,pilot,w5,supp,scoped,report}){
 if(!plan||!pilot||!w5||!supp||!scoped||!report)return false;
 const expected=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css','sh9/wallet/smart-valet-sho-theme-v2.css'].sort();
 if(plan.requestId!=='MC-003'||pilot.status!=='candidate-ready'||pilot.receipts?.length!==1||pilot.receipts[0].batchId!=='W5'||!hash64(w5.manifestSha256)||pilot.receipts[0].manifestSha256!==w5.manifestSha256||[pilot,supp,scoped,report].some(x=>x.releaseAuthorized!==false||x.productionWrites!==false)||[pilot,w5,supp,scoped,report].some(x=>x.baseCommit!==plan.targetBaseCommit)||[supp,scoped].some(x=>x.registryDigest!==plan.registryDigest||x.priorExecutionDigest!==plan.executionDigest||x.w5ManifestSha256!==w5.manifestSha256)||report.w5ManifestSha256!==w5.manifestSha256||report.supplementSha256!==sha(JSON.stringify(supp))||scoped.supplementSha256!==report.supplementSha256||report.scopedCandidateSha256!==sha(JSON.stringify(scoped))||report.failures!==0)return false;
 if(!Array.isArray(scoped.files)||JSON.stringify(scoped.files.map(x=>x.path).sort())!==JSON.stringify(expected)||scoped.files.some(f=>!plan.editablePaths.includes(f.path)||f.originalSha256!==plan.fileHashes[f.path]||typeof f.content!=='string'||sha(f.content)!==f.sha256))return false;
 if(!Array.isArray(report.cases)||report.cases.length!==12)return false;
 const keys=new Set();
 for(const c of report.cases){
  const k=c.width+'x'+c.height+'-'+c.profile+'-'+c.mode;
  if(!['412x915','768x1024','1280x800'].includes(c.width+'x'+c.height)||!['m','z'].includes(c.profile)||!['original','quietLuxury'].includes(c.mode)||keys.has(k)||c.pageErrors!==0)return false;
  keys.add(k);
  const required=['allFiles','noPageErrors','profileControl','noOverflow','correctTheme',...(c.mode==='original'?['originalVisualParity']:['allTokens','palette','profileSwitch','liveThemeRollback'])];
  if(!c.checks||required.some(k=>c.checks[k]!==true)||Object.values(c.checks).some(v=>v!==true))return false;
 }
 return keys.size===12
}
export function createProjectControlStatus({stateRoot=join(homedir(),'.local/state'),now=Date.now}={}){
 const plans=join(stateRoot,'sho-mc-project-plans'),executions=join(stateRoot,'sho-mc-project-execution');
 function get(id){
  guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');
  const r=load(join(plans,id+'.json'),'digest'),e=load(join(executions,id+'.json'));
  const p=r?.plan;
  if(r)guard(r.status==='plan-verified'&&r.requestId===id&&p?.requestId===id&&r.registryDigest===p.registryDigest&&hash64(p.executionDigest)&&Array.isArray(p.editablePaths)&&Array.isArray(p.batches),'INVALID_PROJECT_PLAN');
  if(e)guard(e.requestId===id&&e.productionWrites===false&&e.releaseAuthorized===false,'INVALID_PROJECT_EXECUTION');
  let pilot=null,browserQa='NOT_RUN';
  if(id==='MC-003'){
   pilot=load(join(executions,'MC-003-W5-pilot.json'));
   if(pilot){
    guard(pilot.requestId===id&&pilot.productionWrites===false&&pilot.releaseAuthorized===false,'INVALID_PROJECT_PILOT');
    const w5=load(join(executions,'MC-003-W5-M2.json')),supp=load(join(executions,'MC-003-W5-token-supplement.json')),scoped=load(join(executions,'MC-003-W5-theme-scoped.json'));
    const names=readdirSync(executions).filter(n=>/^MC-003-W5-theme-scoped-browser-qa-\d{13}\.json$/.test(n)).sort().reverse();
    if(names.length){const report=load(join(executions,names[0]));browserQa=verifyW5BrowserEvidence({plan:p,pilot,w5,supp,scoped,report})?'PASS':'HOLD'}
   }
  }
  return {requestId:id,plan:r?'VERIFIED':'NOT_FOUND',files:p?.editablePaths.length??0,legacyBatches:p?.batches.length??0,execution:e?.status??'not-started',reason:safeReason(e?.reason),pilot:pilot?{batch:'W5',status:pilot.status,offlineQa:browserQa}:null,release:'BLOCKED',releaseAuthorized:false,productionWrites:false};
 }
 return {get,list:()=>({version:1,observedAt:now(),projects:ids.map(get),releaseAuthorized:false,productionWrites:false})}
}
