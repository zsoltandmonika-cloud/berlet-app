// M4: pure scope policy, not an authentication or execution service.
// Only trusted server code may load approval, cost and provider evidence.
// Persist approved canonical scope and its audit metadata atomically; never accept
// replacement scope or approval objects from an untrusted client.
import {createAccessRequest,effectiveAccess} from './access-policy.mjs';
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
function requiredText(x,max=8000){if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('INVALID_SCOPE_TEXT');return x.trim()}
function optionalText(x){if(typeof x!=='string'||x.length>8000)throw Error('INVALID_SCOPE_TEXT');return x.trim()}
const safeActions=new Set(['read','write']);
function freeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x)}return x}
export function normalizeScope(draft){
 if(!draft||!id(draft.missionId)||!id(draft.projectId)||draft.extraBudgetHuf!==0||!['chatgpt','codex','hybrid'].includes(draft.engine)||!Number.isSafeInteger(draft.revision)||draft.revision<1)throw Error('INVALID_SCOPE');
 if(!Array.isArray(draft.milestones)||draft.milestones.length<1||draft.milestones.length>24||!Array.isArray(draft.resources)||draft.resources.length>40)throw Error('INVALID_SCOPE');
 const milestones=draft.milestones.map(m=>{if(!id(m.id))throw Error('INVALID_MILESTONE');return {id:m.id,name:requiredText(m.name,160),expectedOutcome:requiredText(m.expectedOutcome)}});
 if(new Set(milestones.map(m=>m.id)).size!==milestones.length)throw Error('DUPLICATE_MILESTONE');
 const resources=draft.resources.map(r=>{
  if(r.projectId!==draft.projectId||typeof r.read!=='boolean'||typeof r.write!=='boolean')throw Error('INVALID_RESOURCE');
  return {...createAccessRequest({projectId:r.projectId,provider:r.provider,resourceId:r.resourceId,read:r.read,write:r.write})};
 });
 if(new Set(resources.map(r=>JSON.stringify([r.provider,r.resourceId]))).size!==resources.length)throw Error('DUPLICATE_RESOURCE');
 return freeze({missionId:draft.missionId,projectId:draft.projectId,revision:draft.revision,name:requiredText(draft.name,160),objective:requiredText(draft.objective),inScope:requiredText(draft.inScope),outOfScope:optionalText(draft.outOfScope),acceptanceCriteria:requiredText(draft.acceptanceCriteria),instructions:optionalText(draft.instructions),engine:draft.engine,extraBudgetHuf:0,milestones,resources});
}
export function canonicalScope(draft){return JSON.stringify(normalizeScope(draft))}
export function lockScope(draft,approval){
 const scope=normalizeScope(draft),canonical=JSON.stringify(scope);
 if(!approval||approval.verified!==true||approval.decision!=='approve'||!id(approval.approvalId)||!id(approval.approvedBy)||!Number.isSafeInteger(approval.approvedAt)||approval.approvedAt<0||approval.canonical!==canonical)throw Error('APPROVAL_REQUIRED');
 return freeze({scope,canonical,approvalId:approval.approvalId,approvedBy:approval.approvedBy,approvedAt:approval.approvedAt});
}
// Unknown cost, unknown scope membership or unsupported operation fails closed.
// Exact resource permission is necessary, but not sufficient: semantic task review
// and actual provider authorization must be verified by trusted server code.
export function authorizeOperation(locked,operation,evidence,now){
 const deny=reason=>({allowed:false,reason});
 try{if(!locked||canonicalScope(locked.scope)!==locked.canonical||!id(locked.approvalId)||!id(locked.approvedBy)||!Number.isSafeInteger(locked.approvedAt)||!Number.isSafeInteger(now)||now<locked.approvedAt)return deny('SCOPE_UNVERIFIED')}catch{return deny('SCOPE_UNVERIFIED')}
 if(!operation||operation.missionId!==locked.scope.missionId||operation.projectId!==locked.scope.projectId||operation.revision!==locked.scope.revision)return deny('OUT_OF_SCOPE');
 if(!safeActions.has(operation.action)||operation.destructive!==false||operation.permissionChange!==false)return deny('REVIEW_REQUIRED');
 if(!locked.scope.milestones.some(m=>m.id===operation.milestoneId))return deny('OUT_OF_SCOPE');
 const resource=locked.scope.resources.find(r=>r.provider===operation.provider&&r.resourceId===operation.resourceId);
 if(!resource||resource[operation.action]!==true)return deny('OUT_OF_SCOPE');
 if(evidence?.scopeCanonical!==locked.canonical||evidence?.operationId!==operation.id||!id(operation.id)||evidence?.withinApprovedTask!==true)return deny('TASK_REVIEW_REQUIRED');
 if(evidence?.costVerified!==true||evidence?.incrementalCostHuf!==0||evidence?.spentHuf!==0)return deny('BUDGET_BLOCKED');
 const actual=effectiveAccess(resource,evidence?.grant,now);
 if(actual[operation.action]!==true)return deny('ACCESS_DENIED');
 return {allowed:true,reason:'AUTHORIZED'};
}
export function parkChange(locked,{id:changeId,description,requestedAt}={}){
 if(!locked||canonicalScope(locked.scope)!==locked.canonical||!id(changeId)||!Number.isSafeInteger(requestedAt)||requestedAt<locked.approvedAt)throw Error('INVALID_CHANGE');
 return freeze({id:changeId,missionId:locked.scope.missionId,baseRevision:locked.scope.revision,description:requiredText(description),requestedAt,status:'parked',applied:false});
}
