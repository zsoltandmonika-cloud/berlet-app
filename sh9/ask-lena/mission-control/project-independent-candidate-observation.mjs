// Independent, offline candidate observation. It measures actual candidate
// bytes against the original Git snapshot. It deliberately does not attest
// physical UAT, provider billing, or complete design/security acceptance.
import {sha256,createBatchScope} from './project-dispatcher.mjs';
import {candidateManifest,verifyCumulativeFiles} from './project-cumulative-candidate.mjs';
import {captureProjectBaseline,baselineViewports} from './project-m1-browser-baseline.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function verifyQaInput({binding,plan,files,manifests,readBlob}){
 const b=binding,p=plan;
 guard(['MC-002','MC-003'].includes(b?.requestId)&&['M2','M3','M4'].includes(b.phase)&&p?.requestId===b.requestId&&p.registryDigest===b.registryDigest&&p.executionDigest===b.executionDigest&&p.targetBaseCommit===b.baseCommit&&b.productionWrites===false&&b.releaseAuthorized===false,'QA_INPUT_BINDING_INVALID');
 const readOriginal=async(ref,path)=>{const bytes=readBlob(ref,path);return bytes===null?null:bytes.toString('utf8')};
 const manifestSha256=await verifyCumulativeFiles({plan:p,files,readOriginal,requireHero:b.phase!=='M2'});
 if(b.phase==='M2'){
  guard(b.requestId==='MC-002'&&Array.isArray(manifests)&&manifests.length===p.batches.length,'QA_BATCH_MANIFEST_REQUIRED');
  for(const [i,batch] of p.batches.entries()){
   const m=manifests[i],{approvedDigest}=createBatchScope(p,batch,'M2');
   // The M2 executor preserves the approved batch-path order.
   const batchFiles=batch.paths.flatMap(path=>files.filter(f=>f.path===path)).map(({content,...f})=>f);
   guard(batchFiles.length>0&&m.batchId===batch.id&&m.scopeDigest===approvedDigest&&m.manifestSha256===sha256(JSON.stringify(batchFiles)),'QA_BATCH_MANIFEST_INVALID');
  }
  guard(sha256(JSON.stringify({requestId:b.requestId,baseCommit:b.baseCommit,executionDigest:b.executionDigest,manifests}))===b.candidateSha256,'QA_CANDIDATE_HASH_INVALID');
 }else guard(manifestSha256===b.candidateSha256,'QA_CANDIDATE_HASH_INVALID');
 return manifestSha256;
}
// A conservative visual-only check, not a general-purpose HTML sanitizer.
// Preserve the exact script blocks, form actions, event handlers, link targets,
// and executable URL-bearing attributes. New CSS external references hold.
function executableParts(html){
 const tags=[...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script\s*>|<(?:iframe|object|embed|base|meta|form)\b[^>]*>/gi)].map(x=>x[0]);
 const attrs=[...html.matchAll(/\b(?:on[a-z]+|href|src|srcset|action|formaction|srcdoc|integrity|nonce|http-equiv)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi)].map(x=>x[0]);
 return {tags,attrs};
}
function cssRefs(css){return [...css.matchAll(/@import\s+[^;]+;|url\s*\([^)]*\)/gi)].map(x=>x[0])}
function added(before,after){const remaining=[...before];return after.filter(x=>{const i=remaining.indexOf(x);if(i<0)return true;remaining.splice(i,1);return false})}
export function inspectVisualOnlyChanges({plan,files,readBlob}){
 const failures=[],hero=plan.assetTargets[0].path;
 for(const f of files){
  if(f.path===hero)continue;
  const before=readBlob(plan.targetBaseCommit,f.path).toString('utf8'),after=f.content;
  if(f.path.endsWith('.html')){
   const a=executableParts(before),b=executableParts(after);
   if(!same(a.tags,b.tags)||!same(a.attrs,b.attrs))failures.push({path:f.path,check:'HTML_EXECUTABLE_SURFACE_CHANGED'});
  }
  const newRefs=added(cssRefs(before),cssRefs(after));
  // Exact permitted asset suffix only; do not allow arbitrary origins.
  if(newRefs.some(x=>!/^url\s*\(\s*['"]?(?:\/berlet-app\/|\.\.\/|\.\/)*[A-Za-z0-9_./-]+['"]?\s*\)$/i.test(x)||!x.replace(/['")\s]+$/g,'').endsWith(hero.split('/').at(-1))))failures.push({path:f.path,check:'CSS_NEW_RESOURCE_REFERENCE'});
  if(added(before.match(/(?:expression\s*\(|javascript\s*:|behavior\s*:|@namespace\b)/gi)??[],after.match(/(?:expression\s*\(|javascript\s*:|behavior\s*:|@namespace\b)/gi)??[]).length)failures.push({path:f.path,check:'CSS_EXECUTABLE_SURFACE_CHANGED'});
 }
 return failures;
}
export async function runCandidateObservation({binding,plan,files,manifests,readBlob,capture=captureProjectBaseline}){
 const manifestSha256=await verifyQaInput({binding,plan,files,manifests,readBlob});
 const overlay=new Map(files.map(f=>[f.path,Buffer.isBuffer(f.content)?f.content:Buffer.from(f.content)]));
 const findings=inspectVisualOnlyChanges({plan,files,readBlob});
 const matrices={};
 // Stop before opening candidate HTML if a potentially active surface changed.
 if(!findings.length){
  for(const theme of ['original','quietLuxury']){
   matrices[theme]={base:await capture({plan,readBlob,theme}),candidate:await capture({plan,readBlob,theme,overlay})};
  }
  const expected=plan.routes.flatMap(route=>baselineViewports.flatMap(([width,height])=>['m','z'].map(profile=>[route,width,height,profile].join(':'))));
  const key=c=>[c.route,c.width,c.height,c.profile].join(':');
  const used=new Set();
  for(const [theme,matrix] of Object.entries(matrices)){
   guard(same(matrix.base.map(key),expected)&&same(matrix.candidate.map(key),expected),'QA_ROUTE_COVERAGE_INVALID');
   for(const [i,c] of matrix.candidate.entries()){
    const a=matrix.base[i],caseId=key(c);
    guard(c.theme===theme&&a.theme===theme&&Array.isArray(c.resources)&&Array.isArray(a.resources),'QA_DOM_EVIDENCE_INVALID');
    for(const r of c.resources){
     const bytes=overlay.get(r.path)??readBlob(plan.targetBaseCommit,r.path);
     guard(Buffer.isBuffer(bytes)&&sha256(bytes)===r.sha256,'QA_RESOURCE_BYTES_INVALID');
     if(overlay.has(r.path))used.add(r.path);
    }
    for(const r of a.resources){const bytes=readBlob(plan.targetBaseCommit,r.path);guard(Buffer.isBuffer(bytes)&&sha256(bytes)===r.sha256,'QA_BASE_RESOURCE_BYTES_INVALID')}
    guard(c.resources.some(r=>r.path===c.route)&&a.resources.some(r=>r.path===a.route),'QA_ROUTE_RESOURCE_MISSING');
    if(c.pageErrors||a.pageErrors)findings.push({caseId,theme,check:'PAGE_ERRORS'});
    if(c.overflow&&!a.overflow)findings.push({caseId,theme,check:'NEW_HORIZONTAL_OVERFLOW'});
    if(!c.profileControl||!a.profileControl)findings.push({caseId,theme,check:'PROFILE_CONTROL_MISSING'});
    if(!c.nodeCount||!a.nodeCount)findings.push({caseId,theme,check:'EMPTY_DOM'});
    if(theme==='original'&&c.domSha256!==a.domSha256)findings.push({caseId,theme,check:'ORIGINAL_DOM_OR_STYLE_DRIFT'});
   }
  }
  for(const f of files)if(!used.has(f.path))findings.push({path:f.path,check:'CANDIDATE_FILE_NOT_OBSERVED'});
 }
 return {version:1,kind:'offline-candidate-observation',binding,manifestSha256,files:candidateManifest(files),matrices,findings,status:findings.length?'FAIL':'PASS',offlineOnly:true,fullAcceptance:false,physicalUat:false,securityAuditComplete:false,designAcceptanceComplete:false,productionWrites:false,releaseAuthorized:false};
}
