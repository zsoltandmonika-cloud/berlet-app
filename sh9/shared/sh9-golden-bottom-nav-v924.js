/* SH9 v924 GOLDEN STANDARD · global bottom navigation.
   Two approved controls (Home and Ask Léna) use the v923 transparent,
   frameless light-blue/pink icons and matching Ask caption.
   Existing third+ actions remain intact. Self-contained fallbacks for pages
   without a bottom nav; no module data, GPS or permissions are touched. */
(function(w,d){
 'use strict';
 if(w.SH9_GOLDEN_BOTTOM_NAV_V924)return;
 const ROOT='/berlet-app/',HH=ROOT+'healthhub/index.html',HOME=ROOT+'sh9/',NOTIFICATIONS=HOME+'notification-center/';
 const ASK_FALLBACK='/berlet-app/sh9/ask-lena/?v=14';
 const NAVS='nav#sh9GlobalNavV24,nav.nav,nav.bottom,nav[aria-label="SH9 Golden Standard navigáció"],nav.hhBottomNav,nav.fh-standard-nav,nav.st-nav,nav.mt-nav,nav.st22-nav,nav.bottom-nav,nav.sh9-golden-fallback-v924,nav[data-sh9-golden-bottom-nav="on"]';
 const paths={
  home:'<path d="m3 11 9-8 9 8v10h-7v-7h-4v7H3z"/>',
  ask:'<path d="M20.5 11.3c0 4.5-3.7 8.2-8.2 8.2-1.5 0-3-.4-4.2-1.1L3 20l1.5-4.6A8.25 8.25 0 1 1 20.5 11.3Z"/><path d="M9 11h6"/>',
  back:'<path d="M19 12H5m7-7-7 7 7 7"/>',
  notifications:'<path d="M6 17h12l-2-3V9a4 4 0 0 0-8 0v5zM10 20a2 2 0 0 0 4 0"/>',
  admin:'<circle cx="12" cy="12" r="3"/><path d="m9 2 1 3h4l1-3 3 2-1 3 3 2v4l-3 1 1 3-3-2-2-3h-3l-2 3-3-2 1-3-3-2V9l3-2-1-3z"/>'
 };
 const askLabel=()=> 'Léna';
 const svg=type=>'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+paths[type]+'</svg>';
 const readProfile=()=>{try{return w.localStorage?.getItem('hh-profile')==='m'?'m':'z'}catch(_){return 'z'}};
 function paint(){
  d.documentElement.setAttribute('data-sh9-golden-profile',readProfile());
 }
 function askUrl(node){
  // Public research launcher only; never transmit profile, question, tokens or history.
  const pathname=w.location?.pathname||'';
  if(pathname==='/berlet-app/sh9'||pathname.startsWith('/berlet-app/sh9/'))return 'https://chatgpt.com/plugins/plugins_6b28184e07cc8191acec65e6d0065c62';
  const owner=node?.closest?.('nav')?.dataset?.profile;
  return ASK_FALLBACK+'#'+(['m','z'].includes(owner)?owner:readProfile());
 }
 function ask(e){
  const node=e?.target?.closest?.('a,button');
  if(e){e.preventDefault();e.stopImmediatePropagation();e.stopPropagation()}
  w.location.assign(askUrl(node));
 }
 function paintAsk(node){
  const caption=node.querySelector('span[data-i18n],span:last-child,small:last-child');
  if(caption&&caption.textContent!==askLabel())caption.textContent=askLabel();
  const label=askLabel()+' megnyitása';
  if(node.getAttribute('aria-label')!==label)node.setAttribute('aria-label',label);
  if(node.tagName==='A'&&node.getAttribute('href')!==askUrl(node))node.setAttribute('href',askUrl(node));
 }
 // Only shared bottom-navigation Ask controls; never intercept in-content assistants.
 w.addEventListener('click',function(e){
  const button=e.target?.closest?.('nav[data-sh9-golden-bottom-nav="on"] [data-sh9-bottom-role="ask"]');
  if(button)ask(e);
 },true);
 function hasText(node,text){
  return String(node?.getAttribute?.('aria-label')||'').toLowerCase().includes(text)||
   String(node?.textContent||'').toLowerCase().includes(text);
 }
 function children(nav){return Array.from(nav.children).filter(e=>e.matches?.('a,button'))}
 function candidate(nav){
  const entries=children(nav);
  let home=entries.find(e=>e.dataset.sh9BottomRole==='home'||e.id==='navHome'||e.dataset.nav==='Kezdőlap'||hasText(e,'kezdőlap')||
    e.getAttribute('aria-label')==='HealthHub kezdőlap');
  if(!home&&nav.classList.contains('bottom-nav'))home=entries.find(e=>e.id==='navHome');
  if(!home)return null;
  let askNode=entries.find(e=>e.dataset.sh9BottomRole==='ask'||e.id==='navAsk'||e.dataset.nav==='Ask Léna'||hasText(e,'ask léna')||hasText(e,'kérdezd lénát')||String(e.textContent||'').trim()===askLabel());
  // Only the former timeline slot is an approved Ask replacement.
  // Never overwrite HealthRadar, Nutrition, Favorites or other module actions.
  if(!askNode&&entries.length>=2&&
    (hasText(entries[1],'idővonal')||hasText(entries[1],'timeline')))
    askNode=entries[1];
  if(!askNode)return null;
  return {home,askNode,nav};
 }
 function renderIcon(node,name,label){
  const oldLabel=node.querySelector('span[data-i18n],span:not([data-icon]),small');
  const labelTag=oldLabel?.tagName?.toLowerCase()==='small'?'small':'span';
  const translation=oldLabel?.getAttribute?.('data-i18n');
  const txt=label==='home'?('Kezdőlap'):(askLabel());
  // Only the Home/Ask children change: never touch the other three slots.
  node.innerHTML=svg(name)+'<'+labelTag+(translation?' data-i18n="'+translation+'"':'')+'>'+txt+'</'+labelTag+'>';
 }
 function normalize(nav){
  if(!nav||nav.closest('dialog')||nav.hasAttribute('hidden')&&nav.classList.contains('sh9-golden-fallback-v924'))return;
  const item=candidate(nav);if(!item)return;
  const {home,askNode}=item;
  if(nav.dataset.sh9GoldenBottomNav==='on'&&home.dataset.sh9BottomRole==='home'&&askNode.dataset.sh9BottomRole==='ask'){paintAsk(askNode);return;}
  const nativeAsk=askNode.id==='navAsk'||askNode.dataset.nav==='Ask Léna';
  const wasNativeAsk=!!nativeAsk;
  if(home.dataset.sh9BottomRole!=='home'){
   home.dataset.sh9BottomRole='home';renderIcon(home,'home','home');
  }
  if(askNode.dataset.sh9BottomRole!=='ask'){
   askNode.dataset.sh9BottomRole='ask';
   if(!wasNativeAsk){
    askNode.setAttribute('aria-label',askLabel()+' megnyitása');
    if(askNode.tagName==='A')askNode.setAttribute('href',ASK_FALLBACK);
    if(askNode.tagName==='BUTTON')askNode.dataset.nav='Ask Léna';
    askNode.addEventListener('click',ask,true);
   }
   renderIcon(askNode,'ask','ask');
  }
  // Preserve Recipe Studio's native button ID and remaining navigation order.
  if(askNode.id==='navAsk'&&home.nextElementSibling!==askNode)
   nav.insertBefore(askNode,home.nextElementSibling);
  nav.dataset.sh9GoldenBottomNav='on';
  paintAsk(askNode);
 }
 function fallback(){
  if(d.querySelector('nav[data-sh9-golden-bottom-nav="on"]'))return;
  // HealthHub rebuilds its DOM via document.write; let its existing shared
  // nav initialize first rather than racing and creating two bottom bars.
  const nav=d.createElement('nav');
  nav.className='sh9-golden-fallback-v924';
  nav.setAttribute('aria-label','SH9 Golden Standard navigáció');
  const actions=[
   ['Kezdőlap','home',HOME],[askLabel(),'ask',ASK_FALLBACK],
   ['Vissza','back','#'],['Értesítések','notifications',notificationPilotRoute()?NOTIFICATIONS:HH+'?sh9nav=notifications'],
   ['Admin','admin',HH+'?sh9nav=admin']
  ];
  for(const [label,icon,url] of actions){
   const a=d.createElement('a');a.href=url;a.setAttribute('aria-label',label);
   a.innerHTML=svg(icon)+'<span>'+label+'</span>';
   if(icon==='ask')a.addEventListener('click',ask,true);
   if(label==='Vissza')a.addEventListener('click',e=>{e.preventDefault();if(w.history.length>1)w.history.back();else w.location.assign(HOME)});
   nav.appendChild(a);
  }
  d.body.appendChild(nav);
  d.body.dataset.sh9GoldenFallback='on';
  normalize(nav);
 }
 /* Central Notification Center on SHO modules and the production Family Guard.
    Other legacy HealthHub pages and the developer lab remain unchanged. */
 function notificationPilotRoute(){
  const path=w.location?.pathname||'';
  return path==='/berlet-app/sh9'||path.startsWith('/berlet-app/sh9/')||
   /^\/berlet-app\/healthhub\/guardian(?:\/(?:index\.html)?)?$/.test(path);
 }
 /* Capture the shared bell on every SHO module, not just the launcher. */
 function isNotificationEntry(node){
  if(!node||!node.matches?.('a,button'))return false;
  return node.id==='alerts'||node.dataset.sh9BottomRole==='notifications'||
   hasText(node,'értesítések')||hasText(node,'notifications');
 }
 function paintNotifications(){
  if(!notificationPilotRoute())return;
  const api=w.SHO_NOTIFICATION_CORE_V1;
  const state=api?.state?.(readProfile())||{unread:0,attention:0};
  for(const nav of Array.from(d.querySelectorAll(NAVS))){
   for(const node of children(nav).filter(isNotificationEntry)){
    const n=Number(state.unread)||0,a=Number(state.attention)||0;
    node.dataset.shoNotifyUnread=String(n);
    node.dataset.shoNotifyCount=n>99?'99+':n?String(n):'';
    if(a>0)node.dataset.shoNotifyAttention='on';
    else delete node.dataset.shoNotifyAttention;
    node.setAttribute('aria-label',n>0?('Értesítések · '+n+' olvasatlan'):'Értesítések');
   }
  }
 }
 function bindNotifications(){
  if(!notificationPilotRoute())return;
  for(const nav of Array.from(d.querySelectorAll(NAVS))){
   for(const node of children(nav).filter(isNotificationEntry)){
    if(node.tagName==='A')node.setAttribute('href',NOTIFICATIONS);
    if(node.dataset.shoNotificationsBound==='1')continue;
    node.dataset.shoNotificationsBound='1';
    node.addEventListener('click',e=>{
     e.preventDefault();e.stopImmediatePropagation();e.stopPropagation();
     // Stop attention animation when opened, but keep unread items unread.
     w.SHO_NOTIFICATION_CORE_V1?.acknowledge(readProfile());
     w.location.assign(NOTIFICATIONS);
    },true);
   }
  }
 }
 function ensureNotificationSound(){
  if(!notificationPilotRoute()||w.SHO_NOTIFICATION_SOUND_V2||d.querySelector('script[data-sho-notification-sound="2"]'))return;
  const script=d.createElement('script');
  script.dataset.shoNotificationSound='2';
  script.src=NOTIFICATIONS+'notification-sound-v2.js?v=2';
  script.onerror=()=>{}; // Sound is optional; bell navigation still works.
  d.head?.appendChild(script);
 }
 function ensureSportScheduleFeed(){
  if(!notificationPilotRoute()||!w.SHO_NOTIFICATION_CORE_V1)return;
  function loadFeed(){
   if(w.SHO_RADAR_NOTIFICATION_FEED_V1){
    w.SHO_RADAR_NOTIFICATION_FEED_V1.start();return;
   }
   if(d.querySelector('script[data-sho-sport-feed="1"]'))return;
   const script=d.createElement('script');
   script.dataset.shoSportFeed='1';
   script.src=NOTIFICATIONS+'sport-radar-feed-v1.js?v=1';
   script.onload=()=>w.SHO_RADAR_NOTIFICATION_FEED_V1?.start();
   script.onerror=()=>{};
   d.head?.appendChild(script);
  }
  if(w.SHO_RADAR_NOTIFICATION_BRIDGE_V1){loadFeed();return}
  if(d.querySelector('script[data-sho-sport-bridge="1"]'))return;
  const script=d.createElement('script');
  script.dataset.shoSportBridge='1';
  script.src=NOTIFICATIONS+'sport-radar-bridge-v1.js?v=1';
  script.onload=loadFeed;
  script.onerror=()=>{};
  d.head?.appendChild(script);
 }

 /* TV-re mini shortcut removed from all SHO modules by user request. */
 function ensureShoTvShortcut(){
  const badge=d.getElementById('shoTvShortcutV1');
  if(badge&&badge.parentNode)badge.parentNode.removeChild(badge);
 }
 function ensureNotificationCore(){
  if(!notificationPilotRoute())return;
  if(w.SHO_NOTIFICATION_CORE_V1){paintNotifications();ensureNotificationSound();ensureSportScheduleFeed();return}
  if(d.querySelector('script[data-sho-notification-core="1"]'))return;
  const script=d.createElement('script');
  script.dataset.shoNotificationCore='1';
  script.src=NOTIFICATIONS+'notification-core-v1.js?v=5-sport-schedule-arrival-inbox1';
  script.onload=()=>{paintNotifications();ensureNotificationSound();ensureSportScheduleFeed()};
  script.onerror=()=>{}; // Existing navigation stays functional if offline.
  d.head?.appendChild(script);
 }
 let running=false;
 function apply(){
  if(running||!d.body)return;
  running=true;
  try{
   paint();
   const navs=Array.from(d.querySelectorAll(NAVS));
   for(const nav of navs)normalize(nav);
   const genuine=navs.some(n=>n.dataset.sh9GoldenBottomNav==='on'&&!n.classList.contains('sh9-golden-fallback-v924'));
   const existing=d.querySelector('nav.sh9-golden-fallback-v924');
   if(genuine&&existing){
    existing.remove();
    delete d.body.dataset.sh9GoldenFallback;
   }
   bindNotifications();paintNotifications();ensureNotificationCore();ensureShoTvShortcut();
   // Never stack a second five-button bar above a module's own nav.
   // In modules with essential non-Timeline actions, keep those actions intact.
   if(!genuine&&!existing&&navs.length===0&&!d.querySelector('#sh9GlobalNavV24'))
    fallback();
  }finally{running=false}
 }
 function ensureFamilyTaskbarReference(){
  // Central stylesheet: the approved Family Guard itself remains untouched.
  if(/\/healthhub\/guardian(?:\/index\.html)?\/?$/.test(w.location.pathname))return;
  if(d.querySelector('link[href*="golden-taskbar-family-reference-v1.css"]'))return;
  const link=d.createElement('link');link.rel='stylesheet';
  link.href=ROOT+'sh9/shared/golden-taskbar-family-reference-v1.css?v=20261208-fg-reference-2';
  d.head?.appendChild(link);
 }
 function mount(){
  ensureFamilyTaskbarReference();
  apply();
  if(typeof MutationObserver!=='undefined'){
   const mo=new MutationObserver(changes=>{
    if(changes.some(c=>c.type==='childList'&&
      Array.from(c.addedNodes||[]).some(n=>n.nodeType===1&&
       (n.matches?.('nav')||n.querySelector?.('nav')))))apply();
   });
   mo.observe(d.body,{subtree:true,childList:true});
  }
  w.addEventListener?.('sho:notifications-changed',paintNotifications);
  w.addEventListener?.('hh-family-profile-changed',()=>{paint();paintNotifications()});
  w.addEventListener?.('sh9:profilechange',paintNotifications);
  w.addEventListener?.('healthhub:profile-changed',()=>{paint();paintNotifications()});
  w.addEventListener?.('storage',e=>{if(e.key==='hh-profile'){paint();paintNotifications()}else if(e.key?.startsWith('sho-notification-v1:'))paintNotifications()});
  w.addEventListener?.('pageshow',()=>{apply();paintNotifications()});
  w.addEventListener?.('sh9-language-change',apply);
  w.addEventListener?.('storage',e=>{if(e.key==='sh9-language-v1')apply()});
  w.addEventListener?.('focus',apply);
  if(/\/healthhub\/(?:index\.html)?$/.test(w.location.pathname))
   w.setTimeout?.(apply,1100);
 }
 w.SH9_GOLDEN_BOTTOM_NAV_V924=Object.freeze({version:'924-global',refresh:apply});
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(window,document);
