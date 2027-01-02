import {saveLauncherUnread,clearLauncherUnread} from './launcher-unread-cache.mjs?v=1';
import {attachMailPullRefresh,mergeRefreshedMail} from './mail-pull-refresh.mjs?v=20270101-pull-refresh';
import {validMailSearchQuery} from './mail-search-model.mjs?v=20270101-mail-window-search';
import {startBudyForeground} from '../shared/budy-mail-foreground-v1.mjs?v=1';
import {createBudySettingsPanel} from './budy-mail-settings-v1.mjs?v=20261231-test1';
import {consumeEventHash,projectResolvedMail} from '../shared/budy-mail-handoff-v1.mjs?v=1';
import {markOpenedMail} from './mail-open-read-v1.mjs?v=20261230-1';
import {attachSenderBrand} from './sender-brand-v1.mjs?v=20270102-pack08-brand1';
import {createAccountWorkspace,readWorkspaceFlag} from './account-workspace.mjs?v=20270102-1';
import {createOutlookFolderPanel} from './outlook-folder-panel.mjs?v=20261228-bootfix-2';
import {combineRecipientSources} from './recipient-sources.mjs';
import {createExistingDraftEditor} from './mail-existing-draft-editor.mjs?v=20261229-signature-3';
import {createCalendarFiles} from './calendar-file-panel.mjs';
import {projectCalendarPlaces} from './calendar-saved-places.mjs';
import {createCalendarEditor,createCalendarRsvp} from './calendar-full-editor.mjs?v=20270101-direct-create';
import {createDepartureActivation} from './calendar-departure-activation.mjs?v=20261228-3';
import {CALENDAR_ROUTE_RETURN_KEY,projectCalendarRouteReturn,routeMatchesEvent} from './calendar-travel.mjs?v=20261228-2';
import {createReminderEditor} from './calendar-reminder-editor.mjs?v=20261228-2';
import {createCalendarMap} from './calendar-event-map.mjs?v=20261228-map-frame-1';
import {DEFAULT_MAIL_NOTIFICATIONS,projectMailNotifications} from './mail-notification-preferences.mjs';
import {SMART_BUILTINS,SMART_ACCOUNT_LIMIT,connectionKey,projectSmartFolders,smartSources,mergeSmartSnapshots} from './smart-folders.mjs';
import {projectAccountPreferences} from './account-preferences.mjs';
import {orderAccounts,moveAccountOrder} from './account-order.mjs?v=20261228-1';
import {CALENDAR_ASSIGNEES,calendarEventLabelKey,defaultCalendarAssignee,defaultCalendarColor,projectCalendarLabel} from './calendar-labels.mjs?v=20261227-2';
import {calendarMonthGrid,calendarMonthWindow,calendarAgendaWindow,calendarMonthLabel,calendarTodayMonth,calendarTodayKey,calendarShiftMonth,calendarEventDayKey,calendarEventOccursOn,calendarEventAgendaDay,calendarAgendaEnd,calendarAgendaPage} from './calendar-overview.mjs?v=20261231-annual-agenda';
import {hungarianHolidayDay,shiftHolidayDate,annualScheduleVerified,familyCelebrationsForDay} from './calendar-holiday.mjs?v=1';
import {FAMILY_TABLE,familyDateInput,projectFamilyDates,familyDateMatches} from './calendar-family.mjs?v=1';
import {GMAIL_LABELS} from './gmail-folders.mjs';
import {createMailComposer} from './mail-compose.mjs?v=20270101-single-window-reply';
import {attachSmartComposeDialog} from './mail-smart-compose-dialog.mjs?v=1';
import {MAIL_FOLDERS,isProviderMailFolder,filterLoadedMail} from './mail-folders.mjs?v=20261228-bootfix-2';
import {downloadAttachment} from './mail-attachments.mjs';
import {createMailFrame,createPlainMailBody} from './mail-html-renderer.mjs?v=20261230-clickable-links-1';
import {createMailReaderFocus} from './mail-reader-focus.mjs?v=20261230-1';
// Separate opt-in read-only browser pilot. No live startup while LIVE_CONFIG is disabled.
import {LIVE_CONFIG} from './live-config.mjs?v=20270101-single-window-reply';
import {createConnectOneClient} from './live-client.mjs?v=20270101-smart-compose-integrated';
import {createExistingShoSessionReader,describeShoAuthStorage} from './sho-session-reader.mjs?v=20270102-storage-diagnostics';
import {consumeOAuthMessage} from './oauth-handoff.mjs';
import {isShoNativeContext,nativeReauthEligible,createShoNativeReauth} from './sho-native-session-recovery.mjs?v=20270102-recovery';
const main=document.getElementById('liveMain'), notice=document.getElementById('liveNotice');
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const language=()=>{try{return localStorage.getItem('sh9-language-v1')==='en'?'en':'hu'}catch{return 'hu'}};
// Native widget deep links arrive only in the URL fragment. Fragments are not sent
// to GitHub Pages or API servers; consume and erase the identifier before boot.
function consumeWidgetFragmentItem(){
 const match=/^#sho-co-item-([A-Za-z0-9_-]{1,2048})$/.exec(location.hash);
 if(!match)return null;
 try{
  const value=match[1].replace(/-/g,'+').replace(/_/g,'/');
  const raw=atob(value+'='.repeat((4-value.length%4)%4));
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
 }catch{return null}
 finally{try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}}
}
// Keep disabled until the private runtime resolver and end-to-end QA are ready.
const BUDY_EVENT_RESOLVER_ENABLED=false;
// Test pairing only: no exclusive native mail routing until physical UAT.
const BUDY_NATIVE_PAIRING_PILOT=true;
const initialBudyEvent=consumeEventHash({location,history});
const initialWidgetItem=consumeWidgetFragmentItem();
if(initialWidgetItem&&typeof initialWidgetItem==='object'&&!Array.isArray(initialWidgetItem))window.__shoNativeWidgetItem=initialWidgetItem;
const en=language()==='en',tr=(hu,english)=>en?english:hu;
const liveTabs=document.getElementById('liveTabs'),calendarHero=document.getElementById('liveCalendarHero');
// Keep the calendar-only hero above the global tabs; remove it on every exit.
new MutationObserver(()=>{if(!main.querySelector(':scope > .co-calendar-overview'))calendarHero.replaceChildren()}).observe(main,{childList:true});
function paintShell(p){
 document.documentElement.dataset.owner=p??'z';document.documentElement.lang=en?'en':'hu';
 const owner=document.getElementById('liveOwner');owner.textContent=p==='m'?'Mónika':p==='z'?'Zsolt':tr('Profil','Profile');owner.setAttribute('aria-label',tr('Profilváltás: ','Switch profile: ')+owner.textContent);
 document.getElementById('liveLanguage').textContent=en?'EN':'HU';
 document.getElementById('liveCalendarTitle').textContent=tr('Naptár és Agenda','Calendar and agenda');
 const dock=document.querySelector('.co-dock');dock.dataset.qlDockOwner=p??'z';
 if(en){for(const [role,label] of [['home','Home'],['ask','Ask Léna'],['notifications','Notifications']])dock.querySelector('[data-ql-dock-role="'+role+'"] span').textContent=label}
 for(const [view,label] of Object.entries({mail:'Mail',calendar:tr('Naptár','Calendar'),smart:tr('Smart mappák','Smart folders'),accounts:tr('Fiókok','Accounts')}))liveTabs.querySelector('[data-office-view="'+view+'"]').textContent=label;
}
function selectTab(view){for(const b of liveTabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.officeView===view))}
const labels={gmail:'Gmail',outlook:'Outlook',m365:'Microsoft 365'};
const node=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,action)=>{const b=node('button',text,'co-tool');b.type='button';b.onclick=action;return b};
const tapRow=(action,cls='co-item')=>{const b=node('button','',cls+' co-tap-row');b.type='button';b.onclick=action;return b};
const errors={authentication_required:'A meglévő SHO-bejelentkezés szükséges.',unauthorized_profile:'Nincs profiljogosultság.',session_changed:'A munkamenet megváltozott.',reauthentication_required:'A fiók újrahitelesítése szükséges.',oauth_not_configured:'A szolgáltatói OAuth nincs konfigurálva.',provider_permission_denied:'A szolgáltató megtagadta a hozzáférést.',insufficient_granted_scopes:'Hiányzik a szükséges szolgáltatói jogosultság.',provider_rate_limited:'A szolgáltatói kéréskorlát elérve.',rate_limited:'Túl sok kérés.',access_denied:'Az engedélyezés megszakadt.',message_too_large:'A levél túl nagy ehhez az olvasási pilothoz.',message_text_unavailable:'A szolgáltató nem adott támogatott levéltartalmat.',attachment_too_large:'A melléklet túllépi az 5 MiB-os pilotkorlátot.',unsupported_attachment:'Ez a melléklettípus még nem támogatott.',connection_not_found:'A fiók már nem található ebben a profilban.',connection_remove_failed:'A fiók eltávolítása nem sikerült.'};
function decodePayload(token){try{const segment=token.split('.')[1];return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(segment.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}}
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('setup_failed'));document.head.append(s)})}
function message(text){main.replaceChildren(node('p',text,'co-panel'))}
async function boot(){
 const p=profile();paintShell(p);
 if(LIVE_CONFIG.enabled!==true){notice.textContent=tr('ÉLES KAPCSOLAT NINCS AKTIVÁLVA','LIVE CONNECTION NOT ENABLED');message(tr('A Connect One az összevont élesítés után érhető el. Nincs mintaadat.','Connect One will be available after the coordinated release. No sample data.'));return}
 if(!p){message(errors.authentication_required);return}
 // Existing SHO Family Guard auth configuration and pinned SDK, loaded only when enabled.
 await loadScript('../../healthhub/central-vault/config.js');
 await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js');
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||!cfg.supabaseUrl||!cfg.publishableKey||!window.supabase?.createClient)throw Error('setup_failed');
 const authStorageState=()=>describeShoAuthStorage(()=>localStorage.getItem('hh-guardian-family-auth-v785'));
 const storageBeforeAuth=authStorageState();
 const nativeContext=isShoNativeContext(window);
 const auth=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false,...(nativeContext?{flowType:'pkce'}:{})}});
 let authFailure='missing';
 const getSession=createExistingShoSessionReader({client:auth,currentProfile:profile,decodePayload,onFailure:code=>{authFailure=code}});
 const reauth=createShoNativeReauth({client:auth,profile:p,currentProfile:profile,isNative:()=>isShoNativeContext(window),readExisting:getSession,navigate:url=>window.location.assign(url)});
 const api=createConnectOneClient({...LIVE_CONFIG,getSession,
  removeConnection:async({profile,provider,connectionId,signal})=>{
   if(signal?.aborted)throw Error('request_aborted');
   const {data,error}=await auth.rpc('sho_connect_one_remove_connection_v1',{p_profile:profile,p_provider:provider,p_connection_id:connectionId});
   if(error)throw Error('connection_remove_failed');
   return data;
  },
  getAccountOrder:async({profile,signal})=>{
   if(signal?.aborted)throw Error('request_aborted');
   const {data,error}=await auth.rpc('sho_connect_one_get_account_order_v1',{p_profile:profile});
   if(error)throw Error('account_order_unavailable');
   return data;
  },
  saveAccountOrder:async({profile,order,signal})=>{
   if(signal?.aborted)throw Error('request_aborted');
   const {data,error}=await auth.rpc('sho_connect_one_save_account_order_v1',{p_profile:profile,p_order:order});
   if(error)throw Error('account_order_save_failed');
   return data;
  }
 });
 let session=await getSession(p,{recover:true});
 // Keep the original deep link in memory during a user-triggered retry. Do not
 // reload, clear storage, auto-start OAuth, or use a widget lease as a login.
 while(!session&&profile()===p){
  const reason={missing:tr('Ebben a SHO alkalmazásban nem található a mentett munkamenet.','No saved session found in this SHO app.'),temporary:tr('A bejelentkezés ellenőrzése átmenetileg nem sikerült.','Session verification is temporarily unavailable.'),expired:tr('A munkamenet megújítása nem sikerült.','Could not renew the session.'),rejected:tr('A szerver nem fogadta el a mentett munkamenetet.','The server rejected the saved session.'),invalid:tr('A mentett munkamenet nem ellenőrizhető.','The saved session could not be verified.'),changed:tr('A munkamenet megváltozott.','The session changed.')};
  notice.textContent=tr('KAPCSOLAT ELLENŐRZÉSE','CHECKING CONNECTION');
  message(reason[authFailure]??reason.temporary);
  main.append(node('small','CO-AUTH-'+authFailure.toUpperCase(),'co-caption'));
  const storageLabels={absent:tr('hiányzik','absent'),present:tr('megtalálható','present'),incomplete:tr('hiányos','incomplete'),invalid:tr('érvénytelen formátum','invalid format'),unavailable:tr('nem olvasható','unavailable')};
  const diagnostic=node('details','','co-panel');diagnostic.append(node('summary',tr('Munkamenet diagnosztika','Session diagnostics')));
  diagnostic.append(node('p',tr('Tároló az SDK előtt: ','Storage before SDK: ')+storageLabels[storageBeforeAuth],'co-caption'),node('p',tr('Tároló az ellenőrzés után: ','Storage after verification: ')+storageLabels[authStorageState()],'co-caption'));
  let nativeMarker=false;try{nativeMarker=sessionStorage.getItem('hh-one-native-oauth-v1063')==='1'}catch{}
  diagnostic.append(node('p',tr('Natív bejelentkezési jelző: ','Native sign-in marker: ')+(nativeMarker?tr('aktív','active'):tr('nem aktív','inactive')),'co-caption'));
  main.append(diagnostic);
  await new Promise(resolve=>{
   const retry=button(tr('Újrapróbálás','Retry'),()=>{retry.disabled=true;resolve()});main.append(retry);
   if(nativeContext&&nativeReauthEligible(authFailure)){
    const feedback=node('p',tr('A HH One saját Google-bejelentkezése szükséges. A meglévő fiókok, widgetpárosítás és Dropbox-kapcsolat változatlanok.','The HH One app needs its own Google sign-in. Existing accounts, widget pairing and Dropbox connection are unchanged.'),'co-caption');
    const login=button(tr('🔐 SHO-bejelentkezés helyreállítása','🔐 Restore SHO sign-in'),async()=>{
     login.disabled=true;retry.disabled=true;
     const outcome=await reauth();
     if(outcome==='recovered'){resolve();return}
     feedback.textContent=outcome==='launched'?tr('A Google-belépés után válaszd a visszatérést a HH One-ba, majd nyisd meg újra a levelet.','After Google sign-in, return to HH One, then reopen the message.'):tr('A biztonságos belépés nem indult el. Próbáld újra.','Secure sign-in could not start. Try again.');
     login.disabled=false;retry.disabled=false;
    });main.append(feedback,login);
   }
  });
  if(profile()!==p)return;
  message(tr('Kapcsolat ellenőrzése…','Checking connection…'));
  session=await getSession(p,{recover:true});
 }
 if(!session||profile()!==p)return;
 const unreadStorage=(()=>{try{return window.sessionStorage}catch{return null}})();
 const invalidateLauncherUnread=()=>clearLauncherUnread(unreadStorage,p);
 notice.textContent='';liveTabs.hidden=false;
 let detachBudy=null,removeBudyHash=null,mailPagingCleanup=null;
 let epoch=0,controller=null,popup=null,detach=null,rows=[],smartRules=[],calendarLabels=new Map(),calendarLabelsLoaded=false;let orderBusy=false;
 let calendarOverviewMode='agenda',calendarOverviewMonth=calendarTodayMonth(),calendarSelectedDay=calendarTodayKey(),calendarAccountFilter='all',calendarDefaultKey='all',calendarDefaultPending=false,calendarEvents=[],calendarUnavailable=0;
 let familyDates=[],familyLoaded=false,familyBusy=false;
 let agendaStart='',agendaThrough='',agendaEnd='',agendaCleanup=null;
 const widgetParams=new URLSearchParams(location.search),nativePairMode=widgetParams.get('widgetPair')==='1';
 const requestedOfficeView=widgetParams.get('officeView');
 const switchView=['mail','calendar'].includes(requestedOfficeView)?requestedOfficeView:null;
 if(widgetParams.has('officeView')){try{const cleanUrl=new URL(location.href);cleanUrl.searchParams.delete('officeView');history.replaceState(history.state,'',cleanUrl.href)}catch{}}
 const nativeHome=widgetParams.get('widgetHome');
 const widgetHome=['mail','calendar'].includes(nativeHome)&&!nativePairMode?nativeHome:null;
 let departureReturn=null;
 if(widgetHome==='calendar'){
  try{
   const raw=sessionStorage.getItem(CALENDAR_ROUTE_RETURN_KEY);sessionStorage.removeItem(CALENDAR_ROUTE_RETURN_KEY);
   const route=raw&&raw.length<=3500?projectCalendarRouteReturn(JSON.parse(raw)):null;
   if(route&&route.event.profile===p&&route.event.ownerId===session.ownerId&&route.event.sessionId===session.sessionId&&!window.__shoNativeWidgetItem){
    departureReturn=route;window.__shoNativeWidgetItem={...route.event,kind:'calendar'};
   }
  }catch{}
 }
 let nativePairTicket=null,nativePairResult=null;
 const expandedAccounts=new Map(),overviewIdentities=new Map(),calendarHistorySuppressed=new Set(),mailHistorySuppressed=new Set();
 const clear=()=>{calendarHero.replaceChildren();mailPagingCleanup?.();mailPagingCleanup=null;detachBudy?.();detachBudy=null;removeBudyHash?.();removeBudyHash=null;agendaCleanup?.();agendaCleanup=null;departureReturn=null;epoch++;controller?.abort();controller=null;detach?.();detach=null;try{popup?.close()}catch{}popup=null;rows=[];smartRules=[];calendarLabels=new Map();calendarLabelsLoaded=false;calendarEvents=[];calendarUnavailable=0;familyDates=[];familyLoaded=false;expandedAccounts.clear();overviewIdentities.clear();calendarHistorySuppressed.clear();mailHistorySuppressed.clear();main.replaceChildren()};
 const stop=()=>{invalidateLauncherUnread();clear();liveTabs.hidden=true;document.getElementById('liveOwner').disabled=true;document.getElementById('liveOwnerMenu').hidden=true;notice.textContent=tr('MUNKAMENET MEGVÁLTOZOTT','SESSION CHANGED');message(tr(errors.session_changed,'Session changed. Return to SHO and reopen Connect One.'))};
 // A fresh document and the existing server-authorized session isolate profiles.
 const ownerButton=document.getElementById('liveOwner'),ownerMenu=document.getElementById('liveOwnerMenu');
 const closeOwnerMenu=()=>{ownerMenu.hidden=true;ownerButton.setAttribute('aria-expanded','false')};
 if(!nativePairMode){
  ownerButton.disabled=false;
  ownerButton.onclick=()=>{ownerMenu.hidden=!ownerMenu.hidden;ownerButton.setAttribute('aria-expanded',String(!ownerMenu.hidden))};
  for(const [code,name] of [['m','Mónika'],['z','Zsolt']]){
   const choice=button(name,()=>{
    if(profile()!==p||liveTabs.hidden){stop();closeOwnerMenu();return}
    if(code===p){closeOwnerMenu();return}
    if(main.querySelector('.co-compose-screen,.co-full-calendar-editor')&&!window.confirm(tr('Profilváltáskor a nem mentett módosítások elveszhetnek. Folytatod?','Switching profiles may discard unsaved changes. Continue?')))return;
    const target=new URL(location.href);
    const current=liveTabs.querySelector('[aria-pressed="true"]')?.dataset.officeView;
    target.searchParams.delete('widgetHome');target.searchParams.delete('widgetPair');
    target.searchParams.set('officeView',current==='calendar'?'calendar':'mail');target.hash='';
    try{localStorage.setItem('hh-profile',code);if(profile()!==code)throw Error('profile_preference_failed')}catch{notice.textContent=tr('A profilváltás nem sikerült.','Profile switch failed.');closeOwnerMenu();return}
    closeOwnerMenu();ownerButton.disabled=true;clear();liveTabs.hidden=true;
    notice.textContent=tr('Profilváltás…','Switching profile…');
    location.replace(target.href);
   });
   choice.dataset.profileChoice=code;choice.setAttribute('aria-pressed',String(code===p));ownerMenu.append(choice);
  }
  document.addEventListener('click',e=>{if(!ownerMenu.hidden&&!ownerMenu.contains(e.target)&&!ownerButton.contains(e.target))closeOwnerMenu()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!ownerMenu.hidden){closeOwnerMenu();ownerButton.focus()}});
 }
 window.addEventListener('pagehide',clear);
 window.addEventListener('storage',e=>{if(e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785')stop();else if(e.key==='sh9-language-v1')location.reload()});
 auth.auth.onAuthStateChange((event,next)=>{if(event==='SIGNED_OUT'||event==='USER_UPDATED'||(next&&decodePayload(next.access_token)?.session_id!==session.sessionId))stop()});
 async function run(task){
  mailPagingCleanup?.();mailPagingCleanup=null;
  if(profile()!==p){stop();return}
  controller?.abort();controller=new AbortController();const generation=++epoch;
  try{const result=await task(controller.signal);if(generation===epoch&&profile()===p)return result}catch(e){if(generation===epoch){if(e?.message==='session_changed'){stop();return}message(errors[e?.message]??'A kérés nem sikerült.');main.append(button('Vissza a fiókokhoz',refresh))}}
 }
 async function refresh(view='accounts'){
  const home=view==='mail';selectTab(view==='calendar'?'calendar':home?'mail':'accounts');rows=[];message(tr('Fiókok betöltése…','Loading accounts…'));
  const result=await run(async signal=>{
   const connections=await api.connections(p,{signal});
   let order=[];
   try{order=await api.accountOrder(p,{signal})}
   catch(e){if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e;notice.textContent=tr('A fióksorrend átmenetileg nem érhető el. Az alapértelmezett sorrendet használjuk.','Account order is temporarily unavailable. Using the default order.')}
   return {connections,order};
  });
  if(!result)return;
  rows=orderAccounts(result.connections,result.order,connectionKey);
  const keys=new Set(rows.map(connectionKey));for(const map of [expandedAccounts,overviewIdentities])for(const key of map.keys())if(!keys.has(key))map.delete(key);
  if(home)showMail();else if(view==='calendar')openCalendarHome();else render();
 }
 async function connect(provider){
  invalidateLauncherUnread();
  if(popup)return;
  // Must be directly invoked by a user gesture. No embedded OAuth WebView.
  popup=window.open('about:blank','_blank','popup,width=520,height=720');
  if(!popup){message('A böngésző blokkolta a felugró ablakot.');main.append(button('Vissza',refresh));return}
  try{
   const begin=await run(signal=>api.begin(p,provider,{signal}));
   if(!begin){popup?.close();popup=null;return}
   const activePopup=popup,callbackOrigin=new URL(LIVE_CONFIG.callbackUrl).origin;
   const complete=new Promise((resolve,reject)=>{
    const handler=e=>{const v=consumeOAuthMessage(e,{popup:activePopup,callbackOrigin,state:begin.state});if(v){cleanup();v.error?reject(Error(v.error)):resolve(v)}};
    const timer=setTimeout(()=>{cleanup();reject(Error('access_denied'))},600000);
    function cleanup(){clearTimeout(timer);window.removeEventListener('message',handler);detach=null}
    detach=()=>{cleanup();reject(Error('session_changed'))};window.addEventListener('message',handler);
   });
   popup.location.href=begin.authorizationUrl;
   const result=await complete;
   if(profile()!==p||popup!==activePopup)return;
   const connected=await run(signal=>api.complete(p,provider,{...result,signal}));
   if(connected)await refresh();
  }catch(e){if(profile()===p&&e?.message!=='session_changed'){message(errors[e?.message]??'A fiókcsatlakoztatás nem sikerült.');main.append(button('Vissza a fiókokhoz',refresh))}}
  finally{detach?.();detach=null;try{popup?.close()}catch{}popup=null}
 }
 const accountName=c=>c.preferences?.name||overviewIdentities.get(connectionKey(c))||labels[c.provider];
 async function moveAccount(c,direction){
  if(orderBusy)return;
  const next=moveAccountOrder(rows,connectionKey(c),direction,connectionKey);
  if(next.every((key,index)=>key===connectionKey(rows[index])))return;
  orderBusy=true;
  try{
   const saved=await run(signal=>api.saveAccountOrder(p,next,{signal}));
   if(!saved)return;
   rows=orderAccounts(rows,saved,connectionKey);
   notice.textContent=tr('Fióksorrend mentve.','Account order saved.');
   render();
  }finally{orderBusy=false}
 }

 const profileKeyFor=profileValue=>profileValue==='m'?'monika':'zsolt';
 const calendarKey=(c,event)=>calendarEventLabelKey(c.provider,c.connectionId,event.id);
 async function loadCalendarLabels(){
  if(profile()!==p)throw Error('session_changed');
  const profileKey=profileKeyFor(p);
  const {data,error}=await auth.from('sho_connect_one_calendar_event_labels')
   .select('profile_key,provider,connection_id,event_id,event_start,assigned_to,label,color')
   .eq('profile_key',profileKey).limit(1000);
  if(error)throw Error('calendar_labels_unavailable');
  const next=new Map();
  for(const raw of data??[]){
   try{
    const row=projectCalendarLabel(raw);
    if(row.profile_key===profileKey)next.set(calendarEventLabelKey(row.provider,row.connection_id,row.event_id),row);
   }catch{}
  }
  if(profile()!==p)throw Error('session_changed');
  calendarLabels=next;calendarLabelsLoaded=true;return true;
 }

 const paintAccount=(box,c)=>{if(c.preferences?.color)box.style.borderInlineStart='4px solid '+c.preferences.color;return box};
 function editAccount(c){
  const current=projectAccountPreferences(c.preferences),form=node('form','','co-panel co-compose');
  form.append(node('h2','Fiók beállításai'),node('p',accountName(c),'co-caption'));
  const name=node('input'),color=node('input'),signature=node('textarea'),useColor=node('input');
  name.type='text';name.maxLength=80;name.value=current.name;name.placeholder=labels[c.provider];
  color.type='color';color.value=current.color||'#64748b';useColor.type='checkbox';useColor.checked=Boolean(current.color);color.disabled=!useColor.checked;
  useColor.onchange=()=>{color.disabled=!useColor.checked};
  signature.maxLength=2000;signature.rows=6;signature.value=current.signature;
  for(const [caption,input] of [['Fiók neve',name],['Egyéni fiókszín',useColor],['Szín',color],['Aláírás (sima szöveg)',signature]]){const label=node('label',caption,'co-compose-label');label.append(input);form.append(label)}
  const np=current.notifications??DEFAULT_MAIL_NOTIFICATIONS;
  const notificationPanel=node('fieldset','','co-panel');notificationPanel.append(node('legend','Mail Notification'));
  notificationPanel.append(node('p','Fiókonkénti beállítás. Mentés után külön engedélyezd ezt az eszközt; a háttérküldés csak tesztelt SHO push-kapcsolattal működik. A zárolt képernyőn nem jelenik meg a levél tárgya vagy feladója.','co-caption'));
  const enabled=node('input'),silent=node('input'),vibration=node('input'),quiet=node('input'),start=node('input'),end=node('input');
  for(const input of [enabled,silent,vibration,quiet])input.type='checkbox';
  enabled.checked=np.enabled;silent.checked=np.sound==='silent';vibration.checked=np.vibration;quiet.checked=np.quiet;
  start.type=end.type='time';start.value=np.start;end.value=np.end;
  const updateTimes=()=>{start.disabled=end.disabled=!quiet.checked};quiet.onchange=updateTimes;updateTimes();
  for(const [caption,input] of [['Új levél értesítés kérése',enabled],['Néma értesítés',silent],['Rezgés',vibration],['Csendes időszak',quiet],['Kezdete (budapesti idő)',start],['Vége (budapesti idő)',end]]){const label=node('label',caption,'co-compose-label');label.append(input);notificationPanel.append(label)}
  const pushLink=node('a','SHO értesítési központ','co-tool');pushLink.href='/berlet-app/sh9/notification-center/';notificationPanel.append(pushLink);
  const deviceStatus=node('p','Az eszközállapot ellenőrzéséhez használd az alábbi gombokat.','co-caption');
  const deviceAction=async action=>{
   if(action==='enable'&&(!np.enabled||!enabled.checked)){deviceStatus.textContent='Előbb mentsd a fiók értesítési beállítását.';return}
   const result=await run(async signal=>{
    if(!navigator.serviceWorker||window.Notification?.permission!=='granted')return {registered:false,active:false};
    const reg=await navigator.serviceWorker.getRegistration('/berlet-app/sh9/'),sub=await reg?.pushManager?.getSubscription();
    if(!sub?.endpoint)return {registered:false,active:false};
    return api.notificationDevice(p,c,{action,endpoint:sub.endpoint,signal});
   });
   if(result&&form.isConnected)deviceStatus.textContent=result.active?'Értesítések engedélyezve ezen az eszközön.':result.registered?'Ezen az eszközön nincs aktív levélértesítés.':'Előbb regisztráld és teszteld a SHO push eszközt az értesítési központban.';
  };
  notificationPanel.append(button('Eszköz ellenőrzése',()=>deviceAction('status')),button('Bekapcsolás ezen az eszközön',()=>deviceAction('enable')),button('Kikapcsolás ezen az eszközön',()=>deviceAction('disable')),deviceStatus);form.append(notificationPanel);
  const status=node('p','','co-caption');status.setAttribute('role','status');
  const save=node('button','Mentés','co-tool');save.type='submit';const cancel=button('Mégse',render);
  let busy=false;form.onsubmit=async e=>{e.preventDefault();if(busy)return;
   let preferences;try{preferences=projectAccountPreferences({name:name.value,color:useColor.checked?color.value:'',signature:signature.value,notifications:projectMailNotifications({enabled:enabled.checked,sound:silent.checked?'silent':'system',vibration:vibration.checked,quiet:quiet.checked,start:start.value,end:end.value,showContent:false})})}catch{status.textContent='Ellenőrizd a nevet, színt és az aláírást.';return}
   busy=true;save.disabled=true;cancel.disabled=true;
   const result=await run(signal=>api.saveAccountPreferences(p,c,{preferences,signal}));
   if(result){rows=rows.map(x=>x.connectionId===c.connectionId&&x.provider===c.provider?{...x,preferences:result}:x);render()}
   else {busy=false;save.disabled=false;cancel.disabled=false}
  };
  const remove=button(tr('Eltávolítás ebből a profilból','Remove from this profile'),async()=>{
   if(busy)return;
   const ownerName=p==='m'?'Mónika':'Zsolt';
   const confirmation=tr(
    'Eltávolítod a(z) '+accountName(c)+' fiókot a(z) '+ownerName+' profilból?\n\nA levelek nem törlődnek. Ha a másik profilban is külön kapcsolat van, az megmarad. A Connect One-ban tárolt kapcsolat törlődik, de a Google/Microsoft szolgáltatói engedélyt ez nem vonja vissza. Ha a fiók a widgetben is ki volt választva, frissítsd a widget fiókválasztását.',
    'Remove '+accountName(c)+' from the '+ownerName+' profile?\n\nYour mailbox and messages will not be deleted. A separate connection in the other profile will remain. The stored Connect One connection is removed, but this does not revoke the Google/Microsoft provider grant. If the account is selected in the widget, update the widget account selection.'
   );
   if(!window.confirm(confirmation))return;
   busy=true;remove.disabled=true;save.disabled=true;cancel.disabled=true;
   status.textContent=tr('Fiók leválasztása a jelenlegi profilról…','Removing account from this profile…');
   invalidateLauncherUnread();
   const result=await run(signal=>api.removeConnection(p,c,{signal}));
   if(result){
    const key=connectionKey(c);
    rows=rows.filter(x=>!(x.profile===p&&x.provider===c.provider&&x.connectionId===c.connectionId));
    expandedAccounts.delete(key);overviewIdentities.delete(key);
    notice.textContent=result.preservedOtherProfile
     ?tr('Fiók eltávolítva ebből a profilból. A másik profil kapcsolata megmaradt.','Account removed from this profile. The other profile connection remains.')
     :tr('Fiók eltávolítva ebből a profilból.','Account removed from this profile.');
    render();
   }else{
    busy=false;remove.disabled=false;save.disabled=false;cancel.disabled=false;
   }
  });
  remove.classList.add('co-danger');
  const removalNote=node('p',tr('Ez csak az aktuális profil Connect One-kapcsolatát távolítja el. A postafiók és a levelek nem törlődnek; a másik profil külön kapcsolata megmaradhat. A szolgáltatói engedély visszavonása nem része ennek a műveletnek.','This removes only the Connect One connection from the current profile. The mailbox and its messages are not deleted; a separate connection in the other profile may remain. Provider-side permission revocation is not part of this action.'),'co-caption');
  form.append(removalNote,remove,save,cancel,status);main.replaceChildren(form);
 }
 const canWrite=c=>LIVE_CONFIG.mailWriteEnabled===true&&['gmail','outlook','m365'].includes(c.provider)&&c.status==='active';
 function signatureComposeButton(handler,label=tr('Új levél','New mail'),icon='compose'){
  const b=button('',handler);b.className='co-signature-compose';b.setAttribute('aria-label',label);b.title=label;b.append(folderIcon(icon));return b;
 }
 function newMailEntry(backTo=showMail){return signatureComposeButton(()=>chooseComposeAccount(backTo))}
 let openSwipe=null;
 function canSwipeDelete(c,folder,gmailLabel){
  return canWrite(c)&&LIVE_CONFIG.mailDeleteEnabled===true&&!isProviderMailFolder(folder)&&(c.provider==='gmail'?gmailLabel==='INBOX':folder==='inbox');
 }
 function swipeDeleteRow(row,c,r,folder,refreshList){
  const wrap=node('div','','co-swipe-row'),action=button(tr('Törlés','Delete'),async()=>{
   if(busy||!opened||gesture||!wrap.isConnected||profile()!==p)return;
   busy=true;action.disabled=true;row.disabled=true;
   try{
    const identity=await run(signal=>api.mailIdentity(p,c,{signal}));
    if(!identity||!wrap.isConnected||profile()!==p)return;
    if(identity.capabilities?.delete!==true){
     notice.textContent=tr('A törléshez újra kell csatlakoztatni a fiókot.','Reconnect the account to enable deletion.');
     close();return;
    }
    // The revealed, explicitly tapped Trash button is the confirmation for this recoverable action.
    invalidateLauncherUnread();
    const result=await run(signal=>api.mailAction(p,c,{mailAction:{action:'delete',confirmed:true,expectedSender:identity.address,messageId:r.id,...(c.provider==='gmail'?{}:{folder:folder??'inbox'})},signal}));
    if(result&&wrap.isConnected&&profile()===p){
     notice.textContent=tr('Levél a Törölt elemek közé helyezve.','Message moved to Deleted Items.');
     close();await refreshList();
    }
   }finally{busy=false;action.disabled=false;row.disabled=false}
  });
  action.className='co-swipe-delete';action.prepend(folderIcon('trash'));action.tabIndex=-1;action.setAttribute('aria-hidden','true');row.setAttribute('aria-keyshortcuts','Delete ArrowLeft');
  wrap.append(row,action);
  let opened=false,busy=false,gesture=null,suppress=false;
  const width=116,threshold=24;
  wrap.style.setProperty('--co-swipe-width',width+'px');
  function paint(offset){wrap.style.setProperty('--co-swipe-offset',Math.max(0,Math.min(width,offset))+'px')}
  function settle(next){
   if(next&&openSwipe&&openSwipe!==close)openSwipe();
   opened=next;wrap.dataset.open=String(next);paint(next?width:0);
   action.tabIndex=next?0:-1;action.setAttribute('aria-hidden',String(!next));
   if(next)openSwipe=close;else if(openSwipe===close)openSwipe=null;
  }
  function close(){gesture=null;delete wrap.dataset.dragging;settle(false)}
  function finishGesture(e,cancelled=false){
   if(!gesture||gesture.id!==e.pointerId)return;
   const g=gesture;gesture=null;delete wrap.dataset.dragging;
   if(!g.locked){settle(opened);return}
   const dx=cancelled?g.dx:e.clientX-g.x;
   // Snap on a short, clearly horizontal drag; the full action stays open.
   settle(g.start===0?dx<=-threshold:dx<threshold);
  }
  row.addEventListener('pointerdown',e=>{
   if(busy||!e.isPrimary||e.button!==0)return;
   if(openSwipe&&openSwipe!==close)openSwipe();
   suppress=false;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:opened?width:0,locked:false,dx:0};
   try{row.setPointerCapture(e.pointerId)}catch{}
  });
  row.addEventListener('pointermove',e=>{
   if(!gesture||e.pointerId!==gesture.id||busy)return;
   const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
   if(!gesture.locked){
    if(Math.abs(dy)>10&&Math.abs(dy)>=Math.abs(dx)){suppress=true;gesture=null;return}
    if(Math.abs(dx)<8||Math.abs(dx)<=Math.abs(dy)*1.25)return;
    if(dx>0&&!opened){gesture=null;return}
    gesture.locked=true;suppress=true;wrap.dataset.dragging='true';
   }
   gesture.dx=dx;paint(gesture.start-dx);
  });
  row.addEventListener('pointerup',e=>finishGesture(e));
  row.addEventListener('pointercancel',e=>finishGesture(e,true));
  row.addEventListener('lostpointercapture',e=>{if(e.target===row)finishGesture(e,true)});
  row.addEventListener('click',e=>{
   if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;return}
   if(opened){e.preventDefault();e.stopImmediatePropagation();close()}
  },true);
  row.addEventListener('keydown',e=>{
   suppress=false;
   if(e.key==='Delete'||e.key==='ArrowLeft'){e.preventDefault();settle(true);action.focus()}
   else if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();close()}
  });
  action.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='ArrowRight'){e.preventDefault();close();row.focus()}});
  return wrap;
 }
 function signatureMailRow(c,r,handler,showAccount=false,swipe=null){
  const box=tapRow(handler,'co-item co-signature-mail-row'),txt=node('span','','co-text'),sender=typeof r.sender==='string'?r.sender.trim():'';
  const display=sender.replace(/\s*<[^<>]+>\s*$/,'').replace(/^"|"$/g,'').trim()||sender||tr('Ismeretlen feladó','Unknown sender');
  const initials=sender?display.split(/[\s@._<>-]+/).filter(Boolean).slice(0,2).map(x=>Array.from(x)[0]?.toLocaleUpperCase(en?'en-GB':'hu-HU')??'').join(''):'?';
  const avatar=node('span',initials,'co-luxury-avatar co-signature-avatar');avatar.setAttribute('aria-hidden','true');
  if(r.senderDomain)attachSenderBrand(avatar,null,{domain:r.senderDomain,brandHint:r.senderBrandHint,en});
  else if(c.provider==='gmail')attachSenderBrand(avatar,sender,{rawHeader:true,en});
  let hash=0;for(const ch of sender.toLowerCase())hash=(Math.imul(hash,31)+ch.codePointAt(0))>>>0;
  avatar.style.setProperty('--co-avatar-tone',['#497b80','#6b729f','#946b87','#557e69','#687b9b','#9a697e'][hash%6]);
  const locale=en?'en-GB':'hu-HU',zone='Europe/Budapest',at=new Date(r.at),now=new Date(),dateKey=x=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(x);
  const stamp=dateKey(at)===dateKey(now)?new Intl.DateTimeFormat(locale,{timeZone:zone,hour:'2-digit',minute:'2-digit'}).format(at):new Intl.DateTimeFormat(locale,{timeZone:zone,month:'short',day:'numeric',...(at.getFullYear()!==now.getFullYear()?{year:'2-digit'}:{})}).format(at);
  txt.append(node('span',display,'co-signature-sender'),node('strong',r.title||tr('(Nincs tárgy)','(No subject)'),'co-signature-subject'));
  if(typeof r.preview==='string'&&r.preview.trim())txt.append(node('span',r.preview,'co-signature-preview'));
  if(showAccount)txt.append(node('span',accountName(c),'co-signature-preview'));
  const meta=node('span','','co-signature-meta');meta.append(node('time',stamp));
  if(r.starred===true){const star=folderIcon('star');star.removeAttribute('aria-hidden');star.setAttribute('role','img');star.setAttribute('aria-label',tr('Csillagozott','Starred'));meta.append(star)}
  if(r.hasAttachments===true){const clip=folderIcon('attachment');clip.removeAttribute('aria-hidden');clip.setAttribute('role','img');clip.setAttribute('aria-label',tr('Csatolmány','Attachment'));clip.style.fill='none';clip.style.strokeWidth='1.8';meta.append(clip)}
  if(r.unread===true){const dot=node('span','','co-signature-unread');dot.setAttribute('aria-label',tr('Olvasatlan','Unread'));meta.append(dot)}
  box.dataset.unread=String(r.unread===true);box.setAttribute('aria-label',display+' · '+(r.title||tr('(Nincs tárgy)','(No subject)'))+' · '+stamp+(r.unread?(' · '+tr('Olvasatlan','Unread')):''));
  box.append(avatar,txt,meta);return swipe&&canSwipeDelete(c,swipe.folder,swipe.gmailLabel)?swipeDeleteRow(box,c,r,swipe.folder,swipe.refresh):box;
 }
 function signatureInboxHeader(title,account,back,composeAction){
  const head=node('header','','co-signature-inbox-head'),left=button('‹',back);left.className='co-signature-back';left.setAttribute('aria-label',tr('Vissza','Back'));
  const copy=node('div','','co-signature-inbox-copy');copy.append(node('h2',title),node('span',account,'co-caption'));head.append(left,copy);if(composeAction)head.append(signatureComposeButton(composeAction));return head;
 }
 function chooseComposeAccount(backTo=showMail){
  if(profile()!==p||liveTabs.hidden){stop();return}
  controller?.abort();epoch++;
  const eligible=rows.filter(canWrite);
  if(eligible.length===1){void compose(eligible[0],'send',null,backTo);return}
  const panel=node('section','','co-panel co-compose-screen');
  panel.append(node('h2',tr('Küldő fiók kiválasztása','Choose sender account')));
  if(!eligible.length){
   panel.append(node('p',tr('Nincs aktív, küldésre konfigurált fiók. Ellenőrizd a fiókkapcsolatot.','No active account configured for sending. Check account connections.'),'co-caption'),button(tr('Fiókokhoz','Accounts'),refresh));
  }else for(const c of eligible){
   const b=button(accountName(c),()=>compose(c,'send',null,backTo));
   b.classList.add('co-compose-account-choice');
   const known=overviewIdentities.get(connectionKey(c));if(known&&known!==accountName(c))b.append(node('span',known,'co-caption'));
   panel.append(b);
  }
  panel.append(button(tr('Mégse','Cancel'),backTo));main.replaceChildren(panel);
 }
 async function compose(c,action='send',original=null,returnTo=null,assist=null){
  if(!canWrite(c)||profile()!==p){stop();return}
  message('Küldő fiók ellenőrzése…');
  const identity=await run(signal=>api.mailIdentity(p,c,{signal}));if(!identity)return;
  if(!identity.capabilities.send){message('A küldéshez új szolgáltatói engedélyezés szükséges.');main.append(button('Fiókokhoz',refresh));return}
  let targets=null;
  if(action==='reply'){targets=await run(signal=>api.replyTargets(p,c,{messageId:original.id,folder:original.folder,signal}));if(!targets)return}
  const generation=epoch,back=()=>original?openMessage(c,original,original.folder,original.gmailLabel,original.backTo,false):typeof returnTo==='function'?returnTo():snapshot(c,'mail');
  const extended=LIVE_CONFIG.mailFullComposeEnabled===true;
  // Reuse the normal verified reply. The assistant never gets the API, token,
  // send callback, original recipients, attachments or composer contents.
  const replyAssistant=action==='reply'&&assist?{
   open:assist.open,
   singleSend:LIVE_CONFIG.mailAssistedReplyServerTransport===true&&LIVE_CONFIG.mailAssistedReplyPrivacyMode==='reviewed_standard',
   attach:editor=>assist.attach({...editor,config:LIVE_CONFIG,en,signal:controller.signal,
    message:{body:original.body,bodyFormat:original.bodyFormat,bodyTruncated:original.bodyTruncated},
    smartAnswer:LIVE_CONFIG.mailAssistedReplyServerTransport===true?api.smartAnswer:null,
    currentBinding:()=>profile()===p&&generation===epoch&&editor.root.isConnected&&canWrite(c)&&c.profile===p?
     {profile:p,ownerId:session.ownerId,sessionId:session.sessionId,provider:c.provider,connectionId:c.connectionId,
      messageId:original.id,folder:original.folder,sender:identity.address,targets}:null})
  }:null;
  const composeScope={profile:p,ownerId:session.ownerId,sessionId:session.sessionId,provider:c.provider,connectionId:c.connectionId};
  const composeSignal=controller.signal;
  const composeAllowed=()=>LIVE_CONFIG.mailSmartComposeEnabled===true&&(p==='z'&&LIVE_CONFIG.mailSmartComposeZsoltOptIn===true||p==='m'&&LIVE_CONFIG.mailSmartComposeMonikaOptIn===true)&&profile()===p&&generation===epoch&&!composeSignal.aborted&&canWrite(c)&&c.profile===p;
  const composeAssistant=action==='send'&&composeAllowed()?{attach:editor=>attachSmartComposeDialog({...editor,en,signal:composeSignal,available:composeAllowed,generateDraft:(request,signal,consent)=>api.smartCompose(composeScope,request,signal,consent)})}:null;
  const composer=createMailComposer({replyAssistant,composeAssistant,action,fullCompose:extended,en,provider:c.provider,isActive:()=>profile()===p&&generation===epoch,
   ...(extended&&action==='send'?{onSaveDraft:mailAction=>{if(generation!==epoch||profile()!==p)throw Error('session_changed');return api.mailSaveDraft(p,c,{mailAction:{...mailAction,expectedSender:identity.address},signal:controller.signal})},onDraftSaved:()=>snapshot(c,'mail',c.provider==='gmail'?undefined:'drafts',2,'',false,c.provider==='gmail'?'DRAFT':undefined)}:{}),
   ...(LIVE_CONFIG.mailFullComposeEnabled===true?{historyScope:{profile:p,ownerId:session.ownerId,sessionId:session.sessionId,accounts:[c]},loadHistory:({signal})=>combineRecipientSources(api.mailRecipientHistory(p,c,{signal}),api.recipientContacts(p,c,{signal})),historyAutoLoad:!mailHistorySuppressed.has(connectionKey(c)),onClearHistory:()=>mailHistorySuppressed.add(connectionKey(c)),onEnableHistory:()=>mailHistorySuppressed.delete(connectionKey(c))}:{}),accountLabel:accountName(c)+' · '+identity.address,signature:c.preferences?.signature??'',original:original?{...original,replyTargets:targets}:null,onCancel:back,onSubmit:async mailAction=>{
   if(generation!==epoch||profile()!==p)throw Error('session_changed');
   return (extended?api.mailFullSend:api.mailAction)(p,c,{mailAction:{...mailAction,expectedSender:identity.address,...(targets?{expectedReplyTo:targets}:{})},signal:controller.signal});
  }});
  main.replaceChildren(composer);
 }
 async function editExistingDraft(c,r,folder,gmailLabel,backTo=null){
  if(!canWrite(c)||profile()!==p)return;
  const back=()=>openMessage(c,r,folder,gmailLabel,backTo,false);
  const drafts=()=>snapshot(c,'mail',c.provider==='gmail'?undefined:'drafts',2,'',false,c.provider==='gmail'?'DRAFT':undefined);
  const sent=()=>snapshot(c,'mail',c.provider==='gmail'?undefined:'sentitems',2,'',false,c.provider==='gmail'?'SENT':undefined);
  const loading=node('section','','co-panel');loading.append(button(tr('Vissza','Back'),back),node('p',tr('Piszkozat ellenőrzése…','Checking draft…'),'co-caption'));main.replaceChildren(loading);
  const result=await run(async signal=>{
   try{
    const identity=await api.mailIdentity(p,c,{signal});
    const draft=await api.mailExistingDraft(p,c,{mailAction:{action:'draft-read',expectedSender:identity.address,messageId:r.id},signal});
    return {identity,draft};
   }catch(e){if(signal.aborted||e?.message==='session_changed')throw e;return {error:e?.message}}
  });
  if(!result||!loading.isConnected||profile()!==p)return;
  if(result.error){loading.append(node('p',result.error==='mail_draft_not_editable'?tr('Ez a formázott, csatolmányos vagy összetett piszkozat csak az eredeti szolgáltatóban szerkeszthető. A tartalma változatlan.','Edit this formatted, attached or complex draft in the original provider. Its contents are unchanged.'):tr('A piszkozat nem nyitható meg szerkesztésre. Ellenőrizd a jogosultságot és frissítsd a mappát.','Could not open draft for editing. Check permissions and refresh the folder.'),'co-caption'));return}
  const generation=epoch,editor=createExistingDraftEditor({draft:result.draft,accountLabel:accountName(c)+' · '+result.identity.address,en,isActive:()=>profile()===p&&generation===epoch,
   request:mailAction=>{if(profile()!==p||generation!==epoch)throw Error('session_changed');return api.mailExistingDraft(p,c,{mailAction:{...mailAction,expectedSender:result.identity.address},signal:controller.signal})},
   onSaved:drafts,onSent:sent,onCancel:back});
  main.replaceChildren(editor);
 }
 async function openMessage(c,r,folder,gmailLabel,backTo=null,autoRead=true){
  if(autoRead&&r.unread)invalidateLauncherUnread();
  message(tr('Levél betöltése…','Loading message…'));
  const opened=await run(async signal=>{const detail=await api.readMessage(p,c,{messageId:r.id,signal,folder});
   const readSync=await markOpenedMail({api,profile:p,connection:c,detail,folder,gmailLabel,enabled:autoRead===true&&canWrite(c),signal,isActive:()=>profile()===p&&!signal.aborted});
   return {detail:readSync==='read'?{...detail,unread:false}:detail,readSync};
  });if(!opened)return;const {detail:d,readSync}=opened;
  const person=x=>x?[x.name,x.address].filter(Boolean).join(' · '):'';
  const date=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Budapest'}).format(new Date(d.at));
  const detail=node('article','','co-mail-detail');
  if(/^#[0-9a-f]{6}$/i.test(c.preferences?.color??''))detail.style.setProperty('--co-account',c.preferences.color);

  const icon=(path)=>{
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const pth=document.createElementNS('http://www.w3.org/2000/svg','path');
   pth.setAttribute('d',path);svg.append(pth);return svg;
  };
  const top=node('div','','co-mail-detail-topbar');
  const back=button(tr('Levelek','Mail'),backTo??(()=>snapshot(c,'mail',folder,2,'',false,gmailLabel)));
  back.className='co-mail-back';back.prepend(icon('m15 18-6-6 6-6 M9 12h11'));
  const account=node('span',accountName(c),'co-mail-account');
  top.append(back,account,createMailReaderFocus(detail,{en}));detail.append(top);

  const heading=node('header','','co-mail-detail-heading');
  heading.append(node('h2',d.title||tr('(Nincs tárgy)','(No subject)'),'co-mail-subject'));
  const senderLine=node('div','','co-mail-sender');
  const senderName=d.from?.name||d.from?.address||'–';
  const initials=senderName.trim().split(/[\s._-]+/).filter(Boolean).slice(0,2).map(x=>Array.from(x)[0]?.toLocaleUpperCase(en?'en-GB':'hu-HU')??'').join('')||'•';
  const senderAvatar=node('span',initials,'co-mail-sender-avatar');senderAvatar.setAttribute('aria-hidden','true');
  attachSenderBrand(senderAvatar,d.from?.address||(c.provider==='gmail'?d.from?.name:''),{rawHeader:c.provider==='gmail'&&!d.from?.address,en});senderLine.append(senderAvatar);
  const senderInfo=node('div','','co-mail-sender-info');
  senderInfo.append(node('strong',senderName),node('span',d.from?.address||''));
  senderLine.append(senderInfo);
  const stamp=node('div','','co-mail-stamp');
  stamp.append(node('time',date),node('span',d.unread?tr('Olvasatlan','Unread'):tr('Olvasott','Read'),'co-mail-read-state'));
  senderLine.append(stamp);heading.append(senderLine);detail.append(heading);

  const recipients=node('details','','co-mail-recipients');
  recipients.append(node('summary',tr('Címzettek és levéladatok','Recipients and message details')));
  const meta=node('div','','co-mail-recipient-grid');
  const addMeta=(label,value)=>{
   if(!value)return;
   const row=node('div','','co-mail-meta-row');
   row.append(node('span',label,'co-mail-meta-label'),node('span',value,'co-mail-meta-value'));meta.append(row);
  };
  addMeta(tr('Feladó','From'),person(d.from));
  addMeta(tr('Címzett','To'),d.to.map(person).join('; '));
  addMeta(tr('Másolat','Cc'),d.cc.map(person).join('; '));
  addMeta(tr('Dátum','Date'),date);
  recipients.append(meta);detail.append(recipients);

  const actions=node('div','','co-mail-actions');
  const makeAction=(label,path,handler,kind='')=>{
   const b=button(label,handler);b.className='co-mail-action'+(kind?' '+kind:'');b.setAttribute('aria-label',label);b.title=label;b.prepend(icon(path));return b;
  };
  if(canWrite(c)&&!isProviderMailFolder(folder)){
   if(LIVE_CONFIG.mailFullComposeEnabled===true&&(folder==='drafts'||gmailLabel==='DRAFT'))actions.append(makeAction(tr('Piszkozat szerkesztése','Edit draft'),'M3 17v4h4L21 7l-4-4L3 17z',()=>editExistingDraft(c,r,folder,gmailLabel,backTo),'co-mail-action-primary'));
   if(folder!=='drafts'&&gmailLabel!=='DRAFT'){
    const original={...d,folder:c.provider==='gmail'?undefined:folder??'inbox',gmailLabel,backTo};
    let assistant=null;
    const reply=open=>{
     if(detail.isConnected&&profile()===p)void compose(c,'reply',original,null,assistant?{attach:assistant,open}:null);
    };
    actions.append(
     makeAction(tr('Válasz','Reply'),'M9 5l-6 6 6 6 M3 11h12q7 0 7 9',()=>reply(false),'co-mail-action-primary'),
     makeAction(tr('Továbbítás','Forward'),'M15 5l6 6-6 6 M21 11H9q-7 0-7 9',()=>compose(c,'forward',original))
    );
    // Optional UI loads independently. A missing chunk cannot block manual replies.
    if(LIVE_CONFIG.mailAssistedReplyEnabled===true)void import('./mail-reply-dialog.mjs?v=20270101-single-window-reply').then(module=>{
     if(!detail.isConnected||profile()!==p||!module.pilotEnabled(LIVE_CONFIG,p))return;
     assistant=module.attachReplyDialog;
     const assist=makeAction(tr('Léna · AI-válasz','Léna · AI-Assisted Reply'),module.spark,()=>reply(true),'co-reply-assist');
     actions.firstElementChild.after(assist);
    }).catch(()=>{if(detail.isConnected)actionStatus.textContent=tr('Léna nem érhető el. Válaszolj kézzel.','Léna is unavailable. Use Reply instead.')});
   }
   const mark=makeAction(d.unread?tr('Olvasottnak jelölés','Mark as read'):tr('Olvasatlannak jelölés','Mark as unread'),'M3 5h18v14H3z M3 6l9 7 9-7',async()=>{
    const identity=await run(signal=>api.mailIdentity(p,c,{signal}));if(!identity||!detail.isConnected)return;
    if(!identity.capabilities.markRead){actionStatus.textContent=tr('Az állapot módosításához új szolgáltatói engedélyezés szükséges.','Additional provider permission is required to change read status.');return}
    if(!window.confirm(identity.address+' – '+tr('módosítod a levél olvasottsági állapotát?','change this message’s read status?')))return;
    invalidateLauncherUnread();
    const result=await run(signal=>api.mailAction(p,c,{mailAction:{action:'mark-read',confirmed:true,expectedSender:identity.address,messageId:r.id,...(c.provider==='gmail'?{}:{folder:folder??'inbox'}),isRead:d.unread},signal}));
    if(result)await openMessage(c,r,folder,gmailLabel,backTo,false);
   },'co-mail-action-quiet');
   mark.lastChild.textContent=d.unread?tr('Olvasott','Read'):tr('Olvasatlan','Unread');
   actions.append(mark);
   // A recoverable delete is offered only outside the provider's Deleted Items/Trash folder.
   const isDeletedFolder=c.provider==='gmail'?gmailLabel==='TRASH':folder==='deleteditems';
   if(LIVE_CONFIG.mailDeleteEnabled===true&&!isDeletedFolder){
    actions.append(makeAction(tr('Törlés','Delete'),'M3 6h18 M8 6V3h8v3 M5 6l1 15h12l1-15 M10 11v6 M14 11v6',async()=>{
     const identity=await run(signal=>api.mailIdentity(p,c,{signal}));
     if(!identity||!detail.isConnected)return;
     if(identity.capabilities?.delete!==true){actionStatus.textContent=tr('A törléshez újra kell csatlakoztatni a fiókot. Válaszd ki ugyanazt a címet a meglévő kapcsolat jogosultságának frissítéséhez.','Reconnect this account and select the same address to refresh its existing permission.');if(!actions.querySelector('[data-delete-reconnect]')){const reconnect=makeAction(tr('Újracsatlakozás','Reconnect'),'M20 11a8 8 0 1 1-2.3-5.7 M20 4v7h-7',()=>connect(c.provider),'co-mail-action-quiet');reconnect.dataset.deleteReconnect='true';actions.append(reconnect)}return;}
     const subject=d.title||tr('(Nincs tárgy)','(No subject)');
     if(!window.confirm(tr(
      'Áthelyezed a(z) „'+subject+'” levelet a Törölt elemek mappába? A levél később visszaállítható.',
      'Move “'+subject+'” to Deleted Items? The message will remain recoverable.'
     )))return;
     invalidateLauncherUnread();
     const result=await run(signal=>api.mailAction(p,c,{mailAction:{
      action:'delete',confirmed:true,expectedSender:identity.address,messageId:r.id,
      ...(c.provider==='gmail'?{}:{folder:folder??'inbox'})
     },signal}));
     if(result){
      notice.textContent=tr('Levél a Törölt elemek közé helyezve.','Message moved to Deleted Items.');
      const returnToList=backTo??(()=>snapshot(c,'mail',folder,2,'',false,gmailLabel));
      await returnToList();
     }
    },'co-danger'));
   }
  }
  const actionStatus=node('p','','co-mail-action-status');actionStatus.setAttribute('role','status');
  if(actions.childElementCount)detail.append(actions,actionStatus);
  if(readSync==='unconfirmed'||readSync==='unavailable')actionStatus.textContent=tr('Az automatikus olvasottsági állapot nem igazolt. A levél továbbra is olvasható; szükség esetén jelöld olvasottnak kézzel.','Automatic read status was not confirmed. You can still read the message and mark it as read manually.');

  if(d.hasAttachments){
   const area=node('details','','co-mail-attachments'),summary=node('summary',tr('Mellékletek','Attachments')),list=node('div','','co-mail-attachment-list');
   area.append(summary,list);let loaded=false;
   area.addEventListener('toggle',async()=>{
    if(!area.open||loaded)return;loaded=true;list.replaceChildren(node('p',tr('Mellékletek betöltése…','Loading attachments…'),'co-caption'));
    const result=await run(signal=>api.attachments(p,c,{messageId:r.id,signal,folder}));if(!result||!area.isConnected)return;
    list.replaceChildren();
    for(const a of result.rows){
     const item=node('div','','co-mail-attachment-row'),identity=node('div','','co-mail-attachment-identity');
     identity.append(node('strong',a.name),node('span',Math.ceil(a.size/1024)+' KB'));
     item.append(identity);
     if(a.downloadable)item.append(makeAction(tr('Letöltés','Download'),'M21 15v4H3v-4 M7 10l5 5 5-5 M12 15V3',async()=>{
      const file=await run(signal=>api.attachments(p,c,{messageId:r.id,attachmentId:a.id,signal,folder}));if(file&&area.isConnected&&profile()===p)downloadAttachment(file);
     },'co-mail-action-small'));
     else item.append(node('span',tr('Nem támogatott vagy túl nagy','Unsupported or too large'),'co-caption'));
     list.append(item);
    }
    if(!result.complete)list.append(node('p',tr('Részleges mellékletlista.','Partial attachment list.'),'co-caption'));
    if(!result.rows.length)list.append(node('p',tr('Nincs listázható melléklet.','No attachments available.'),'co-caption'));
   });
   detail.append(area);
  }

  if(d.recipientsTruncated||d.bodyTruncated)detail.append(node('p',tr('A levél egy része a megjelenítési korlát miatt nem látható.','Part of this message is hidden by the display limit.'),'co-mail-notice'));
  const body=node('section','','co-mail-content');
  if(d.bodyFormat==='html'){
   const rendered=createMailFrame(d.body);
   if(rendered.imagesUnavailable)body.append(node('p',tr('Egyes beágyazott vagy nem támogatott képek nem érhetők el.','Some embedded or unsupported images are unavailable.'),'co-mail-notice'));
   else if(rendered.imagesShown)body.append(node('p',tr('Külső képek betöltése aktív. A feladó érzékelheti a megnyitást.','External images are enabled. The sender may detect that the message was opened.'),'co-mail-notice'));
   body.append(rendered.frame);
   if(rendered.links.length){
    const links=node('details','','co-mail-links');links.append(node('summary',tr('Hivatkozások','Links')+' ('+rendered.links.length+')'));
    for(const link of rendered.links){const a=node('a',link.label+' · '+new URL(link.url).hostname,'co-mail-link');a.href=link.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';links.append(a)}
    body.append(links);
   }
  }else body.append(createPlainMailBody(d.body));
  detail.append(body);
  main.replaceChildren(detail);main.scrollTop=0;
 }
 async function openPagedMail(c,folder,gmailLabel,folderContext=null,query='',unreadOnly=false){
  if(profile()!==p){stop();return}
  query=query.trim();
  if(query&&!validMailSearchQuery(query)){notice.textContent=tr('A keresés 2–200 karakter lehet.','Search must contain 2–200 characters.');return}
  let workspace=folderContext?.workspace;
  if(workspace&&!workspace.root.isConnected){
   const origin=main.firstElementChild;
   const allowed=await readWorkspaceFlag(p);
   if(profile()!==p||!origin?.isConnected)return;
   if(!allowed){workspace.dispose();folderContext={name:folderContext.name,back:showMail};workspace=null}
   else main.replaceChildren(workspace.root);
  }
  const scroller=workspace?.pane??main;
  if(workspace){workspace.setSelected(folderContext.workspaceFolder);scroller.replaceChildren(node('p',tr('Levelek betöltése…','Loading mail…'),'co-caption'))}
  else message(tr('Levelek betöltése…','Loading mail…'));
  const load=(signal,token)=>query?api.searchMailbox(p,c,{query,mailPageToken:token,signal}):api.snapshot(p,c,{kind:'mail',folder,gmailLabel,maxPages:1,mailRecent:true,mailPageToken:token,signal});
  const started=performance.now();
  const first=await run(signal=>load(signal));
  if(!first)return;
  const progressive=c.provider==='gmail'&&!query;
  const generation=epoch,signal=controller.signal;
  selectTab('mail');
  const view=node('section','','co-mail-paged-view'),list=node('div','','co-list co-signature-mail-list'),tools=node('div','','co-toolbar co-signature-inbox-tools');
  const back=folderContext?.back??showMail;
  const refreshList=()=>openPagedMail(c,folder,gmailLabel,folderContext,query,unreadOnly);
  const title=()=>query?tr('Keresési találatok','Search results'):c.provider==='gmail'?(GMAIL_LABELS[gmailLabel]??gmailLabel??'Gmail'):folderContext?.name??MAIL_FOLDERS[folder]??tr('Beérkezett','Inbox');
  const head=signatureInboxHeader(title(),accountName(c),back,canWrite(c)?()=>compose(c,'send',null,refreshList):null);
  const summary=node('p','','co-caption');summary.setAttribute('role','status');
  const select=node('select','','co-tool');select.setAttribute('aria-label',tr('Mappa','Folder'));
  const addFolder=(id,label)=>{const o=node('option',label);o.value=id;select.append(o)};
  if(c.provider==='gmail'){for(const [id,label] of Object.entries(GMAIL_LABELS))addFolder(id,label);if(gmailLabel&&!Object.hasOwn(GMAIL_LABELS,gmailLabel))addFolder(gmailLabel,gmailLabel);select.value=gmailLabel??'INBOX';select.onchange=()=>openPagedMail(c,undefined,select.value);}
  else if(!isProviderMailFolder(folder)){for(const [id,label] of Object.entries(MAIL_FOLDERS))addFolder(id,label);select.value=folder??'inbox';select.onchange=()=>openPagedMail(c,select.value,undefined);}
  if(select.options.length&&!workspace)tools.append(select);
  const filters=node('details','','co-signature-filters');filters.open=Boolean(query||unreadOnly);
  const searchForm=node('form','','co-toolbar'),search=node('input','','co-search');search.type='search';search.maxLength=200;search.value=query;search.placeholder=tr('Keresés a teljes postafiókban','Search entire mailbox');search.setAttribute('aria-label',search.placeholder);
  const go=node('button',tr('Keresés','Search'),'co-tool');go.type='submit';
  const reset=button(tr('Utolsó 90 nap','Last 90 days'),()=>openPagedMail(c,folder,gmailLabel,folderContext,'',unreadOnly));reset.hidden=!query;
  const searchError=node('p','','co-caption');searchError.setAttribute('role','status');
  searchForm.append(search,go);searchForm.onsubmit=e=>{e.preventDefault();const q=search.value.trim();if(q&&!validMailSearchQuery(q)){searchError.textContent=tr('A keresés 2–200 karakter lehet.','Search must contain 2–200 characters.');return}if(c.provider!=='gmail'&&/["\\]/.test(q)){searchError.textContent=tr('A keresés idézőjel és fordított perjel nélkül használható.','Search without quotes or backslashes.');return}void openPagedMail(c,folder,gmailLabel,folderContext,q,unreadOnly)};
  const unreadLabel=node('label',tr(' Csak olvasatlan',' Unread only'),'co-caption'),check=node('input');check.type='checkbox';check.checked=unreadOnly;unreadLabel.prepend(check);check.onchange=()=>{unreadOnly=check.checked;draw();updateFooter()};
  filters.append(node('summary',tr('Keresés és szűrés','Search and filter')),searchForm,reset,searchError,unreadLabel);
  tools.append(filters);
  const footer=node('div','','co-agenda-pagination'),more=button(tr('További 50 levél','Load more messages'),()=>void loadMore()),status=node('p','','co-caption');status.setAttribute('role','status');more.style.width='100%';
  footer.append(more,status);view.append(head,tools,summary,list,footer);scroller.replaceChildren(view);scroller.scrollTop=0;
  let next=first.nextPageToken,loading=false,failed=false,partial=first.warnings.some(w=>w.code!=='page_limit');
  let observer=null,pull=null,initialFillTimer=null;
  const rowsByKey=new Map(first.rows.map(r=>[r.key,r]));
  const active=()=>view.isConnected&&generation===epoch&&profile()===p&&!liveTabs.hidden&&!signal.aborted;
  function stopPaging(){observer?.disconnect();observer=null;scroller.removeEventListener('scroll',nearEnd)}
  function cleanup(){stopPaging();clearTimeout(initialFillTimer);initialFillTimer=null;pull?.dispose();pull=null}
  mailPagingCleanup=cleanup;
  function rowNode(r){
   const f=query?r.folder:folder,g=query?r.gmailLabel:gmailLabel;
   const row=signatureMailRow(c,r,()=>openMessage(c,r,f,g,refreshList),false,query?null:{folder:f,gmailLabel:g,refresh:refreshList});
   if(query){const label=c.provider==='gmail'?(GMAIL_LABELS[g]??g):(MAIL_FOLDERS[f]??tr('Egyéni mappa','Custom folder'));row.append(node('span',label,'co-caption'))}
   return row;
  }
  function draw(){
   list.replaceChildren();let visible=0;
   for(const r of rowsByKey.values())if(!unreadOnly||r.unread){list.append(rowNode(r));visible++}
   if(!visible)list.append(node('p',tr('Nincs megjeleníthető levél.','No messages to display.'),'co-empty'));
   summary.textContent=(query?tr('Teljes postafiókos keresés','Entire mailbox search'):tr('Utolsó 90 nap','Last 90 days'))+' · '+rowsByKey.size+' '+tr('betöltött levél','loaded messages');
  }
  function updateFooter(){
   if(!active())return;
   more.hidden=!next;more.disabled=loading;
   status.textContent=loading?tr('További levelek betöltése…','Loading more messages…'):failed?tr('A további oldal nem érhető el. Frissítsd a listát, vagy próbáld újra.','More messages unavailable. Refresh or retry.'):partial?tr('A szolgáltató részleges találatokat adott. Pontosítsd a keresést, ha szükséges.','Provider returned partial results. Refine the search if needed.'):'';
   if(!next){stopPaging();return}
  }
  function nearEnd(){
   if(!active()){cleanup();return}
   if(next&&!loading&&!failed&&!unreadOnly&&scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop<120)void loadMore();
  }
  // Metadata is non-blocking for the first paint. Keep it serialized with
  // pagination to avoid adding database lock contention on the 2-slot pool.
  const meta=async()=>{
   try{
    if(c.provider==='gmail'){
     const folders=await api.gmailLabels(p,c,{signal});if(!active())return;
     select.replaceChildren();for(const f of folders)addFolder(f.id,f.name);select.value=gmailLabel??'INBOX';
     if(!query){const h=head.querySelector('h2');if(h)h.textContent=folders.find(f=>f.id===gmailLabel)?.name??title()}
    }
    const count=c.provider==='gmail'?await api.gmailLabelCount(p,c,{gmailLabel:gmailLabel??'INBOX',signal}):await api.folderCount(p,c,{folder:folder??'inbox',signal});
    if(active()&&!query&&Number.isSafeInteger(count)&&count>=0){const sub=head.querySelector('.co-caption');if(sub)sub.textContent=accountName(c)+' · '+count+' '+tr('olvasatlan','unread')}
   }catch(e){if(active()&&['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))stop()}
  };
  const metaDone=meta();
  async function refreshInbox(){
   if(!active()||loading)return false;
   loading=true;
   try{
    await metaDone;if(!active())return false;
    const page=await load(signal);
    if(!active())return false;
    const updated=mergeRefreshedMail([...rowsByKey.values()],page.rows,{hasNext:page.nextPageToken!==null||page.warnings.some(w=>w.code!=='page_limit')});
    openSwipe?.();rowsByKey.clear();for(const r of updated)rowsByKey.set(r.key,r);
    next=page.nextPageToken;partial=page.warnings.some(w=>w.code!=='page_limit');failed=false;
    more.textContent=tr('További 50 levél','Load more messages');more.onclick=()=>void loadMore();
    draw();scroller.scrollTop=0;if(next)scroller.addEventListener('scroll',nearEnd,{passive:true});
    await meta();return active();
   }catch(e){if(active()){if(['session_changed','unauthorized_profile','authentication_required'].includes(e?.message)){stop();return false}notice.textContent=tr('A frissítés nem sikerült. A meglévő levelek megmaradtak.','Refresh failed. Existing messages were kept.')}return false}
   finally{loading=false;if(active())updateFooter()}
  }
  if(!query&&(c.provider==='gmail'?gmailLabel==='INBOX':(folder??'inbox')==='inbox')){
   const indicator=node('div','','co-mail-pull-indicator'),label=node('span');indicator.hidden=true;indicator.setAttribute('role','status');indicator.setAttribute('aria-live','polite');
   const glyph=folderIcon('refresh');glyph.setAttribute('aria-hidden','true');indicator.append(glyph,label);view.insertBefore(indicator,list);
   pull=attachMailPullRefresh({scroller,view,indicator,label,isActive:active,isBusy:()=>loading,onRefresh:refreshInbox,en});
   const refreshButton=button('',()=>void pull?.trigger());refreshButton.className='co-mail-pull-button';refreshButton.title=tr('Frissítés','Refresh');refreshButton.setAttribute('aria-label',refreshButton.title);refreshButton.append(folderIcon('refresh'));tools.prepend(refreshButton);
  }
  async function loadMore(initial=false){
   if(!active()||loading||!next)return;
   loading=true;failed=false;updateFooter();
   try{
    await metaDone;if(!active())return;
    const target=initial?50:rowsByKey.size+50;
    // Never re-read the initial provider page; each chunk paints independently.
    for(let i=0;i<(progressive?5:1)&&next&&(!progressive||rowsByKey.size<target);i++){
     const token=next,page=await load(signal,token);
     if(!active())return;
     if(page.nextPageToken===token)throw Error('invalid_live_response');
     next=page.nextPageToken;partial||=page.warnings.some(w=>w.code!=='page_limit');
     const scroll=scroller.scrollTop,empty=list.querySelector('.co-empty');
     for(const r of page.rows){if(rowsByKey.has(r.key))continue;rowsByKey.set(r.key,r);if(!unreadOnly||r.unread){empty?.remove();list.append(rowNode(r))}}
     summary.textContent=(query?tr('Teljes postafiókos keresés','Entire mailbox search'):tr('Utolsó 90 nap','Last 90 days'))+' · '+rowsByKey.size+' '+tr('betöltött levél','loaded messages');
     scroller.scrollTop=scroll;
    }
   }catch(e){if(active()){if(['session_changed','unauthorized_profile','authentication_required'].includes(e?.message)){stop();return}failed=true;if(e?.message==='mail_page_expired'){next=null;more.hidden=false;more.disabled=false;more.textContent=tr('Lista frissítése','Refresh list');more.onclick=refreshList}}}
   finally{loading=false;if(active()){updateFooter();if(failed&&!next){more.hidden=false;more.disabled=false}}}
  }
  draw();if(next)scroller.addEventListener('scroll',nearEnd,{passive:true});updateFooter();
  if(workspace&&!workspace.isLoaded())void metaDone.then(()=>{if(active())void workspace.start()});
  if(progressive){
   console.info('CONNECT_ONE_GMAIL_FIRST_RENDER '+JSON.stringify({rows:first.rows.length,elapsedMs:Math.round(performance.now()-started)}));
   if(next&&rowsByKey.size<50)initialFillTimer=setTimeout(()=>{initialFillTimer=null;if(active()&&rowsByKey.size<50)void loadMore(true)},150);
  }
 }
 async function snapshot(c,kind,folder=c.provider==='gmail'?undefined:'inbox',maxPages=2,query='',unreadOnly=false,gmailLabel=c.provider==='gmail'&&kind==='mail'?'INBOX':undefined,folderContext=null){
  if(kind==='mail'&&LIVE_CONFIG.mailWindowSearchEnabled===true)return openPagedMail(c,folder,gmailLabel,folderContext,query,unreadOnly);
  if(kind!=='mail')folder=undefined;
  message('Adatok betöltése…');const start=new Date(),end=new Date(start.getTime()+30*86400000);
  const result=await run(async signal=>{const data=await api.snapshot(p,c,{kind,folder,gmailLabel,window:kind==='calendar'?{start:start.toISOString(),end:end.toISOString()}:undefined,maxPages,signal});if(kind==='mail'&&c.provider==='gmail'){const folders=await api.gmailLabels(p,c,{signal});let unread=null;try{unread=await api.gmailLabelCount(p,c,{gmailLabel,signal})}catch(e){if(signal.aborted||['session_changed','unauthorized_profile','reauthentication_required'].includes(e?.message))throw e}return {...data,folders,unread}}if(kind==='mail'){let unread=null;try{unread=await api.folderCount(p,c,{folder:folder??'inbox',signal})}catch(e){if(signal.aborted||['session_changed','unauthorized_profile','reauthentication_required'].includes(e?.message))throw e}return {...data,unread}}return data});if(!result)return;
  if(kind==='calendar'){
   try{await loadCalendarLabels()}catch{calendarLabels=new Map();calendarLabelsLoaded=false}
  }
  selectTab(kind==='mail'?'mail':'calendar');
  if(kind==='mail'){
   const folderName=c.provider==='gmail'?(result.folders?.find(x=>x.id===gmailLabel)?.name??GMAIL_LABELS[gmailLabel]??'Gmail'):folderContext?.name??MAIL_FOLDERS[folder]??tr('Beérkezett','Inbox');
   main.replaceChildren(signatureInboxHeader(folderName,accountName(c)+(result.unread!==null&&result.unread!==undefined?' · '+result.unread+' '+tr('olvasatlan','unread'):''),folderContext?.back??showMail,canWrite(c)?()=>compose(c,'send',null,()=>snapshot(c,kind,folder,maxPages,query,unreadOnly,gmailLabel,folderContext)):null));
   if(!result.complete){const info=node('details','','co-signature-info');info.append(node('summary',tr('Részleges lista','Partial list')),node('p',tr('Nem minden elem érhető el. A további levelek betölthetők, ha van következő oldal.','Not all items are available. Load more if another page exists.')));main.append(info)}
  }else main.replaceChildren(button(tr('‹ Vissza','‹ Back'),showCalendar),node('h2',accountName(c)+' · '+tr('Következő 30 nap','Next 30 days')),node('p',result.complete?'Olvasási pillanatkép.':'Részleges pillanatkép; nem minden elem érhető el.','co-caption'));
  if(kind==='calendar'&&LIVE_CONFIG.calendarFullEditEnabled===true)main.append(button(tr('További naptárak','Other calendars'),()=>chooseSecondaryCalendar([c])));
  const list=node('div','','co-list');
  const draw=()=>{
   list.replaceChildren();
   const visible=kind==='mail'?filterLoadedMail(result.rows,query,unreadOnly):result.rows;
   let currentDay='';
   for(const r of visible){
    if(kind==='mail'){
     const refreshList=()=>snapshot(c,kind,folder,maxPages,query,unreadOnly,gmailLabel,folderContext);
     list.append(signatureMailRow(c,r,()=>openMessage(c,r,folder,gmailLabel,refreshList),false,{folder,gmailLabel,refresh:refreshList}));continue;
    }
    const eventDate=new Date(r.allDay===true?r.startDate+'T12:00:00Z':r.start);
    const dayKey=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Budapest'}).format(eventDate);
    if(dayKey!==currentDay){list.append(node('h3',dayKey,'co-agenda-date'));currentDay=dayKey}
    const saved=calendarLabels.get(calendarKey(c,r));
    const assignee=saved?.assigned_to??defaultCalendarAssignee(profileKeyFor(p));
    const color=saved?.color??defaultCalendarColor(assignee);
    const box=tapRow(()=>openCalendarEvent(c,r,()=>snapshot(c,'calendar')),'co-calendar-event');
    box.style.setProperty('--co-event-color',color);
    const time=node('span','','co-calendar-event-time');
    time.append(node('strong',r.allDay===true?tr('Egész nap','All day'):new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(eventDate)));
    const body=node('span','','co-calendar-event-body');
    body.append(node('strong',r.title||tr('(Nincs cím)','(No title)')));
    body.append(node('span',r.allDay===true?tr('Egész napos esemény','All-day event'):new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(eventDate)+' – '+new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(new Date(r.end)),'co-secondary'));
    if(r.location)body.append(node('span',r.location,'co-calendar-location'));
    const tag=node('span',saved?.label||CALENDAR_ASSIGNEES[assignee].label,'co-calendar-tag');
    box.append(time,body,tag);list.append(box);
   }
   if(!visible.length)list.append(node('p',kind==='mail'?tr('Nincs megjeleníthető levél.','No messages to display.'):tr('Nincs megjeleníthető esemény.','No events to display.'),'co-empty'));
  };
  if(kind==='mail'){
   list.classList.add('co-signature-mail-list');
   const tools=node('div','','co-toolbar co-signature-inbox-tools');
   if(c.provider!=='gmail'&&!isProviderMailFolder(folder)){const sel=node('select','','co-tool');sel.setAttribute('aria-label','Mappa');for(const [id,title] of Object.entries(MAIL_FOLDERS)){const opt=node('option',title);opt.value=id;sel.append(opt)}sel.value=folder??'inbox';sel.onchange=()=>snapshot(c,'mail',sel.value);tools.append(sel);}
   
   if(c.provider==='gmail'){const sel=node('select','','co-tool');sel.setAttribute('aria-label','Gmail mappa vagy címke');for(const f of result.folders){const opt=node('option',f.name);opt.value=f.id;sel.append(opt)}sel.value=gmailLabel;sel.onchange=()=>snapshot(c,'mail',undefined,2,'',false,sel.value);tools.append(sel);}
   const search=node('input','','co-search');search.type='search';search.placeholder='Keresés a betöltött tárgyakban';search.setAttribute('aria-label','Keresés a betöltött tárgyakban');search.value=query;search.oninput=()=>{query=search.value;draw()};
   const label=node('label',' Csak olvasatlan','co-caption'),check=node('input');check.type='checkbox';check.checked=unreadOnly;check.onchange=()=>{unreadOnly=check.checked;draw()};label.prepend(check);const filters=node('details','','co-signature-filters');filters.open=Boolean(query||unreadOnly);filters.append(node('summary',tr('Keresés és szűrés','Search and filter')),search,label,node('p',result.rows.length+' '+tr('betöltött levél','loaded messages'),'co-caption'));tools.append(filters);main.append(tools);
  }
  draw();main.append(list);
  if(kind==='mail'&&maxPages<10&&result.warnings.some(w=>w.code==='page_limit'))main.append(button('További levelek betöltése',()=>snapshot(c,kind,folder,Math.min(10,maxPages+2),query,unreadOnly,gmailLabel,folderContext)));
 }
 async function showSmartFolders(){
  selectTab('smart');
  message('Smart mappák betöltése…');const result=await run(signal=>api.smartFolders(p,{signal}));
  if(result){smartRules=result;renderSmartFolders()}
 }
 function renderSmartFolders(){
  main.replaceChildren(button('‹ Fiókok',refresh),node('h2','Smart mappák'),node('p','Virtuális beérkezett mappák, a levelek áthelyezése nélkül.','co-caption'));
  for(const rule of [...SMART_BUILTINS,...smartRules]){
   const box=node('div','','co-panel co-smart-card');const row=tapRow(()=>openSmartFolder(rule),'co-smart-open');row.append(node('strong',rule.name));box.append(row);
   if(!SMART_BUILTINS.includes(rule)){
    const actions=node('div','','co-smart-actions');actions.append(button('Szerkesztés',()=>editSmartFolder(rule)),button('Törlés',async()=>{
     if(!window.confirm('Törlöd a Smart mappa szabályát? A levelek megmaradnak.'))return;
     const result=await run(signal=>api.smartFolders(p,{rules:smartRules.filter(x=>x.id!==rule.id),signal}));if(result){smartRules=result;renderSmartFolders()}
    }));box.append(actions);
   }
   main.append(box);
  }
  if(smartRules.length<20)main.append(button('+ Új Smart mappa',()=>editSmartFolder()));
 }
 function editSmartFolder(rule=null){
  const form=node('form','','co-panel co-compose'),name=node('input'),query=node('input'),all=node('input'),unread=node('input');
  form.append(node('h2',rule?'Smart mappa szerkesztése':'Új Smart mappa'));
  name.type='text';name.maxLength=80;name.required=true;name.value=rule?.name??'';
  query.type='text';query.maxLength=200;query.value=rule?.query??'';
  all.type=unread.type='checkbox';all.checked=rule===null||rule.accountKeys===null;unread.checked=rule?.unreadOnly??false;
  for(const [text,input] of [['Mappa neve',name],['Tárgy tartalmazza (opcionális)',query],['Csak olvasatlan',unread],['Minden fiók',all]]){const label=node('label',text,'co-compose-label');label.append(input);form.append(label)}
  const selected=new Map(),group=node('fieldset','','co-panel');group.append(node('legend','Kiválasztott fiókok (maximum '+SMART_ACCOUNT_LIMIT+')'));
  for(const c of rows){const key=connectionKey(c),check=node('input');check.type='checkbox';check.checked=rule?.accountKeys?.includes(key)??false;selected.set(key,check);const label=node('label',accountName(c),'co-compose-label');label.prepend(check);group.append(label)}
  group.disabled=all.checked;all.onchange=()=>{group.disabled=all.checked};form.append(group);
  const status=node('p','','co-caption'),save=node('button','Mentés','co-tool'),cancel=button('Mégse',renderSmartFolders);save.type='submit';let busy=false;
  form.onsubmit=async e=>{e.preventDefault();if(busy)return;
   let rules;try{
    const accountKeys=all.checked?null:[...selected].filter(([,check])=>check.checked).map(([key])=>key);
    if(accountKeys!==null&&!accountKeys.length)throw Error('invalid_smart_folders');
    const next={id:rule?.id??crypto.randomUUID(),name:name.value,query:query.value,unreadOnly:unread.checked,accountKeys};
    rules=projectSmartFolders([...smartRules.filter(x=>x.id!==next.id),next],{allowedKeys:rows.map(connectionKey)});
   }catch{status.textContent='Adj meg érvényes nevet és legfeljebb '+SMART_ACCOUNT_LIMIT+' fiókot.';return}
   busy=true;save.disabled=true;cancel.disabled=true;
   const result=await run(signal=>api.smartFolders(p,{rules,signal}));
   if(result){smartRules=result;renderSmartFolders()}else{busy=false;save.disabled=false;cancel.disabled=false}
  };
  form.append(save,cancel,status);main.replaceChildren(form);
 }
 async function openSmartFolder(rule,maxPages=2){
  message('Smart mappa leveleinek betöltése…');
  const collect=async signal=>{
   const selection=smartSources(p,rows,rule),snapshots=[];
   for(const c of selection.sources){
    if(signal.aborted)throw Error('request_aborted');
    let result=null;
    try{result=await api.snapshot(p,c,{kind:'mail',maxPages,signal,...(c.provider==='gmail'?{gmailLabel:'INBOX'}:{folder:'inbox'})})}
    catch(e){if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e}
    snapshots.push({accountKey:connectionKey(c),result});
   }
   return {...mergeSmartSnapshots(p,rule,selection.sources,snapshots),selection};
  };
  let result=await run(collect);if(!result)return;
  const generation=epoch,signal=controller.signal;
  const head=signatureInboxHeader(rule.name,tr('Smart mappák','Smart folders')+' · '+result.rows.filter(x=>x.unread).length+' '+tr('olvasatlan találat','unread matches'),showSmartFolders,rows.some(canWrite)?()=>chooseComposeAccount(()=>openSmartFolder(rule,maxPages)):null);
  const info=node('div'),list=node('div','','co-list co-signature-mail-list'),more=button('További levelek betöltése',()=>openSmartFolder(rule,Math.min(10,maxPages+2)));
  main.replaceChildren(head,info,list,more);
  const active=()=>list.isConnected&&generation===epoch&&profile()===p&&!liveTabs.hidden&&!signal.aborted;
  function paint(){
   const partial=!result.complete||result.selection.limited||result.selection.unavailable>0;
   info.replaceChildren(node('p',partial?'Részleges nézet: nem minden levél vagy fiók érhető el.':'A kiválasztott fiókok beérkezett levelei.','co-caption'),node('p',result.rows.length+' '+tr('betöltött találat','loaded matches'),'co-caption'));
   if(result.failed||result.selection.unavailable)info.append(node('p',(result.failed+result.selection.unavailable)+' fiók nem elérhető.','co-caption'));
   if(result.selection.limited)info.append(node('p','Egyszerre legfeljebb '+SMART_ACCOUNT_LIMIT+' aktív fiók tölthető be.','co-caption'));
   const sub=head.querySelector('.co-caption');if(sub)sub.textContent=tr('Smart mappák','Smart folders')+' · '+result.rows.filter(x=>x.unread).length+' '+tr('olvasatlan találat','unread matches');
   const byKey=new Map(result.selection.sources.map(c=>[connectionKey(c),c]));
   list.replaceChildren();
   for(const r of result.rows){const c=byKey.get(r.accountKey);if(!c)continue;list.append(signatureMailRow(c,r,()=>openMessage(c,r,c.provider==='gmail'?undefined:'inbox',c.provider==='gmail'?'INBOX':undefined,()=>openSmartFolder(rule,maxPages)),true));}
   if(!result.rows.length)list.append(node('p','Nincs betöltött találat.','co-empty'));
   more.hidden=result.complete||maxPages>=10||!result.selection.sources.length;
  }
  paint();
  if(rule.id==='all-inbox'){
   let busy=false;
   const indicator=node('div','','co-mail-pull-indicator'),label=node('span');indicator.hidden=true;indicator.setAttribute('role','status');indicator.setAttribute('aria-live','polite');indicator.append(folderIcon('refresh'),label);main.insertBefore(indicator,list);
   const pull=attachMailPullRefresh({scroller:main,view:list,indicator,label,isActive:active,isBusy:()=>busy,onRefresh:async()=>{
    if(!active()||busy)return false;
    busy=true;more.disabled=true;
    try{
     const fresh=await collect(signal);if(!active())return false;
     // Keep the existing combined list if one of its accounts could not be refreshed.
     if(fresh.failed||fresh.selection.unavailable>result.selection.unavailable)throw Error('partial_refresh');
     result=fresh;paint();main.scrollTop=0;return true;
    }catch(e){if(active()){if(['session_changed','unauthorized_profile','authentication_required'].includes(e?.message)){stop();return false}notice.textContent=tr('A frissítés nem sikerült. A meglévő levelek megmaradtak.','Refresh failed. Existing messages were kept.')}return false}
    finally{busy=false;if(active())more.disabled=false}
   },en});
   const refreshButton=button('',()=>void pull.trigger());refreshButton.className='co-mail-pull-button';refreshButton.title=tr('Frissítés','Refresh');refreshButton.setAttribute('aria-label',refreshButton.title);refreshButton.append(folderIcon('refresh'));head.append(refreshButton);
   mailPagingCleanup=()=>pull.dispose();
  }
 }
 function nativePairPanel(){
  if(!nativePairMode||liveTabs.hidden||profile()!==p)return;
  const offer=window.__shoNativeWidgetPairOffer;
  if(!offer||typeof offer.ticket!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(offer.ticket)||typeof offer.keyHash!=='string'||!/^[a-f0-9]{64}$/.test(offer.keyHash)||!['m','z'].includes(offer.profile))return;
  if(nativePairTicket===offer.ticket)return;
  nativePairTicket=offer.ticket;
  const panel=node('section','','co-panel co-compose'),status=node('p','','co-caption');
  status.setAttribute('role','status');
  panel.append(node('h2',tr('Widget csatlakoztatása','Connect widget')));
  if(offer.profile!==p){
   const deviceName=offer.profile==='z'?'Zsolt':'Mónika',webName=p==='z'?'Zsolt':'Mónika';
   const correction=button(tr('Váltás erre: ','Switch to: ')+deviceName,()=>{
    const current=window.__shoNativeWidgetPairOffer;
    if(correction.disabled||!panel.isConnected||profile()!==p||liveTabs.hidden||current?.ticket!==offer.ticket||current?.profile!==offer.profile||current?.keyHash!==offer.keyHash)return;
    // Explicit UI preference change only. A fresh document must obtain a
    // verified session and a fresh native offer; never approve here.
    correction.disabled=true;
    try{localStorage.setItem('hh-profile',offer.profile);if(profile()!==offer.profile)throw Error('profile_preference_failed')}
    catch{correction.disabled=false;status.textContent=tr('A profilváltás nem sikerült.','Profile switch failed.');return}
    clear();liveTabs.hidden=true;location.reload();
   });
   panel.append(node('p',tr('A telefonhoz rendelt profil: ','Device owner: ')+deviceName,'co-caption'),node('p',tr('Aktív SHO-profil: ','Active SHO profile: ')+webName,'co-caption'),node('p',tr('Csak akkor válts, ha ez valóban a telefon tulajdonosa. A váltás nem párosít és nem módosít GPS-beállítást.','Switch only if this is the actual device owner. Switching does not pair or change GPS settings.'),'co-caption'),correction,status,button(tr('Vissza','Back'),render));main.replaceChildren(panel);return;
  }
  panel.append(node('p',tr('A Mail és Calendar widget egy közös, csak olvasási jogosultságú kapcsolatot kap. A párosítás 30 napig, vagy a SHO-munkamenet megszűnéséig él. Új jóváhagyás felváltja a profil korábbi widgetkapcsolatát.','Mail and Calendar share one read-only connection for up to 30 days or until the SHO session ends. Approval replaces the previous widget connection.'),'co-caption'));
  const titles=node('input');titles.type='checkbox';
  const label=node('label',tr('Levéltárgyak és eseménynevek megjelenítése (opcionális)','Show mail subjects and event names (optional)'),'co-compose-label');label.prepend(titles);
  const fallback=node('a',tr('Befejezés ezen a telefonon','Finish on this phone'),'co-tool');fallback.hidden=true;
  const approve=button(tr('Csatlakoztatás','Connect'),async()=>{
   if(approve.disabled||!panel.isConnected||liveTabs.hidden||profile()!==p||window.__shoNativeWidgetPairOffer?.ticket!==offer.ticket||window.__shoNativeWidgetPairOffer?.profile!==p||window.__shoNativeWidgetPairOffer?.keyHash!==offer.keyHash)return;
   approve.disabled=true;titles.disabled=true;status.textContent=tr('Párosítás…','Pairing…');
   const result=await run(signal=>api.widgetPair(p,{action:'pair',keyHash:offer.keyHash,showTitles:titles.checked,signal}));
   if(result!==true||!panel.isConnected||profile()!==p)return;
   status.textContent=tr('A szerver jóváhagyta. A telefon befejezi a párosítást.','Server approved. Finishing on the phone.');
   fallback.href='healthhubconnect://co-widget-pair-done?request='+encodeURIComponent(offer.ticket);
   fallback.hidden=false;
   // Native completion carries only the request ticket, never credentials.
   // Explicit link remains usable if WebView blocks automatic navigation.
   location.href=fallback.href;
  });
  const resultHandler=e=>{
   if(e.detail?.ticket!==offer.ticket||profile()!==p||!panel.isConnected)return;
   if(e.detail.accepted===true){fallback.hidden=true;status.textContent=tr('Párosítás mentve. A widget frissítése elindult.','Pairing saved. Widget refresh started.');}
   else status.textContent=tr('A készülék nem tudta menteni a párosítást. Próbáld újra a widget beállításaiból.','The device could not save the pairing. Retry from widget settings.');
  };
  if(nativePairResult)window.removeEventListener('sho-native-widget-pair-result',nativePairResult);
  nativePairResult=resultHandler;window.addEventListener('sho-native-widget-pair-result',resultHandler);
  panel.append(label,approve,status,fallback,button(tr('Vissza','Back'),render));
  main.replaceChildren(panel);
 }
 function widgetPairPanel(){
  const form=node('form','','co-panel co-compose'),code=node('input'),titles=node('input');
  form.append(node('h2','Android widget csatlakoztatása'),node('p','Az Android widget beállításaiban generált párosítási kódot másold ide. Ez csak olvasási jogosultságot ad, 30 napig, vagy a SHO munkamenet megszűnéséig. Új párosítás felülírja a profil előző widgetkapcsolatát.','co-caption'));
  code.maxLength=64;code.required=true;code.placeholder='64 karakteres párosítási kód';code.autocomplete='off';titles.type='checkbox';
  const label=node('label','Levéltárgyak és eseménynevek megjelenítése a kezdőképernyőn','co-compose-label');label.prepend(titles);
  const save=node('button','Párosítás','co-tool');save.type='submit';const status=node('p','','co-caption');
  form.onsubmit=async e=>{e.preventDefault();const keyHash=code.value.trim().toLowerCase();if(!/^[a-f0-9]{64}$/.test(keyHash)){status.textContent='Érvénytelen kód.';return}
   save.disabled=true;const result=await run(signal=>api.widgetPair(p,{action:'pair',keyHash,showTitles:titles.checked,signal}));save.disabled=false;
   if(result===true){code.value='';status.textContent='Párosítva. Frissítsd az Android widgetet.'}
  };
  form.append(code,label,save,button('Widgetkapcsolat megszüntetése',async()=>{if(!window.confirm('Megszünteted a profil widgetkapcsolatát?'))return;const result=await run(signal=>api.widgetPair(p,{action:'revoke',signal}));if(result===false)status.textContent='Kapcsolat megszüntetve.'}),button('Vissza',render),status);
  main.replaceChildren(form);
 }
 async function showBudySettings(){
  if(!BUDY_NATIVE_PAIRING_PILOT||profile()!==p||liveTabs.hidden)return;
  controller?.abort();epoch++;selectTab('accounts');
  const loading=node('p',tr('Budy beállítások betöltése…','Loading Budy settings…'),'co-panel');
  main.replaceChildren(loading,button(tr('Vissza','Back'),render));
  try{
   const initial=await api.budySettings(p);
   if(!loading.isConnected||profile()!==p||liveTabs.hidden)return;
   let panel;
   const isActive=()=>panel?.isConnected===true&&profile()===p&&!liveTabs.hidden;
   panel=createBudySettingsPanel({profile:p,rows,accountName,initial,back:render,isActive,en,testOnly:true,
    save:async()=>{throw Error('native_test_only')},
    nativePair:async action=>{
     if(!['issue','test','revoke'].includes(action))throw Error('native_test_only');
     if(!isActive()||window.Notification?.permission!=='granted')throw Error('notification_device_unavailable');
     const reg=await navigator.serviceWorker?.getRegistration('/berlet-app/sh9/'),sub=await reg?.pushManager?.getSubscription();
     if(!isActive()||!sub?.endpoint)throw Error('notification_device_unavailable');
     return api.budyNativePair(p,{action,endpoint:sub.endpoint});
    }});
   main.replaceChildren(panel);
  }catch{if(loading.isConnected)loading.textContent=tr('Budy beállításai nem érhetők el.','Budy settings are unavailable.')}
 }
 function render(){
  selectTab('accounts');
  main.replaceChildren(button('‹ Mail',showMail),node('h2',tr('Személyes iroda','Personal office')),node('p',LIVE_CONFIG.mailWriteEnabled===true?'Írási pilot: a küldéshez külön jogosultság és megerősítés kell.':'Olvasási pilot. Nincs küldés, szerkesztés vagy törlés.','co-caption'));
  const actions=node('div','','co-live-actions');actions.append(button(tr('Mail','Mail'),showMail),button(tr('Naptár','Calendar'),openCalendarHome),button(tr('Smart mappák','Smart folders'),showSmartFolders),button('Android Widget',widgetPairPanel));
  const people=node('a',tr('Névjegyek','Contacts'),'co-tool');people.href='../../staging/smart-connect/?view=connect';actions.append(people);if(BUDY_NATIVE_PAIRING_PILOT)actions.append(button(tr('Budy · Android teszt','Budy · Android test'),showBudySettings));main.append(actions,node('h2',tr('Csatlakoztatott fiókok','Connected accounts')));
  const bar=node('div','','co-toolbar');for(const [provider,label] of Object.entries(labels))bar.append(button('+ '+label,()=>connect(provider)));main.append(bar);
  for(const [i,c] of rows.entries()){
   const box=paintAccount(node('div','','co-panel co-live-account'),c);
   const title=node('strong',accountName(c)+' · '+(i+1));
   const orderBar=node('div','','co-account-order');
   const up=button('↑',()=>moveAccount(c,-1)),down=button('↓',()=>moveAccount(c,1));
   up.setAttribute('aria-label',tr('Fiók feljebb: '+accountName(c),'Move account up: '+accountName(c)));
   down.setAttribute('aria-label',tr('Fiók lejjebb: '+accountName(c),'Move account down: '+accountName(c)));
   up.title=tr('Feljebb','Move up');down.title=tr('Lejjebb','Move down');
   up.disabled=i===0;down.disabled=i===rows.length-1;
   orderBar.append(up,down);
   box.append(title,orderBar,node('p',c.status==='active'?tr('Aktív','Active'):tr('Újrahitelesítés szükséges','Reauthentication required'),'co-caption'));
   if(c.status==='active')box.append(button('Mail',()=>snapshot(c,'mail')),button(tr('Naptár','Calendar'),()=>{calendarDefaultPending=false;calendarAccountFilter=connectionKey(c);showCalendar()}));
   else box.append(button('Újrahitelesítés',()=>connect(c.provider)));
   box.append(button(tr('Beállítások','Settings'),()=>editAccount(c)));
   main.append(box);
  }
  if(!rows.length)main.append(node('p',tr('Még nincs csatlakoztatott fiók.','No connected accounts yet.'),'co-empty'));
 }
 const folderIcons={
 envelope:['M3 5h18v14H3z','m3 6 9 7 9-7'],compose:['M3 5h18v14H3z','M3 6l9 7 3-2','M14 16l2.5-.5 5-5-2-2-5 5z'],attachment:['M21 11.5l-8.5 8.5a6 6 0 0 1-8.5-8.5L14 2a4 4 0 0 1 5.7 5.7l-10 10a2 2 0 0 1-2.8-2.8l8.5-8.5'],calendar:['M3 5h18v16H3z','M7 2v6m10-6v6M3 10h18'],'calendar-add':['M3 5h18v16H3z','M7 2v6m10-6v6M3 10h18','M9 15h6m-3-3v6'],inbox:['M3 4h18l2 11v5H1v-5z','M1 15h7l2 3h4l2-3h7'],star:['m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'],junk:['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20','m5 19 14-14'],draft:['M6 2h8l5 5v15H6z','M14 2v6h5'],sent:['m2 3 20 9-20 9 4-9z','M6 12h16'],trash:['M3 6h18','M8 6V3h8v3','m5 6 1 15h12l1-15','M10 10v7m4-7v7'],archive:['M3 3h18v5H3z','M5 8v13h14V8','M9 12h6'],folder:['M2 5h8l2 3h10v13H2z'],chevron:['m6 9 6 6 6-6'],settings:['M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8','m9 2-1 3-3 1-3 3 2 3-2 3 3 3 3 1 1 3h6l1-3 3-1 3-3-2-3 2-3-3-3-3-1-1-3z'],refresh:['M20 7a9 9 0 1 0 1 9','M20 2v6h-6']
 };
 function folderIcon(name){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 for(const d of folderIcons[name]??folderIcons.folder){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path)}return svg;
 }
 const premiumFolderNames={
 inbox:['Beérkezett','Inbox','inbox'],INBOX:['Beérkezett','Inbox','inbox'],STARRED:['Csillagozott','Starred','star'],junkemail:['Levélszemét','Junk','junk'],SPAM:['Levélszemét','Spam','junk'],drafts:['Piszkozatok','Drafts','draft'],DRAFT:['Piszkozatok','Drafts','draft'],sentitems:['Elküldött','Sent','sent'],SENT:['Elküldött','Sent','sent'],deleteditems:['Törölt','Deleted','trash'],TRASH:['Törölt','Trash','trash'],archive:['Archívum','Archive','archive'],ARCHIVE:['Archívum','Archive','archive']
 };
 const premiumGraph=['inbox','junkemail','drafts','sentitems','deleteditems','archive'];
 const premiumGmail=['INBOX','STARRED','SPAM','DRAFT','SENT','TRASH','ARCHIVE'];
 let workspaceEntry=0;
 async function enterAccountWorkspace(c,classic){
  const origin=main.firstElementChild,entry=++workspaceEntry,key=connectionKey(c);
  const valid=()=>profile()===p&&!liveTabs.hidden&&rows.some(r=>r.status==='active'&&connectionKey(r)===key);
  if(!valid())return;
  const allowed=LIVE_CONFIG.mailWindowSearchEnabled===true&&await readWorkspaceFlag(p);
  if(!valid()||entry!==workspaceEntry||!origin?.isConnected)return;
  if(!allowed){classic();return}
  controller?.abort();epoch++;
  const workspace=createAccountWorkspace({owner:session.ownerId,profile:p,account:c,key,accountLabel:overviewIdentities.get(key)??accountName(c),hero:luxuryProfileHero(),icon:folderIcon,api,en,storage:(()=>{try{return localStorage}catch{return null}})(),isActive:valid,
   onSelect:f=>openWorkspaceFolder(f),
   onHome:showMail,
   onCalendar:openCalendarHome,
   onClassic:f=>{workspace.dispose();void snapshot(c,'mail',c.provider==='gmail'?undefined:f.folder,2,'',false,c.provider==='gmail'?f.folder:undefined,{name:f.name,back:showMail})},
   onManage:()=>{workspace.dispose();showOutlookFolders(c)}});
  function openWorkspaceFolder(f){
   if(!valid())return;
   const folder=c.provider==='gmail'?undefined:f.folder,label=c.provider==='gmail'?f.folder:undefined;
   void openPagedMail(c,folder,label,{name:f.name,back:showMail,workspace,workspaceFolder:f});
  }
  main.replaceChildren(workspace.root);
  openWorkspaceFolder({folder:c.provider==='gmail'?'INBOX':'inbox',name:tr('Beérkezett üzenetek','Inbox'),glyph:'inbox'});
 }
 function showOutlookFolders(c){
  if(profile()!==p){stop();return}
  controller?.abort();epoch++;selectTab('mail');
  const panel=createOutlookFolderPanel({accountLabel:accountName(c),en,canCreate:canWrite(c),isActive:()=>profile()===p&&panel.root.isConnected,
   request:folderTreeAction=>api.outlookFolderTree(p,c,{folderTreeAction}),
   onOpen:f=>snapshot(c,'mail',f.folder,2,'',false,undefined,{name:f.name,back:()=>showOutlookFolders(c)}),
   onBack:showMail});
  main.replaceChildren(panel.root);void panel.load();
 }
 function luxuryProfileHero(){
  const hero=node('div','','co-luxury-hero'),portrait=node('span','','co-luxury-avatar'),name=p==='m'?'Mónika':'Zsolt',src=window.HH_GOLDEN_AVATARS_V529?.[p];
  if(typeof src==='string'&&src.startsWith('data:image/webp;base64,')){const image=node('img');image.src=src;image.alt='';portrait.append(image)}else portrait.textContent=name.slice(0,1);
  const copy=node('div','','co-luxury-profile-copy');copy.append(node('strong',name));
  const brand=node('span','SHO','co-luxury-hero-brand');brand.setAttribute('aria-hidden','true');
  hero.append(portrait,copy,brand);return hero;
 }
 function showMail(){
 invalidateLauncherUnread();
 if(profile()!==p||liveTabs.hidden){stop();return}
 controller?.abort();epoch++;selectTab('mail');
 const view=node('section','','co-premium-overview'),tools=node('div','','co-premium-toolbar'),summary=node('p',tr('Olvasatlan levelek · élő mappaszámok','Unread mail · live folder counts'),'co-premium-caption');
 const reload=button('',()=>refresh('mail'));reload.className='co-premium-refresh';reload.setAttribute('aria-label',tr('Fiókok frissítése','Refresh accounts'));reload.append(folderIcon('refresh'));
 const all=button('Mail',()=>{selectTab('smart');void openSmartFolder(SMART_BUILTINS[0])});all.className='co-premium-all co-premium-view-button';all.setAttribute('aria-pressed','true');all.title=tr('Összes beérkezett','All inboxes');all.prepend(folderIcon('envelope'));
 summary.setAttribute('role','status');reload.setAttribute('aria-describedby','coFolderCountStatus');summary.id='coFolderCountStatus';
 const calendar=button(tr('Naptár','Calendar'),openCalendarHome);calendar.className='co-premium-calendar co-premium-view-button';calendar.setAttribute('aria-pressed','false');calendar.prepend(folderIcon('calendar'));
 const hero=luxuryProfileHero();if(rows.some(canWrite))hero.append(newMailEntry(showMail));view.append(hero);tools.append(all,calendar);view.append(tools,summary);
 const shortcuts=node('div','','co-luxury-account-shortcuts');view.append(shortcuts);
 const previewCard=node('details','','co-inbox-preview');previewCard.open=false;
 const previewHead=node('summary','','co-inbox-preview-toggle');previewHead.append(node('span',tr('Legutóbbi levelek','Latest messages'),'co-inbox-heading'),folderIcon('chevron'));
 const preview=node('div','','co-inbox-preview-body');preview.append(node('p',tr('Az utolsó 5 levél az aktív fiókokból.','The latest 5 messages across active accounts.'),'co-caption'));
 previewCard.append(previewHead,preview);
 const previewStatus=node('p',tr('Levelek betöltése…','Loading messages…'),'co-caption');previewStatus.setAttribute('role','status');preview.append(previewStatus);
 view.append(previewCard);
 const stack=node('div','','co-premium-stack');view.append(stack);
 const gear=button('',()=>{controller?.abort();epoch++;render()});gear.className='co-premium-settings';gear.setAttribute('aria-label',tr('Connect One beállítások','Connect One settings'));gear.title=tr('Beállítások','Settings');gear.append(folderIcon('settings'));
 const controls=node('div','','co-premium-controls');controls.append(gear,reload);tools.append(controls);
 main.replaceChildren(view);
 const active=[],palette=['#EA4335','#0078D4','#7B61A8','#34A853','#64748B'];
 const formatter=new Intl.NumberFormat(en?'en-GB':'hu-HU');
 const timeFormatter=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'});
 for(const [i,c] of rows.entries()){
 const key=connectionKey(c),card=node('details','','co-premium-account');card.open=expandedAccounts.get(key)??true;card.ontoggle=()=>{if(card.isConnected)expandedAccounts.set(key,card.open)};
 const color=c.preferences?.color;card.style.setProperty('--co-account',/^#[0-9a-f]{6}$/i.test(color??'')?color:palette[i%palette.length]);
 const head=node('summary','','co-premium-head'),identity=node('div','','co-premium-identity');
 const title=node('strong',c.preferences?.name||overviewIdentities.get(key)||labels[c.provider]+' '+(i+1),'co-premium-name');
 const address=node('span','','co-premium-address');address.hidden=true;
 const stamp=node('span',c.status==='active'?tr('Beérkezett · olvasatlan','Inbox · unread'):tr('Újrahitelesítés szükséges','Reauthentication required'),'co-premium-stamp');
 identity.append(title,address,stamp);
 const total=node('span','–','co-premium-total');total.setAttribute('aria-label',tr('Beérkezett olvasatlan levelek','Unread inbox messages'));
 const arrow=folderIcon('chevron');arrow.classList.add('co-premium-chevron');
 head.append(folderIcon('envelope'),identity,total,arrow);card.append(head);
 const body=node('div','','co-premium-folders');card.append(body);stack.append(card);
 const folderNodes=new Map();
 const addFolder=(id,fallback)=>{
 if(folderNodes.has(id))return;
 const def=premiumFolderNames[id],caption=def?tr(def[0],def[1]):fallback;
 const row=button('',()=>snapshot(c,'mail',c.provider==='gmail'?undefined:id,2,'',false,c.provider==='gmail'?id:undefined));row.className='co-premium-folder';row.dataset.folder=id;
 const count=node('span','–','co-premium-count');count.title=tr('Olvasatlan darabszám','Unread count');row.append(folderIcon(def?.[2]??'folder'),node('span',caption,'co-premium-folder-name'),count);body.append(row);folderNodes.set(id,count);
 };
 if(c.status!=='active'){body.append(button(tr('Újrahitelesítés','Reconnect'),()=>connect(c.provider)));continue}
 for(const id of c.provider==='gmail'?premiumGmail:premiumGraph)addFolder(id,id);
 if(c.provider!=='gmail')body.append(button(tr('Outlook mappák','Outlook folders'),()=>enterAccountWorkspace(c,()=>showOutlookFolders(c))));
 const shortcut=button('',()=>enterAccountWorkspace(c,()=>snapshot(c,'mail',c.provider==='gmail'?undefined:'inbox',2,'',false,c.provider==='gmail'?'INBOX':undefined)));
 shortcut.className='co-luxury-account-tile';shortcut.style.setProperty('--co-account',/^#[0-9a-f]{6}$/i.test(color??'')?color:palette[i%palette.length]);
 const tileCount=node('span','–','co-luxury-account-count'),tileName=node('span',c.preferences?.name||labels[c.provider],'co-luxury-account-name');
 shortcut.append(folderIcon('envelope'),tileCount,tileName);shortcuts.append(shortcut);
 active.push({c,title,address,stamp,total,folderNodes,addFolder,key,tileCount});
 }
 if(!rows.length){previewStatus.textContent=tr('Még nincs csatlakoztatott fiók.','No connected accounts yet.');stack.append(node('p',tr('Még nincs csatlakoztatott fiók.','No connected accounts yet.'),'co-empty'),button(tr('Fiók hozzáadása','Add account'),render));return}
 if(!active.length){previewStatus.textContent=tr('Nincs aktív fiók.','No active accounts.');return}
 // Bounded sequential metadata reads; no message bodies or persistent cache. Inbox first.
 const visible=()=>view.isConnected&&profile()===p&&!liveTabs.hidden;
 void run(async signal=>{
 let budget=40,unavailable=false,limited=false;
 const inboxCounts=[];
 const read=async task=>{
 if(!visible())throw Error('request_aborted');
 if(budget<=0){limited=true;return null}budget--;
 try{return await task()}catch(e){
 if(!visible()||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e;
 if(['rate_limited','provider_rate_limited'].includes(e?.message))budget=0;
 unavailable=true;return null;
 }};
 const updateCount=async(a,id)=>{
 const count=await read(()=>a.c.provider==='gmail'?api.gmailLabelCount(p,a.c,{gmailLabel:id,signal}):api.folderCount(p,a.c,{folder:id,signal}));
 if(!visible())return;
 if(Number.isSafeInteger(count)&&count>=0){const value=formatter.format(count);a.folderNodes.get(id).textContent=value;if(id==='INBOX'||id==='inbox'){a.total.textContent=value;a.tileCount.textContent=value;a.stamp.textContent=tr('Beérkezett · ','Inbox · ')+timeFormatter.format(new Date());inboxCounts.push(count);}}
 };
 for(const a of active){await updateCount(a,a.c.provider==='gmail'?'INBOX':'inbox');if(!visible()||signal.aborted)return;}
 if(visible()&&!signal.aborted)saveLauncherUnread(unreadStorage,p,session,inboxCounts,active.length);
 for(const a of active){
 if(LIVE_CONFIG.mailWriteEnabled===true){
 const result=await read(()=>api.mailIdentity(p,a.c,{signal}));
 if(!visible())return;
 if(result?.address){overviewIdentities.set(a.key,result.address);if(a.c.preferences?.name){a.address.textContent=result.address;a.address.hidden=false}else a.title.textContent=result.address;}
 }
 if(a.c.provider==='gmail'){
 const folders=await read(()=>api.gmailLabels(p,a.c,{signal}));
 if(!visible())return;
 for(const f of folders??[])if(!Object.hasOwn(GMAIL_LABELS,f.id))a.addFolder(f.id,f.name);
 }
 for(const id of a.folderNodes.keys()){
 if(!visible())return;
 if(id==='inbox'||id==='INBOX'||id==='ARCHIVE')continue;
 if(budget<=0){limited=true;break}
 await updateCount(a,id);
 }}
 if(visible())summary.textContent=limited?tr('Részleges mappaszámok · frissíts később','Partial folder counts · refresh later'):unavailable?tr('Olvasatlan levelek · egyes adatok nem elérhetők','Unread mail · some counts unavailable'):tr('Olvasatlan levelek · – = nincs elérhető számláló','Unread mail · – = count unavailable');
 return true;
 }).then(ok=>{
  if(ok!==true||!visible())return;
  void run(async signal=>{
   const candidates=[];let partial=false;
   for(const a of active){
    if(signal.aborted||!visible())throw Error('request_aborted');
    const folder=a.c.provider==='gmail'?undefined:'inbox',gmailLabel=a.c.provider==='gmail'?'INBOX':undefined;
    try{
     const result=await api.snapshot(p,a.c,{kind:'mail',folder,gmailLabel,maxPages:1,signal});
     for(const r of result.rows)candidates.push({c:a.c,r,folder,gmailLabel});
     if(!result.complete)partial=true;
    }catch(e){
     if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e;
     partial=true;
    }
   }
   candidates.sort((a,b)=>b.r.at.localeCompare(a.r.at));
   const latest=candidates.slice(0,5);
   preview.replaceChildren();
   for(const item of latest){
    if(signal.aborted||!visible())throw Error('request_aborted');
    let sender=accountName(item.c),brandAddress=item.c.provider==='gmail'?item.r.sender:'',rawBrandHeader=item.c.provider==='gmail';
    try{
     const detail=await api.readMessage(p,item.c,{messageId:item.r.id,...(item.folder===undefined?{}:{folder:item.folder}),signal});
     sender=detail.from?.name||detail.from?.address||sender;
     brandAddress=detail.from?.address||(item.c.provider==='gmail'?detail.from?.name:'');rawBrandHeader=item.c.provider==='gmail'&&!detail.from?.address;
    }catch(e){
     if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e;
     partial=true;
    }
    const row=tapRow(()=>openMessage(item.c,item.r,item.folder,item.gmailLabel,showMail),'co-inbox-row');
    row.dataset.unread=String(item.r.unread===true);
    const identity=node('span','','co-inbox-identity');
    identity.append(node('strong',sender),node('span',accountName(item.c)+' · '+new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Budapest'}).format(new Date(item.r.at)),'co-secondary'));
    const subject=node('span',item.r.title||tr('(Nincs tárgy)','(No subject)'),'co-inbox-subject');
    const initials=sender.trim().split(/[\s._-]+/).filter(Boolean).slice(0,2).map(x=>Array.from(x)[0]?.toLocaleUpperCase(en?'en-GB':'hu-HU')??'').join('')||'•';
    const avatar=node('span',initials,'co-luxury-mail-avatar');avatar.setAttribute('aria-hidden','true');avatar.style.setProperty('--co-account',/^#[0-9a-f]{6}$/i.test(item.c.preferences?.color??'')?item.c.preferences.color:({gmail:'#EA4335',outlook:'#0078D4',m365:'#7B61A8'}[item.c.provider]||'var(--accent)'));
    attachSenderBrand(avatar,brandAddress,{rawHeader:rawBrandHeader,en});
    row.append(avatar,identity,subject);
    if(item.r.starred===true||item.r.important===true)row.append(node('span','★','co-inbox-star'));
    preview.append(row);
   }
   if(!latest.length)preview.append(node('p',tr('Nincs megjeleníthető levél.','No messages to display.'),'co-empty'));
   if(partial)preview.append(node('p',tr('Részleges előnézet: néhány fiók nem adott adatot.','Partial preview: some accounts did not return data.'),'co-caption'));
   previewStatus.remove();
   return true;
  });
 });
 }
 function calendarFiles(c,eventId,isActive){
  return createCalendarFiles({provider:c.provider,eventId,en,isActive,request:calendarAttachmentAction=>api.calendarAttachment(p,c,{calendarAttachmentAction})});
 }
 async function readSavedCalendarPlaces(){
  const first=await getSession(p);if(!first||first.ownerId!==session.ownerId||first.sessionId!==session.sessionId)throw Error('session_changed');
  const {data,error}=await auth.from('hh_travel_family_places').select('slot_index,label,place_name,subtitle,latitude,longitude').order('slot_index',{ascending:true}).limit(40);
  const last=await getSession(p);
  if(error||!last||last.ownerId!==first.ownerId||last.sessionId!==first.sessionId||profile()!==p)throw Error('unauthorized_profile');
  return projectCalendarPlaces(data);
 }
 async function openFullCalendarEditor(c,event=null,collection=null,returnTo=null){
  if(LIVE_CONFIG.calendarFullEditEnabled!==true||profile()!==p||c.status!=='active')return;
  const back=typeof returnTo==='function'?returnTo:()=>showCalendar(calendarOverviewMode);
  // Creating a local draft needs no provider write permission. The existing
  // server-side calendarEditAction still validates authorization on Save.
  let result={original:null};
  if(event){
   const panel=node('section','','co-panel');panel.append(button(tr('Naptár','Calendar'),back),node('p',tr('Esemény betöltése…','Loading event…'),'co-caption'));main.replaceChildren(panel);
   result=await run(async signal=>{
    const writable=await api.calendarEditCapabilities(p,c,{signal});
    if(!writable)return {writable:false};
    return {writable:true,original:await api.calendarEditAction(p,c,{calendarEditAction:{action:'read',eventId:event.id},calendarId:collection?.id,signal})};
   });
   if(!result||!panel.isConnected||profile()!==p)return;
   if(!result.writable){panel.lastChild.textContent=tr('Ez az esemény nem szerkeszthető ebben a fiókban.','This event cannot be edited in this account.');return}
   if(collection&&(result.original?.organizer===false||result.original?.attendees?.length)){panel.lastChild.textContent=tr('A másodlagos naptár meghívásos eseménye változatlan marad.','Secondary calendar meeting remains read-only.');return}
  }
  let editor;
  const save=async calendarEditAction=>{
   if(profile()!==p||!editor.isConnected)throw Error('session_changed');
   const r=await api.calendarEditAction(p,c,{calendarEditAction,calendarId:collection?.id});
   if(r.accepted&&profile()===p&&editor.isConnected&&r.departurePlanStatus){
    if(departureReturn?.event?.itemId===r.eventId&&departureReturn.event.connectionId===c.connectionId&&departureReturn.event.provider===c.provider)departureReturn=null;
    if(r.departurePlanStatus==='unavailable')window.alert(tr('Az esemény módosítása mentve. A Smart Departure terv azonnali érvénytelenítése nem igazolt; ellenőrizd az indulási tervet.','Event change saved. Immediate Smart Departure invalidation is not confirmed; review the travel plan.'));
   }
   if(r.accepted&&profile()===p&&editor.isConnected){if(calendarEditAction.action==='create'&&c.provider!=='gmail'&&!collection){
    const saved=node('section','','co-panel');saved.append(node('h2',tr('Esemény mentve','Event saved')),calendarFiles(c,r.eventId,()=>profile()===p&&saved.isConnected),button(tr('Vissza a naptárhoz','Back to calendar'),back));main.replaceChildren(saved);
   }else back();}
   return r;
  };
  const openSeries=id=>openFullCalendarEditor(c,{id},collection,returnTo);
  if(result.original?.organizer===false){editor=createCalendarRsvp({original:result.original,accountLabel:accountName(c),en,onSave:save,onCancel:back,onOpenSeries:openSeries,isActive:()=>profile()===p&&editor.isConnected});main.replaceChildren(editor);return}
  editor=createCalendarEditor({provider:c.provider,onOpenSeries:openSeries,loadPlaces:readSavedCalendarPlaces,secondary:!!collection,attachmentPanel:collection?null:calendarFiles(c,null,()=>profile()===p&&editor.isConnected),accountLabel:accountName(c)+(collection?' · '+collection.name:''),selectedDate:calendarOverviewMode==='month'?calendarSelectedDay:undefined,original:result.original,en,isActive:()=>profile()===p&&editor.isConnected,onCancel:back,onSave:save,onRemove:save,
   historyScope:{profile:p,ownerId:session.ownerId,sessionId:session.sessionId,accounts:[c]},
   historyAutoLoad:!calendarHistorySuppressed.has(connectionKey(c)),loadHistory:({signal})=>combineRecipientSources(api.calendarRecipientHistory(p,c,{signal}),api.recipientContacts(p,c,{signal})),
   onClearHistory:()=>calendarHistorySuppressed.add(connectionKey(c)),onEnableHistory:()=>calendarHistorySuppressed.delete(connectionKey(c))});
  main.replaceChildren(editor);
 }
 function chooseSecondaryCalendar(accounts){
  const back=()=>showCalendar(calendarOverviewMode);
  const panel=node('section','','co-panel co-full-calendar-editor');panel.append(button(tr('Naptár','Calendar'),back),node('h2',tr('További naptárak','Other calendars')),node('p',tr('Válassz fiókot és naptárat. A megosztott naptárak itt csak olvashatók.','Choose an account and calendar. Shared calendars are read-only here.'),'co-caption'));
  main.replaceChildren(panel);
  const load=async c=>{
   const part=node('section','','co-panel');part.append(button(tr('Fiókok','Accounts'),()=>chooseSecondaryCalendar(accounts)),node('h2',accountName(c)),node('p',tr('Betöltés…','Loading…'),'co-caption'));main.replaceChildren(part);
   const result=await run(async signal=>{try{return await api.calendarCollections(p,c,{signal})}catch(e){if(signal.aborted||e?.message==='session_changed')throw e;return {error:true}}});
   if(!result||!part.isConnected||profile()!==p)return;
   part.lastChild.textContent=result.error?tr('A további naptárak nem érhetők el.','Other calendars unavailable.'):result.complete?tr('Elérhető további naptárak','Available other calendars'):tr('Részleges naptárlista','Partial calendar list');
   for(const calendar of result.rows??[])part.append(button(calendar.name+(calendar.writable?'':' · '+tr('csak olvasás','read-only')),()=>showSecondaryCalendar(c,calendar,()=>load(c))));
   if(!result.error&&!result.rows.length)part.append(node('p',tr('Nincs további naptár.','No other calendars.'),'co-caption'));
  };
  if(accounts.length===1){void load(accounts[0]);return}
  for(const c of accounts)panel.append(button(accountName(c),()=>load(c)));
 }
 async function showSecondaryCalendar(c,collection,returnTo){
  if(profile()!==p)return;
  const panel=node('section','','co-panel co-full-calendar-editor'),status=node('p',tr('Naptár frissítése…','Refreshing calendar…'),'co-caption'),list=node('div','','co-list');
  const reload=()=>showSecondaryCalendar(c,collection,returnTo);
  panel.append(button(tr('További naptárak','Other calendars'),returnTo),node('h2',collection.name),node('p',accountName(c)+(collection.writable?'':' · '+tr('csak olvasás','read-only')),'co-caption'),status);
  if(collection.writable)panel.append(button(tr('+ Új esemény','+ New event'),()=>openFullCalendarEditor(c,null,collection,reload)));
  panel.append(list);main.replaceChildren(panel);
  const range=calendarOverviewMode==='month'?calendarMonthWindow(calendarOverviewMonth,'mon'):calendarAgendaWindow(new Date(),31);
  const result=await run(async signal=>{try{return await api.snapshot(p,c,{kind:'calendar',calendarId:collection.id,window:range,maxPages:10,signal})}catch(e){if(signal.aborted||e?.message==='session_changed')throw e;return {error:true}}});
  if(!result||!panel.isConnected||profile()!==p)return;
  if(result.error){status.textContent=tr('A naptár nem elérhető.','Calendar unavailable.');return}
  status.textContent=(result.complete?tr('Szinkronizálva','Synced'):tr('Részleges lista','Partial list'))+' · '+result.rows.length+' '+tr('esemény','events');
  const fmt=v=>new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{timeZone:'Europe/Budapest',dateStyle:'medium',timeStyle:'short'}).format(new Date(v));
  for(const event of result.rows.sort((a,b)=>a.start.localeCompare(b.start))){
   const item=node('article','','co-panel');item.append(node('strong',event.title||tr('(Nincs cím)','(No title)')),node('p',event.allDay===true?event.startDate+' · '+tr('Egész nap','All day')+(event.endDate?' · '+tr('Kizáró végdátum: ','Exclusive end: ')+event.endDate:''):fmt(event.start)+' – '+fmt(event.end),'co-caption'));
   if(event.location)item.append(node('p',event.location,'co-caption'));
   if(collection.writable)item.append(button(tr('Szerkesztés','Edit'),()=>openFullCalendarEditor(c,event,collection,reload)));
   list.append(item);
  }
  if(!result.rows.length)list.append(node('p',tr('Nincs esemény ebben az időszakban.','No events in this period.'),'co-empty'));
  panel.append(node('p',tr('A másodlagos naptárakhoz a meghívások, csatolmányok és Smart Departure külön szolgáltatói ellenőrzést igényelnek.','Secondary calendar invitations, attachments and Smart Departure require additional provider verification.'),'co-caption'));
 }
 function chooseCalendarForCreate(accounts){
  const selected=accounts.filter(c=>connectionKey(c)===calendarAccountFilter);
  if(selected.length===1){void openFullCalendarEditor(selected[0]);return}
  if(accounts.length===1){void openFullCalendarEditor(accounts[0]);return}
  const panel=node('section','','co-panel co-full-calendar-editor');
  panel.append(node('h2',tr('Válassz naptárfiókot','Select calendar account')),button(tr('Mégse','Cancel'),()=>showCalendar(calendarOverviewMode)));
  for(const c of accounts)panel.append(button(accountName(c),()=>openFullCalendarEditor(c)));
  main.replaceChildren(panel);
 }
 function openCalendarEvent(c,event,backTo=showCalendar){
  const key=calendarKey(c,event),saved=calendarLabels.get(key);
  let assignedTo=saved?.assigned_to??defaultCalendarAssignee(profileKeyFor(p));
  const detail=node('article','','co-calendar-detail');
  if(/^#[0-9a-f]{6}$/i.test(c.preferences?.color??''))detail.style.setProperty('--co-account',c.preferences.color);
  const icon=path=>{
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
   const pth=document.createElementNS('http://www.w3.org/2000/svg','path');pth.setAttribute('d',path);svg.append(pth);return svg;
  };
  const top=node('div','','co-calendar-detail-topbar');
  const back=button(tr('Naptár','Calendar'),backTo);back.className='co-mail-back';back.prepend(icon('m15 18-6-6 6-6 M9 12h11'));
  top.append(back,node('span',accountName(c),'co-mail-account'));if(LIVE_CONFIG.calendarFullEditEnabled===true)top.append(button(tr('Szerkesztés','Edit'),()=>openFullCalendarEditor(c,event)));detail.append(top);
  const summary=node('div','','co-calendar-event-summary');
  const heading=node('header','','co-calendar-detail-heading');
  heading.append(node('h2',event.title||tr('Esemény','Event'),'co-calendar-subject'));
  const date=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Budapest'}).format(new Date(event.allDay===true?event.startDate+'T12:00:00Z':event.start));
  const start=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(new Date(event.start));
  const end=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(new Date(event.end));
  heading.append(node('p',date,'co-calendar-date'),node('p',event.allDay===true?tr('Egész nap','All day')+(event.endDate===new Date(Date.parse(event.startDate+'T00:00:00Z')+86400000).toISOString().slice(0,10)?'':' · '+event.startDate+' – '+new Date(Date.parse(event.endDate+'T00:00:00Z')-86400000).toISOString().slice(0,10)):start+' – '+end,'co-calendar-time'));summary.append(heading);detail.append(summary);
  const eventRef={profile:p,provider:c.provider,connectionId:c.connectionId,ownerId:session.ownerId,sessionId:session.sessionId,itemId:event.id,at:event.start,location:event.location};
  const departureRoute=event.allDay===true?null:routeMatchesEvent(departureReturn,eventRef);
  if(departureRoute){
   const departurePanel=node('section','','co-calendar-label-panel');
   departurePanel.append(node('h3',tr('Smart Departure · indulási terv','Smart Departure · travel plan')));
   const fmt=ts=>new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{timeZone:'Europe/Budapest',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ts));
   departurePanel.append(node('p',tr('Ajánlott indulás: ','Suggested departure: ')+fmt(departureRoute.departure),'co-calendar-place-name'));
   departurePanel.append(node('p',tr('Tervezett érkezés: ','Planned arrival: ')+fmt(departureRoute.arrival),'co-calendar-place-name'));
   departurePanel.append(node('p',tr('Tervezett menetidő: ','Planned travel time: ')+Math.round((departureRoute.arrival-departureRoute.departure)/60000)+tr(' perc',' min'),'co-caption'));
   departurePanel.append(node('p',tr('Forrás: BKK GTFS menetrend · 10 perc ráhagyás · nem élő forgalom.','Source: BKK GTFS timetable · 10 min buffer · not live traffic.'),'co-caption'));
   if(departureRoute.walkEstimated)departurePanel.append(node('p',tr('A gyaloglási szakasz becsült.','Walking segments are estimated.'),'co-caption'));
   detail.append(departurePanel);
  }
  if(event.allDay!==true&&event.location&&Date.parse(event.start)>Date.now()){
   const alert=createDepartureActivation({event,route:departureRoute,en,isActive:()=>profile()===p&&detail.isConnected,request:departureAction=>api.departureAction(p,c,{departureAction})});
   alert.classList.add('co-calendar-departure-compact');summary.classList.add('co-calendar-event-split');summary.append(alert);
  }
  const reminderPanel=node('section','','co-calendar-label-panel');
  reminderPanel.append(node('h3',tr('Emlékeztetők','Reminders')));
  const reminderData=event.reminders;
  if(!reminderData)reminderPanel.append(node('p',tr('A szolgáltatói emlékeztető adatai nem érhetők el.','Provider reminder data is unavailable.'),'co-caption'));
  else if(!reminderData.items.length)reminderPanel.append(node('p',tr('Nincs beállított szolgáltatói emlékeztető.','No provider reminders set.'),'co-caption'));
  else{
   for(const item of reminderData.items){
    const method=item.method==='email'?tr('E-mail','Email'):tr('Értesítés','Notification');
    const duration=item.minutes===0?tr('Kezdéskor','At start'):item.minutes%1440===0?item.minutes/1440+tr(' nappal előtte',' days before'):item.minutes%60===0?item.minutes/60+tr(' órával előtte',' hours before'):item.minutes+tr(' perccel előtte',' min before');
    reminderPanel.append(node('p',method+' · '+duration,'co-calendar-place-name'));
   }
   if(reminderData.source==='default')reminderPanel.append(node('p',tr('A naptár alapértelmezett beállítása.','Inherited calendar defaults.'),'co-caption'));
  }
  if(reminderData)reminderPanel.append(createReminderEditor({provider:c.provider,event,en,isActive:()=>profile()===p&&detail.isConnected,
   capabilities:()=>api.calendarReminderCapabilities(p,c),save:calendarReminderAction=>api.calendarReminderAction(p,c,{calendarReminderAction}),onSaved:backTo,departureRoute}));
  detail.append(reminderPanel);
  if(LIVE_CONFIG.calendarFullEditEnabled===true)detail.append(calendarFiles(c,event.id,()=>profile()===p&&detail.isConnected));
  if(event.location){
   const place=node('section','','co-calendar-place');
   const address=node('div','','co-calendar-address-line');
   const addressText=node('strong',event.location,'co-calendar-place-name');addressText.title=event.location;
   address.append(node('span',tr('Helyszín:','Location:'),'co-calendar-meta-label'),addressText);place.append(address);
   place.append(createCalendarMap(event.location,{en,isActive:()=>profile()===p,profile:p,eventStart:event.allDay===true?undefined:event.start,eventRef:event.allDay===true?undefined:eventRef}));
   detail.insertBefore(place,reminderPanel);
  }
  const assignment=node('section','','co-calendar-label-panel co-calendar-assignment-compact');
  assignment.append(node('h3',tr('Személyes besorolás','Personal assignment')));
  assignment.append(node('p',tr('Kihez kapcsolódik az esemény?','Who is this event for?'),'co-caption'));
  const chips=node('div','','co-calendar-assignees'),assigneeButtons=new Map();
  const renderAssignees=()=>{
   for(const [id,b] of assigneeButtons){b.setAttribute('aria-pressed',String(id===assignedTo));b.style.setProperty('--co-assignee-color',CALENDAR_ASSIGNEES[id].color)}
  };
  for(const [id,meta] of Object.entries(CALENDAR_ASSIGNEES)){
   const b=button(meta.label,()=>{assignedTo=id;if(!colorTouched)colorInput.value=defaultCalendarColor(id);renderAssignees()});
   b.className='co-calendar-assignee';assigneeButtons.set(id,b);chips.append(b);
  }
  assignment.append(chips);renderAssignees();
  const labelInput=node('input');labelInput.type='text';labelInput.maxLength=60;labelInput.value=saved?.label??'';labelInput.placeholder=tr('Például: Munka, család, egészség…','For example: Work, family, health…');labelInput.className='co-calendar-label-input';
  const labelWrap=node('label',tr('Egyéni címke','Custom label'),'co-calendar-field');labelWrap.append(labelInput);const fields=node('div','','co-calendar-assignment-fields');fields.append(labelWrap);assignment.append(fields);
  const colorInput=node('input');colorInput.type='color';colorInput.value=saved?.color??defaultCalendarColor(assignedTo);colorInput.className='co-calendar-color-input';
  let colorTouched=false;colorInput.oninput=()=>{colorTouched=true};
  const colorWrap=node('label',tr('Eseményszín','Event color'),'co-calendar-field');colorWrap.append(colorInput);fields.append(colorWrap);
  const note=node('p',tr('Ez a SHO saját címkéje. Az eredeti Google vagy Outlook eseményt nem módosítja.','This is a SHO-only label. The original Google or Outlook event is not changed.'),'co-calendar-note');assignment.append(note);
  const actions=node('div','','co-calendar-actions'),status=node('p','','co-calendar-status');status.setAttribute('role','status');
  const save=button(tr('Mentés','Save'),async()=>{
   if(profile()!==p)return;
   save.disabled=true;
   try{
    const row=projectCalendarLabel({profile_key:profileKeyFor(p),provider:c.provider,connection_id:c.connectionId,event_id:event.id,event_start:event.start,assigned_to:assignedTo,label:labelInput.value,color:colorInput.value});
    const {error}=await auth.from('sho_connect_one_calendar_event_labels').upsert({...row,updated_at:new Date().toISOString(),updated_by:session.ownerId},{onConflict:'profile_key,provider,connection_id,event_id'});
    if(error)throw Error('calendar_label_save_failed');
    if(profile()!==p)return;
    calendarLabels.set(key,row);calendarLabelsLoaded=true;
    status.textContent=tr('Címke mentve.','Label saved.');
   }catch{status.textContent=tr('A címke mentése nem sikerült. Ellenőrizd a kapcsolatot és a profiljogosultságot.','Could not save the label. Check the connection and profile access.')}
   finally{save.disabled=false}
  });
  save.className='co-mail-action co-mail-action-primary';
  const clear=button(tr('Címke törlése','Remove label'),async()=>{
   if(!saved&&!calendarLabels.has(key))return;
   if(profile()!==p)return;
   clear.disabled=true;
   try{
    const {error}=await auth.from('sho_connect_one_calendar_event_labels').delete()
     .eq('profile_key',profileKeyFor(p)).eq('provider',c.provider).eq('connection_id',c.connectionId).eq('event_id',event.id);
    if(error)throw Error('calendar_label_delete_failed');
    calendarLabels.delete(key);calendarLabelsLoaded=true;
    labelInput.value='';assignedTo=defaultCalendarAssignee(profileKeyFor(p));colorInput.value=defaultCalendarColor(assignedTo);colorTouched=false;renderAssignees();
    status.textContent=tr('Címke eltávolítva.','Label removed.');
   }catch{status.textContent=tr('A címke eltávolítása nem sikerült.','Could not remove the label.')}
   finally{clear.disabled=false}
  });
  clear.className='co-mail-action co-mail-action-quiet';
  actions.append(save,clear);assignment.append(actions,status);detail.append(assignment);
  main.replaceChildren(detail);main.scrollTop=0;
 }
 async function nativeItem(){
  if(!widgetHome||profile()!==p||liveTabs.hidden)return;
  const item=window.__shoNativeWidgetItem;delete window.__shoNativeWidgetItem;
  if(!item||item.profile!==p||item.kind!==widgetHome||!['gmail','outlook','m365'].includes(item.provider)||
   typeof item.connectionId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(item.connectionId)||
   typeof item.itemId!=='string'||!item.itemId.trim()||item.itemId.length>512||/[\x00-\x1f\x7f]/.test(item.itemId)||
   typeof item.at!=='string'||!Number.isFinite(Date.parse(item.at)))return;
  const c=rows.find(c=>c.profile===p&&c.provider===item.provider&&c.connectionId===item.connectionId&&c.status==='active');
  if(!c){main.prepend(node('p',tr('A widget fiókja nem érhető el ebben a profilban.','The widget account is not available in this profile.'),'co-caption'));return}
  if(item.kind==='mail'){
   selectTab('mail');
   await openMessage(c,{id:item.itemId},c.provider==='gmail'?undefined:'inbox',c.provider==='gmail'?'INBOX':undefined,showMail);
   return;
  }
  selectTab('calendar');message(tr('Esemény betöltése…','Loading event…'));
  const day=Date.parse(item.at),eventWindow={start:new Date(day-86400000).toISOString(),end:new Date(day+86400000).toISOString()};
  const result=await run(signal=>api.snapshot(p,c,{kind:'calendar',window:eventWindow,maxPages:10,signal}));
  if(!result)return;
  const event=result.rows.find(r=>r.id===item.itemId);
  if(!event){main.replaceChildren(button(tr('Naptár','Calendar'),showCalendar),node('p',tr('Az esemény nem található a naptárban.','The event is no longer available.'),'co-panel'));return}
  try{await loadCalendarLabels()}catch{calendarLabels=new Map();calendarLabelsLoaded=false}
  openCalendarEvent(c,event,()=>showCalendar(calendarOverviewMode));
 }
 function calendarEventColor(c,event){
  const saved=calendarLabels.get(calendarKey(c,event));
  const assignee=saved?.assigned_to??defaultCalendarAssignee(profileKeyFor(p));
  return saved?.color??defaultCalendarColor(assignee);
 }
 function calendarEventRow(item){
  const {c,event}=item,saved=calendarLabels.get(calendarKey(c,event)),color=calendarEventColor(c,event);
  const box=tapRow(()=>openCalendarEvent(c,event,()=>showCalendar(calendarOverviewMode)),'co-calendar-event');
  box.style.setProperty('--co-event-color',color);
  const start=new Date(event.start),end=new Date(event.end);
  const time=node('span','','co-calendar-event-time');
  time.append(node('strong',event.allDay===true?tr('Egész nap','All day'):new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(start)));
  const body=node('span','','co-calendar-event-body');
  body.append(node('strong',event.title||tr('(Nincs cím)','(No title)')));
  body.append(node('span',accountName(c)+' · '+(event.allDay===true?tr('Egész napos esemény','All-day event'):new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(end)),'co-secondary'));
  if(event.location)body.append(node('span',event.location,'co-calendar-location'));
  box.append(time,body,node('span',saved?.label||accountName(c),'co-calendar-tag'));
  return box;
 }
 async function familyScope(signal){
  if(signal?.aborted||profile()!==p||liveTabs.hidden)throw Error('session_changed');
  const current=await getSession(p);
  if(!current||current.ownerId!==session.ownerId||current.sessionId!==session.sessionId||signal?.aborted||profile()!==p||liveTabs.hidden)throw Error('session_changed');
 }
 async function readFamilyDates(signal){
  await familyScope(signal);
  const {data,error}=await auth.from(FAMILY_TABLE).select('id,owner_user_id,kind,label,month_day').eq('owner_user_id',session.ownerId).limit(201);
  await familyScope(signal);
  if(error)throw Error('family_dates_unavailable');
  return projectFamilyDates(data,session.ownerId);
 }
 function familyOn(day){return familyCelebrationsForDay(day,familyDates)}
 function createFamilyPanel(view,content){
  const panel=node('details','','co-family-panel co-panel');
  panel.append(node('summary',tr('Családi ünnepek','Family celebrations')));
  const status=node('p',tr('Betöltés…','Loading…'),'co-caption');status.setAttribute('role','status');
  const list=node('div','','co-family-list');
  const form=node('form','','co-family-form');
  const kind=node('select');kind.setAttribute('aria-label',tr('Esemény típusa','Celebration type'));
  for(const [value,title] of [['birthday',tr('Születésnap','Birthday')],['nameday',tr('Névnap','Name day')]]){const option=node('option',title);option.value=value;kind.append(option)}
  const label=node('input');label.type='text';label.required=true;label.maxLength=100;label.placeholder=tr('Név','Name');label.setAttribute('aria-label',tr('Név','Name'));
  const day=node('input');day.type='text';day.required=true;day.maxLength=5;day.placeholder=tr('HH-NN','MM-DD');day.setAttribute('aria-label',tr('Hónap-nap (HH-NN)','Month-day (MM-DD)'));day.pattern='[0-9]{2}-[0-9]{2}';
  const save=node('button',tr('Hozzáadás','Add'),'co-tool');save.type='submit';
  let editing=null;
  const reset=()=>{editing=null;kind.value='birthday';label.value='';day.value='';save.textContent=tr('Hozzáadás','Add')};
  const cancel=button(tr('Mégse','Cancel'),reset);
  const disable=value=>{for(const element of [kind,label,day,save,cancel])element.disabled=value;for(const element of list.querySelectorAll('button'))element.disabled=value};
  const refresh=()=>{
   list.replaceChildren();
   if(!familyLoaded){status.textContent=tr('A családi ünnepek nem elérhetők.','Family dates unavailable.');disable(true);return}
   status.textContent=familyDates.length+' '+tr('évente ismétlődő családi esemény','annual family celebrations');
   for(const row of familyDates){
    const item=node('div','','co-family-item');item.dataset.holidayKind=row.kind;
    item.append(node('span',(row.kind==='birthday'?'🎂 ':'🌷 ')+row.monthDay+' · '+row.label));
    const edit=button(tr('Szerkesztés','Edit'),()=>{editing=row.id;kind.value=row.kind;label.value=row.label;day.value=row.monthDay;save.textContent=tr('Mentés','Save');label.focus()});
    const remove=button(tr('Törlés','Delete'),()=>{if(window.confirm(tr('Törlöd ezt a családi ünnepet mindkét profilból?','Delete this celebration from both profiles?')))void mutate('delete',row.id)});
    item.append(edit,remove);list.append(item);
   }
   disable(familyBusy);
  };
  async function mutate(action,id=null,input=null){
   if(familyBusy||!familyLoaded||!view.isConnected)return;
   familyBusy=true;disable(true);
   const original=familyDates.find(x=>x.id===id);
   try{
    await familyScope();
    if(!view.isConnected)throw Error('session_changed');
    if(action==='insert'&&familyDates.length>=200)throw Error('family_limit');
    if(action!=='insert'&&!original)throw Error('family_missing');
    if(input&&familyDates.some(x=>x.id!==id&&familyDateMatches(x,input)))throw Error('family_duplicate');
    const payload=input?{kind:input.kind,label:input.label,month_day:input.monthDay}:null;
    let result;
    if(action==='insert')result=await auth.from(FAMILY_TABLE).insert({...payload,owner_user_id:session.ownerId});
    else if(action==='update')result=await auth.from(FAMILY_TABLE).update(payload).eq('id',id).eq('owner_user_id',session.ownerId);
    else result=await auth.from(FAMILY_TABLE).delete().eq('id',id).eq('owner_user_id',session.ownerId);
    if(result.error)throw Error('family_write_failed');
    const next=await readFamilyDates();
    if(!view.isConnected)return;
    const verified=action==='delete'?!next.some(x=>x.id===id):next.some(x=>(action==='insert'||x.id===id)&&familyDateMatches(x,input));
    familyDates=next;familyLoaded=true;refresh();renderCalendarContent(content);
    if(!verified)throw Error('family_write_failed');
    reset();status.textContent=tr('Mentés ellenőrizve.','Saved and verified.');
   }catch(e){
    if(!view.isConnected)return;
    if(e?.message==='session_changed'){stop();return}
    if(['family_duplicate','family_limit','family_missing'].includes(e?.message)){status.textContent=tr('Már létezik, vagy nem módosítható.','Already exists or cannot be changed.')}
    else{familyDates=[];familyLoaded=false;refresh();renderCalendarContent(content);status.textContent=tr('A mentés nem igazolt. Nyisd meg újra a naptárt.','Save not verified. Reopen calendar.')}
   }finally{familyBusy=false;if(view.isConnected)disable(!familyLoaded)}
  }
  form.onsubmit=e=>{e.preventDefault();try{const input=familyDateInput({kind:kind.value,label:label.value,monthDay:day.value});void mutate(editing?'update':'insert',editing,input)}catch{status.textContent=tr('Érvényes hónap-nap szükséges (HH-NN).','Enter a valid month-day (MM-DD).')}};
  form.append(kind,label,day,save,cancel);panel.append(status,form,list);disable(true);
  return {panel,refresh};
 }
 function calendarHolidayLabel(day){return en?day.en:day.hu}
 function calendarHolidayStyle(element,day){
  if(day)element.dataset.holidayKind=day.kind;
  return element;
 }
 function calendarCelebrationIcon(kind){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','co-holiday-icon');svg.setAttribute('aria-hidden','true');
  const shapes=kind==='birthday'?['M4 13h16v7H4z','M3 16c2 2 4 2 6 0 2 2 4 2 6 0 2 2 4 2 6 0','M8 13V9m4 4V8m4 5V9','M8 6V5m4 0V3m4 3V5']:kind==='nameday'?['M12 9c-5-7-10 1-4 3-7 2-2 9 2 4 0 7 9 5 6-1 6 3 10-5 3-6 2-7-7-7-7 0Z','M12 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4']:kind==='work'?['M3 8h17l-4-4M21 16H4l4 4']:['M5 21V3','M5 4c5-3 9 3 15 0v10c-6 3-10-3-15 0'];
  for(const d of shapes){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path)}
  return svg;
 }
 function calendarHolidayRow(day){
  const row=calendarHolidayStyle(node('div','','co-holiday-row'),day);
  const copy=node('span','','co-celebration-copy');
  copy.append(node('strong',calendarHolidayLabel(day)));
  const subtitle=day.kind==='birthday'?tr('Születésnap','Birthday'):day.kind==='nameday'?tr('Névnap','Name day'):day.kind==='holiday'?tr('Hivatalos ünnepnap','Public holiday'):day.kind==='rest'?tr('Kapcsolódó pihenőnap','Related rest day'):tr('Áthelyezett munkanap','Transferred working day');
  copy.append(node('span',subtitle,'co-celebration-subtitle'));
  row.append(calendarCelebrationIcon(day.kind),copy);
  return row;
 }
 function renderCalendarContent(content){
  content.replaceChildren();
  const filtered=calendarEvents.filter(item=>calendarAccountFilter==='all'||connectionKey(item.c)===calendarAccountFilter);
  if(calendarOverviewMode==='month'){
   const nav=node('div','','co-calendar-month-nav');
   const previous=button('‹',()=>showCalendar('month',calendarShiftMonth(calendarOverviewMonth,-1)));
   previous.setAttribute('aria-label',tr('Előző hónap','Previous month'));
   const label=node('strong',calendarMonthLabel(calendarOverviewMonth,en?'en-GB':'hu-HU'),'co-month-title');
   const today=button(tr('Ma','Today'),()=>{const key=calendarTodayKey();showCalendar('month',key.slice(0,7))});
   const next=button('›',()=>showCalendar('month',calendarShiftMonth(calendarOverviewMonth,1)));
   next.setAttribute('aria-label',tr('Következő hónap','Next month'));
   nav.append(previous,label,today,next);content.append(nav);
   const weekdays=node('div','','co-calendar-weekdays');
   const weekdayLabels=en?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['H','K','Sze','Cs','P','Szo','V'];
   for(const day of weekdayLabels)weekdays.append(node('span',day,'co-weekday'));
   content.append(weekdays);
   const grid=node('div','','co-month');
   for(const day of calendarMonthGrid(calendarOverviewMonth,'mon')){
    const dayEvents=filtered.filter(item=>calendarEventOccursOn(item.event,day.date));
    const cell=button('',()=>{calendarSelectedDay=day.date;renderCalendarContent(content)});
    cell.append(node('span',String(day.day),'co-day-number'));
    cell.className='co-day';cell.dataset.calendarDay=day.date;cell.dataset.outside=String(day.outside);
    cell.setAttribute('aria-pressed',String(day.date===calendarSelectedDay));
    const holiday=hungarianHolidayDay(day.date),family=familyOn(day.date);
    const celebrations=[...(holiday?[holiday]:[]),...family];
    calendarHolidayStyle(cell,holiday||family[0]);
    cell.setAttribute('aria-label',day.date+' · '+dayEvents.length+' '+tr('esemény','events')+celebrations.map(x=>' · '+calendarHolidayLabel(x)).join(''));
    if(holiday){const badge=node('span','','co-holiday-cell-label');badge.append(calendarCelebrationIcon(holiday.kind),node('span',calendarHolidayLabel(holiday)));cell.append(badge)}
    for(const entry of family){const badge=node('span','','co-family-cell-label');badge.dataset.holidayKind=entry.kind;badge.append(calendarCelebrationIcon(entry.kind),node('span',calendarHolidayLabel(entry).split(' · ')[0]));cell.append(badge)}
    if(dayEvents.length)cell.classList.add('co-day-has-events');
    const dots=node('span','','co-dots');
    for(const item of dayEvents.slice(0,3)){
     const dot=node('span','','co-dot');dot.style.setProperty('--account',calendarEventColor(item.c,item.event));dots.append(dot);
    }
    cell.append(dots);grid.append(cell);
   }
   content.append(grid);
   const selectedLabel=new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Budapest'}).format(new Date(calendarSelectedDay+'T12:00:00+01:00'));
   const selectedHoliday=hungarianHolidayDay(calendarSelectedDay),selectedFamily=familyOn(calendarSelectedDay);
   content.append(calendarHolidayStyle(node('h3',selectedLabel,'co-calendar-selected-date'),selectedHoliday||selectedFamily[0]));
   if(selectedHoliday)content.append(calendarHolidayRow(selectedHoliday));
   for(const entry of selectedFamily)content.append(calendarHolidayRow(entry));
   const selected=filtered.filter(item=>calendarEventOccursOn(item.event,calendarSelectedDay)).sort((a,b)=>a.event.start.localeCompare(b.event.start));
   if(!selected.length&&!selectedHoliday&&!selectedFamily.length)content.append(node('p',tr('Erre a napra nincs esemény.','No events on this day.'),'co-empty'));
   else{const list=node('div','','co-list');for(const item of selected)list.append(calendarEventRow(item));content.append(list)}
  }else{
   const today=agendaStart||calendarTodayKey();
   const through=agendaThrough||today;
   const upcoming=filtered.filter(item=>{const day=calendarEventAgendaDay(item.event,today);return day!==null&&day<=through}).sort((a,b)=>calendarEventAgendaDay(a.event,today).localeCompare(calendarEventAgendaDay(b.event,today))||a.event.start.localeCompare(b.event.start));
   const groups=new Map();
   for(const item of upcoming){
    const day=calendarEventAgendaDay(item.event,today);
    if(!groups.has(day))groups.set(day,[]);
    groups.get(day).push(item);
   }
   if(+today.slice(0,4)>=2026&&+today.slice(0,4)<=2099){
    for(let day=today;day<=through;day=shiftHolidayDate(day,1)){
     if((hungarianHolidayDay(day)||familyOn(day).length)&&!groups.has(day))groups.set(day,[]);
    }
   }
   if(!groups.size)content.append(node('p',tr('A betöltött időszakban nincs esemény.','No events in the loaded period.'),'co-empty'));
   else for(const [day,items] of [...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]))){
    const holiday=hungarianHolidayDay(day),family=familyOn(day);
    const heading=calendarHolidayStyle(node('h3',new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'Europe/Budapest'}).format(new Date(day+'T12:00:00+01:00')),'co-agenda-date'),holiday||family[0]);
    heading.dataset.agendaDay=day;
    const date=new Date(day+'T12:00:00+01:00'),locale=en?'en-GB':'hu-HU';
    heading.setAttribute('aria-label',heading.textContent);
    heading.replaceChildren(node('span',new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'Europe/Budapest'}).format(date),'co-agenda-weekday'),node('strong',String(Number(day.slice(8,10))),'co-agenda-day-number'),node('span',new Intl.DateTimeFormat(locale,{month:'short',timeZone:'Europe/Budapest'}).format(date),'co-agenda-month'));
    const group=node('section','','co-agenda-day-group');
    group.dataset.agendaGroup=day;
    heading.id='co-agenda-heading-'+day;
    group.setAttribute('aria-labelledby',heading.id);
    group.append(heading);
    const tiles=node('div','','co-agenda-day-tiles');
    if(holiday)tiles.append(calendarHolidayRow(holiday));
    for(const entry of family)tiles.append(calendarHolidayRow(entry));
    for(const item of items)tiles.append(calendarEventRow(item));
    group.append(tiles);content.append(group);
   }
  }
  const years=calendarOverviewMode==='month'?[+calendarOverviewMonth.slice(0,4)]:[+(agendaStart||calendarTodayKey()).slice(0,4),+(agendaThrough||calendarTodayKey()).slice(0,4)];
  if(years.some(year=>year>=2026&&!annualScheduleVerified(year)))content.append(node('p',tr('A törvényi ünnepek jelölve; az éves munkanap-áthelyezések még nincsenek igazolva.','Statutory holidays shown; annual transferred workdays not yet verified.'),'co-caption co-holiday-schedule-note'));
 }
 // Default selection is a private profile preference, never a public address or account ID.
 // Match the existing authenticated provider identity, not a mutable account label.
 async function resolveCalendarDefault(accounts,signal){
  if(!accounts.length)return 'all';
  const scope=async()=>{const current=await getSession(p);if(signal.aborted||profile()!==p||!current||current.ownerId!==session.ownerId||current.sessionId!==session.sessionId)throw Error('session_changed')};
  try{
   await scope();
   const key=p==='z'?'zsolt':'monika';
   const {data,error}=await auth.from('sho_connect_one_calendar_defaults_v1').select('profile_key,provider,address').eq('profile_key',key).limit(1);
   await scope();
   if(error||!Array.isArray(data)||data.length!==1)return 'all';
   const target=data[0];
   if(target.profile_key!==key||!['gmail','outlook','m365'].includes(target.provider)||typeof target.address!=='string'||target.address.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target.address))return 'all';
   for(const c of accounts){
    if(signal.aborted)throw Error('request_aborted');
    if(c.profile!==p||c.provider!==target.provider||c.status!=='active')continue;
    try{
     const identity=await api.mailIdentity(p,c,{signal});
     await scope();
     overviewIdentities.set(connectionKey(c),identity.address);
     if(identity.address.trim().toLowerCase()===target.address.trim().toLowerCase())return connectionKey(c);
    }catch(e){if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e}
   }
  }catch(e){if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e}
  return 'all';
 }
 function openCalendarHome(){
  calendarDefaultPending=true;calendarAccountFilter='all';calendarSelectedDay=calendarTodayKey();showCalendar('agenda',calendarTodayMonth());
 }
 function showCalendar(mode=calendarOverviewMode,monthKey=calendarOverviewMonth){
  if(profile()!==p||liveTabs.hidden){stop();return}
  agendaCleanup?.();agendaCleanup=null;
  controller?.abort();epoch++;selectTab('calendar');
  calendarOverviewMode=mode==='agenda'?'agenda':'month';calendarOverviewMonth=monthKey;
  agendaStart=calendarTodayKey();agendaEnd=calendarAgendaEnd(agendaStart);agendaThrough='';
  if(calendarSelectedDay.slice(0,7)!==calendarOverviewMonth)calendarSelectedDay=calendarOverviewMonth===calendarTodayMonth()?calendarTodayKey():calendarOverviewMonth+'-01';
  const accounts=rows.filter(c=>c.status==='active');
  calendarEvents=[];calendarUnavailable=0;familyDates=[];familyLoaded=false;
  const allowed=new Set(accounts.map(connectionKey));
  if(calendarAccountFilter!=='all'&&!allowed.has(calendarAccountFilter))calendarAccountFilter='all';
  if(!allowed.has(calendarDefaultKey))calendarDefaultKey='all';
  const view=node('section','','co-calendar-overview');
  const modes=node('div','','co-calendar-modebar');
  const monthButton=button(tr('Havi nézet','Month view'),()=>showCalendar('month',calendarOverviewMonth));
  monthButton.className='co-calendar-mode-button';monthButton.setAttribute('aria-pressed',String(calendarOverviewMode==='month'));
  const agendaButton=button('Agenda',()=>showCalendar('agenda',calendarOverviewMonth));
  agendaButton.className='co-calendar-mode-button';agendaButton.setAttribute('aria-pressed',String(calendarOverviewMode==='agenda'));
  modes.append(monthButton,agendaButton);
  const hero=luxuryProfileHero();
  if(LIVE_CONFIG.calendarFullEditEnabled===true&&accounts.length){
   const create=signatureComposeButton(()=>{if(profile()!==p||liveTabs.hidden||!view.isConnected)return;chooseCalendarForCreate(accounts)},tr('Új esemény','New event'),'calendar-add');
   hero.append(create);
   const secondary=button(tr('További naptárak','Other calendars'),()=>chooseSecondaryCalendar(accounts));secondary.classList.add('co-calendar-other');modes.append(secondary);
  }
  const filters=node('div','','co-chipbar co-calendar-filters');
  const addFilter=(key,label,color)=>{
   const b=button(label,()=>{calendarDefaultPending=false;calendarAccountFilter=key;drawFilters();renderCalendarContent(content)});
   b.className='co-chip co-calendar-filter';b.setAttribute('aria-pressed',String(!calendarDefaultPending&&calendarAccountFilter===key));
   if(color){const dot=node('span','','co-dot');dot.style.setProperty('--account',color);b.prepend(dot)}
   filters.append(b);
  };
  const drawFilters=()=>{
   filters.replaceChildren();addFilter('all',tr('Összes fiók','All accounts'),null);
   const preferred=accounts.find(c=>connectionKey(c)===calendarDefaultKey);
   const ordered=preferred?[preferred,...accounts.filter(c=>c!==preferred)]:accounts;
   for(const c of ordered){const color=c.preferences?.color||({gmail:'#EA4335',outlook:'#0078D4',m365:'#7B61A8'}[c.provider]||'#64748B');addFilter(connectionKey(c),accountName(c),color)}
  };
  drawFilters();
  const status=node('p',tr('Naptárak frissítése…','Refreshing calendars…'),'co-caption co-calendar-sync-status');status.setAttribute('role','status');
  const content=node('div','','co-calendar-content');
  const familyPanel=createFamilyPanel(view,content);
  modes.append(familyPanel.panel);
  view.append(modes,filters,status,content);calendarHero.replaceChildren(hero);main.replaceChildren(view);
  main.scrollTop=0;
  const isAgenda=calendarOverviewMode==='agenda',firstPage=isAgenda?calendarAgendaPage(agendaStart,agendaEnd):null;
  const range=isAgenda?firstPage.window:calendarMonthWindow(calendarOverviewMonth,'mon');
  const footer=node('div','','co-agenda-pagination');
  const more=button(tr('További események','More events'),()=>void loadMore());
  more.classList.add('co-agenda-more');more.style.width='100%';
  const progress=node('p','','co-caption');progress.setAttribute('role','status');
  footer.append(more,progress);footer.hidden=true;if(isAgenda)view.append(footer);
  let nextPage=firstPage?.next??null,loading=false,initialDone=false,hadPartial=false;
  const failedAccounts=new Set();
  const active=()=>view.isConnected&&profile()===p&&!liveTabs.hidden;
  let observer=null;
  const cleanup=()=>{observer?.disconnect();observer=null;main.removeEventListener('scroll',nearEnd)};
  function nearEnd(){
   if(!active()){cleanup();return}
   if(initialDone&&!loading&&nextPage&&main.scrollHeight-main.clientHeight-main.scrollTop<120)void loadMore();
  }
  function updateFooter(){
   if(!isAgenda||!active())return;
   footer.hidden=false;footer.dataset.loadedThrough=agendaThrough;
   more.hidden=!nextPage;more.disabled=loading;
   progress.textContent=loading?tr('További események betöltése…','Loading more events…'):nextPage?tr('Betöltve eddig: ','Loaded through: ')+agendaThrough:tr('Év vége · ','End of year · ')+agendaEnd;
   if(!nextPage){cleanup();return}
   if(!observer&&typeof IntersectionObserver==='function'){
    observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))nearEnd()},{root:main,rootMargin:'0px 0px 120px 0px'});
    observer.observe(footer);
   }
  }
  if(isAgenda){agendaCleanup=cleanup;main.addEventListener('scroll',nearEnd,{passive:true})}
  async function collectWindow(window,signal){
   const collected=[];let partial=false;
   for(const c of accounts){
    if(signal.aborted||!active())throw Error('request_aborted');
    try{
     const result=await api.snapshot(p,c,{kind:'calendar',window,maxPages:10,signal});
     for(const event of result.rows)collected.push({c,event});
     if(!result.complete)partial=true;
    }catch(e){
     if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e;
     failedAccounts.add(connectionKey(c));partial=true;
    }
   }
   return {collected,partial};
  }
  function updateCalendarStatus(){
   calendarUnavailable=failedAccounts.size;
   status.textContent=!accounts.length?tr('Nincs aktív naptárfiók.','No active calendar accounts.'):calendarUnavailable?tr('Részleges naptárnézet · '+calendarUnavailable+' fiók nem elérhető.','Partial calendar view · '+calendarUnavailable+' account(s) unavailable.'):hadPartial?tr('Egyes naptáradatok részlegesek.','Some calendar data is partial.'):tr('Naptárak szinkronizálva · '+calendarEvents.length+' esemény.','Calendars synced · '+calendarEvents.length+' events.');
   status.classList.toggle('co-calendar-sync-ok',accounts.length>0&&!calendarUnavailable&&!hadPartial);
  }
  async function loadMore(){
   if(!isAgenda||!initialDone||loading||!nextPage||!active())return;
   loading=true;updateFooter();
   const page=calendarAgendaPage(nextPage,agendaEnd);
   const completed=await run(async signal=>{
    const result=await collectWindow(page.window,signal);
    if(!active()||signal.aborted)return false;
    const merged=new Map(calendarEvents.map(item=>[item.event.key,item]));
    for(const item of result.collected)merged.set(item.event.key,item);
    calendarEvents=[...merged.values()].sort((a,b)=>a.event.start.localeCompare(b.event.start));
    hadPartial||=result.partial;agendaThrough=page.through;nextPage=page.next;
    const scroll=main.scrollTop;
    updateCalendarStatus();renderCalendarContent(content);main.scrollTop=scroll;
    return true;
   });
   loading=false;
   if(!active()){cleanup();return}
   updateFooter();
   // If a sparse window leaves the footer visible, continue without a dead end.
   if(completed===true&&nextPage)requestAnimationFrame(nearEnd);
  }
  void run(async signal=>{
   if(calendarDefaultPending){
    const preferred=await resolveCalendarDefault(accounts,signal);
    if(view.isConnected&&profile()===p&&!signal.aborted&&calendarDefaultPending){
     calendarDefaultPending=false;calendarDefaultKey=preferred;calendarAccountFilter=preferred;drawFilters();
    }
   }
   const {collected,partial}=await collectWindow(range,signal);
   try{await loadCalendarLabels()}catch{calendarLabels=new Map();calendarLabelsLoaded=false}
   let nextFamily=null;
   try{nextFamily=await readFamilyDates(signal)}catch(e){if(signal.aborted||e?.message==='session_changed')throw e}
   if(view.isConnected&&profile()===p&&!signal.aborted){
    familyDates=nextFamily??[];familyLoaded=nextFamily!==null;familyPanel.refresh();
    calendarEvents=collected.sort((a,b)=>a.event.start.localeCompare(b.event.start));
    hadPartial=partial;
    if(isAgenda)agendaThrough=firstPage.through;
    updateCalendarStatus();renderCalendarContent(content);
    initialDone=true;updateFooter();
   }
   return true;
  });
 }
 const destinations={mail:showMail,calendar:openCalendarHome,smart:showSmartFolders,accounts:refresh};
 for(const b of liveTabs.querySelectorAll('button'))b.onclick=()=>{controller?.abort();epoch++;destinations[b.dataset.officeView]?.()};
 await refresh(nativePairMode?'accounts':switchView??widgetHome??'mail');
 async function openBudyEvent(id){
  if(!id||profile()!==p||liveTabs.hidden)return false;
  try{
   const resolved=await api.resolveBudyEvent(p,{eventId:id});
   const target=projectResolvedMail(resolved,{profile:p,id,connections:rows});
   const current=await getSession(p);
   if(!target||profile()!==p||liveTabs.hidden||!current||current.ownerId!==session.ownerId||current.sessionId!==session.sessionId)throw Error('message_unavailable');
   selectTab('mail');
   await openMessage(target.connection,{id:target.itemId},target.connection.provider==='gmail'?undefined:'inbox',target.connection.provider==='gmail'?'INBOX':undefined,showMail);
   return true;
  }catch{if(profile()===p&&!liveTabs.hidden)notice.textContent=tr('Az értesítéshez tartozó levél nem érhető el.','The notification message is unavailable.');return false}
 }
 if(BUDY_EVENT_RESOLVER_ENABLED&&!nativePairMode){
  if(initialBudyEvent&&!initialWidgetItem)await openBudyEvent(initialBudyEvent);
  const onHash=()=>{const id=consumeEventHash({location,history});if(id)void openBudyEvent(id)};
  window.addEventListener('hashchange',onHash);removeBudyHash=()=>window.removeEventListener('hashchange',onHash);
  detachBudy=startBudyForeground({profile,getClient:async()=>api,onOpen:({eventId})=>openBudyEvent(eventId)});
 }
 if(widgetHome){window.addEventListener('sho-native-widget-item',nativeItem);void nativeItem();}
 if(nativePairMode){
  window.addEventListener('sho-native-widget-pair-ready',nativePairPanel);
  nativePairPanel();
 }
}
boot().catch(()=>message('A Connect One éles konfigurációja vagy a SHO-munkamenet nem elérhető.'));
