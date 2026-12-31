// REVIEW ONLY: no approved production verifier or provider. The injected
// verifyContext must be independently authenticated, bind the exact normalized
// opened mail + account/recipient scope, and check current consent/entitlement.
// It must derive a keyed opaque tag from trusted server context, not accept a
// client-supplied digest or self-attested policy. No raw mail goes to this RPC.
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isId=x=>typeof x==='string'&&uuid.test(x);
const no=()=>Object.freeze({allowed:false});
const required=Object.freeze({draftOnly:true,permitted:true,mailConsent:true,generationEntitled:true,
 budgetAuthorized:true,maxCostFt:0,zeroIncrementalCost:true,creditUse:false,paidFallback:false,
 autoPurchase:false,autoReset:false,retries:0,tools:false,externalContext:false,retention:false,
 training:false,contentLogging:false});
const fields=['ownerId','sessionId','profile','requestId','operation','version','deadline'];
function bindingOf(b,issue){
 if(!b||!fields.every(k=>Object.hasOwn(b,k))||
  ![b.ownerId,b.sessionId,b.requestId].every(isId)||(!issue&&!isId(b.grantId))||
  (issue&&b.grantId!==undefined)||!['zsolt','monika'].includes(b.profile)||
  !['generate','refine'].includes(b.operation)||b.version!=='MAIL_ASSISTED_REPLY_V1'||
  !Number.isSafeInteger(b.deadline)||b.deadline<=Date.now()||b.deadline>Date.now()+15000)return null;
 return Object.freeze(Object.fromEntries([...fields,...(issue?[]:['grantId'])].map(k=>[k,b[k]])));
}
export function createReplyGrantAuthority({rpc,verifyContext}={}){
 async function op(kind,input){
  const b=bindingOf(input,kind==='issue');
  if(!b||typeof rpc!=='function'||typeof verifyContext!=='function')return no();
  let v;
  try{v=await verifyContext(b,kind)}catch{return no()}
  if(!v||!Object.hasOwn(v,'allowed')||v.allowed!==true||
    !Object.hasOwn(v,'contextTag')||typeof v.contextTag!=='string'||!(/^[a-f0-9]{64}$/).test(v.contextTag)||
    !v.policy||!Object.entries(required).every(([k,x])=>Object.hasOwn(v.policy,k)&&v.policy[k]===x)||
    Date.now()>=b.deadline)return no();
  let r;try{r=await rpc('sho_reply_grant_v1',{p_op:kind,p_uid:b.ownerId,p_session:b.sessionId,
   p_profile:b.profile,p_request:b.requestId,p_operation:b.operation,p_deadline:b.deadline,
   p_context:v.contextTag,p_grant:b.grantId??null})}catch{return no()}
  if(r?.ok!==true||Date.now()>=b.deadline)return no();
  if(kind==='issue'&&!isId(r.grantId))return no();
  return Object.freeze({...b,...(kind==='issue'?{grantId:r.grantId}:{}),allowed:true,policy:required,
   ...(kind==='redeem'?{redeemed:true}:{})});
 }
 return Object.freeze({issue:b=>op('issue',b),inspect:b=>op('inspect',b),redeem:b=>op('redeem',b),confirm:b=>op('confirm',b)});
}
