/* Explicit fixed-sample test. Existing shared auth; no microphone, storage or auto retry. */
(function(){
'use strict';
const server='https://vhsrupphzcjkdrusonzh.supabase.co',cfg=window.HH_CENTRAL_VAULT,$=id=>document.getElementById(id);
let client=null,lastOwner='',ready=false,checking=false,attempted=false,context=null,player=null,ctrl=null,epoch=0,active=false,paused=false,firstMs=null,t0=0,settled=null;
const status=t=>{$('status').textContent=t};
const profileOK=()=>localStorage.getItem('hh-profile')!=='m';
try{if(window.supabase&&cfg?.publishableKey&&new URL(cfg.supabaseUrl).origin===server)client=window.supabase.createClient(server,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,flowType:'implicit'}})}catch{}
function sync(){$('check').disabled=active||checking||attempted;$('play').disabled=active||checking||attempted||!ready||!$('consent').checked||!profileOK();$('pause').disabled=!active||!context;$('pause').textContent=paused?'Folytatás':'Szünet';$('stop').disabled=!active;}
async function identity(){if(!profileOK())throw Error('A pilot csak Zsolt profilján érhető el.');const s=(await client?.auth.getSession())?.data?.session;if(!s?.access_token||!s.user?.id)throw Error('Jelentkezz be a Family Guardban.');const u=(await client.auth.getUser(s.access_token))?.data?.user;if(u?.id!==s.user.id)throw Error('A bejelentkezés nem igazolható.');return s}
async function request(data,session,signal){const r=await fetch(server+'/functions/v1/sho-signature-readback-v4',{method:'POST',headers:{apikey:cfg.publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},redirect:'error',cache:'no-store',signal,body:JSON.stringify(data)});if(!r.ok){let code='narration_unavailable';try{code=String((await r.json()).error||code).slice(0,100)}catch{}throw Error('HTTP '+r.status+' · '+code)}return r}
function report(m){const first=m.firstScheduledAudioTime;if(firstMs===null&&first!==null)firstMs=performance.now()-t0+Math.max(0,first-(context?.currentTime||0))*1000;
 $('metrics').textContent=['Első ütemezett hang: '+(firstMs===null?'…':(firstMs/1000).toFixed(2)+' mp'),'Ütemezési megszakadások: '+m.scheduledUnderruns,'Ütemezési rések: '+m.scheduledGapSeconds.toFixed(2)+' mp','Beérkezett hang: '+(m.frames/24000).toFixed(2)+' mp',settled?'Szerveroldali használat: '+settled.usageSeconds+' mp · rögzítve':''].filter(Boolean).join('\n')}
