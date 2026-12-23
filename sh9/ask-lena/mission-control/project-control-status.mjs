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

function checkedFiles(a,p,asset=false){
 if(!a||!Array.isArray(a.files)||a.files.length!==10||new Set(a.files.map(f=>f.path)).size!==10||a.files.some(f=>!p.editablePaths.includes(f.path)||!f.path.endsWith('.css')||f.originalSha256!==p.fileHashes[f.path]||typeof f.content!=='string'||sha(f.content)!==f.sha256))return false;
 const m=a.files.map(({content,...f})=>f);
 if(asset){const x=a.asset;if(x?.path!=='sh9/wallet/smart-valet-hero-gs-v1.png'||x.originalSha256!==null||x.width!==1920||x.height!==1080||!hash64(x.sha256)||!Number.isSafeInteger(x.bytes)||x.bytes<=32||x.bytes>=3000000)return false;m.push(x)}
 return sha(JSON.stringify(m))===a.manifestSha256;
}
export function checkedReport(r,a,kind){
 if(!r||r.kind!==kind||r.requestId!=='MC-003'||r.baseCommit!==a.baseCommit||r.executionDigest!==a.executionDigest||r.registryDigest!==a.registryDigest||r.manifestSha256!==a.manifestSha256||r.aggregateSha256!==sha(JSON.stringify(a))||r.continuationSha256!==a.continuationSha256||r.failures!==0||r.offlineOnly!==true||r.productionWrites!==false||r.releaseAuthorized!==false||!Array.isArray(r.cases)||r.cases.length!==12)return false;
 const seen=new Set();
 for(const c of r.cases){
  const k=c.width+'x'+c.height+'-'+c.profile+'-'+c.mode;
  const required=['allFiles','allStylesheetsParsed','noPageErrors','profileControl','noOverflow','correctTheme','baselineRepeatability',...(c.mode==='original'?['originalVisualParity','originalPageStyleParity']:['allTokens','palette','profileSwitch','liveThemeRollback','originalPageRollbackParity']),...(kind==='M3-hero-browser-qa'?(c.mode==='original'?['originalNoHeroRequest']:['heroAsset','heroProfileSwitch','heroRollback','m2PaletteAndStylesPreserved','m2DomAndGeometryPreserved']):(c.mode==='quietLuxury'?['priorQuietRepeatability','quietLuxuryPreserved']:[]))];
  if(!['412x915','768x1024','1280x800'].includes(c.width+'x'+c.height)||!['m','z'].includes(c.profile)||!['original','quietLuxury'].includes(c.mode)||seen.has(k)||c.pageErrors!==0||!c.checks||required.some(k=>c.checks[k]!==true)||Object.values(c.checks).some(v=>v!==true))return false;
  seen.add(k);
 }
 return true;
}
export function readWalletProgress({executions,p,scoped,w5Qa}){
 const result={phase:'M1',generatedBatches:0,totalBatches:5,m2OfflineQa:'NOT_RUN',m3OfflineQa:'NOT_RUN',m4:'NOT_VERIFIED',releaseBlockers:[],completedMilestones:[],events:[]};
 if(!p||w5Qa!=='PASS'||!scoped)return result;
 result.generatedBatches=1;result.phase='M2';result.events.push('W5_OFFLINE_QA_PASS');
 const s=load(join(executions,'MC-003-W1-W4-continuation.json'));
 const a=load(join(executions,'MC-003-M2-aggregate.json'));
 if(!s)return result;
 guard(s.requestId==='MC-003'&&s.registryDigest===p.registryDigest&&s.w5ScopedSha256===sha(JSON.stringify(scoped))&&s.productionWrites===false&&s.releaseAuthorized===false&&Array.isArray(s.receipts)&&s.receipts.length<=4&&s.receipts.every((r,i)=>r.batchId==='W'+(i+1)),'INVALID_WALLET_CONTINUATION');
 result.generatedBatches+=s.receipts.length;result.continuation=s.status==='candidate-ready'?'candidate-ready':s.status==='running'?'running':s.status==='blocked'?'blocked':'review';
 result.reason=safeReason(s.reason);
 if(!a)return result;
 guard(s.status==='candidate-ready'&&s.operation===null&&s.receipts.length===4&&a.requestId==='MC-003'&&a.kind==='M2-aggregate'&&a.status==='candidate-ready'&&a.productionWrites===false&&a.releaseAuthorized===false&&a.continuationSha256===sha(JSON.stringify(s))&&a.baseCommit===s.baseCommit&&a.registryDigest===s.registryDigest&&a.executionDigest===s.executionDigest&&a.w5ScopedSha256===s.w5ScopedSha256&&checkedFiles(a,p),'INVALID_WALLET_AGGREGATE');
 result.events.push('M2_AGGREGATE_READY');
 if(a.missingRegressionTests?.length)result.releaseBlockers.push('MISSING_APPROVED_REGRESSION_TEST');
 const m2=load(join(executions,'MC-003-M2-aggregate-parity-repair.json'));
 if(!m2)return result;
 const ah=sha(JSON.stringify(a)),same=x=>x.requestId===a.requestId&&x.registryDigest===a.registryDigest&&x.executionDigest===a.executionDigest&&x.baseCommit===a.baseCommit&&x.continuationSha256===a.continuationSha256&&x.productionWrites===false&&x.releaseAuthorized===false;
 guard(same(m2)&&m2.kind==='M2-aggregate-parity-repair'&&m2.parentAggregateSha256===ah&&m2.parentManifestSha256===a.manifestSha256&&checkedFiles(m2,p),'INVALID_WALLET_M2_REPAIR');
 const names=readdirSync(executions).sort().reverse();
 const m2reports=names.filter(n=>/^MC-003-M2-aggregate-parity-repair-browser-qa-\d{13}\.json$/.test(n)).map(n=>load(join(executions,n))).filter(r=>r?.parentAggregateSha256===ah&&checkedReport(r,m2,'M2-aggregate-parity-repair-browser-qa'));
 if(!m2reports.length){result.m2OfflineQa='HOLD';return result}
 result.m2OfflineQa='PASS';result.phase='M3';result.events.push('M2_OFFLINE_QA_12_12_PASS');
 const m3=load(join(executions,'MC-003-M3-hero-candidate.json'));
 if(!m3)return result;
 const m2hash=sha(JSON.stringify(m2));
 guard(same(m3)&&m3.kind==='M3-hero-candidate'&&m3.parentM2Sha256===m2hash&&m2reports.some(r=>sha(JSON.stringify(r))===m3.m2QaReportSha256)&&checkedFiles(m3,p,true),'INVALID_WALLET_M3_CANDIDATE');
 const asset=join(executions,'MC-003-M3-hero-gs-v1.png'),st=lstatSync(asset);
 guard(st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size===m3.asset.bytes&&sha(readFileSync(asset))===m3.asset.sha256,'INVALID_WALLET_M3_ASSET');
 const m3report=names.filter(n=>/^MC-003-M3-hero-browser-qa-\d{13}\.json$/.test(n)).map(n=>load(join(executions,n))).find(r=>r?.parentM2Sha256===m2hash&&r.m2QaReportSha256===m3.m2QaReportSha256&&r.parentAggregateSha256===ah&&JSON.stringify(r.asset)===JSON.stringify(m3.asset)&&checkedReport(r,m3,'M3-hero-browser-qa'));
 if(!m3report){result.m3OfflineQa='HOLD';return result}
 result.m3OfflineQa='PASS';result.phase='M4';result.events.push('M3_HERO_QA_12_12_PASS');
 return result;
}

