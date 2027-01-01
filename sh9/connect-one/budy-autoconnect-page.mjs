import {LIVE_CONFIG} from './live-config.mjs?v=20270101-autoconnect';
import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {projectBudyAutoOffer,claimBudyAutoConnect} from './budy-autoconnect-v1.mjs?v=1';
const status=document.getElementById('budy-auto-status');
const authKey='hh-guardian-family-auth-v785';
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const decodePayload=token=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}};
let read=null,identity=null,offer=null,result=null,controller=null,started=false,terminal=false,timer=null;
function paint(text,state){status.textContent=text;status.dataset.state=state}
function current(){
 try{
  const c=decodePayload(JSON.parse(localStorage.getItem(authKey))?.access_token);
  return !!identity&&profile()===identity.profile&&c?.sub===identity.ownerId&&c?.session_id===identity.sessionId&&c.exp>Date.now()/1000;
 }catch{return false}
}
function clear(){
 controller?.abort();controller=null;result=null;clearTimeout(timer);timer=null;
}
function fail(text){
 if(terminal)return;terminal=true;clear();offer=null;
 paint(text,'failed');
}
window.__shoBudyAutoTake=requestId=>{
 if(terminal||!offer||requestId!==offer.requestId||!result||!current())return null;
 const value=JSON.stringify(result);result=null;return value;
};
window.addEventListener('storage',e=>{if(e.key===null||e.key==='hh-profile'||e.key===authKey&&!current())fail('A SHO-bejelentkezés vagy a profil megváltozott. Indítsd újra az AutoConnectet.')});
window.addEventListener('pagehide',()=>{terminal=true;clear();offer=null});
function onNativeResult(detail){
 if(terminal||!offer||detail?.requestId!==offer.requestId)return;
 if(detail.connected===true&&current()){
  terminal=true;clear();offer=null;paint('✓ BUDY Connected · sikeres párosítás','connected');
 }else fail('A natív párosítás nem sikerült. A korábbi értesítések változatlanok.');
}
window.addEventListener('sho-budy-auto-result',e=>onNativeResult(e.detail));
window.addEventListener('sho-budy-auto-error',e=>{
 const code=e.detail?.reason;
 const text=code==='permission_denied'?'Az Android értesítési engedélye szükséges.':code==='firebase_unavailable'?'A natív Firebase-regisztráció nem érhető el.':code==='profile_unavailable'?'A telefonprofil nem azonos a SHO-profillal.':'A natív AutoConnect nem érhető el.';
 fail(text);
});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function start(raw){
 if(!read||started||terminal)return;
 const projected=projectBudyAutoOffer(raw,profile());
 if(!projected||!current()){fail('A telefonprofil és a SHO-bejelentkezés ellenőrzése sikertelen.');return}
 started=true;clearTimeout(timer);timer=null;delete window.__shoBudyAutoOffer;offer=projected;controller=new AbortController();
 document.documentElement.dataset.owner=offer.profile;
 paint('A biztonságos párosítás folyamatban…','connecting');
 // Bounded polling only for the race between the browser keepalive POST and
 // Android opening this exact document. Never retry a consumed grant.
 try{
  const signal=controller.signal;
  for(let i=0;i<8;i++){
   if(signal.aborted||terminal||!current())throw Error('session_changed');
   const session=await read(offer.profile);
   if(!session||session.ownerId!==identity.ownerId||session.sessionId!==identity.sessionId||!current())throw Error('session_changed');
   const claim=await claimBudyAutoConnect({offer,session,signal:AbortSignal.any([signal,AbortSignal.timeout(7000)])});
   if(signal.aborted||terminal||!current())throw Error('session_changed');
   if(claim.state==='pending'){await wait(1100);continue}
   result=claim;
   paint('A HH One ellenőrzi a natív kapcsolatot…','connecting');
   timer=setTimeout(()=>fail('A natív visszaigazolás nem érkezett meg.'),45000);
   // No code, proof or token in the URL. The native bridge consumes the
   // result once from this exact document, with its own pending request ID.
   location.href='healthhubconnect://budy-auto-ready?request='+encodeURIComponent(offer.requestId);
   return;
  }
  fail('A párosítási kérés lejárt vagy nem érkezett meg. Indítsd újra az AutoConnectet.');
 }catch(e){if(!terminal)fail(e?.message==='session_changed'?'A SHO-bejelentkezés megváltozott.':'A párosítási jogosultság nem érhető el. Ellenőrizd a profilhoz tartozó SHO Push kapcsolatot.')}
}
window.addEventListener('sho-budy-auto-offer',e=>void start(e.detail));
async function boot(){
 if(LIVE_CONFIG.budyAutoConnectEnabled!==true)throw Error('disabled');
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||cfg.supabaseUrl!=='https://vhsrupphzcjkdrusonzh.supabase.co'||!cfg.publishableKey||!window.supabase?.createClient||!profile())throw Error('auth');
 const client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:authKey,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 const get=createExistingShoSessionReader({client,currentProfile:profile,decodePayload});
 const p=profile(),initial=await get(p);
 if(terminal)return;
 if(!initial)throw Error('auth');
 identity={profile:p,ownerId:initial.ownerId,sessionId:initial.sessionId};
 if(!current())throw Error('auth');
 client.auth.onAuthStateChange((event,session)=>{
  const c=decodePayload(session?.access_token);
  if(event==='SIGNED_OUT'||event!=='INITIAL_SESSION'&&(c?.sub!==identity.ownerId||c?.session_id!==identity.sessionId))fail('A SHO-bejelentkezés megváltozott.');
 });
 read=get;
 if(window.__shoBudyAutoFailure){const reason=window.__shoBudyAutoFailure.reason;delete window.__shoBudyAutoFailure;fail(reason==='permission_denied'?'Az Android értesítési engedélye szükséges.':reason==='firebase_unavailable'?'A natív Firebase-regisztráció nem érhető el.':'A natív AutoConnect nem érhető el.');return}
 if(window.__shoBudyAutoOffer)void start(window.__shoBudyAutoOffer);
 else timer=setTimeout(()=>{if(!started)fail('Az AutoConnect csak a HH One alkalmazásból, érvényes párosítási kéréssel indítható.')},30000);
}
boot().catch(()=>fail('A HH One alkalmazás meglévő SHO-bejelentkezése és az AutoConnect tesztmód szükséges.'));
