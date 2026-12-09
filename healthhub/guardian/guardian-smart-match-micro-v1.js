/* Family Guard Smart Match V4: current-route deep link, legible native-link header.
 * Presentation-only mirror of the existing Smart Match pin.
 * Zero independent BKK/API/GPS/DB calls; the entire header is one native link.
 * The golden 8-signal dashboard, glass dimensions and hero remain immutable.
 */
(function(w,d){
 "use strict";
 const PANEL="guardianSmartMatchMicroV1";
 const SOURCE="hhSmartMatchPinV1";
 function mount(){
  if(d.documentElement.dataset.hhDevicePackLiveV1056!=="on")return false;
  const host=d.getElementById("guardianDevicePackLogoV1054");
  if(!host||host.dataset.liveLogoV1056!=="ready")return false;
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
  core.append(route,busLabel,busTime,departureLabel,time);
  const transfer=d.createElement("span");
  transfer.className="hh-smm-transfer-v2";
  transfer.hidden=true;
  const tram=d.createElement("span");
  tram.className="hh-smm-tram-v3";
  tram.hidden=true;
  const tramIcon=d.createElement("span");
  tramIcon.className="hh-smm-tram-icon-v3";
  tramIcon.innerHTML="<svg viewBox=\"0 0 48 48\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M17 11 12 4h24l-5 7M24 4v7\" fill=\"none\" stroke=\"#ffe05a\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/><rect x=\"7\" y=\"12\" width=\"34\" height=\"30\" rx=\"8\" fill=\"#ffc400\" stroke=\"#fff09a\" stroke-width=\"1.5\"/><path d=\"M12 19q0-3 3-3h18q3 0 3 3v11H12z\" fill=\"#124b50\"/><path d=\"M24 16v14\" stroke=\"#78b8b6\" stroke-width=\"1.5\"/><path d=\"M11 35h26\" stroke=\"#d88b00\" stroke-width=\"2\"/><circle cx=\"14\" cy=\"37\" r=\"2.5\" fill=\"#fff9c4\"/><circle cx=\"34\" cy=\"37\" r=\"2.5\" fill=\"#fff9c4\"/><path d=\"m15 43-4 4m22-4 4 4\" stroke=\"#ffe05a\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>";
  const originalTramIcon=tramIcon.innerHTML;
  const vehicleIcons={tram:originalTramIcon,bus:'<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="#e5f8ff" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="3" width="22" height="24" rx="5" fill="#087db9"/><path d="M8 7h16v10H8zM5 19h22M9 23h2m10 0h2M9 27v2m14-2v2"/></svg>',rail:'<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="white" stroke-width="2"><rect x="7" y="3" width="18" height="23" rx="5"/><path d="M7 15h18M11 21h2m6 0h2M12 26l-4 4m12-4 4 4"/></svg>'};
  const tramCopy=d.createElement("span");
  tramCopy.className="hh-smm-tram-copy-v3";
  const tramLine=d.createElement("strong");
  const tramTime=d.createElement("span");
  tramCopy.append(tramLine,tramTime);
  tram.append(tramIcon,tramCopy);
  core.append(tram);
  const foot=d.createElement("div");
  foot.className="hh-smm-foot-v2";
  const statusPill=d.createElement("span");statusPill.className="ql-smm-status";statusPill.hidden=true;foot.append(note,transfer,statusPill);
  display.append(top,core,foot);
  // Original-only logo is managed independently; modern presentation does not create it.
  host.appendChild(display);
  // Independent sibling, never nest a button inside the Smart Match link.
  const reverse=d.createElement("button");
  reverse.id="qlSmartMatchQuickReverse";
  reverse.type="button";reverse.hidden=true;
  reverse.setAttribute("aria-label","Gyors irányváltás");
  reverse.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13a3 3 0 0 1 3 3M14 4l4 4-4 4M20 16H7a3 3 0 0 1-3-3m6-1-4 4 4 4"/></svg>';
  reverse.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();if(!reverse.hidden&&!reverse.disabled)w.dispatchEvent(new Event("hh-smart-match-quick-reverse-v1"))});
  host.appendChild(reverse);

  // Step 2: opt-in, presentation-only boarding control. Disabled until
  // explicit Journey Engagement is implemented; never dispatch boarding.
  const boardingPreview=new URL(w.location.href).searchParams.get("boardingPreview")==="1";
  const boarding=boardingPreview?d.createElement("button"):null;
  if(boarding){
   boarding.id="qlSmartMatchBoardingPreviewV1";
   boarding.type="button";boarding.disabled=true;boarding.hidden=true;
   boarding.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="12" height="16" rx="3"/><path d="M5.5 6h7v6h-7zM3 14h12M6 19v2m6-2v2M22 11h-5m2-3-3 3 3 3"/></svg>';
   host.appendChild(boarding);
  }
  function updateBoardingPreview(ready,mode,line){
   if(!boarding)return;
   const modes={bus:"busz",tram:"villamos",hev:"HÉV"};
   const show=ready&&Object.prototype.hasOwnProperty.call(modes,mode);
   boarding.hidden=!show;
   if(!show){delete boarding.dataset.vehicleMode;return}
   boarding.dataset.vehicleMode=mode;
   boarding.title="Felszálltam · "+line+" · "+modes[mode]+" (vizuális előnézet, még nem aktív)";
   boarding.setAttribute("aria-label",boarding.title);
  }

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
   if(!source){display.dataset.sourceMissing="on";reverse.hidden=true;tram.hidden=true;delete tram.dataset.vehicleMode;updateBoardingPreview(false,"","");return;}
   delete display.dataset.sourceMissing;
   const ql=d.documentElement.dataset.shoQuietLuxury==="on";
   const expected=d.documentElement.dataset.guardianProfile;
   let sameProfile=false;
   try{const u=new URL(source.getAttribute("href")||source.href,w.location.href);sameProfile=(expected==="m"||expected==="z")&&u.origin===w.location.origin&&u.pathname===ROUTE_HOME&&u.searchParams.get("profile")===expected}catch(_){}
   const state=ql&&!sameProfile?"loading":source.dataset.state||"idle";
   display.href=routeHref(source);
   reverse.hidden=!(ql&&sameProfile&&source.dataset.quickReverseId);
   reverse.disabled=state==="loading";
   reverse.title="Irányváltás: "+(source.dataset.quickReverseTitle||"ellenkező irány");
   reverse.setAttribute("aria-label",reverse.title);

   const candidate=source.querySelector("#hhSmartMatchPinTimeV1")?.textContent?.trim()||"";
   const line=source.querySelector(".hh-smart-match-pin-label")?.textContent?.trim()||"";
   const detail=source.querySelector("#hhSmartMatchPinNoteV1")?.textContent?.trim()||"";
   const manual=(!ql||sameProfile)&&source.dataset.temporaryPin==="on";
   const cleanDetail=manual?detail.replace(/^📌\s*/,""):detail;
   const valid=state==="ready"&&(ql?/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/:/^[0-2]?[0-9]:[0-5][0-9]$/).test(candidate);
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
   const live=elastic&&source.dataset.elasticSource==="live";
   const promote=!!(valid&&expectedOrigin&&routeLabel.startsWith("260 · ")&&(originPart||elastic||ql));
   const tomorrow=pieces.includes("Holnap");
   display.dataset.departureFirst=promote?"on":"off";
   if(promote)display.dataset.qlOrigin=expectedOrigin==="Irodából"?"office":"home";else delete display.dataset.qlOrigin;
   busTime.hidden=!promote;
   departureLabel.hidden=!promote;
   busLabel.hidden=!promote;
   busLabel.textContent=promote?routeLabel.split(" · ")[0]:"";
   busTime.textContent=promote?candidate:"";
   departureLabel.textContent=promote?(tomorrow?"Holnap · ":"")+expectedOrigin:"";
   if(promote)time.textContent=originPart?originPart.slice(expectedOrigin.length+1):"–:–";
   const secondary=pieces.filter(x=>x!==matched&&(!promote||(x!==originPart&&x!=="Holnap"))&&!(ql&&valid&&["green","amber","red"].includes(source.dataset.urgency)&&/^(?:indulj(?: most)?|késik|késő|várhatóan késő|pontos|indulás rendben)$/iu.test(x.trim()))).join(" · ");
   const connection=matched.match(/^🚋\s+([0-9]{1,3}[A-Z]?)\s+((?:[01]?[0-9]|2[0-3]):[0-5][0-9])$/u);
   const showTram=!!(promote&&connection);
   const reserve=ql&&promote;
   const mode=source.dataset.nextVehicleMode||"",nextLine=source.dataset.nextVehicleLine||"",nextTime=source.dataset.nextVehicleTime||"";
   const nextReady=ql&&valid&&sameProfile&&["bus","tram","hev","subway","rail","trolleybus"].includes(mode)&&/^[0-9]{1,3}[A-Z]?$/.test(nextLine)&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(nextTime);
   updateBoardingPreview(nextReady,mode,nextLine);
   const names={bus:"busz",tram:"villamos",hev:"HÉV",subway:"metró",rail:"vonat",trolleybus:"trolibusz"};
   tram.hidden=ql?!nextReady:!(showTram||reserve);
   display.dataset.stableCommute=reserve?"on":"off";
   tram.dataset.available=(ql?nextReady:showTram)?"on":"off";
   display.dataset.tramConnection=(ql?nextReady:showTram)?"on":"off";
   if(nextReady){
    if(tram.dataset.vehicleMode!==mode)tramIcon.innerHTML=vehicleIcons[mode]||(mode==="trolleybus"?vehicleIcons.bus:vehicleIcons.rail);
    tram.dataset.vehicleMode=mode;tram.dataset.line=nextLine;tramLine.textContent=nextLine;tramTime.textContent=nextTime;
    tram.setAttribute("aria-label",names[mode]+" "+nextLine+", következő indulás "+nextTime);
    tram.title=names[mode]+" "+nextLine+" · "+nextTime+" · Smart Match szerinti következő indulás";
   }else{
    if(tram.dataset.vehicleMode)tramIcon.innerHTML=originalTramIcon;
    delete tram.dataset.vehicleMode;
    tramLine.textContent=!ql&&showTram?connection[1]:!ql&&reserve?"–":"";
    if(!ql&&showTram)tram.dataset.line=connection[1];else delete tram.dataset.line;
    tramTime.textContent=!ql&&showTram?connection[2]:!ql&&reserve?"–:–":"";
    tram.setAttribute("aria-label",!ql&&showTram?connection[1]+"-es villamos, indulás "+connection[2]:"");tram.title="";
   }
   display.dataset.departureDetail=promote&&(secondary||(!showTram&&matched))?"on":"off";
   transfer.textContent=showTram?"":matched;
   transfer.hidden=showTram||!matched;
   note.textContent=valid?(promote?secondary:(remaining||"Menetrendi idő")):
    state==="loading"?"Menetrend betöltése":
    state==="error"?"Menetrend nem elérhető":
    state==="empty"?"Nincs következő indulás":
    state==="inactive"?"Nincs aktív indulás":
    "Indulási adatra vár";
   display.dataset.elastic=elastic?"on":"off";
   display.title="Smart Match · "+(valid?(live?"260-as várható indulás ":elastic?"260-as megtartott célidő ":"260-as menetrendi indulás ")+candidate+" · "+detail:note.textContent)+(live?" · BKK élő becslés":" · Nem élő adat");
   display.dataset.status=valid?"ready":"inactive";
   const urgency=valid&&["green","amber","red"].includes(source.dataset.urgency)?source.dataset.urgency:"unknown";
   display.dataset.urgency=urgency;
   statusPill.hidden=!(ql&&valid&&(urgency!=="unknown"||reserve));
   statusPill.textContent=live?source.dataset.elasticDelay>0?"Késik":source.dataset.elasticDelay<0?"Korábban":"Pontos":{green:"Időben vagy",amber:"Indulj most",red:"Késésben vagy",unknown:elastic?"Utolsó adat":"Nincs csatl."}[urgency];
   const urgencyText={green:"Kényelmes indulás",amber:"Indulj most",red:"Várhatóan lekésted",unknown:"Indulási tartalék nem ismert"}[urgency];
   display.querySelector(".hh-smm-source-v2").textContent=live?"BKK ÉLŐ":elastic?"UTOLSÓ ADAT":urgency==="amber"?"INDULJ MOST":urgency==="red"?"VÁRHATÓAN KÉSŐ":"BKK MENETREND";
   if(valid)display.title+=" · "+urgencyText;
   const isRouteLink=new URL(display.href,w.location.href).searchParams.get("pinned")==="1";
   display.setAttribute("aria-label",valid?
    "Aktuális Smart Match "+(isRouteLink?"útvonal":"főoldal")+" megnyitása · "+route.textContent+" · "+(promote?departureLabel.textContent+" "+time.textContent+" · 260-as busz indulása "+candidate:"menetrend szerinti indulás "+candidate)+" · "+urgencyText:
    "Aktuális Smart Match "+(isRouteLink?"útvonal":"főoldal")+" megnyitása");
  }
  function attach(){
   const source=d.getElementById(SOURCE);
   if(!source)return false;
   if(observed===source)return true;
   if(mirror)mirror.disconnect();
   observed=source;
   mirror=new MutationObserver(update);
   mirror.observe(source,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["data-state","href","data-temporary-pin","data-urgency","data-elastic","data-elastic-source","data-elastic-delay","data-quick-reverse-id","data-quick-reverse-title","data-next-vehicle-mode","data-next-vehicle-line","data-next-vehicle-time"]});
   update();
   return true;
  }
  new MutationObserver(update).observe(d.documentElement,{attributes:true,attributeFilter:["data-guardian-profile","data-sho-quiet-luxury"]});
  attach();
  // Rebind after native pin reconstruction, and resync on foreground return.
  // Never synthesize a route number: the current pin is the sole source.
  const transit=d.getElementById("hhTransitPanel");
  if(transit){
   const watcher=new MutationObserver(()=>{
    if(d.getElementById(SOURCE)!==observed)attach();
   });
   watcher.observe(transit,{childList:true,subtree:true});
  }
  function resync(){if(attach())update()}
  w.addEventListener("hh-smart-match-pin-rendered-v1",resync);
  w.addEventListener("pageshow",resync);
  d.addEventListener("visibilitychange",()=>{if(!d.hidden)resync()});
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
