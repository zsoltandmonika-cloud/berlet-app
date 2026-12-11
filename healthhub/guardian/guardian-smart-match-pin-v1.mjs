/* Family Guard Smart Match pinned shortcut V1.
 * Read-only, isolated from Family Live GPS and real-time BKK controllers.
 * Uses the exact same origin and localStorage as Smart Match, not a cloud sync.
 * Timetable times are official static BKK GTFS only, NEVER live departures.
 */
const STORAGE="sh9-smart-match-templates-v1-m";
const ACTIVE="sh9-smart-match-active-pin-v1-m";
// Zsolt has an independent local library and pin; never read Mónika keys for him.
const Z_STORAGE="sh9-smart-match-templates-v1-z";
const Z_ACTIVE="sh9-smart-match-active-pin-v1-z";
const CITRONELLA_DEFAULT_APPLIED="hh-smart-match-citronella-default-v2-m";
const FULL="/berlet-app/healthhub/guardian/smart-260-connect/";
import {HOME as MONIKA_DEFAULT,DEFAULT as OFFICE_TO_HOME,REVERSE as HOME_TO_OFFICE,compute,bus260DirectionForTemplate,full260Timetable,pair260Connections} from "./smart-260-connect/core.mjs?v=20261210-dynamic-connection";
import {chooseLocation,routePair} from "./guardian-smart-location-family-v2.mjs?v=2";
import {readDepartureFocus,focusKey} from "./smart-match-departure-focus-v1.mjs?v=1";
import {selectSmartMatchDeparture} from "./smart-match-departure-retention-v1.mjs?v=6-elastic-guard";
import {matchElasticPrediction} from "./smart-match-elastic-timing-v1.mjs?v=1";
import {dist} from "./smart-260-connect/core.mjs?v=20261210-dynamic-connection";
import {BOARDING_KEY,readConfirmedLeg,boardingGraceCandidate,followingLeg,selectKolosyBoarding} from "./smart-match-boarding-lock-v1.mjs?v=4";
import {isWorkboundBus,selectWorkboundOnward,selectHomeboundOnward} from "./smart-match-dynamic-connection-v1.mjs?v=2";
import {FAMILY_KEY,STUDIO_SESSION_KEY,isStudioId,journeyKey,loadStudioCurrentLeg,verifyStudioSelection,familyRoute,familyProgress,familyLeg,advanceFamily,familyDay,familyDepartureRows,nextFamilyVehicle} from "./smart-match-studio/schema-runtime-v1.mjs?v=1";
import {readStudioTemplate} from "./smart-match-studio/schema-tracker-bridge-v1.mjs?v=1";
import {quickPairTarget} from "./smart-match-studio/studio-quick-pair-v1.mjs?v=1";
import {LIBRARY_KEY as STUDIO_LIBRARY_KEY} from "./smart-match-studio/schema-library-v1.mjs?v=1";
const HOST_ID="hhSmartMatchPinV1";
const TRANSFER_KEY="hh-smart-match-transfer-v1:m";
const WORK_TRANSFER_KEY="hh-smart-match-work-transfer-v1:m";
const AUTO_KEY="sh9-smart-location-switch-v1-m";
const SWITCH_ID="hhSmartLocationSwitchV1";
const holder=document.getElementById("hhTransitPanel");
const boardingParams=new URL(window.location.href).searchParams;
const boardingPilot=boardingParams.get("boardingPreview")!=="0"&&boardingParams.get("sh9Transit")!=="1"&&
 (boardingParams.get("boardingPreview")==="1"||document.documentElement.dataset.smartMatchBoarding==="on");
let familyCache=null,familyRequest=null;
const state={item:null,id:null,entries:[],day:null,loaded:null,loading:false,visible:false,lastLoadAt:0,
 autoId:null,autoPair:null,autoSince:0,pendingZone:null,pendingAt:0,pendingFixTs:0,confirmedZone:null,
 autoEnabled:true,savedActive:undefined,retainedDeparture:null,elasticInputs:new Map()};
// An explicit Family Guard reload re-arms Smart Location for Mónika.
// Normal navigation/back and in-page refresh preserve the manual override.
function restoreAutoEnabled(storage,navigationType,profile){
 try{
  if(navigationType==="reload"&&profile==="monika"){
   if(storage.getItem(AUTO_KEY)==="off")storage.removeItem(AUTO_KEY);
   return true;
  }
  return storage.getItem(AUTO_KEY)!=="off";
 }catch(_){return true}
}
const navigationType=globalThis.performance?.getEntriesByType?.("navigation")?.[0]?.type||
 (globalThis.performance?.navigation?.type===1?"reload":"navigate");
// A document reload is an explicit new journey. Normal clock ticks,
// prediction updates, visibility changes and history restoration are not resets.
function resetJourneyOnReload(){
 const profile=document.documentElement.dataset.guardianProfile;
 if(!boardingPilot||navigationType!=="reload"||!["m","z"].includes(profile)||window.__hhSmartMatchReloadResetV1)return;
 window.__hhSmartMatchReloadResetV1=true;
 try{
  const keys=[BOARDING_KEY+profile,FAMILY_KEY+profile,STUDIO_SESSION_KEY+profile,...(profile==="m"?[TRANSFER_KEY,WORK_TRANSFER_KEY]:[])];
  const hadJourney=keys.some(key=>sessionStorage.getItem(key)!==null);
  for(const key of keys)sessionStorage.removeItem(key);
  if(hadJourney)localStorage.removeItem(focusKey(profile));
 }catch(_){}
 state.retainedDeparture=null;
}
resetJourneyOnReload();
state.autoEnabled=restoreAutoEnabled(localStorage,navigationType,activeProfile());

if(holder)start();

