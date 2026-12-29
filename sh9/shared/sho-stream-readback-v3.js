/* Shared streaming PCM readback: no total document cap. */
(function(root){
'use strict';
async function consume(response,{requestId,signal,onAudio}){
 if(!response.ok){let error='HTTP '+response.status;try{const d=await response.json();error+=' · '+String(d.error||'voice_unavailable').slice(0,100)}catch{}throw Error(error);}
 if(!response.body||!response.headers.get('content-type')?.includes('application/x-ndjson'))throw Error('stream_unavailable');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',accepted=false,complete=null,bytes=0;
 const cancel=()=>{void reader.cancel().catch(()=>{})};signal.addEventListener('abort',cancel,{once:true});
 function line(raw){
  if(!raw.trim())return;
  const e=JSON.parse(raw);if(e.requestId!==requestId||complete)throw Error('stream_identity_mismatch');
  if(e.type==='error')throw Error(String(e.error||'stream_failed').slice(0,100));
  if(e.type==='accepted'&&!accepted&&e.format==='pcm_s16le'&&e.sampleRate===24000){accepted=true;return;}
  if(!accepted)throw Error('stream_not_accepted');
  if(e.type==='audio'){
   if(typeof e.pcm!=='string'||e.pcm.length>1600000)throw Error('invalid_pcm');
   const b=Uint8Array.from(atob(e.pcm),x=>x.charCodeAt(0));
   if(!b.length||b.length%2||bytes+b.length>1200000)throw Error('invalid_pcm');bytes+=b.length;onAudio(b,e.firstAudioMs);return;
  }
  if(e.type==='complete'&&e.transcriptExact===true&&e.sessionClosed===true&&e.usageRecordSaved===true&&bytes>=4800&&Number.isFinite(e.audioSeconds)&&Math.abs(bytes/48000-e.audioSeconds)<0.001){complete=e;return;}
  throw Error('stream_invalid_event');
 }
 try{
  while(!signal.aborted){const {done,value}=await reader.read();if(done)break;pending+=decoder.decode(value,{stream:true});if(pending.length>3000000)throw Error('stream_oversized');let i;while((i=pending.indexOf('\n'))>=0){line(pending.slice(0,i));pending=pending.slice(i+1)}}
  if(signal.aborted)throw Error('cancelled');pending+=decoder.decode();if(pending.trim())line(pending);
  if(!complete)throw Error('stream_incomplete');return complete;
 }finally{signal.removeEventListener('abort',cancel);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
function createPlayer(context,{onFirst=()=>{}}={}){
 let next=0,first=true;const sources=new Map();
 function append(bytes,group=0){
  const n=bytes.length/2,buffer=context.createBuffer(1,n,24000),data=buffer.getChannelData(0),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<n;i++)data[i]=v.getInt16(i*2,true)/32768;
  const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
  const start=Math.max(next,context.currentTime+0.12);next=start+buffer.duration;sources.set(source,{group,end:next});
  source.onended=()=>{sources.delete(source);source.disconnect()};source.start(start);
  if(first){first=false;onFirst(start-context.currentTime)}
 }
 function clear(){for(const s of sources.keys()){try{s.stop()}catch{}try{s.disconnect()}catch{}}sources.clear();next=0;first=true}
 function discardGroup(group){for(const [s,info] of sources){if(info.group===group){try{s.stop()}catch{}try{s.disconnect()}catch{}sources.delete(s)}}next=Math.max(context.currentTime,...Array.from(sources.values(),x=>x.end));}
 function queued(){return Math.max(0,next-context.currentTime)}
 async function waitBelow(seconds,signal){while(queued()>seconds){if(signal.aborted)throw Error('cancelled');await new Promise(r=>setTimeout(r,80))}if(signal.aborted)throw Error('cancelled')}
 return {append,clear,discardGroup,queued,waitBelow};
}
root.SHOStreamReadback=Object.freeze({consume,createPlayer});
})(typeof window==='undefined'?globalThis:window);
