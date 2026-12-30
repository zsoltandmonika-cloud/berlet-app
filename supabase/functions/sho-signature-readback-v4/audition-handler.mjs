// Fixed-text, explicitly initiated Zsolt pilot; no arbitrary/private input.
// All real dependencies are supplied by the deployment entrypoint.
import {runNarrationV4,NARRATION_ENDPOINT} from '../_shared/sho-narration-transport-v4.mjs';
import {signatureSession} from '../sho-signature-readback-v3/readback-transport.mjs';
import {Buffer} from 'node:buffer';
export const SAMPLE='Szia! Léna vagyok. Most egy hosszabb, természetes hangpróbát hallasz. A jó technológia észrevétlenül segít, nem kényszerít arra, hogy minden egyes mondat után várakozz.\n\nA próba során három fontos dolgot figyelünk: a hang karakterét, a beszéd ritmusát és a bekezdések közötti folytonosságot. A cél egyszerű. Úgy szeretnék megszólalni, ahogyan egy figyelmes, lendületes asszisztens beszél.';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function body(req){
 const reader=req.body?.getReader();if(!reader)throw Error('invalid_request');
 const chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>512)throw Error('invalid_request');chunks.push(value)}}
 finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
 const x=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(!x||typeof x!=='object'||Array.isArray(x)||x.profile!=='z')throw Error('invalid_request');
 const keys=Object.keys(x).sort().join(',');
 if(x.action==='status'&&keys==='action,profile')return x;
 if(x.action==='audition'&&keys==='action,consent,profile,requestId'&&x.consent===true&&typeof x.requestId==='string'&&uuid.test(x.requestId))return x;
 throw Error('invalid_request');
}
const safeErrors=new Set(['voice_credit_denied','cancelled','reserved_duration_exceeded','transport_error','transport_closed_before_ack','transcript_mismatch','finalization_unconfirmed','usage_record_failed','connection_failed','session_identity_mismatch','invalid_audio','invalid_transcript','unexpected_delegation','provider_error','audio_consumer_failed','close_failed','startup_failed','silence_stream_failed','oversized_event','invalid_event','invalid_close','session_incomplete']);
export function createAuditionHandler({authorize,enabled,voiceId,checkLedger,claim,settle,connect,run=runNarrationV4}){
 return async function handler(req){
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'forbidden'},403);
  const auth=req.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer '))return json({error:'authentication_required'},401);
  if((req.headers.get('content-type')||'').split(';')[0].trim()!=='application/json')return json({error:'invalid_request'},400);
  let data;try{data=await body(req)}catch{return json({error:'invalid_request'},400)}
  let identity;try{identity=await authorize(auth)}catch{return json({error:'authorization_unavailable'},503)}
  if(!identity?.owner||!identity?.credential)return json({error:'profile_forbidden'},403);
  if(!enabled)return json({error:'narration_pilot_disabled'},409);
  try{signatureSession(voiceId)}catch{return json({error:'signature_voice_not_configured'},409)}
  if(data.action==='status')return json({service:'sho-signature-readback-v4',enabled:true,profile:'z',sample:SAMPLE,reserveNano:100000000,maxSessionSeconds:60,inferenceCalls:0});
  if(req.signal.aborted)return json({error:'cancelled'},409);
  const ctrl=new AbortController(),encoder=new TextEncoder();let cancelled=false;
  const abort=()=>{cancelled=true;ctrl.abort()};req.signal.addEventListener('abort',abort,{once:true});if(req.signal.aborted)abort();
  const stream=new ReadableStream({
   start(controller){
    const emit=event=>{
     if(cancelled)return;
     const bytes=encoder.encode(JSON.stringify({requestId:data.requestId,...event})+'\n');
     if(controller.desiredSize===null||controller.desiredSize<bytes.length)throw Error('audio_consumer_failed');
     controller.enqueue(bytes);
    };
    void (async()=>{
     try{
      const ledger=await checkLedger(auth);
      const result=await run({voiceId,text:SAMPLE,signal:ctrl.signal,
       claim:({maxSeconds,reservedNano})=>claim({identity,requestId:data.requestId,ledger,maxSeconds,reservedNano}),
       settle:outcome=>settle({identity,requestId:data.requestId,...outcome}),
       connect:url=>{
        if(url!==NARRATION_ENDPOINT)throw Error('connection_failed');
        emit({type:'accepted',format:'pcm_s16le',sampleRate:24000});
        return connect(url,identity.credential);
       },
       onAudio:(pcm,firstAudioMs)=>emit({type:'audio',pcm:Buffer.from(pcm).toString('base64'),firstAudioMs})
      });
      if(result?.sessionClosed!==true||result?.transcriptExact!==true)throw Error('transcript_mismatch');
      emit({type:'complete',...result,usageRecordSaved:true});
     }catch(e){if(!cancelled)try{emit({type:'error',error:safeErrors.has(e?.message)?e.message:'narration_unavailable'})}catch{}}
     finally{req.signal.removeEventListener('abort',abort);if(!cancelled)try{controller.close()}catch{}}
    })();
   },
   cancel(){abort()}
  },{highWaterMark:1024*1024,size:chunk=>chunk.byteLength});
  return new Response(stream,{headers:{...headers,'Content-Type':'application/x-ndjson; charset=utf-8','X-Content-Type-Options':'nosniff','X-Accel-Buffering':'no'}});
 };
}
