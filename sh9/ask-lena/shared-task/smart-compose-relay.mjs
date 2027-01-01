import {canonicalComposeRequest,checkComposeResponse,COMPOSE_VERSION} from '../../connect-one/mail-smart-compose.mjs';
import {REVIEWED_STANDARD} from '../../connect-one/reviewed-standard-privacy.mjs';
import {requiredReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {createReplyGrantAuthority} from './reply-grant-authority.mjs';
import {createSharedTaskCoordinator} from './controller.mjs';
import {runTrackedTask} from './stream-lifecycle.mjs';
import {createSmartComposeWorker} from './smart-compose-worker.mjs';
import {validRelayId,relayNonce} from './reviewed-relay.mjs';
export {validRelayId,relayNonce};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const no=code=>Object.freeze({ok:false,code});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// The existing durable grant and global slot accept the legacy mail-drafting
// metadata version/kind. The actual request is strictly COMPOSE_VERSION and
// the keyed context has its own domain, so a reply grant cannot authorize it.
export function composeRelayBinding(identity,request,deadline){
 if(!validRelayId(identity?.ownerId)||!validRelayId(identity?.sessionId)||!['zsolt','monika'].includes(identity.profile)||
 request?.version!==COMPOSE_VERSION||!validRelayId(request.requestId)||!Number.isSafeInteger(deadline)||deadline<=Date.now()||deadline>Date.now()+15000)throw Error('denied');
 return Object.freeze({ownerId:identity.ownerId,sessionId:identity.sessionId,profile:identity.profile,requestId:request.requestId,operation:request.operation,version:'MAIL_ASSISTED_REPLY_V1',deadline});
}
export async function composeRelayTag(nonce,b,request){
 if(!hex(nonce))throw Error('invalid_nonce');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(nonce.match(/../g),x=>parseInt(x,16)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(JSON.stringify(['SHO_SMART_COMPOSE_RELAY_V1',b.ownerId,b.sessionId,b.profile,b.requestId,b.operation,b.deadline,canonicalComposeRequest(request)])));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
}
export function createSmartComposeRelayService({rpc,verifyIdentity,fetcher,workerFactory=createSmartComposeWorker}={}){
 return async function run({body,signal}={}){
  if(typeof rpc!=='function'||typeof verifyIdentity!=='function'||typeof fetcher!=='function'||!(signal instanceof AbortSignal)||signal.aborted)return no('unavailable');
  if(!exact(body,['grantId','nonce','deadline','request','profile'])||!validRelayId(body.grantId)||!hex(body.nonce)||!['zsolt','monika'].includes(body.profile))return no('invalid_request');
  let identity,request,b,tag;
  try{identity=await verifyIdentity();if(identity?.profile!==body.profile)return no('denied');request=canonicalComposeRequest(body.request);b=composeRelayBinding(identity,request,body.deadline);tag=await composeRelayTag(body.nonce,b,request)}catch{return no('denied')}
  const bound=AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,b.deadline-Date.now()))]);
  const check=async()=>{try{
   if(bound.aborted||Date.now()>=b.deadline)return false;
   const a=await verifyIdentity();if(a?.ownerId!==b.ownerId||a?.sessionId!==b.sessionId||a?.profile!==b.profile)return false;
   const r=await rpc('sho_compose_relay_access_v1',{p_uid:b.ownerId,p_session:b.sessionId,p_profile:b.profile});return r?.ok===true&&!bound.aborted;
  }catch{return false}};
  if(!await check())return no('denied');
  const binding=Object.freeze({...b,grantId:body.grantId}),same=x=>!!x&&Object.keys(binding).every(k=>Object.hasOwn(x,k)&&x[k]===binding[k]);
  const policy=requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD);
  const verifyContext=async x=>(x===undefined||same(x))&&await check()?{allowed:true,policy,contextTag:tag}:{allowed:false};
  const authority=createReplyGrantAuthority({rpc,verifyContext,billingMode:'existing_pool',privacyMode:REVIEWED_STANDARD});
  const valid=a=>a?.allowed===true&&same(a)&&!bound.aborted&&Date.now()<b.deadline;
  const authorize=async()=>valid(await authority.inspect(binding))?{allowed:true,policy}:{allowed:false};
  const worker=workerFactory({identity,rpc,verifyContext,fetcher});
  const outcome=await runTrackedTask({scope:{ownerId:b.ownerId,profile:b.profile,requestId:b.requestId,kind:'smart_reply'},
   coordinator:createSharedTaskCoordinator(rpc),signal:bound,authorize,billingMode:'existing_pool',privacyMode:REVIEWED_STANDARD,
   execute:async({activity})=>{
    const redeemed=await authority.redeem(binding);
    if(!valid(redeemed)||redeemed.redeemed!==true||!await check())return {terminal:true,value:no('denied')};
    const token=activity.begin();let r;
    try{r=await worker(request,bound)}catch{token.finish({terminal:false});return {terminal:false}}
    const terminal=r?.terminal===true;token.finish({terminal});if(!terminal)return {terminal:false};
    if(bound.aborted)return {terminal:true,value:no('cancelled')};
    try{checkComposeResponse(r.response,request)}catch{return {terminal:true,value:no('invalid_response')}}
    if(!valid(await authority.confirm(binding)))return {terminal:true,value:no('denied')};
    return {terminal:true,value:{ok:true,response:r.response}};
   }});
  return outcome.ok?outcome.value:outcome;
 };
}
