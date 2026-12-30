// Central voice input. Disabled by default; no new balance or credential store.
import WS from 'npm:ws@8.18.3';
import {models,limits,validateStatusRequest} from '../_shared/sho-voice-foundation-v1.mjs';
import {transcribePcmTurn,TRANSCRIPTION_URL} from '../_shared/sho-voice-input-transport-v1.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info, x-sho-profile, x-sho-request-id, x-sho-audio-consent','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
const request=(url:string,options:RequestInit={},timeout=8000)=>fetch(url,{...options,signal:AbortSignal.timeout(timeout),redirect:'error',cache:'no-store'});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maxBytes=limits.sampleRate*2*limits.maxAudioSeconds;
function enabled(profile:string){
 return Deno.env.get('SHO_VOICE_INPUT_ENABLED')==='true'&&
  (Deno.env.get('SHO_VOICE_INPUT_PROFILES')||'z').split(',').map(x=>x.trim()).includes(profile);
}
async function boundedBody(req:Request,max:number){
 if(!req.body)throw Error('invalid_body');
 const declared=req.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>max))throw Error('body_limit');
 const reader=req.body.getReader(),out=new Uint8Array(max);
 let n=0;try{
  while(true){if(req.signal.aborted)throw Error('voice_cancelled');const part=await reader.read();if(part.done)break;if(n+part.value.byteLength>max)throw Error('body_limit');out.set(part.value,n);n+=part.value.byteLength}
  return out.subarray(0,n);
 }catch(e){try{await reader.cancel()}catch{}throw e}finally{reader.releaseLock()}
}
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'forbidden'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'authentication_required'},401);
 const mime=(req.headers.get('content-type')||'').split(';')[0].trim();
 const audio=mime==='application/octet-stream';
 let profile:string,requestId='';
 if(audio){
  profile=req.headers.get('x-sho-profile')||'';
  requestId=req.headers.get('x-sho-request-id')||'';
  if(!['z','m'].includes(profile)||!uuid.test(requestId)||req.headers.get('x-sho-audio-consent')!=='1')return json({error:'invalid_request'},400);
  if(!enabled(profile))return json({error:'voice_input_disabled'},409);
 }else{
  if(mime!=='application/json')return json({error:'invalid_request'},400);
  try{profile=validateStatusRequest(JSON.parse(new TextDecoder().decode(await boundedBody(req,128)))).profile}catch{return json({error:'invalid_request'},400)}
 }
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!service||!anon)return json({error:'configuration_unavailable'},503);
 const who=await request(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon}},6000);
 if(!who.ok)return json({error:'authentication_required'},401);
 const owner=(await who.json()).id;
 if(typeof owner!=='string'||!owner)return json({error:'authentication_required'},401);
 const dbHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const r=await request(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_uid:owner,p_profile:profile==='m'?'monika':'zsolt',p_op:'ask',p_value:null})},6000);
 if(!r.ok)return json({error:'profile_check_unavailable'},503);
 const row=await r.json();
 if(!row||row.denied)return json({error:'profile_forbidden'},403);
 if(typeof row.credential!=='string'||!row.credential)return json({error:'project_key_unavailable'},409);
 if(!audio){
  const results=await Promise.all(Object.entries(models).map(async([purpose,model])=>{
   try{
    const a=await request('https://api.openai.com/v1/models/'+encodeURIComponent(model),{headers:{Authorization:'Bearer '+row.credential}},10000);
    const available=a.ok&&(await a.json()).id===model;
    if(!a.ok)await a.body?.cancel();
    return {purpose,model,available,httpStatus:a.status};
   }catch{return {purpose,model,available:false,httpStatus:null}}
  }));
  return json({service:'sho-unified-voice-v1',paidEnabled:enabled(profile),inputEnabled:enabled(profile),models:results,checkedAt:new Date().toISOString(),inferenceCalls:0,audioTested:false});
 }
 let pcm:Uint8Array;
 try{pcm=await boundedBody(req,maxBytes);if(pcm.byteLength<limits.minAudioBytes||pcm.byteLength%2)throw Error()}catch{return json({error:'invalid_pcm'},400)}
 try{
  const result=await transcribePcmTurn({pcm,signal:req.signal,timeoutMs:45000,
   claim:async()=>{
    // Reuse the exact existing serialized voice claim, not a second balance.
    const ledger=await request(base+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'})},25000);
    const balance=ledger.ok?await ledger.json():null;
    const fresh=Date.parse(balance?.checkedAt||'');
    if(balance?.creditStatus!=='ESTIMATED'||!Number.isSafeInteger(balance.estimatedRemainingNano)||balance.estimatedRemainingNano<250000000||!Number.isFinite(fresh)||Math.abs(Date.now()-fresh)>600000||req.signal.aborted||!enabled(profile))return {allowed:false};
    const claim=await request(base+'/rest/v1/rpc/sho_voice_readback_claim_v2',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_request:requestId,p_owner:owner,p_profile:profile,p_remaining_nano:balance.estimatedRemainingNano,p_checked_at:balance.checkedAt})});
    if(!claim.ok||await claim.json()!=='claimed')return {allowed:false};
    return {allowed:true,finalize:async({outcome}:{outcome:string})=>{
     const filter='?request_id=eq.'+encodeURIComponent(requestId)+'&owner_id=eq.'+encodeURIComponent(owner)+'&profile=eq.'+profile+'&status=eq.generating';
     // No provider-reported seconds available here. Do not mix locally
     // measured input duration with readback provider-usage telemetry.
     const done=await request(base+'/rest/v1/sho_voice_readback_claim_v2'+filter,{method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify({status:outcome==='completed'?'completed':'failed',completed_at:new Date().toISOString(),usage_seconds:null})});
     if(!done.ok)throw Error('claim_update_failed');const records=await done.json();if(!Array.isArray(records)||records.length!==1)throw Error('claim_update_failed');
    }};
   },
   connect:(url:string)=>{
    if(url!==TRANSCRIPTION_URL)throw Error('unexpected_endpoint');
    const ws=new WS(url,{headers:{Authorization:'Bearer '+row.credential},handshakeTimeout:8000,perMessageDeflate:false,maxPayload:131072,followRedirects:false});
    ws.on('unexpected-response',(q,s)=>{s.destroy();q.destroy();ws.terminate()});
    return ws;
   }
  });
  return json({requestId,text:result.text,recordedSeconds:result.seconds,sessionClosed:true,automaticRetry:false});
 }catch(e){
  const safe=new Set(['voice_credit_denied','voice_cancelled','voice_timeout','voice_connection_failed','voice_connection_closed','voice_provider_protocol_failed','voice_close_unconfirmed','voice_session_setup_failed','claim_update_failed']);
  const code=e instanceof Error&&safe.has(e.message)?e.message:'voice_input_unavailable';
  return json({error:code,requestId,automaticRetry:false},code==='voice_credit_denied'?409:503);
 }finally{pcm.fill(0)}
}
Deno.serve(req=>handler(req).catch(()=>json({error:'voice_service_unavailable',automaticRetry:false},503)));
