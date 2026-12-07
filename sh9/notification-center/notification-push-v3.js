/* SHO Web Push v3 pilot · opt-in, authenticated, browser-mediated permission.
 * The Family Guard session is reused; no user JWT, endpoints or keys are logged.
 */
(function(w,d){
'use strict';
if(w.SHO_WEBPUSH_V3)return;
const $=id=>d.getElementById(id);
const SW='/berlet-app/sh9/sw.js',SCOPE='/berlet-app/sh9/';
const SESSION_KEY='hh-guardian-family-auth-v785';
const PROJECT_JS='/berlet-app/healthhub/central-vault/config.js?v=785';
const SUPABASE_JS='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js';
let client=null,publicKey='',busy=false,loadInProgress=null,refreshId=0,lastMessage='',initialized=false;
const stepText={auth:['Family Guard session','Family Guard bejelentkezés'],config:['Push gateway configuration','Push-kiszolgáló konfigurációja'],worker:['Background service (Service Worker)','Háttérszolgáltatás (Service Worker)'],subscription:['Browser push subscription','Böngésző push-előfizetése'],remote:['Profile registration check','Profilregisztráció ellenőrzése'],permission:['Android / browser permission','Android / böngésző engedélye'],save:['Saving profile registration','Profilregisztráció mentése']};
function stepName(key){return stepText[key][en()?0:1]}
function progress(key){status(stepName(key)+'…')}
async function bounded(key,fn,ms=12000){let timer;try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=w.setTimeout(()=>reject(Error('timeout_'+key)),ms)})])}finally{w.clearTimeout(timer)}}
const en=()=>{try{return w.localStorage.getItem('sh9-language-v1')==='en'}catch(_){return false}};
const words=()=>en()?{
 status:'Background push',intro:'Opt-in notification on Android, even while SHO is closed.',
 support:'Check support',enable:'Enable',disable:'Disable',test:'Send test',
 waiting:'Open Settings to check Android push support.',
 unsupported:'This browser does not support PWA background push.',
 login:'Sign in through Family Guard first. Permissions have NOT been requested.',
 loading:'Checking secure connection and browser support…',
 denied:'Notifications are blocked. Allow them in Android/browser site settings.',
 off:'Off · no device registered for this profile.',
 on:'On · this device is registered for this profile.',
 server:'Push gateway unavailable. Permission was not requested.',
 registered:'Push enabled for the active profile.',
 unregistered:'Push disabled on this device.',
 sent:'Test push requested; delivery depends on Android/browser.',
 sendFailed:'Test push could not be sent.',
 blocked:'Permission not granted. Nothing was subscribed.',
 error:'Push operation failed. Previous settings were not changed.',
 awaiting:'Ready. Tap Enable to request Android permission.',
 limited:'Foreground or background system notification; browser may restrict delivery.'
}:{status:'Android háttérértesítések',intro:'Külön engedéllyel akkor is jelezhet, amikor a SHO zárva van.',
 support:'Támogatás ellenőrzése',enable:'Bekapcsolás',disable:'Kikapcsolás',test:'Próba küldése',
 waiting:'A Beállítások fülön ellenőrizhető a háttérértesítés.',
 unsupported:'Ez a böngésző nem támogatja a PWA háttérértesítést.',
 login:'Előbb jelentkezz be a Family Guardba. Értesítési engedélyt nem kértünk.',
 loading:'Biztonságos kapcsolat és böngészőtámogatás ellenőrzése…',
 denied:'Az értesítés tiltva van. Engedélyezd az Android/böngésző webhelybeállításaiban.',
 off:'Kikapcsolva · ehhez a profilhoz nincs regisztrált készülék.',
 on:'Bekapcsolva · a készülék ehhez a profilhoz van rendelve.',
 server:'A push-kiszolgáló nem érhető el. Nem kértünk engedélyt.',
 registered:'Push bekapcsolva az aktív profilhoz.',
 unregistered:'Push kikapcsolva ezen a készüléken.',
 sent:'Próbaüzenet elküldve; megérkezése az Androidtól és a böngészőtől függ.',
 sendFailed:'A tesztüzenetet nem sikerült kézbesíteni.',
 blocked:'Nem kaptunk engedélyt. Nem történt regisztráció.',
 error:'Push művelet sikertelen. A korábbi beállítás megmaradt.',
 awaiting:'Készen áll. A Bekapcsolás kérheti az Android engedélyét.',
 limited:'Rendszerértesítés; a böngésző korlátozhatja a kézbesítést.'
};
function profile(){try{return w.localStorage.getItem('hh-profile')==='m'?'monika':'zsolt'}catch(_){return 'zsolt'}}
function supports(){
 return w.isSecureContext===true&&'serviceWorker' in navigator&&
  typeof w.Notification!=='undefined'&&typeof w.PushManager!=='undefined';
}
function status(value){lastMessage=value;if($('ncPushStatus'))$('ncPushStatus').textContent=value}
function toggle(on,subscribed=false){
 if(!$('ncPushEnable'))return;
 $('ncPushEnable').hidden=!!subscribed;
 $('ncPushDisable').hidden=!subscribed;
 $('ncPushTest').disabled=!subscribed||busy;
 $('ncPushEnable').disabled=!on||busy;
 $('ncPushCheck').disabled=busy;
}
function loadScript(src){
 return new Promise((resolve,reject)=>{
  const script=d.createElement('script');script.src=src;script.onload=resolve;script.onerror=reject;d.head.appendChild(script);
 });
}
async function getClient(){
 if(client)return client;
 if(loadInProgress)return loadInProgress;
 loadInProgress=(async()=>{
  try{
   if(!w.HH_GUARDIAN_LIVE_V785?.getClient?.()&&!w.localStorage.getItem(SESSION_KEY))return null;
   const linked=w.HH_GUARDIAN_LIVE_V785?.getClient?.();
   if(linked){client=linked;return client}
   if(!w.HH_CENTRAL_VAULT)await loadScript(PROJECT_JS);
   const cfg=w.HH_CENTRAL_VAULT;
   if(!cfg?.enabled||!cfg.supabaseUrl||!cfg.publishableKey)return null;
   if(!w.supabase?.createClient)await loadScript(SUPABASE_JS);
   if(!w.supabase?.createClient)return null;
   client=w.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{
    storageKey:SESSION_KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false
   }});
   return client;
  }catch(_){return null}finally{loadInProgress=null}
 })();
 return loadInProgress;
}
async function invoke(action,details={}){
 const target=profile();
 const api=await bounded('auth',()=>getClient());if(!api)throw Error('login');
 const {data:{user},error:userError}=await bounded('auth',()=>api.auth.getUser());
 if(userError||!user)throw Error('login');
 if(profile()!==target)throw Error('profile_changed');
 const request=()=>api.functions.invoke('sho-webpush-v3',{body:{action,profile:target,...details}});
 const {data,error}=await (action==='config'||action==='status'?bounded(action==='config'?'config':'remote',request):request());
 if(error){
  // FunctionsHttpError keeps the error code in a Response. Never expose raw
  // server payloads, push endpoints or authentication keys in the UI.
  let reason=typeof data?.error==='string'?data.error:'gateway';
  try{
   if(error.context&&typeof error.context.clone==='function'){
    const body=await error.context.clone().json();
    if(typeof body?.error==='string'&&/^[a-z_]{3,60}$/.test(body.error))reason=body.error;
   }
  }catch(_){}
  throw Error(reason);
 }
 if(!data||data.error)throw Error(typeof data?.error==='string'?data.error:'gateway');
 return data;
}
function unbase64url(value){
 const text=String(value).replace(/-/g,'+').replace(/_/g,'/');
 const decoded=w.atob(text+'='.repeat((4-text.length%4)%4));
 return Uint8Array.from(decoded,c=>c.charCodeAt(0));
}
async function currentSubscription(){
 const registration=await bounded('worker',()=>navigator.serviceWorker.getRegistration(SCOPE));
 return registration?.pushManager?await bounded('subscription',()=>registration.pushManager.getSubscription()):null;
}
async function refresh(){
 if(busy)return;
 const wds=words(),target=profile(),id=++refreshId;publicKey='';
 const current=()=>id===refreshId&&profile()===target&&!busy;
 $('ncPushTitle').textContent=wds.status;$('ncPushDescription').textContent=wds.intro;
 $('ncPushCheck').textContent=wds.support;$('ncPushEnable').textContent=wds.enable;
 $('ncPushDisable').textContent=wds.disable;$('ncPushTest').textContent=wds.test;if($('ncPushLocalTest'))$('ncPushLocalTest').textContent=en()?'Local Android test':'Helyi Android teszt';
 toggle(false);status(wds.loading);
 if(!supports()){status(wds.unsupported);return}
 if(w.Notification.permission==='denied'){status(wds.denied);return}
 try{
  progress('config');
  const result=await invoke('config');
  if(!current())return;
  if(typeof result.publicKey!=='string'||result.publicKey.length<60)throw Error('no_key');
  publicKey=result.publicKey;
  progress('subscription');
  const sub=await currentSubscription();
  if(!current())return;
  if(!sub){toggle(true,false);status(wds.off);return}
  progress('remote');
  const remote=await invoke('status',{endpoint:sub.endpoint});
  if(!current())return;
  toggle(true,remote.subscribed===true);
  status(remote.subscribed===true?wds.on:wds.off);
 }catch(err){
  if(!current())return;
  const e=String(err?.message||'');
  status(e==='login'?wds.login:registrationIssue('server',err));
  toggle(false);
 }
}
function registrationIssue(phase,err){
 const english=en(),code=String(err?.message||''),name=String(err?.name||'');
 const map={
  login:['Sign in to Family Guard in this browser, then retry.','Jelentkezz be a Family Guardba ugyanebben a böngészőben, majd próbáld újra.'],
  profile_access_denied:['You do not have access to the selected profile.','A kiválasztott profilhoz nincs hozzáférés. Ellenőrizd a Family Guard profilját.'],
  subscription_owned_by_other_user:['Push is already associated with another signed-in account.','A böngésző push-előfizetése másik bejelentkezéshez tartozik.'],
  invalid_endpoint:['SHO does not yet support the push endpoint returned by this browser.','A Samsung Internet által adott push-kiszolgálót a SHO még nem támogatja.'],
  invalid_subscription_keys:['The browser did not supply valid push encryption keys.','A böngésző nem adott érvényes push-titkosítási kulcsokat.'],
  unsupported:['The required push feature is missing. Update Samsung Internet.','A szükséges push-funkció hiányzik. Frissítsd a Samsung Internetet.']
 };
 if(code.startsWith('timeout_')&&stepText[code.slice(8)])return stepName(code.slice(8))+(english?' timed out. Retry the check.':' időtúllépés. Indítsd újra az ellenőrzést.');
 if(code==='profile_changed')return english?'Profile changed. Check again.':'Profilváltás történt. Indítsd újra az ellenőrzést.';
 if(map[code])return map[code][english?0:1];
 if(phase==='permission'||name==='NotAllowedError'||name==='SecurityError')
  return english?'Android or Samsung Internet blocked notifications. Check both app and site permissions.':'Az Android vagy a Samsung Internet tiltja az értesítéseket. Ellenőrizd az alkalmazás- és webhelyengedélyeket.';
 if(phase==='worker')
  return english?'SHO background service could not start. Refresh and try again.':'Nem indult a SHO háttérszolgáltatása. Frissítsd az oldalt, majd próbáld újra.';
 if(phase==='subscribe')
  return english?'Samsung Internet could not create a push subscription. Update the browser, then retry.':'A Samsung Internet nem tudott push-előfizetést létrehozni. Frissítsd a böngészőt, majd próbáld újra.';
 if(phase==='server')
  return english?'SHO could not save the subscription. Verify your Family Guard login.':'A SHO nem tudta menteni az előfizetést. Ellenőrizd a Family Guard bejelentkezését.';
 return english?'Registration failed. Existing subscriptions remain unchanged.':'A regisztráció sikertelen. A meglévő előfizetések változatlanok.';
}
async function enable(){
 if(busy||!publicKey||!supports())return;
 const target=profile(),wds=words();
 if(w.Notification.permission==='denied'){status(wds.denied);return}
 busy=true;++refreshId;toggle(false);progress('permission');
 let stage='permission',completed=false,granted=false;
 try{
  // Samsung Internet may reject a second permission prompt even if granted.
  // New permission is requested ONLY by the actual enable-button click.
  const permission=w.Notification.permission==='granted'?'granted':await bounded('permission',()=>w.Notification.requestPermission(),30000);
  if(permission!=='granted'){status(wds.blocked);return}
  granted=true;
  if(profile()!==target)throw Error('profile_changed');
  stage='worker';progress('worker');
  const registration=await bounded('worker',()=>navigator.serviceWorker.register(SW,{scope:SCOPE}));
  if(!registration?.pushManager)throw Error('unsupported');
  stage='subscribe';progress('subscription');
  const existing=await bounded('subscription',()=>registration.pushManager.getSubscription());
  const subscription=existing||await bounded('subscription',()=>registration.pushManager.subscribe({
   userVisibleOnly:true,applicationServerKey:unbase64url(publicKey)
  }),30000);
  if(!subscription?.endpoint||typeof subscription.toJSON!=='function')throw Error('unsupported');
  const keys=subscription.toJSON()?.keys;
  if(!keys?.p256dh||!keys?.auth)throw Error('invalid_subscription_keys');
  if(profile()!==target)throw Error('profile_changed');
  stage='server';progress('save');
  await invoke('subscribe',{endpoint:subscription.endpoint,keys});
  if(profile()!==target)return;
  completed=true;status(wds.registered);
 }catch(err){status(registrationIssue(stage,err))}
 finally{
  busy=false;
  // Never erase a failure instantly with the old unconditional refresh().
  if(completed)void refresh();
  else toggle(!!publicKey&&w.Notification.permission!=='denied',false);
 }
}
async function disable(){
 if(busy||!supports())return;
 const target=profile(),wds=words();busy=true;toggle(false);status(wds.loading);
 try{
  const subscription=await currentSubscription();
  if(subscription){
   const result=await invoke('unsubscribe',{endpoint:subscription.endpoint});
   // Do not disconnect another profile's subscription from this shared browser.
   if(result.removed===true&&profile()===target)await subscription.unsubscribe();
  }
  status(wds.unregistered);
 }catch(_){status(wds.error)}
 finally{busy=false;void refresh()}
}
let traceWorker=null,traceTimer=null,traceActive=false;
function traceStatus(message){const el=$('ncPushTrace');if(el){el.hidden=false;el.textContent=message}}
function stopTrace(){traceActive=false;traceWorker=null;if(traceTimer!==null)w.clearTimeout(traceTimer);traceTimer=null}
async function armTrace(){
 stopTrace();
 if(typeof w.MessageChannel!=='function')return;
 try{
  const reg=await bounded('worker',()=>navigator.serviceWorker.getRegistration(SCOPE));
  if(!reg?.active)throw Error('no_worker');
  const worker=reg.active,channel=new w.MessageChannel();
  try{
   const ready=await bounded('worker',()=>new Promise(resolve=>{
    channel.port1.onmessage=e=>resolve(e.data?.kind==='sho-push-trace-v1'&&e.data?.stage==='ready');
    worker.postMessage({kind:'sho-push-trace-v1',action:'ping'},[channel.port2]);
   }),2000);
   if(!ready)throw Error('no_trace');
  }finally{channel.port1.close()}
  traceWorker=worker;traceActive=true;
  traceStatus(en()?'Push diagnostic: active worker verified; observing incoming event.':'Push-diagnosztika: aktív Service Worker igazolva; érkező esemény figyelése.');
  traceTimer=w.setTimeout(()=>{
   if(traceActive){traceStatus(en()?'No push event observed in this page within 45 seconds.':'45 másodpercen belül nem észleltünk push eseményt ezen az oldalon.');stopTrace()}
  },45000);
 }catch(_){traceStatus(en()?'Push diagnostic unavailable: active worker did not answer. Reload SHO.':'Push-diagnosztika nem elérhető: az aktív Service Worker nem válaszolt. Frissítsd a SHO-t.')}
}
function onPushTrace(event){
 if(!traceActive||event.source!==traceWorker||event.data?.kind!=='sho-push-trace-v1')return;
 const stages={received:['Push event received by Service Worker.','A push esemény megérkezett a Service Workerhez.'],shown:['Service Worker accepted notification display.','A Service Worker értesítés-megjelenítési kérése sikeres.'],display_error:['Service Worker display request failed.','A Service Worker értesítés-megjelenítési hibát jelzett.'],invalid_payload:['Push payload could not be decoded.','A push üzenet tartalma nem dekódolható.']};
 const stage=event.data.stage;if(!stages[stage])return;
 traceStatus(stages[stage][en()?0:1]);if(stage!=='received')stopTrace()
}
async function test(){
 if(busy)return;busy=true;toggle(false);status(words().loading);
 try{
  const sub=await currentSubscription();
  if(!sub)throw Error('missing_subscription');
  await armTrace();
  const result=await invoke('test',{endpoint:sub.endpoint});
  status(result.delivered>0?words().sent:words().sendFailed);
  if(result.delivered>0)try{w.dispatchEvent(new CustomEvent('sho:push-test-passed'))}catch(_){}
 }catch(err){if(traceActive){stopTrace();traceStatus(en()?'Push diagnostic stopped: server send failed.':'Push-diagnosztika leállt: a szerveroldali küldés sikertelen.')}status(String(err?.message)==='rate_limited'?(en()?'Test limited to once per 60 seconds.':'Próbaüzenet 60 másodpercenként egyszer küldhető.'):String(err?.message||'').startsWith('timeout_')?registrationIssue('server',err):words().sendFailed)}
 finally{busy=false;toggle(true,true)}
}
async function localTest(){
 if(busy)return;
 const english=en(),button=$('ncPushLocalTest');
 if(!supports()){status(words().unsupported);return}
 if(w.Notification.permission!=='granted'){status(english?'Local test: browser notification permission is not granted.':'Helyi teszt: a böngésző értesítési engedélye nincs megadva.');return}
 busy=true;++refreshId;if(button)button.disabled=true;
 status(english?'Local test: checking active Service Worker…':'Helyi teszt: aktív Service Worker ellenőrzése…');
 try{
  const registration=await bounded('worker',()=>navigator.serviceWorker.getRegistration(SCOPE));
  if(!registration?.active||typeof registration.showNotification!=='function'){
   status(english?'Local test: no active SHO Service Worker.':'Helyi teszt: nincs aktív SHO Service Worker.');return;
  }
  await bounded('worker',()=>registration.showNotification('SHO · Helyi teszt',{
   body:english?'Local Android notification test. No server involved.':'Helyi Android értesítési teszt. Szerver nélkül.',
   tag:'sho-local-diagnostic-'+Date.now(),
   icon:'/berlet-app/sh9/assets/sho-fancy-install-192-v1.png'
  }));
  status(english?'Local notification accepted by browser. Check Android notification shade.':'Helyi értesítést a böngésző elfogadta. Ellenőrizd az Android értesítési sávját.');
 }catch(err){
  const name=String(err?.name||'');
  const code=String(err?.message||'').startsWith('timeout_')?'timeout':name==='NotAllowedError'?'NotAllowedError':name==='InvalidStateError'?'InvalidStateError':name==='SecurityError'?'SecurityError':'display_error';
  status((english?'Local notification failed: ':'Helyi értesítési hiba: ')+code);
 }finally{busy=false;if(button)button.disabled=false}
}
function init(){
 if(initialized||!$('ncPushTitle'))return;initialized=true;
 $('ncPushCheck').addEventListener('click',()=>{void refresh()});
 $('ncPushEnable').addEventListener('click',()=>{void enable()});
 $('ncPushDisable').addEventListener('click',()=>{void disable()});
 $('ncPushTest').addEventListener('click',()=>{void test()});
 $('ncPushLocalTest')?.addEventListener('click',()=>{void localTest()});
 navigator.serviceWorker?.addEventListener?.('message',onPushTrace);
 const panel=$('ncSettingsPanel');
 if(typeof MutationObserver!=='undefined'){
  const observer=new MutationObserver(()=>{
   if(!panel.hidden){void refresh()}
  });
  observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
 }
 w.addEventListener('sh9:profilechange',()=>{if(!panel.hidden)void refresh()});
 w.addEventListener('hh-family-profile-changed',()=>{if(!panel.hidden)void refresh()});
 w.addEventListener('storage',event=>{if(event.key==='hh-profile'&&!panel.hidden)void refresh()});
 w.addEventListener('sh9:languagechange',()=>{if(!panel.hidden)void refresh()});
 status(words().waiting);
}
// New tram payload must be understood by the active worker before arming.
async function requireTramWorker(endpoint){
 try{
  const reg=await bounded('worker',()=>navigator.serviceWorker.getRegistration(SCOPE));
  if(!reg?.active||typeof w.MessageChannel!=='function')throw Error('worker');
  const current=await bounded('subscription',()=>reg.pushManager.getSubscription());
  if(current?.endpoint!==endpoint)throw Error('subscription');
  const worker=reg.active,channel=new w.MessageChannel();
  try{
   const ready=await bounded('worker',()=>new Promise(resolve=>{
    channel.port1.onmessage=e=>resolve(e.data?.kind==='sho-arrival-tram-capability-v1'&&e.data?.ready===true);
    worker.postMessage({kind:'sho-arrival-tram-capability-v1'},[channel.port2]);
   }),2500);
   if(!ready||reg.active!==worker)throw Error('worker');
  }finally{channel.port1.close()}
 }catch(_){throw Error('tram_worker_required')}
}
// Arrival control shares the existing authenticated client and exact browser endpoint.
async function arrivalControl(action,args){
 const target=profile();
 if(!['zsolt','monika'].includes(target)||!['arm','status','cancel','edit'].includes(action)||(action==='edit'&&args.version!==3))throw Error('outside_pilot_scope');
 if(action==='arm'&&(!supports()||w.Notification.permission!=='granted'))throw Error('missing_subscription');
 const api=await bounded('auth',()=>getClient());
 if(!api)throw Error('login');
 const {data:{user},error:userError}=await bounded('auth',()=>api.auth.getUser());
 if(userError||!user)throw Error('login');
 const scheduled=args.version===3;
 let sub=null;
 try{sub=await currentSubscription()}catch(e){if(!scheduled||action==='arm')throw e}
 if(!sub&&(!scheduled||action==='arm'))throw Error('missing_subscription');
 if(profile()!==target)throw Error('profile_changed');
 const tram=['tram:17','tram:19'].includes(args.route);
 if(action==='arm'&&tram)await requireTramWorker(sub.endpoint);
 if(profile()!==target)throw Error('profile_changed');
 const body={p_action:action,p_endpoint:sub?.endpoint||null,p_id:args.id};
 if(scheduled)body.p_profile=target;
 if(action==='arm'||action==='edit'){
  if(scheduled)Object.assign(body,{p_route:args.route,p_direction:args.direction,p_stop:args.stop,p_trigger:args.trigger,p_repeat:args.repeat,p_date:args.date,p_start:args.startTime,p_end:args.endTime});
  else{
   Object.assign(body,{p_stop:args.stop,p_trigger:args.trigger,p_start:args.start,p_end:args.end});
   if(tram)Object.assign(body,{p_route:args.route,p_direction:args.direction});
  }
 }
 const {data,error}=await bounded('remote',()=>api.rpc(scheduled?'sho_arrival_control_v3':tram?'sho_arrival_control_v2':'sho_arrival_control_v1',body),15000);
 if(error||!data)throw Error('arrival_gateway');
 if(data.ok!==true)throw Error(typeof data.error==='string'&&/^[a-z_]{3,60}$/.test(data.error)?data.error:'arrival_gateway');
 if(!['armed','claimed','provider-accepted','revoked','expired','failed','uncertain','cancelled','not_found'].includes(data.state))throw Error('arrival_gateway');
 if(data.state!=='not_found'&&(data.id!==args.id||((tram||(scheduled&&['arm','edit'].includes(action)))&&(data.routeKey!==args.route||data.directionId!==args.direction||data.stopId!==args.stop||data.trigger!==args.trigger))))throw Error('arrival_gateway');
 if(scheduled&&data.state!=='not_found'&&data.profile!==target)throw Error('profile_access_denied');
 if(profile()!==target)throw Error('profile_changed');
 return data;
}
w.SHO_WEBPUSH_V3=Object.freeze({version:3,supported:supports,refresh,localTest,arrivalControl});
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window,document);
