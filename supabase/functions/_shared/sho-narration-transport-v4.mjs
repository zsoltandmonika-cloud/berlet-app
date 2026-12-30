// Server-only bounded transport. Dependency-injected for offline tests.
// No auto retry; no raw audio/text storage. Caller must authorize and atomically claim first.
import {Buffer} from 'node:buffer';
import {createNarrationReceiver} from './sho-narration-session-v4.mjs';
export const NARRATION_SECONDS=60;
export const NARRATION_ENDPOINT='wss://api.openai.com/v1/live/sessions';
export async function runNarrationV4({voiceId,text,connect,claim,settle,onAudio=()=>{},signal,clock=globalThis,now=Date.now}){
 if([connect,claim,settle,onAudio].some(x=>typeof x!=='function'))throw Error('invalid_dependencies');
 // Validate before claiming or connecting.
 let receiver=createNarrationReceiver({voiceId,text,maxSeconds:NARRATION_SECONDS,onAudio,now});
 if(signal?.aborted)throw Error('cancelled');
 const reservation=await claim({maxSeconds:NARRATION_SECONDS,reservedNano:100000000});
 if(reservation!=='claimed')throw Error('voice_credit_denied');
 let final=null,reason='transport_failed';
 try{
  if(signal?.aborted)throw Error('cancelled');
  // Clock begins after claim, never extend the provider deadline on activity.
  receiver=createNarrationReceiver({voiceId,text,maxSeconds:NARRATION_SECONDS,onAudio,now});
  final=await new Promise((resolve,reject)=>{
   let ws,done=false,opened=false,started=false,deadline,heartbeat,tailTimer,gracefulTimer;
   const finish=(err,result)=>{
    if(done)return;done=true;
    clock.clearTimeout(deadline);clock.clearTimeout(tailTimer);clock.clearTimeout(gracefulTimer);clock.clearInterval(heartbeat);
    signal?.removeEventListener('abort',abort);
    try{ws?.terminate()}catch{}
    if(err)reject(Error(err));else resolve(result);
   };
   const abort=()=>finish('cancelled');
   const send=e=>ws.send(JSON.stringify(e));
   const close=()=>{if(done||receiver.phase!=='receiving')return;clock.clearTimeout(tailTimer);try{send(receiver.closeRequest())}catch{finish('close_failed')}};
   deadline=clock.setTimeout(()=>finish('reserved_duration_exceeded'),NARRATION_SECONDS*1000);
   // Request finalization before the hard deadline, even when transcript fidelity is uncertain.
   gracefulTimer=clock.setTimeout(close,(NARRATION_SECONDS-5)*1000);
   signal?.addEventListener('abort',abort,{once:true});
   if(signal?.aborted)return abort();
   try{
    ws=connect(NARRATION_ENDPOINT);
    ws.on('error',()=>finish('transport_error'));
    ws.on('close',()=>finish('transport_closed_before_ack'));
    ws.on('open',()=>{
     if(done)return;if(opened)return finish('duplicate_open');opened=true;
     try{send(receiver.start)}catch{finish('startup_failed')}
    });
    ws.on('message',raw=>{
     if(done)return;
     try{
      if(Buffer.byteLength(raw)>2000000)throw Error('oversized_event');
      const e=JSON.parse(String(raw));
      receiver.accept(e);
      if(e.type==='session.started'){
       if(!opened||started)throw Error('unexpected_start');started=true;
       const zeros=Buffer.alloc(4800).toString('base64');
       heartbeat=clock.setInterval(()=>{try{if(!done&&receiver.phase==='receiving')send({type:'session.input_audio.append',audio:zeros})}catch{finish('silence_stream_failed')}},100);
      }
      // Exact normalized transcript is a conservative close trigger for the pilot.
      // Wait for tail audio; this timing heuristic is not provider audio-done evidence.
      if(e.type==='session.output_audio.delta'||e.type==='session.output_transcript.delta'){
       if(receiver.phase==='receiving'){
        clock.clearTimeout(tailTimer);
        if(receiver.transcriptMatches)tailTimer=clock.setTimeout(close,1800);
       }
      }
      if(e.type==='session.closed')finish(null,receiver.result());
     }catch(e){finish(typeof e?.message==='string'?e.message:'invalid_event')}
    });
   }catch{finish('connection_failed')}
  });
  reason=final.transcriptExact?'completed':'transcript_mismatch';
  if(!final.transcriptExact)throw Error(reason);
  return final;
 }catch(e){reason=typeof e?.message==='string'?e.message:'transport_failed';throw e}
 finally{
  // Exactly one settlement attempt. Failed/uncertain reservations stay conservatively counted.
  // Never claim completion if settlement cannot be confirmed.
  const saved=await settle({status:reason==='completed'?'completed':'failed',usageSeconds:final?.usageSeconds??null});
  if(saved!==true)throw Error('usage_record_failed');
 }
}
