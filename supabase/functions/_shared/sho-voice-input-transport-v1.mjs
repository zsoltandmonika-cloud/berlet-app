// Server-only one-turn transport. The trusted caller must authenticate the
// profile and supply an atomic shared-credit claim before connecting.
// No retries, raw audio persistence, provider URL override, or browser keys.
import {createTranscriptionTurn,limits,models} from './sho-voice-foundation-v1.mjs';
export const TRANSCRIPTION_URL='wss://api.openai.com/v1/realtime?intent=transcription';
const maxBytes=limits.sampleRate*2*limits.maxAudioSeconds;
function err(code){return Error(code)}
export async function transcribePcmTurn({pcm,connect,claim,signal,timeoutMs=45000}={}){
 if(!(pcm instanceof Uint8Array)||pcm.length<limits.minAudioBytes||pcm.length>maxBytes||pcm.length%2)throw err('invalid_pcm');
 if(typeof connect!=='function'||typeof claim!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>90000)throw err('invalid_transport_config');
 if(signal?.aborted)throw err('voice_cancelled');
 const seconds=pcm.length/(limits.sampleRate*2);
 // Claim is intentionally mandatory and must serialize with existing credit usage.
 // A stale balance alone is not authorization. No network if claim fails.
 const reservation=await claim({model:models.input,seconds});
 if(!reservation||reservation.allowed!==true||typeof reservation.finalize!=='function')throw err('voice_credit_denied');
 let attempted=false,outcome='not_started',result;
 try{
  if(signal?.aborted)throw err('voice_cancelled');
  attempted=true;
  const socket=connect(TRANSCRIPTION_URL);
  result=await new Promise((resolve,reject)=>{
   let finished=false,final=null,closeTimer=null,deadline=null,opened=false;
   const detach=()=>{
    clearTimeout(deadline);clearTimeout(closeTimer);
    signal?.removeEventListener('abort',cancel);
    socket.off('open',onOpen);socket.off('message',onMessage);
    socket.off('close',onClose);
    // Keep an error listener on a terminating ws to avoid unhandled late errors.
   };
   const end=(error,value)=>{
    if(finished)return;finished=true;detach();
    if(error){turn.cancel();try{socket.terminate()}catch{}reject(error)}
    else resolve(value);
   };
   const cancel=()=>end(err('voice_cancelled'));
   const turn=createTranscriptionTurn(message=>{
    if(socket.readyState!==1)throw err('voice_socket_not_open');
    socket.send(JSON.stringify(message));
   });
   const onOpen=()=>{
    if(finished||opened)return;opened=true;
    try{turn.configure()}catch{end(err('voice_session_setup_failed'))}
   };
   const onMessage=(data,isBinary)=>{
    if(finished||final)return;
    try{
     if(isBinary||typeof data?.length!=='number'||data.length>131072)throw err('voice_event_invalid');
     const event=JSON.parse(typeof data==='string'?data:new TextDecoder().decode(data));
     const value=turn.event(event);
     if(event.type==='session.updated'&&turn.state()==='ready'){
      const input=event.session?.audio?.input;
      if(event.session?.type!=='transcription'||input?.transcription?.model!==models.input||input?.format?.type!=='audio/pcm'||input?.format?.rate!==limits.sampleRate||input?.turn_detection!==null)throw err('voice_session_mismatch');
      for(let pos=0;pos<pcm.length;pos+=limits.maxChunkBytes)turn.append(pcm.subarray(pos,pos+limits.maxChunkBytes));
      turn.commit();
     }
     if(value){
      final=value;
      closeTimer=setTimeout(()=>end(err('voice_close_unconfirmed')),2000);
      socket.close(1000);
     }
    }catch{end(err('voice_provider_protocol_failed'))}
   };
   const onClose=code=>final&&code===1000?end(null,final):end(err('voice_connection_closed'));
   const onError=()=>end(err('voice_connection_failed'));
   socket.on('open',onOpen);socket.on('message',onMessage);socket.on('close',onClose);socket.on('error',onError);
   deadline=setTimeout(()=>end(err('voice_timeout')),timeoutMs);
   signal?.addEventListener('abort',cancel,{once:true});
   if(signal?.aborted)cancel();else if(socket.readyState===1)onOpen();
  });
  outcome='completed';
 }catch(e){outcome=attempted?'ambiguous':'not_started';throw e}
 finally{
  // Ambiguous attempts must retain their conservative reservation for reconciliation.
  // Never claim a provider charge or refund solely from local audio duration.
  await reservation.finalize({outcome,attempted,seconds});
 }
 return {text:result.text,seconds:result.seconds,sessionClosed:true};
}
