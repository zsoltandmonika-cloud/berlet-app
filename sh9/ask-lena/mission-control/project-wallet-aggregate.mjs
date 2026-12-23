// Deterministic M2 assembly. Never stages or publishes. Preserves prior evidence.
// HTML remains read-only in this automatic assembly; HTML changes require separate review.
import {sha256,createBatchScope} from './project-dispatcher.mjs';
const theme='sh9/wallet/smart-valet-sho-theme-v2.css';
const guard=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const manifest=files=>files.map(({content,...f})=>f);
function validateCSS(s){
 guard(typeof s==='string'&&s.length>0&&s.length<100000&&!s.includes('\0'),'AGGREGATE_CSS_INVALID');
 const plain=s.replace(/\/\*[\s\S]*?\*\//g,'');
 // Current seven local source stylesheets contain only style and media rules.
 // Do not admit global rules or remote resources into this automatically assembled stage.
 for(const m of plain.matchAll(/@([a-z-]+)/gi))guard(['media','supports','scope'].includes(m[1].toLowerCase()),'AGGREGATE_CSS_GLOBAL_RULE_REVIEW');
 guard(!/\burl\s*\(|\bimage-set\s*\(|\bexpression\s*\(|\\(?:[0-9a-f]{1,6}\s?|[a-z])/i.test(plain),'AGGREGATE_CSS_RESOURCE_REVIEW');
 return s;
}
export async function buildWalletAggregate({reconciled,scoped,report,state,artifacts,readSource}){
 const basePlan=reconciled?.plan,batches=reconciled?.chunks?.filter(x=>x.id!=='W5').map(({id,paths})=>({id,paths}));
 guard(basePlan?.requestId==='MC-003'&&same(batches?.map(b=>b.id),['W1','W2','W3','W4'])&&state?.status==='candidate-ready'&&state.requestId==='MC-003'&&state.productionWrites===false&&state.releaseAuthorized===false&&state.operation===null,'AGGREGATE_CONTINUATION_NOT_READY');
 const executionDigest=sha256(JSON.stringify({parent:basePlan.executionDigest,prior:reconciled.priorExecutionDigest,w5:sha256(JSON.stringify(scoped)),batches}));
 const plan={...basePlan,batches,executionDigest};
 guard(state.executionDigest===executionDigest&&state.registryDigest===plan.registryDigest&&state.baseCommit===plan.targetBaseCommit&&state.priorBase===reconciled.priorBase&&state.priorExecutionDigest===reconciled.priorExecutionDigest&&state.w5ScopedSha256===sha256(JSON.stringify(scoped))&&state.w5QaReportSha256===sha256(JSON.stringify(report))&&report.failures===0&&report.scopedCandidateSha256===state.w5ScopedSha256,'AGGREGATE_EVIDENCE_BINDING_FAILED');
 guard(same(state.missingRegressionTests,reconciled.missingRegressionTests),'AGGREGATE_REGRESSION_REFERENCE_DRIFT');
 guard(Array.isArray(state.receipts)&&same(state.receipts.map(r=>r.batchId),batches.map(b=>b.id))&&Array.isArray(artifacts)&&artifacts.length===4,'AGGREGATE_BATCH_INVENTORY_INVALID');
 const files=new Map();
 const original=async p=>{const s=await readSource(plan.targetBaseCommit,p);guard(typeof s==='string'&&sha256(s)===plan.fileHashes[p],'AGGREGATE_SOURCE_DRIFT');return s};
 for(const f of scoped.files){
  guard(plan.editablePaths.includes(f.path)&&f.originalSha256===plan.fileHashes[f.path]&&sha256(f.content)===f.sha256&&!files.has(f.path),'AGGREGATE_W5_FILE_INVALID');
  await original(f.path);files.set(f.path,{...f});
 }
 for(const [i,batch] of batches.entries()){
  const a=artifacts[i],r=state.receipts[i],{approvedDigest}=createBatchScope(plan,batch,'M2');
  guard(a?.scopeDigest===approvedDigest&&r.scopeDigest===approvedDigest&&a.baseCommit===plan.targetBaseCommit&&Array.isArray(a.files)&&a.files.length>0&&a.manifestSha256===sha256(JSON.stringify(manifest(a.files)))&&r.manifestSha256===a.manifestSha256&&same(r.files,a.files.map(f=>({path:f.path,sha256:f.sha256})))&&new Set(a.files.map(f=>f.path)).size===a.files.length,'AGGREGATE_BATCH_RECEIPT_INVALID');
  for(const f of a.files){
   guard(batch.paths.includes(f.path)&&f.originalSha256===plan.fileHashes[f.path]&&typeof f.content==='string'&&sha256(f.content)===f.sha256,'AGGREGATE_FILE_INVALID');
   const before=await original(f.path);
   guard(f.path.endsWith('.css'),'AGGREGATE_HTML_CHANGE_REVIEW_REQUIRED');
   guard(!files.has(f.path)||f.path===theme,'AGGREGATE_OVERLAP_REVIEW_REQUIRED');
   let extra='';
   if(f.path===theme){
    const prior=files.get(theme);
    guard(prior?.content.startsWith(before+'\n'),'AGGREGATE_TOKEN_SUPPLEMENT_INVALID');
    extra=prior.content.slice(before.length+1);
    guard(extra.includes(':root[data-sho-quiet-luxury="on"]:has(body[data-lp-module="wallet"])')&&extra.includes(':root[data-sho-quiet-luxury="on"][data-sh9-golden-profile="m"]:has(body[data-lp-module="wallet"])'),'AGGREGATE_TOKEN_SCOPE_INVALID');
   }
   const content='/* MC-003 M2: mutually exclusive theme rules. */\n@scope (:root:not([data-sho-quiet-luxury="on"])) {\n'+validateCSS(before)+'\n}\n@scope (:root[data-sho-quiet-luxury="on"]) {\n'+validateCSS(f.content)+'\n}\n'+extra;
   files.set(f.path,{path:f.path,originalSha256:f.originalSha256,sha256:sha256(content),content});
  }
 }
 const list=[...files.values()].sort((a,b)=>a.path.localeCompare(b.path));
 return {version:1,requestId:'MC-003',kind:'M2-aggregate',status:'candidate-ready',baseCommit:plan.targetBaseCommit,executionDigest,registryDigest:plan.registryDigest,w5ScopedSha256:state.w5ScopedSha256,continuationSha256:sha256(JSON.stringify(state)),files:list,manifestSha256:sha256(JSON.stringify(manifest(list))),offlineQa:'NOT_RUN',missingRegressionTests:[...state.missingRegressionTests],releaseBlockers:state.missingRegressionTests.length?['MISSING_APPROVED_REGRESSION_TEST']:[],productionWrites:false,releaseAuthorized:false};
}