function clock(ms){
 return new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(ms));
}
function budapestDay(ms){
 const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{
  timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"
 }).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 return [p.year,p.month,p.day].join("-");
}
function nextDay(day){
 const d=new Date(day+"T12:00:00Z");
 d.setUTCDate(d.getUTCDate()+1);
 return d.toISOString().slice(0,10);
}
function activeProfile(){
 return document.documentElement.dataset.guardianProfile==="m"?"monika":"zsolt";
}
function activeBoardingLock(){
 if(!boardingPilot||document.documentElement.dataset.shoQuietLuxury!=="on")return null;
 const profile=document.documentElement.dataset.guardianProfile;
 try{return readConfirmedLeg(JSON.parse(sessionStorage.getItem(BOARDING_KEY+profile)||"null"),profile,Date.now())}catch(_){return null}
}
// A manually confirmed homebound tram advances the recommendation, not the physical GPS state.
function isHomeboundTram(lock){return lock?.profile==="m"&&lock.routeId==="monika-260"&&lock.mode==="tram"&&["17","19","41"].includes(lock.line)}
function busTransferActive(){
 if(!boardingPilot||activeProfile()!=="monika"||document.documentElement.dataset.shoQuietLuxury!=="on")return false;
 const lock=activeBoardingLock();
 if(lock)return isHomeboundTram(lock);
 try{const x=JSON.parse(sessionStorage.getItem(TRANSFER_KEY)||"null"),now=Date.now();return x?.profile==="m"&&x.routeId==="monika-260"&&Number.isSafeInteger(x.at)&&x.at<=now&&now-x.at<4*3600000}catch(_){return false}
}
// A confirmed bus remains locked; its following tram is recomputed from the same route.
function workboundFollowing(lock){
 if(!isWorkboundBus(lock))return null;
 const now=Date.now();
 if(state.item?.id==="monika-home-to-office"&&state.loaded)
  return selectWorkboundOnward(lock,state.elasticInputs.values(),state.item,liveSnapshot(),now,dist);
 // The old itinerary is not an immediate departure board. Do not replay it on a feed outage.
 return null;
}
function workTransfer(){
 if(!boardingPilot||activeProfile()!=="monika"||document.documentElement.dataset.shoQuietLuxury!=="on")return null;
 const lock=activeBoardingLock();
 if(lock)return isWorkboundBus(lock)?lock:null;
 try{
  const x=readConfirmedLeg(JSON.parse(sessionStorage.getItem(WORK_TRANSFER_KEY)||"null"),"m",Date.now());
  return isWorkboundBus(x)?x:null;
 }catch(_){return null}
}
function renderBoardingLock(){
 const lock=activeBoardingLock();
 if(!lock||isHomeboundTram(lock)||isWorkboundBus(lock))return false;
 setView({status:"ready"});
 return true;
}
function readPin(){
 // Studio is selected explicitly via the existing profile-bound active pointer.
 // Missing/deleted Studio routes fail closed, never display a different journey.
 try{
  const owner=activeProfile(),id=localStorage.getItem(owner==="zsolt"?Z_ACTIVE:ACTIVE);
  if(isStudioId(id))return readStudioTemplate(localStorage,owner,id);
 }catch(_){}
 if(activeProfile()==="zsolt"){
  try{
   const raw=localStorage.getItem(Z_STORAGE),all=JSON.parse(raw||"null");
   if(!Array.isArray(all))return null;
   const items=all.filter(x=>x&&typeof x==="object"&&x.profile==="zsolt"&&
    typeof x.id==="string"&&/^[\w-]{1,90}$/.test(x.id)&&
    typeof x.title==="string"&&x.title.length<=100&&
    typeof x.targetRoute==="string"&&x.targetRoute.length<=20);
   const active=localStorage.getItem(Z_ACTIVE);
   return items.find(x=>x.id===active)||items.find(x=>x.pinned===true)||null;
  }catch(_){return null}
 }
 // Retain Mónika's original first-run migration and all manual pin choices.
 try{
  const raw=localStorage.getItem(STORAGE),a=JSON.parse(raw||"null");
  const items=Array.isArray(a)?a.filter(x=>x&&typeof x==="object"&&
   x.profile==="monika"&&typeof x.id==="string"&&/^[\w-]{1,90}$/.test(x.id)&&
   typeof x.title==="string"&&x.title.length<=100&&
   typeof x.targetRoute==="string"&&x.targetRoute.length<=20):[];
  // Migrate only superseded default walking durations in saved Mónika routes.
  // Guardian's mini card must agree with the full Smart Match pinned timeline.
  let travelTimeUpdated=false;
  for(const item of items){
   if((item.id==="home-citronella-260"||item.id==="monika-home-to-office")&&item.originWalkMin===6){
    item.originWalkMin=10;travelTimeUpdated=true;
   }
   if(item.id==="monika-home-to-office"){
    // Keep pinned Guardian calculation aligned with Smart Match full screen.
    if(!Array.isArray(item.targetRoutes)||
       ["17","19","41"].some(line=>!item.targetRoutes.includes(line))){
     item.targetRoutes=["17","19","41"];travelTimeUpdated=true;
    }
    if(item.maxWaitMin===3){item.maxWaitMin=5;travelTimeUpdated=true;}
   }
   if(item.id==="monika-260"){
    if(item.maxWaitMin===3){item.maxWaitMin=5;travelTimeUpdated=true;}
    if(item.destinationWalkMin==null){item.destinationWalkMin=10;travelTimeUpdated=true;}
    if(item.targetStop==="Bécsi út / Vörösvári út"){
     item.targetStop="Váradi utca";travelTimeUpdated=true;
    }
    if(item.transferStop==="Bécsi út / Vörösvári út"){
     item.transferStop="Váradi utca";travelTimeUpdated=true;
    }
    if(item.targetStop==="Váradi utca"&&item.targetAfterStop!=="Citronella utca"){
     item.targetAfterStop="Citronella utca";travelTimeUpdated=true;
    }
   }
  }
  if(travelTimeUpdated)try{localStorage.setItem(STORAGE,JSON.stringify(a))}catch(_){}
  let active=localStorage.getItem(ACTIVE);
  if(!localStorage.getItem(CITRONELLA_DEFAULT_APPLIED)){
   // Correct the previous rollout's mistaken "office" default exactly once.
   // Any route pinned AFTER this migration remains the user's explicit choice.
   if(!active){
    active="home-citronella-260";
    localStorage.setItem(ACTIVE,active);
   }
   localStorage.setItem(CITRONELLA_DEFAULT_APPLIED,"1");
  }
  if(busTransferActive())return items.find(x=>x.id==="monika-260")||OFFICE_TO_HOME;
  if(workTransfer())return items.find(x=>x.id==="monika-home-to-office")||HOME_TO_OFFICE;
  const pair=routePair(active);
  const desired=state.autoEnabled&&state.autoPair===pair?state.autoId:null;
  if(desired){
   const automatic=items.find(x=>x.id===desired);
   if(automatic)return automatic;
   if(desired==="monika-260")return OFFICE_TO_HOME;
   if(desired==="monika-home-to-office")return HOME_TO_OFFICE;
  }
  const preferred=active&&items.find(x=>x.id===active);
  // The active ID can be stored before the original sample library has
  // finished its first local save. These two known route templates are safe
  // immutable fallbacks; never substitute a different travel direction.
  if(preferred)return preferred;
  if(active==="monika-260")return OFFICE_TO_HOME;
  if(active==="monika-home-to-office")return HOME_TO_OFFICE;
  // When no reliable fix is available, keep the saved manual selection.
  return items.find(x=>x.id==="home-citronella-260")||MONIKA_DEFAULT;
 }catch(_){return MONIKA_DEFAULT}
}
// Quick reverse uses the same saved profile-bound route pair as the full page.
function quickReverseTarget(item){
 return quickPairTarget(item,activeProfile(),{
  readStudio:(profile,id)=>readStudioTemplate(localStorage,profile,id),
  readLegacy:(profile,id)=>{try{const list=JSON.parse(localStorage.getItem(profile==="monika"?STORAGE:Z_STORAGE)||"[]");return Array.isArray(list)?list.find(x=>x?.id===id&&x.profile===profile):null}catch(_){return null}},
  commuteFallback:(profile,id)=>profile==="monika"?(id===OFFICE_TO_HOME.id?OFFICE_TO_HOME:id===HOME_TO_OFFICE.id?HOME_TO_OFFICE:null):null
 });
}
let quickReversePending=false;
function quickReverseBlocked(item){return !!(activeBoardingLock()||(familyRoute(item)&&readFamilyProgress(item)?.boarded))}
function quickReverse(){
 if(quickReversePending||quickReverseBlocked(state.item))return;
 const target=quickReverseTarget(state.item);
 if(!target)return;
 const from=state.item.id,profile=target.profile,key=profile==="monika"?ACTIVE:Z_ACTIVE,code=profile==="monika"?"m":"z";
 function apply(verified){
  if(activeProfile()!==profile||state.item?.id!==from||quickReverseBlocked(state.item)||quickReverseTarget(state.item)?.id!==verified.id)return;
  try{
   if(profile==="monika"){sessionStorage.removeItem(TRANSFER_KEY);sessionStorage.removeItem(WORK_TRANSFER_KEY);}
   if(familyRoute(state.item)||familyRoute(verified)){sessionStorage.removeItem(FAMILY_KEY+code);sessionStorage.removeItem(STUDIO_SESSION_KEY+code);}
   localStorage.setItem(key,verified.id);
   if(profile==="monika")localStorage.setItem(AUTO_KEY,"off");
  }catch(_){return}
  if(profile==="monika"){syncSavedSelection();state.autoEnabled=false;state.autoId=null;state.confirmedZone=null;state.pendingZone=null;state.pendingFixTs=0;paintSwitch("KI · kézi irányváltás");}
  refresh({force:true});
 }
 if(isStudioId(target.id)){
  const pointer=localStorage.getItem(key);quickReversePending=true;
  void verifyStudioSelection(localStorage,profile,target.id).then(verified=>{
   if(localStorage.getItem(key)!==pointer)return;
   apply(verified);
  }).catch(()=>{const card=document.getElementById(HOST_ID);if(card)card.title="Az ellenirány menetrendje nem igazolt. Az aktív séma változatlan."}).finally(()=>{quickReversePending=false});
  return;
 }
 apply(target);
}
function stageText(item){
 if(!item)return"Kitűzhető útvonal";
 return (item.title||"Smart Match").replace(/^(?:Mónika|Zsolt)\s*·\s*/,"").slice(0,48);
}
// A same-tab Smart Match navigation can update localStorage without a storage
// event reaching a Family Guard document restored from the back/forward cache.
function syncSavedSelection(){
 if(activeProfile()!=="monika")return false;
 let enabled,active;
 try{enabled=localStorage.getItem(AUTO_KEY)!=="off";active=localStorage.getItem(ACTIVE)}catch(_){return false}
 const changed=enabled!==state.autoEnabled||
  (state.savedActive!==undefined&&state.savedActive!==active);
 state.savedActive=active;
 if(!changed)return false;
 state.autoEnabled=enabled;
 state.autoId=null;state.confirmedZone=null;state.pendingZone=null;
 state.pendingAt=0;state.pendingFixTs=0;state.autoSince=0;
 paintSwitch(enabled?"BE · GPS-megerősítésre vár.":"KI · kézi útvonal.");
 return true;
}
function switchButton(){
 const b=document.createElement("button");
 b.type="button";b.id=SWITCH_ID;b.className="hh-smart-location-switch-v1";
 b.setAttribute("aria-label","Smart Location automatikus útvonalválasztás");
 b.setAttribute("aria-pressed",String(state.autoEnabled));
 b.setAttribute("title","Csak a már hitelesített Family Guard GPS-ből és mentett helyekből választ. Nincs új helymeghatározás.");
 b.textContent=state.autoEnabled?"📍\nBE":"📍\nKI";
 b.addEventListener("click",toggleAutoLocation);
 return b;
}
function toggleAutoLocation(){
  if(activeProfile()!=="monika")return;
  syncSavedSelection();
  state.autoEnabled=!state.autoEnabled;
  try{localStorage.setItem(AUTO_KEY,state.autoEnabled?"on":"off")}catch(_){}
  if(!state.autoEnabled){
   state.autoId=null;state.pendingZone=null;state.pendingFixTs=0;state.confirmedZone=null;
   refresh({force:true});
  }else considerLocation();
  paintSwitch();
}
function heroLocationButton(){
 const b=document.getElementById("guardianPackOtaV1053");
 return b?.dataset.smartLocationSlot==="on"?b:null;
}
function bindHeroLocation(){
 const b=heroLocationButton();if(!b)return;
 if(b.dataset.smartLocationBound!=="1"){
  b.dataset.smartLocationBound="1";
  b.addEventListener("click",toggleAutoLocation);
 }
 paintHeroLocation();
}
function paintHeroLocation(){
 const b=heroLocationButton();if(!b)return;
 const supported=activeProfile()==="monika";
 b.disabled=!supported;
 b.dataset.signal=supported&&state.autoEnabled?"green":"gray";
 if(supported)b.setAttribute("aria-pressed",String(state.autoEnabled));
 else b.removeAttribute("aria-pressed");
 const label=b.lastElementChild;
 if(label)label.textContent=!supported?"Loc. N/A":state.autoEnabled?"Loc. ON":"Loc. OFF";
 const description=!supported?"Smart Location · ezen a profilon nem elérhető":
  state.autoEnabled?"Smart Location bekapcsolva · kikapcsolás":"Smart Location kikapcsolva · bekapcsolás";
 b.setAttribute("aria-label",description);b.title=description;
}
function paintSwitch(label=""){
 paintHeroLocation();
 const b=document.getElementById(SWITCH_ID);if(!b)return;
 b.setAttribute("aria-pressed",String(state.autoEnabled));
 b.hidden=activeProfile()!=="monika";
 b.dataset.mode=state.autoEnabled?"on":"off";
 b.textContent=state.autoEnabled?"📍\nBE":"📍\nKI";
 b.dataset.zone=state.confirmedZone||"unknown";
 b.setAttribute("aria-label",state.autoEnabled?
  "Smart Location bekapcsolva. Kattintás: automatikus irányváltás kikapcsolása.":
  "Smart Location kikapcsolva. Kattintás: automatikus irányváltás bekapcsolása.");
 if(label)b.title=label;
}
function considerLocation(){
 if(activeBoardingLock()||busTransferActive()||workTransfer())return;
 if(familyEnabled(state.item)){const p=readFamilyProgress(state.item);if(p.boarded||(p.stage>0&&p.stage<3))return;}
 if(activeProfile()!=="monika"||document.hidden)return;
 try{if(isStudioId(localStorage.getItem(ACTIVE)))return}catch(_){}
 const selectionChanged=syncSavedSelection();
 if(selectionChanged&&state.visible)refresh({force:true});
 if(!state.autoEnabled||!state.visible)return;
 // Already owner-verified Family Guard fix. This code NEVER reads the GPS
 // sensor, native relay, cloud API or map camera and never uploads coordinates.
 const follow=window.HH_GUARDIAN_PROFILE_FOLLOW_V837;
 const places=window.HH_TRAVEL_FAVORITES_V972?.getSlots?.();
 const fix=follow?.latestAuthorizedSelectedFix;
 let active=null;try{active=localStorage.getItem(ACTIVE)}catch(_){}
 const pair=routePair(active);
 if(state.autoPair!==pair){
  state.autoPair=pair;state.autoId=null;state.confirmedZone=null;state.pendingZone=null;state.pendingFixTs=0;
 }
 const choice=chooseLocation(fix,places,Date.now(),pair);
 if(!choice){
  state.pendingZone=null;state.pendingFixTs=0;
  if(state.autoId&&Date.now()-state.autoSince>5*60*1000){
   state.autoId=null;state.confirmedZone=null;refresh({force:true});
  }
  paintSwitch("BE · "+(pair==="familyII"?"Otthon ↔ Dávidék II.":pair==="family"?"Otthon ↔ Dávidék":"Otthon ↔ Munkahely")+" · nincs egyértelmű friss GPS; kézi séma marad.");
  return;
 }
 if(state.confirmedZone===choice.zone){
  state.autoSince=Date.now();paintSwitch();return;
 }
 if(state.pendingZone!==choice.zone){
  state.pendingZone=choice.zone;state.pendingAt=Date.now();
  state.pendingFixTs=fix.ts;return;
 }
 // Two independent readings separated by 8+ seconds prevent GPS jitter.
 if(Date.now()-state.pendingAt<8000||fix.ts<=state.pendingFixTs)return;
 state.pendingZone=null;state.pendingFixTs=0;state.autoId=choice.routeId;
 state.confirmedZone=choice.zone;state.autoSince=Date.now();
 paintSwitch("BE · "+(pair==="familyII"?"Otthon ↔ Dávidék II.":pair==="family"?"Otthon ↔ Dávidék":"Otthon ↔ Munkahely")+" · automatikus irányváltás");
 refresh({force:true});
}

