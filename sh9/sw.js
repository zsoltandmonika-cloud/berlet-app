/* SH9 installable launcher: narrow, network-first shell only.
   No OAuth callbacks, Dropbox content, HealthHub patient data, or other modules
   are cached by this service worker. Scope is /berlet-app/sh9/ only. */
const CACHE='sh9-install-shell-v4-rose-gold-splash';
const ROOT=new URL('./',self.registration.scope);
// Release gate: turn on only with the authenticated resolver and device QA.
const BUDY_MAIL_HANDOFF=false;
const ALLOWED=new Set([
  ROOT.href,
  new URL('index.html',ROOT).href,
  new URL('SH9_official_v21.css',ROOT).href,
  new URL('pwa-icon.svg',ROOT).href,
  new URL('sho-preview/favicon.svg',ROOT).href,
  new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
  new URL('assets/sho-fancy-install-512-v1.png',ROOT).href,
  new URL('assets/sho-fancy-maskable-512-v1.png',ROOT).href,
  new URL('assets/sho-fancy-touch-180-v1.png',ROOT).href,
  new URL('shared/quiet-luxury-sho-logo-m-v1.svg',ROOT).href,
  new URL('assets/sho-fancy-rose-gold-install-192-v1.png',ROOT).href,
  new URL('assets/sho-fancy-rose-gold-install-512-v1.png',ROOT).href,
  new URL('assets/sho-fancy-rose-gold-maskable-512-v1.png',ROOT).href,
  new URL('assets/sho-fancy-rose-gold-touch-180-v1.png',ROOT).href,
  new URL('manifest.webmanifest',ROOT).href,
  new URL('assets/sh9-icon.png',ROOT).href
]);
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([ROOT.href,
    new URL('manifest.webmanifest',ROOT).href])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith('sh9-install-shell-')&&key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||req.mode==='navigate'&&new URL(req.url).pathname!=='/berlet-app/sh9/')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin||!ALLOWED.has(url.origin+url.pathname))return;
  if(url.searchParams.has('code')||url.searchParams.has('state')||url.searchParams.has('access_token'))return;
  event.respondWith(fetch(req).then(response=>{
    if(response.ok&&response.type==='basic'){
      const copy=response.clone();
      event.waitUntil(caches.open(CACHE).then(cache=>cache.put(req,copy)));
    }
    return response;
  }).catch(()=>caches.match(req).then(hit=>hit||caches.match(ROOT.href))));
});

/* SHO v3 opt-in Web Push pilot. Does not change the existing offline shell cache.
   Browsers wake this worker for a push after the page closes. Only generic payloads. */
/* Local-only, opt-in diagnostic view; no payload, endpoint or personal data sent. */
const PUSH_TRACE='sho-push-trace-v1';
function traceClient(client){
 try{return new URL(client.url).origin===ROOT.origin&&new URL(client.url).pathname.startsWith(new URL('notification-center/',ROOT).pathname)}catch(_){return false}
}
self.addEventListener('message',event=>{
 if(event.data?.kind==='sho-arrival-tram-capability-v1'&&event.ports?.[0]&&traceClient(event.source))
  event.ports[0].postMessage({kind:'sho-arrival-tram-capability-v1',ready:true});
 if(event.data?.kind===PUSH_TRACE&&event.data?.action==='ping'&&event.ports?.[0]&&traceClient(event.source))
  event.ports[0].postMessage({kind:PUSH_TRACE,stage:'ready'});
});
async function pushTrace(stage){
 try{
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients.filter(traceClient)){try{client.postMessage({kind:PUSH_TRACE,stage})}catch(_){}}
 }catch(_){}
}
/* SmartArrival inbox bridge. Only validated, profile-addressed arrival metadata.
   IndexedDB is shared with the existing Notification Core on this origin.
   A receipt survives import/deletion to prevent replay. No health or auth data. */
