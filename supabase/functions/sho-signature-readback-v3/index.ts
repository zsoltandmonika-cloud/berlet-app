// One bounded generation request in a repeatable readback stream. No raw text/audio persisted.
import WS from 'npm:ws@8.18.3';
import {Buffer} from 'node:buffer';
import {runSignatureReadback,signatureSession,SIGNATURE_MODEL} from './readback-transport.mjs';
import {validateReadbackRequest,creditGate} from './readback-policy.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
const request=(url:string,options:RequestInit={},timeout=8000)=>fetch(url,{...options,signal:AbortSignal.timeout(timeout),redirect:'error',cache:'no-store'});
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'forbidden'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'authentication_required'},401);
 let data;try{const body=await req.text();if(body.length>2048)throw Error();data=validateReadbackRequest(JSON.parse(body))}catch{return json({error:'invalid_request'},400)}
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!service||!anon)return json({error:'configuration_unavailable'},503);
 const who=await request(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon}});
 if(!who.ok)return json({error:'authentication_required'},401);
 const owner=(await who.json()).id;
 if(typeof owner!=='string'||!owner)return json({error:'authentication_required'},401);
 const dbHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const r=await request(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_uid:owner,p_profile:'zsolt',p_op:'ask',p_value:null})});
 if(!r.ok)return json({error:'profile_check_unavailable'},503);
 const row=await r.json();if(!row||row.denied)return json({error:'profile_forbidden'},403);
 if(typeof row.credential!=='string'||!row.credential)return json({error:'project_key_unavailable'},409);
 const enabled=Deno.env.get('SHO_LENA_STREAM_READBACK_ENABLED')==='true';
 const voiceId=Deno.env.get('SHO_LENA_SIGNATURE_VOICE_ID')||'';
 try{signatureSession(voiceId)}catch{return json({error:'signature_voice_not_configured',inferenceCalls:0},409)}
 const model=await request('https://api.openai.com/v1/models/'+SIGNATURE_MODEL,{headers:{Authorization:'Bearer '+row.credential}});
 if(!model.ok)return json({error:'model_access_unconfirmed',httpStatus:model.status,inferenceCalls:0},409);
 if((await model.json()).id!==SIGNATURE_MODEL)return json({error:'model_access_unconfirmed',inferenceCalls:0},409);
 if(!enabled)return json({error:'continuous_readback_disabled',inferenceCalls:0},409);
 const ledger=await request(base+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'})},25000);
 const balance=ledger.ok?await ledger.json():null;
 if(!creditGate(balance,Date.now()))return json({error:'credit_gate_failed',inferenceCalls:0},409);
 const claim=await request(base+'/rest/v1/rpc/sho_voice_readback_claim_v2',{method:'POST',headers:dbHeaders,body:JSON.stringify({p_request:data.requestId,p_owner:owner,p_profile:'z',p_remaining_nano:balance.estimatedRemainingNano,p_checked_at:balance.checkedAt})});
 if(!claim.ok)return json({error:'claim_failed',inferenceCalls:0},409);
 const resultClaim=await claim.json();
 if(resultClaim!=='claimed')return json({error:['credit_gate_failed','voice_busy','request_already_claimed'].includes(resultClaim)?resultClaim:'claim_failed',inferenceCalls:0},409);
 const db=base+'/rest/v1/sho_voice_readback_claim_v2';
 const filter='?request_id=eq.'+encodeURIComponent(data.requestId)+'&owner_id=eq.'+encodeURIComponent(owner);
 const update=async(status:string,seconds:number|null)=>{
  const result=await request(db+filter+'&status=eq.generating',{method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify({status,completed_at:new Date().toISOString(),usage_seconds:seconds})});
  if(!result.ok)throw Error('claim_update_failed');const a=await result.json();if(!Array.isArray(a)||a.length!==1)throw Error('claim_update_failed');
 };
 const encoder=new TextEncoder();const ctrl=new AbortController();let cancelled=false;
 const abort=()=>{cancelled=true;ctrl.abort()};req.signal.addEventListener('abort',abort,{once:true});if(req.signal.aborted)abort();
 const categories=new Set(['cancelled','provider_error','transport_error','transport_closed_before_ack','voice_not_confirmed','unexpected_delegation','audio_before_start','invalid_audio','audio_limit','invalid_transcript','final_usage_unconfirmed','audio_incomplete','transcript_mismatch','audition_timeout','startup_failed','close_failed','silence_stream_failed','oversized_event','invalid_provider_event','connection_failed']);
 const stream=new ReadableStream<Uint8Array>({
  start(controller){
   const emit=(event:unknown)=>{if(!cancelled)controller.enqueue(encoder.encode(JSON.stringify(event)+'\n'))};
   void (async()=>{
    try{
     emit({type:'accepted',requestId:data.requestId,format:'pcm_s16le',sampleRate:24000});
     const result=await runSignatureReadback({voiceId,text:data.text,approved:true,signal:ctrl.signal,onAudio:(pcm:Uint8Array,firstAudioMs:number)=>{
      emit({type:'audio',requestId:data.requestId,pcm:Buffer.from(pcm).toString('base64'),firstAudioMs});
     },connect:(url:string)=>{
      if(url!=='wss://api.openai.com/v1/live/sessions')throw Error('unexpected_endpoint');
      const ws=new WS(url,{headers:{Authorization:'Bearer '+row.credential},handshakeTimeout:8000,perMessageDeflate:false,maxPayload:2000000,followRedirects:false});
      ws.on('unexpected-response',(q,s)=>{s.destroy();q.destroy();ws.terminate()});return ws;
     }});
     try{await update('completed',result.usageSeconds)}catch{emit({type:'error',requestId:data.requestId,error:'usage_record_failed'});return}
     emit({type:'complete',requestId:data.requestId,sessionClosed:true,transcriptExact:true,usageRecordSaved:true,audioSeconds:result.seconds,usageSeconds:result.usageSeconds,firstAudioMs:result.firstAudioMs});
    }catch(e){try{await update('failed',null)}catch{};const reason=e instanceof Error&&categories.has(e.message)?e.message:'signature_audio_unverified';console.info('signature_stream_result',JSON.stringify({requestId:data.requestId,reason}));emit({type:'error',requestId:data.requestId,error:reason});}
    finally{req.signal.removeEventListener('abort',abort);if(!cancelled)try{controller.close()}catch{}}
   })();
  },cancel(){abort()}
 });
 return new Response(stream,{headers:{...headers,'Content-Type':'application/x-ndjson; charset=utf-8','X-Content-Type-Options':'nosniff','X-Accel-Buffering':'no'}});
}
Deno.serve(req=>handler(req).catch(()=>json({error:'pilot_unavailable',automaticRetry:false},503)));
