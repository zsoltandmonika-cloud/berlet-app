'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../guardian');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const follow=require('../guardian/guardian-profile-follow-v837.js');
function sample(profile,source='HH One Native GPS',age=2000){
 return {profile_key:profile,latitude:47.55,longitude:19.035,
  accuracy_m:16,updated_at:new Date(Date.now()-age).toISOString(),source};
}
test('v837 native, browser and selected profile freshness rules never follow stale or wrong person',()=>{
 const now=Date.now();
 assert.equal(follow.version,'837');
 assert.equal(follow.selectedProfile({getItem(){return 'm'}}),'monika');
 assert.equal(follow.selectedProfile({getItem(){return 'z'}}),'zsolt');
 assert.equal(follow.snapshot(sample('monika'),'zsolt',now),null);
 assert.equal(follow.snapshot(sample('monika','HH One Native GPS',80000),'monika',now),null);
 assert.equal(follow.snapshot(sample('monika','Family Live',25000),'monika',now),null);
 assert.equal(follow.snapshot(sample('monika','HH One Native GPS',40000),'monika',now).source,'HH One Native GPS');
 assert.equal(follow.snapshot({...sample('monika'),accuracy_m:160},'monika',now),null);
 assert.equal(follow.snapshot({...sample('monika'),latitude:Infinity},'monika',now),null);
 assert.equal(follow.snapshot({...sample('monika'),updated_at:new Date(now+12000).toISOString()},'monika',now),null);
 const old=sample('monika','Family Live',18000),native=sample('monika','HH One Native GPS',2000);
 assert.equal(follow.newest(old,native,'monika',now).source,'HH One Native GPS');
 assert.equal(follow.newest(old,native,'zsolt',now),null);
 assert.equal(follow.preferRemote(follow.snapshot(native,'monika',now),now-22000,now),true);
 assert.equal(follow.preferRemote(follow.snapshot(native,'monika',now),now-100,now),false);
 assert.equal(follow.canRead({authenticated:false,familyAuthorized:true},'monika'),false);
 assert.equal(follow.canRead({authenticated:true,familyAuthorized:false,boundProfile:'zsolt'},'monika'),false);
 assert.equal(follow.canRead({authenticated:true,familyAuthorized:true,boundProfile:'zsolt'},'monika'),true);
 assert.equal(follow.canRead({authenticated:true,familyAuthorized:false,boundProfile:'monika'},'monika'),true);
});
test('v837 verified Monika native fix recenters Monika view without starting GPS/uploading',async()=>{
 const store={'hh-profile':'m'},events={},dom={},mapMoves=[],lookups=[],markerPositions=[],suppressed=[];
 const n=sample('monika','HH One Native GPS',3000);
 const w={
  localStorage:{getItem(k){return store[k]||null}},
  document:null,navigator:{userAgent:'Android 16'},
  HH_GOLDEN_AVATARS_V529:{m:'m.jpg',z:'z.jpg'},
  HH_GUARDIAN_V761:{
   map:{getZoom(){return 15},easeTo(v){mapMoves.push(v)}},
   getLocationSettings(){return {follow_map:true,map_3d:true}},
   lastGpsFixAt:0,
   setRemoteMarkerPreferred(v){suppressed.push(v)}
  },
  HH_GUARDIAN_LIVE_V785:{
   authenticated:true,familyAuthorized:true,boundProfile:'monika',
   getClient(){return {from(){return {select(){return this},eq(){assert.fail('Supabase GPS read forbidden')},maybeSingle:async()=>({data:null,error:null})}}}}
  },
  HH_GUARDIAN_GPS_ROUTER_V1177:{connected(){return true},read:async(k)=>{lookups.push(k);return {status:'ok',data:k==='monika'?n:null}}},
  maplibregl:{Marker:class{
   constructor({element}){this.el=element}
   setLngLat(p){this.p=p;markerPositions.push(p);return this}
   addTo(){return this}
   remove(){}
  }},
  addEventListener(k,fn){events[k]=fn},
  setInterval(){return 1},
  setTimeout(fn){fn();return 1}
 };
 const d={readyState:'complete',hidden:false,
  getElementById(k){return dom[k]||(dom[k]={textContent:'',addEventListener(){}})},
  createElement(){return {className:'',dataset:{},setAttribute(){},append(){},appendChild(){},addEventListener(){}} },
  addEventListener(k,fn){events['doc:'+k]=fn}};
 w.document=d;
 vm.runInNewContext(read('guardian-profile-follow-v837.js'),{window:w,Date,Number,Math,Promise,Object});
 const ctrl=w.HH_GUARDIAN_PROFILE_FOLLOW_V837.start();
 // The module starts its first read on load; let that pending read resolve
 // before requesting the next refresh to assert actual map behaviour.
 for(let n=0;n<3;n++)await new Promise(resolve=>setImmediate(resolve));
 await ctrl.refresh();
 assert.ok(mapMoves.length>=1,'valid native fix must move map camera');
 assert.equal(mapMoves.at(-1).center[0],19.035);
 assert.equal(mapMoves.at(-1).center[1],47.55);
 assert.ok(markerPositions.length>0,'verified own marker shown');
 assert.deepEqual(lookups,['monika','monika'],'must fetch ONLY selected profile');
 assert.ok(suppressed.includes(true),'old local marker is hidden only while remote is valid');
 assert.equal(dom.guardianMeState.textContent.includes('HH One Native GPS'),true);
 assert.equal(w.HH_GUARDIAN_PROFILE_FOLLOW_V837.preventWrongDeviceGps(),false);
 // User dragged map: no automatic camera re-centering on refreshed GPS fix.
 w.HH_GUARDIAN_V761.getLocationSettings=()=>({follow_map:false,map_3d:true});
 const oldCount=mapMoves.length;
 await ctrl.refresh();assert.equal(mapMoves.length,oldCount);
 // A profile mismatch must not start this physical phone's GPS.
 store['hh-profile']='z';
 assert.equal(w.HH_GUARDIAN_PROFILE_FOLLOW_V837.preventWrongDeviceGps(),true);
 events.storage?.({key:'hh-profile'});
 await ctrl.refresh();
 assert.equal(w.HH_GUARDIAN_PROFILE_FOLLOW_V837.ready,false);
});
test('v837 adds only read-only follow and keeps the approved Family Guard design',()=>{
 const html=read('index.html'),js=read('guardian.js'),
  src=read('guardian-profile-follow-v837.js'),css=read('guardian-profile-follow-v837.css');
 assert.match(html,/guardian-profile-follow-v837\.js\?v=1181-stable-selected&native=156&router=1177&owner=v1174&last-known=1196/);
 assert.match(html,/guardian-profile-follow-v837\.css\?v=1181-stale-portrait-label/);
 assert.ok(html.indexOf('guardian-profile-follow-v837.js')>html.indexOf('guardian-live-v785.js'));
 assert.match(html,/guardian-attribution-dot-v834\.css/);
 assert.match(html,/guardian-zoom-center-v835\.css/);
 assert.match(html,/guardian-origin-search-v836\.js/);
 assert.match(js,/remote\?\.requestFollow(?:\?\.)?\(\)/);
 assert.match(js,/remote\?\.preventWrongDeviceGps(?:\?\.)?\(\)/);
 assert.match(js,/setRemoteMarkerPreferred/);
 assert.match(src,/const dbRead=Promise\.resolve\(\{data:null,error:null\}\)/);
 assert.doesNotMatch(src,/readSharedLocation\(|\.from\('hh_guardian_live_locations'\)/);
 assert.match(src,/relay\.read\(k\)/);
 assert.match(src,/follow_map===true/);
 assert.match(css,/\.hh-guardian-local-superseded-v837/);
 assert.doesNotMatch(src,/navigator\.geolocation|watchPosition|getCurrentPosition|\.upsert\(|\.delete\(|\bsetItem\(|\bupload\(/);
});

test('v838 GPS family portraits sit above map pins without altering Follow or UX',()=>{
 const html=read('index.html'),css=read('guardian-profile-foreground-v838.css');
 const accepted=read('guardian-profile-follow-v837.css');
 const guardian=read('guardian.js');
 const live=read('guardian-live-v785.js');
 const own=read('guardian-profile-follow-v837.js');
 assert.match(html,/guardian-profile-foreground-v838\.css\?v=838-gps-portraits-top/);
 assert.ok(html.indexOf('guardian-profile-foreground-v838.css')>
  html.indexOf('guardian-profile-follow-v837.css'),'foreground is the final profile-pin layer');
 assert.match(css,/#guardianMap \.maplibregl-marker\.guardian-position\{/);
 assert.match(css,/z-index:80!important/);
 assert.match(css,/\.guardian-position\.guardian-peer-position\{/);
 assert.match(css,/z-index:81!important/);
 assert.match(css,/\.guardian-position\.guardian-selected-profile-position-v837\{/);
 assert.match(css,/z-index:82!important/);
 assert.match(css,/\.guardian-position\.hh-guardian-local-superseded-v837/);
 assert.match(accepted,/display:none!important/,'previous superseded-browser-marker remains hidden');
 assert.match(guardian,/className='guardian-position guardian-own-position-v862'/);
 assert.match(live,/className='guardian-position guardian-peer-position'/);
 assert.match(own,/className='guardian-position guardian-selected-profile-position-v837'/);
 assert.doesNotMatch(css,/\.map-follow|\.map-3d|\.map-family|maplibregl-ctrl|#guardianMapSearch|#guardianMapOrigin|#guardianHHNav|guardian-hero/);
 assert.match(css,/pointer-events:none!important/,'no new tap interception');
 assert.doesNotMatch(css,/transform|top:|left:|bottom:|position:/,'do not move the real GPS anchor');
 assert.match(html,/guardian-attribution-dot-v834\.css/);
 assert.match(html,/guardian-zoom-center-v835\.css/);
 assert.match(html,/guardian-origin-search-v836\.css/);
});

test('v839 local/native handoff is atomic: never render two Zsolt portraits',async()=>{
 const store={'hh-profile':'z'},listeners={},flags=[],moves=[],made=[],removed=[],holder={};
 let localTime=0;
 const native=sample('zsolt','HH One Native GPS',2500);
 const w={
  localStorage:{getItem(k){return store[k]||null}},
  HH_GOLDEN_AVATARS_V529:{z:'z.jpg',m:'m.jpg'},
  HH_GUARDIAN_V761:{
   map:{getZoom(){return 15},easeTo(x){moves.push(x)}},
   get lastGpsFixAt(){return localTime},
   get latestOwnBrowserFix(){return localTime?{timestamp:localTime,coords:{accuracy:16}}:null},
   getLocationSettings(){return {follow_map:true}},
   setRemoteMarkerPreferred(on){flags.push(on)}
  },
  HH_GUARDIAN_LIVE_V785:{
   authenticated:true,familyAuthorized:true,boundProfile:'zsolt',
   getClient(){return {from(){return {select(){return this},eq(){return this},
    async maybeSingle(){return {data:null,error:null}}}}}}
  },
  HH_GUARDIAN_GPS_ROUTER_V1177:{connected(){return true},async read(){return {status:'ok',data:native}}},
  maplibregl:{Marker:class{
   constructor({element}){this.element=element;made.push(this)}
   setLngLat(x){this.pos=x;return this}
   addTo(){return this}
   remove(){removed.push(this)}
  }},
  addEventListener(k,fn){listeners[k]=fn},
  setTimeout(fn){fn();return 1},setInterval(){return 1}
 };
 const d={hidden:false,readyState:'complete',
  getElementById(k){return holder[k]||(holder[k]={textContent:'',addEventListener(){}})},
  createElement(){return {className:'',dataset:{},setAttribute(){},append(){},appendChild(){},addEventListener(){}} },
  addEventListener(){}};
 w.document=d;
 vm.runInNewContext(read('guardian-profile-follow-v837.js'),{window:w,Date,Number,Math,Promise,Object});
 const mod=w.HH_GUARDIAN_PROFILE_FOLLOW_V837;
 for(let n=0;n<3;n++)await new Promise(setImmediate);
 assert.equal(mod.revision,'863');
 assert.equal(made.length,1,'one remote portrait after first read');
 assert.equal(removed.length,0);
 assert.equal(flags.at(-1),true);
 assert.equal(moves.length>0,true,'Follow starts on fresh profile');
 // Newer browser GPS takes over at once, not after a 5-second poll.
 localTime=Date.now();
 assert.equal(mod.onLocalGpsFix(),false,'remote now older than current browser GPS');
 assert.equal(removed.length,1,'remote portrait removed before next paint');
 assert.equal(flags.at(-1),false,'local portrait must be visible');
 await mod.start().refresh();
 assert.equal(made.length,1,'poll must not recreate older native duplicate');
 localTime=0;
 await mod.start().refresh();
 assert.equal(made.length,2,'remote returns once local GPS is not fresh');
 assert.equal(flags.at(-1),true,'local portrait suppressed when remote wins');
 const before=moves.length;
 // Auth refresh on the same profile must NOT remove/reinsert the marker.
 listeners['hh-guardian-auth-changed']();
 for(let n=0;n<3;n++)await new Promise(setImmediate);
 assert.equal(made.length,2);
 assert.equal(removed.length,1);
 assert.ok(moves.length>=before);
});

test('v839 profile switch during pending GPS read refetches the new owner and follows automatically',async()=>{
 let pending,first=true,lookup=[],maps=[],created=[],removed=[],events={};
 const store={'hh-profile':'m'};
 const posM=sample('monika','HH One Native GPS',3000);
 const posZ={...sample('zsolt','HH One Native GPS',1000),latitude:47.59,longitude:19.12};
 const w={
  localStorage:{getItem(k){return store[k]||null}},
  HH_GOLDEN_AVATARS_V529:{z:'z.jpg',m:'m.jpg'},
  HH_GUARDIAN_V761:{
   map:{getZoom(){return 15},easeTo(x){maps.push(x)}},
   lastGpsFixAt:0,getLocationSettings(){return {follow_map:true}},
   setRemoteMarkerPreferred(){}
  },
  HH_GUARDIAN_LIVE_V785:{
   authenticated:true,familyAuthorized:true,boundProfile:'monika',
   getClient(){return {from(){return {select(){return this},
    eq(){assert.fail('Supabase GPS read forbidden')},
    maybeSingle(){assert.fail('Supabase GPS read forbidden')}
   }}}}
  },
  HH_GUARDIAN_GPS_ROUTER_V1177:{
   connected(){return true},
   async read(k){lookup.push(k);if(first){first=false;return new Promise(resolve=>{pending=resolve})}return {status:'ok',data:k==='monika'?posM:posZ}}
  },
  maplibregl:{Marker:class{
   constructor({element}){this.el=element;created.push(this)}
   setLngLat(p){this.pos=p;return this}addTo(){return this}
   remove(){removed.push(this)}
  }},
  addEventListener(k,fn){events[k]=fn},
  setInterval(){return 1},setTimeout(fn){fn();return 1}
 };
 const d={readyState:'complete',hidden:false,
  getElementById(){return {addEventListener(){},textContent:''}},
  createElement(){return {className:'',dataset:{},setAttribute(){},append(){},appendChild(){},addEventListener(){}}},
  addEventListener(){}};
 w.document=d;
 vm.runInNewContext(read('guardian-profile-follow-v837.js'),{window:w,Date,Number,Math,Promise,Object});
 const api=w.HH_GUARDIAN_PROFILE_FOLLOW_V837;
 await Promise.resolve();
 assert.deepEqual(lookup,['monika']);
 store['hh-profile']='z';
 events.storage({key:'hh-profile'});
 assert.equal(api.ready,false);
 pending({status:'ok',data:posM});
 for(let n=0;n<8;n++)await new Promise(setImmediate);
 assert.deepEqual(lookup,['monika','zsolt'],'queued refresh must use new active profile');
 assert.equal(created.length,1,'only the NEW profile gets a portrait');
 assert.equal(created[0].el.className.includes('guardian-selected-profile-position-v837'),true);
 assert.ok(maps.length>=1,'automatic Follow focuses the new profile');
 assert.deepEqual(Array.from(maps.at(-1).center),[19.12,47.59]);
 assert.equal(removed.length,0,'no old profile pin appears');
});

test('v839 keeps automatic follow and single-marker handoff limited to GPS JS without visual regressions',()=>{
 const html=read('index.html'),guardian=read('guardian.js'),
   controller=read('guardian-profile-follow-v837.js');
 assert.match(html,/guardian\.js\?v=1171-cross-profile-owner-preservation[^"]*&handoff=839/);
 assert.match(html,/guardian-profile-follow-v837\.js\?v=1181-stable-selected&native=156&router=1177&owner=v1174&last-known=1196/);
 assert.match(guardian,/remote\?\.onLocalGpsFix\?\.\(\)/);
 assert.match(guardian,/setRemoteMarkerPreferred\(remotePreferred\)/);
 assert.match(guardian,/hh-guardian-map-ready-v839/);
 assert.match(controller,/rerun=true/);
 assert.match(controller,/if\(rerun\)\{rerun=false;w\.setTimeout\?\.\(refresh,0\)\}/);
 assert.match(controller,/if\(!current\(\)\)\{[\s\S]*?if\(marker&&\(!lastKnownVisible\|\|!retainLastKnown\(selected\(\),[^)]*\)\)\)clearMarker\(\);[\s\S]*?return false;/);
 assert.match(controller,/hh-guardian-map-ready-v839/);
 assert.match(controller,/revision:'863'/);
 assert.match(html,/guardian-profile-foreground-v838\.css/);
 assert.match(html,/guardian-attribution-dot-v834\.css/);
 assert.match(html,/guardian-zoom-center-v835\.css/);
 assert.match(html,/guardian-origin-search-v836\.css/);
 assert.doesNotMatch(controller,/navigator\.geolocation|watchPosition|getCurrentPosition|\.upsert\(|\.delete\(|\bsetItem\(|\bupload\(/);
});

test('v850 measured GPS speed is shown only for fresh, valid, accurate owner fixes',()=>{
 const now=Date.now();
 const valid={...sample('monika','HH One Native GPS',1200),speed_kmh:12.4};
 assert.equal(follow.snapshot(valid,'monika',now).speedKmh,12.4);
 assert.equal(follow.snapshot({...valid,accuracy_m:40},'monika',now).speedKmh,12.4);
 assert.equal(follow.snapshot({...valid,accuracy_m:40.1},'monika',now).speedKmh,null);
 for(const speed of [null,undefined,-1,201,Infinity,NaN,'12']){
  assert.equal(follow.snapshot({...valid,speed_kmh:speed},'monika',now).speedKmh,null,
   'invalid speed '+String(speed)+' must not be displayed');
 }
 assert.equal(follow.snapshot(valid,'zsolt',now),null,'profile boundary');
 assert.equal(follow.snapshot({...valid,updated_at:new Date(now-90000).toISOString()},'monika',now),null,'stale fix');
 assert.equal(follow.snapshot({...valid,source:'Family Live',updated_at:new Date(now-22000).toISOString()},'monika',now),null,'stale browser fix');
 assert.equal(follow.snapshot({...valid,accuracy_m:120},'monika',now),null,'unreliable fix');
 assert.equal(follow.speedState(false,5.01).visible,true);
 assert.equal(follow.speedState(false,5).visible,false,'show strictly >5');
 assert.equal(follow.speedState(false,4.9).visible,false);
 assert.equal(follow.speedState(true,4.9).visible,true,'hysteresis prevents jitter');
 assert.equal(follow.speedState(true,4).visible,true,'hide strictly <4');
 assert.equal(follow.speedState(true,3.99).visible,false);
 assert.equal(follow.speedState(true,0).visible,false);
 assert.equal(follow.speedState(true,null).visible,false);
 assert.equal(follow.speedState(true,NaN).visible,false);
 assert.equal(follow.speedState(true,Infinity).visible,false);
 assert.equal(follow.speedState(true,'20').visible,false);
 assert.equal(follow.speedState(true,12.6).rounded,13);
 assert.equal(follow.speedVersion,'862');
});
test('v850 premium speed bubble exists only by followed photo; no cloned figure or location permissions',()=>{
 const html=read('index.html'),css=read('guardian-speed-glass-v850.css'),
  code=read('guardian-profile-follow-v837.js');
 assert.match(html,/guardian-speed-glass-v850\.css\?v=851-attached-name-dropdown/);
 assert.match(html,/guardian-profile-follow-v837\.js\?v=1181-stable-selected&native=156&router=1177&owner=v1174&last-known=1196/);
 assert.match(css,/#guardianMap \.guardian-selected-profile-position-v837/);
 assert.match(css,/\[data-guardian-person="m"\]/);
 assert.match(css,/--hh-speed-glass-a:rgba\(226,105,201/);
 assert.match(css,/--hh-speed-glass-a:rgba\(45,133,204/);
 assert.match(css,/backdrop-filter:blur\(22px\)/);
 assert.match(css,/translateY\(-9px\)/);
 assert.match(css,/data-active="true"/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/pointer-events:none!important/);
 assert.doesNotMatch(css,/#guardianHHNav|guardian-hero|\.map-follow|\.map-3d|\.map-family/);
 assert.match(code,/className='hh-guardian-speed-glass-v850'/);
 assert.match(code,/label\.append\(name,transit,speed,details\)/);
 assert.match(code,/el\.append\(photo,label\)/);
 assert.match(css,/top:calc\(100% - 24px\)/,'speed grows BELOW existing name');
 assert.match(css,/height:19px!important/);
 assert.match(code,/relay\.read\(k\)/);
 assert.match(code,/const dbRead=Promise\.resolve\(\{data:null,error:null\}\)/);
 assert.doesNotMatch(code,/readSharedLocation\(|\.from\('hh_guardian_live_locations'\)/);
 assert.doesNotMatch(code,/geolocation\.getCurrentPosition|navigator\.geolocation|\.upsert\(|\.upload\(|\.delete\(|setItem\(/);
});
test('v850 follows Monika with a real dropdown speed chip and hides it below 4 km/h',async()=>{
 const events={},markers=[],removed=[],nodes=[],store={'hh-profile':'m'};
 let real={...sample('monika','HH One Native GPS',1000),speed_kmh:12.2};
 const mk=(tag)=>{const el={tag,className:'',textContent:'',attrs:{},dataset:{},children:[],
  setAttribute(k,v){this.attrs[k]=v},append(...x){this.children.push(...x)},
  appendChild(x){this.children.push(x)},addEventListener(){}};nodes.push(el);return el};
 const doc={readyState:'complete',hidden:false,
  getElementById(){return {textContent:'',addEventListener(){}}},
  createElement:mk,addEventListener(k,fn){events['doc:'+k]=fn}};
 const win={document:doc,
  localStorage:{getItem(k){return store[k]||null}},
  HH_GOLDEN_AVATARS_V529:{m:'monika.jpg',z:'zsolt.jpg'},
  HH_GUARDIAN_V761:{map:{getZoom(){return 15},easeTo(){}},
   lastGpsFixAt:0,getLocationSettings(){return {follow_map:false}},
   setRemoteMarkerPreferred(){}},
  HH_GUARDIAN_LIVE_V785:{authenticated:true,familyAuthorized:true,boundProfile:'monika',
   getClient(){return {from(){return {select(){return this},eq(){return this},
    async maybeSingle(){return {data:null,error:null}}}}}}},
  HH_GUARDIAN_GPS_ROUTER_V1177:{connected(){return true},async read(k){
    return {status:'ok',data:k==='monika'?real:null}}},
  maplibregl:{Marker:class{
   constructor({element}){this.element=element;markers.push(this)}
   setLngLat(){return this}addTo(){return this}remove(){removed.push(this)}
  }},
  addEventListener(k,fn){events[k]=fn},
  setTimeout(fn){fn()},setInterval(){return 1}
 };
 vm.runInNewContext(read('guardian-profile-follow-v837.js'),{window:win,Date,Number,Math,Promise,Object});
 const controller=win.HH_GUARDIAN_PROFILE_FOLLOW_V837.start();
 const settle=async()=>{for(let j=0;j<7;j++)await new Promise(setImmediate)};
 await settle();
 await controller.refresh();await settle();
 assert.equal(markers.length,1,'existing profile marker, no second marker');
 const marker=markers[0].element;
 assert.ok(marker.children.some(c=>c.className==='guardian-position-photo'));
 const label=marker.children.find(c=>c.className==='guardian-position-label');
 assert.ok(label,'existing nametag preserved');
 const name=label.children.find(c=>c.className==='hh-guardian-speed-name-v851');
 assert.equal(name?.textContent,'Mónika');
 const chip=label.children.find(c=>c.className==='hh-guardian-speed-glass-v850');
 assert.ok(chip,'speed descends from existing name, not a floating second tag');
 assert.equal(marker.children.length,2,'one portrait + one expandable nametag');
 assert.equal(chip.attrs['data-active'],'true');
 assert.equal(chip.children.find(c=>c.className==='hh-guardian-speed-reading-v850').textContent,'12 km/h');
 real={...real,updated_at:new Date().toISOString(),speed_kmh:4.5};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'true','4–5 holds the prior state');
 assert.equal(chip.children[1].textContent,'5 km/h');
 real={...real,updated_at:new Date().toISOString(),speed_kmh:3.9};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'false');
 assert.equal(chip.children[1].textContent,'');
 real={...real,updated_at:new Date().toISOString(),speed_kmh:5};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'false','exactly 5 remains hidden');
 real={...real,updated_at:new Date().toISOString(),speed_kmh:8};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'true');
 real={...real,updated_at:new Date().toISOString(),speed_kmh:null};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'false','missing data hides immediately');
 real={...real,updated_at:new Date(Date.now()-31000).toISOString(),speed_kmh:24};
 await controller.refresh();await settle();
 assert.equal(chip.attrs['data-active'],'false','expired speed hidden while portrait remains valid');
 assert.equal(markers.length,1,'no additional marker for the speed');
 store['hh-profile']='z';events.storage({key:'hh-profile'});
 assert.ok(removed.length>=1,'profile swap immediately removes old speed chip and GPS marker');
 await settle();
 assert.equal(win.HH_GUARDIAN_PROFILE_FOLLOW_V837.ready,false);
});