function stop(message){epoch++;ctrl?.abort();ctrl=null;player?.clear();player=null;if(context){void context.close().catch(()=>{});context=null}active=false;paused=false;sync();if(message)status(message)}
async function consume(response,id,requestId){
 if(!response.body||!response.headers.get('content-type')?.includes('application/x-ndjson'))throw Error('stream_unavailable');
 const reader=response.body.getReader(),decoder=new TextDecoder();let pending='',accepted=false,complete=null,bytes=0;
 const line=raw=>{
  if(!raw.trim())return;
  if(id!==epoch||ctrl.signal.aborted||!profileOK())throw Error('cancelled');
  const e=JSON.parse(raw);if(e.requestId!==requestId||complete)throw Error('stream_identity_mismatch');
  if(e.type==='error')throw Error(String(e.error||'stream_failed').slice(0,100));
  if(e.type==='accepted'&&!accepted&&e.format==='pcm_s16le'&&e.sampleRate===24000){accepted=true;return}
  if(!accepted)throw Error('stream_not_accepted');
  if(e.type==='audio'){
   if(typeof e.pcm!=='string'||e.pcm.length>1600000)throw Error('invalid_pcm');
   const b=Uint8Array.from(atob(e.pcm),x=>x.charCodeAt(0));
   if(!b.length||b.length%2||bytes+b.length>2880000)throw Error('invalid_pcm');
   bytes+=b.length;player.append(b);if(!paused)status('Rebel Léna · folyamatos AI-hang');return;
  }
  if(e.type==='complete'&&e.transcriptExact===true&&e.sessionClosed===true&&e.usageRecordSaved===true&&Number.isFinite(e.usageSeconds)&&e.usageSeconds>=0&&e.usageSeconds<=60&&bytes>=4800&&Number.isFinite(e.audioSeconds)&&Math.abs(bytes/48000-e.audioSeconds)<.001){complete=e;return}
  throw Error('stream_invalid_event');
 };
 try{for(;;){const {done,value}=await reader.read();if(done)break;pending+=decoder.decode(value,{stream:true});if(pending.length>3000000)throw Error('stream_oversized');let i;while((i=pending.indexOf('\n'))>=0){line(pending.slice(0,i));pending=pending.slice(i+1)}}
  pending+=decoder.decode();if(pending.trim())line(pending);if(!complete)throw Error('stream_incomplete');return complete;
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
$('consent').onchange=sync;
$('check').onclick=async()=>{if(checking||attempted)return;checking=true;ready=false;lastOwner='';sync();status('Ellenőrzés…');try{
 const s=await identity(),r=await request({action:'status',profile:'z'},s,AbortSignal.timeout(30000)),d=await r.json();
 if(d.service!=='sho-signature-readback-v4'||d.enabled!==true||d.profile!=='z'||d.inferenceCalls!==0||typeof d.sample!=='string'||!profileOK())throw Error('A pilot nem elérhető.');
 lastOwner=s.user.id;ready=true;$('sample').textContent=d.sample;status('A hangpróba indítható. A kreditkapu indításkor ellenőriz.');
 }catch(e){status(String(e.message).slice(0,180))}finally{checking=false;sync()}};
$('play').onclick=async()=>{
 if(!ready||attempted||!$('consent').checked||!profileOK())return;
 attempted=true;active=true;paused=false;firstMs=null;settled=null;const id=++epoch;t0=performance.now();sync();status('Kapcsolódás Léna hangjához…');
 try{
  const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext||!window.SHOAdaptiveReadback)throw Error('audio_unavailable');
  context=new AudioContext();await context.resume();if(id!==epoch)return;
  player=window.SHOAdaptiveReadback.createPlayer(context,{maxQueuedSeconds:61,onMetric:report});
  ctrl=new AbortController();const timeout=setTimeout(()=>ctrl?.abort(),115000);
  try{
   const s=await identity();if(id!==epoch||s.user.id!==lastOwner)throw Error('session_changed');
   const requestId=crypto.randomUUID(),r=await request({action:'audition',profile:'z',requestId,consent:true},s,ctrl.signal);
   settled=await consume(r,id,requestId);if(id!==epoch)return;player.finish();report(player.metrics());
  }finally{clearTimeout(timeout)}
  while(id===epoch&&player.queued()>.01){await new Promise(r=>setTimeout(r,80))}
  if(id!==epoch)return;report(player.metrics());status('Felolvasás befejezve · szerveroldali lezárás igazolt. Értékeld a hallott hangot.');
  active=false;paused=false;ctrl=null;player=null;await context.close().catch(()=>{});context=null;sync();
 }catch(e){if(id===epoch)stop('A hangpróba megszakadt: '+String(e.message).slice(0,140)+'. Automatikus ismétlés nincs.')}
};
$('pause').onclick=async()=>{if(!active||!context)return;try{if(paused){await context.resume();paused=false;status('Rebel Léna · AI-felolvasás')}else{await context.suspend();paused=true;status('Szüneteltetve')}sync()}catch{stop('A hanglejátszás megszakadt.')}};
$('stop').onclick=()=>stop('A hangpróbát leállítottad. Automatikus ismétlés nincs.');
client?.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||(lastOwner&&session?.user?.id!==lastOwner)){ready=false;stop('Bejelentkezés megváltozott.')}});
window.addEventListener('pagehide',()=>stop());window.addEventListener('storage',e=>{if(!e.key||e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785'){ready=false;stop('Profil vagy munkamenet megváltozott.')}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('A hangpróbát leállítottuk a háttérbe váltáskor.')});sync();
})();
