// Explicit single synthetic audition; no private content or microphone.
import WS from 'npm:ws@8.18.3';
import {Buffer} from 'node:buffer';
import {runSignatureAudition,signatureSession,SIGNATURE_SAMPLE,SIGNATURE_MODEL} from '../../../sh9/voice-lab/signature-voice-v2.mjs';
import {validatePilotRequest,creditGate} from './pilot-policy.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
const request=(url:string,options:RequestInit={},timeout=8000)=>fetch(url,{...options,signal:AbortSignal.timeout(timeout),redirect:'error',cache:'no-store'});
const pilot='rebel-lena-signature-v2';
function wav(pcm:Uint8Array){
 const b=Buffer.alloc(44+pcm.length);b.write('RIFF',0);b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(24000,24);b.writeUInt32LE(48000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(pcm.length,40);b.set(pcm,44);return b.toString('base64');
}
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'forbidden'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'authentication_required'},401);
 let data;try{const body=await req.text();if(body.length>128)throw Error();data=validatePilotRequest(JSON.parse(body))}catch{return json({error:'invalid_request'},400)}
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
 const enabled=Deno.env.get('SHO_LENA_SIGNATURE_PILOT_ENABLED')==='true';
 const voiceId=Deno.env.get('SHO_LENA_SIGNATURE_VOICE_ID')||'';
 try{signatureSession(voiceId)}catch{return json({error:'signature_voice_not_configured',inferenceCalls:0},409)}
 const model=await request('https://api.openai.com/v1/models/'+SIGNATURE_MODEL,{headers:{Authorization:'Bearer '+row.credential}});
 if(!model.ok)return json({error:'model_access_unconfirmed',httpStatus:model.status,inferenceCalls:0},409);
 if((await model.json()).id!==SIGNATURE_MODEL)return json({error:'model_access_unconfirmed',inferenceCalls:0},409);
 const db=base+'/rest/v1/sho_signature_voice_pilot_v1';
 const filter='?pilot=eq.'+pilot+'&owner_id=eq.'+encodeURIComponent(owner);
 const read=async()=>{const r=await request(db+filter+'&select=status,claimed_at,completed_at,usage_seconds',{headers:dbHeaders});if(!r.ok)throw Error('claim_storage_unavailable');const rows=await r.json();return rows[0]||null;};
 let saved=null,claimStorageReady=false;
 try{saved=await read();claimStorageReady=true}catch{}
 // Status remains usable before the staged migration; paid calls fail closed.
 const ledger=await request(base+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'})},25000);
 let gate={allowed:false,reason:'credit_unavailable'};if(ledger.ok)gate=creditGate(await ledger.json(),Date.now());
 if(data.action==='status')return json({model:SIGNATURE_MODEL,voiceConfigured:true,modelAvailable:true,pilotEnabled:enabled&&claimStorageReady,enableRequested:enabled,claimStorageReady,creditGate:gate,attempt:claimStorageReady?(saved?.status||'not_started'):'unavailable',inferenceCalls:0,audioTested:false});
 if(!enabled||!claimStorageReady)return json({error:enabled?'claim_storage_unavailable':'pilot_disabled',inferenceCalls:0},409);
 if(saved)return json({error:'attempt_already_claimed',status:saved.status,inferenceCalls:0},409);
 if(!gate.allowed)return json({error:gate.reason,inferenceCalls:0},409);
 // A fixed global primary key allows precisely one successful insert, even across instances.
 const claim=await request(db,{method:'POST',headers:{...dbHeaders,Prefer:'return=minimal'},body:JSON.stringify({pilot,owner_id:owner,status:'generating'})});
 if(!claim.ok)return json({error:claim.status===409?'attempt_already_claimed':'claim_failed',inferenceCalls:0},409);
 const update=async(status:string,seconds:number|null)=>{
  const result=await request(db+filter+'&status=eq.generating',{method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify({status,completed_at:new Date().toISOString(),usage_seconds:seconds})});
  if(!result.ok)throw Error('claim_update_failed');const a=await result.json();if(!Array.isArray(a)||a.length!==1)throw Error('claim_update_failed');
 };
 let result;
 try{
  result=await runSignatureAudition({voiceId,approved:true,connect:(url:string)=>{
   if(url!=='wss://api.openai.com/v1/live/sessions')throw Error('unexpected_endpoint');
   const ws=new WS(url,{headers:{Authorization:'Bearer '+row.credential},handshakeTimeout:8000,perMessageDeflate:false,maxPayload:2000000,followRedirects:false});
   ws.on('unexpected-response',(q,s)=>{s.destroy();q.destroy();ws.terminate()});
   return ws;
  }});
 }catch{try{await update('failed',null)}catch{};return json({error:'signature_audio_unverified',inferenceCalls:'attempted',automaticRetry:false},502)}
 let savedUsage=true;try{await update('completed',result.usageSeconds)}catch{savedUsage=false}
 return json({model:SIGNATURE_MODEL,voice:'Rebel Lena 2',aiGenerated:true,sessionClosed:true,expected:SIGNATURE_SAMPLE,transcript:result.transcript,audioBase64:wav(result.pcm),audioSeconds:result.seconds,usageSeconds:result.usageSeconds,usageRecordSaved:savedUsage,humanReviewRequired:true,automaticRetry:false});
}
Deno.serve(req=>handler(req).catch(()=>json({error:'pilot_unavailable',automaticRetry:false},503)));
