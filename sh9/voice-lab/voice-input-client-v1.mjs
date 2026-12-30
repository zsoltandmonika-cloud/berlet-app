// One shared browser dictation client. User starts and stops capture; only
// completed, authenticated and current-profile text is returned. No submission.
import {startVoiceCapture} from './voice-input-capture-v1.mjs';
export function startUnifiedDictation({getIdentity,isCurrent,server,publishableKey,onState=()=>{},capture=startVoiceCapture,fetcher=globalThis.fetch,makeId=()=>crypto.randomUUID()}={}){
 if(typeof getIdentity!=='function'||typeof isCurrent!=='function'||typeof server!=='string'||typeof publishableKey!=='string'||!publishableKey)throw Error('voice_configuration_unavailable');
 const controller=new AbortController(),signal=controller.signal;
 let recorder=null,phase='checking',chunks=[],bytes=0;
 const setState=s=>{phase=s;onState(s)};
 const cancel=()=>{controller.abort();recorder?.cancel()};
 const current=id=>{if(signal.aborted||!isCurrent(id))throw Error('voice_cancelled')};
 const endpoint=server+'/functions/v1/sho-unified-voice-v1';
 const deadline=setTimeout(cancel,160000);
 const finished=(async()=>{
  try{
   setState('checking');
   const id=await getIdentity();
   if(!id||!id.owner||!id.token||!['z','m'].includes(id.profile))throw Error('voice_authentication_required');
   current(id);
   const requestHeaders={apikey:publishableKey,Authorization:'Bearer '+id.token};
   const status=await fetcher(endpoint,{method:'POST',headers:{...requestHeaders,'Content-Type':'application/json'},body:JSON.stringify({action:'status',profile:id.profile}),redirect:'error',cache:'no-store',signal});
   if(!status.ok)throw Error('voice_status_unavailable');
   const info=await status.json();current(id);
   if(info.inputEnabled!==true||!info.models?.some(m=>m.purpose==='input'&&m.model==='gpt-live-transcribe'&&m.available===true))throw Error('voice_input_disabled');
   setState('recording');
   recorder=await capture({signal,onChunk:chunk=>{
    current(id);
    if(!(chunk instanceof Uint8Array)||chunk.length===0||chunk.length%2||bytes+chunk.length>2880000)throw Error('voice_pcm_invalid');
    chunks.push(chunk.slice());bytes+=chunk.length;
   }});
   current(id);
   await recorder.finished;current(id);
   if(bytes<4800)throw Error('voice_empty');
   setState('transcribing');
   const pcm=new Uint8Array(bytes);
   let pos=0;for(const c of chunks){pcm.set(c,pos);pos+=c.length;c.fill(0)}chunks=[];
   try{
    const requestId=makeId();
    const response=await fetcher(endpoint,{method:'POST',headers:{...requestHeaders,'Content-Type':'application/octet-stream','x-sho-profile':id.profile,'x-sho-request-id':requestId,'x-sho-audio-consent':'1'},body:pcm,redirect:'error',cache:'no-store',signal});
    const result=await response.json();current(id);
    if(!response.ok){const allowed=['voice_credit_denied','voice_input_disabled','voice_timeout','voice_cancelled'];throw Error(allowed.includes(result?.error)?result.error:'voice_transcription_failed')}
    if(result.requestId!==requestId||result.sessionClosed!==true||typeof result.text!=='string'||!result.text.trim()||result.text.length>16000||result.text.includes('\0'))throw Error('voice_transcript_invalid');
    return result.text;
   }finally{pcm.fill(0)}
  }finally{
   clearTimeout(deadline);for(const chunk of chunks)chunk.fill(0);chunks=[];recorder?.cancel();setState('idle');
  }
 })();
 return {finished,cancel,stop(){if(phase==='recording'&&recorder)void recorder.stop().catch(()=>{});else cancel()},get phase(){return phase}};
}
