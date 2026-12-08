/* HealthHub v528 Premium Glass Home production default.
   Active unless explicitly disabled with ?hhpremium=0. The underlying application remains authoritative:
   profile state, real module routes, health data, archives and permissions never cloned. */
(function(root){
 'use strict';
 var params;
 try{params=new URLSearchParams(root.location.search)}catch(_){return}
 if(params.get('hhpremium')==='0')return;
 var ICONS={
  health:'<path d="M20 7.5a5 5 0 0 0-8 0 5 5 0 0 0-8 0c-3 3 0 7 8 13 8-6 11-10 8-13Z"/><path d="M6 12h4l2-3 2 6 2-3h2"/>',
  records:'<path d="M6 2h9l5 5v15H6z"/><path d="M15 2v5h5M9 12h8M9 16h8"/>',
  meds:'<path d="M9 18 18 9a4 4 0 0 0-6-6L3 12a4 4 0 0 0 6 6Z"/><path d="m8 7 9 9"/>',
  sleep:'<path d="M21 15.2A9 9 0 0 1 8.8 3 9 9 0 1 0 21 15.2Z"/><path d="M16 4v4m-2-2h4"/>',
  activity:'<circle cx="16.5" cy="4" r="2"/><path d="m14 9-3 5-5 1m8-6 4 3 3 1m-9 1 3 3-2 5M11 7 6 9l-2 4"/>',
  digital:'<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 5h4M11 19h2M4 8v8"/>',
  nutrition:'<path d="M20 4C11 4 4 7 4 16a4 4 0 0 0 4 4c9 0 12-7 12-16Z"/><path d="M5 19c4-5 7-7 12-10"/>',
  ask:'<path d="M12 3a9 9 0 0 0-9 9 8 8 0 0 0 2 5l-1 4 5-2a9 9 0 1 0 3-16Z"/><path d="M8.5 12h7M12 8.5v7"/>',
  timeline:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 15h3M14 15h2"/>',
  guardian:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="M9 11h6m-3-3v6"/>',
  spark:'<path d="m12 2 1.9 6.1L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.9L12 2Z"/><path d="M19 17v5m-2.5-2.5h5M4 18v4m-2-2h4"/>',
  headline:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h4M7 16h4M14 12h3v4h-3z"/>',
  dailyhealth:'<path d="M20 7a5 5 0 0 0-8 0 5 5 0 0 0-8 0c-3 3 0 7 8 13 8-6 11-10 8-13Z"/><path d="M5 13h4l2-3 2 6 2-3h5"/>'
 };
 var TILES=[
  ['health','Egészségprofil'],['records','Leletek'],['meds','Gyógyszerek'],
  ['sleep','Alvás'],['activity','Aktivitás – Cloud'],['digital','Digital Health'],
  ['nutrition','Nutrition'],['ask','Ask Léna'],['guardian','Family Guard'],
  ['spark','Daily Spark'],['headline','Daily Headline'],['dailyhealth','Daily Health']
 ];
 var style=document.createElement('link');
 style.rel='stylesheet';style.href='./premium-glass-home-v520.css?v=5261-exact-monika-hero';
 document.head.appendChild(style);
 var zsoltStyle=document.createElement('link');
 zsoltStyle.rel='stylesheet';zsoltStyle.href='./premium-zsolt-hero-v527.css?v=527-exact-zsolt-blue';
 document.head.appendChild(zsoltStyle);
 function legacyButton(name){
  var buttons=document.querySelectorAll('#home .homeModules .homeModule');
  for(var i=0;i<buttons.length;i++){
   var b=buttons[i].querySelector('b');
   if(b&&(b.textContent||'').trim().toLowerCase()===name.toLowerCase())return buttons[i];
  }
  return null;
 }
 function fallbackClick(name){
  var b=legacyButton(name);
  if(b){b.click();return true}
  return false;
 }
 function showPage(id){if(typeof root.show==='function'){root.show(id);return true}return false}
 function message(msg){if(typeof root.toast==='function')root.toast(msg);else root.alert(msg)}
 function go(key){
  // Always use existing app modules and permissions, never reproduce source data.
  if(key==='health')return showPage('health');
  if(key==='records'||key==='meds'){
   showPage('health');
   var section=key==='records'?'records':'medications';
   if(typeof root.openHealthSection==='function'){
    try{root.openHealthSection(section);return true}catch(_){}
   }
   var quick=document.querySelectorAll('#health .quick .q');
   if(quick.length>=3){quick[key==='records'?1:2].click();return true}
   return true;
  }
  if(key==='sleep'){
   if(typeof root.hh225OpenSleep==='function'){root.hh225OpenSleep();return true}
   if(typeof root.hhOpenSleep==='function'){root.hhOpenSleep();return true}
   return fallbackClick('Sleep')||fallbackClick('Alvás')||message('Az Alvás modul még töltődik.');
  }
  if(key==='activity'){
   if(typeof root.hhOpenActivity==='function'){root.hhOpenActivity();return true}
   return fallbackClick('Activity')||message('Az Aktivitás modul még töltődik.');
  }
  if(key==='digital'){root.location.assign(new URL('./digital-health/',root.location.href).href);return true}
  if(key==='nutrition'){
   // Controlled LIVE BETA: an isolated local-only diary, no family-vault mutations.
   root.location.assign(new URL('./nutrition/',root.location.href).href);
   return true;
  }
  if(key==='ask'){
   // SH9 and HealthHub use the same Admin-managed ChatGPT Project shortcut.
   // A direct project launch, no intermediate HealthHub Ask Lena screen.
   var project=root.HH_CHATGPT_PROJECT_SHORTCUT_V712;
   if(project&&typeof project.openProject==='function'){project.openProject();return true}
   message('A ChatGPT-projekt kapcsolat még betöltődik.');return false;
  }
  if(key==='timeline')return showPage('timeline'); // Existing timeline retained for Egészség submenu.
  if(key==='guardian'){
   root.location.assign(new URL('./guardian/index.html',root.location.href).href);
   return true;
  }
  if(key==='spark')return showPage('spark');
  if(key==='headline')return showPage('briefing');
  if(key==='dailyhealth'){
   var health=document.getElementById('hhDailyHealthStrip312');
   if(health){health.click();return true}
   if(root.HH_DAILY_HEALTH_V312&&typeof root.HH_DAILY_HEALTH_V312.open==='function'){
    root.HH_DAILY_HEALTH_V312.open();return true;
   }
   message('A Daily Health még betöltődik.');return false;
  }
 }
 function profile(){
  var p;
  try{p=root.localStorage.getItem('hh-profile')}catch(_){}
  return p==='m'||p==='monika'?'m':'z';
 }
 
 // v524: legacy Home v216 writes the image as an inline !important declaration.
 // Stylesheet !important cannot override that. Enforce the approved asset at the
 // same inline priority, and reapply after legacy delayed paints / profile changes.
 function syncApprovedHero(){
  var hero=document.querySelector('#home #heroHome');
  if(!hero||document.documentElement.dataset.hhPremiumPreview!=='on')return;
  var quiet=document.documentElement.dataset.shoQuietLuxury==='on';
  var asset=quiet?(profile()==='m'?'quiet-luxury/health-hero-rose-gold.webp':'quiet-luxury/health-hero-platinum-silver.webp'):(profile()==='m'?'monika-hh-hero-approved-v5261.png':'zsolt-hh-hero-approved-v527.png');
  // V25: subtle Rose Gold color-grade at display time; original artwork remains intact.
  var rose=quiet&&profile()==='m';
  var tint='linear-gradient(0deg,rgba(164,86,121,.23),rgba(226,157,179,.20)),';
  var image=(rose?tint:'')+'url("./assets/'+asset+'")';
  var current=hero.style.getPropertyValue('background-image')||'';
  var graded=current.indexOf('linear-gradient(')>=0;
  if(current.indexOf(asset)<0||graded!==rose||hero.style.getPropertyPriority('background-image')!=='important')
   hero.style.setProperty('background-image',image,'important');
  // v542: Original full composition, no crop. Canonical legacy Hero
  // scripts and old CSS previously won the background-size cascade.
  // Inline !important is idempotent to avoid a MutationObserver feedback loop.
  if(hero.style.getPropertyValue('background-size')!=='contain'||
     hero.style.getPropertyPriority('background-size')!=='important'){
   hero.style.setProperty('background-size','contain','important');
  }
  if(hero.style.getPropertyValue('background-position')!=='center bottom'||
     hero.style.getPropertyPriority('background-position')!=='important'){
   hero.style.setProperty('background-position','center bottom','important');
  }
  // v539: Height is owned by the preloaded fixed-size Home CSS.
  // The old JS forced 228px inline with !important, racing the v534 flex Hero.
  if(hero.style.getPropertyValue('height')){
   hero.style.removeProperty('height');
  }
 }
 function bindHomeMonitorProfileSwitch(){
  // Reuse the native Home switch surface, but place it on the monitor portrait.
  // The canonical controller owns profile change and data refresh.
  var hit=document.querySelector('#home #heroHome .profileHit');
  if(!hit)return;
  var other=profile()==='m'?'Zsolt':'Mónika';
  hit.setAttribute('aria-label','Egy érintés: váltás '+other+' profiljára');
  hit.title='Váltás '+other+' profiljára';
  if(hit.dataset.hhHomeMonitorSwitch==='1')return;
  hit.dataset.hhHomeMonitorSwitch='1';
  hit.addEventListener('click',function(e){
    e.preventDefault();
    e.stopPropagation();
    if(typeof e.stopImmediatePropagation==='function')e.stopImmediatePropagation();
    if(typeof root.hhToggleProfileOneClick==='function')root.hhToggleProfileOneClick();
    else if(typeof root.setProfile==='function')root.setProfile(profile()==='m'?'z':'m');
  },true);
 }
 function updateProfile(){
  var p=profile();
  document.documentElement.dataset.hhpgProfile=p;
  syncApprovedHero();
  // Home: the real portrait is already inside the approved Léna monitor image.
  // No duplicate floating avatar; keep one-click switching on that monitor.
  bindHomeMonitorProfileSwitch();
  // Other legacy Health and Timeline portraits keep their own behavior.
  var hits=document.querySelectorAll('.page .hero .profileHit');
  var avatar=document.querySelectorAll('#overlay .choice img')[p==='m'?1:0];
  for(var i=0;i<hits.length;i++){
   var hit=hits[i];
   hit.setAttribute('aria-label','Profilváltás · '+(p==='m'?'Mónika':'Zsolt'));
   if(hit.closest('#home #heroHome'))continue;
   hit.title='Profilváltás';
   if(avatar&&avatar.src)hit.style.backgroundImage='url("'+avatar.src+'")';
  }
 }
 function makeTile(tile){
  var key=tile[0],label=tile[1],el=document.createElement('button');
  el.type='button';el.className='hhpg-tile';el.dataset.key=key;
  el.dataset.group=['spark','headline','dailyhealth'].indexOf(key)>=0?'daily':'main';
  el.setAttribute('aria-label',label+' megnyitása');
  var img=document.createElement('span');img.className='hhpg-icon';
  img.setAttribute('aria-hidden','true');
  img.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+ICONS[key]+'</svg>';
  // Quiet Luxury uses the exact approved main-page exceptions; original glyph stays available.
  var mainNative={"guardian":"<span class=\"sho-security-emblem\" aria-hidden=\"true\">🛡️</span>","nutrition":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" style=\"stroke:#f44b5e\"><path d=\"M12 7c-2.2-3-6.5-3.2-8.3.2C1.9 11.2 4.2 19.5 8 21c1.6.6 2.8-.6 4-.6s2.6 1.2 4 .6c3.8-1.5 6.2-9.7 4.3-13.8C18.5 3.8 14.3 4 12 7Z\"/><path d=\"M12 7c-.2-3.3 1.2-5.5 4.4-5.5M12 6c-1.4-2-3.2-2.7-5.3-2.4\"/></svg>","sleep":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" style=\"stroke:#FFC15A\"><path d=\"M20 15.5A8.5 8.5 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z\"/><path d=\"m18.5 3 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z\"/></svg>"};
  if(mainNative[key]){var native=document.createElement('span');native.className='hhpg-main-native-icon';native.innerHTML=mainNative[key];img.appendChild(native);}
  var txt=document.createElement('span');txt.className='hhpg-label';txt.textContent=label;
  el.appendChild(img);el.appendChild(txt);
  el.addEventListener('click',function(){go(key)});
  return el;
 }
 function mount(){
  if(document.getElementById('hhPremiumGrid520'))return;
  var old=document.querySelector('#home .homeModules');
  if(!old||!old.parentNode)return;
  var top=document.createElement('div');top.className='hhpg-eyebrow';
  var t=document.createElement('span');t.textContent='HEALTHHUB · PREMIUM GLASS';
  var p=document.createElement('span');p.textContent='DESIGN PREVIEW';
  top.appendChild(t);top.appendChild(p);
  var grid=document.createElement('div');grid.id='hhPremiumGrid520';
  grid.className='hhpg-grid';grid.setAttribute('aria-label','HealthHub modulok és Daily jelentések');
  TILES.forEach(function(tile){grid.appendChild(makeTile(tile))});
  old.parentNode.insertBefore(top,old);
  old.parentNode.insertBefore(grid,old);
  document.documentElement.dataset.hhPremiumPreview='on';
  updateProfile();
  // The real canonical controller dispatches this on WINDOW, not "hh:..." on document.
  root.addEventListener('healthhub:profile-changed',updateProfile);
  document.addEventListener('hh:profile-changed',updateProfile); // older modules
  var hero=document.querySelector('#home #heroHome');
  if(hero&&typeof root.MutationObserver==='function'){
   var observer=new root.MutationObserver(function(){syncApprovedHero()});
   observer.observe(hero,{attributes:true,attributeFilter:['style']});
   new root.MutationObserver(syncApprovedHero).observe(document.documentElement,{attributes:true,attributeFilter:['data-sho-quiet-luxury']});
  }
  root.addEventListener('storage',function(e){if(e.key==='hh-profile')updateProfile()});
 // v536: Native Home .profileHit can miss the portrait on tall screen sizes.
 // Capture at window before the legacy picker and any overlaid hero elements.
 // Switch only inside the left monitor portrait zone (not HH ONE or the info bar).
 function monitorOneClick(e){
  if(document.documentElement.dataset.hhUnifiedProfile==='on')return;
  if(document.documentElement.dataset.hhPremiumPreview!=='on')return;
  var hero=document.querySelector('#home.on #heroHome');
  if(!hero||!e.target||!hero.contains(e.target))return;
  var r=hero.getBoundingClientRect();
  if(!r.width||!r.height)return;
  var x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  var isButton=!!(e.target.closest&&e.target.closest('.profileHit'));
  // Pointer zone is intentionally a generous monitor-only rectangle.
  // For keyboard activation of the same button, coordinates are not required.
  if(!isButton&&!(x>=0&&x<=.30&&y>=.25&&y<=.82))return;
  e.preventDefault();
  e.stopPropagation();
  if(typeof e.stopImmediatePropagation==='function')e.stopImmediatePropagation();
  if(typeof root.hhToggleProfileOneClick==='function')root.hhToggleProfileOneClick();
  else if(typeof root.setProfile==='function')root.setProfile(profile()==='m'?'z':'m');
 }
 root.addEventListener('click',monitorOneClick,true);
  document.documentElement.dataset.hhPremiumTiles='12';
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
 else mount();
 root.HH_PREMIUM_HOME_V520=Object.freeze({tiles:TILES.map(function(t){return t[0]}),go:go,updateProfile:updateProfile});
})(window);