export function createProjectControlStatus({stateRoot=join(homedir(),'.local/state'),now=Date.now}={}){
 const plans=join(stateRoot,'sho-mc-project-plans'),executions=join(stateRoot,'sho-mc-project-execution');
 function get(id){
  guard(ids.includes(id),'UNAPPROVED_PROJECT_REQUEST');
  const r=load(join(plans,id+'.json'),'digest'),e=load(join(executions,id+'.json'));
  const p=r?.plan;
  if(r)guard(r.status==='plan-verified'&&r.requestId===id&&p?.requestId===id&&r.registryDigest===p.registryDigest&&hash64(p.executionDigest)&&Array.isArray(p.editablePaths)&&Array.isArray(p.batches),'INVALID_PROJECT_PLAN');
  if(e)guard(e.requestId===id&&e.productionWrites===false&&e.releaseAuthorized===false,'INVALID_PROJECT_EXECUTION');
  let pilot=null,browserQa='NOT_RUN',progress=null;
  if(id==='MC-003'){
   pilot=load(join(executions,'MC-003-W5-pilot.json'));
   if(pilot){
    guard(pilot.requestId===id&&pilot.productionWrites===false&&pilot.releaseAuthorized===false,'INVALID_PROJECT_PILOT');
    const w5=load(join(executions,'MC-003-W5-M2.json')),supp=load(join(executions,'MC-003-W5-token-supplement.json')),scoped=load(join(executions,'MC-003-W5-theme-scoped.json'));
    const names=readdirSync(executions).filter(n=>/^MC-003-W5-theme-scoped-browser-qa-\d{13}\.json$/.test(n)).sort().reverse();
    if(names.length){const report=load(join(executions,names[0]));browserQa=verifyW5BrowserEvidence({plan:p,pilot,w5,supp,scoped,report})?'PASS':'HOLD'}
    progress=readWalletProgress({executions,p,scoped,w5Qa:browserQa});
   }
  }
  return {requestId:id,plan:r?'VERIFIED':'NOT_FOUND',files:p?.editablePaths.length??0,legacyBatches:p?.batches.length??0,execution:e?.status??'not-started',reason:safeReason(e?.reason),pilot:pilot?{batch:'W5',status:pilot.status,offlineQa:browserQa}:null,progress,release:'BLOCKED',releaseAuthorized:false,productionWrites:false};
 }
 return {get,list:()=>({version:1,observedAt:now(),projects:ids.map(get),releaseAuthorized:false,productionWrites:false})}
}
