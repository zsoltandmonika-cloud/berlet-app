// M2: pure permission policy. Only a trusted backend may supply actual grant evidence.
// No provider calls, credentials, or persistence. Resource IDs are opaque and exact-match.
export const providers=Object.freeze(['github','chatgpt','codex','dropbox','supabase','vercel']);
const validId=value=>typeof value==='string'&&value.length>0&&value.length<=240&&value.trim()===value&&!/[\x00-\x1f\x7f*]/.test(value);
export function createAccessRequest({projectId,provider,resourceId,read=true,write=true}={}){
 if(!validId(projectId)||!providers.includes(provider)||!validId(resourceId)||typeof read!=='boolean'||typeof write!=='boolean'||(!read&&!write))throw new Error('INVALID_REQUEST');
 return Object.freeze({projectId,provider,resourceId,read,write});
}
export function effectiveAccess(request,grant,now){
 const denied={read:false,write:false};
 if(!request||!grant||!Number.isFinite(now))return denied;
 try{createAccessRequest(request)}catch{return denied}
 if(grant.verified!==true||grant.revoked!==false||grant.projectId!==request.projectId||grant.provider!==request.provider||grant.resourceId!==request.resourceId)return denied;
 if(!Number.isFinite(grant.issuedAt)||!Number.isFinite(grant.expiresAt)||grant.issuedAt>now||grant.expiresAt<=now||grant.expiresAt<=grant.issuedAt)return denied;
 return {read:request.read===true&&grant.read===true,write:request.write===true&&grant.write===true};
}
export function revokeRequest(requests,projectId,provider,resourceId){
 return requests.filter(r=>!(r.projectId===projectId&&r.provider===provider&&r.resourceId===resourceId));
}
