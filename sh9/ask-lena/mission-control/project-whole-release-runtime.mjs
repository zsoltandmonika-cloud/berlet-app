// Production composition: stage once, verify independently, then release.
// Staged receipt and rollback stay readable after main advances. Fresh
// pre-merge evidence is separate from immutable deployment inputs.
import {join} from 'node:path';
import {createWholeProjectTransaction} from './project-whole-release-transaction.mjs';
import {createOracleGitRelease} from './project-whole-release-git.mjs';
import {createPagesReleaseObserver} from './project-whole-release-pages.mjs';
import {createWholeStageStore} from './project-whole-release-stage-store.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)};
export function composeStagedWholeRelease({directory,repo,readRegistry,readVerifiedPlan,readMain,readFinalCandidate,readIndependentEvidence,createGit,createObserver}){
 guard([readRegistry,readVerifiedPlan,readMain,readFinalCandidate,readIndependentEvidence,createGit,createObserver].every(f=>typeof f==='function'),'TRUSTED_RELEASE_INPUTS_REQUIRED');
 const stage=createWholeStageStore({directory:join(directory,'staging'),repo,readRegistry,readVerifiedPlan,readMain,readFinalCandidate});
 const staged=id=>{const s=stage.get(id);guard(s,'WHOLE_PROJECT_STAGE_REQUIRED');return s};
 const readReceipt=async id=>staged(id).receipt,readRollbackCommit=async id=>staged(id).rollbackCommit;
 const git=createGit({readReceipt,readRollbackCommit});
 async function readInputs(id){
  const s=staged(id),row=await readRegistry(id),record=await readVerifiedPlan(id),plan=record.plan,mainCommit=await readMain();
  guard(s.registryDigest===row.scope_sha256&&s.registryDigest===plan.registryDigest&&s.receipt.base===plan.targetBaseCommit&&s.receipt.executionDigest===plan.executionDigest,'STAGED_RELEASE_BINDING_CHANGED');
  const current=await readFinalCandidate(id);
  guard(current?.candidateSha256===s.finalCandidateSha256&&current.phase==='M4'&&current.status==='candidate-ready'&&current.requestId===id&&current.registryDigest===s.registryDigest&&current.executionDigest===s.receipt.executionDigest&&current.baseCommit===s.receipt.base&&current.productionWrites===false&&current.releaseAuthorized===false,'FINAL_CANDIDATE_CHANGED');
  const evidence=await readIndependentEvidence({requestId:id,receipt:s.receipt,rollbackCommit:s.rollbackCommit,finalCandidateSha256:s.finalCandidateSha256});
  guard(evidence?.rollback?.commit===s.rollbackCommit,'ROLLBACK_RECEIPT_MISMATCH');
  return {row,plan,mainCommit,receipt:s.receipt,evidence};
 }
 const tx=createWholeProjectTransaction({directory:join(directory,'transactions'),readInputs,readMain:git.readMain,mergeExact:git.mergeExact,restoreExact:git.restoreExact,observeDeployment:createObserver({readReceipt})});
 return {stage:stage.stage,staged:stage.get,readInputs,get:tx.get,start:tx.start,poll:tx.poll};
}
export function createOracleWholeRelease({stateRoot,repo,readRegistry,readVerifiedPlan,readMain,readFinalCandidate,readIndependentEvidence}){
 return composeStagedWholeRelease({directory:join(stateRoot,'sho-mc-whole-release-v2'),repo,readRegistry,readVerifiedPlan,readMain,readFinalCandidate,readIndependentEvidence,
  createGit:bindings=>createOracleGitRelease({repo,...bindings}),createObserver:createPagesReleaseObserver});
}
