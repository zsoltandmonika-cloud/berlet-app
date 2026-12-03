/* Family Guard Smart Match V4: current-route deep link, legible native-link header.
 * Presentation-only mirror of the existing Smart Match pin.
 * Zero independent BKK/API/GPS/DB calls; the entire header is one native link.
 * The golden 8-signal dashboard, glass dimensions and hero remain immutable.
 */
(function(w,d){
 "use strict";
 const PANEL="guardianSmartMatchMicroV1";
 const SOURCE="hhSmartMatchPinV1";
 // Reuse the sanitized stop predictions already published by the map.
 // No network requests, no effect on the scheduled departure or RAG.
 function busDelay(source,now=Date.now()){
  const stop=source.dataset.busStopId,ms=Number(source.dataset.busDeparture);
  const api=w.HH_BKK_SMART_DELAY_V1;
  if(!api)return {reason:"A késésfeldolgozó modul még nem elérhető."};
  if(!stop||!source.dataset.busDeparture||!Number.isSafeInteger(ms))return {reason:"A kiválasztott indulás pontos megállóazonosítója hiányzik."};
  try{
   // The map publishes the same sanitized live batch directly in this page.
   // An explicit null invalidates previous data; never resurrect a stale cache.
   const doc=Object.prototype.hasOwnProperty.call(w,"HH_BKK_SMART_MATCH_SNAPSHOT_V1")?
    w.HH_BKK_SMART_MATCH_SNAPSHOT_V1:
    JSON.parse(w.localStorage.getItem("hh-bkk-smart-match-fyi-v937")||"null");
   if(!doc)return {reason:"Az utolsó élő adatcsomagban nincs használható indulási késésadat."};
   const stamp=Date.parse(doc?.generatedAt||"");
   if(doc?.schemaVersion!==1||doc.source!=="BKK Zrt., CC BY 4.0"||
    !Number.isFinite(stamp)||stamp>now+10000||now-stamp>90000||
    !Array.isArray(doc.rows)||doc.rows.length>1800)return {reason:"Az élő indulási adatcsomag lejárt vagy nem ellenőrizhető."};
   const valid=p=>p&&p.routeKey==="bus:260"&&
    typeof p.stopId==="string"&&/^(?:BKK_)?[A-Za-z0-9_-]{2,30}$/.test(p.stopId)&&
    Number.isSafeInteger(p.scheduledMs)&&Number.isSafeInteger(p.predictedMs)&&
    Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&
    Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30000&&
    p.predictedMs>=now-180000&&p.predictedMs<=now+7200000&&
    p.asOf===doc.generatedAt&&(p.delayPrecision===undefined||p.delayPrecision==="minute");
   const rows=doc.rows.filter(valid);
   const exactCandidates=rows.filter(p=>api.normalizeStop(p.stopId)===api.normalizeStop(stop)&&Math.abs(p.scheduledMs-ms)<=30000);
   // The map's verified physical-vehicle delay is the primary display value.
   // The server already associates it with the unique scheduled GTFS trip.
   // Never select by proximity, route number alone, or an ambiguous departure.
   const vehicleCandidates=Array.isArray(doc.vehicleRows)&&doc.vehicleRows.length<=400?
    doc.vehicleRows.filter(p=>valid(p)&&p.delayPrecision==="minute"&&
     api.normalizeStop(p.stopId)===api.normalizeStop(stop)&&Math.abs(p.scheduledMs-ms)<=30000):[];
   const vehicleMatch=exactCandidates.length<=1&&vehicleCandidates.length===1?
    api.matchStopPrediction(vehicleCandidates,"bus:260",stop,ms,now):null;
   const vehicleFallback=!!vehicleMatch;
   let pred=vehicleMatch||api.matchStopPrediction(rows,"bus:260",stop,ms,now);
   if(!pred)return {reason:exactCandidates.length>1||vehicleCandidates.length>1?
    "Több lehetséges élő indulás; a konkrét járat nem azonosítható egyértelműen.":
    "A kiválasztott megállóhoz és indulási időhöz nincs egyértelmű élő egyezés."};
   const status=api.classify(pred.delaySeconds,pred.asOf,now);
   if(status.status==="unknown")return {reason:"A járat élő késésadata lejárt vagy nem ellenőrizhető."};
   const mins=Math.ceil(Math.abs(pred.delaySeconds)/60);
   const approx=pred.delayPrecision==="minute";
   return {text:(pred.delaySeconds>0?"−":pred.delaySeconds<0?"+":"")+mins+" perc",
    label:pred.delaySeconds>0?"Késik":pred.delaySeconds===0&&approx?"Becsült":"Pontos",
    description:(vehicleFallback?"Közelítő, azonosított jármű BKK-késése: ":approx?"Közelítő BKK-adat: ":"BKK élő adat: ")+status.description,
    rag:pred.delaySeconds<0||pred.delaySeconds===0&&!approx?"green":
     (pred.delaySeconds<=300)?"amber":"red"};
  }catch(_){return {reason:"A késésadat feldolgozása sikertelen."}}
 }
 function mount(){
  if(d.documentElement.dataset.hhDevicePackLiveV1056!=="on")return false;
  const host=d.getElementById("guardianDevicePackLogoV1054");
  if(!host||!host.querySelector(".fg-brand-image-v1056"))return false;
  if(d.getElementById(PANEL))return true;
  const display=d.createElement("a");
  display.id=PANEL;
  display.className="hh-smart-match-micro-v1";
  const ROUTE_HOME="/berlet-app/healthhub/guardian/smart-260-connect/";
  display.href=ROUTE_HOME;
  display.setAttribute("aria-label","Smart Match főoldal megnyitása");
  const heading=d.createElement("span");
  heading.className="hh-smm-heading-v1";
  heading.textContent="SMART MATCH";
  const route=d.createElement("span");
  route.className="hh-smm-route-v1";
  route.textContent="260 · MENETREND";
  const note=d.createElement("span");
  note.className="hh-smm-note-v1";
  note.textContent="Indulási adatra vár";
  const time=d.createElement("strong");
  time.className="hh-smm-time-v1";
  time.textContent="–:–";
  // Fully fill the EXISTING brand/header cell; never touch its grid track.
  const source=d.createElement("span");
  source.className="hh-smm-source-v2";
  source.textContent="BKK MENETREND";
  const top=d.createElement("div");
  top.className="hh-smm-top-v2";
  top.append(heading,source);
  const core=d.createElement("div");
  core.className="hh-smm-core-v2";
  const busTime=d.createElement("span");
  busTime.className="hh-smm-bus-time-v1";
  busTime.hidden=true;
  const departureLabel=d.createElement("span");
  departureLabel.className="hh-smm-departure-label-v1";
  departureLabel.hidden=true;
  const busLabel=d.createElement("span");
  busLabel.className="hh-smm-bus-label-v2";
  busLabel.hidden=true;
  const delta=d.createElement("span");
  delta.className="hh-smm-bus-delay-v1";
  delta.hidden=true;
  const deltaValue=d.createElement("span");
  deltaValue.className="hh-smm-delay-value-v1";
  const deltaStatus=d.createElement("span");
  deltaStatus.className="hh-smm-delay-status-v1";
  delta.append(deltaValue,deltaStatus);
  core.append(route,busLabel,busTime,delta,departureLabel,time);
  const transfer=d.createElement("span");
  transfer.className="hh-smm-transfer-v2";
  transfer.hidden=true;
  const foot=d.createElement("div");
  foot.className="hh-smm-foot-v2";
  foot.append(note,transfer);
  display.append(top,core,foot);
  // The original logo remains in the DOM, for instant CSS rollback.
  host.appendChild(display);
  host.classList.add("hh-smart-match-micro-active-v1");
  host.setAttribute("role","group");
  host.setAttribute("aria-label","Smart Match indulási információ és megnyitás");

  let observed=null, mirror=null;
  function routeHref(source){
   // Reuse the existing pinned Smart Match card's profile-bound route URL.
   // This card already resolves Citronella to the full home-to-work journey.
   const profile=d.documentElement.dataset.guardianProfile==="m"?"m":"z";
   const fallback=ROUTE_HOME+"?profile="+profile;
   const raw=source?.getAttribute("href")||source?.href;
   if(!raw)return fallback;
   try{
    const link=new URL(raw,w.location.href);
    if(link.origin!==w.location.origin||link.pathname!==ROUTE_HOME||
       link.searchParams.get("profile")!==profile)return fallback;
    const id=link.searchParams.get("id");
    if(link.searchParams.get("pinned")==="1"&&
       (!id||!/^[\w-]{1,90}$/.test(id)))return fallback;
    return link.pathname+link.search+link.hash;
   }catch(_){return fallback}
  }
  function update(){
   const source=d.getElementById(SOURCE);
   if(!source)return;
   const state=source.dataset.state||"idle";
   display.href=routeHref(source);
   const candidate=source.querySelector("#hhSmartMatchPinTimeV1")?.textContent?.trim()||"";
   const line=source.querySelector(".hh-smart-match-pin-label")?.textContent?.trim()||"";
   const detail=source.querySelector("#hhSmartMatchPinNoteV1")?.textContent?.trim()||"";
   const manual=source.dataset.temporaryPin==="on";
   const cleanDetail=manual?detail.replace(/^📌\s*/,""):detail;
   const valid=state==="ready"&&/^[0-2]?[0-9]:[0-5][0-9]$/.test(candidate);
   time.textContent=valid?candidate:"–:–";
   heading.textContent=manual?"📌 SMART MATCH":"SMART MATCH";
   const routeLabel=valid?(line.replace("🚌 ","")||"MENETREND"):"260 · MENETREND";
   const routeId=new URL(display.href,w.location.href).searchParams.get("id");
   route.textContent=routeLabel==="260 · BÉCSI ÚT"&&routeId==="monika-260"?
    routeLabel+" - HOME":
    routeLabel==="260 · CITRONELLA"&&routeId==="monika-home-to-office"?
    "260 · HOME (Citronella) - Work":routeLabel;
   // Only an explicitly matched tram segment from the CURRENT Smart Match
   // note may appear here. Do not invent or infer 17/19 connections.
   const pieces=valid?cleanDetail.split(/\s*·\s*/).map(x=>x.trim()).filter(Boolean):[];
   const matched=pieces.find(x=>/^🚋\s+/.test(x))||"";
   const remaining=pieces.filter(x=>x!==matched).join(" · ");
   // Promote only an explicitly supplied origin time; never calculate one here.
   const expectedOrigin=routeId==="monika-260"?"Irodából":
    routeId==="monika-home-to-office"?"Otthonról":"";
   const originPart=pieces.find(x=>/^(Irodából|Otthonról) (?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(x)&&
    x.startsWith(expectedOrigin+" "));
   const elastic=valid&&source.dataset.elastic==="on";
   const promote=!!(valid&&expectedOrigin&&routeLabel.startsWith("260 · ")&&(originPart||elastic));
   const tomorrow=pieces.includes("Holnap");
   display.dataset.departureFirst=promote?"on":"off";
   busTime.hidden=!promote;
   departureLabel.hidden=!promote;
   busLabel.hidden=!promote;
   busLabel.textContent=promote?routeLabel.split(" · ")[0]:"";
   busTime.textContent=promote?candidate:"";
   const lastKnown=elastic&&source.dataset.elasticSource==="last-known";
   const seconds=Number(source.dataset.elasticDelay);
   const elasticLive=elastic&&source.dataset.elasticDelay!==""&&Number.isInteger(seconds);
   const delayResult=elastic?(elasticLive?{text:(seconds>0?"−":seconds<0?"+":"")+Math.ceil(Math.abs(seconds)/60)+" perc",
    label:seconds>0?"Késik":seconds===0&&source.dataset.elasticApprox==="on"?"Becsült":"Pontos",
    rag:source.dataset.urgency,description:"Az azonosított 260-as járat élő eltérése"}:{reason:"Nincs friss, egyértelmű járatadat"}):promote?busDelay(source):null;
   const live=delayResult?.text?delayResult:null;
   delta.hidden=!promote;
   deltaValue.textContent=live?live.text:promote?(lastKnown?"Jelre vár":"Nincs élő adat"):"";
   deltaStatus.textContent=live?live.label:"";
   deltaStatus.hidden=!live;
   delta.dataset.rag=live?.rag||"unknown";
   delta.title=live?.description||(promote?(delayResult?.reason||"Ehhez a 260-as induláshoz nincs friss, ellenőrzött BKK-késésadat."):"");
   delta.setAttribute("aria-label",delta.title);
   departureLabel.textContent=promote?(tomorrow?"Holnap · ":"")+expectedOrigin:"";
   if(promote)time.textContent=originPart?originPart.slice(expectedOrigin.length+1):"–:–";
   const secondary=pieces.filter(x=>x!==matched&&(!promote||(x!==originPart&&x!=="Holnap"))).join(" · ");
   display.dataset.departureDetail=promote&&(secondary||matched)?"on":"off";
   transfer.textContent=matched;
   transfer.hidden=!matched;
   note.textContent=valid?(promote?secondary:(remaining||"Menetrendi idő")):
    state==="loading"?"Menetrend betöltése":
    state==="error"?"Menetrend nem elérhető":
    state==="empty"?"Nincs következő indulás":
    state==="inactive"?"Nincs aktív indulás":
    "Indulási adatra vár";
   display.title="Smart Match · "+(valid?(lastKnown?"260-as utolsó ismert várható indulás ":elastic&&live?"260-as várható indulás ":"260-as menetrendi indulás ")+candidate+" · "+detail:note.textContent)+
    (elastic&&live?" · BKK élő becslés":" · Tájékoztató menetrend");
   display.dataset.status=valid?"ready":"inactive";
   const urgency=valid&&["green","amber","red"].includes(source.dataset.urgency)?source.dataset.urgency:"unknown";
   display.dataset.urgency=urgency;
   const urgencyText=elastic?(live?.label||"Nincs élő adat"):{green:"Kényelmes indulás",amber:"Indulj most",red:"Várhatóan lekésted",unknown:"Indulási tartalék nem ismert"}[urgency];
   display.dataset.elastic=elastic?"on":"off";
   display.querySelector(".hh-smm-source-v2").textContent=elastic?(live?"BKK ÉLŐ":lastKnown?"UTOLSÓ ADAT":"BKK MENETREND"):urgency==="amber"?"INDULJ MOST":urgency==="red"?"VÁRHATÓAN KÉSŐ":"BKK MENETREND";
   if(valid)display.title+=" · "+urgencyText;
   if(live)display.title+=" · "+live.description;
   const isRouteLink=new URL(display.href,w.location.href).searchParams.get("pinned")==="1";
   display.setAttribute("aria-label",valid?
    "Aktuális Smart Match "+(isRouteLink?"útvonal":"főoldal")+" megnyitása · "+route.textContent+" · "+(promote?departureLabel.textContent+" "+time.textContent+" · 260-as busz indulása "+candidate:"menetrend szerinti indulás "+candidate)+" · "+urgencyText+(live?" · "+live.description:""):
    "Aktuális Smart Match "+(isRouteLink?"útvonal":"főoldal")+" megnyitása");
  }
  w.addEventListener("hh-smart-match-predictions-updated-v1",update);
  w.addEventListener("storage",e=>{if(e.key==="hh-bkk-smart-match-fyi-v937")update()});
  function attach(){
   const source=d.getElementById(SOURCE);
   if(!source)return false;
   if(observed===source)return true;
   if(mirror)mirror.disconnect();
   observed=source;
   mirror=new MutationObserver(update);
   mirror.observe(source,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["data-state","href","data-temporary-pin","data-urgency","data-bus-stop-id","data-bus-departure","data-elastic","data-elastic-delay","data-elastic-approx","data-elastic-source"]});
   update();
   return true;
  }
  if(!attach()){
   const transit=d.getElementById("hhTransitPanel");
   if(transit){
    const watcher=new MutationObserver(()=>{if(attach())watcher.disconnect()});
    watcher.observe(transit,{childList:true,subtree:true});
   }
  }
  // Existing pin owns the schedule and can now activate its same cached data
  // when this read-only hero screen is on screen.
  // Pure layout adaptation within the existing fixed-size header cell.
  // No timers, additional GPS, BKK or network operations. Native anchor handles tap and keyboard.
  function fit(){
   const r=host.getBoundingClientRect();
   display.dataset.fit=r.height<34?"short":r.width<165?"narrow":"full";
  }
  if(typeof ResizeObserver==="function"){
   const sizeObserver=new ResizeObserver(fit);
   sizeObserver.observe(host);
  }
  fit();
  w.dispatchEvent(new Event("hh-smart-match-hero-mounted-v1"));
  return true;
 }
 if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",mount,{once:true});
 else if(!mount())d.addEventListener("DOMContentLoaded",mount,{once:true});
 w.HH_GUARDIAN_SMART_MATCH_MICRO_V1=Object.freeze({mount});
})(window,document);
