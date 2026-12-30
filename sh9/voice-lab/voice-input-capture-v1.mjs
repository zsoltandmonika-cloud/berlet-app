// Shared browser microphone capture for the central transcription service.
// No provider connection, browser SpeechRecognition, persistent audio, or auto submit.
export async function startVoiceCapture({onChunk,onLimit=()=>{},onError=()=>{},signal,env=globalThis}={}){
 if(typeof onChunk!=='function'||!env.navigator?.mediaDevices?.getUserMedia||!env.AudioContext||!env.AudioWorkletNode)throw Error('voice_capture_unavailable');
 if(signal?.aborted)throw Error('voice_cancelled');
 let context,stream,source,node,mute,timer,stopTimer,resolveStop,rejectStop;
 let closed=false,stopping=false,bytes=0,limitNotified=false;
 function notifyLimit(){if(!limitNotified){limitNotified=true;onLimit()}}
 const stopPromise=new Promise((resolve,reject)=>{resolveStop=resolve;rejectStop=reject});
 stopPromise.catch(()=>{});
 function cleanup(){
  if(closed)return;closed=true;clearTimeout(timer);clearTimeout(stopTimer);
  signal?.removeEventListener('abort',cancel);
  if(node){node.port.onmessage=null;node.onprocessorerror=null;try{node.port.close()}catch{}}
  for(const n of [source,node,mute])try{n?.disconnect()}catch{}
  for(const t of stream?.getTracks()||[])try{t.stop()}catch{}
  try{context?.close()?.catch(()=>{})}catch{}
 }
 function cancel(){cleanup();rejectStop(Error('voice_cancelled'));}
 function fail(reason){if(closed)return;cleanup();const error=Error(reason);rejectStop(error);onError(error);}
 signal?.addEventListener('abort',cancel,{once:true});
 try{
  context=new env.AudioContext({sampleRate:24000});
  if(context.sampleRate!==24000)throw Error('voice_sample_rate_unsupported');
  stream=await env.navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
  if(closed||signal?.aborted){for(const t of stream.getTracks())t.stop();throw Error('voice_cancelled')}
  await context.audioWorklet.addModule(new URL('./voice-input-pcm-worklet-v1.js',import.meta.url));
  if(closed)throw Error('voice_cancelled');
  source=context.createMediaStreamSource(stream);
  node=new env.AudioWorkletNode(context,'sho-voice-pcm-v1',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
  mute=context.createGain();mute.gain.value=0;
  node.port.onmessage=e=>{
   if(closed)return;
   const m=e.data;
   if(m?.type==='pcm'){
    if(!(m.bytes instanceof ArrayBuffer)||m.bytes.byteLength===0||m.bytes.byteLength%2||m.bytes.byteLength>4800||bytes+m.bytes.byteLength>2880000){fail('voice_pcm_invalid');return;}
    bytes+=m.bytes.byteLength;
    try{onChunk(new Uint8Array(m.bytes))}catch{fail('voice_transport_failed')}
   }else if(m?.type==='finished'){
    const reason=m.reason;
    if(!['stopped','limit'].includes(reason)){fail('voice_capture_protocol_error');return;}
    cleanup();resolveStop({bytes,reason});
    if(reason==='limit')notifyLimit();
   }
  };
  node.onprocessorerror=()=>fail('voice_processor_failed');
  for(const t of stream.getAudioTracks())t.addEventListener('ended',()=>{if(!closed)fail('voice_microphone_ended')},{once:true});
  source.connect(node);node.connect(mute);mute.connect(context.destination);
  await context.resume();
  if(closed)throw Error('voice_cancelled');
  function stop(){
   if(closed||stopping)return stopPromise;
   stopping=true;clearTimeout(timer);
   stopTimer=setTimeout(()=>fail('voice_stop_timeout'),2000);
   try{node.port.postMessage('stop')}catch{fail('voice_stop_failed')}
   return stopPromise;
  }
  timer=setTimeout(()=>{if(!closed){stop();notifyLimit()}},60000);
  return {stop,cancel,finished:stopPromise};
 }catch(e){cleanup();rejectStop(e);throw e}
}
