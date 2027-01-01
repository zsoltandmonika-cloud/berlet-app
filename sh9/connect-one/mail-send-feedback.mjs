// Local feedback only. Never affects the provider result or retries a send.
export function createMailSendFeedback({win=globalThis,button,isActive=()=>true}={}){
 let context=null,done=false,prepared=false;
 function dispose(){
  const audio=context;context=null;
  try{Promise.resolve(audio?.close()).catch(()=>{})}catch{}
 }
 function prepare(){
  if(prepared)return;prepared=true;
  try{
   const Audio=win.AudioContext||win.webkitAudioContext;
   if(typeof Audio!=='function')return;
   context=new Audio();Promise.resolve(context.resume()).catch(()=>{});
  }catch{dispose()}
 }
 function accepted(result,action){
  if(done||result?.accepted!==true||result.action!==action||!isActive()||!button?.isConnected){dispose();return false}
  done=true;
  try{button.dataset.sendFeedback='accepted'}catch{}
  try{win.navigator?.vibrate?.(35)}catch{}
  try{
   const audio=context;
   if(!audio||audio.state!=='running'){dispose();return true}
   const length=Math.floor(audio.sampleRate*.24),buffer=audio.createBuffer(1,length,audio.sampleRate),samples=buffer.getChannelData(0);
   for(let i=0;i<length;i++){const t=i/length;samples[i]=(Math.random()*2-1)*Math.sin(Math.PI*t)**1.5}
   const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain(),start=audio.currentTime;
   source.buffer=buffer;filter.type='lowpass';filter.frequency.setValueAtTime(900,start);filter.frequency.exponentialRampToValueAtTime(4200,start+.16);
   gain.gain.setValueAtTime(.12,start);gain.gain.exponentialRampToValueAtTime(.001,start+.24);
   source.connect(filter);filter.connect(gain);gain.connect(audio.destination);source.onended=dispose;source.start(start);source.stop(start+.24);
   win.setTimeout?.(dispose,750);
  }catch{dispose()}
  return true;
 }
 return {prepare,accepted,dispose};
}
