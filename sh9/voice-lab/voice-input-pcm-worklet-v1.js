// Shared microphone capture. Mono PCM16 LE, 24 kHz. Never stores audio.
class ShoVoicePcmProcessor extends AudioWorkletProcessor {
 constructor(){
  super();this.frame=new ArrayBuffer(4800);this.view=new DataView(this.frame);
  this.used=0;this.samples=0;this.active=true;
  this.port.onmessage=e=>{if(e.data==='stop')this.finish('stopped');};
 }
 flush(){
  if(!this.used)return;
  const bytes=this.frame.slice(0,this.used*2);
  this.port.postMessage({type:'pcm',bytes},[bytes]);
  this.used=0;
 }
 finish(reason){
  if(!this.active)return;
  this.active=false;this.flush();this.port.postMessage({type:'finished',reason});
 }
 process(inputs){
  if(!this.active)return false;
  const channels=inputs[0];if(!channels?.length)return true;
  for(let i=0;i<channels[0].length;i++){
   let x=0;for(const c of channels)x+=c[i]||0;
   x=Math.max(-1,Math.min(1,x/channels.length));
   this.view.setInt16(this.used*2,Math.round(x*(x<0?32768:32767)),true);
   this.used++;this.samples++;
   if(this.used===2400)this.flush();
   if(this.samples>=1440000){this.finish('limit');return false;}
  }
  return true;
 }
}
registerProcessor('sho-voice-pcm-v1',ShoVoicePcmProcessor);
