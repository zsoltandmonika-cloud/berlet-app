// Server-only child capability. Never expose fence in browser JSON or logs.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function claimImageChild({rpc,ownerId,profile,fence}={}){
 if(typeof rpc!=='function'||typeof ownerId!=='string'||typeof fence!=='string'||!uuid.test(ownerId)||!uuid.test(fence)||!['zsolt','monika'].includes(profile))return false;
 try{return (await rpc('sho_shared_image_child_v1',{p_uid:ownerId,p_profile:profile,p_fence:fence}))?.ok===true}catch{return false}
}
export async function trackedBranch(activity,fn,known){
 const token=activity.begin();let terminal=false;
 try{const result=await fn();terminal=known(result)===true;return result}finally{token.finish({terminal})}
}
export function providerTerminal(out){
 const u=out?.usage;
 return ['completed','incomplete','failed','cancelled'].includes(out?.status)&&!!u&&
  Number.isSafeInteger(u.input_tokens)&&u.input_tokens>=0&&Number.isSafeInteger(u.output_tokens)&&u.output_tokens>=0&&
  Number.isSafeInteger(u.input_tokens_details?.cached_tokens??0)&&(u.input_tokens_details?.cached_tokens??0)>=0&&(u.input_tokens_details?.cached_tokens??0)<=u.input_tokens;
}
