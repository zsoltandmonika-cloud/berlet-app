import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {projectPrivateOtaOffer,projectPrivateOtaTicket,requestPrivateOtaTicket} from './private-ota-client.mjs';
const status=document.getElementById('ota-status'),start=document.getElementById('ota-start'),ready=document.getElementById('ota-ready');
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const decodePayload=token=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}};
let getSession,pending=null,result=null,epoch=0,controller=null,expiryTimer=null;
function reset(){
 ++epoch;controller?.abort();controller=null;pending=null;result=null;clearTimeout(expiryTimer);
 ready.hidden=true;ready.removeAttribute('href');
}
function failure(){reset();status.textContent='Nincs jóváhagyott privát frissítés, vagy lejárt a jogosultság. Próbáld újra a HH One alkalmazásban.'}
window.__shoPrivateOtaTakeResult=request=>{
 if(!pending||request!==pending.request||!result||profile()!==pending.profile||Date.now()>=result.expiresAt)return null;
 const value=JSON.stringify(result);reset();status.textContent='A HH One ellenőrzi a csomagot. A telepítéshez Android-jóváhagyás szükséges.';return value;
};
window.addEventListener('pagehide',reset);
window.addEventListener('sho-private-ota-offer',async event=>{
 if(!getSession)return;
 const offer=projectPrivateOtaOffer(event.detail,profile());if(!offer){failure();return}
 reset();pending=offer;const run=epoch;controller=new AbortController();
 status.textContent='Privát jogosultság ellenőrzése…';
 try{
  const first=await getSession(offer.profile);if(run!==epoch||!first)throw Error('session');
  const raw=await requestPrivateOtaTicket({offer,session:first,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
  const ticket=projectPrivateOtaTicket(raw,offer,Date.now());
  const last=await getSession(offer.profile);
  if(run!==epoch)return;
  if(!ticket||!last||last.ownerId!==first.ownerId||last.sessionId!==first.sessionId||profile()!==offer.profile||ticket.expiresAt<=Date.now())throw Error('session');
  result=ticket;ready.href='healthhubconnect://private-ota-ready?request='+encodeURIComponent(offer.request);ready.hidden=false;
  status.textContent='Jóváhagyott frissítés: v'+ticket.version+'. Folytatás a HH One alkalmazásban.';
  expiryTimer=setTimeout(()=>{if(run===epoch)failure()},Math.max(0,ticket.expiresAt-Date.now()));
  // No bearer or ticket is ever placed in a URL. Native consumes the result
  // via its exact-document, one-use callback. The visible anchor is fallback.
  location.href=ready.href;
 }catch{if(run===epoch)failure()}
});
async function boot(){
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||cfg.supabaseUrl!=='https://vhsrupphzcjkdrusonzh.supabase.co'||!cfg.publishableKey||!window.supabase?.createClient||!profile())throw Error('setup');
 const client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 getSession=createExistingShoSessionReader({client,currentProfile:profile,decodePayload});
 if(!await getSession(profile()))throw Error('auth');
 start.href='healthhubconnect://private-ota-start';start.removeAttribute('aria-disabled');status.textContent='A meglévő SHO-bejelentkezés ellenőrizve. A HH One alkalmazásban indítsd a keresést.';
}
boot().catch(()=>{status.textContent='A meglévő SHO-bejelentkezés szükséges. Nyisd meg a HH One alkalmazásból.'});
