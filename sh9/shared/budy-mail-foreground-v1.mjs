import {mountBudyIndicator} from './budy-mail-indicator-v1.mjs';
import {attachBudyRelay,eventHash} from './budy-mail-handoff-v1.mjs';
export const BUDY_FOREGROUND_ENABLED=false;
// Release gate is coordinated with service worker and private runtime schema.
// No new subscription, persistent polling, or custom foreground audio on Web Push.
export function startBudyForeground({win=window,doc=document,profile,getClient,enabled=BUDY_FOREGROUND_ENABLED,onOpen=null}={}){
 if(!enabled||!win.navigator?.serviceWorker||typeof profile!=='function'||typeof getClient!=='function')return ()=>{};
 const base=new URL('./',import.meta.url),assets=new URL('../assets/',base);
 const css=doc.createElement('link');css.rel='stylesheet';css.href=new URL('budy-mail-indicator-v1.css',base).href;doc.head.append(css);
 let disposed=false,assetReady=false;
 const avatarUrl=new URL('budy-postman.webp',assets).href,soundUrl=new URL('budy-mail-chime-loud.wav',assets).href;
 const probe=new win.Image();probe.onload=()=>{if(!disposed)assetReady=true};probe.src=avatarUrl;
 const eligibility=async({profile:p,eventId})=>{
  if(disposed||profile()!==p||!assetReady)return false;
  const api=await getClient();const r=await api.budyIndicator(p,{eventId});return !disposed&&profile()===p&&r.enabled===true;
 };
 const indicator=mountBudyIndicator({win,doc,profile,avatarUrl,soundUrl,enabled:()=>!disposed&&assetReady,soundEnabled:()=>false,authorize:eligibility,
  openMessage:async request=>{
   if(!await eligibility(request))return false;
   if(typeof onOpen==='function')return await onOpen(request)===true;
   const target=new URL('../connect-one/live.html',base);target.hash=eventHash(request.eventId).slice(1);
   // A same-document fragment must trigger initial boot instead of remaining inert.
   if(win.location.pathname===target.pathname&&win.location.origin===target.origin&&win.location.search===target.search){win.location.replace(target.href);win.location.reload()}
   else win.location.assign(target.href);
   return true;
  }
 });
 const detach=attachBudyRelay({serviceWorker:win.navigator.serviceWorker,indicator});
 const reset=()=>indicator.reset();
 const storage=e=>{if(e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785'||e.key===null)reset()};
 win.addEventListener('storage',storage);win.addEventListener('healthhub:profile-changed',reset);
 const dispose=()=>{if(disposed)return;disposed=true;detach();indicator.dispose();css.remove();win.removeEventListener('storage',storage);win.removeEventListener('healthhub:profile-changed',reset);win.removeEventListener('pagehide',dispose)};
 win.addEventListener('pagehide',dispose,{once:true});return dispose;
}
