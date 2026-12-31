// Trusted server adapter. Never accept identity from a browser payload.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isId=x=>typeof x==='string'&&uuid.test(x);
export function createReplyGestureClaim({rpc}={}){
 return async function claim(b){
  if(typeof rpc!=='function'||!b||![b.ownerId,b.sessionId,b.requestId].every(isId)||
    !['zsolt','monika'].includes(b.profile)||!Number.isSafeInteger(b.deadline)||
    b.deadline<=Date.now()||b.deadline>Date.now()+15000)return false;
  try{
   const r=await rpc('sho_reply_gesture_claim_v1',{p_uid:b.ownerId,p_session:b.sessionId,p_profile:b.profile,p_request:b.requestId,p_deadline:b.deadline});
   return r?.ok===true&&Object.hasOwn(r,'ok')&&Date.now()<b.deadline;
  }catch{return false}
 };
}
