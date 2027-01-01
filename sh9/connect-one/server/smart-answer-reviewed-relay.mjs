// Existing restricted pg role only; never reads an AI credential.
import {createSelectedReplyContext} from '../../ask-lena/shared-task/selected-reply-context.mjs';
import {canonicalRelayRequest,relayBinding,relayNonce,relayTag,reviewedRelayPolicy,validRelayId} from '../../ask-lena/shared-task/reviewed-relay.mjs';
import {REVIEWED_STANDARD,REVIEWED_CONSENT} from '../reviewed-standard-privacy.mjs';
import {checkResponse} from '../mail-assisted-reply-v1.mjs';
const no=code=>Object.freeze({ok:false,code});
export function createOracleReviewedAnswer({authorizeProfile,snapshot,access,issue,sendRelay,contextKey,inertDocument}={}){
 const ready=[authorizeProfile,snapshot,access,issue,sendRelay].every(x=>typeof x==='function')&&!!contextKey&&typeof inertDocument?.createElement==='function';
 return async function answer({session,body,signal}={}){
  if(!ready)return no('unavailable');
  if(!(signal instanceof AbortSignal)||signal.aborted||!['z','m'].includes(body?.selection?.profile)||body.privacyConsent!==REVIEWED_CONSENT)return no('denied');
  const getPolicy=async identity=>await access(identity)===true?reviewedRelayPolicy(identity):{allowed:false};
  let ctx,b,request,nonce,tag;
  try{
   ctx=await createSelectedReplyContext({session,selection:body.selection,request:body.request,deadline:body.deadline,
    authorizeProfile,snapshot,getPolicy,contextKey,signal,inertDocument,privacyMode:REVIEWED_STANDARD,privacyConsent:body.privacyConsent});
   if(!ctx||signal.aborted)return no('denied');
   request=canonicalRelayRequest(ctx.request);b=relayBinding(ctx.identity,request,body.deadline);
   nonce=relayNonce();tag=await relayTag(nonce,b,request);
   if(!await ctx.verifyRequest(request,b))return no('denied');
  }catch{return no('denied')}
  let grant;
  try{grant=await issue(b,tag)}catch{return no('unavailable')}
  if(grant?.ok!==true||!validRelayId(grant.grantId)||signal.aborted||Date.now()>=b.deadline)return no('denied');
  let result;
  try{result=await sendRelay(session,{grantId:grant.grantId,nonce,deadline:b.deadline,request,profile:b.profile},signal)}catch{return no('terminal_unverified')}
  if(result?.ok!==true)return no(['busy','denied','cancelled','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'].includes(result?.code)?result.code:'unavailable');
  try{if(!await ctx.verifyRequest(request,b))return no('denied');checkResponse(result.response,request);return {ok:true,response:result.response}}catch{return no('invalid_response')}
 };
}
export async function oracleReviewedOptions({pool,service,authorizeProfile,supabaseUrl,publishableKey}){
 // Dynamic parser import is only attempted on explicit server enablement.
 const {createInertMailDocument}=await import('../../ask-lena/shared-task/html-parser/inert-mail-document.mjs');
 const contextKey=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
 const base=new URL(supabaseUrl);
 if(base.protocol!=='https:'||base.origin!==supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl))throw Error('invalid_relay');
 const access=async b=>(await pool.query('select sho_intelligence_private.reply_relay_access_v1($1::uuid,$2::uuid,$3::text) as allowed',[b.ownerId,b.sessionId,b.profile])).rows[0]?.allowed===true;
 const issue=async(b,tag)=>(await pool.query('select sho_intelligence_private.reply_relay_issue_v1($1::uuid,$2::uuid,$3::text,$4::uuid,$5::text,$6::bigint,$7::text) as grant',[b.ownerId,b.sessionId,b.profile,b.requestId,b.operation,b.deadline,tag])).rows[0]?.grant;
 const sendRelay=async(session,body,signal)=>{
  const response=await fetch(base.origin+'/functions/v1/sho-smart-answer-reviewed-relay-v1',{method:'POST',
   headers:{apikey:publishableKey,Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json'},
   body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,body.deadline-Date.now()))])});
  return response.json();
 };
 return {enabled:true,privacyMode:REVIEWED_STANDARD,relayAnswer:createOracleReviewedAnswer({authorizeProfile,snapshot:p=>service.snapshot(p),access,issue,sendRelay,contextKey,inertDocument:createInertMailDocument()})};
}
