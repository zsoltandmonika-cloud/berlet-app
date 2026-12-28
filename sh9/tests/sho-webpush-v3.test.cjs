'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sw=read('sh9/sw.js');
const html=read('sh9/notification-center/index.html');
const client=read('sh9/notification-center/notification-push-v3.js');
const server=read('supabase/functions/sho-webpush-v3/index.ts');
const migration=read('supabase/migrations/20261104083000_sho_web_push_v3_pilot.sql');

function worker(){
 const events=new Map(),calls=[],opened=[];
 const location=new URL('https://example.org/berlet-app/sh9/sw.js');
 const self={
  location,registration:{scope:'https://example.org/berlet-app/sh9/',showNotification:async(title,opts)=>calls.push({title,opts})},
  clients:{matchAll:async()=>[],openWindow:async(url)=>opened.push(url)},
  addEventListener:(type,fn)=>events.set(type,fn)
 };
 const caches={};
 vm.runInNewContext(sw,{self,caches,URL,fetch:()=>{}});
 return {events,calls,opened};
}
test('SW keeps narrow previous shell cache and supports push in scope',()=>{
 assert.match(sw,/const CACHE='sh9-install-shell-v4-rose-gold-splash'/);
 assert.match(sw,/!ALLOWED\.has/);
 assert.match(sw,/addEventListener\('push'/);
 assert.match(sw,/addEventListener\('notificationclick'/);
 assert.doesNotMatch(sw,/HealthHub\/profiles|cache\.put\([^)]*subscription/i);
});
test('generic message appears when the page is closed; cannot render arbitrary content',async()=>{
 const {events,calls,opened}=worker();
 let pending;
 events.get('push')({data:{json:()=>({kind:'sho-test-v3',body:'PRIVATE INFO',url:'https://evil.example'})},waitUntil:p=>pending=p});
 await pending;
 assert.equal(calls.length,1);
 assert.equal(calls[0].title,'SHO · Smart Hub One');
 assert.doesNotMatch(calls[0].opts.body,/PRIVATE INFO/);
 assert.equal(calls[0].opts.data.url,'https://example.org/berlet-app/sh9/notification-center/');
 let click;
 events.get('notificationclick')({notification:{data:calls[0].opts.data,close(){}},waitUntil:p=>click=p});
 await click;
 assert.equal(opened[0],'https://example.org/berlet-app/sh9/notification-center/');
});
test('unknown push messages cannot display anything',async()=>{
 const {events,calls}=worker();
 let promise;
 events.get('push')({data:{json:()=>({kind:'health',title:'test'})},waitUntil:p=>promise=p});
 await promise;
 assert.equal(calls.length,0);
});
test('client never requests permission or registers without an explicit enabled click',()=>{
 assert.match(client,/\$\('ncPushEnable'\)\.addEventListener\('click',/);
 assert.match(client,/Notification\.requestPermission\(\)/);
 assert.match(client,/getSubscription\(\)/);
 assert.match(client,/\.pushManager\.subscribe\(/);
 assert.match(client,/\.unsubscribe\(\)/);
 assert.match(client,/w\.HH_GUARDIAN_LIVE_V785\?\.getClient/);
 assert.match(client,/hh-guardian-family-auth-v785/);
 assert.doesNotMatch(client,/service_role|SUPABASE_SERVICE_ROLE_KEY|VAPID_PRIVATE/);
 assert.match(html,/id="ncPushEnable"/);
 assert.match(html,/id="ncPushDisable"/);
 assert.match(html,/id="ncPushTest"/);
 assert.match(html,/notification-push-v3\.js\?v=4/);
});
test('backend requires real JWT, explicit profile membership, restricts SSRF, and sends generic lockscreen text',()=>{
 assert.match(server,/admin\.auth\.getUser\(token\)/);
 assert.match(server,/hh_profile_access/);
 assert.match(server,/profile_access_denied/);
 assert.match(server,/subscription_owned_by_other_user/);
 assert.match(server,/\.protocol!=='https:'/);
 assert.match(server,/fcm\.googleapis\.com/);
 assert.match(server,/webpush\.sendNotification/);
 assert.match(server,/Próbaértesítés/);
 assert.doesNotMatch(server,/input\.body|input\.title|input\.message/);
 assert.match(server,/verify_jwt/); // documented auth comment
});
test('pilot tables are RLS-locked, service role only, no public subscription exposure',()=>{
 assert.match(migration,/sho_push_devices_v3 enable row level security/);
 assert.match(migration,/sho_push_vapid_v3 enable row level security/);
 assert.match(migration,/revoke all on public\.sho_push_devices_v3 from public, anon, authenticated/);
 assert.match(migration,/revoke all on public\.sho_push_vapid_v3 from public, anon, authenticated/);
 assert.match(migration,/grant select,insert,update,delete on public\.sho_push_devices_v3 to service_role/);
 assert.doesNotMatch(migration,/create policy/);
});

async function arrivalInboxFixture(sw,core,URLClass){
 const assert=(condition,message)=>{if(!condition)throw Error(message)};
 const wait=()=>new Promise(r=>setTimeout(r,0)),records=new Map(),storage=new Map(),events=new Map(),signals=[],clientMessages=[],pushes=[];
 let initialized=false;
 const clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
 const indexedDB={open(){
  const req={};Promise.resolve().then(()=>{
   req.result={createObjectStore:()=>({createIndex(){}}),close(){},transaction(){
    let pending=0,ended=false;const tx={};
    const request=fn=>{
     pending++;const r={};Promise.resolve().then(()=>{
      try{r.result=clone(fn());r.onsuccess?.()}catch(e){tx.error=e;tx.onerror?.()}
      pending--;if(!pending&&!ended){ended=true;Promise.resolve().then(()=>tx.oncomplete?.())}
     });return r;
    };
    tx.objectStore=()=>({
     get:id=>request(()=>records.get(id)),
     add:x=>request(()=>{if(records.has(x.eventId))throw Error('duplicate');records.set(x.eventId,clone(x))}),
     put:x=>request(()=>records.set(x.eventId,clone(x))&&undefined),
     index:()=>({getAll:key=>request(()=>[...records.values()].filter(x=>x.pending===key))})
    });return tx;
   }};
   if(!initialized){initialized=true;req.onupgradeneeded?.()}req.onsuccess?.();
  });return req;
 }};
 const swHandlers=new Map(),listeners=new Map(),messageListeners=[];
 const self={indexedDB,location:new URLClass('https://example.org/berlet-app/sh9/sw.js'),registration:{scope:'https://example.org/berlet-app/sh9/',showNotification:async(title,opts)=>pushes.push({title,opts})},addEventListener:(k,fn)=>swHandlers.set(k,fn),clients:{matchAll:async()=>[{url:'https://example.org/berlet-app/healthhub/guardian/',postMessage:d=>{clientMessages.push(d);for(const cb of messageListeners)cb({data:d})}}]}};
 new Function('self','caches','URL','fetch',sw)(self,{},URLClass,()=>{});
 const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),t=Date.now()-1000;
 const make=(n,profile,rule)=>({kind:'sho-arrival-v1',eventId:uuid(n),expiresAt:t+50000,inbox:{profile,ruleId:uuid(rule),routeKey:'bus:260',stopId:'F00617',directionId:1,trigger:'arrival',observedAt:t}});
 async function push(data){let promise;swHandlers.get('push')({data:{json:()=>data},waitUntil:p=>promise=p});await promise;await wait()}
 // Simulate push while the page is closed.
 await push(make(1,'zsolt',101));
 assert(records.get(uuid(1))?.pending===1,'background event persisted');
 assert(pushes.length===1&&pushes[0].title==='SHO · Smart Arrival','Android title unchanged');
 storage.set('hh-profile','m');
 storage.set('sho-arrival-drafts-v1-zsolt',JSON.stringify([{activationId:uuid(101),routeKey:'bus:260',direction:1,stopId:'F00617',trigger:'arrival',routeLabel:'260 · Busz',stopName:'ATI',customTitle:'A 260-as busz a célegyenesben',customMessage:'Ideje indulni!'}]));
 const window={indexedDB,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},location:{href:'https://example.org/berlet-app/sh9/',origin:'https://example.org'},navigator:{serviceWorker:{addEventListener:(k,cb)=>messageListeners.push(cb)}},document:{addEventListener(){},visibilityState:'visible'},addEventListener:(k,fn)=>listeners.set(k,fn),dispatchEvent:e=>signals.push(e.type)};
 new Function('window','URL','CustomEvent',core)(window,URLClass,class{constructor(type,options={}){this.type=type;this.detail=options.detail}});
 await wait();await wait();
 const api=window.SHO_NOTIFICATION_CORE_V1;
 assert(api.state('z').unread===1&&api.state('m').unread===0,'strict profile isolation even when Monika selected');
 assert(api.list('z')[0].title==='A 260-as busz a célegyenesben'&&api.list('z')[0].message==='Ideje indulni!','custom draft content');
 assert(api.list('z')[0].createdAt===t&&records.get(uuid(1)).pending===undefined,'timestamp and durable receipt');
 assert(signals.includes('sho:notifications-changed')&&!signals.includes('sho:notification-received'),'badge updated without duplicate chime');
 await push(make(2,'zsolt',101));await wait();
 assert(api.state('z').unread===2,'second vehicle separate unread entry');
 await push(make(3,'monika',102));await wait();
 assert(api.state('m').unread===1&&api.state('z').unread===2,'both profiles independently');
 const item=api.list('z').find(x=>x.id==='sho-arrival-'+uuid(1));
 api.markRead('z',item.id);assert(api.state('z').unread===1,'existing read state');
 api.removeNotification('z',item.id);
 await push(make(1,'zsolt',101));await wait();
 assert(api.list('z').length===1,'replay does not recreate deleted event');
 const bad=make(4,'unknown',101);
 await push(bad);await wait();
 assert(!records.has(uuid(4)),'invalid profile rejected');
 // Departure uses the addressed profile, not the current UI selection.
 const departure={kind:'sho-connect-one-departure-v1',eventId:uuid(20),profile:'z',expiresAt:Date.now()+50000};
 const before=pushes.length;
 await push({...departure,title:'private'});await push({...departure,profile:'unknown'});await push({...departure,expiresAt:Date.now()-1});
 assert(pushes.length===before,'departure fixture expectation');
 await push(departure);await wait();
 assert(pushes.length===before+1,'departure fixture expectation');
 assert(pushes.at(-1).title==='SHO · Smart Departure','departure fixture expectation');
 assert(pushes.at(-1).opts.body==='Ideje indulni! · Time to leave!','departure fixture expectation');
 assert(api.list('z').filter(x=>x.type==='smartdeparture.due').length===1,'departure fixture expectation');
 assert(api.list('m').filter(x=>x.type==='smartdeparture.due').length===0,'departure fixture expectation');
 const d=api.list('z').find(x=>x.type==='smartdeparture.due');
 assert(api.resolveTarget(d)==='/berlet-app/sh9/connect-one/live.html?widgetHome=calendar','departure fixture expectation');
 api.removeNotification('z',d.id);await push(departure);await wait();
 assert(pushes.length===before+1,'departure fixture expectation');assert(api.list('z').filter(x=>x.type==='smartdeparture.due').length===0,'departure fixture expectation');
 await push({...departure,eventId:uuid(21),silent:false});await wait();
 assert(pushes.length===before+1,'invalid silence rejected');
 await push({...departure,eventId:uuid(21),silent:true});await wait();
 assert(pushes.length===before+2&&pushes.at(-1).opts.silent===true,'Sound OFF survives background delivery');
 assert(api.list('z').filter(x=>x.type==='smartdeparture.due').length===1,'silent alert remains in inbox');
 assert(!signals.includes('sho:notification-received'),'no duplicate sound');
 return {background:true,customText:true,profileIsolation:true,badge:true,secondArrival:true,readDeleteReplay:true,androidUnchanged:true};
}
test('SmartArrival push persists and imports profile-specific inbox records without duplicate sound or replay',async()=>{await arrivalInboxFixture(sw,read('sh9/notification-center/notification-core-v1.js'),URL)});

test('Connect One push stays generic, rejects expired or private content, preserves legacy click routes',async()=>{
 const {events,calls,opened}=worker();
 async function push(data){let pending;events.get('push')({data:{json:()=>data},waitUntil:p=>pending=p});await pending}
 const valid={kind:'sho-connect-one-mail-v1',eventId:'12345678-1234-4234-8234-123456789abc',expiresAt:Date.now()+30000,silent:false,vibration:true};
 await push({...valid,subject:'private'});
 await push({...valid,expiresAt:Date.now()-1});
 await push({...valid,silent:true,vibration:true});
 assert.equal(calls.length,0);
 await push(valid);
 assert.equal(calls.length,1);
 assert.equal(calls[0].title,'SHO · Connect One');
 assert.equal(calls[0].opts.body,'Új levél érkezett.');
 assert.equal(calls[0].opts.data.kind,valid.kind);
 let click;events.get('notificationclick')({notification:{data:calls[0].opts.data,close(){}},waitUntil:p=>click=p});await click;
 assert.equal(opened[0],'https://example.org/berlet-app/sh9/connect-one/live.html');
 await push({kind:'sho-test-v3'});
 assert.equal(calls.length,2);
 events.get('notificationclick')({notification:{data:calls[1].opts.data,close(){}},waitUntil:p=>click=p});await click;
 assert.equal(opened[1],'https://example.org/berlet-app/sh9/notification-center/');
});
