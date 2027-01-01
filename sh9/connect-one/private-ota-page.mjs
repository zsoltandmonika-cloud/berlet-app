import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {projectPrivateOtaOffer,projectPrivateOtaTicket,requestPrivateOtaTicket} from './private-ota-client.mjs';
const status=document.getElementById('ota-status'),start=document.getElementById('ota-start'),ready=document.getElementById('ota-ready');
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const decodePayload=token=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}};
const authKey='hh-guardian-family-auth-v785';
let identity=null;
function sameSession(token){
 const claims=decodePayload(token);
 return !!identity&&claims?.sub===identity.ownerId&&claims?.session_id===identity.sessionId&&claims.exp>Date.now()/1000;
}
function currentSession(){
 try{return profile()===identity?.profile&&sameSession(JSON.parse(localStorage.getItem(authKey))?.access_token)}
 catch{return false}
}
let getSession,pending=null,result=null,epoch=0,controller=null,expiryTimer=null;
function reset(){
 ++epoch;controller?.abort();controller=null;pending=null;result=null;clearTimeout(expiryTimer);
 ready.hidden=true;ready.removeAttribute('href');
}
function failure(){reset();status.textContent='Nincs jóváhagyott privát frissítés, vagy lejárt a jogosultság. Próbáld újra a HH One alkalmazásban.'}
window.__shoPrivateOtaTakeResult=request=>{
 if(!pending||request!==pending.request||!result)return null;
 if(!currentSession()){invalidateSession();return null}
 if(Date.now()>=result.expiresAt){failure();return null}
 const value=JSON.stringify(result);reset();status.textContent='A HH One ellenőrzi a csomagot. A telepítéshez Android-jóváhagyás szükséges.';return value;
};
let invalidated=false;
function invalidateSession(){
 invalidated=true;
 reset();
 getSession=null;identity=null;
 start.removeAttribute('href');
 start.setAttribute('aria-disabled','true');
 status.textContent='Megváltozott a profil vagy a bejelentkezés. Nyisd meg újra a frissítést a HH One alkalmazásban.';
}
window.addEventListener('storage',event=>{
 if(event.key===null||event.key==='hh-profile'||event.key===authKey)invalidateSession();
});
window.addEventListener('pagehide',reset);
window.addEventListener('sho-private-ota-offer',async event=>{
 if(!getSession)return;
 if(!currentSession()){invalidateSession();return}
 const offer=projectPrivateOtaOffer(event.detail,profile());if(!offer){failure();return}
 reset();pending=offer;const run=epoch;controller=new AbortController();
 status.textContent='Privát jogosultság ellenőrzése…';
 try{
  const first=await getSession(offer.profile);if(run!==epoch||!first||!sameSession(first.accessToken))throw Error('session');
  const raw=await requestPrivateOtaTicket({offer,session:first,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
  if(run!==epoch)return;
  const ticket=projectPrivateOtaTicket(raw,offer,Date.now());
  const last=await getSession(offer.profile);
  if(run!==epoch)return;
  if(!ticket||!last||!currentSession()||last.ownerId!==first.ownerId||last.sessionId!==first.sessionId||profile()!==offer.profile||ticket.expiresAt<=Date.now())throw Error('session');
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
 const client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:authKey,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 const read=createExistingShoSessionReader({client,currentProfile:profile,decodePayload});
 const owner=profile();
 const initial=await read(owner);
 if(!initial||invalidated)throw Error('auth');
 identity={profile:owner,ownerId:initial.ownerId,sessionId:initial.sessionId};
 if(!currentSession()){invalidateSession();return}
 client.auth.onAuthStateChange((event,session)=>{
  if(event==='SIGNED_OUT'||!sameSession(session?.access_token))invalidateSession();
 });
 if(invalidated)return;
 getSession=read;
 start.href='healthhubconnect://private-ota-start';start.removeAttribute('aria-disabled');status.textContent='A meglévő SHO-bejelentkezés ellenőrizve. A HH One alkalmazásban indítsd a keresést.';
}
boot().catch(()=>{status.textContent='A meglévő SHO-bejelentkezés szükséges. Nyisd meg a HH One alkalmazásból.'});
