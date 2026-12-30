(function(){
'use strict';
/* HealthHub private preferences transport. No patient data, credentials or tokens in GitHub.
   The remote sync is DISABLED until Supabase is configured, authenticated and
   the user EXPLICITLY chooses each profile's first cloud upload/download. */
var CFG=window.HH_CENTRAL_VAULT||{},STORE='hh-daily-health-factors-317',
 SKEY='hh-supabase-health-session-v1',REM='hh-health-vault-trusted-device-v332',SLUG=CFG.householdSlug||'zsolt-monika';
var states={m:{mode:'local',revision:0,snapshot:null,remote:null},z:{mode:'local',revision:0,snapshot:null,remote:null}};
var session=null,busy=false,lastError='',saving=null,profiles=null,household=null,container=null,autoAttempted=false,accessRefresh=null,refreshInFlight=null;
function el(id){return document.getElementById(id)}
function escapeHtml(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\u0027':'&#39;'}[c]})}
function active(){return CFG.enabled===true&&/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(String(CFG.supabaseUrl||''))&&typeof CFG.publishableKey==='string'&&CFG.publishableKey.length>12}
function url(path){return CFG.supabaseUrl.replace(/\/$/,'')+path}
function persistentOptIn(){try{return localStorage.getItem(REM)==='yes'}catch(e){return false}}
function sRead(){
 var temporary=null,remembered=null;
 try{temporary=JSON.parse(sessionStorage.getItem(SKEY)||'null')}catch(e){}
 try{if(persistentOptIn())remembered=JSON.parse(localStorage.getItem(SKEY)||'null')}catch(e){}
 if(!persistentOptIn())return temporary;
 if(remembered&&remembered.access_token&&remembered.refresh_token&&
  (!temporary||Number(remembered.expires_at)>=Number(temporary.expires_at)))return remembered;
 return temporary||remembered;
}
function sSave(v,remember){
 session=v;
 if(remember===false)try{localStorage.removeItem(REM);localStorage.removeItem(SKEY)}catch(e){}
 if(remember===true)try{localStorage.setItem(REM,'yes')}catch(e){}
 try{if(v)sessionStorage.setItem(SKEY,JSON.stringify(v));else sessionStorage.removeItem(SKEY)}catch(e){}
 try{
  if(!v){localStorage.removeItem(SKEY);localStorage.removeItem(REM)}
  else if(persistentOptIn())localStorage.setItem(SKEY,JSON.stringify(v));
 }catch(e){}
}
function local(){
 try{var d=JSON.parse(localStorage.getItem(STORE)||'null');if(d&&d.schema==='healthhub.daily-health-factors/1')return d}catch(e){}
 return {schema:'healthhub.daily-health-factors/1',m:{items:{},custom:[],aiOptIn:false},z:{items:{},custom:[],aiOptIn:false}};
}
function profile(d,key){return d[key]&&typeof d[key]==='object'?d[key]:{items:{},custom:[],aiOptIn:false}}
function canonical(v){return JSON.stringify(v,function(key,value){if(value&&typeof value==='object'&&!Array.isArray(value)){var sorted={};Object.keys(value).sort().forEach(function(k){sorted[k]=value[k]});return sorted}return value})}
function same(a,b){return canonical(a)===canonical(b)}
function validPayload(x){return x&&typeof x==='object'&&!Array.isArray(x)&&x.items&&typeof x.items==='object'&&!Array.isArray(x.items)&&Array.isArray(x.custom)&&typeof x.aiOptIn==='boolean'}
function call(path,opts){
 opts=opts||{};
 var headers={'apikey':CFG.publishableKey,'Content-Type':'application/json'};
 if(session&&session.access_token&&!path.startsWith('/auth/v1/'))headers.Authorization='Bearer '+session.access_token;
 if(opts.prefer)headers.Prefer=opts.prefer;
 return fetch(url(path),{method:opts.method||'GET',headers:headers,body:opts.data===undefined?undefined:JSON.stringify(opts.data),cache:'no-store'})
  .then(async function(r){
   var body=await r.text(),d;
   try{d=body?JSON.parse(body):null}catch(e){d=null}
   if(!r.ok){var x=new Error('Központi kapcsolat HTTP '+r.status);x.httpStatus=r.status;throw x}
   return d;
  });
}
function adoptRotatedToken(){
 if(!persistentOptIn()||!session)return false;
 try{
  var newer=JSON.parse(localStorage.getItem(SKEY)||'null');
  if(newer&&newer.refresh_token&&newer.access_token&&
   newer.refresh_token!==session.refresh_token&&
   Number(newer.expires_at)>Date.now()/1000+30){
   session=newer;try{sessionStorage.setItem(SKEY,JSON.stringify(newer))}catch(e){}
   return true;
  }
 }catch(e){}
 return false;
}
async function renewToken(force,oldToken){
 if(!session)throw new Error('Health Vault: jelentkezz be.');
 adoptRotatedToken();
 if(force&&oldToken&&session.access_token!==oldToken)return;
 if(!force&&Date.now()<(session.expires_at||0)*1000-75000)return;
 if(!session.refresh_token)throw new Error('A Vault munkamenetének megújításához új belépés szükséges.');
 var usedRefresh=session.refresh_token;
 try{
  var v=await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',data:{refresh_token:usedRefresh}});
  if(!v||!v.access_token||!v.refresh_token)throw new Error('Nem érkezett érvényes megújított Vault-munkamenet.');
  if(!session||session.refresh_token!==usedRefresh)return;
  sSave({access_token:v.access_token,refresh_token:v.refresh_token,
   expires_at:Math.floor(Date.now()/1000)+Number(v.expires_in||3600)});
 }catch(e){
  // Offline/temporary errors retain the local login. A second tab may have rotated the token.
  if(adoptRotatedToken())return;
  if(e&&[400,401].includes(e.httpStatus)&&session&&session.refresh_token===usedRefresh){
   sSave(null);profiles=null;window.dispatchEvent(new Event('healthhub:central-auth-changed'));
   throw new Error('A Vault hozzáférése érvénytelen. Egyszeri új belépés szükséges.');
  }
  throw e;
 }
}
async function ensureToken(force,oldToken){
 if(!session)throw new Error('Health Vault: jelentkezz be.');
 if(!force&&Date.now()<(session.expires_at||0)*1000-75000)return;
 if(refreshInFlight){
  await refreshInFlight;
  if(!force||!oldToken||!session||session.access_token!==oldToken)return;
  // A concurrent non-forced check did not refresh a server-rejected token.
 }
 var fn=function(){
  if(typeof navigator!=='undefined'&&navigator.locks&&navigator.locks.request)
   return navigator.locks.request('hh-private-vault-token-refresh',function(){return renewToken(force,oldToken)});
  return renewToken(force,oldToken);
 };
 refreshInFlight=Promise.resolve().then(fn).finally(function(){refreshInFlight=null});
 return refreshInFlight;
}
async function authorizedCall(path,opts){
 await ensureToken();
 var prev=session.access_token;
 try{return await call(path,opts)}catch(e){
  if(e.httpStatus!==401)throw e;
  await ensureToken(true,prev);
  return call(path,opts);
 }
}
async function login(email,password,remember){
 if(!active())return;
 busy=true;lastError='';draw();
 try{
  var v=await call('/auth/v1/token?grant_type=password',{method:'POST',data:{email:email,password:password}});
  if(!v||!v.access_token||!v.refresh_token)throw new Error('A bejelentkezés nem sikerült.');
  sSave({access_token:v.access_token,refresh_token:v.refresh_token,expires_at:Math.floor(Date.now()/1000)+Number(v.expires_in||3600)},remember===true);
  autoAttempted=true;
  await fetchCloud();
 }catch(e){lastError=e.httpStatus===400||e.httpStatus===401?'Sikertelen bejelentkezés. Ellenőrizd az e-mailt és a jelszót.':(e.message||'Központi hiba.');if(e.httpStatus===401)sSave(null)}
 finally{busy=false;draw();renderLoginOverlay();window.dispatchEvent(new Event('healthhub:central-auth-changed'))}
}
function logout(){
 sSave(null);profiles=null;household=null;lastError='';autoAttempted=false;
 ['m','z'].forEach(function(k){states[k]={mode:'local',revision:0,snapshot:null,remote:null}});
 draw();renderLoginOverlay();window.dispatchEvent(new Event('healthhub:central-auth-changed'));
}
async function fetchCloud(){
 await ensureToken();
 // Use the existing, RLS-protected HealthHub-Core schema.
 var pp=await authorizedCall('/rest/v1/hh_profiles?select=profile_key');
 if(!Array.isArray(pp))throw new Error('Nem érhetők el a családi profilok.');
 profiles={};
 pp.forEach(function(p){if(p.profile_key==='monika')profiles.m='monika';if(p.profile_key==='zsolt')profiles.z='zsolt'});
 if(!profiles.m&&!profiles.z)throw new Error('Ehhez a fiókhoz nincs engedélyezett HealthHub-profil.');
 household=SLUG;
 var items=await authorizedCall('/rest/v1/hh_daily_health_settings?select=profile_key,settings,revision,updated_at&profile_key=in.(monika,zsolt)');
 if(!Array.isArray(items))throw new Error('A napi egészségbeállítási tábla nem érhető el.');
 var loc=local();
 ['m','z'].forEach(function(k){
  var row=items.find(function(x){return x.profile_key===profiles[k]});
  var localCopy=profile(loc,k);
  var remote=row&&row.settings&&validPayload(row.settings)?row.settings:null;
  states[k].remote=remote;
  states[k].revision=row?Number(row.revision)||0:0;
  states[k].snapshot=remote?canonical(remote):null;
  states[k].mode=!profiles[k]?'forbidden':remote&&same(localCopy,remote)?'synced':remote?'choice':'first';
 });
}
async function upload(k){
 if(!profiles||!session||busy)return;
 var state=states[k],payload=profile(local(),k);if(!profiles[k])return;
 if(!validPayload(payload)){lastError='A helyi beállítás nem értelmezhető, nincs feltöltés.';draw();return}
 busy=true;lastError='';draw();
 try{
  await ensureToken();
  var r=await authorizedCall('/rest/v1/rpc/healthhub_daily_health_save',{method:'POST',data:{
   p_household_slug:SLUG,
   p_profile_key:k==='m'?'monika':'zsolt',
   p_settings:payload,
   p_expected_revision:state.revision
  }});
  if(!r||!r.ok){
   state.mode='choice';lastError='Másik eszköz időközben módosított: válaszd ki az adatforrást.';
   await fetchCloud();return;
  }
  state.revision=Number(r.revision)||state.revision+1;
  state.snapshot=canonical(payload);state.remote=payload;state.mode='synced';
 }catch(e){lastError=e.message||'Szinkronhiba';state.mode=state.mode==='synced'?'pending':state.mode}
 finally{busy=false;draw()}
}
function download(k){
 var state=states[k];
 if(!profiles||!profiles[k]||!state.remote||!validPayload(state.remote))return;
 var d=local();d[k]=state.remote;
 try{localStorage.setItem(STORE,JSON.stringify(d))}
 catch(e){lastError='Nem sikerült elmenteni a letöltött adatokat.';draw();return}
 state.mode='synced';state.snapshot=canonical(state.remote);lastError='';
 if(window.HH_DAILY_HEALTH_SETTINGS_V317&&window.HH_DAILY_HEALTH_SETTINGS_V317.refresh)window.HH_DAILY_HEALTH_SETTINGS_V317.refresh();
 if(window.HH_DAILY_HEALTH_V312&&window.HH_DAILY_HEALTH_V312.render)window.HH_DAILY_HEALTH_V312.render();
 draw();
}
function localChanged(){
 if(!active()||!session||!profiles)return;
 clearTimeout(saving);
 saving=setTimeout(async function(){
  var data=local();
  for(var k of ['m','z']){
   var st=states[k];
   if(st.mode==='synced'&&st.snapshot!==canonical(profile(data,k)))await upload(k);
  }
 },900);
}
function profilePanel(k){
 var name=k==='m'?'Mónika':'Zsolt',s=states[k];
 var head='<div class="hhcs-profile"><b>'+escapeHtml(name)+'</b> ';
 if(s.mode==='synced')return head+'<span>✅ Központi mentés aktív</span></div>';
 if(s.mode==='forbidden')return head+'<span>🔒 Ehhez a fiókhoz nincs profil-hozzáférés.</span></div>';
 if(s.mode==='first')return head+'<span>☁️ Még nincs központi mentés</span><button type="button" data-hh-sync-action="upload" data-hh-sync-profile="'+k+'">⬆️ Első feltöltés</button></div>';
 if(s.mode==='choice')return head+'<span>⚠️ Helyi és központi adatok eltérnek</span><div class="hhcs-actions"><button type="button" data-hh-sync-action="upload" data-hh-sync-profile="'+k+'">⬆️ Helyi megtartása</button><button type="button" data-hh-sync-action="download" data-hh-sync-profile="'+k+'">⬇️ Központi betöltése</button></div></div>';
 if(s.mode==='pending')return head+'<span>⚠️ Mentés nem sikerült</span><button type="button" data-hh-sync-action="upload" data-hh-sync-profile="'+k+'">🔄 Újrapróbálás</button></div>';
 return head+'<span>💾 Csak helyben tárolva</span></div>';
}
function draw(){
 var h=container;if(!h||!h.isConnected)return;
 if(!active()){
  h.innerHTML='<div class="hhcs-panel"><b>🔒 Központi szinkron</b><p>A biztonságos központi kapcsolat előkészítve, de még nincs aktiválva. A pipák továbbra is kizárólag ezen a készüléken tárolódnak.</p></div>';
  return;
 }
 var header='<div class="hhcs-panel"><b>🔐 Központi Health Vault</b>';
 if(!session){
  h.innerHTML=header+'<p>Az első szinkron előtt jelentkezz be az előzetesen létrehozott családi fiókkal.</p>'+
   '<form id="hhcs-login-form"><input type="email" name="email" required autocomplete="username" placeholder="E-mail cím" aria-label="E-mail cím">'+
   '<input type="password" name="password" required autocomplete="current-password" placeholder="Jelszó" aria-label="Jelszó">'+
   '<label class="hhcs-trusted"><input type="checkbox" name="remember" checked> Emlékezzen rám ezen a saját, megbízható eszközön</label>'+
   '<button type="submit" '+(busy?'disabled':'')+'>🔐 Bejelentkezés</button></form>'+
   (lastError?'<p class="hhcs-error" role="alert">'+escapeHtml(lastError)+'</p>':'')+'</div>';
  var form=el('hhcs-login-form');
  if(form)form.addEventListener('submit',function(e){
   e.preventDefault();var email=form.elements.email.value,password=form.elements.password.value;
   form.elements.password.value='';
   if(email&&password)login(email,password,!!form.elements.remember.checked);
  });
  return;
 }
 h.innerHTML=header+'<p>A két profil külön mentődik. Az első feltöltést vagy a különböző verziók összehangolását te hagyod jóvá.</p>'+
  profilePanel('m')+profilePanel('z')+
  '<div class="hhcs-actions"><button type="button" data-hh-sync-action="refresh">🔄 Állapot ellenőrzése</button>'+
   (!persistentOptIn()?'<button type="button" data-hh-sync-action="remember">🔐 Eszköz megjegyzése</button>':'<span>✅ Eszköz megjegyezve</span>')+
   '<button type="button" data-hh-sync-action="logout">Kilépés</button></div>'+
  (busy?'<p>Kapcsolódás és mentés…</p>':'')+
  (lastError?'<p class="hhcs-error" role="alert">'+escapeHtml(lastError)+'</p>':'')+'</div>';
 h.querySelectorAll('button[data-hh-sync-action]').forEach(function(b){b.disabled=busy});
}
function mount(host){
 container=host;if(!host)return;
 if(!el('hhcs-panel-style')){
  var css=document.createElement('style');css.id='hhcs-panel-style';css.textContent=
  '.hhcs-panel{border:1px solid #cfdee9;background:#f7fbfe;border-radius:12px;padding:11px;margin-top:10px;min-width:0;max-width:100%;box-sizing:border-box;font-size:11px}'+
  '.hhcs-panel p{font-size:10px;line-height:1.4;margin:6px 0;color:#527086}'+
  '.hhcs-panel form{display:grid;gap:7px;margin-top:8px}'+
  '.hhcs-trusted{display:flex;gap:9px;align-items:center;line-height:1.45;font-size:11px}.hhcs-trusted input{width:17px;height:17px;flex:none}'+
  '.hhcs-panel input{width:100%;min-width:0;box-sizing:border-box;padding:10px;border:1px solid #c5d6df;border-radius:9px}'+
  '.hhcs-panel button{border:1px solid #c2dae6;background:#e6f3fc;border-radius:9px;color:#174765;padding:9px;max-width:100%;font-size:11px;font-weight:800}'+
  '.hhcs-profile{display:grid;grid-template-columns:minmax(0,1fr);gap:5px;border-top:1px solid #dfeef0;padding:9px 0}'+
  '.hhcs-profile span{font-size:10px;color:#526f80}'+
  '.hhcs-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:7px}'+
  '.hhcs-error{color:#ab2640!important;font-weight:800}';
  document.head.appendChild(css);
 }
 if(!host.dataset.hhcsBound){
  host.dataset.hhcsBound='yes';
  host.addEventListener('click',function(e){
   var b=e.target.closest('button[data-hh-sync-action]');if(!b)return;
   var a=b.dataset.hhSyncAction,k=b.dataset.hhSyncProfile;
   if(a==='upload')upload(k);
   if(a==='download')download(k);
   if(a==='logout')logout();
   if(a==='remember'&&session){sSave(session,true);lastError='';draw();renderLoginOverlay();}
   if(a==='refresh'){busy=true;lastError='';fetchCloud().catch(function(err){lastError=err.message||'Nincs kapcsolat'}).finally(function(){busy=false;draw()})}
  });
 }
 draw();
 if(session&&!profiles&&!busy&&!autoAttempted){
  autoAttempted=true;void refreshProfileAccess();
 }
}

function refreshProfileAccess(){
 if(!active()||!session)return Promise.resolve(false);
 if(accessRefresh)return accessRefresh;
 lastError='';
 accessRefresh=fetchCloud().then(function(){lastError='';return true}).catch(function(err){
  if(!session)profiles=null;
  lastError='A profiljogosultságok nem tölthetők be. Ellenőrizd a kapcsolatot, majd próbáld újra. ('+
   (err&&err.httpStatus?'HTTP '+err.httpStatus:'kapcsolati hiba')+')';
  return false;
 }).finally(function(){
  accessRefresh=null;
  draw();
  renderLoginOverlay();
  window.dispatchEvent(new Event('healthhub:central-auth-changed'));
 });
 renderLoginOverlay();
 return accessRefresh;
}
function renderLoginOverlay(){
 var overlay=el('hhCentralAuthOverlayV332');if(!overlay)return;
 var content=el('hhCentralAuthContentV332');if(!content)return;
 var permitted=profiles?['m','z'].filter(function(k){return!!profiles[k]}).map(function(k){return k==='m'?'Mónika':'Zsolt'}):[];
 if(session){
  content.innerHTML='<p>✅ A központi Health Vault munkamenete aktív.</p>'+
   '<p>Hozzáférhető profilok: '+escapeHtml(permitted.join(', ')||(accessRefresh?'ellenőrzés folyamatban…':'még nincs ellenőrizve'))+'</p>'+
   '<p>Az Ask Léna és a Daily Health ugyanazt a munkamenetet használja. A Dropbox külön szolgáltatás.</p>'+
   '<div class="hhca-actions"><button data-auth-v332="refresh" type="button" '+(accessRefresh?'disabled':'')+'>↻ Jogosultságok frissítése</button>'+
    (!persistentOptIn()?'<button data-auth-v332="remember" type="button">🔐 Eszköz megjegyzése</button>':'<span>✅ Eszköz megjegyezve</span>')+
    '<button data-auth-v332="close" type="button">Bezárás</button><button data-auth-v332="logout" type="button">Kijelentkezés</button></div>'+
    (lastError?'<p class="hhca-error" role="alert">'+escapeHtml(lastError)+'</p>':'');
 }else{
  content.innerHTML='<p>Egyszeri központi belépés ezen a készüléken, az Ask Léna és a Daily Health számára.</p>'+
   '<form id="hhcaLoginV332"><label>E-mail<input type="email" name="email" autocomplete="username" required></label>'+
   '<label>Jelszó<input type="password" name="password" autocomplete="current-password" required></label>'+
   '<label class="hhca-check"><input type="checkbox" name="remember" checked> Maradjak bejelentkezve ezen a saját, megbízható készüléken</label>'+
   '<small>A tartós belépés a készülék böngészőjében tárolja a munkamenethez szükséges hitelesítő tokent. Közös vagy nyilvános eszközön ne jelöld be.</small>'+
   '<div class="hhca-actions"><button type="submit" '+(busy?'disabled':'')+'>🔐 Belépés</button><button data-auth-v332="close" type="button">Mégse</button></div></form>'+
   (lastError?'<p class="hhca-error">'+escapeHtml(lastError)+'</p>':'');
  var form=el('hhcaLoginV332');
  if(form)form.addEventListener('submit',function(e){
   e.preventDefault();var email=form.elements.email.value,password=form.elements.password.value,remember=!!form.elements.remember.checked;
   form.elements.password.value='';login(email,password,remember);
  });
 }
}
function openLogin(){
 if(!active()){window.alert('A központi Health Vault konfigurációja hiányzik.');return}
 var overlay=el('hhCentralAuthOverlayV332');
 if(!overlay){
  var css=document.createElement('style');css.id='hhCentralAuthStyleV332';css.textContent=
   '#hhCentralAuthOverlayV332{position:fixed;inset:0;background:#091e30ad;z-index:2147483640;display:grid;place-items:center;padding:16px;box-sizing:border-box}'+
   '#hhCentralAuthOverlayV332 .hhca-box{width:min(430px,100%);max-height:90vh;overflow:auto;border-radius:20px;background:#fff;color:#174b65;padding:20px;box-shadow:0 20px 65px #0005;box-sizing:border-box;font:13px/1.6 system-ui,sans-serif}'+
   '#hhCentralAuthOverlayV332 h2{font-size:19px;margin:0 0 9px}'+
   '#hhCentralAuthOverlayV332 form{display:grid;gap:12px}'+
   '#hhCentralAuthOverlayV332 form>label:not(.hhca-check){display:grid;gap:4px;font-weight:650}'+
   '#hhCentralAuthOverlayV332 input:not([type=checkbox]){box-sizing:border-box;width:100%;min-height:44px;padding:10px;border:1px solid #bed5dd;border-radius:10px;font-size:16px}'+
   '#hhCentralAuthOverlayV332 .hhca-check{display:flex;gap:9px;align-items:center}'+
   '#hhCentralAuthOverlayV332 .hhca-check input{width:20px;height:20px;flex:none}'+
   '#hhCentralAuthOverlayV332 small{color:#648092}'+
   '#hhCentralAuthOverlayV332 .hhca-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:7px}'+
   '#hhCentralAuthOverlayV332 button{border:1px solid #bfd9e3;background:#e8f5fa;color:#17536f;border-radius:10px;padding:11px;font-size:13px;font-weight:750}'+
   '#hhCentralAuthOverlayV332 button[type=submit]{background:#087b81;color:white}'+
   '#hhCentralAuthOverlayV332 .hhca-error{color:#a53c34}';
  document.head.appendChild(css);
  overlay=document.createElement('div');overlay.id='hhCentralAuthOverlayV332';
  overlay.innerHTML='<section role="dialog" aria-modal="true" aria-label="Központi Health Vault bejelentkezés" class="hhca-box">'+
   '<h2>🔐 Központi Health Vault</h2><div id="hhCentralAuthContentV332"></div></section>';
  overlay.addEventListener('click',function(e){
   var b=e.target.closest('[data-auth-v332]');
   if(b&&b.dataset.authV332==='close')overlay.remove();
    if(b&&b.dataset.authV332==='refresh')refreshProfileAccess();
    if(b&&b.dataset.authV332==='remember'&&session){sSave(session,true);renderLoginOverlay();draw();}
   if(b&&b.dataset.authV332==='logout')logout();
  });
  document.body.appendChild(overlay);
 }
 renderLoginOverlay();
 if(session&&!profiles)refreshProfileAccess();
 var input=overlay.querySelector('input[name=email]');
 if(input)input.focus();
}

// Restore the trusted session and per-profile permissions on every load.
sSave(active()?sRead():null);
function resumeVault(){
 if(!active()||!session)return;
 if(!profiles){autoAttempted=true;void refreshProfileAccess();return}
 void ensureToken().catch(function(){
  lastError='A Vault megújítása átmenetileg sikertelen; a munkamenet megmaradt.';
  draw();
 });
}
document.addEventListener('visibilitychange',function(){
 if(document.visibilityState==='visible')resumeVault();
});
window.addEventListener('online',resumeVault);
window.addEventListener('pageshow',resumeVault);
window.addEventListener('storage',function(e){
 if(e.key!==SKEY&&e.key!==REM)return;
 // A trusted-device logout in another browser tab revokes this tab as well.
 if((e.key===REM&&e.oldValue==='yes'&&e.newValue!== 'yes')||
    (e.key===SKEY&&e.oldValue&&e.newValue===null)){
  sSave(null);profiles=null;draw();
  window.dispatchEvent(new Event('healthhub:central-auth-changed'));
  return;
 }
 if(!persistentOptIn())return;
 var copy=sRead();
 if(!copy){
  sSave(null);profiles=null;draw();
  window.dispatchEvent(new Event('healthhub:central-auth-changed'));
  return;
 }
 if(!session||copy.refresh_token!==session.refresh_token){
  session=copy;
  try{sessionStorage.setItem(SKEY,JSON.stringify(copy))}catch(err){}
  if(!profiles)resumeVault();
 }
});
setTimeout(resumeVault,0);
// Shared voice/ledger adapter: reuse the existing in-memory Vault session and
// renewal lock. Verify identity and profile ACL only; never read medical records.
function voiceProfile(){return localStorage.getItem('hh-profile')==='m'?'m':'z'}
function voiceAuthorized(){
 try{return active()&&url('')==='https://vhsrupphzcjkdrusonzh.supabase.co'&&!!session&&!!profiles?.[voiceProfile()]}catch(_){return false}
}
async function voiceVerify(token){
 var p=voiceProfile();
 var sameSession=()=>voiceAuthorized()&&voiceProfile()===p&&session?.access_token===token&&sRead()?.access_token===token;
 if(!sameSession())throw Error('voice_auth_changed');
 const headers={apikey:CFG.publishableKey,Authorization:'Bearer '+token};
 const r=await fetch(url('/auth/v1/user'),{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok||!sameSession())throw Error('voice_auth_changed');
 const u=await r.json();if(!u?.id||!sameSession())throw Error('voice_auth_changed');
 const acl=await fetch(url('/rest/v1/hh_profiles?select=profile_key'),{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!acl.ok||!sameSession())throw Error('voice_profile_denied');
 const allowed=await acl.json();
 if(!Array.isArray(allowed)||!allowed.some(x=>x.profile_key===(p==='m'?'monika':'zsolt'))||!sameSession())throw Error('voice_profile_denied');
 return {id:u.id};
}
const voiceClient=Object.freeze({auth:Object.freeze({
 async getSession(){
  try{
   if(!voiceAuthorized())return {data:{session:null}};
   await ensureToken();const token=session?.access_token;if(!token)return {data:{session:null}};
   const user=await voiceVerify(token);
   return {data:{session:{access_token:token,user}}};
  }catch(_){return {data:{session:null}}}
 },
 async getUser(token){
  try{return {data:{user:await voiceVerify(token)},error:null}}
  catch(_){return {data:{user:null},error:Error('voice_auth_changed')}}
 },
 onAuthStateChange(callback){
  let enabled=true,revision=0;
  const changed=()=>{const seq=++revision;callback('SIGNED_OUT',null);
   void voiceClient.auth.getSession().then(result=>{
    if(enabled&&seq===revision&&result.data.session)callback('SIGNED_IN',result.data.session);
   });
  };
  const storage=e=>{if(!e.key||e.key===SKEY||e.key===REM||e.key==='hh-profile')changed()};
  window.addEventListener('healthhub:central-auth-changed',changed);
  window.addEventListener('healthhub:profile-changed',changed);
  window.addEventListener('storage',storage);
  return {data:{subscription:{unsubscribe(){enabled=false;revision++;window.removeEventListener('healthhub:central-auth-changed',changed);window.removeEventListener('healthhub:profile-changed',changed);window.removeEventListener('storage',storage)}}}};
 }
})});
window.HH_DAILY_HEALTH_SYNC_V319={getVoiceClient:()=>voiceClient,hasVoiceSession:voiceAuthorized,mount:mount,openLogin:openLogin,onLocalChange:localChanged,getStatus:function(){return {configured:active(),authenticated:!!session,m:states.m.mode,z:states.z.mode,authorizedProfiles:profiles?Object.keys(profiles).filter(function(k){return!!profiles[k]}).map(function(k){return k==='m'?'monika':'zsolt'}):null}},probe:async function(){return fetch(url('/functions/v1/smooth-endpoint'),{method:'OPTIONS',cache:'no-store',mode:'cors'})},request:async function(path,opts){if(!active()||!session)throw new Error('Előbb jelentkezz be a Központi Health Vaultba.');return authorizedCall(path,opts||{})},
binary:async function(path,method,blob,mime){
 if(!active()||!session)throw new Error('Előbb jelentkezz be a Központi Health Vaultba.');
 if(!/^\/storage\/v1\/object\/hh-kb-visuals\/(?:monika|zsolt)\/[a-f0-9-]{36}\/[A-Za-z0-9._-]+$/.test(path))
  throw new Error('Nem engedélyezett tudástár-képútvonal.');
 var verb=method==='GET'?'GET':method==='POST'?'POST':null;
 if(!verb)throw new Error('Nem engedélyezett fájlművelet.');
 await ensureToken();
 async function send(){
  var headers={apikey:CFG.publishableKey,Authorization:'Bearer '+session.access_token};
  if(verb==='POST')headers['Content-Type']=mime||'image/png';
  return fetch(url(path),{method:verb,headers:headers,body:verb==='POST'?blob:undefined,cache:'no-store'});
 }
 var oldToken=session.access_token,resp=await send();
 if(resp.status===401){await ensureToken(true,oldToken);resp=await send()}
 if(!resp.ok){var e=new Error('Privát képátvitel HTTP '+resp.status);e.httpStatus=resp.status;throw e}
 return verb==='GET'?resp.blob():resp.json();
},stream:async function(path,data,signal){
 if(!active()||!session)throw new Error('Előbb jelentkezz be a Központi Health Vaultba.');
 await ensureToken();
 async function send(){return fetch(url(path),{method:'POST',headers:{
  apikey:CFG.publishableKey,'Content-Type':'application/json',
  Authorization:'Bearer '+session.access_token
 },body:JSON.stringify(data),cache:'no-store',signal:signal})}
 var oldToken=session.access_token,resp=await send();
 if(resp.status===401){await ensureToken(true,oldToken);resp=await send()}
 return resp;
}};
})();
