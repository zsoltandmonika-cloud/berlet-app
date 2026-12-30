// Isolated fixed-text audition, disabled unless explicitly enabled server-side.
import WS from 'npm:ws@8.18.3';
import {createAuditionHandler} from './audition-handler.mjs';
const base=Deno.env.get('SUPABASE_URL')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
const dbHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
const request=(url:string,options:RequestInit={},timeout=8000)=>fetch(url,{...options,signal:AbortSignal.timeout(timeout),redirect:'error',cache:'no-store'});
const handler=createAuditionHandler({
 enabled:Deno.env.get('SHO_LENA_NARRATION_V4_ENABLED')==='true',
 voiceId:Deno.env.get('SHO_LENA_SIGNATURE_VOICE_ID')||'',
 async authorize(auth:string){
  if(!base||!anon||!service)throw Error('configuration_unavailable');
  const who=await request(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon}});
  if(!who.ok)return null;
  const owner=(await who.json()).id;
  if(typeof owner!=='string'||!owner)return null;
  const r=await request(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_uid:owner,p_profile:'zsolt',p_op:'ask',p_value:null})});
  if(!r.ok)throw Error('profile_check_unavailable');
  const row=await r.json();if(!row||row.denied||typeof row.credential!=='string'||!row.credential)return null;
  return {owner,credential:row.credential};
 },
 async checkLedger(auth:string){
  const r=await request(base+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'})},25000);
  if(!r.ok)return null;
  const x=await r.json(),t=Date.parse(x?.checkedAt||''),now=Date.now();
  return x?.creditStatus==='ESTIMATED'&&Number.isSafeInteger(x?.estimatedRemainingNano)&&x.estimatedRemainingNano>=350000000&&Number.isFinite(t)&&t>=now-600000&&t<=now+30000?x:null;
 },
 async claim({identity,requestId,ledger,maxSeconds,reservedNano}){
  if(!ledger||maxSeconds!==60||reservedNano!==100000000)return 'credit_gate_failed';
  const r=await request(base+'/rest/v1/rpc/sho_voice_narration_claim_v4',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_request:requestId,p_owner:identity.owner,p_profile:'z',p_remaining_nano:ledger.estimatedRemainingNano,p_checked_at:ledger.checkedAt,p_max_seconds:maxSeconds})});
  return r.ok?await r.json():'claim_failed';
 },
 async settle({identity,requestId,status,usageSeconds}){
  const r=await request(base+'/rest/v1/sho_voice_readback_claim_v2?request_id=eq.'+encodeURIComponent(requestId)+'&owner_id=eq.'+encodeURIComponent(identity.owner)+'&profile=eq.z&reserved_nano=eq.100000000&status=eq.generating',{method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify({status,completed_at:new Date().toISOString(),usage_seconds:usageSeconds})});
  if(!r.ok)return false;
  const rows=await r.json();return Array.isArray(rows)&&rows.length===1;
 },
 connect(url:string,credential:string){
  const ws=new WS(url,{headers:{Authorization:'Bearer '+credential},handshakeTimeout:8000,perMessageDeflate:false,maxPayload:2000000,followRedirects:false});
  ws.on('unexpected-response',(q,s)=>{s.destroy();q.destroy();ws.terminate()});
  return ws;
 }
});
Deno.serve(req=>handler(req).catch(()=>Response.json({error:'narration_unavailable'},{status:503,headers:{'Access-Control-Allow-Origin':'https://zsoltandmonika-cloud.github.io','Cache-Control':'private, no-store','Vary':'Origin'}})));
