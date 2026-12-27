import {DEFAULT_MAIL_NOTIFICATIONS,projectMailNotifications} from './mail-notification-preferences.mjs';
import {SMART_BUILTINS,SMART_ACCOUNT_LIMIT,connectionKey,projectSmartFolders,smartSources,mergeSmartSnapshots} from './smart-folders.mjs';
import {projectAccountPreferences} from './account-preferences.mjs';
import {GMAIL_LABELS} from './gmail-folders.mjs';
import {createMailComposer} from './mail-compose.mjs';
import {MAIL_FOLDERS,filterLoadedMail} from './mail-folders.mjs';
import {downloadAttachment} from './mail-attachments.mjs';
import {createMailFrame} from './mail-html-renderer.mjs';
// Separate opt-in read-only browser pilot. No live startup while LIVE_CONFIG is disabled.
import {LIVE_CONFIG} from './live-config.mjs';
import {createConnectOneClient} from './live-client.mjs';
import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {consumeOAuthMessage} from './oauth-handoff.mjs';
const main=document.getElementById('liveMain'), notice=document.getElementById('liveNotice');
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const language=()=>{try{return localStorage.getItem('sh9-language-v1')==='en'?'en':'hu'}catch{return 'hu'}};
const en=language()==='en',tr=(hu,english)=>en?english:hu;
const liveTabs=document.getElementById('liveTabs');
function paintShell(p){
 document.documentElement.dataset.owner=p??'z';document.documentElement.lang=en?'en':'hu';
 document.getElementById('liveOwner').textContent=p==='m'?'Mónika':p==='z'?'Zsolt':tr('Profil','Profile');
 document.getElementById('liveLanguage').textContent=en?'EN':'HU';
 const dock=document.querySelector('.co-dock');dock.dataset.qlDockOwner=p??'z';
 if(en){for(const [role,label] of [['home','Home'],['ask','Ask Léna'],['notifications','Notifications']])dock.querySelector('[data-ql-dock-role="'+role+'"] span').textContent=label}
 for(const [view,label] of Object.entries({mail:'Mail',calendar:tr('Naptár','Calendar'),smart:tr('Smart mappák','Smart folders'),accounts:tr('Fiókok','Accounts')}))liveTabs.querySelector('[data-office-view="'+view+'"]').textContent=label;
}
function selectTab(view){for(const b of liveTabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.officeView===view))}
const labels={gmail:'Gmail',outlook:'Outlook',m365:'Microsoft 365'};
const node=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,action)=>{const b=node('button',text,'co-tool');b.type='button';b.onclick=action;return b};
const errors={authentication_required:'A meglévő SHO-bejelentkezés szükséges.',unauthorized_profile:'Nincs profiljogosultság.',session_changed:'A munkamenet megváltozott.',reauthentication_required:'A fiók újrahitelesítése szükséges.',oauth_not_configured:'A szolgáltatói OAuth nincs konfigurálva.',provider_permission_denied:'A szolgáltató megtagadta a hozzáférést.',insufficient_granted_scopes:'Hiányzik a szükséges szolgáltatói jogosultság.',provider_rate_limited:'A szolgáltatói kéréskorlát elérve.',rate_limited:'Túl sok kérés.',access_denied:'Az engedélyezés megszakadt.',message_too_large:'A levél túl nagy ehhez az olvasási pilothoz.',message_text_unavailable:'A szolgáltató nem adott támogatott levéltartalmat.',attachment_too_large:'A melléklet túllépi az 5 MiB-os pilotkorlátot.',unsupported_attachment:'Ez a melléklettípus még nem támogatott.'};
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
 const auth=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 const getSession=createExistingShoSessionReader({client:auth,currentProfile:profile,decodePayload});
 const api=createConnectOneClient({...LIVE_CONFIG,getSession});
 const session=await getSession(p);if(!session){message(tr(errors.authentication_required,'Existing SHO sign-in is required.'));return}
 notice.textContent=tr('CONNECT ONE · SZEMÉLYES IRODA','CONNECT ONE · PERSONAL OFFICE');liveTabs.hidden=false;
 let epoch=0,controller=null,popup=null,detach=null,rows=[],smartRules=[];
 const nativePairMode=new URLSearchParams(location.search).get('widgetPair')==='1';
 let nativePairTicket=null,nativePairResult=null;
 const clear=()=>{epoch++;controller?.abort();controller=null;detach?.();detach=null;try{popup?.close()}catch{}popup=null;rows=[];smartRules=[];main.replaceChildren()};
 const stop=()=>{clear();liveTabs.hidden=true;notice.textContent=tr('MUNKAMENET MEGVÁLTOZOTT','SESSION CHANGED');message(tr(errors.session_changed,'Session changed. Return to SHO and reopen Connect One.'))};
 window.addEventListener('pagehide',clear);
 window.addEventListener('storage',e=>{if(e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785')stop();else if(e.key==='sh9-language-v1')location.reload()});
 auth.auth.onAuthStateChange((event,next)=>{if(event==='SIGNED_OUT'||event==='USER_UPDATED'||(next&&decodePayload(next.access_token)?.session_id!==session.sessionId))stop()});
 async function run(task){
  if(profile()!==p){stop();return}
  controller?.abort();controller=new AbortController();const generation=++epoch;
  try{const result=await task(controller.signal);if(generation===epoch&&profile()===p)return result}catch(e){if(generation===epoch){if(e?.message==='session_changed'){stop();return}message(errors[e?.message]??'A kérés nem sikerült.');main.append(button('Vissza a fiókokhoz',refresh))}}
 }
 async function refresh(){
  selectTab('accounts');rows=[];message(tr('Fiókok betöltése…','Loading accounts…'));const result=await run(signal=>api.connections(p,{signal}));if(!result)return;rows=result;render();
 }
 async function connect(provider){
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
 const accountName=c=>c.preferences?.name||labels[c.provider];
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
  form.append(save,cancel,status);main.replaceChildren(form);
 }
 const canWrite=c=>LIVE_CONFIG.mailWriteEnabled===true&&['gmail','outlook','m365'].includes(c.provider)&&c.status==='active';
 async function compose(c,action='send',original=null){
  if(!canWrite(c)||profile()!==p){stop();return}
  message('Küldő fiók ellenőrzése…');
  const identity=await run(signal=>api.mailIdentity(p,c,{signal}));if(!identity)return;
  if(!identity.capabilities.send){message('A küldéshez új szolgáltatói engedélyezés szükséges.');main.append(button('Fiókokhoz',refresh));return}
  let targets=null;
  if(action==='reply'){targets=await run(signal=>api.replyTargets(p,c,{messageId:original.id,folder:original.folder,signal}));if(!targets)return}
  const generation=epoch,back=()=>original?openMessage(c,original,original.folder,original.gmailLabel,original.backTo):snapshot(c,'mail');
  const composer=createMailComposer({action,provider:c.provider,accountLabel:accountName(c)+' · '+identity.address,signature:c.preferences?.signature??'',original:original?{...original,replyTargets:targets}:null,onCancel:back,onSubmit:async mailAction=>{
   if(generation!==epoch||profile()!==p)throw Error('session_changed');
   return api.mailAction(p,c,{mailAction:{...mailAction,expectedSender:identity.address,...(targets?{expectedReplyTo:targets}:{})},signal:controller.signal});
  }});
  main.replaceChildren(composer);
 }
 async function openMessage(c,r,folder,gmailLabel,backTo=null){
  message('Levél betöltése…');const d=await run(signal=>api.readMessage(p,c,{messageId:r.id,signal,folder}));if(!d)return;
  const person=x=>x?[x.name,x.address].filter(Boolean).join(' · '):'';
  const panel=node('article','','co-panel');panel.append(node('h2',d.title||'(Nincs tárgy)'),node('p','Feladó: '+(person(d.from)||'–')),node('p','Címzett: '+(d.to.map(person).join('; ')||'–')));
  if(d.cc.length)panel.append(node('p','Másolat: '+d.cc.map(person).join('; ')));
  panel.append(node('p',new Date(d.at).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'})+' · '+(d.unread?'Olvasatlan':'Olvasott'),'co-caption'));
  if(canWrite(c)){
   if(folder!=='drafts'&&gmailLabel!=='DRAFT'){
    const original={...d,folder:c.provider==='gmail'?undefined:folder??'inbox',gmailLabel,backTo};
    panel.append(button('Válasz',()=>compose(c,'reply',original)),button('Továbbítás',()=>compose(c,'forward',original)));
   }
   panel.append(button(d.unread?'Megjelölés olvasottként':'Megjelölés olvasatlanként',async()=>{
    const identity=await run(signal=>api.mailIdentity(p,c,{signal}));if(!identity||!panel.isConnected)return;
    if(!identity.capabilities.markRead){panel.append(node('p','Az állapot módosításához '+(c.provider==='gmail'?'új Google-engedélyezés':'új Microsoft-engedélyezés')+' szükséges.','co-caption'));return}
    if(!window.confirm(identity.address+' – módosítod a levél olvasottsági állapotát?'))return;
    const result=await run(signal=>api.mailAction(p,c,{mailAction:{action:'mark-read',confirmed:true,expectedSender:identity.address,messageId:r.id,...(c.provider==='gmail'?{}:{folder:folder??'inbox'}),isRead:d.unread},signal}));if(result)await openMessage(c,r,folder,gmailLabel,backTo);
   }));
  }
  if(d.hasAttachments){
   const area=node('section','','co-panel');
   area.append(button('Mellékletek megjelenítése',async()=>{
    const result=await run(signal=>api.attachments(p,c,{messageId:r.id,signal,folder}));if(!result||!area.isConnected)return;
    area.replaceChildren(node('h3','Mellékletek'));
    for(const a of result.rows){
     const item=node('div','','co-item');item.append(node('span',a.name+' · '+Math.ceil(a.size/1024)+' KB'));
     if(a.downloadable)item.append(button('Letöltés',async()=>{
      const file=await run(signal=>api.attachments(p,c,{messageId:r.id,attachmentId:a.id,signal,folder}));if(file&&area.isConnected&&profile()===p)downloadAttachment(file);
     }));else item.append(node('span','Nem támogatott vagy 5 MiB feletti','co-caption'));
     area.append(item);
    }
    if(!result.complete)area.append(node('p','Részleges mellékletlista.','co-caption'));
    if(!result.rows.length)area.append(node('p','Nincs listázható melléklet.','co-caption'));
   }));panel.append(area);
  }
  if(d.recipientsTruncated||d.bodyTruncated)panel.append(node('p','A levél egy része a pilot méretkorlátja miatt nem jelenik meg.','co-caption'));
  if(d.bodyFormat==='html'){
   const rendered=createMailFrame(d.body);
   panel.append(node('p','Külső HTTPS-képek automatikusan betöltődnek; a feladó érzékelheti a megnyitást.','co-caption'));
   if(rendered.imagesUnavailable)panel.append(node('p','Egyes beágyazott vagy nem támogatott képek nem érhetők el.','co-caption'));
   panel.append(rendered.frame);
   if(rendered.links.length){const links=node('details','','co-panel');links.append(node('summary','Hivatkozások ('+rendered.links.length+')'));for(const link of rendered.links){const a=node('a',link.label+' · '+new URL(link.url).hostname,'co-tool');a.href=link.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';links.append(a)}panel.append(links)}
  }else panel.append(node('pre',d.body,'co-mail-body'));
  main.replaceChildren(button('‹ Levelek',backTo??(()=>snapshot(c,'mail',folder,2,'',false,gmailLabel))),panel);
 }
 async function snapshot(c,kind,folder=c.provider==='gmail'?undefined:'inbox',maxPages=2,query='',unreadOnly=false,gmailLabel=c.provider==='gmail'&&kind==='mail'?'INBOX':undefined){
  if(kind!=='mail')folder=undefined;
  message('Adatok betöltése…');const start=new Date(),end=new Date(start.getTime()+30*86400000);
  const result=await run(async signal=>{const data=await api.snapshot(p,c,{kind,folder,gmailLabel,window:kind==='calendar'?{start:start.toISOString(),end:end.toISOString()}:undefined,maxPages,signal});if(kind==='mail'&&c.provider==='gmail'){const folders=await api.gmailLabels(p,c,{signal});let unread=null;try{unread=await api.gmailLabelCount(p,c,{gmailLabel,signal})}catch(e){if(signal.aborted||['session_changed','unauthorized_profile','reauthentication_required'].includes(e?.message))throw e}return {...data,folders,unread}}if(kind==='mail'){let unread=null;try{unread=await api.folderCount(p,c,{folder:folder??'inbox',signal})}catch(e){if(signal.aborted||['session_changed','unauthorized_profile','reauthentication_required'].includes(e?.message))throw e}return {...data,unread}}return data});if(!result)return;
  main.replaceChildren(button('‹ Fiókok',refresh),node('h2',accountName(c)+' · '+(kind==='mail'?(c.provider==='gmail'?(result.folders?.find(x=>x.id===gmailLabel)?.name??GMAIL_LABELS[gmailLabel]??'Gmail'):MAIL_FOLDERS[folder]??'Beérkezett'):'Következő 30 nap')));
  main.append(node('p',result.complete?'Olvasási pillanatkép.':'Részleges pillanatkép; nem minden elem érhető el.','co-caption'));
  if(kind==='calendar')main.append(node('p','Az egész napos és másodlagos naptáresemények még nem támogatottak.','co-caption'));
  const list=node('div','','co-list');
  const draw=()=>{list.replaceChildren();const visible=kind==='mail'?filterLoadedMail(result.rows,query,unreadOnly):result.rows;for(const r of visible){const box=node('div','','co-item'),txt=node('div','','co-text');txt.append(node('strong',r.title||'(Nincs cím)'),node('span',new Date(kind==='mail'?r.at:r.start).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'}),'co-secondary'));box.append(txt);if(kind==='mail')box.append(button('Megnyitás',()=>openMessage(c,r,folder,gmailLabel)));list.append(box)}if(!visible.length)list.append(node('p','Nincs megjeleníthető elem.','co-empty'));};
  if(kind==='mail'){
   const tools=node('div','','co-toolbar');
   if(canWrite(c))tools.append(button('+ Új levél',()=>compose(c)));
   if(c.provider!=='gmail'){const sel=node('select','','co-tool');sel.setAttribute('aria-label','Mappa');for(const [id,title] of Object.entries(MAIL_FOLDERS)){const opt=node('option',title+(id===(folder??'inbox')&&result.unread!==null?' ('+result.unread+')':''));opt.value=id;sel.append(opt)}sel.value=folder??'inbox';sel.onchange=()=>snapshot(c,'mail',sel.value);tools.append(sel);if(result.unread!==null)tools.append(node('span',result.unread+' olvasatlan','co-caption'))}
   if(c.provider==='gmail'){const sel=node('select','','co-tool');sel.setAttribute('aria-label','Gmail mappa vagy címke');for(const f of result.folders){const opt=node('option',f.name+(f.id===gmailLabel&&result.unread!==null?' ('+result.unread+')':''));opt.value=f.id;sel.append(opt)}sel.value=gmailLabel;sel.onchange=()=>snapshot(c,'mail',undefined,2,'',false,sel.value);tools.append(sel);if(result.unread!==null)tools.append(node('span',result.unread+' olvasatlan','co-caption'));}
   const search=node('input','','co-search');search.type='search';search.placeholder='Keresés a betöltött tárgyakban';search.setAttribute('aria-label','Keresés a betöltött tárgyakban');search.value=query;search.oninput=()=>{query=search.value;draw()};
   const label=node('label',' Csak olvasatlan','co-caption'),check=node('input');check.type='checkbox';check.checked=unreadOnly;check.onchange=()=>{unreadOnly=check.checked;draw()};label.prepend(check);tools.append(search,label);main.append(tools,node('p',result.rows.length+' betöltött levél · keresés a betöltött elemekben','co-caption'));
  }
  draw();main.append(list);
  if(kind==='mail'&&maxPages<10&&result.warnings.some(w=>w.code==='page_limit'))main.append(button('További levelek betöltése',()=>snapshot(c,kind,folder,Math.min(10,maxPages+2),query,unreadOnly,gmailLabel)));
 }
 async function showSmartFolders(){
  selectTab('smart');
  message('Smart mappák betöltése…');const result=await run(signal=>api.smartFolders(p,{signal}));
  if(result){smartRules=result;renderSmartFolders()}
 }
 function renderSmartFolders(){
  main.replaceChildren(button('‹ Fiókok',refresh),node('h2','Smart mappák'),node('p','Virtuális beérkezett mappák, a levelek áthelyezése nélkül.','co-caption'));
  for(const rule of [...SMART_BUILTINS,...smartRules]){
   const box=node('div','','co-panel');box.append(node('strong',rule.name),button('Megnyitás',()=>openSmartFolder(rule)));
   if(!SMART_BUILTINS.includes(rule)){
    box.append(button('Szerkesztés',()=>editSmartFolder(rule)),button('Törlés',async()=>{
     if(!window.confirm('Törlöd a Smart mappa szabályát? A levelek megmaradnak.'))return;
     const result=await run(signal=>api.smartFolders(p,{rules:smartRules.filter(x=>x.id!==rule.id),signal}));if(result){smartRules=result;renderSmartFolders()}
    }));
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
  const result=await run(async signal=>{
   const selection=smartSources(p,rows,rule),snapshots=[];
   for(const c of selection.sources){
    if(signal.aborted)throw Error('request_aborted');
    let result=null;
    try{result=await api.snapshot(p,c,{kind:'mail',maxPages,signal,...(c.provider==='gmail'?{gmailLabel:'INBOX'}:{folder:'inbox'})})}
    catch(e){if(signal.aborted||['session_changed','unauthorized_profile','authentication_required'].includes(e?.message))throw e}
    snapshots.push({accountKey:connectionKey(c),result});
   }
   return {...mergeSmartSnapshots(p,rule,selection.sources,snapshots),selection};
  });if(!result)return;
  main.replaceChildren(button('‹ Smart mappák',showSmartFolders),node('h2',rule.name));
  const partial=!result.complete||result.selection.limited||result.selection.unavailable>0;
  main.append(node('p',partial?'Részleges nézet: nem minden levél vagy fiók érhető el.':'A kiválasztott fiókok beérkezett levelei.','co-caption'),node('p',result.rows.length+' betöltött találat · '+result.rows.filter(x=>x.unread).length+' olvasatlan találat','co-caption'));
  if(result.failed||result.selection.unavailable)main.append(node('p',(result.failed+result.selection.unavailable)+' fiók nem elérhető.','co-caption'));
  if(result.selection.limited)main.append(node('p','Egyszerre legfeljebb '+SMART_ACCOUNT_LIMIT+' aktív fiók tölthető be.','co-caption'));
  const byKey=new Map(result.selection.sources.map(c=>[connectionKey(c),c])),list=node('div','','co-list');
  for(const r of result.rows){const c=byKey.get(r.accountKey);if(!c)continue;
   const box=paintAccount(node('div','','co-item'),c),txt=node('div','','co-text');
   txt.append(node('strong',r.title||'(Nincs tárgy)'),node('span',accountName(c)+' · '+(r.unread?'Olvasatlan · ':'')+new Date(r.at).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'}),'co-secondary'));
   box.append(txt,button('Megnyitás',()=>openMessage(c,r,c.provider==='gmail'?undefined:'inbox',c.provider==='gmail'?'INBOX':undefined,()=>openSmartFolder(rule,maxPages))));list.append(box);
  }
  if(!result.rows.length)list.append(node('p','Nincs betöltött találat.','co-empty'));main.append(list);
  if(!result.complete&&maxPages<10&&result.selection.sources.length>0)main.append(button('További levelek betöltése',()=>openSmartFolder(rule,Math.min(10,maxPages+2))));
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
   panel.append(node('p',tr('A telefonhoz rendelt profil és az aktív SHO-profil eltér. A párosításhoz válts a készülék profiljára, majd nyisd meg újra a widget beállításait.','The device owner differs from the active SHO profile. Switch to the device profile and reopen widget settings.'),'co-caption'),button(tr('Vissza','Back'),render));main.replaceChildren(panel);return;
  }
  panel.append(node('p',tr('A Mail és Calendar widget egy közös, csak olvasási jogosultságú kapcsolatot kap. A párosítás 30 napig, vagy a SHO-munkamenet megszűnéséig él. Új jóváhagyás felváltja a profil korábbi widgetkapcsolatát.','Mail and Calendar share one read-only connection for up to 30 days or until the SHO session ends. Approval replaces the previous widget connection.'),'co-caption'));
  const titles=node('input');titles.type='checkbox';
  const label=node('label',tr('Levéltárgyak és eseménynevek megjelenítése (opcionális)','Show mail subjects and event names (optional)'),'co-compose-label');label.prepend(titles);
  const fallback=node('a',tr('Befejezés ezen a telefonon','Finish on this phone'),'co-tool');fallback.hidden=true;
  const approve=button(tr('Csatlakoztatás','Connect'),async()=>{
   if(approve.disabled||profile()!==p||window.__shoNativeWidgetPairOffer?.ticket!==offer.ticket)return;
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
 function render(){
  selectTab('accounts');
  main.replaceChildren(node('h2',tr('Személyes iroda','Personal office')),node('p',LIVE_CONFIG.mailWriteEnabled===true?'Írási pilot: a küldéshez külön jogosultság és megerősítés kell.':'Olvasási pilot. Nincs küldés, szerkesztés vagy törlés.','co-caption'));
  const actions=node('div','','co-live-actions');actions.append(button(tr('Mail','Mail'),showMail),button(tr('Naptár','Calendar'),showCalendar),button(tr('Smart mappák','Smart folders'),showSmartFolders),button('Android Widget',widgetPairPanel));
  const people=node('a',tr('Névjegyek','Contacts'),'co-tool');people.href='../../staging/smart-connect/?view=connect';actions.append(people);main.append(actions,node('h2',tr('Csatlakoztatott fiókok','Connected accounts')));
  const bar=node('div','','co-toolbar');for(const [provider,label] of Object.entries(labels))bar.append(button('+ '+label,()=>connect(provider)));main.append(bar);
  for(const [i,c] of rows.entries()){const box=paintAccount(node('div','','co-panel co-live-account'),c);box.append(node('strong',accountName(c)+' · '+(i+1)),node('p',c.status==='active'?tr('Aktív','Active'):tr('Újrahitelesítés szükséges','Reauthentication required'),'co-caption'));if(c.status==='active')box.append(button('Mail',()=>snapshot(c,'mail')),button('Calendar',()=>snapshot(c,'calendar')));else box.append(button('Újrahitelesítés',()=>connect(c.provider)));box.append(button(tr('Beállítások','Settings'),()=>editAccount(c)));main.append(box)}
  if(!rows.length)main.append(node('p',tr('Még nincs csatlakoztatott fiók.','No connected accounts yet.'),'co-empty'));
 }
 function showMail(){selectTab('mail');return openSmartFolder(SMART_BUILTINS[0])}
 function showCalendar(){
  selectTab('calendar');main.replaceChildren(node('h2',tr('Naptár és Agenda','Calendar and agenda')),node('p',tr('Válassz naptárfiókot a következő 30 nap eseményeihez.','Choose a calendar account for its next 30 days of events.'),'co-caption'));
  for(const c of rows.filter(c=>c.status==='active')){
   const box=paintAccount(node('div','','co-panel co-live-account'),c);box.append(node('strong',accountName(c)),button(tr('Naptár megnyitása','Open calendar'),()=>snapshot(c,'calendar')));main.append(box);
  }
  if(!rows.some(c=>c.status==='active'))main.append(node('p',tr('Nincs aktív fiók.','No active accounts.'),'co-empty'));
 }
 const destinations={mail:showMail,calendar:showCalendar,smart:showSmartFolders,accounts:refresh};
 for(const b of liveTabs.querySelectorAll('button'))b.onclick=()=>{controller?.abort();epoch++;destinations[b.dataset.officeView]?.()};
 await refresh();
 if(nativePairMode){
  window.addEventListener('sho-native-widget-pair-ready',nativePairPanel);
  nativePairPanel();
 }
}
boot().catch(()=>message('A Connect One éles konfigurációja vagy a SHO-munkamenet nem elérhető.'));