function arrivalInboxDb(){
 return new Promise((resolve,reject)=>{
  const req=self.indexedDB.open('sho-arrival-inbox-v1',1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('events',{keyPath:'eventId'}).createIndex('pending','pending')};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('inbox blocked'));
 });
}
function arrivalInboxRecord(data){
 const m=data?.inbox,uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
 if(!m||!uuid(data.eventId)||!uuid(m.ruleId)||!['zsolt','monika'].includes(m.profile)||
 !['bus:260','tram:17','tram:19'].includes(m.routeKey)||
 (data.kind==='sho-arrival-v1'?m.routeKey!=='bus:260':data.kind!=='sho-arrival-tram-v1'||m.routeKey!==data.routeKey)||
 ![0,1].includes(m.directionId)||typeof m.stopId!=='string'||!/^[A-Za-z0-9]{1,50}$/.test(m.stopId)||
 !['arrival','approach'].includes(m.trigger)||!Number.isSafeInteger(m.observedAt)||
 m.observedAt>data.expiresAt||data.expiresAt-m.observedAt>60000)return null;
 return {eventId:data.eventId,pending:1,profile:m.profile,ruleId:m.ruleId,routeKey:m.routeKey,directionId:m.directionId,stopId:m.stopId,trigger:m.trigger,observedAt:m.observedAt};
}
function departureInboxRecord(data){
 if(!data||!(Object.keys(data).sort().join(',')==='eventId,expiresAt,kind,profile'||Object.keys(data).sort().join(',')==='eventId,expiresAt,kind,profile,silent'&&data.silent===true)||data.kind!=='sho-connect-one-departure-v1'||!['z','m'].includes(data.profile)||
 typeof data.eventId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.eventId)||
 !Number.isSafeInteger(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+60000)return null;
 return {eventId:data.eventId,pending:1,profile:data.profile==='z'?'zsolt':'monika',kind:data.kind,observedAt:Date.now()};
}
async function storeArrivalInbox(data){
 const item=data?.kind==='sho-connect-one-departure-v1'?departureInboxRecord(data):arrivalInboxRecord(data);
 if(!item||!self.indexedDB)return false;
 const db=await arrivalInboxDb();let inserted=false;
 try{await new Promise((resolve,reject)=>{
  const tx=db.transaction('events','readwrite'),store=tx.objectStore('events'),get=store.get(item.eventId);
  get.onsuccess=()=>{if(!get.result){store.add(item);inserted=true}};
  tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })}finally{db.close()}
 if(inserted){
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients){try{const u=new URL(client.url);if(u.origin===ROOT.origin&&u.pathname.startsWith('/berlet-app/'))client.postMessage({kind:'sho-arrival-inbox-v1'})}catch(_){}}
 }
 return inserted;
}
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let data=null;
  try{data=event.data?.json()}catch(_){await pushTrace('invalid_payload');return}
  if(data?.kind==='sho-connect-one-departure-v1'){
   if(!departureInboxRecord(data))return;
   // Durable local receipt prevents a repeat push from recreating an alert.
   let inserted=false;try{inserted=await storeArrivalInbox(data)}catch(_){return}
   if(!inserted||data.expiresAt<=Date.now())return;
   await self.registration.showNotification('SHO · Smart Departure',{
    body:'Ideje indulni! · Time to leave!',
    icon:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    badge:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    tag:'sho-connect-one-departure-v1-'+data.eventId,renotify:false,requireInteraction:false,silent:data.silent===true,
    data:{kind:'sho-connect-one-departure-v1'}
   });
   return;
  }
  if(data?.kind==='sho-connect-one-mail-v1'){
   if(Object.keys(data).some(k=>!['kind','eventId','expiresAt','silent','vibration'].includes(k))||
      typeof data.eventId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.eventId)||
      !Number.isSafeInteger(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+60000||
      typeof data.silent!=='boolean'||typeof data.vibration!=='boolean'||data.silent&&data.vibration)return;
   await self.registration.showNotification('SHO · Connect One',{
    body:'Új levél érkezett.',
    icon:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    badge:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    tag:'sho-connect-one-mail-v1-'+data.eventId,renotify:false,requireInteraction:false,
    silent:data.silent,...(!data.silent?{vibrate:data.vibration?[150]:[]}:{}),
    data:{kind:'sho-connect-one-mail-v1',...(BUDY_MAIL_HANDOFF?{eventId:data.eventId.toLowerCase()}:{})}
   });
   if(BUDY_MAIL_HANDOFF){
    // One focused controlled SHO window only; the OS notification owns sound.
    // The page must authorize the opaque event before displaying anything.
    const windows=await self.clients.matchAll({type:'window'});
    const target=windows.find(client=>{
     try{const u=new URL(client.url);return client.focused===true&&client.visibilityState==='visible'&&u.origin===ROOT.origin&&u.pathname.startsWith(ROOT.pathname)}catch{return false}
    });
    try{target?.postMessage({kind:'sho-budy-mail-relay-v1',event:{kind:data.kind,eventId:data.eventId.toLowerCase(),expiresAt:data.expiresAt,silent:data.silent,vibration:data.vibration}})}catch{}
   }
   return;
  }
  if(data?.kind==='sho-arrival-tram-v1'){
   if(!['tram:17','tram:19'].includes(data.routeKey)||typeof data.eventId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.eventId)||
      !Number.isSafeInteger(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+60000)return;
   const line=data.routeKey==='tram:17'?'17':'19';
   const inboxWrite=storeArrivalInbox(data).catch(()=>{});
   try{await self.registration.showNotification('🚋 '+line+'-es villamos · Megérkezett',{
    body:'A '+line+'-es villamos érkezési jelzése: Váradi utca.',
    icon:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    badge:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    tag:'sho-arrival-tram-v1-'+data.eventId,renotify:false,requireInteraction:false,
    data:{url:new URL('notification-center/',ROOT).href,kind:'sho-arrival-tram-v1'}
   })}finally{await inboxWrite}
   return;
  }
  if(data?.kind==='sho-arrival-v1'){
   if(typeof data.eventId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.eventId)||
      !Number.isSafeInteger(data.expiresAt)||data.expiresAt<=Date.now()||data.expiresAt>Date.now()+60000)return;
   const inboxWrite=storeArrivalInbox(data).catch(()=>{});
   try{await self.registration.showNotification('SHO · Smart Arrival',{
    body:'A figyelt 260-as busz érkezési jelzése a kiválasztott megállónál.',
    icon:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    badge:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
    tag:'sho-arrival-v1-'+data.eventId,renotify:false,requireInteraction:false,
    data:{url:new URL('notification-center/',ROOT).href,kind:'sho-arrival-v1'}
   })}finally{await inboxWrite}
   return;
  }
  if(data?.kind!=='sho-test-v3')return;
  const received=pushTrace('received');
  const notificationUrl=new URL('notification-center/',ROOT).href;
  try{await self.registration.showNotification('SHO · Smart Hub One',{
   body:'Próbaértesítés: a SHO háttérben működő push csatornája.',
   icon:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
   badge:new URL('assets/sho-fancy-install-192-v1.png',ROOT).href,
   tag:'sho-webpush-v3',
   renotify:false,
   requireInteraction:false,
   data:{url:notificationUrl,kind:'sho-test-v3'}
  });await received;await pushTrace('shown');}catch(error){await received;await pushTrace('display_error');throw error}
 })());
});
self.addEventListener('notificationclick',event=>{
 if(!['sho-test-v3','sho-buddy-place-foreground-v2','sho-arrival-v1','sho-arrival-tram-v1','sho-connect-one-mail-v1','sho-connect-one-departure-v1'].includes(event.notification?.data?.kind))return;
 event.notification.close();
 event.waitUntil((async()=>{
  const mail=event.notification.data.kind==='sho-connect-one-mail-v1';
  const safeTargetUrl=new URL(mail?'connect-one/live.html':'notification-center/',ROOT);
  const eventId=event.notification.data.eventId;
  if(BUDY_MAIL_HANDOFF&&mail&&typeof eventId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(eventId))safeTargetUrl.hash='sho-budy-event-'+eventId.toLowerCase();
  const safeTarget=safeTargetUrl.href;
  const openClients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const open=openClients.find(client=>{
   try{return new URL(client.url).origin===self.location.origin&&new URL(client.url).pathname.startsWith('/berlet-app/sh9/')}catch(_){return false}
  });
  if(open){await open.focus();if(typeof open.navigate==='function')await open.navigate(safeTarget)}
  else await self.clients.openWindow(safeTarget);
 })());
});
