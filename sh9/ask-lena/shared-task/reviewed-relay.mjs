// Narrow Oracle -> Edge relay: never return provider credentials to Oracle.
// A one-time random secret binds the exact canonical request to the existing
// grant table. Only its keyed tag and request metadata are stored.
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
import {REVIEWED_STANDARD,reviewedStandardPayload} from '../../connect-one/reviewed-standard-privacy.mjs';
import {requiredReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {createReplyGrantAuthority} from './reply-grant-authority.mjs';
import {createSmartReplyService} from './smart-reply-service.mjs';
import {createSharedTaskCoordinator} from './controller.mjs';
import {createExistingPoolDraftWorker} from './existing-pool-draft-worker.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const validRelayId=x=>typeof x==='string'&&uuid.test(x);
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const no=code=>Object.freeze({ok:false,code});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function canonicalRelayRequest(r){
 if(!exact(r,['version','requestId','operation','instruction','language','tone','length','preview','untrusted'])||
  !exact(r.untrusted,['message','facts'])||r.version!==VERSION||!validRelayId(r.requestId))throw Error('invalid_request');
 const q=makeRequest({requestId:r.requestId,message:r.untrusted.message,instruction:r.instruction,language:r.language,tone:r.tone,length:r.length,preview:r.preview});
 if(q.operation!==r.operation||!reviewedStandardPayload(q))throw Error('invalid_request');
 return q;
}
export function reviewedRelayPolicy(identity){
 return {allowed:true,policy:requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD),reviewedStandardAllowed:true,
  providerPrivacy:{verified:true,mode:'standard',store:false,maxAbuseMonitoringDays:30,endpoint:'/v1/responses',model:'gpt-6-luna',ownerId:identity.ownerId}};
}
export function relayBinding(identity,request,deadline){
 if(!validRelayId(identity?.ownerId)||!validRelayId(identity?.sessionId)||!['zsolt','monika'].includes(identity.profile)||
  !Number.isSafeInteger(deadline)||deadline<=Date.now()||deadline>Date.now()+15000)throw Error('denied');
 return Object.freeze({ownerId:identity.ownerId,sessionId:identity.sessionId,profile:identity.profile,
  requestId:request.requestId,operation:request.operation,version:VERSION,deadline});
}
export function relayNonce(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')}
export async function relayTag(nonce,b,request){
 if(!hex(nonce))throw Error('invalid_nonce');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(nonce.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(JSON.stringify(['SHO_REVIEWED_RELAY_V1',
  b.ownerId,b.sessionId,b.profile,b.requestId,b.operation,b.version,b.deadline,request])));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
export function createReviewedRelayService({rpc,verifyIdentity,fetcher}={}){
 return async function run({body,signal}={}){
  if(typeof rpc!=='function'||typeof verifyIdentity!=='function'||typeof fetcher!=='function'||!(signal instanceof AbortSignal)||signal.aborted)return no('unavailable');
  if(!(exact(body,['grantId','nonce','deadline','request'])||exact(body,['grantId','nonce','deadline','request','profile']))||!validRelayId(body.grantId)||!hex(body.nonce)||!['zsolt','monika'].includes(Object.hasOwn(body,'profile')?body.profile:'zsolt'))return no('invalid_request');
  let identity,request,b,tag;
  try{identity=await verifyIdentity();if(identity?.profile!==(Object.hasOwn(body,'profile')?body.profile:'zsolt'))return no('denied');request=canonicalRelayRequest(body.request);b=relayBinding(identity,request,body.deadline);tag=await relayTag(body.nonce,b,request)}catch{return no('denied')}
  const bound=AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,b.deadline-Date.now()))]);
  const check=async()=>{
   try{if(bound.aborted||Date.now()>=b.deadline)return false;
    const a=await verifyIdentity();if(a?.ownerId!==b.ownerId||a?.sessionId!==b.sessionId||a?.profile!==b.profile)return false;
    const r=await rpc('sho_reply_relay_access_v1',{p_uid:b.ownerId,p_session:b.sessionId,p_profile:b.profile});
    return r?.ok===true&&!bound.aborted;
   }catch{return false}
  };
  if(!await check())return no('denied');
  const same=x=>!!x&&Object.keys(b).every(k=>Object.hasOwn(x,k)&&x[k]===b[k])&&x.grantId===body.grantId;
  const policy=requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD);
  const verifyContext=async x=>(x===undefined||same(x))&&await check()?{allowed:true,policy,contextTag:tag}:{allowed:false};
  const verifyRequest=async(r,x)=>{try{return same(x)&&equal(canonicalRelayRequest(r),request)&&await check()}catch{return false}};
  const authority=createReplyGrantAuthority({rpc,verifyContext,billingMode:'existing_pool',privacyMode:REVIEWED_STANDARD});
  const service=createSmartReplyService({coordinator:createSharedTaskCoordinator(rpc),authority,verifyRequest,
   generateDraft:createExistingPoolDraftWorker({identity,rpc,verifyContext,fetcher,privacyMode:REVIEWED_STANDARD}),
   billingMode:'existing_pool',privacyMode:REVIEWED_STANDARD});
  return service({identity,grantId:body.grantId,deadline:b.deadline,request,signal:bound});
 };
}
