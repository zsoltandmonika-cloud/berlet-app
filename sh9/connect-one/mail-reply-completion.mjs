// Optional local completion feedback. No send capability, provider call or retry.
// TADA notes follow the existing Family Hub success melody.
export function createReplyCompletion({win=globalThis,profile,isActive=()=>true}={}){
 let audio=null,finished=false;
 function dispose(){const a=audio;audio=null;try{Promise.resolve(a?.close()).catch(()=>{})}catch{}}
 function volume(){
  if(!['z','m'].includes(profile))return 0;
  try{
   const s=JSON.parse(win.localStorage?.getItem('sho-sound-studio-v1:'+profile)||'null');
   if(s?.v===1&&s.muted===true)return 0;
   return s?.v===1&&typeof s.master==='number'&&Number.isFinite(s.master)?Math.max(0,Math.min(100,s.master))/100:1;
  }catch{return 0}
 }
 function prepare(){if(finished||audio||volume()<=0)return;try{
  const AC=win.AudioContext||win.webkitAudioContext;if(typeof AC!=='function')return;
  audio=new AC();Promise.resolve(audio.resume()).catch(()=>{});
 }catch{dispose()}}
 function complete(){
  if(finished||!isActive()||win.document?.hidden){dispose();return false}
  finished=true;
  try{win.navigator?.vibrate?.(35)}catch{}
  const level=volume(),a=audio;
  if(!a||a.state!=='running'||level<=0){dispose();return true}
  try{
   const t=a.currentTime+.02;
   [523.25,659.26,783.99,1046.5].forEach((hz,i)=>{
    const osc=a.createOscillator(),gain=a.createGain(),start=t+i*.105;
    osc.type='sine';osc.frequency.setValueAtTime(hz,start);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(Math.max(.00011,.085*level),start+.014);
    gain.gain.exponentialRampToValueAtTime(.0001,start+.22);
    osc.connect(gain);gain.connect(a.destination);osc.start(start);osc.stop(start+.23);
   });
   win.setTimeout(dispose,1250);
  }catch{dispose()}
  return true;
 }
 return {prepare,complete,dispose};
}
