import {createMailComposer} from './mail-compose.mjs';
import {MAIL_FOLDERS,filterLoadedMail} from './mail-folders.mjs';
import {downloadAttachment} from './mail-attachments.mjs';
import {createMailFrame} from './mail-html-renderer.mjs';
// Separate opt-in read-only browser pilot. No live startup while LIVE_CONFIG is disabled.
import {LIVE_CONFIG} from './live-config.mjs';
import {createConnectOneClient} from './live-client.mjs?v=14';
import {createExistingShoSessionReader} from './sho-session-reader.mjs';
import {consumeOAuthMessage} from './oauth-handoff.mjs';
const main=document.getElementById('liveMain'), notice=document.getElementById('liveNotice');
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
const labels={outlook:'Outlook',gmail:'Gmail'};
const node=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,action)=>{const b=node('button',text,'co-tool');b.type='button';b.onclick=action;return b};
const errors={authentication_required:'A meglévő SHO-bejelentkezés szükséges.',unauthorized_profile:'Nincs profiljogosultság.',session_changed:'A munkamenet megváltozott.',reauthentication_required:'A fiók újrahitelesítése szükséges.',oauth_not_configured:'A szolgáltatói OAuth nincs konfigurálva.',provider_permission_denied:'A szolgáltató megtagadta a hozzáférést.',insufficient_granted_scopes:'Hiányzik a szükséges szolgáltatói jogosultság.',provider_rate_limited:'A szolgáltatói kéréskorlát elérve.',rate_limited:'Túl sok kérés.',access_denied:'Az engedélyezés megszakadt.',message_too_large:'A levél túl nagy ehhez a pilothoz.',message_text_unavailable:'Nem támogatott levéltartalom.',attachment_too_large:'A melléklet túllépi az 5 MiB-os pilotkorlátot.',unsupported_attachment:'Ez a melléklettípus még nem támogatott.',mail_write_disabled:'Az Outlook írási pilot még nincs engedélyezve.',mail_write_consent_required:'Új Microsoft-engedélyezés szükséges.',mail_identity_unavailable:'A küldő fiók nem azonosítható.',mail_sender_changed:'A küldő fiók megváltozott.',mail_reply_target_unavailable:'A válaszcímzett nem ellenőrizhető.',mail_reply_target_changed:'A válaszcímzett megváltozott.',mail_action_outcome_unknown:'Az eredmény bizonytalan. Ellenőrizd a szolgáltatónál; ne ismételd automatikusan.'};
const diagnosticCodes=new Set([...Object.keys(errors),'network_or_cors','non_json_response','request_failed','invalid_live_response','invalid_body','invalid_request','origin_denied','configuration_required','not_found','unsafe_authorization_url','request_aborted','invalid_callback']);
function diagnostic(error,operation){const code=diagnosticCodes.has(error?.message)?error.message:'unexpected_client_error';const status=Number.isInteger(error?.httpStatus)&&error.httpStatus>=100&&error.httpStatus<=599?error.httpStatus:'N/A';return 'CO-DIAG v14 | '+operation+' | HTTP '+status+' | '+code}
function report(error,operation){message(errors[error?.message]??'A kérés nem sikerült.');main.append(node('p',diagnostic(error,operation),'co-caption'))}
function decodePayload(token){try{const segment=token.split('.')[1];return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(segment.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}}
function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('setup_failed'));document.head.append(s)})}
function message(text){main.replaceChildren(node('p',text,'co-panel'))}
async function boot(){
 if(location.origin!=='https://zsoltandmonika-cloud.github.io'){message('A pilot csak a hivatalos SHO böngészőcímen működik.');return}
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 const p=profile();document.documentElement.dataset.owner=p??'z';document.getElementById('liveOwner').textContent=p==='m'?'Mónika':p==='z'?'Zsolt':'';
 if(LIVE_CONFIG.enabled!==true){notice.textContent='ÉLES KAPCSOLAT NINCS AKTIVÁLVA';message('A valós fiókcsatlakoztatás a jóváhagyott szerver és OAuth-regisztráció konfigurálása után érhető el. Ezen az oldalon nincs mintaadat vagy hálózati adatlekérés.');return}
 if(!p){message('Nyisd meg a SHO főoldalát, válaszd ki a saját profilodat, majd térj vissza.');return}
 // Existing SHO Family Guard auth configuration and pinned SDK, loaded only when enabled.
 await loadScript('../../healthhub/central-vault/config.js');
 await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js');
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||cfg.supabaseUrl!=='https://vhsrupphzcjkdrusonzh.supabase.co'||!cfg.publishableKey?.startsWith('sb_publishable_')||!window.supabase?.createClient)throw Error('setup_failed');
 const auth=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
 const getSession=createExistingShoSessionReader({client:auth,currentProfile:profile,decodePayload});
 const api=createConnectOneClient({...LIVE_CONFIG,getSession});
 const session=await getSession(p);if(!session){message('A SHO / Family Guard meglévő bejelentkezése szükséges. Jelentkezz be ott, majd töltsd újra ezt az oldalt.');return}
 let epoch=0,controller=null,popup=null,detach=null,rows=[];
 const clear=()=>{epoch++;controller?.abort();controller=null;detach?.();detach=null;try{popup?.close()}catch{}popup=null;rows=[];main.replaceChildren()};
 const stop=()=>{clear();message(errors.session_changed)};
 window.addEventListener('pagehide',clear);
 window.addEventListener('storage',e=>{if(!e.key||e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785')stop()});
 auth.auth.onAuthStateChange((event,next)=>{if(event==='SIGNED_OUT'||event==='USER_UPDATED'||(next&&decodePayload(next.access_token)?.session_id!==session.sessionId))stop()});
 async function run(operation,task){
  if(profile()!==p){stop();return}
  controller?.abort();controller=new AbortController();const generation=++epoch;
  try{const result=await task(controller.signal);if(generation===epoch&&profile()===p)return result}catch(e){if(generation===epoch){if(e?.message==='session_changed'){stop();return}report(e,operation);main.append(button('Vissza a fiókokhoz',refresh))}}
 }
 async function refresh(){
  rows=[];message('Fiókok betöltése…');const result=await run('connections',signal=>api.connections(p,{signal}));if(!result)return;rows=result;render();
 }
 async function connect(provider){
  if(popup)return;
  // Must be directly invoked by a user gesture. No embedded OAuth WebView.
  popup=window.open('about:blank','_blank','popup,width=520,height=720');
  if(!popup){message('A böngésző blokkolta a felugró ablakot.');main.append(button('Vissza',refresh));return}
  try{
   const begin=await run('begin',signal=>api.begin(p,provider,{signal}));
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
   const connected=await run('complete',signal=>api.complete(p,provider,{...result,signal}));
   if(connected)await refresh();
  }catch(e){if(profile()===p&&e?.message!=='session_changed'){report(e,'oauth-handoff');main.append(button('Vissza a fiókokhoz',refresh))}}
  finally{detach?.();detach=null;try{popup?.close()}catch{}popup=null}
 }
 const canWrite=c=>LIVE_CONFIG.mailWriteEnabled===true&&['outlook','gmail'].includes(c.provider)&&c.status==='active';
 async function compose(c,action='send',original=null){
  if(!canWrite(c)||profile()!==p){stop();return}
  message('Küldő fiók ellenőrzése…');
  const identity=await run('mail-identity',signal=>api.mailIdentity(p,c,{signal}));if(!identity)return;
  if(!identity.capabilities.send){message('A küldéshez új szolgáltatói engedélyezés szükséges.');main.append(button('Fiókokhoz',refresh));return}
  let targets=null;
  if(action==='reply'){targets=await run('reply-target',signal=>api.replyTargets(p,c,{messageId:original.id,folder:original.folder,signal}));if(!targets)return}
  const generation=epoch,back=()=>original?openMessage(c,original,original.folder):snapshot(c,'mail');
  const composer=createMailComposer({action,provider:c.provider,accountLabel:identity.address,original:original?{...original,replyTargets:targets}:null,onCancel:back,onSubmit:async mailAction=>{
   if(generation!==epoch||profile()!==p)throw Error('session_changed');
   return api.mailAction(p,c,{mailAction:{...mailAction,expectedSender:identity.address,...(targets?{expectedReplyTo:targets}:{})},signal:controller.signal});
  }});
  main.replaceChildren(composer);
 }
 async function openMessage(c,r,folder){
  message('Levél betöltése…');const d=await run('mail-detail',signal=>api.readMessage(p,c,{messageId:r.id,signal,folder}));if(!d)return;
  const person=x=>x?[x.name,x.address].filter(Boolean).join(' · '):'';
  const panel=node('article','','co-panel');panel.append(node('h2',d.title||'(Nincs tárgy)'),node('p','Feladó: '+(person(d.from)||'–')),node('p','Címzett: '+(d.to.map(person).join('; ')||'–')));
  if(d.cc.length)panel.append(node('p','Másolat: '+d.cc.map(person).join('; ')));
  panel.append(node('p',new Date(d.at).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'})+' · '+(d.unread?'Olvasatlan':'Olvasott'),'co-caption'));
  if(canWrite(c)){
   if(folder!=='drafts'){
    const original={...d,folder:c.provider==='gmail'?undefined:folder??'inbox'};
    panel.append(button('Válasz',()=>compose(c,'reply',original)),button('Továbbítás',()=>compose(c,'forward',original)));
   }
   panel.append(button(d.unread?'Megjelölés olvasottként':'Megjelölés olvasatlanként',async()=>{
    const identity=await run('mail-identity',signal=>api.mailIdentity(p,c,{signal}));if(!identity||!panel.isConnected)return;
    if(!identity.capabilities.markRead){panel.append(node('p','Az állapot módosításához '+(c.provider==='gmail'?'új Google-engedélyezés':'új Microsoft-engedélyezés')+' szükséges.','co-caption'));return}
    if(!window.confirm(identity.address+' – módosítod a levél olvasottsági állapotát?'))return;
    const result=await run('mark-read',signal=>api.mailAction(p,c,{mailAction:{action:'mark-read',confirmed:true,expectedSender:identity.address,messageId:r.id,...(c.provider==='gmail'?{}:{folder:folder??'inbox'}),isRead:d.unread},signal}));if(result)await openMessage(c,r,folder);
   }));
  }
  if(d.hasAttachments){
   const area=node('section','','co-panel');
   area.append(button('Mellékletek megjelenítése',async()=>{
    const result=await run('attachment-list',signal=>api.attachments(p,c,{messageId:r.id,signal,folder}));if(!result||!area.isConnected)return;
    area.replaceChildren(node('h3','Mellékletek'));
    for(const a of result.rows){
     const item=node('div','','co-item');item.append(node('span',a.name+' · '+Math.ceil(a.size/1024)+' KB'));
     if(a.downloadable)item.append(button('Letöltés',async()=>{
      const file=await run('attachment-file',signal=>api.attachments(p,c,{messageId:r.id,attachmentId:a.id,signal,folder}));if(file&&area.isConnected&&profile()===p)downloadAttachment(file);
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
  main.replaceChildren(button('‹ '+(MAIL_FOLDERS[folder]??'Beérkezett'),()=>snapshot(c,'mail',folder)),panel);
 }
 async function snapshot(c,kind,folder=c.provider==='gmail'?undefined:'inbox',maxPages=2,query='',unreadOnly=false){
  if(kind!=='mail')folder=undefined;
  message('Adatok betöltése…');const start=new Date(),end=new Date(start.getTime()+30*86400000);
  const result=await run('snapshot-'+kind,signal=>api.snapshot(p,c,{kind,folder,window:kind==='calendar'?{start:start.toISOString(),end:end.toISOString()}:undefined,maxPages,signal}));if(!result)return;
  main.replaceChildren(button('‹ Fiókok',refresh),node('h2',labels[c.provider]+' · '+(kind==='mail'?(MAIL_FOLDERS[folder]??'Beérkezett'):'Következő 30 nap')));
  main.append(node('p',result.complete?'Olvasási pillanatkép.':'Részleges pillanatkép; nem minden elem érhető el.','co-caption'));
  if(kind==='calendar')main.append(node('p','Az egész napos és másodlagos naptáresemények még nem támogatottak.','co-caption'));
  const list=node('div','','co-list');
  const draw=()=>{list.replaceChildren();const visible=kind==='mail'?filterLoadedMail(result.rows,query,unreadOnly):result.rows;for(const r of visible){const box=node('div','','co-item'),txt=node('div','','co-text');txt.append(node('strong',r.title||'(Nincs cím)'),node('span',new Date(kind==='mail'?r.at:r.start).toLocaleString('hu-HU',{timeZone:'Europe/Budapest'}),'co-secondary'));box.append(txt);if(kind==='mail')box.append(button('Megnyitás',()=>openMessage(c,r,folder)));list.append(box)}if(!visible.length)list.append(node('p','Nincs megjeleníthető elem.','co-empty'));};
  if(kind==='mail'){
   const tools=node('div','','co-toolbar');
   if(canWrite(c))tools.append(button('+ Új levél',()=>compose(c)));
   if(c.provider!=='gmail'){const sel=node('select','','co-tool');sel.setAttribute('aria-label','Mappa');for(const [id,title] of Object.entries(MAIL_FOLDERS)){const opt=node('option',title);opt.value=id;sel.append(opt)}sel.value=folder??'inbox';sel.onchange=()=>snapshot(c,'mail',sel.value);tools.append(sel)}
   const search=node('input','','co-search');search.type='search';search.placeholder='Keresés a betöltött tárgyakban';search.setAttribute('aria-label','Keresés a betöltött tárgyakban');search.value=query;search.oninput=()=>{query=search.value;draw()};
   const label=node('label',' Csak olvasatlan','co-caption'),check=node('input');check.type='checkbox';check.checked=unreadOnly;check.onchange=()=>{unreadOnly=check.checked;draw()};label.prepend(check);tools.append(search,label);main.append(tools,node('p',result.rows.length+' betöltött levél · keresés a betöltött elemekben','co-caption'));
  }
  draw();main.append(list);
  if(kind==='mail'&&maxPages<10&&result.warnings.some(w=>w.code==='page_limit'))main.append(button('További levelek betöltése',()=>snapshot(c,kind,folder,Math.min(10,maxPages+2),query,unreadOnly)));
 }
 function render(){
  main.replaceChildren(node('h2','Csatlakoztatott fiókok'),node('p','Outlook: küldés, válasz, továbbítás és olvasottság. Gmail: olvasás és új levél küldése.','co-caption'));
  const bar=node('div','','co-toolbar');for(const [provider,label] of Object.entries(labels))bar.append(button('+ '+label,()=>connect(provider)));main.append(bar);
  for(const [i,c] of rows.filter(c=>Object.hasOwn(labels,c.provider)).entries()){const box=node('div','','co-panel');box.append(node('strong',labels[c.provider]+' · '+(i+1)),node('p',c.status==='active'?'Aktív':'Újrahitelesítés szükséges','co-caption'));if(c.status==='active')box.append(button('Mail',()=>snapshot(c,'mail')),button('Calendar',()=>snapshot(c,'calendar')));else box.append(button('Újrahitelesítés',()=>connect(c.provider)));main.append(box)}
  if(!rows.length)main.append(node('p','Még nincs csatlakoztatott fiók.','co-empty'));
 }
 await refresh();
}
boot().catch(()=>message('A Connect One éles konfigurációja vagy a SHO-munkamenet nem elérhető.'));
