// Release policy for whole-project MC-002/003 requests.
// A single M2 batch is never a release unit. This gate performs no network writes.
// Evidence must originate from separately trusted, server-side adapters, not the browser/model.
import {verifyProjectRegistryRow,sha256} from './project-dispatcher.mjs';
const hash=x=>/^[a-f0-9]{64}$/.test(x??'');
const git=x=>/^[a-f0-9]{40}$/.test(x??'');
export function evaluateProjectRelease({row,plan,mainCommit,receipt,evidence}){
 const blockers=[];
 let v;try{v=verifyProjectRegistryRow(row)}catch{return {ready:false,blockers:['REGISTRY_NOT_VERIFIED'],releaseAuthorized:false}}
 if(!plan||plan.requestId!==v.requestId||plan.registryDigest!==v.registryDigest||plan.sourceBaseCommit!==v.sourceBaseCommit||!hash(plan.executionDigest)||!git(plan.targetBaseCommit)||mainCommit!==plan.targetBaseCommit)blockers.push('BASE_OR_SCOPE_NOT_CURRENT');
 if(!receipt||receipt.requestId!==v.requestId||receipt.base!==plan?.targetBaseCommit||!git(receipt.head)||receipt.kind!=='whole-project'||receipt.executionDigest!==plan?.executionDigest||!hash(receipt.manifestSha256))blockers.push('WHOLE_PROJECT_STAGE_REQUIRED');
 const files=receipt?.files;
 if(!Array.isArray(files)||!files.length||!Array.isArray(plan?.editablePaths)||!Array.isArray(plan?.assetTargets))blockers.push('AGGREGATE_MANIFEST_REQUIRED');
 else{
  const allowed=new Set([...plan.editablePaths,...plan.assetTargets.map(x=>x.path)]);
  const actual=new Set(files.map(x=>x.path));
  if(actual.size!==files.length||files.some(f=>!allowed.has(f.path)||!hash(f.sha256)||(plan.editablePaths.includes(f.path)?f.originalSha256!==plan.fileHashes?.[f.path]:f.originalSha256!==null))||plan.assetTargets.some(a=>!actual.has(a.path))||sha256(JSON.stringify(files))!==receipt.manifestSha256)blockers.push('AGGREGATE_MANIFEST_INVALID');
 }
 const bind=x=>x?.head===receipt?.head&&x?.base===receipt?.base&&x?.executionDigest===plan?.executionDigest&&x?.manifestSha256===receipt?.manifestSha256&&x?.status==='PASS';
 const milestones=evidence?.milestones;
 if(!Array.isArray(milestones)||milestones.length!==6||new Set(milestones.map(x=>x.id)).size!==6||['M1','M2','M3','M4','M5','M6'].some(id=>!milestones.some(x=>x.id===id&&bind(x))))blockers.push('ALL_MILESTONES_NOT_VERIFIED');
 if(!bind(evidence?.independentQa)||evidence.independentQa?.independent!==true||!Number.isSafeInteger(evidence.independentQa?.runId)||evidence.independentQa.runId<1)blockers.push('PROJECT_INDEPENDENT_QA_REQUIRED');
 if(!bind(evidence?.liveUat)||evidence.liveUat?.liveFunctions!==true||evidence.liveUat?.physicalDevice!==true||evidence.liveUat?.profiles?.slice().sort().join(',')!=='m,z')blockers.push('LIVE_DEVICE_UAT_REQUIRED');
 if(!bind(evidence?.rollback)||!git(evidence.rollback?.commit)||evidence.rollback?.verifiedRestore!==true)blockers.push('ROLLBACK_NOT_VERIFIED');
 if(!bind(evidence?.funding)||evidence.funding?.planOnly!==true||evidence.funding?.extraSpendHuf!==0)blockers.push('ZERO_EXTRA_COST_NOT_VERIFIED');
 return {ready:blockers.length===0,blockers,releaseAuthorized:false}
}
export function createProjectReleasePreflight({readRegistry,readPlan,readMain,readStagedReceipt,readIndependentEvidence}){
 if([readRegistry,readPlan,readMain,readStagedReceipt,readIndependentEvidence].some(f=>typeof f!=='function'))throw Error('TRUSTED_RELEASE_ADAPTERS_REQUIRED');
 return async id=>{
  if(!['MC-002','MC-003'].includes(id))throw Error('UNAPPROVED_PROJECT_REQUEST');
  const [row,plan,mainCommit,receipt,evidence]=await Promise.all([readRegistry(id),readPlan(id),readMain(),readStagedReceipt(id),readIndependentEvidence(id)]);
  return evaluateProjectRelease({row,plan,mainCommit,receipt,evidence});
 }
}
