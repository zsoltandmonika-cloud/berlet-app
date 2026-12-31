import {requiredReplyPolicy,matchesReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
// Server-only integration candidate. No production transport, credentials or provider.
// The server supplies authenticated identity and the independent mail authority.
// A client's JSON is NEVER the source of consent, policy, identity or entitlement.
import {makeRequest,checkResponse,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
import {runTrackedTask} from './stream-lifecycle.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isId=x=>typeof x==='string'&&uuid.test(x);
const no=code=>Object.freeze({ok:false,code});
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function canonical(r){
  if(!exact(r,['version','requestId','operation','instruction','language','tone','length','preview','untrusted'])||
     !exact(r.untrusted,['message','facts'])||r.version!==VERSION||!isId(r.requestId))throw Error('invalid_request');
  // Recompute facts; do not accept a client's derived fact assertions.
  const request=makeRequest({requestId:r.requestId,message:r.untrusted.message,instruction:r.instruction,
    language:r.language,tone:r.tone,length:r.length,preview:r.preview});
  if(request.operation!==r.operation)throw Error('invalid_request');
  return request;
}
export function createSmartReplyService({coordinator,authority,generateDraft,verifyRequest,billingMode='zero_credit',privacyMode='zero_data_retention'}={}){
  // No default worker; availability cannot be inferred from subscription or UI.
  const required=requiredReplyPolicy(billingMode,'server',privacyMode);
  const ready=!!required&&!!coordinator&&['inspect','redeem','confirm'].every(k=>typeof authority?.[k]==='function')&&typeof generateDraft==='function'&&(billingMode!=='existing_pool'||typeof verifyRequest==='function');
  return async function smartReply({identity,grantId,deadline,request:raw,signal}={}){
    if(!ready)return no('unavailable');
    if(!(signal instanceof AbortSignal)||signal.aborted)return no('cancelled');
    if(!identity||![identity.ownerId,identity.sessionId,grantId].every(isId)||
      !['zsolt','monika'].includes(identity.profile)||!Number.isSafeInteger(deadline)||
      deadline<=Date.now()||deadline>Date.now()+15000)return no('denied');
    let request;try{request=canonical(raw)}catch{return no('invalid_request')}
    const binding=Object.freeze({ownerId:identity.ownerId,sessionId:identity.sessionId,profile:identity.profile,
      grantId,deadline,requestId:request.requestId,operation:request.operation,version:VERSION});
    // The authority sees metadata only and must independently bind the exact
    // selected message, account, profile and session to a one-use grant.
    const valid=attestation=>attestation?.allowed===true&&Object.hasOwn(attestation,'allowed')&&
      matchesReplyPolicy(attestation.policy,required)&&Object.keys(binding).every(k=>Object.hasOwn(attestation,k)&&attestation[k]===binding[k])&&
      Date.now()<deadline&&!signal.aborted;
    const requestVerified=async()=>{try{return billingMode!=='existing_pool'||await verifyRequest(request,binding)===true}catch{return false}};
    const authorize=async()=>{try{if(!await requestVerified())return {allowed:false};const a=await authority.inspect(binding);return valid(a)?{allowed:true,policy:a.policy}:{allowed:false}}catch{return {allowed:false}}};
    const outcome=await runTrackedTask({scope:{ownerId:binding.ownerId,profile:binding.profile,requestId:binding.requestId,kind:'smart_reply'},
      coordinator,signal,authorize,billingMode,privacyMode,execute:async({activity})=>{
        let redeemed;
        // Atomic redemption must be durable across server instances. A busy
        // request never reaches redeem; no automatic retry or mail queue.
        try{redeemed=await authority.redeem(binding)}catch{return {terminal:true,value:no('denied')}}
        if(!valid(redeemed)||!Object.hasOwn(redeemed,'redeemed')||redeemed.redeemed!==true)
          return {terminal:true,value:no('denied')};
        if(!await requestVerified()||signal.aborted||Date.now()>=deadline)return {terminal:true,value:no('denied')};
        const token=activity.begin();let result;
        try{
          // No scope, identity, grant, recipient, credentials, history or
          // tools passed to the draft worker. No paid fallback.
          result=await generateDraft(request,AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,deadline-Date.now()))]));
        }catch{
          token.finish({terminal:false});return {terminal:false};
        }
        const terminal=result&&Object.hasOwn(result,'terminal')&&result.terminal===true;
        token.finish({terminal});
        if(!terminal)return {terminal:false};
        if(signal.aborted||Date.now()>=deadline)return {terminal:true,value:no('cancelled')};
        let checked;
        try{
          // Lilli runs the same deterministic rejection layer server-side;
          // the browser independently validates the exact raw wire response.
          checkResponse(result.response,request);
          checked=Object.freeze({version:VERSION,requestId:request.requestId,
            draft:result.response.draft,missingFacts:Object.freeze([...result.response.missingFacts])});
        }catch{return {terminal:true,value:no('invalid_response')}}
        try{if(!await requestVerified()||!valid(await authority.confirm(binding)))return {terminal:true,value:no('denied')}}
        catch{return {terminal:true,value:no('denied')}}
        return {terminal:true,value:Object.freeze({ok:true,response:checked})};
      }});
    return outcome.ok?outcome.value:outcome;
  };
}
