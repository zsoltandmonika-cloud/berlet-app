// Local-only diagnostic; no provider, auth, upload, persistent audio, or playback.
import {startVoiceCapture} from './voice-input-capture-v1.mjs';
const $=id=>document.getElementById(id);
const approvedHost=location.origin==='https://zsoltandmonika-cloud.github.io'&&location.pathname==='/berlet-app/sh9/voice-lab/voice-input-device-qa-v1.html';
const local=globalThis.isSecureContext&&(['localhost','127.0.0.1','[::1]'].includes(location.hostname)||approvedHost);
let active=null,bytes=0,peak=0;
function phase(name,message){
 $('state').dataset.phase=name;$('state').textContent=message;
 $('start').disabled=!local||!!active;
 $('stop').disabled=name!=='recording';
 $('cancel').disabled=!active;
}
function metrics(level=0){
 $('bytes').textContent=String(bytes);$('seconds').textContent=(bytes/48000).toFixed(2);
 $('peak').textContent=(peak*100).toFixed(1);$('level').value=level;
}
function cancel(){
 const item=active;if(!item)return;
 active=null;item.controller.abort();item.capture?.cancel();bytes=0;peak=0;metrics();
 phase('cancelled','Megszakítva. Mikrofon elengedve; a minták törölve.');
}
async function start(){
 if(!local||active)return;
 const item={controller:new AbortController(),capture:null};active=item;bytes=0;peak=0;metrics();
 phase('permission','Mikrofonengedély ellenőrzése…');
 try{
  item.capture=await startVoiceCapture({signal:item.controller.signal,onChunk(chunk){
   if(active!==item){chunk.fill(0);return}
   try{
    const view=new DataView(chunk.buffer,chunk.byteOffset,chunk.byteLength);let level=0;
    for(let i=0;i<view.byteLength;i+=2)level=Math.max(level,Math.abs(view.getInt16(i,true))/32768);
    bytes+=chunk.byteLength;peak=Math.max(peak,level);metrics(level);
   }finally{chunk.fill(0)}
  }});
  if(active!==item){item.capture.cancel();return}
  phase('recording','Hallgatlak… Beszélj, majd nyomd meg a Befejezés gombot.');
  const result=await item.capture.finished;
  if(active!==item)return;
  active=null;metrics();
  const ok=result.bytes===bytes&&bytes>=4800&&peak>0;
  phase(ok?'pass':'no-signal',ok?'PASS – PCM hangminták érkeztek, a mikrofon leállt.':'Nincs értékelhető jel. Ellenőrizd a mikrofont.');
 }catch(e){
  if(active!==item)return;
  active=null;item.controller.abort();item.capture?.cancel();metrics();
  const code=e?.name==='NotAllowedError'?'microphone_permission_denied':e?.message;
  const allowed=['microphone_permission_denied','voice_capture_unavailable','voice_sample_rate_unsupported','voice_microphone_ended','voice_stop_timeout','voice_processor_failed'];
  phase('error','Hiba: '+(allowed.includes(code)?code:'voice_capture_failed'));
 }
}
$('start').onclick=start;
$('stop').onclick=()=>{const item=active;if(item?.capture){phase('stopping','Felvétel lezárása…');void item.capture.stop().catch(()=>{})}};
$('cancel').onclick=cancel;
window.addEventListener('pagehide',cancel);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
phase(local?'idle':'blocked',local?'Készen áll. Indítsd el a mikrofont.':'A diagnosztika csak helyi localhost vagy a jóváhagyott SHO HTTPS tesztoldalon futtatható.');
