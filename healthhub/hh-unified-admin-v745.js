/* HealthHub v745 · One unified Admin page from the existing "Továbbiak" taskbar.
 * Reorders only visible UI; does not delete clinical data, handlers or caches.
 * Obsolete duplicate Admin entry points are hidden; original controls are
 * mounted inline and preserve their existing action handlers.
 */
(function(w,d){
'use strict';
const ROOT='healthSubContent',ID='hhAdminInlineToolsV745';
const GROUPS=[
 {id:'architecture',label:'📐 Rendszerterv és projektirányítás',subtitle:'Grand Design · Project Control · helyreállítási dokumentáció',order:10},
 {id:'cloud',label:'☁️ Cloud Vault és ChatGPT Analytics',subtitle:'Dropbox · szinkron · forrásellenőrzés · AI-adatkapcsolat',order:20},
 {id:'lena',label:'✦ Ask Léna & Lilli',subtitle:'Classic · API-kulcs · Voice Bridge · effort',order:25},
 {id:'data',label:'📥 Import, export és adatkezelés',subtitle:'A meglévő Admin Data Hub eszközei közvetlenül ezen az oldalon',order:30},
 {id:'recovery',label:'🛡️ Biztonság és helyreállítás',subtitle:'Mentések · visszaállítás · privát karton és előzmények',order:40},
 {id:'sound',label:'🎛️ Hangok és visszajelzések',subtitle:'SHO Sound Studio · Hangerő · Próbahangok',order:45},
 {id:'theme',label:'🎨 Megjelenés és témák',subtitle:'SHO Theme Studio · Preview only',order:50},
 {id:'other',label:'⚙️ További rendszereszközök',subtitle:'Megőrzött beállítások és kiegészítők',order:90}
];
let pending=false,lastRoot=null,watcher=null,overlayRef=null,portalActive=false,settleTimer=null;
function stylesheet(){
 if(d.getElementById('hhUnifiedAdminV745Style'))return;
 const s=d.createElement('style');s.id='hhUnifiedAdminV745Style';
 s.textContent=[
 'html[data-hh-inline-admin="yes"] #healthSubContent{display:flex!important;flex-direction:column!important;gap:10px!important;padding-bottom:calc(100px + env(safe-area-inset-bottom))}',
 'html[data-hh-inline-admin="yes"] #healthSubContent > *{min-width:0;flex:none}',
 '#healthSubContent .hhAdminGroupLabelV745{border:1px solid #659bb6aa;padding:13px 15px 10px;border-radius:15px;margin-top:10px;background:linear-gradient(110deg,#0c304b,#173f60);color:#e9f6ff;box-shadow:0 5px 22px #08172f22}',
 '#healthSubContent .hhAdminGroupLabelV745 strong{display:block;font:800 13px/1.35 system-ui;color:#fff}',
 '#healthSubContent .hhAdminGroupLabelV745 small{display:block;font:500 10px/1.45 system-ui;color:#b4d0e6;margin-top:3px}',
 '#healthSubContent [data-hh-admin-group="cloud"]{border:1px solid #659ca56e!important;background:linear-gradient(135deg,#eefbfb,#e9f3fa)!important;border-radius:16px!important}',
 /* v746 visual-only polish: V745's pale cloud-group !important must not wash out the dark Analytics module. */
 'html[data-hh-inline-admin="yes"] #healthSubContent #hhAnalytics732[data-hh-admin-group="cloud"]{background:linear-gradient(140deg,#0c2845,#153a59)!important;border:1px solid #659bbd!important;box-shadow:0 10px 28px #061a3055!important;color:#eef8ff!important}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 h4{color:#f5fbff!important;line-height:1.4}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 p,html[data-hh-inline-admin="yes"] #hhAnalytics732 .hhA732Status,html[data-hh-inline-admin="yes"] #hhAnalytics732 .hhA732DetailsNote{color:#cce4f6!important;line-height:1.65}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 > button[data-act]{display:flex!important;align-items:center;justify-content:flex-start;text-align:left;white-space:normal;width:100%;min-height:44px;margin:6px 0;padding:11px 13px;background:#205779;border:1px solid #70b4db;border-radius:11px;color:#fff;font-size:12px;line-height:1.45}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 button:focus-visible{outline:3px solid #9bd9fb;outline-offset:2px}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 .hhA732Tile{color:#ebf7ff;background:#0b2848b3;border-color:#6c95b166}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 .hhA732Details{background:#0c2945a8;color:#eef8ff;border-color:#6f9db577}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 [data-hh-export-box]{background:linear-gradient(135deg,#244a66,#1a3f5d)!important;border:1px solid #7da6c2!important;color:#ecf8ff!important}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 [data-hh-export-box] > div{color:#f6fbff!important}',
 'html[data-hh-inline-admin="yes"] #hhAnalytics732 [data-hh-export-box] [data-hh-export-status]{color:#cce4f6!important}',
 '@media(min-width:720px){html[data-hh-inline-admin="yes"] #hhAnalytics732 > button[data-act]{display:inline-flex!important;width:calc(50% - 9px);margin:5px 4px;vertical-align:top}}',
 '#healthSubContent [data-hh-admin-group="recovery"]{border:1px solid #bc9c7c7d!important;background:linear-gradient(135deg,#fff7ef,#f5f0ec)!important;border-radius:16px!important}',
 '#healthSubContent [data-hh-admin-group="other"]{border:1px solid #a0a7ba4d!important;border-radius:16px!important;background:linear-gradient(135deg,#f7f9fd,#eef1f8)!important}',
 '#healthSubContent #hhAdminMenuCard,#healthSubContent #hhDropboxVaultCard,#healthSubContent #hhCloudVaultCard{display:none!important}',
 '#healthSubContent #hhAdminInlineToolsV745{padding:14px;border:1px solid #7e99c366;border-radius:17px;background:linear-gradient(135deg,#eef4ff,#eaf4fa);color:#173f62}',
 '#hhAdminInlineToolsV745 #haOv{position:static!important;inset:auto!important;z-index:auto!important;display:block!important;width:100%!important;background:transparent!important;overflow:visible!important;padding:0!important}',
 '#hhAdminInlineToolsV745 #haOv .haSheet{position:static!important;width:100%!important;max-width:none!important;max-height:none!important;overflow:visible!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0!important;background:transparent!important}',
 '#hhAdminInlineToolsV745 #haOv .haTop,#hhAdminInlineToolsV745 #hhPcAdminCard{display:none!important}',
 '#hhAdminInlineToolsV745 #haBody{display:flex;flex-direction:column;gap:8px}',
 '#hhAdminInlineToolsV745 #haBody > *{flex:none;min-width:0}',
 '#hhAdminInlineToolsV745 #haBody > section,#hhAdminInlineToolsV745 #haBody > div:not(.haGrid){border-radius:13px}',
 '#hhAdminInlineToolsV745 h3{font-size:14px;margin:2px 0 10px;color:#1b4568}',
 '#haBody .haGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}',
 '#haBody .haGrid section,#haBody .haPrev,#haBody .haLog,#haBody .haSys{box-shadow:none;border:1px solid #cbdceb;background:#f9fcff;margin-top:7px;border-radius:13px}',
 '#haBody .haGrid button,#haBody .haGrid select,#haBody .haPrev button{font-size:11px;min-height:36px}',
 '#haBody .haGrid small,#haBody .haLog div,#haBody .haSys small{font-size:10px!important}',
 '#haBody .haLog{max-height:220px;overflow:auto}',
 '@media(max-width:520px){#haBody .haGrid{grid-template-columns:minmax(0,1fr)}}'
 ].join('');
 d.head.appendChild(s);
}
function goAdmin(){
 try{
  if(typeof w.show==='function'&&!d.getElementById('health')?.classList.contains('on'))w.show('health');
  if(typeof w.openHealthSection==='function'){w.openHealthSection('more');w.setTimeout(queue,100);return true}
 }catch(e){if(w.console)w.console.warn('Admin navigáció',e)}
 return false;
}
function nav(){
 for(const btn of d.querySelectorAll('#navHealthBar > button:last-child,#navHomeBar > button:last-child,#navDetailBar > button:last-child')){
  const raw=String(btn.textContent||'').trim();
  if(!/továbbiak|admin/i.test(raw))continue;
  if(btn.dataset.hhAdminNavV745==='1')continue;
  // Modify only the label, never the icon, destination identity or position.
  for(const node of btn.childNodes){
   if(node.nodeType===3&&/Továbbiak/.test(node.nodeValue))node.nodeValue=node.nodeValue.replace('Továbbiak','Admin');
   if(node.nodeType===1&&node.children.length===0&&node.textContent.trim()==='Továbbiak')node.textContent='Admin';
  }
  btn.setAttribute('aria-label','Admin megnyitása');btn.title='Admin';
  btn.dataset.hhAdminNavV745='1';btn.onclick=goAdmin;
 }
}
function label(root,g){
 let h=root.querySelector('#hhAdminGroup'+g.id+'V745');if(h)return h;
 h=d.createElement('div');h.id='hhAdminGroup'+g.id+'V745';h.className='hhAdminGroupLabelV745';
 h.dataset.hhAdminGroupHeading=g.id;h.style.order=String(g.order);
 const name=d.createElement('strong');name.textContent=g.label;
 const note=d.createElement('small');note.textContent=g.subtitle;
 h.append(name,note);root.append(h);return h;
}
function category(el){
 if(el.id==='hhArchitectureGrandDesign744')return 'architecture';
 if(el.id==='hhAskLenaProjectAdminV756')return 'lena';
 if(['hhUnifiedCloudVaultCard','hhAnalytics732','hhTargetAuth739','hhSyncV742','sh9VersionCenterV1'].includes(el.id))return 'cloud';
 if(el.id===ID)return 'data';
 if(el.id==='hhSoundStudioV1')return 'sound';
 if(el.id==='hhThemeStudioPreviewV1')return 'theme';
 if(el.id==='hhDocsRecoveryCard'||el.classList.contains('hrSectionCard'))return 'recovery';
 return 'other';
}
function detach(){
 if(!overlayRef)return;
 if(portalActive||overlayRef.parentNode!==d.body){
  try{if(typeof w.haClose==='function')w.haClose();else overlayRef.classList.remove('on')}catch(_){}
  d.body.append(overlayRef);
  portalActive=false;
 }
}
function inlineTools(root){
 let box=d.getElementById(ID);
 if(!box){
  box=d.createElement('section');box.id=ID;box.dataset.hhAdminGroup='data';box.style.order='31';
  const title=d.createElement('h3');title.textContent='📥 Adatkezelés, diagnosztika és audit';
  const portal=d.createElement('div');portal.id='hhAdminLegacyPortalV745';
  box.append(title,portal);root.append(box);
 }
 const portal=box.querySelector('#hhAdminLegacyPortalV745');
 if(!portal)return box;
 const overlay=overlayRef||d.getElementById('haOv');
 if(overlay){
  overlayRef=overlay;
  if(overlay.parentNode!==portal){
   portal.append(overlay);portalActive=true;
   // haOpen() clears haBody.innerHTML; preserve registry during remounts.
   if(!d.getElementById('haBody')?.querySelector('.haSys')&&typeof w.haOpen==='function')
    w.haOpen();
   else overlay.classList.add('on');
  }
 }
 return box;
}
function soundStudio(root){
 const api=w.SHO_SOUND_STUDIO_V1;
 if(!api||root.querySelector('#hhSoundStudioV1'))return;
 const panel=d.createElement('details');panel.id='hhSoundStudioV1';
 panel.dataset.hhAdminGroup='sound';panel.style.order='46';
 const sum=d.createElement('summary');sum.textContent='🎛️ SHO Sound Studio';
 const intro=d.createElement('small');
 intro.textContent='Smart Match · Shopping · Értesítések · Helyi hangprofil';
 sum.append(intro);
 const body=d.createElement('div');body.className='sho-sound-body';
 const topline=d.createElement('div');topline.className='sho-sound-topline';
 const profile=d.createElement('span');profile.className='sho-sound-profile';
 const mute=d.createElement('button');mute.type='button';mute.className='sho-sound-muted';
 topline.append(profile,mute);body.append(topline);
 const values=new Map();
 const status=d.createElement('p');status.className='sho-sound-status';
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 function stateMsg(ok){
  status.textContent=ok?'✓ Mentve ezen az eszközön':'⚠️ A beállítás nem menthető ebben a böngészőben';
 }
 function slider(key,title,preview){
  const row=d.createElement('div');row.className='sho-sound-row';
  const id='hhShoSoundV1'+key;
  const label=d.createElement('label');label.htmlFor=id;label.textContent=title;
  const number=d.createElement('output');number.className='sho-sound-value';number.htmlFor=id;
  const controls=d.createElement('div');controls.className='sho-sound-range-wrap';
  const input=d.createElement('input');input.type='range';input.min='0';input.max='100';
  input.step='5';input.id=id;input.setAttribute('aria-label',title);
  input.addEventListener('input',()=>{
   number.textContent=input.value+'%';
   stateMsg(api.change(key,Number(input.value)));
  });
  controls.append(input);
  if(preview){
   const button=d.createElement('button');button.type='button';
   button.className='sho-sound-preview';button.textContent='▶ Teszt';
   button.setAttribute('aria-label',title+' hangpróba');
   button.addEventListener('click',()=>{
    const settings=api.get(),vol=api.volume(key);
    if(settings.muted||vol<=0){status.textContent='🔕 A hang jelenleg némítva van';return}
    status.textContent=api.preview(key)?'▶ Hangpróba · '+title:
     '🔈 A böngésző vagy a telefon most nem engedélyezte a hangot';
   });
   controls.append(button);
  }
  row.append(label,number,controls);
  controls.style.gridColumn='1 / -1';
  body.append(row);values.set(key,{input,number});
 }
 slider('master','Fő hangerő',false);
 slider('match','Smart Match · Timeline kattintás',true);
 slider('shopping','Smart Shopping · Snap',true);
 slider('notifications','Értesítési központ · Csengő',true);
 const actions=d.createElement('div');actions.className='sho-sound-actions';
 const reset=d.createElement('button');reset.type='button';reset.textContent='↺ Alapértékek';
 reset.addEventListener('click',()=>{const ok=api.reset();refresh();stateMsg(ok)});
 actions.append(reset);body.append(actions);
 const note=d.createElement('p');note.className='sho-sound-note';
 note.textContent='100% = eredeti hangerő. A Family Guard Buddy hangja külön szerkeszthető a saját stúdiójában. A rendszerhangerőt ez a panel nem változtatja meg.';
 body.append(note,status);panel.append(sum,body);root.append(panel);
 function refresh(){
  const state=api.get();
  profile.textContent='Profil: '+(api.profile()==='m'?'Mónika 💗':'Zsolt 💙')+' · ez a böngésző';
  mute.textContent=state.muted?'🔕 Hang BE':'🔊 Némítás';
  mute.setAttribute('aria-pressed',String(state.muted));
  for(const [key,view]of values){
   const v=key==='master'?state.master:state.levels[key];
   view.input.value=String(v);view.number.textContent=v+'%';
  }
 }
 mute.addEventListener('click',()=>{const ok=api.change('muted',!api.get().muted);refresh();stateMsg(ok)});
 panel.addEventListener('toggle',()=>{if(panel.open)refresh()});
 refresh();
}
function themeStudio(root){
 if(root.querySelector('#hhThemeStudioPreviewV1'))return;
 const panel=d.createElement('section');panel.id='hhThemeStudioPreviewV1';
 const h=d.createElement('h3');h.textContent='🎨 SHO Theme Studio';
 const p=d.createElement('p');p.textContent='Original import · Save · Restore · Theme Pack Preview. Nincs production publish.';
 const a=d.createElement('a');a.textContent='SHO Theme Studio megnyitása';a.href='https://zsoltandmonika-cloud.github.io/SHO-Theme-Studio/';a.target='_blank';a.rel='noopener noreferrer';a.style.cssText='display:inline-flex;min-height:44px;align-items:center;padding:8px 14px;border:1px solid currentColor;border-radius:10px';
 panel.append(h,p,a);root.append(panel);
}
function hideObsoleteInfo(){
 const body=d.getElementById('haBody');
 if(!body||typeof body.querySelectorAll!=='function')return;
 // Informational-only legacy adapter card and the duplicate Project Control
 // popup launcher can be hidden because real controls remain available here.
 for(const item of body.querySelectorAll('.haGrid > section')){
  const heading=item.querySelector('h3');
  if(heading&&/adapterek/i.test(heading.textContent||''))
   item.hidden=!item.querySelector('button,input,select,a');
 }
 const extra=body.querySelector('#hhPcAdminCard');
 if(extra)extra.hidden=true;
}
function layout(){
 nav();
 const root=d.getElementById(ROOT);
 const enabled=w.healthSectionKind==='more'&&!!root&&root.isConnected;
 d.documentElement.dataset.hhInlineAdmin=enabled?'yes':'no';
 if(!enabled){detach();return;}
 stylesheet();inlineTools(root);soundStudio(root);themeStudio(root);hideObsoleteInfo();
 for(const group of GROUPS)label(root,group);
 const ids=new Set(GROUPS.map(g=>'hhAdminGroup'+g.id+'V745'));
 let unknownCount=0;
 for(const child of [...root.children]){
  if(ids.has(child.id)||child.id==='hhAdminQuickV748')continue;
  const group=category(child),g=GROUPS.find(x=>x.id===group);
  // Hide only duplicate historical launcher/cards; never delete their data.
  if(['hhAdminMenuCard','hhDropboxVaultCard','hhCloudVaultCard'].includes(child.id)){child.hidden=true;continue}
  child.dataset.hhAdminGroup=group;
  const preferred=child.id==='hhArchitectureGrandDesign744'?11:
   child.id==='hhUnifiedCloudVaultCard'?21:child.id==='sh9VersionCenterV1'?23:child.id===ID?31:
   child.id==='hhDocsRecoveryCard'?41:child.id==='hhSoundStudioV1'?46:g.order+2;
  if(child.style.order!==String(preferred))child.style.order=String(preferred);
  if(group==='other')unknownCount++;
 }
 for(const g of GROUPS){
  const h=d.getElementById('hhAdminGroup'+g.id+'V745');
  if(h)h.hidden=g.id==='other'&&unknownCount===0;
 }
 const title=d.getElementById('healthSubTitle');if(title)title.textContent='Admin';
}
function queue(){
 if(pending)return;pending=true;
 Promise.resolve().then(()=>{
  pending=false;
  // Defer rearranging the Admin while the user is scrolling or swiping.
  // One retry timer is enough; quiet operation matters more than animation.
  if(w.hhAdminScrollActiveV748?.()){
   if(settleTimer===null)settleTimer=w.setTimeout(()=>{settleTimer=null;queue()},700);
   return;
  }
  if(settleTimer!==null){w.clearTimeout?.(settleTimer);settleTimer=null}
  layout();
 });
}
function observe(){
 const root=d.getElementById(ROOT);
 if(root===lastRoot)return;
 if(watcher)watcher.disconnect();lastRoot=root;watcher=null;
 if(!root)return;
 watcher=new MutationObserver(queue);watcher.observe(root,{childList:true});queue();
}
function start(){
 const original=w.renderHealthSection;
 if(typeof original==='function'&&!original.__hhAdminPortalV745){
  const safe=async function(){detach();try{return await original.apply(this,arguments)}finally{queue()}};
  safe.__hhAdminPortalV745=true;w.renderHealthSection=safe;
 }
 layout();observe();
 // Existing observer and renderHealthSection hook handle remounts.
 // No unconditional 1.6s full layout reconciliation while mobile scrolling.
 w.setInterval(()=>{if(d.getElementById(ROOT)!==lastRoot)observe()},10000);
 w.addEventListener('focus',queue);d.addEventListener('visibilitychange',queue);
}
w.hhAdminGoInlineV745=goAdmin;
w.HH_UNIFIED_ADMIN_V745={version:'745',layout,goAdmin,category};
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);