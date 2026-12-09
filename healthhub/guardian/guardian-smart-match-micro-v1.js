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

  // Step 3: local interactive pilot. The live scheduler and Family Guard
  // publication remain independent. Store only an explicitly confirmed leg
  // in this tab, not a GPS-derived or server-published vehicle assertion.
  const boardingPreview=new URL(w.location.href).searchParams.get("boardingPreview")==="1";
  const boarding=boardingPreview?d.createElement("button"):null;
  const boardingNames={bus:"busz",tram:"villamos",hev:"HÉV"};
  const boardingStatus={bus:"Buszon vagy",tram:"Villamoson vagy",hev:"HÉV-en vagy"};
  const boardingGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="12" height="16" rx="3"/><path d="M5.5 6h7v6h-7zM3 14h12M6 19v2m6-2v2M22 11h-5m2-3-3 3 3 3"/></svg>';
  const engagedGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="12" height="16" rx="3"/><path d="M5.5 6h7v6h-7zM3 14h12M6 19v2m6-2v2M12 11h10m-3-3 3 3-3 3"/></svg>';
  const boardingKey="hh-smart-match-boarding-pilot-v1:";
  const localBoarding=new Map();
  let boardingCandidate=null;
  function validLine(mode,line){
   return typeof line==="string"&&(/^[0-9]{1,3}[A-Z]?$/.test(line)||(mode==="hev"&&/^H[0-9]{1,2}$/.test(line)));
  }
  function plannedConnection(l,departMs,now){
   return l&&["bus","tram","hev","subway","rail","trolleybus"].includes(l.mode)&&validLine(l.mode,l.line)&&
    Number.isSafeInteger(l.ms)&&Number.isSafeInteger(departMs)&&l.ms>departMs&&l.ms-departMs<14400000&&l.ms>now?
    {mode:l.mode,line:l.line,ms:l.ms}:null;
  }
  function validBoarding(x,profile,now){
   return !!(x&&["m","z"].includes(profile)&&x.profile===profile&&
    Object.prototype.hasOwnProperty.call(boardingNames,x.mode)&&validLine(x.mode,x.line)&&
    Number.isSafeInteger(x.departMs)&&Number.isSafeInteger(x.confirmedAt)&&
    x.confirmedAt<=now&&now-x.confirmedAt<4*3600000&&
    Math.abs(x.departMs-x.confirmedAt)<4*3600000&&
    typeof x.routeId==="string"&&/^[\w-]{1,90}$/.test(x.routeId)&&
    typeof x.routeTitle==="string"&&x.routeTitle.length<=120&&
    typeof x.time==="string"&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(x.time));
  }
  function transferCandidate(x,now){
   if(x?.phase!=="transfer"||!Number.isSafeInteger(x.alightedAt)||x.alightedAt<x.confirmedAt||x.alightedAt>now)return null;
   const next=plannedConnection(x.following,x.departMs,x.confirmedAt);
   if(!next||!Object.prototype.hasOwnProperty.call(boardingNames,next.mode))return null;
   return {profile:x.profile,routeId:x.routeId,routeTitle:x.routeTitle,mode:next.mode,line:next.line,departMs:next.ms,
    time:new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(next.ms))};
  }
  function readBoarding(profile){
   if(!boarding||!["m","z"].includes(profile))return null;
   let x=localBoarding.get(profile);
   if(x===undefined)try{x=JSON.parse(w.sessionStorage.getItem(boardingKey+profile)||"null")}catch(_){}
   if(validBoarding(x,profile,Date.now())&&(x.phase===undefined||x.phase==="engaged"||transferCandidate(x,Date.now())))return x;
   localBoarding.delete(profile);
   try{w.sessionStorage.removeItem(boardingKey+profile)}catch(_){}
   return null;
  }
  function saveBoarding(profile,x){
   localBoarding.set(profile,x);
   try{if(x)w.sessionStorage.setItem(boardingKey+profile,JSON.stringify(x));else w.sessionStorage.removeItem(boardingKey+profile)}catch(_){}
  }
  function paintBoarding(candidate,engaged){
   if(!boarding)return;
   const x=engaged||candidate;
   boarding.hidden=!x;boarding.disabled=!x;
   boarding.setAttribute("aria-pressed",engaged?"true":"false");
   if(!x){delete boarding.dataset.vehicleMode;delete boarding.dataset.engaged;return}
   boarding.dataset.vehicleMode=x.mode;
   boarding.dataset.engaged=engaged?"on":"off";
   const glyph=engaged?engagedGlyph:boardingGlyph;
   if(boarding.innerHTML!==glyph)boarding.innerHTML=glyph;
   boarding.title=engaged?"Leszállás · "+x.line+" · "+boardingStatus[x.mode]:
    "Felszálltam · "+x.line+" · "+boardingNames[x.mode];
   boarding.setAttribute("aria-label",boarding.title);
  }
  function showEngagedPreview(x){
   if(!x)return;
   display.dataset.boardingEngaged="on";
   display.dataset.tramConnection="on";
   display.dataset.status="ready";
   route.textContent=x.routeTitle;
   display.href=ROUTE_HOME+"?profile="+x.profile+"&pinned=1&id="+encodeURIComponent(x.routeId);
   tram.hidden=false;tram.dataset.available="on";
   if(tram.dataset.vehicleMode!==x.mode)tramIcon.innerHTML=vehicleIcons[x.mode]||vehicleIcons.rail;
   tram.dataset.vehicleMode=x.mode;tram.dataset.line=x.line;
   tramLine.textContent=x.line;tramTime.textContent=x.time;
   tram.title=x.line+" · kézzel megerősített felszállás · eredeti célidő";
   tram.setAttribute("aria-label",tram.title);
   // No stale departure recommendation from a different vehicle while engaged.
   busTime.textContent="–:–";time.textContent="–:–";
   if(!busLabel.hidden)busLabel.textContent=x.mode==="bus"?x.line:"";
   if(!departureLabel.hidden)departureLabel.textContent="Felszállás";
   const following=plannedConnection(x.following,x.departMs,Date.now());
   display.dataset.departureDetail=following?"on":"off";
   note.textContent=following?"Köv. "+following.line+" · "+new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(following.ms))+" (terv)":"";
   transfer.hidden=true;
   statusPill.hidden=false;statusPill.textContent=boardingStatus[x.mode];
   display.querySelector(".hh-smm-source-v2").textContent="KÉZI FELSZÁLLÁS";
   display.title=boardingStatus[x.mode]+" · "+x.line+" · helyi pilot; rögzített indulás, nem élő helyzetkövetés";
   if(following)display.title+=" · "+note.textContent;
   display.setAttribute("aria-label",display.title);
   reverse.disabled=true;
  }
  function showTransferPreview(x){
   const next=transferCandidate(x,Date.now());
   if(!next)return;
   boardingCandidate=next;
   display.dataset.boardingTransfer="on";
   display.dataset.tramConnection="on";
   display.dataset.status="ready";
   display.dataset.urgency="unknown";
   display.dataset.elastic="off";
   route.textContent=next.routeTitle;
   display.href=ROUTE_HOME+"?profile="+next.profile+"&pinned=1&id="+encodeURIComponent(next.routeId);
   tram.hidden=false;tram.dataset.available="on";
   if(tram.dataset.vehicleMode!==next.mode)tramIcon.innerHTML=vehicleIcons[next.mode]||vehicleIcons.rail;
   tram.dataset.vehicleMode=next.mode;tram.dataset.line=next.line;
   tramLine.textContent=next.line;tramTime.textContent=next.time;
   tram.title=next.line+" · "+next.time+" · eredeti tervezett csatlakozás, nem élő adat";
   tram.setAttribute("aria-label",tram.title);
   busTime.textContent="–:–";time.textContent="–:–";busLabel.textContent="";departureLabel.textContent="";
   transfer.hidden=true;display.dataset.departureDetail="on";
   note.textContent=next.departMs<=Date.now()?"Lejárt tervidő · ellenőrizd":"Tervezett csatlakozás";
   statusPill.hidden=false;statusPill.textContent="Átszállás";
   display.querySelector(".hh-smm-source-v2").textContent="KÉZI LESZÁLLÁS";
   display.title="Átszállás · "+tram.title+" · "+note.textContent;
   display.setAttribute("aria-label",display.title);
   reverse.disabled=true;
   paintBoarding(next,null);
  }
  if(boarding){
   boarding.id="qlSmartMatchBoardingPreviewV1";
   boarding.type="button";boarding.disabled=true;boarding.hidden=true;
   boarding.innerHTML=boardingGlyph;host.appendChild(boarding);
   boarding.addEventListener("click",e=>{
    e.preventDefault();e.stopPropagation();
    const profile=d.documentElement.dataset.guardianProfile;
    const active=readBoarding(profile);
    if(active&&active.phase!=="transfer"){
     if(!w.confirm("Leszálltál a "+active.line+" jelzésű járműről?"))return;
     const transferRecord={...active,phase:"transfer",alightedAt:Date.now()};
     saveBoarding(profile,transferCandidate(transferRecord,Date.now())?transferRecord:null);
     try{w.navigator.vibrate?.([20,25,40])}catch(_){}
    }else{
     const x=active?.phase==="transfer"?transferCandidate(active,Date.now()):boardingCandidate;
     if(!x||x.profile!==profile||boarding.hidden||boarding.disabled)return;
     const record={...x,phase:"engaged",confirmedAt:Date.now()};
     if(!validBoarding(record,profile,Date.now()))return;
     saveBoarding(profile,record);
     try{w.navigator.vibrate?.([20,25,40])}catch(_){}
    }
    w.dispatchEvent(new Event("hh-smart-match-boarding-pilot-changed-v1"));
    update();
   });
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
  function renderComfort(){
   try{w.HH_GUARDIAN_COMFORT_PREVIEW_V1?.render({panel:display,boarding,vehicleIcons})}catch(_){}
  }
  function update(){
   try{updateNative()}finally{renderComfort()}
  }
  function updateNative(){
   const source=d.getElementById(SOURCE);
   const profile=d.documentElement.dataset.guardianProfile;
   const qlOn=d.documentElement.dataset.shoQuietLuxury==="on";
   const record=qlOn?readBoarding(profile):null;
   const engaged=record?.phase==="transfer"?null:record;
   boardingCandidate=null;delete display.dataset.boardingEngaged;delete display.dataset.boardingTransfer;
   if(record?.phase==="transfer"){showTransferPreview(record);return;}
   if(!source){display.dataset.sourceMissing="on";reverse.hidden=true;tram.hidden=true;delete tram.dataset.vehicleMode;paintBoarding(null,engaged);showEngagedPreview(engaged);return;}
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
   const nextReady=ql&&valid&&sameProfile&&["bus","tram","hev","subway","rail","trolleybus"].includes(mode)&&validLine(mode,nextLine)&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(nextTime);
   if(boarding&&!source.dataset.boardingLock&&nextReady&&Object.prototype.hasOwnProperty.call(boardingNames,mode)&&routeId&&/^[\w-]{1,90}$/.test(routeId)){
    const departMs=Number(source.dataset.nextVehicleEpoch);
    if(source.dataset.nextVehicleEpoch&&Number.isSafeInteger(departMs)&&Math.abs(departMs-Date.now())<4*3600000)
     boardingCandidate={profile:expected,mode,line:nextLine,time:nextTime,departMs,routeId,routeTitle:route.textContent,
      following:plannedConnection({mode:source.dataset.followingVehicleMode,line:source.dataset.followingVehicleLine,ms:Number(source.dataset.followingVehicleEpoch)},departMs,Date.now()),
      ...(mode==="bus"&&nextLine==="260"&&source.dataset.busDeparture&&source.dataset.busStopId?{
       busStopId:source.dataset.busStopId,busScheduledMs:Number(source.dataset.busDeparture),
       tripId:source.dataset.busTripId||null,vehicleId:source.dataset.busVehicleId||null}: {})};
   }
   paintBoarding(boardingCandidate,engaged);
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
   showEngagedPreview(engaged);
  }
  function attach(){
   const source=d.getElementById(SOURCE);
   if(!source)return false;
   if(observed===source)return true;
   if(mirror)mirror.disconnect();
   observed=source;
   mirror=new MutationObserver(update);
   mirror.observe(source,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["data-state","href","data-temporary-pin","data-urgency","data-elastic","data-elastic-source","data-elastic-delay","data-quick-reverse-id","data-quick-reverse-title","data-next-vehicle-mode","data-next-vehicle-line","data-next-vehicle-time","data-next-vehicle-epoch","data-following-vehicle-mode","data-following-vehicle-line","data-following-vehicle-epoch","data-boarding-lock"]});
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
   renderComfort();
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
