// SHO home only. Reuses the existing authenticated Connect One read client and
// native event-fragment handoff; no Connect One source changes or calendar cache.
import {readLauncherUnread,unreadBadgeText} from './connect-one/launcher-unread-cache.mjs?v=1';
import {LIVE_CONFIG} from './connect-one/live-config.mjs?v=20261228-combined-rc1';
import {createConnectOneClient} from './connect-one/live-client.mjs?v=20261228-outlook-folders-bootfix-2';
import {createExistingShoSessionReader} from './connect-one/sho-session-reader.mjs';
import {AGENDA,collectNextEvent,eventAlive,eventLabel,eventHref} from './launcher-next-event-model.mjs?v=1';
const AUTH_KEY='hh-guardian-family-auth-v785',PROFILE_KEY='hh-profile',LANG_KEY='sh9-language-v1';
const currentProfile=()=>{try{const p=localStorage.getItem(PROFILE_KEY);return ['m','z'].includes(p)?p:null}catch{return null}};
const language=()=>{try{return localStorage.getItem(LANG_KEY)==='en'?'en':'hu'}catch{return 'hu'}};
const decodePayload=token=>{try{return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}};
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('setup_failed'));document.head.append(s)})}
export function attachNextEvent({card,value,sub,getRuntime,win=window,doc=document,profile=currentProfile,lang=language,now=()=>Date.now(),unreadBadge=null}){
 let generation=0,controller=null,expiryTimer=null,retryTimer=null,rendered=null,session=null,sessionProfile=null,runtimePromise=null,unreadTimer=null;
 function hideUnread(){win.clearTimeout(unreadTimer);unreadTimer=null;if(unreadBadge){unreadBadge.hidden=true;unreadBadge.textContent='';unreadBadge.removeAttribute('aria-label');unreadBadge.removeAttribute('title')}}
 function paintUnread(p,verified){
  hideUnread();if(!unreadBadge)return;
  let snapshot;try{snapshot=readLauncherUnread(win.sessionStorage,p,verified,now())}catch{return}
  const label=unreadBadgeText(snapshot?.count);if(!label)return;
  unreadBadge.dataset.profile=p;unreadBadge.textContent=label;
  const title=tr('Legutóbbi olvasatlan beérkezett levelek: ','Last observed unread inbox messages: ')+snapshot.count;
  unreadBadge.setAttribute('aria-label',title);unreadBadge.title=title;unreadBadge.hidden=false;
  unreadTimer=win.setTimeout(hideUnread,snapshot.remainingMs);
 }
 const tr=(hu,en)=>lang()==='en'?en:hu;
 function paint(title,detail,status='pending',href=AGENDA){
  value.textContent=title;sub.textContent=detail;card.dataset.status=status;
  card.setAttribute('href',href);card.setAttribute('aria-label',tr('Naptár','Calendar')+' · '+title+' · '+detail);
  card.removeAttribute('title');
 }
 function invalidate(){
  hideUnread();generation++;controller?.abort();controller=null;win.clearTimeout(expiryTimer);win.clearTimeout(retryTimer);expiryTimer=null;retryTimer=null;rendered=null;session=null;sessionProfile=null;
  paint('SHO Calendar',tr('Agenda megnyitása','Open agenda'));
 }
 function show(item,p){
  win.clearTimeout(expiryTimer);rendered={item,p};
  paint(eventLabel(item.event,lang()),item.event.title||tr('Esemény','Event'),'ready',eventHref(item,p));
  card.setAttribute('title',item.event.title||tr('Esemény','Event'));
  const due=item.event.allDay===true?60000:Math.max(1,Date.parse(item.event.end)-now());
  expiryTimer=win.setTimeout(()=>{if(!doc.hidden){if(profile()===p&&eventAlive(item.event,now()))show(item,p);else void refresh()}},Math.min(due,300000));
 }
 function schedule(delay=300000){win.clearTimeout(retryTimer);retryTimer=win.setTimeout(()=>{if(!doc.hidden)void refresh()},delay)}
 function authChanged(event,next){
  if(event==='SIGNED_OUT'||event==='USER_UPDATED'||(session&&next&&decodePayload(next.access_token)?.session_id!==session.sessionId)){
   invalidate();if(!doc.hidden&&event!=='SIGNED_OUT')schedule(1000);
  }else if(event==='SIGNED_IN'&&!session&&!controller&&!doc.hidden)schedule(1000);
 }
 async function refresh(){
  invalidate();const p=profile(),ticket=generation;
  if(doc.hidden||!p||LIVE_CONFIG.enabled!==true)return;
  controller=new AbortController();const signal=controller.signal;
  const timeout=win.setTimeout(()=>{if(ticket===generation)controller?.abort()},30000);
  const active=()=>ticket===generation&&profile()===p&&!doc.hidden&&!signal.aborted;
  try{
   runtimePromise??=getRuntime(authChanged).catch(e=>{runtimePromise=null;throw e});
   const runtime=await runtimePromise;
   if(!active())return;
   const first=await runtime.getSession(p);
   if(!active())return;
   if(!first){paint('SHO Calendar',tr('SHO-belépés szükséges','SHO sign-in required'));return}
   session=first;sessionProfile=p;paintUnread(p,first);
   const result=await collectNextEvent(runtime.api,p,{signal,now});
   const last=await runtime.getSession(p);
   if(!active())return;
   if(!last||last.ownerId!==first.ownerId||last.sessionId!==first.sessionId){hideUnread();throw Error('session_changed')}
   if(!result.complete)paint('SHO Calendar',tr('Részleges naptár · Agenda','Partial calendar · Agenda'),'error');
   else if(result.next)show(result.next,p);
   else paint('SHO Calendar',result.active?tr('Nincs esemény 31 napon belül','No event in the next 31 days'):tr('Nincs aktív naptárfiók','No active calendar accounts'));
  }catch{
   if(ticket===generation&&profile()===p&&!doc.hidden)paint('SHO Calendar',tr('Naptár átmenetileg nem elérhető','Calendar temporarily unavailable'),'error');
  }finally{
   win.clearTimeout(timeout);
   if(ticket===generation){controller=null;if(!doc.hidden)schedule()}
  }
 }
 const restart=()=>{invalidate();if(!doc.hidden)schedule(0)};
 win.addEventListener('sh9:profilechange',restart);
 win.addEventListener('hh-family-profile-changed',restart);
 win.addEventListener('healthhub:profile-changed',restart);
 win.addEventListener('storage',e=>{if(!e.key||e.key===PROFILE_KEY||e.key===AUTH_KEY)restart();else if(e.key===LANG_KEY)repaintLanguage()});
 function repaintLanguage(){if(session&&sessionProfile===profile())paintUnread(sessionProfile,session);else hideUnread();if(rendered&&rendered.p===profile()&&eventAlive(rendered.item.event,now()))show(rendered.item,rendered.p);else restart()}
 win.addEventListener('sh9:languagechange',repaintLanguage);
 win.addEventListener('pagehide',invalidate);
 win.addEventListener('pageshow',restart);
 doc.addEventListener('visibilitychange',restart);
 card.addEventListener('click',()=>{if(rendered&&(profile()!==rendered.p||!eventAlive(rendered.item.event,now())))invalidate()});
 restart();
 return {refresh,invalidate};
}
async function getRuntime(onAuthChanged){
 if(!window.HH_CENTRAL_VAULT)await loadScript('../healthhub/central-vault/config.js');
 if(!window.supabase?.createClient)await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js');
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||!cfg.supabaseUrl||!cfg.publishableKey||!window.supabase?.createClient)throw Error('setup_failed');
 const auth=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:AUTH_KEY,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 const getSession=createExistingShoSessionReader({client:auth,currentProfile,decodePayload});
 auth.auth.onAuthStateChange(onAuthChanged);
 // Same read client/config as Calendar. No write methods are called.
 return {getSession,api:createConnectOneClient({...LIVE_CONFIG,getSession})};
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 const card=document.getElementById('sh9CalendarCell'),value=document.getElementById('sh9CalendarValue'),sub=document.getElementById('sh9CalendarSub');
 const q=new URLSearchParams(location.search);
 if(card?.dataset.calendarSource==='connect-one'&&value&&sub&&q.get('sh9calendar')!=='1')attachNextEvent({card,value,sub,getRuntime,unreadBadge:document.getElementById('sh9ConnectOneUnread')});
}
