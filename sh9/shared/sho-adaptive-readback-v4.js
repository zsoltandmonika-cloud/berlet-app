/* Isolated Voice OUT v4 player prototype. No provider, storage or UI dependencies.
 * Metrics are Web Audio scheduled times, not independently measured audible playback. */
(function(root){
'use strict';
function createPlayer(context,{initialSeconds=.35,maxInitialSeconds=1.5,leadSeconds=.08,maxQueuedSeconds=30,onMetric=()=>{}}={}){
 if(!context||![initialSeconds,maxInitialSeconds,leadSeconds,maxQueuedSeconds].every(x=>Number.isFinite(x)&&x>0)||initialSeconds>maxInitialSeconds||maxInitialSeconds+leadSeconds>=maxQueuedSeconds||typeof onMetric!=='function')throw Error('invalid_buffer_configuration');
 const rate=24000,sources=new Set(),pending=[];
 let pendingSeconds=0,nextEnd=0,target=initialSeconds,started=false,finished=false,disposed=false,waitingSince=null,firstScheduled=null,underruns=0,gapSeconds=0,frames=0;
 const queued=()=>pendingSeconds+Math.max(0,nextEnd-context.currentTime);
 function metrics(){return {firstScheduledAudioTime:firstScheduled,scheduledUnderruns:underruns,scheduledGapSeconds:gapSeconds,bufferSeconds:queued(),targetSeconds:target,frames,finished,disposed}}
 function notify(){try{onMetric(metrics())}catch{}}
 function starvation(){
  if(started&&waitingSince===null&&context.currentTime>nextEnd&&!disposed){
   waitingSince=nextEnd;underruns++;target=Math.min(maxInitialSeconds,target+.25);
  }
 }
 function pump(){
  if(disposed||!pending.length)return;
  starvation();
  const buffering=!started||waitingSince!==null;
  if(buffering&&!finished&&pendingSeconds+1e-9<target){notify();return}
  let start=buffering?context.currentTime+leadSeconds:nextEnd;
  if(waitingSince!==null){gapSeconds+=Math.max(0,start-waitingSince);waitingSince=null}
  for(const buffer of pending){
   const source=context.createBufferSource();
   source.buffer=buffer;source.connect(context.destination);sources.add(source);
   source.onended=()=>{sources.delete(source);try{source.disconnect()}catch{}};
   try{source.start(start)}catch(e){sources.delete(source);try{source.disconnect()}catch{};clear();throw e}
   if(!started){started=true;firstScheduled=start}
   start+=buffer.duration;nextEnd=start;
  }
  pending.length=0;pendingSeconds=0;notify();
 }
 function append(bytes){
  if(disposed||finished)throw Error('player_not_accepting');
  if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length%2)throw Error('invalid_pcm');
  const n=bytes.length/2,seconds=n/rate;
  if(queued()+seconds>maxQueuedSeconds)throw Error('buffer_capacity_exceeded');
  const buffer=context.createBuffer(1,n,rate),out=buffer.getChannelData(0),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<n;i++)out[i]=v.getInt16(i*2,true)/32768;
  pending.push(buffer);pendingSeconds+=seconds;frames+=n;pump();
 }
 function finish(){if(disposed)return;finished=true;pump();notify()}
 function clear(){
  disposed=true;
  for(const s of sources){try{s.stop()}catch{}try{s.disconnect()}catch{}}
  sources.clear();pending.length=0;pendingSeconds=0;nextEnd=0;waitingSince=null;notify();
 }
 // Caller owns pause/resume via its AudioContext and revalidates the session.
 // Realtime provider calls must use independent bounded credit and cancellation guards.
 return Object.freeze({append,finish,clear,queued,metrics});
}
root.SHOAdaptiveReadback=Object.freeze({createPlayer});
})(typeof window==='undefined'?globalThis:window);
