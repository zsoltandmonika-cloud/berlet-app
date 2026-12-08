/* Smart Arrival v799: original Family Guard URL includes live BKK by default.
 * Uses the authenticated Family Live session and verified BKK server snapshots.
 * The v794 route selectors, Buddy, and private GPS remain unchanged.
 */
(function(w,d){
'use strict';
if(new URLSearchParams(w.location.search).get('hhLivePilot')==='off')return;
const sh9AllMode=new URLSearchParams(w.location.search).get('sh9Transit')==='1';
const validator=w.HH_BKK_LIVE_V793;
const renderer=w.HH_BKK_LIVE_MAP_V793;
const mapApi=w.HH_GUARDIAN_V761;
const auth=w.HH_GUARDIAN_LIVE_V785;
const cfg=w.HH_CENTRAL_VAULT;
const holder=d.getElementById('hhTransitPanel');
if(!holder)return;
const p=d.createElement('p');
p.id='hhBkkLiveStatusV793';
p.setAttribute('role','status');
p.setAttribute('aria-live','polite');
p.style.cssText='font:700 14px/1.45 system-ui;color:#f1fbff;padding:12px 14px;margin:0 0 12px;border:1px solid #78c5f6;border-radius:12px;background:#114879;box-shadow:0 5px 18px #001b3655;';
p.textContent='🚍 BKK élő helyzet · Kapcsolat ellenőrzése…';
const bar=d.createElement('div');
bar.id='hhBkkLiveBarV796';
bar.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;padding:9px 10px;border:1px solid #78c5f6;border-radius:12px;background:#114879;';
p.style.cssText='flex:1 1 175px;font:700 13px/1.45 system-ui;color:#f1fbff;margin:0;padding:0;box-shadow:none;border:0;background:none;';
const focusButton=d.createElement('button');
focusButton.type='button';
focusButton.id='hhBkkFocusV796';
focusButton.hidden=true;
focusButton.tabIndex=-1;
focusButton.setAttribute('aria-hidden','true');
focusButton.textContent='Élő jármű mutatása ↗';
focusButton.style.cssText='min-height:44px;padding:8px 12px;border-radius:10px;border:1px solid #8ceaff;background:#1a81bd;color:white;font:750 13px system-ui;cursor:pointer;';
bar.append(p,focusButton);
// Family Guard + SH9 tablet monitor: reuse the EXISTING Google identity.
// Neither entry point activates local GPS sharing.
const loginButton=d.createElement('button');
if(loginButton){
 loginButton.id='hhSh9FamilyLiveLoginV949';
 loginButton.type='button';
 loginButton.className='sh9-family-live-login-v949';
 loginButton.textContent='🔐 Family Live bejelentkezés';
 loginButton.setAttribute('aria-label','Google-belépés a Family Live élő BKK-járműadataihoz');
 loginButton.hidden=true;
 const header=d.getElementById('sh9TransitHeaderV927');
 const controls=d.getElementById('sh9AllVehiclesControlsV928');
 if(sh9AllMode&&header&&controls)header.insertBefore(loginButton,controls);
 else bar.append(loginButton);
}
holder.prepend(bar);
if(!validator||!renderer||!mapApi||!auth||!cfg||!cfg.supabaseUrl){
 p.textContent='⚠️ BKK élő helyzet · A szükséges modul még nem töltődött be. Frissítsd a lapot.';
 return;
}
let polling=null;
let sh9AllEnabled=true;
let inFlight=false,sh9Abort=null,lastSh9RequestAt=0;
let sh9OverviewSet=false,lastSh9Bbox=null,lastSh9WasEmpty=false;
let lastVehicles=[];
let lastVerified=null;
let lastSourceSnapshot=null; // validated, UNFILTERED BKK response; redraw never refetches

const SMART_MATCH_FYI_KEY='hh-bkk-smart-match-fyi-v937';
// Only public BKK stop predictions cross the same-origin page boundary.
// Never store a token, phone/GPS coordinates or another person's travel plan.
function publishSmartMatchSnapshot(snapshot){
 w.HH_BKK_SMART_MATCH_SNAPSHOT_V1=snapshot;
 try{
  if(snapshot)w.localStorage.setItem(SMART_MATCH_FYI_KEY,JSON.stringify(snapshot));
  else w.localStorage.removeItem(SMART_MATCH_FYI_KEY);
 }catch(_){/* Cross-page cache is optional; the same-page bridge is independent. */}
 w.dispatchEvent(new Event('hh-smart-match-predictions-updated-v1'));
}
function shareSmartMatchPredictions(payload){
 try{
  const stamp=Date.parse(payload?.delayGeneratedAt||'');
  const now=Date.now();
  const delayFresh=Number.isFinite(stamp)&&stamp<=now+10000&&now-stamp<90000&&Array.isArray(payload?.stopPredictions);
  const vehicleStamp=Date.parse(payload?.generatedAt||'');
  const vehicleProgress=Number.isFinite(vehicleStamp)&&vehicleStamp<=now+10000&&now-vehicleStamp<90000&&
   Array.isArray(payload.vehicleProgress)&&payload.vehicleProgress.length<=400?
   payload.vehicleProgress.filter(p=>p&&p.routeKey==='bus:260'&&
    typeof p.stopId==='string'&&/^[A-Za-z0-9_-]{2,30}$/.test(p.stopId)&&
    typeof p.tripId==='string'&&p.tripId.length>0&&p.tripId.length<=160&&
    typeof p.vehicleId==='string'&&p.vehicleId.length>0&&p.vehicleId.length<=160&&
    Number.isSafeInteger(p.scheduledMs)&&Math.abs(p.scheduledMs-now)<=7200000&&
    Number.isSafeInteger(p.observedMs)&&p.observedMs<=now+10000&&now-p.observedMs<90000&&
    ['approaching','passed'].includes(p.progress)).map(p=>({
     routeKey:p.routeKey,stopId:p.stopId,tripId:p.tripId,vehicleId:p.vehicleId,
     scheduledMs:p.scheduledMs,observedMs:p.observedMs,progress:p.progress
   })):[];
  if(!delayFresh&&!vehicleProgress.length){publishSmartMatchSnapshot(null);return}
  const keys=new Set(['bus:260','tram:17','tram:19','tram:41']);
  function sanitize(rows,limit){
  const valid=[];
  for(const p of rows){
   if(!p||!keys.has(p.routeKey)||typeof p.stopId!=='string'||
    !/^(?:BKK_)?[A-Za-z0-9_-]{2,30}$/.test(p.stopId)||
    !Number.isSafeInteger(p.scheduledMs)||!Number.isSafeInteger(p.predictedMs)||
    !Number.isInteger(p.delaySeconds)||p.delaySeconds< -1800||p.delaySeconds>7200||
    p.predictedMs<now-180000||p.predictedMs>now+7200000||
    Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)>30000||
    p.asOf!==payload.delayGeneratedAt||
    (p.delayPrecision!==undefined&&p.delayPrecision!=='minute'))continue;
   valid.push({routeKey:p.routeKey,stopId:p.stopId,scheduledMs:p.scheduledMs,
    predictedMs:p.predictedMs,delaySeconds:p.delaySeconds,asOf:p.asOf,
    ...(p.delayPrecision==='minute'?{delayPrecision:'minute'}:{})});
   if(valid.length>=limit)break;
  }
  return valid;
  }
  const valid=delayFresh?sanitize(payload.stopPredictions,1800):[];
  const vehicleRows=delayFresh?sanitize(Array.isArray(payload.vehiclePredictions)?payload.vehiclePredictions:[],400).filter(p=>p.routeKey==='bus:260'&&p.delayPrecision==='minute'):[];
  if(!valid.length&&!vehicleRows.length&&!vehicleProgress.length){publishSmartMatchSnapshot(null);return}
  publishSmartMatchSnapshot({
   schemaVersion:1,source:'BKK Zrt., CC BY 4.0',
   generatedAt:delayFresh?payload.delayGeneratedAt:payload.generatedAt,rows:valid,vehicleRows,vehicleProgress
  });
 }catch(_){publishSmartMatchSnapshot(null)}
}

// Live map visibility is a presentation toggle, not a change to BKK polling.
let liveVisible=true;
function updateLiveButton(){
 // Legacy conditional toggle superseded by unified Watchlist Mutasd/Elrejt.
 // Keep the DOM node for compatibility, but never expose a second live button.
 focusButton.hidden=true;
 focusButton.tabIndex=-1;
 focusButton.setAttribute('aria-hidden','true');
 if(sh9AllMode)return;
 focusButton.textContent=liveVisible?'Ne mutasd élő járműveket':'Mutasd élő járműveket';
 focusButton.setAttribute('aria-pressed',String(liveVisible));
 focusButton.setAttribute('aria-label',focusButton.textContent);
}
// The editable BKK Watchlist is the visible source of truth. Legacy transit
// selections live in another browser storage key; after HH One WebView/Edge
// changes they can disagree and incorrectly hide valid live vehicle positions.
function favoriteKeys(){
 const catalog=w.HH_BKK_CATALOG_V801;
 if(catalog&&Array.isArray(catalog.favoriteIds))return catalog.favoriteIds.slice(0,150);
 return (w.HH_GUARDIAN_TRANSIT_V790?.selected||[]).filter(id=>['260','17','19'].includes(id))
  .map(id=>id==='260'?'bus:260':'tram:'+id);
}
function watchedLines(){
 const catalog=w.HH_BKK_CATALOG_V801;
 const profile=catalog&&catalog.activeProfile==='monika'?'monika':'zsolt';
 const filter=w.HH_BKK_LIVE_PER_LINE_V909;
 return favoriteKeys().filter(key=>!filter||filter.enabled(key,profile));
}
function routeKeyForVehicle(v){
 if(typeof v.routeKey==='string')return v.routeKey;
 return v.routeId==='260'?'bus:260':['17','19','1','41'].includes(v.routeId)?'tram:'+v.routeId:null;
}
function toggleLive(){
 if(!lastVehicles.length||!mapApi.map||!lastVerified)return;
 if(liveVisible){
  liveVisible=false;renderer.clear(mapApi.map);updateLiveButton();return;
 }
 if(!renderer.render(mapApi.map,lastVerified)){
  status('az élő járműréteg még nem áll készen');return;
 }
 liveVisible=true;updateLiveButton();
 renderer.focus(mapApi.map,lastVehicles);
 const mapElement=d.getElementById('guardianMap');
 if(mapElement&&mapElement.scrollIntoView)mapElement.scrollIntoView({behavior:'smooth',block:'center'});
}
focusButton.addEventListener('click',toggleLive);
function status(message){
 p.textContent='🚍 BKK élő helyzet · '+message;
 if(sh9AllMode){
  const head=d.getElementById('sh9TransitStatusV927');
  if(head)head.textContent='BKK-adatkapcsolat · '+message;
  // SH9 v930 intentionally reveals the compact data-status line. Preserve
  // verified vehicle counts written by the overlay; only explain blockers.
  if(/bejelentkezés|nem érhető el|nem elérhető|hiba|elavult|takarékos mód|nem ellenőrizhető/i.test(message)){
   const visible=d.getElementById('sh9AllVehiclesStatusV928');
   if(visible)visible.textContent='⚠️ BKK Live · '+message;
  }
 }
}
function showLogin(needed){if(loginButton)loginButton.hidden=!needed;}
if(loginButton)loginButton.addEventListener('click',async()=>{
 if(loginButton.disabled)return;
 const client=auth.getClient&&auth.getClient();
 if(!client){status('Family Live bejelentkezés nem elérhető');return;}
 loginButton.disabled=true;
 loginButton.textContent='🔐 Google-belépés megnyitása…';
 try{
  // Preserve the original, already configured OAuth redirect path. A temporary
  // same-tab navigation hint restores ?sh9Transit=1 on the return page.
  if(sh9AllMode)try{w.sessionStorage?.setItem('hh-sh9-family-login-return-v949','1')}catch(_){}
  const {error}=await client.auth.signInWithOAuth({
   provider:'google',options:{redirectTo:w.location.origin+w.location.pathname}
  });
  if(error)throw error;
 }catch(e){
  if(sh9AllMode)try{w.sessionStorage?.removeItem('hh-sh9-family-login-return-v949')}catch(_){}
  loginButton.disabled=false;
  loginButton.textContent='🔐 Family Live bejelentkezés';
  status('Google-belépés nem indult: '+(e?.message||'kapcsolati hiba'));
 }
});
function clear(){
 publishSmartMatchSnapshot(null);
 lastVehicles=[];lastVerified=null;lastSourceSnapshot=null;
 updateLiveButton();
 if(sh9AllMode){
  if(typeof w.CustomEvent==='function')w.dispatchEvent(new w.CustomEvent('hh-sh9-all-live-clear-v928'));
  return;
 }
 if(mapApi.map)renderer.clear(mapApi.map);
}
// Per-line button changes redraw the ALREADY VERIFIED response, not a new API request.
function renderLiveFromSnapshot(parsed){
 const wanted=new Set(watchedLines());
 const active={...parsed,vehicles:parsed.vehicles.filter(v=>wanted.has(routeKeyForVehicle(v)))};
 if(liveVisible&&!renderer.render(mapApi.map,active)){
  lastVehicles=[];lastVerified=null;updateLiveButton();
  status('a térképréteg betöltésére várunk');return;
 }
 if(!liveVisible&&mapApi.map)renderer.clear(mapApi.map);
 lastVehicles=active.vehicles;
 lastVerified=active;
 updateLiveButton();
 if(!wanted.size){
  status('Nincs kijelölt, élő járműveket mutató kedvenc járat.');
 }else if(!active.vehicles.length){
  status([...wanted].join(', ')+' · nincs friss, ellenőrzött járműpozíció. Az adatkapcsolat működik, de nem rajzolunk kitalált buszokat.');
 }else{
  const count=active.vehicles.filter(v=>Number.isInteger(v.delaySeconds)).length;
  const source=parsed.delayCoverage;
  const hint=source&&!source.feedAvailable?' · BKK késésadat-forrás nem elérhető':
   source&&count===0?' · a BKK nem adott párosítható késésadatot':'';
  status(active.vehicles.length+' friss jármű · '+count+' ellenőrzött késésjelzés'+hint+
   ' · '+new Date(parsed.generatedAt).toLocaleTimeString('hu-HU'));
 }
}
function visibleBBox(){
 if(!sh9AllMode)return null;
 const activeMap=mapApi.map;
 // The normal Family Guard starts with a close-up map.  SH9's "ALL BKK"
 // entrance needs a CITY overview; a tiny 400-metre bbox is often empty.
 // Only on the dedicated SH9 route, once, after MapLibre is ready.
 if(!sh9OverviewSet&&activeMap?.jumpTo){
  if(typeof activeMap.loaded==='function'&&!activeMap.loaded())return null;
  sh9OverviewSet=true;
  activeMap.jumpTo({center:[19.0467,47.5060],zoom:11.6,pitch:0,bearing:0});
 }
 const bounds=activeMap?.getBounds?.();
 if(!bounds)return null;
 const west=Number(bounds.getWest?.()),east=Number(bounds.getEast?.());
 const south=Number(bounds.getSouth?.()),north=Number(bounds.getNorth?.());
 if(![west,east,south,north].every(Number.isFinite))return null;
 const values=[Math.max(16,west),Math.max(45,south),Math.min(23,east),Math.min(49,north)];
 if(values[0]>=values[2]||values[1]>=values[3])return null;
 return values.map(v=>v.toFixed(5)).join(',');
}
async function poll(force=false){
 if(inFlight||d.hidden||(sh9AllMode&&!sh9AllEnabled))return;
 const bbox=sh9AllMode?visibleBBox():null;
 if(sh9AllMode&&!bbox)return; // Initial MapLibre layout has no viewport yet; do not show a warning or poll.
 // Bound even repeated manual taps to ONE server request per 45 seconds.
 if(sh9AllMode&&Date.now()-lastSh9RequestAt<45000){
  // A previous EMPTY viewport must not trap the user in the old area.
  // One user-initiated refresh of a DIFFERENT bbox is allowed after 8 s.
  const movedFromEmpty=force&&lastSh9WasEmpty&&bbox!==lastSh9Bbox&&
   Date.now()-lastSh9RequestAt>=8000;
  if(!movedFromEmpty){
   const remaining=Math.max(1,Math.ceil((45000-(Date.now()-lastSh9RequestAt))/1000));
   status('takarékos mód: új BKK-lekérdezés '+remaining+' mp múlva · a térképen az utolsó ellenőrzött pozíciók maradnak');return;
  }
 }
 if(sh9AllMode){lastSh9RequestAt=Date.now();lastSh9Bbox=bbox;}
 inFlight=true;
 try{
  const client=auth.getClient&&auth.getClient();
  if(!client){showLogin(false);status('a HealthHub bejelentkezés nem érhető el');clear();return}
  const {data:{session}}=await client.auth.getSession();
  if(!session||!session.access_token){
   showLogin(true);
   status(sh9AllMode?'Családi Google-belépés szükséges az élő BKK-adatokhoz. Használd a fenti bejelentkezés gombot.':
    'Family Live bejelentkezés szükséges az élő BKK-járművekhez. Koppints a bejelentkezés gombra.');
   clear();return
  }
  showLogin(false);
  const url=cfg.supabaseUrl.replace(/\/$/,'')+'/functions/v1/hh-bkk-live-v793-preview?'+
   (sh9AllMode?'all=1&bbox='+encodeURIComponent(bbox):'routes='+encodeURIComponent(favoriteKeys().join(',')))+'&predictions=1&smartMatch=1';
  const abort=sh9AllMode&&w.AbortController?new w.AbortController():null;
  if(abort)sh9Abort=abort;
  const res=await w.fetch(url,{method:'GET',cache:'no-store',...(abort?{signal:abort.signal}:{}),headers:{
   'Authorization':'Bearer '+session.access_token,'apikey':cfg.publishableKey,'Accept':'application/json'
  }});
  const data=await res.json().catch(()=>null);
  if(!res.ok){if(res.status===401)showLogin(true);clear();status(res.status===503?'BKK-adat jelenleg nem elérhető':res.status===401?'Bejelentkezés szükséges':'Kapcsolati hiba ('+res.status+')');return}
  const parsed=sh9AllMode?validator.validate(data,Date.now(),3500):validator.validate(data);
  if(!parsed.ok){clear();status('az élő adat elavult vagy nem ellenőrizhető');return}
  shareSmartMatchPredictions(data);
  if(sh9AllMode){
   if(!sh9AllEnabled||d.hidden)return;
   // A dedicated clustered MapLibre source draws every verified BKK vehicle
   // using the SAME authenticated snapshot. Never change normal Watchlist markers.
   lastSourceSnapshot=parsed;
   lastSh9WasEmpty=parsed.vehicles.length===0;
   if(!d.hidden&&typeof w.CustomEvent==='function')
    w.dispatchEvent(new w.CustomEvent('hh-sh9-all-live-v928',{
     detail:{generatedAt:parsed.generatedAt,vehicles:parsed.vehicles,
      delayCoverage:parsed.delayCoverage,truncated:data.truncated===true}
    }));
   status(parsed.vehicles.length+' hiteles, friss jármű · SH9 teljes térképréteg'+
    (data.truncated===true?' · korlátozott adatcsomag':'')+' · '+
    new Date(parsed.generatedAt).toLocaleTimeString('hu-HU'));
   return;
  }
  // Keep the verified BKK vehicle stream separate from profile GPS.
  // Buddy only sees validated snapshots already obtained via the
  // authenticated Family Live request. No additional network or location sharing.
  if(!d.hidden&&typeof w.CustomEvent==='function'){
   w.dispatchEvent(new w.CustomEvent('hh-bkk-live-verified-v815',{
    detail:{vehicles:parsed.vehicles,generatedAt:parsed.generatedAt}
   }));
  }
  lastSourceSnapshot=parsed;
  renderLiveFromSnapshot(parsed);
 }catch(_){clear();status('az adatkapcsolat pillanatnyilag nem elérhető')}
 finally{inFlight=false;sh9Abort=null}
}
function start(){if(polling!==null)return;poll();polling=w.setInterval(poll,sh9AllMode?60000:15000)}
function stop(){
 if(sh9AllMode){try{sh9Abort?.abort()}catch(_){ }sh9Abort=null;}
 if(polling!==null){w.clearInterval(polling);polling=null}
 clear();
}
d.addEventListener('visibilitychange',()=>{if(d.hidden)stop();else start()});
// A Watchlist editor changes favorites, not the old hidden map checkboxes.
// Re-evaluate immediately instead of leaving stale vehicle markers visible.
w.addEventListener('hh-bkk-watchlist-v814-changed',()=>{
 if(sh9AllMode||d.hidden)return;
 clear();
 poll();
});
// Toggle ONE route's vehicles without requesting another BKK snapshot.
w.addEventListener('hh-bkk-live-per-line-v909-changed',()=>{
 if(sh9AllMode||d.hidden||!lastSourceSnapshot)return;
 renderLiveFromSnapshot(lastSourceSnapshot);
});
// A SH9-only display toggle also stops ALL extra traffic while switched off.
if(sh9AllMode)w.addEventListener('hh-sh9-all-live-enabled-v928',e=>{
 const enabled=e?.detail?.enabled===true;
 if(enabled===sh9AllEnabled)return;
 sh9AllEnabled=enabled;
 if(enabled&&!d.hidden)start();
 else stop();
});
// User-only refresh; moving/zooming never creates another network request.
if(sh9AllMode)w.addEventListener('hh-sh9-all-live-refresh-v928',()=>{
 if(!d.hidden&&sh9AllEnabled)poll(true);
});
// The map UI may mount after the first authenticated response.
// Replay the in-memory verified snapshot, never fetch again just to repaint.
if(sh9AllMode)w.addEventListener('hh-sh9-all-live-ready-v929',()=>{
 if(d.hidden||!sh9AllEnabled)return;
 if(lastSourceSnapshot&&typeof w.CustomEvent==='function'){
  w.dispatchEvent(new w.CustomEvent('hh-sh9-all-live-v928',{
   detail:{generatedAt:lastSourceSnapshot.generatedAt,
    vehicles:lastSourceSnapshot.vehicles,truncated:false}
  }));
 }else if(!inFlight&&lastSh9RequestAt===0)poll();
});
w.addEventListener('pagehide',stop);
start();
})(window,document);