function createCard(){
 const card=document.createElement("a");
 card.id=HOST_ID;card.className="hh-smart-match-pin-v1";
 card.href=FULL;card.setAttribute("aria-label","Smart Match kitűzött útvonal megnyitása");
 const label=document.createElement("small");label.className="hh-smart-match-pin-label";label.textContent="📌 SMART MATCH";
 const time=document.createElement("strong");time.id="hhSmartMatchPinTimeV1";time.textContent="Kitűzés";
 const note=document.createElement("span");note.id="hhSmartMatchPinNoteV1";note.textContent="Útvonal kiválasztása ↗";
 card.append(label,time,note);
 return card;
}
function dock(card){
 if(!holder||!card)return;
 const bar=holder.querySelector("#hhBkkLiveBarV796");
 if(bar){
  if(card.parentElement!==bar)bar.append(card);
  const toggle=document.getElementById(SWITCH_ID);
  if(toggle&&toggle.parentElement!==bar)card.insertAdjacentElement("afterend",toggle);
 }else if(!card.isConnected)holder.prepend(card);
}
// RAG is a timetable-based estimate, not the current walking position.
 // leaveMs already includes originSafetyMin; do not subtract the walk twice.
function departureUrgency(now,leaveMs,safetyMin,departMs){
 if(Number.isFinite(departMs)&&now>=departMs)return "red";
 if(!Number.isFinite(leaveMs)||!Number.isFinite(safetyMin)||safetyMin<0||safetyMin>10)return "unknown";
 const latest=leaveMs+safetyMin*60000;
 if(now>latest)return "red";
 return leaveMs-now>3*60000?"green":"amber";
}
function nextVehicle(now,...legs){
 return legs.filter(l=>l&&["bus","tram","hev","subway","rail","trolleybus"].includes(l.mode)&&(/^[0-9]{1,3}[A-Z]?$/.test(String(l.line))||(l.mode==="hev"&&/^H[0-9]{1,2}$/.test(String(l.line))))&&Number.isSafeInteger(l.ms)&&l.ms>=now).sort((a,b)=>a.ms-b.ms)[0]||null;
}
function setView({time,note,title,status,link,urgency="unknown",busStopId=null,busDeparture=null,elastic=null,next=null,identity=null,following=null,family=null}){
 const card=document.getElementById(HOST_ID);if(!card)return;
 // Every asynchronous writer passes through this gate while engaged.
 const lock=family?null:activeBoardingLock();
 const work=family?null:workTransfer(),followTram=workboundFollowing(work);
 const followBus=!family&&busTransferActive()&&state.item?.id==="monika-260"&&status==="ready"&&next?.mode==="bus"&&next.line==="260"&&Number.isSafeInteger(next.ms)&&!!busStopId&&Number.isSafeInteger(busDeparture);
 card.dataset.transferStage=followBus?"bus":followTram?"tram":work?"tram-wait":"";
 card.dataset.onwardSource=family?.source||followTram?.source||"";
 card.dataset.boardingLock=lock?(followBus&&isHomeboundTram(lock)?"manual-tram-follow":lock.exact?"exact-departure":"manual-leg"):"";
 if(lock&&!followBus){
  time=lock.time;status="ready";urgency="unknown";elastic=null;
  next={mode:lock.mode,line:lock.line,ms:lock.departMs,floor:lock.floor};
  following=work?null:lock.following;
  busStopId=lock.busStopId;busDeparture=lock.busScheduledMs;identity=lock;
  note=({bus:"Buszon vagy",tram:"Villamoson vagy",hev:"HÉV-en vagy"})[lock.mode];
  title="Smart Match · "+note+" · "+lock.line+" · manuális megerősítés";
  link=FULL+"?profile="+lock.profile+"&pinned=1&id="+encodeURIComponent(lock.routeId);
  card.dataset.temporaryPin="off";
  const label=card.querySelector(".hh-smart-match-pin-label");
  if(label)label.textContent=lock.routeTitle;
 }
 if(followTram){
  // Keep the exact boarded bus identity while the recommendation points to the onward tram.
  status="ready";next=followTram;following=null;urgency="unknown";elastic=null;
  time=clock(followTram.ms);note=lock?"Buszon vagy · következő villamos":"Következő villamos";
  title="Smart Match · Home - Work · "+followTram.line+" · "+time+(followTram.source==="live"?" · BKK élő indulási becslés":" · BKK menetrend, nem élő adat")+" · következő indulás, elérhetősége nem igazolt";
  link=FULL+"?profile=m&pinned=1&id=monika-home-to-office";
  card.dataset.temporaryPin="off";
  if(!lock){busStopId=null;busDeparture=null;identity=null;}
  const label=card.querySelector(".hh-smart-match-pin-label");if(label)label.textContent="🚌 260 · CITRONELLA";
 }
 if(work&&!followTram&&!lock){
  status="empty";next=null;following=null;elastic=null;time="–:–";note="Nincs igazolt következő villamos";
  title="Smart Match · Home - Work · "+note;link=FULL+"?profile=m&pinned=1&id=monika-home-to-office";
 }
 card.dataset.familyRoute=family?.routeId||"";
 card.dataset.familyStage=family?String(family.stage):"";
 card.dataset.studioProfile=family&&isStudioId(family.routeId)?familyProfile(state.item):"";
 card.dataset.familyTotal=family?String(familyRoute(state.item)?.legs.length||0):"";
 card.dataset.studioOrigin=card.dataset.studioProfile?String(state.item.originLabel||""):"";
 card.dataset.familyOnboard=family?.boarded?"on":"";
 card.dataset.familyOnboardMode=family?.boarded?.mode||"";
 card.dataset.familyOnboardLine=family?.boarded?.line||"";
 card.dataset.familyNext=family?.next?"on":"";
 card.dataset.state=status||"idle";
 card.dataset.nextVehicleMode=status==="ready"&&next?next.mode:"";
 card.dataset.nextVehicleFloor=status==="ready"&&next?.mode==="tram"&&["low","high"].includes(next.floor)?next.floor:"";
 card.dataset.nextVehicleLine=status==="ready"&&next?String(next.line):"";
 card.dataset.nextVehicleTime=status==="ready"&&next?clock(next.ms):"";
 card.dataset.nextVehicleEpoch=status==="ready"&&next&&Number.isSafeInteger(next.ms)?String(next.ms):"";
 card.dataset.followingVehicleMode=status==="ready"&&following?following.mode:"";
 card.dataset.followingVehicleLine=status==="ready"&&following?String(following.line):"";
 card.dataset.followingVehicleEpoch=status==="ready"&&following?String(following.ms):"";
 const opposite=quickReverseTarget(state.item);
 card.dataset.quickReverseId=opposite?.id||"";
 card.dataset.quickReverseTitle=opposite?stageText(opposite):"";
 card.dataset.urgency=status==="ready"?urgency:"unknown";
 card.dataset.elastic=elastic?"on":"off";
 card.dataset.elasticSource=elastic?.source||"";
 card.dataset.elasticDelay=elastic?.live?String(elastic.delaySeconds):"";
 // Exact stop and epoch for the read-only live-delay badge; never infer from a label.
 card.dataset.busStopId=status==="ready"&&busStopId?busStopId:"";
 card.dataset.busDeparture=status==="ready"&&Number.isSafeInteger(busDeparture)?String(busDeparture):"";
 card.dataset.busTripId=status==="ready"&&busDeparture!==null&&identity?.tripId?String(identity.tripId):"";
 card.dataset.busVehicleId=status==="ready"&&busDeparture!==null&&identity?.vehicleId?String(identity.vehicleId):"";
 const t=document.getElementById("hhSmartMatchPinTimeV1"),
  n=document.getElementById("hhSmartMatchPinNoteV1");
 t.textContent=time;n.textContent=note;
 const urgencyText={green:"Kényelmes indulás",amber:"Indulj most",red:"Várhatóan lekésted",unknown:"Indulási tartalék nem ismert"};
 const description=(title||"Smart Match")+(status==="ready"?" · "+(urgencyText[urgency]||urgencyText.unknown):"");
 card.title=description;
 card.setAttribute("aria-label",description);
 card.href=link||FULL;
 // Notify the passive hero only after all fields of the current native state are committed.
 // Publish an isolated presentation snapshot; never mutate journey state.
 try{
  const item=state.item,profile=activeProfile()==="monika"?"m":"z";
  if(!item||item.profile!==activeProfile())window.HH_SMART_JOURNEY_SNAPSHOT_V1=null;
  else{
   const definition=familyRoute(item);
   let legs=definition?.legs.map(l=>({mode:l.mode,lines:[...l.lines],from:l.from,to:l.to,headsign:l.headsign||l.exactLeg?.headsign||"",fromId:l.exactLeg?.from?.id||"",toId:l.exactLeg?.to?.id||""}))||[];
   if(!legs.length){
    const parse=x=>String(x||"").split(":").at(-1);
    const mode=x=>String(x).includes(":")?String(x).split(":")[0]:["260","133E"].includes(String(x))?"bus":"tram";
    const stepLegs=(item.flowSteps||[]).filter(s=>["bus","tram","metro","hev","rail","trolley"].includes(s.role));
    if(stepLegs.length)legs=stepLegs.map(s=>{const parts=String(s.detail||"").split("→");return {mode:s.role,lines:String(s.label).split(/\s*\/\s*/),from:parts[0]?.trim(),to:parts[1]?.split(" · ")[0]?.trim(),detail:s.detail}});
    else if(item.id==="monika-home-to-office"||item.id==="home-citronella-260")legs=[{mode:"bus",lines:["260"],from:"Citronella utca",to:"Bécsi út / Vörösvári út"},{mode:"tram",lines:["17","19","41"],from:"Bécsi út / Vörösvári út",to:"Kolosy tér"}];
    else if(item.id==="monika-260")legs=[{mode:"tram",lines:["17","19","41"],from:item.originStop,to:item.transferStop},{mode:"bus",lines:["260"],from:item.targetStop,to:item.targetAfterStop}];
    else if(item.targetRoute)legs=[...(item.feederRoutes?.length?[{mode:mode(item.feederRoutes[0]),lines:item.feederRoutes.map(parse),from:item.originStop,to:item.transferStop}]:[]),{mode:mode(item.targetRoute),lines:(item.targetRoutes||[item.targetRoute]).map(parse),from:item.targetStop,to:item.destinationTransitStop||item.targetAfterStop,headsign:item.targetHeadsign}];
   }
   const boarded=family?.boarded||lock||null;
   const activeIndex=family?boarded?family.stage-1:-1:boarded?legs.findIndex(l=>l.mode===boarded.mode&&l.lines.includes(boarded.line)):-1;
   const completed=family?Math.max(0,family.stage-(boarded?1:0)):activeIndex>=0?activeIndex:work||followBus?1:0;
   const nextIndex=family?family.stage:activeIndex>=0?activeIndex+1:completed;
   window.HH_SMART_JOURNEY_SNAPSHOT_V1={id:item.id,profile,title:stageText(item),destination:item.destinationLabel||"",legs,activeIndex,completed,nextIndex,boarded:boarded?{mode:boarded.mode,line:boarded.line}:null,next:next&&(!family||family.next)?{line:next.line,mode:next.mode,time:clock(next.ms),source:family?.source||followTram?.source||"schedule"}:null,arrivalMs:null};
  }
 }catch(_){window.HH_SMART_JOURNEY_SNAPSHOT_V1=null}
 window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"));
}
function currentLink(item){
 // The Guardian HOME bus preview opens the complete home-to-work commute,
 // not the separate walk-only sample that has no reverse title button.
 const profile=activeProfile();
 const target=profile==="monika"&&item?.id==="home-citronella-260"?"monika-home-to-office":item?.id;
 if(profile==="zsolt")return target?FULL+"?profile=z&pinned=1&id="+encodeURIComponent(target):FULL+"?profile=z";
 return target?FULL+"?pinned=1&id="+encodeURIComponent(target)+"&profile=m":FULL+"?profile=m";
}
function renderTemporaryDeparture(now=Date.now()){
 // Exact-departure focus only belongs to its own route. Without this,
 // an older morning 260 departure keeps replacing the current homebound
 // card even after a successful manual/automatic direction change.
 const focus=readDepartureFocus(activeProfile(),state.item?.id||null,now);
 if(!focus)return false;
 state.retainedDeparture=null;
 const profile=activeProfile()==="zsolt"?"z":"m";
 const direction=focus.direction==="home"?"Irodából":focus.direction==="work"?"Otthonról":"Indulás";
 const leave=Number.isFinite(focus.leaveMs)?clock(focus.leaveMs):"";
 const late=Number.isFinite(focus.leaveMs)&&focus.leaveMs<now?" · az indulási idő elmúlt":"";
 const transfer=focus.tramLine&&Number.isFinite(focus.tramDepartMs)?
  " · 🚋 "+focus.tramLine+" "+clock(focus.tramDepartMs):"";
 const line=focus.line||"260";
 const stop=focus.stop||"menetrend";
 const pinnedLabel=focus.kind==="260"?"🚌 260 · "+stop.toLocaleUpperCase("hu-HU"):
  "📌 "+line+" · "+stop.toLocaleUpperCase("hu-HU");
 const pinnedNote=direction+(leave?" "+leave:"")+late+transfer;
 const link=FULL+"?profile="+profile+"&pinned=1&id="+encodeURIComponent(focus.routeId);
 const card=document.getElementById(HOST_ID);
 if(card){
  card.dataset.temporaryPin="on";
  const label=card.querySelector(".hh-smart-match-pin-label");
  if(label)label.textContent=pinnedLabel;
 }
 setView({time:clock(focus.displayMs),note:"📌 "+pinnedNote,
  title:"Smart Match · IDEIGLENESEN KITŰZVE · "+line+" · "+stop+
   " · menetrend szerinti indulás "+clock(focus.departMs)+
   " · lejárat "+clock(focus.expiresAt)+" · nem élő járműadat",
  status:"ready",link,next:nextVehicle(now,{line,mode:focus.kind==="260"||line==="260"?"bus":["17","19","41","4","6","1"].includes(line)?"tram":"",ms:focus.departMs},{line:focus.tramLine,mode:"tram",ms:focus.tramDepartMs}),urgency:departureUrgency(now,focus.leaveMs,
   state.item?.originSafetyMin,focus.departMs)});
 return true;
}
// Current official prediction or retained estimate; timeout is not proof of passage.
function liveSnapshot(){
 try{return Object.prototype.hasOwnProperty.call(window,"HH_BKK_SMART_MATCH_SNAPSHOT_V1")?
  window.HH_BKK_SMART_MATCH_SNAPSHOT_V1:JSON.parse(localStorage.getItem("hh-bkk-smart-match-fyi-v937")||"null");}catch(_){return null}
}
function commuteTiming(entry,selection,snapshot,now){
 const p=matchElasticPrediction(entry,snapshot,now),held=selection.memory?.estimate;
 if(!p){
  if(held&&Number.isFinite(held.predictedMs))return {targetMs:held.predictedMs,leaveMs:null,tramLine:null,tramDepartMs:null,source:"last-known",live:false};
  if(entry.displayMs<now&&["home","work"].includes(entry.dir))return {targetMs:entry.displayMs,leaveMs:null,tramLine:null,tramDepartMs:null,source:"unconfirmed",live:false};
  return null;
 }
 const targetMs=p.predictedMs,delaySeconds=p.delaySeconds,cfg=state.item;
 const result={targetMs,delaySeconds,live:true,source:"live",leaveMs:null,tramLine:null,tramDepartMs:null};
 const walk=(cfg.originWalkMin+cfg.originSafetyMin)*60000;
 if(!Number.isFinite(walk)||walk<0)return result;
 const inputs=state.elasticInputs.get(entry.date);
 const prefer=line=>["monika-260","monika-home-to-office"].includes(cfg.id)&&line==="41"?1:0;
 const rank=(a,b)=>prefer(a.line)-prefer(b.line)||Math.abs(a.waitMin-2)-Math.abs(b.waitMin-2)||a.transferMeters-b.transferMeters||b.departMs-a.departMs;
 const norm=x=>String(x||"").replace(/^BKK_/,"");
 if(entry.dir==="home"){
  const candidates=(inputs?.feeders||[]).filter(f=>norm(f.boardingId)===norm(entry.stopId)&&f.departMs>=now)
   .map(f=>({...f,waitMin:(targetMs-f.arriveMs)/60000-f.transferWalkMin}))
   .filter(f=>f.waitMin>=cfg.transferSafetyMin&&f.waitMin<=cfg.maxWaitMin).sort(rank);
  const best=candidates[0];
  if(best){result.leaveMs=best.departMs-walk;result.tramLine=best.line;result.tramDepartMs=best.departMs;}
 }else if(entry.dir==="work"){
  result.leaveMs=targetMs-walk;
  const x=inputs?.onward;
  if(x){
   const feeds=x.feeders.filter(f=>f.line==="260"&&f.departMs===entry.displayMs&&norm(f.startId)===norm(entry.stopId));
   const candidates=[];
   for(const f of feeds)for(const t of x.targets){
    const meters=dist(x.stops[f.endId],x.stops[t.boardingId]);
    if(meters>cfg.maxTransferMeters)continue;
    const waitMin=(t.departMs-f.arriveMs-delaySeconds*1000)/60000-Math.max(cfg.transferWalkMin,Math.ceil(meters*1.4/65));
    if(waitMin>=cfg.transferSafetyMin&&waitMin<=cfg.maxWaitMin&&t.departMs>=now)candidates.push({...t,waitMin,transferMeters:meters});
   }
   candidates.sort(rank);const best=candidates[0];
   if(best){result.tramLine=best.line;result.tramDepartMs=best.departMs;}
  }
 }
 return result;
}
// Family departures reuse the existing source card and display, but never
// run the commute connection matcher or pre-compute another vehicle stage.
function familyEnabled(item){
 return boardingPilot&&document.documentElement.dataset.shoQuietLuxury==="on"&&item?.profile===activeProfile()&&!!familyRoute(item);
}
function familyProfile(item){return item.profile==="monika"?"m":"z"}
function readFamilyProgress(item){
 let record=null;
 try{record=JSON.parse(sessionStorage.getItem(journeyKey(item,familyProfile(item)))||"null")}catch(_){}
 return familyProgress(item,record,Date.now());
}
function familyScope(item,p,now){return item.id+":"+p.stage+":"+familyDay(now)+(p.revision?":"+p.revision:"")}
function paintFamily(item,p,next,loading=false,error=false){
 const now=Date.now(),leg=familyLeg(item,p),boarded=p.boarded,shown=next||boarded;
 const modeLabel=({bus:"Buszon vagy",tram:"Villamoson vagy",hev:"HÉV-en vagy",metro:"Metrón vagy",trolley:"Trolin vagy",rail:"Vonaton vagy"})[boarded?.mode]||"Járművön vagy";
 const note=boarded?modeLabel+(next?" · következő járat":leg?" · "+(loading?"menetrend betöltése":error?"menetrend nem elérhető":"nincs igazolt következő indulás"):" · utolsó jármű"):
  !leg?"Járműszakaszok teljesítve":loading?"Menetrend betöltése":error?"Menetrend nem elérhető":next?"Következő járat":"Nincs igazolt következő indulás";
 const card=document.getElementById(HOST_ID);
 if(card){card.dataset.temporaryPin="off";const label=card.querySelector(".hh-smart-match-pin-label");if(label)label.textContent=stageText(item)}
 const urgency=next&&p.stage===0?departureUrgency(now,next.ms-600000,0,next.ms):"unknown";
 setView({time:shown?clock(shown.ms):"–:–",note,status:shown?"ready":!leg?"inactive":loading?"loading":error?"error":"empty",
  title:"Smart Match · "+stageText(item)+" · "+note+(next?" · "+(next.source==="live"?"BKK élő becslés":"BKK menetrend, nem élő adat"):""),
  link:currentLink(item),next:shown,urgency,family:{...p,next:!!next,source:next?.source}});
}
function renderFamilyPin({force=false}={}){
 const item=state.item;if(!familyEnabled(item))return false;
 const now=Date.now(),p=readFamilyProgress(item),leg=familyLeg(item,p);
 if(!leg){paintFamily(item,p,null);return true}
 const scope=familyScope(item,p,now);
 if(familyCache?.scope===scope&&now-familyCache.at<(familyCache.error?30000:4*3600000)){
  paintFamily(item,p,nextFamilyVehicle(familyCache.rows,liveSnapshot(),now),false,familyCache.error);return true;
 }
 paintFamily(item,p,null,true);
 if(familyRequest?.scope===scope)return true;
 const request={scope};familyRequest=request;
 void (async()=>{
  try{
   let data,rows;
   if(leg.feed==="studio"){
    rows=await loadStudioCurrentLeg(item,leg);
   }else if(leg.feed==="shards"){
    const {readFamilyIIRows}=await import("./smart-match-family-ii-shards-v1.mjs?v=1");
    rows=await readFamilyIIRows(leg);
   }else if(leg.feed==="ring"){
    const {readFamily46}=await import("./smart-260-connect/family-corridor-v2.mjs?v=1");
    ({data}=await readFamily46());
   }else{
    const {readOfficialSnapshot}=await import("../../sh9/smart-travel/lena-native/bkk/bkk-feed-client-v1106.mjs");
    ({data}=await readOfficialSnapshot());
   }
   const at=Date.now();if(!rows)rows=familyDepartureRows(data,leg,at);
   if(familyRequest!==request||!familyEnabled(state.item)||familyScope(state.item,readFamilyProgress(state.item),at)!==scope)return;
   familyCache={scope,at,rows,error:false};
  }catch(_){
   if(familyRequest!==request||!familyEnabled(state.item)||familyScope(state.item,readFamilyProgress(state.item),Date.now())!==scope)return;
   familyCache={scope,at:Date.now(),rows:[],error:true};
  }finally{
   if(familyRequest===request){familyRequest=null;if(familyEnabled(state.item))renderFamilyPin();}
  }
 })();
 return true;
}
function familyAction(event){
 const item=state.item;if(!familyEnabled(item))return;
 const p=readFamilyProgress(item),card=document.getElementById(HOST_ID),detail=event.detail;
 if(!card||detail?.routeId!==item.id||detail.stage!==p.stage||detail.onboard!==!!p.boarded)return;
 const vehicle=p.boarded?null:{mode:card.dataset.nextVehicleMode,line:card.dataset.nextVehicleLine,ms:Number(card.dataset.nextVehicleEpoch)};
 if(!p.boarded&&(card.dataset.familyNext!=="on"||detail.epoch!==vehicle.ms))return;
 const next=advanceFamily(item,p,vehicle,Date.now());if(!next)return;
 try{sessionStorage.setItem(journeyKey(item,familyProfile(item)),JSON.stringify(next))}catch(_){return}
 renderFamilyPin();
}
function renderClock(){
 if(renderBoardingLock())return;
 if(renderFamilyPin())return;
 if(workTransfer()){
  setView({status:"ready"});
  if(state.loaded&&budapestDay(Date.now())!==state.day)refresh({force:true});
  return;
 }
 if(document.documentElement.dataset.shoQuietLuxury==='on'&&state.item&&state.item.profile!==activeProfile()){
  const p=activeProfile()==='monika'?'m':'z';setView({time:'…',note:'Profilváltás · menetrend ellenőrzése',status:'loading',title:'Smart Match · profilváltás',link:FULL+'?profile='+p});return;
 }
 if(!busTransferActive()&&!workTransfer()&&renderTemporaryDeparture())return;
 const card=document.getElementById(HOST_ID);
 const wasManual=card?.dataset.temporaryPin==="on";
 if(card){
  card.dataset.temporaryPin="off";
  if(wasManual){
   const label=card.querySelector(".hh-smart-match-pin-label");
   if(label)label.textContent="📌 SMART MATCH";
  }
 }
 if(wasManual&&state.item&&!state.loading&&!state.loaded){
  // First automatic refresh only after the scheduled pin has expired.
  updateSchedule({force:true});return;
 }
 if(!state.item){
  const z=activeProfile()==="zsolt";
  setView({time:"–:–",note:"Útvonal kiválasztása",status:"inactive",
   title:"Smart Match · nincs következő kijelzés",link:FULL+"?profile="+(z?"z":"m")});
  return;
 }
 const now=Date.now();
 // Match the full-size pinned card: focus the NEXT official 260 departure
 // at the selected stop, even if no short tram connection is possible.
 const snapshot=liveSnapshot();
 const scope=activeProfile()+":"+state.id;
 const transferBus=busTransferActive()&&state.item.id==="monika-260";
 const onwardBus=transferBus?selectHomeboundOnward(state.entries,state.elasticInputs.values(),state.item,activeBoardingLock(),snapshot,now):null;
 const selection=transferBus?(onwardBus?{...selectSmartMatchDeparture([onwardBus],now,scope,null,snapshot),entry:onwardBus}:{entry:null,memory:null}):selectSmartMatchDeparture(state.entries,now,scope,state.retainedDeparture,snapshot);
 state.retainedDeparture=selection.memory;
 const future=selection.entry;
 const link=currentLink(state.item);
 if(!future){
  const reason=state.loaded?"Nincs több indulás ma":"Menetrend ellenőrzése";
  setView({time:"–:–",note:stageText(state.item)+" · "+reason,status:"empty",
   title:stageText(state.item)+" · "+reason,link});
  if(state.loaded&&budapestDay(now)!==state.day)refresh({force:true});
  return;
 }
 if(future.family){
  const time=clock(future.displayMs),today=future.date===budapestDay(now);
  const label=document.getElementById(HOST_ID)?.querySelector(".hh-smart-match-pin-label");
  if(label)label.textContent="📌 SMART MATCH";
  setView({time,note:(today?"":"Holnap · ")+future.lines+" · ≈ érkezés "+clock(future.arrivalMs),
   title:"Smart Match · "+stageText(state.item)+" · becsült indulás "+time+" · "+future.lines+" · BKK statikus menetrend, nem élő",status:"ready",link,urgency:departureUrgency(now,future.leaveMs,state.item?.originSafetyMin,null)});
  return;
 }
 const elastic=["home","work"].includes(future.dir)?commuteTiming(future,selection,snapshot,now):null;
 const time=clock(elastic?.targetMs??future.displayMs),isToday=future.date===budapestDay(now);
 const from=future.dir==="work"?"Otthonról":"Irodából";
 const leaveMs=elastic?elastic.leaveMs:future.leaveMs;
 const tramLine=elastic?elastic.tramLine:future.tramLine,tramDepartMs=elastic?elastic.tramDepartMs:future.tramDepartMs;
 const leave=Number.isFinite(leaveMs)?clock(leaveMs):null;
 const urgency=elastic?.live?(elastic.delaySeconds>300?"red":elastic.delaySeconds>0?"amber":"green"):elastic?"unknown":departureUrgency(now,leaveMs,state.item.originSafetyMin,future.dir==="other"?null:future.displayMs);
 const reachable=!!leave&&(elastic?.live||future.match);
 const lateText=!elastic?(urgency==="red"?" · késő":urgency==="amber"&&leaveMs<now?" · indulj":""):"";
 let note=future.dir==="work"&&leave?
  (isToday?"":"Holnap · ")+from+" "+leave+
   (tramLine&&Number.isFinite(tramDepartMs)?
    " · 🚋 "+tramLine+" "+clock(tramDepartMs):"")+
   lateText:
  reachable?(isToday?"":"Holnap · ")+from+" "+leave+(tramLine&&Number.isFinite(tramDepartMs)?" · 🚋 "+tramLine+" "+clock(tramDepartMs):"")+lateText:
   (isToday?"":"Holnap · ")+(elastic?.source==="last-known"?"Utolsó ismert célidő · jelre vár":elastic?.source==="unconfirmed"?"Áthaladás nem igazolt":"Csatlakozás nélkül");
 const stop=future.stop||"260-as megálló";
 let title="Smart Match · "+stageText(state.item)+
  " · 260-as "+stop+" · menetrend szerinti indulás "+clock(future.displayMs)+(elastic?.live?" · várható indulás "+time:elastic?" · megtartva, áthaladás nem igazolt":"")+
  (reachable?" · ajánlott indulás "+from.toLowerCase()+" "+leave+
   (tramLine&&Number.isFinite(tramDepartMs)?
    " · "+tramLine+"-es villamos "+clock(tramDepartMs):""):
   future.dir==="work"&&leave?" · "+from.toLowerCase()+" "+leave:
   " · nincs igazolt, legfeljebb "+(state.item?.maxWaitMin??3)+" perces csatlakozás");
 const label=document.getElementById(HOST_ID)?.querySelector(".hh-smart-match-pin-label");
 if(label)label.textContent=future.dir==="work"?"🚌 260 · CITRONELLA":
  future.dir==="home"?"🚌 260 · BÉCSI ÚT":"📌 SMART MATCH";
 // Next scheduled boarding only; elapsed time does not prove boarding.
 const journeyLegs=future.dir==="other"?(future.vehicleLegs||[]):[{line:"260",mode:"bus",ms:elastic?.targetMs??future.displayMs},{line:tramLine,mode:"tram",ms:tramDepartMs}];
 let next=nextVehicle(now,...journeyLegs),following=followingLeg(journeyLegs,next,now);
 if(busTransferActive()&&future.dir==="home"&&state.item.id==="monika-260"){
  // Preserve the exact-stop retained departure, including delayed vehicles.
  // This is the next bus to monitor, not a guarantee of reaching it or boarding.
  next={line:"260",mode:"bus",ms:elastic?.targetMs??future.displayMs};following=null;
 }else if(boardingPilot&&document.documentElement.dataset.shoQuietLuxury==="on"){
  next=boardingGraceCandidate(now,future,elastic?.targetMs??future.displayMs,next);
  following=followingLeg(journeyLegs,next,now);
  if(future.dir==="home"&&state.item.id==="monika-260"){
   const feeders=[...state.elasticInputs.values()].flatMap(x=>x.feeders||[]);
   const matching=feeders.filter(f=>f.line===tramLine&&f.departMs===tramDepartMs);
   const floors=[...new Set(matching.map(f=>f.floor||null))];
   const kolosy=selectKolosyBoarding(now,{line:tramLine,mode:"tram",ms:tramDepartMs,floor:floors.length===1?floors[0]:null},feeders);
   next=kolosy;
   // Only the original verified matched 260 can be advertised as the onward leg.
   following=kolosy?.matched?followingLeg(journeyLegs,kolosy,now):null;
   if(!kolosy?.matched){
    note=kolosy?"Kolosy tér · "+kolosy.line+" "+clock(kolosy.ms)+" · 260-as csatlakozás nem igazolt":"Kolosy tér · Nincs igazolt villamosindulás";
    title="Smart Match · Work - Home · "+note+" · BKK menetrend, nem élő járműadat";
   }
  }
 }
 setView({time,note,status:"ready",title,link,urgency,busStopId:future.stopId,busDeparture:future.dir==="home"||future.dir==="work"?future.displayMs:null,elastic,next,identity:selection.memory?.identity,following});
}
async function updateSchedule({force=false}={}){
 if(renderBoardingLock())return;
 if(!state.item||state.loading||!state.visible)return;
 if(renderFamilyPin({force}))return;
 // Avoid redundant BKK fetches while a verified timetable departure is
 // temporarily held on every Smart Match display.
 if(!busTransferActive()&&!workTransfer()&&renderTemporaryDeparture())return;
 // Save-only profile card: tram 1 is outside the current verified GTFS pilot.
 // The goal 13:40 is a desired arrival, not an actual bus/tram departure or ETA.
 if(state.item.targetRoute==="tram:1"||
    (state.item.feederRoutes||[]).includes("tram:1")){
  state.entries=[];state.loaded=null;
  const target=state.item.arrivalTargetTime;
  setView({time:target?"🎯 "+target:"260 / 1",
   note:target?"Érkezési cél · 260-as busz + 1-es villamos":"1-es villamos ↔ 260 · menetrend ellenőrzendő",
   title:stageText(state.item)+" · 260 / 1 · BKK indulások ellenőrzendők",
   status:"inactive",link:currentLink(state.item)});
  return;
 }
 // Zsolt's three-leg family routes are saved drafts, not computed timetables.
 // Never fabricate a departure or download BKK just to display a draft.
 const monikaFamily=false&&state.item.profile==="monika"&&state.item.multiLegDraft===true&&
  ["family-home-to-david-anna","family-david-anna-to-home"].includes(state.item.id);
 if(state.item.multiLegDraft===true&&!monikaFamily){
  state.entries=[];state.loaded=null;
  setView({time:"—",note:"3 járatos útvonal · menetrendi párosítás még nincs",
   title:"Smart Match · "+stageText(state.item)+" · a menetrendi illesztés fejlesztés alatt",
   status:"inactive",link:currentLink(state.item)});
  return;
 }
 const now=Date.now(),day=budapestDay(now);
 if(!force&&state.loaded&&state.day===day&&now-state.lastLoadAt<4*3600000){
  renderClock();return;
 }
 state.loading=true;state.day=day;
 const item=state.item,requestedId=state.id,requestedProfile=activeProfile(),requestedSpec=JSON.stringify(item);
 const superseded=()=>state.id!==requestedId||(document.documentElement.dataset.shoQuietLuxury==="on"&&(activeProfile()!==requestedProfile||JSON.stringify(state.item)!==requestedSpec));
 setView({time:"…",note:monikaFamily?"260 / 17–19 / 4–6":"260-as menetrend",status:"loading",
  title:monikaFamily?"Smart Match · budai rakparti családi útvonal menetrendje":"Smart Match · teljes BKK 260-as menetrend betöltése",link:currentLink(item)});
 try{
  // Same verified BKK feed and exact stop/boarding-platform matching as
  // the full-screen Smart Match V3.4. Never use only green transfer matches
  // as the source of the mini-card's next bus.
  const {readOfficialSnapshot}=await import("../../sh9/smart-travel/lena-native/bkk/bkk-feed-client-v1106.mjs");
  const {data,manifest}=await readOfficialSnapshot();
  const dates=[day,nextDay(day)],out=[],elasticInputs=new Map();
  const dir=bus260DirectionForTemplate(item);
  if(monikaFamily){
   const family=await import("./smart-260-connect/family-corridor-v1.mjs?v=1");
   const extra=await family.readFamily46();
   for(const date of dates){
    if(date<data.feedStart||date>data.feedEnd||date<extra.data.feedStart||date>extra.data.feedEnd)continue;
    const plan=family.familyConnections(data,extra.data,date,item);
    for(const row of plan.rows)out.push({date,displayMs:row.leaveMs,leaveMs:row.leaveMs,
     family:true,lines:row.legs.map(l=>l.line).join(" → "),arrivalMs:row.arrivalMs,match:true});
   }
  }else if(dir){
   for(const date of dates){
    if(date<data.feedStart||date>data.feedEnd)continue;
    const full=full260Timetable(data,date,dir);
    // Complete service day independent of saved partial matching window.
    const expanded={...item,startHour:0,endHour:24,elasticInputs:true};
    const connections=compute(data,date,expanded);
     elasticInputs.set(date,{feeders:connections.elasticFeeders||[],onward:connections.elasticOnward||null});
    const paired=pair260Connections(full,connections,expanded);
    for(const bus of paired.rows){
     out.push({date,displayMs:bus.departMs,leaveMs:Number.isFinite(bus.leaveMs)?bus.leaveMs:null,
      stop:bus.stop,stopId:bus.stopId,dir,match:bus.connectionOk,
      tramLine:bus.connectionOk?(dir==="work"?bus.match?.line:bus.match?.best?.feederLine):null,
      tramDepartMs:bus.connectionOk?(dir==="work"?bus.match?.departMs:bus.match?.best?.feederDepartMs):null});
    }
   }
  }else{
   // Custom non-260 routes retain their generic matched recommendation.
   for(const date of dates){
    if(date<data.feedStart||date>data.feedEnd)continue;
    const result=compute(data,date,item);
    for(const row of result.rows){
     if(!row.best||!Number.isFinite(row.best.leaveOfficeMs))continue;
     out.push({date,displayMs:row.best.leaveOfficeMs,leaveMs:row.best.leaveOfficeMs,
      stop:item.targetStop,dir:"other",match:true,vehicleLegs:[{line:row.best.feederLine,mode:row.best.feederMode,ms:row.best.feederDepartMs},{line:row.line,mode:row.mode,ms:row.departMs}]});
    }
   }
  }
  if(superseded())return;
  out.sort((a,b)=>a.displayMs-b.displayMs);
  state.entries=out;state.elasticInputs=elasticInputs;state.loaded=manifest;state.lastLoadAt=Date.now();
  renderClock();
 }catch(_){
  if(superseded())return;
  state.entries=[];state.loaded=null;
  setView({time:"–:–",note:monikaFamily?"4/6 menetrendi kiegészítés még nem érhető el":stageText(item)+" · Menetrend nem elérhető",status:"error",
   title:"Smart Match · "+stageText(item)+" · nem sikerült ellenőrizni a BKK-menetrendet",
   link:currentLink(item)});
 }finally{
  state.loading=false;
  // A route may change while public GTFS is loading. Do not display a stale bus.
  if(state.item&&superseded())updateSchedule({force:true});
 }
}
function refresh({force=false}={}){
 resetJourneyOnReload();
 if(renderBoardingLock())return;
 const item=readPin();
 if(!item){
  state.item=null;state.id=null;state.entries=[];state.loaded=null;state.retainedDeparture=null;state.elasticInputs=new Map();
  if(renderTemporaryDeparture())return;
  const z=activeProfile()==="zsolt";
  setView({time:"Smart Match",note:z?"Zsolt · saját útvonal beállítása ↗":"Mónika-profilban aktív ↗",status:"inactive",
   title:z?"Smart Match · Zsolt saját útvonalai":"Smart Match · Mónika útvonala",
   link:z?FULL+"?profile=z":FULL});
  return;
 }
 const previous=state.item;
 const change=state.id!==item.id||JSON.stringify(state.item)!==JSON.stringify(item);
 state.item=item;state.id=item.id;
 if(change){
  familyCache=null;familyRequest=null;
  if(!familyRoute(item)||(previous?.profile===item.profile&&previous.id!==item.id))try{sessionStorage.removeItem(FAMILY_KEY+familyProfile(item));sessionStorage.removeItem(STUDIO_SESSION_KEY+familyProfile(item))}catch(_){}
  state.entries=[];state.loaded=null;state.retainedDeparture=null;state.elasticInputs=new Map();
  // The pinned direction and link must be correct immediately, before the
  // old/new BKK feed returns, including while another route is loading.
  setView({time:"…",note:"⇄ "+stageText(item)+" · menetrend ellenőrzése",
   status:"loading",title:"Smart Match · "+stageText(item),link:currentLink(item)});
 }
 if(renderFamilyPin({force:change||force}))return;
 if(!busTransferActive()&&!workTransfer()&&renderTemporaryDeparture())return;
 if(change||force)updateSchedule({force:true});
 else renderClock();
}
function start(){
 window.addEventListener("hh-smart-match-quick-reverse-v1",quickReverse);
 window.addEventListener("hh-smart-match-family-action-v1",familyAction);
 window.addEventListener("hh-smart-match-boarding-pilot-changed-v1",()=>{if(boardingPilot){if(busTransferActive()&&state.item?.id==="monika-260"&&state.loaded){renderClock()}else if(!renderBoardingLock())refresh({force:true})}});
 const card=createCard();
 const toggle=switchButton();
 dock(card);
 card.insertAdjacentElement("afterend",toggle);
 paintSwitch();
 // Reuse the same state and click handler; the device pack mounts at DOMContentLoaded.
 bindHeroLocation();
 if(document.readyState!=="complete")document.addEventListener("DOMContentLoaded",bindHeroLocation,{once:true});
 const themeWatcher=new MutationObserver(()=>{state.autoId=null;state.confirmedZone=null;paintSwitch();refresh({force:true});considerLocation()});
 themeWatcher.observe(document.documentElement,{attributes:true,attributeFilter:["data-guardian-profile"]});
 // Existing BKK Live module creates its bar asynchronously. Append without replacing it.
 const observer=new MutationObserver(()=>{if(holder.querySelector("#hhBkkLiveBarV796")){dock(card);observer.disconnect()}});
 observer.observe(holder,{childList:true});
 setTimeout(()=>observer.disconnect(),20000);
 // No download until pinned card enters the user's viewport.
 if(typeof IntersectionObserver==="function"){
  const shown=new Set();
  const io=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(entry.isIntersecting)shown.add(entry.target);
    else shown.delete(entry.target);
   }
   const wasVisible=state.visible;
   state.visible=shown.size>0;
   if(state.visible&&!wasVisible){refresh({force:true});considerLocation()}
  },{rootMargin:"180px 0px"});
  io.observe(card);
  // The passive hero preview shares this SAME official timetable and refresh;
  // never create a second BKK downloader, controller or GPS observer.
  const observeHero=()=>{
   const hero=document.getElementById("guardianSmartMatchMicroV1");
   if(hero)io.observe(hero);
  };
  observeHero();
  window.addEventListener("hh-smart-match-hero-mounted-v1",observeHero);
 }else{state.visible=true;refresh({force:true});considerLocation()}
 window.addEventListener("storage",e=>{
  if(e.key===AUTO_KEY||e.key===ACTIVE){
   const changed=syncSavedSelection();
   if(changed&&state.visible)refresh({force:true});
   considerLocation();
  }
  if(e.key===STUDIO_LIBRARY_KEY){refresh({force:true})}
  if(e.key===STORAGE||e.key===ACTIVE||e.key===Z_STORAGE||e.key===Z_ACTIVE){refresh({force:true});if(e.key===ACTIVE||e.key===STORAGE)considerLocation()}
  if(e.key===focusKey(activeProfile()))renderClock();
 });
 window.addEventListener("pageshow",()=>{considerLocation();if(state.visible)refresh({force:true})});
 document.addEventListener("visibilitychange",()=>{
  if(!document.hidden){considerLocation();if(state.visible)refresh({force:false})}
 });
 window.addEventListener("focus",()=>{considerLocation();if(state.visible)refresh({force:false})});
 window.addEventListener("hh-smart-match-predictions-updated-v1",()=>{if(state.visible)renderClock()});
 // Local display refresh only; the 10s interval never polls BKK or GPS.
 setInterval(()=>{if(state.visible)renderClock()},10000);
 // Poll only an already cached verified Family Guard fix; no new GPS requests.
 setInterval(considerLocation,12000);
 // A local event enables deterministic QA and timely foreground refresh.
 window.addEventListener("hh-smart-location-check-v1",considerLocation);
 window.addEventListener("hh-travel-favorites-changed",considerLocation);
}
