import {COMPOSE_CONSENT,canonicalComposeRequest,checkComposeResponse} from '../mail-smart-compose.mjs';
import {validRelayId,relayNonce,composeRelayBinding,composeRelayTag} from '../../ask-lena/shared-task/smart-compose-relay.mjs';
const no=code=>Object.freeze({ok:false,code});
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function createOracleSmartCompose({authorizeProfile,snapshot,access,issue,sendRelay}={}){
 const ready=[authorizeProfile,snapshot,access,issue,sendRelay].every(x=>typeof x==='function');
 return async function answer({session,body,signal}={}){
  if(!ready||!(signal instanceof AbortSignal)||signal.aborted)return no('unavailable');
  if(!exact(body,['selection','request','deadline','privacyConsent'])||body.privacyConsent!==COMPOSE_CONSENT||
    !exact(body.selection,['profile','provider','connectionId'])||!['z','m'].includes(body.selection.profile)||
    !['gmail','outlook','m365'].includes(body.selection.provider)||!validRelayId(body.selection.connectionId)||
    !Number.isSafeInteger(body.deadline)||body.deadline<=Date.now()||body.deadline>Date.now()+15000)return no('invalid_request');
  const scope=Object.freeze({...body.selection}),profile=scope.profile==='z'?'zsolt':'monika',request=(()=>{try{return canonicalComposeRequest(body.request)}catch{return null}})();
  if(!request)return no('invalid_request');
  const bounded=AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,body.deadline-Date.now()))]);
  const alive=()=>!bounded.aborted&&Date.now()<body.deadline;
  let identity,b,nonce,tag,sender;
  async function check(readAccount){
   if(!alive())return false;
   try{
    const a=await authorizeProfile(session,scope.profile);
    if(a?.id!==identity.ownerId||a?.sessionId!==identity.sessionId||!alive()||await access(identity)!==true)return false;
    if(readAccount){
     const x=await snapshot({session,...scope,kind:'mail-identity',signal:bounded});
     if(x?.kind!=='mail-identity'||x.profile!==scope.profile||x.accountKey!==JSON.stringify([scope.profile,scope.provider,scope.connectionId])||
      x.capabilities?.send!==true||typeof x.address!=='string'||!x.address.trim()||(sender!==undefined&&x.address!==sender))return false;
     sender=x.address;
    }
    return alive();
   }catch{return false}
  }
  try{
   const a=await authorizeProfile(session,scope.profile);
   identity=Object.freeze({ownerId:a?.id,sessionId:a?.sessionId,profile});
   b=composeRelayBinding(identity,request,body.deadline);
   if(!await check(true))return no('denied');
   nonce=relayNonce();tag=await composeRelayTag(nonce,b,request);
   if(!await check(false))return no('denied');
  }catch{return no('denied')}
  let grant;
  try{grant=await issue(b,tag)}catch{return no('unavailable')}
  if(grant?.ok!==true||!validRelayId(grant.grantId)||!alive())return no('denied');
  let r;
  try{r=await sendRelay(session,{grantId:grant.grantId,nonce,deadline:b.deadline,request,profile},bounded)}catch{return no('terminal_unverified')}
  if(r?.ok!==true)return no(['busy','denied','cancelled','invalid_request','invalid_response','terminal_unverified','coordinator_unknown'].includes(r?.code)?r.code:'unavailable');
  try{if(!await check(true))return no('denied');checkComposeResponse(r.response,request);return {ok:true,response:r.response}}catch{return no('invalid_response')}
 };
}
export function oracleSmartComposeOptions({pool,service,authorizeProfile,supabaseUrl,publishableKey}){
 const base=new URL(supabaseUrl);
 if(base.protocol!=='https:'||base.origin!==supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl))throw Error('invalid_relay');
 const access=async b=>(await pool.query('select sho_intelligence_private.compose_relay_access_v1($1::uuid,$2::uuid,$3::text) as allowed',[b.ownerId,b.sessionId,b.profile])).rows[0]?.allowed===true;
 const issue=async(b,tag)=>(await pool.query('select sho_intelligence_private.compose_relay_issue_v1($1::uuid,$2::uuid,$3::text,$4::uuid,$5::text,$6::bigint,$7::text) as grant',[b.ownerId,b.sessionId,b.profile,b.requestId,b.operation,b.deadline,tag])).rows[0]?.grant;
 const sendRelay=async(session,body,signal)=>{
  const response=await fetch(base.origin+'/functions/v1/sho-smart-compose-reviewed-relay-v1',{method:'POST',
   headers:{apikey:publishableKey,Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json'},
   body:JSON.stringify(body),cache:'no-store',redirect:'error',signal});
  return response.json();
 };
 return createOracleSmartCompose({authorizeProfile,snapshot:args=>service.snapshot(args),access,issue,sendRelay});
}
