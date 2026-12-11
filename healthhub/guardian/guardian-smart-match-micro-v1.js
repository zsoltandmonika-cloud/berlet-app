/* Family Guard Smart Match V4: current-route deep link, legible native-link header.
 * Presentation-only mirror of the existing Smart Match pin.
 * Zero independent BKK/API/GPS/DB calls; the entire header is one native link.
 * The golden 8-signal dashboard, glass dimensions and hero remain immutable.
 */
(function(w,d){
 "use strict";
 const PANEL="guardianSmartMatchMicroV1";
 const SOURCE="hhSmartMatchPinV1";
 // Clear the same journey keys before the first UI paint if this script
 // runs before the native controller. The document-scoped marker prevents
 // a second reset later in this load or on a profile switch.
 function resetJourneyOnReload(){
  const profile=d.documentElement.dataset.guardianProfile;
  const params=new URL(w.location.href).searchParams;
  const enabled=params.get("boardingPreview")!=="0"&&params.get("sh9Transit")!=="1"&&
   (params.get("boardingPreview")==="1"||d.documentElement.dataset.smartMatchBoarding==="on");
  const type=w.performance?.getEntriesByType?.("navigation")?.[0]?.type||
   (w.performance?.navigation?.type===1?"reload":"navigate");
  if(!enabled||type!=="reload"||!["m","z"].includes(profile)||w.__hhSmartMatchReloadResetV1)return;
  w.__hhSmartMatchReloadResetV1=true;
  try{
   const keys=["hh-smart-match-boarding-pilot-v1:"+profile,"hh-smart-match-family-stage-v1:"+profile,"sho-smart-match-studio-session-v1:"+profile,...(profile==="m"?["hh-smart-match-transfer-v1:m","hh-smart-match-work-transfer-v1:m"]:[])];
   const hadJourney=keys.some(key=>w.sessionStorage.getItem(key)!==null);
   for(const key of keys)w.sessionStorage.removeItem(key);
   if(hadJourney)w.localStorage.removeItem("sh9-smart-match-departure-focus-v1-"+profile);
  }catch(_){}
 }
 resetJourneyOnReload();
 function commuteTitle(profile,routeId,fallback){
 if(profile==="m"&&routeId==="studio-monika-party-office-restaurant")return "Iroda - Strike Bowling";
 if(profile==="m"&&routeId==="studio-monika-party-restaurant-home")return "Strike Bowling - Home";
 if((profile==="m"&&routeId==="family-home-to-david-anna-ii")||(profile==="z"&&routeId==="zsolt-home-to-david-anna-ii"))return "Dávidékhoz #1";
 if((profile==="m"&&routeId==="family-david-anna-to-home-ii")||(profile==="z"&&routeId==="zsolt-david-anna-to-home-ii"))return "Dávidéktól #1";
 if((profile==="m"&&routeId==="family-home-to-david-anna")||(profile==="z"&&routeId==="zsolt-home-to-david-anna"))return "Dávidékhoz #2";
 if((profile==="m"&&routeId==="family-david-anna-to-home")||(profile==="z"&&routeId==="zsolt-david-anna-to-home"))return "Dávidéktól #2";
 if(profile==="m"){
  if(routeId==="monika-260")return "Work - Home";
  if(routeId==="monika-home-to-office"||routeId==="home-citronella-260")return "Home - Work";
 }
 if(profile==="z"){
  if(routeId==="zsolt-morgan-stanley-to-home")return "Work - Home";
  if(routeId==="zsolt-home-to-morgan-stanley")return "Home - Work";
 }
 return fallback;
}
 function mount(){
  resetJourneyOnReload();
  if(d.documentElement.dataset.hhDevicePackLiveV1056!=="on")return false;
  const host=d.getElementById("guardianDevicePackLogoV1054");
  if(!host||host.dataset.liveLogoV1056!=="ready")return false;
  if(d.getElementById(PANEL))return true;
  const display=d.createElement("a");
  display.id=PANEL;
  display.className="hh-smart-match-micro-v1";
  const ROUTE_HOME="/berlet-app/healthhub/guardian/smart-260-connect/";
  display.href=ROUTE_HOME;
  display.setAttribute("aria-label","Smart Match Studio · útvonal kiválasztása");
  display.addEventListener("click",e=>{if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();const art=display.querySelector(".fg-sm-vehicle .fg-sm-art"),legacyArt=display.querySelector(".hh-smm-tram-icon-v3"),hit=[art,legacyArt].some(n=>{if(!n)return false;const b=n.getBoundingClientRect();return b.width>0&&b.height>0&&(n.contains(e.target)||(e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom))});if(hit){e.stopImmediatePropagation();if(typeof w.HH_SMART_JOURNEY_OPEN_V1==="function")w.HH_SMART_JOURNEY_OPEN_V1(e);else import("./guardian-journey-flow-v1.mjs?v=3-direct").then(()=>w.HH_SMART_JOURNEY_OPEN_V1?.()).catch(err=>{console.error("Journey Flow load failed",err);w.alert("Live Trip Flow nem tölthető be. Frissítsd az oldalt.")});return;}const p=d.documentElement.dataset.guardianProfile==="m"?"m":"z",target=new URL("/berlet-app/healthhub/guardian/smart-match-studio/",w.location.href),old=new URL(display.href,w.location.href),id=old.searchParams.get("id");target.searchParams.set("profile",p);target.searchParams.set("from","guardian");if(old.searchParams.get("profile")===p&&id&&/^[\w-]{1,90}$/.test(id))target.searchParams.set("returnId",id);target.searchParams.set("shoFamilyTheme",d.documentElement.dataset.shoQuietLuxury==="on"?"quietLuxury":"original");w.location.assign(target.href)});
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
  // Keep the existing layout until the approved 50/50 GUI step.
  // The current pin exposes mode, not a verified exact model. No fabricated model.
  function paintVehicleArt(mode,selection=null,observation=null,floor=null,line=null){
   const api=w.HH_SMART_MATCH_VEHICLE_ART_V1;
   const art=mode==="tram"?api?.plannedTramArt(floor,line):api?.selectVehicleArt(mode,selection,observation,Date.now());
   const files=art?.asset?[art.asset]:[];
   const label=mode==="tram"?(art?.kind==="modern"?"Új villamos":art?.kind==="classic"?"Régi villamos":"Villamos"):mode==="bus"?"Busz":art?.label||"";
   const key=mode+"|"+files.join("|")+"|"+(art?.kind||"");
   if(tramIcon.dataset.artKey===key)return;
   const previousKey=tramIcon.dataset.artKey||"",previousKind=tramIcon.dataset.artKind||"";
   const root=d.documentElement,quiet=root.dataset.shoQuietLuxury==="on"&&root.dataset.shoThemeScope==="familyGuard"&&root.dataset.sh9Transit!=="on";
   tramIcon.dataset.artKey=key;tramIcon.dataset.artKind=art?.kind||"unknown";tramIcon.dataset.artLabel=label;
   if(quiet){
    if(!files.length||!previousKey.startsWith(mode+"|")||previousKind!==tramIcon.dataset.artKind||!tramIcon.querySelector(".fg-sm-vehicle-images img"))tramIcon.replaceChildren();
   }else tramIcon.innerHTML=vehicleIcons[mode]||(mode==="trolleybus"?vehicleIcons.bus:vehicleIcons.rail);
   tramIcon.title=art?.kind==="illustration"?"Illusztráció; a menetrendi padlóbesorolás nincs igazolva":art?.label||label;
   if(!files.length)return;
   const wrap=d.createElement("span");wrap.className="fg-sm-vehicle-images";wrap.dataset.count=String(files.length);
   const imgs=files.map(file=>{const img=d.createElement("img");img.alt="";img.setAttribute("aria-hidden","true");img.decoding="async";return {img,file}});
   let loaded=0;
   for(const {img,file} of imgs){
    wrap.append(img);
    img.onload=async()=>{try{if(img.decode)await img.decode()}catch(_){}if(++loaded===imgs.length&&tramIcon.dataset.artKey===key&&imgs.every(x=>x.img.naturalWidth))tramIcon.replaceChildren(wrap)};
    img.src="/berlet-app/healthhub/guardian/assets/smart-match-vehicles/"+file;
   }
  }
  const tramCopy=d.createElement("span");
  tramCopy.className="hh-smm-tram-copy-v3";
  const tramLine=d.createElement("strong");
  const tramTime=d.createElement("span");
  tramCopy.append(tramLine,tramTime);
  tram.append(tramIcon,tramCopy);
  // Keep the existing dimensions; STEP 4 will place this image in its approved 50/50 cell.
  const destinationArt=d.createElement("span");
  destinationArt.className="hh-smm-destination-art-v1";
  destinationArt.hidden=true;
  destinationArt.style.cssText="flex:0 1 36px;width:36px;max-width:36px;height:30px;min-width:0;align-items:center;justify-content:center;overflow:hidden";
  const destinationImage=d.createElement("img");
  destinationImage.alt="";destinationImage.decoding="async";
  destinationImage.style.cssText="display:block;width:100%;height:100%;object-fit:contain";
  destinationArt.append(destinationImage);
  tram.append(destinationArt);
  // Private family illustration uses the existing Guardian auth client and RLS.
  // Never publish the family image as a GitHub Pages asset or persist it in local storage.
  let familyOriginSrc=null,familyOriginAttempted=false,familyOriginEpoch=0,lastOriginProfile=null,lastOriginRoute=null;
  function refreshPrivateOrigin(){
   const live=w.HH_GUARDIAN_LIVE_V785;
   if(!live?.familyAuthorized||familyOriginAttempted)return;
   const client=live.getClient?.(),read=w.HH_SMART_MATCH_DESTINATION_ART_V1?.readFamilyOriginArt;
   if(!client||!read)return;
   familyOriginAttempted=true;const epoch=familyOriginEpoch;
   read(client).then(src=>{
    if(epoch!==familyOriginEpoch||!w.HH_GUARDIAN_LIVE_V785?.familyAuthorized||!src)return;
    familyOriginSrc=src;paintDestinationArt(lastOriginProfile,lastOriginRoute);
   }).catch(()=>{});
  }
  w.addEventListener("hh-guardian-auth-changed",()=>{
   if(!w.HH_GUARDIAN_LIVE_V785?.familyAuthorized){familyOriginEpoch++;familyOriginSrc=null;familyOriginAttempted=false;}
   paintDestinationArt(lastOriginProfile,lastOriginRoute);
  });
  function paintDestinationArt(profile,routeId){
   lastOriginProfile=profile;lastOriginRoute=routeId;
   const model=w.HH_SMART_MATCH_DESTINATION_ART_V1?.selectDestinationArt(profile,routeId);
   if(!model){destinationArt.hidden=true;delete destinationArt.dataset.kind;delete destinationArt.dataset.key;destinationImage.removeAttribute("src");destinationImage.alt="";return;}
   if(model.familyOrigin)refreshPrivateOrigin();
   const privateSrc=model.familyOrigin&&w.HH_GUARDIAN_LIVE_V785?.familyAuthorized?familyOriginSrc:null;
   const key=profile+"|"+model.asset+(privateSrc?"|private-family-upgrade01":"");
   if(destinationArt.dataset.key===key)return;
   destinationArt.hidden=true;
   destinationArt.dataset.key=key;destinationArt.dataset.kind=model.kind;
   destinationArt.title=model.label;destinationImage.alt=model.label;
   destinationImage.style.filter=model.palette==="silver"?"grayscale(1)":"none";
   destinationImage.onload=()=>{if(destinationArt.dataset.key===key&&destinationImage.naturalWidth)destinationArt.hidden=false};
   destinationImage.onerror=()=>{if(destinationArt.dataset.key!==key)return;if(privateSrc){familyOriginSrc=null;paintDestinationArt(lastOriginProfile,lastOriginRoute)}else destinationArt.hidden=true};
   destinationImage.src=privateSrc||"/berlet-app/healthhub/guardian/assets/smart-match-destinations/"+model.asset;
  }
  core.append(tram);
  const foot=d.createElement("div");
  foot.className="hh-smm-foot-v2";
  const statusPill=d.createElement("span");statusPill.className="ql-smm-status";statusPill.hidden=true;foot.append(note,transfer,statusPill);
  display.append(top,core,foot);
  // Reuse the current card and the same art nodes, not a second user-facing card.
  // Existing mirror fields remain the source of truth for the new layout.
  const symmetric=d.createElement("div");
  symmetric.className="fg-sm-symmetric-v1";symmetric.hidden=true;
  symmetric.innerHTML='<div class="fg-sm-route"></div><div class="fg-sm-pair"><div class="fg-sm-half fg-sm-vehicle"><div class="fg-sm-art"></div><div class="fg-sm-data"><strong></strong><span></span></div></div><div class="fg-sm-half fg-sm-destination"><div class="fg-sm-art"></div></div></div><div class="fg-sm-control"><div class="fg-sm-summary"><span class="fg-sm-rag"></span><span class="fg-sm-note"></span></div><div class="fg-sm-info-row"><div class="fg-sm-origin-info"><div class="fg-sm-data"><strong></strong><span></span></div></div><div class="fg-sm-type-info"><span class="fg-sm-vehicle-caption"></span></div></div><div class="fg-sm-action-row"><div class="fg-sm-pill"><strong></strong><strong></strong></div><span class="fg-sm-action-slot" aria-hidden="true"></span></div></div>';
  display.append(symmetric);
  const sq=s=>symmetric.querySelector(s);
  const legacy=[top,core,foot];
  const layoutStyles=new Map();
  function saveLayoutStyle(el){if(!layoutStyles.has(el))layoutStyles.set(el,el.style.cssText)}
  function setLayoutStyle(el,values){saveLayoutStyle(el);for(const [k,v] of Object.entries(values))el.style.setProperty(k,v,"important")}
  // Keep the original button and its only click listener. Its visual slot
  // is inside the card; the real button stays a sibling of the native link.
  let originalBoardingStyle=null;
  function resetBoardingLayout(){
   if(!boarding||originalBoardingStyle===null)return;
   boarding.style.cssText=originalBoardingStyle;originalBoardingStyle=null;
   delete boarding.dataset.symmetricAction;
   boarding.querySelector(".fg-sm-action-label")?.remove();
  }
  function positionBoarding(){
   if(!boarding||symmetric.hidden||boarding.hidden){
    symmetric.dataset.action="off";resetBoardingLayout();return;
   }
   symmetric.dataset.action="on";
   const slot=sq(".fg-sm-action-slot"),parent=boarding.offsetParent;
   if(!parent){resetBoardingLayout();symmetric.dataset.action="off";return}
   const r=slot.getBoundingClientRect(),p=parent.getBoundingClientRect();
   if(r.width<60||r.height<20){resetBoardingLayout();symmetric.dataset.action="off";return}
   if(originalBoardingStyle===null)originalBoardingStyle=boarding.style.cssText;
   boarding.dataset.symmetricAction="on";
   const styles={left:(r.left-p.left-parent.clientLeft+parent.scrollLeft)+"px",top:(r.top-p.top-parent.clientTop+parent.scrollTop)+"px",width:r.width+"px",height:r.height+"px","min-width":r.width+"px","min-height":r.height+"px","max-width":r.width+"px","max-height":r.height+"px"};
   for(const [k,v] of Object.entries(styles))boarding.style.setProperty(k,v,"important");
   let label=boarding.querySelector(".fg-sm-action-label");
   if(!label){label=d.createElement("span");label.className="fg-sm-action-label";boarding.append(label)}
   label.textContent=boarding.dataset.engaged==="on"?"Leszállás":"Felszállás";
  }
  function restoreLayout(){
   resetBoardingLayout();
   if(symmetric.hidden)return;
   symmetric.hidden=true;delete display.dataset.symmetric;
   tram.prepend(tramIcon);tram.append(destinationArt);
   for(const [el,css] of layoutStyles)el.style.cssText=css;
   layoutStyles.clear();
  }
  function syncLayout(){
   const root=d.documentElement,mode=tram.dataset.vehicleMode;
   const active=root.dataset.shoQuietLuxury==="on"&&root.dataset.shoThemeScope==="familyGuard"&&root.dataset.qlFamilyReady==="on"&&root.dataset.sh9Transit!=="on"&&display.dataset.status==="ready"&&!tram.hidden&&!!mode&&validLine(mode,tramLine.textContent,!!display.dataset.studioProfile)&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(tramTime.textContent);
   if(!active){restoreLayout();return}
   if(symmetric.hidden){
    setLayoutStyle(display,{"display":"flex","flex-direction":"column","justify-content":"stretch","align-items":"stretch","gap":"0","padding":"2px 4px"});
    for(const el of legacy)setLayoutStyle(el,{"display":"none"});
    const artStyle={"display":"grid","place-items":"center","position":"static","width":"100%","height":"100%","max-width":"100%","max-height":"100%","min-width":"0","min-height":"0","padding":"0","margin":"0","border":"0","flex":"1 1 auto","overflow":"hidden","grid-column":"auto","grid-row":"auto"};
    setLayoutStyle(tramIcon,artStyle);
    // Keep destination hidden state authoritative, including image-load failure.
    setLayoutStyle(destinationArt,Object.fromEntries(Object.entries(artStyle).filter(([k])=>k!=="display")));
    sq(".fg-sm-vehicle .fg-sm-art").prepend(tramIcon);
    sq(".fg-sm-destination .fg-sm-art").append(destinationArt);
    symmetric.hidden=false;display.dataset.symmetric="on";
   }
   symmetric.dataset.mode=mode;
   symmetric.dataset.vehicleKind=tramIcon.dataset.artKind||"illustration";
   sq(".fg-sm-vehicle-caption").textContent=tramIcon.dataset.artLabel||"";
   sq(".fg-sm-route").textContent=route.textContent;
   const [lineCell,timeCell]=sq(".fg-sm-pill").children;
   lineCell.textContent=tramLine.textContent;timeCell.textContent=tramTime.textContent;
   // Do not show the 260 time beside a different next vehicle or invent an arrival.
   sq(".fg-sm-vehicle .fg-sm-data strong").textContent="";
   sq(".fg-sm-vehicle .fg-sm-data span").textContent="";
   const destination=destinationArt.dataset.kind==="home"?"Home":destinationArt.dataset.kind==="office"?"Iroda":destinationArt.dataset.kind==="restaurant"?"Strike Bowling":"Célállomás";
   const onboard=display.dataset.boardingEngaged==="on",nextBus=display.dataset.transferStage==="bus",nextTram=display.dataset.transferStage==="tram";
   // Personal departure reminder, not a transfer calculation. Use exactly
   // the departure shown in the left pill, before boarding, in both M commute directions.
   const routeId=new URL(display.href,w.location.href).searchParams.get("id");
   const homeStart=["monika-home-to-office","home-citronella-260"].includes(routeId)&&mode==="bus"&&tramLine.textContent==="260";
   const officeStart=routeId==="monika-260"&&mode==="tram"&&["17","19","41"].includes(tramLine.textContent);
   const familyFirst=!!display.dataset.familyRoute&&display.dataset.familyStage==="0";
   const fixedOrigin=!onboard&&!display.dataset.transferStage&&(familyFirst||(root.dataset.guardianProfile==="m"&&(homeStart||officeStart)));
   let originClock=time.textContent,originLabel=departureLabel.textContent;
   if(fixedOrigin){
    const [h,m]=tramTime.textContent.split(":").map(Number),minutes=h*60+m-10;
    const wrapped=(minutes+1440)%1440;
    originClock=String(Math.floor(wrapped/60)).padStart(2,"0")+":"+String(wrapped%60).padStart(2,"0");
    const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"});
    const clockFmt=new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    const rawEpoch=d.getElementById(SOURCE)?.dataset.nextVehicleEpoch,ms=Number(rawEpoch);
    let tomorrow=originLabel.startsWith("Holnap")&&minutes>=0;
    if(rawEpoch&&Number.isSafeInteger(ms)&&Math.abs(ms-Date.now())<3*86400000&&clockFmt.format(new Date(ms))===tramTime.textContent.padStart(5,"0")){
     originClock=clockFmt.format(new Date(ms-600000));
     tomorrow=fmt.format(new Date(ms-600000))!==fmt.format(new Date(Date.now()))&&ms-600000>Date.now();
    }
    originLabel=(tomorrow?"Holnap · ":"")+(familyFirst?(display.dataset.studioProfile?(routeId==="studio-monika-party-restaurant-home"?"Strike Bowling":routeId==="studio-monika-party-office-restaurant"?"Irodából":"Indulás"):routeId.includes("home-to-david-anna")?"Otthonról":"Dávidéktól"):homeStart?"Otthonról":"Irodából");
   }
   const originTime=fixedOrigin||(!departureLabel.hidden&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(originClock));
   const followingTime=display.dataset.followingTime,followingLine=display.dataset.followingLine;
   sq(".fg-sm-origin-info .fg-sm-data strong").textContent=nextBus||nextTram?"":onboard?(followingTime||"–:–"):originTime?originClock:"–:–";
   sq(".fg-sm-origin-info .fg-sm-data span").textContent=nextTram?(onboard?"Buszon vagy":"Következő járat"):nextBus?(onboard?"Villamoson vagy":"Következő járat"):onboard?(followingLine?"Következő: "+followingLine:"Nincs ismert csatlakozás"):originTime?originLabel:destination;
   const originCaption=sq(".fg-sm-origin-info .fg-sm-data span");
   if(display.dataset.familyRoute&&display.dataset.familyStage!=="0"){
    sq(".fg-sm-origin-info .fg-sm-data strong").textContent="";
    originCaption.textContent=onboard?(boardingStatus[display.dataset.familyOnboardMode]||"Járművön vagy"):"Következő járat";
   }
   const namedOffice=destinationArt.dataset.kind==="office"&&destinationArt.title==="Bécsi Corner Irodaház"&&!onboard&&!nextBus&&!nextTram;
   if(namedOffice){
    originCaption.dataset.buildingName="on";
    originCaption.textContent=originTime&&originLabel.startsWith("Holnap")?"Holnap · Bécsi Corner":"Bécsi Corner";
    originCaption.title=originTime?originLabel+" · "+destinationArt.title:destinationArt.title;
   }else{delete originCaption.dataset.buildingName;originCaption.removeAttribute("title");}
   if(nextTram)sq(".fg-sm-origin-info .fg-sm-data").title=display.dataset.onwardSource==="live"?"BKK élő indulási becslés; a csatlakozás elérése nem igazolt":"Következő menetrendi villamos; a csatlakozás elérése nem igazolt";else if(nextBus)sq(".fg-sm-origin-info .fg-sm-data").title="Következő 260-as indulás; a csatlakozás elérése nem igazolt";else if(onboard)sq(".fg-sm-origin-info .fg-sm-data").title=followingLine?"Rögzített menetrendi csatlakozás, nem élő adat":"Nincs ismert következő indulás";else sq(".fg-sm-origin-info .fg-sm-data").title="";
   if(fixedOrigin)sq(".fg-sm-origin-info .fg-sm-data").title="Javasolt indulás "+originClock+" · a kijelzett járatindulás előtt 10 perccel";
   const rag=sq(".fg-sm-rag");rag.textContent=statusPill.hidden?"":statusPill.textContent;rag.dataset.urgency=onboard&&!nextBus&&!nextTram?"green":display.dataset.urgency||"unknown";rag.hidden=!rag.textContent;
   sq(".fg-sm-note").textContent="";
   positionBoarding();
  }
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
  const boardingParams=new URL(w.location.href).searchParams;
  const boardingPreview=boardingParams.get("boardingPreview")!=="0"&&boardingParams.get("sh9Transit")!=="1"&&
   (boardingParams.get("boardingPreview")==="1"||d.documentElement.dataset.smartMatchBoarding==="on");
  const boarding=boardingPreview?d.createElement("button"):null;
  const boardingNames={bus:"busz",tram:"villamos",hev:"HÉV",metro:"metró",trolley:"trolibusz",rail:"vonat",other:"jármű"};
  const boardingStatus={bus:"Buszon vagy",tram:"Villamoson vagy",hev:"HÉV-en vagy",metro:"Metrón vagy",trolley:"Trolin vagy",rail:"Vonaton vagy",other:"Járművön vagy"};
  const boardingGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="12" height="16" rx="3"/><path d="M5.5 6h7v6h-7zM3 14h12M6 19v2m6-2v2M22 11h-5m2-3-3 3 3 3"/></svg>';
  const engagedGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10"/></svg>';
  const boardingKey="hh-smart-match-boarding-pilot-v1:";
  const transferKey="hh-smart-match-transfer-v1:m";
  const workTransferKey="hh-smart-match-work-transfer-v1:m";
  function workboundBus(x){return x?.profile==="m"&&x.routeId==="monika-home-to-office"&&x.mode==="bus"&&x.line==="260";}
  function workboundFollowing(x){const next=confirmedFollowing(x,Date.now());return workboundBus(x)&&next?.mode==="tram"&&["17","19","41"].includes(next.line)?next:null;}
  function homeboundTram(x){return x?.profile==="m"&&x.routeId==="monika-260"&&x.mode==="tram"&&["17","19","41"].includes(x.line)}
  function rememberTransfer(x){
   if(homeboundTram(x))try{w.sessionStorage.setItem(transferKey,JSON.stringify({profile:"m",routeId:"monika-260",at:Date.now()}))}catch(_){}
   else if(x?.profile==="m"&&x.routeId==="monika-260"&&x.mode==="bus"&&x.line==="260")try{w.sessionStorage.removeItem(transferKey)}catch(_){}
  }
  function busStatus(source){
   if(source?.dataset.elasticSource!=="live"||source.dataset.elastic!=="on")return source?.dataset.elasticSource==="last-known"?"Utolsó adat":source?.dataset.elasticSource==="unconfirmed"?"Nem igazolt":"Menetrend";
   const n=Number(source.dataset.elasticDelay);
   if(!source.dataset.elasticDelay||!Number.isFinite(n))return "Menetrend";
   const minutes=Math.round(Math.abs(n)/60);
   return n===0?"Pontos":(n>0?"Késik ":"Korábbi ")+(minutes||"<1")+" p";
  }
  const localBoarding=new Map();
  let boardingCandidate=null;
  function confirmedFollowing(record,now){
 const x=record?.following;
 if(!x||!Number.isSafeInteger(record.departMs)||!Number.isSafeInteger(now)||!["bus","tram","hev","subway","rail","trolleybus"].includes(x.mode)||typeof x.line!=="string"||!(/^[0-9]{1,3}[A-Z]?$/.test(x.line)||(x.mode==="hev"&&/^H[0-9]{1,2}$/.test(x.line)))||!Number.isSafeInteger(x.ms)||x.ms<=record.departMs||x.ms<now||x.ms-record.departMs>=14400000)return null;
 return {mode:x.mode,line:x.line,ms:x.ms};
}
  function validLine(mode,line,studio=false){
   if(studio)return typeof line==="string"&&/^[\p{L}\p{N}-]{1,16}$/u.test(line);
   return typeof line==="string"&&(/^[0-9]{1,3}[A-Z]?$/.test(line)||(mode==="tram"&&line==="4-6")||(mode==="hev"&&/^H[0-9]{1,2}$/.test(line)));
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
  function readBoarding(profile){
   if(!boarding||!["m","z"].includes(profile))return null;
   let x=localBoarding.get(profile);
   if(x===undefined)try{x=JSON.parse(w.sessionStorage.getItem(boardingKey+profile)||"null")}catch(_){}
   if(validBoarding(x,profile,Date.now()))return x;
   localBoarding.delete(profile);
   try{w.sessionStorage.removeItem(boardingKey+profile)}catch(_){}
   return null;
  }
  function saveBoarding(profile,x){
   localBoarding.set(profile,x);
   try{if(x)w.sessionStorage.setItem(boardingKey+profile,JSON.stringify(x));else w.sessionStorage.removeItem(boardingKey+profile)}catch(_){}
  }
  function paintBoarding(candidate,engaged,preview=null){
   if(!boarding)return;
   const x=engaged||candidate||preview;
   boarding.hidden=!x;boarding.disabled=!(engaged||candidate);
   boarding.setAttribute("aria-pressed",engaged?"true":"false");
   if(!x){delete boarding.dataset.vehicleMode;delete boarding.dataset.engaged;return}
   boarding.dataset.vehicleMode=x.mode;
   boarding.dataset.engaged=engaged?"on":"off";
   const glyph=engaged?engagedGlyph:boardingGlyph;
   const label=boarding.querySelector(".fg-sm-action-label");
   if(boarding.dataset.glyphState!==(engaged?"engaged":"waiting")||!boarding.querySelector("svg")){
    boarding.innerHTML=glyph;boarding.dataset.glyphState=engaged?"engaged":"waiting";if(label)boarding.append(label);
   }
   boarding.title=engaged?boardingStatus[x.mode]+" · "+x.line+" · Visszavonás":
    candidate?"Felszálltam · "+x.line+" · "+boardingNames[x.mode]:"Felszállás később · "+x.line+" · "+boardingNames[x.mode];
   boarding.setAttribute("aria-label",boarding.title);
  }
  function showEngagedPreview(x,source=null){
   if(!x)return;
   display.dataset.boardingEngaged="on";
   const managed=workboundBus(x)&&source?.dataset.transferStage==="tram-wait";
   const following=managed?null:confirmedFollowing(x,Date.now()),onward=managed?null:workboundFollowing(x);
   display.dataset.followingLine=following?.line||"";
   display.dataset.followingTime=following?new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(following.ms)):"";
   display.dataset.tramConnection="on";
   display.dataset.status="ready";
   route.textContent=commuteTitle(x.profile,x.routeId,x.routeTitle);
   display.href=ROUTE_HOME+"?profile="+x.profile+"&pinned=1&id="+encodeURIComponent(x.routeId);
   tram.hidden=false;tram.dataset.available="on";
   paintVehicleArt(x.mode,null,null,x.floor,x.line);
   paintDestinationArt(x.profile,x.routeId);
   tram.dataset.vehicleMode=x.mode;tram.dataset.line=x.line;
   tramLine.textContent=x.line;tramTime.textContent=x.time;
   tram.title=x.line+" · kézzel megerősített felszállás · eredeti célidő";
   tram.setAttribute("aria-label",tram.title);
   // No stale departure recommendation from a different vehicle while engaged.
   busTime.textContent="–:–";time.textContent="–:–";
   if(!busLabel.hidden)busLabel.textContent=x.mode==="bus"?x.line:"";
   if(!departureLabel.hidden)departureLabel.textContent="Felszállás";
   display.dataset.departureDetail="off";note.textContent="";transfer.hidden=true;
   statusPill.hidden=false;statusPill.textContent=boardingStatus[x.mode];
   display.querySelector(".hh-smm-source-v2").textContent="KÉZI FELSZÁLLÁS";
   display.title=boardingStatus[x.mode]+" · "+x.line+" · helyi felszállás; rögzített indulás, nem élő helyzetkövetés";
   display.setAttribute("aria-label",display.title);
   reverse.disabled=true;
   if(onward){
    display.dataset.transferStage="tram";display.dataset.urgency="unknown";
    paintVehicleArt("tram",null,null,null,onward.line);
    tram.dataset.vehicleMode="tram";tram.dataset.line=onward.line;
    tramLine.textContent=onward.line;tramTime.textContent=display.dataset.followingTime;
    tram.title=onward.line+" · "+tramTime.textContent+" · menetrendi csatlakozás, nem élő adat";
    tram.setAttribute("aria-label",tram.title);
    statusPill.textContent="Menetrend";
    display.querySelector(".hh-smm-source-v2").textContent="BKK MENETREND";
    display.title="Buszon vagy · következő villamos · "+tram.title;
    display.setAttribute("aria-label",display.title);
   }
  }
  if(boarding){
   boarding.id="qlSmartMatchBoardingPreviewV1";
   boarding.type="button";boarding.disabled=true;boarding.hidden=true;
   boarding.innerHTML=boardingGlyph;host.appendChild(boarding);
   boarding.addEventListener("click",e=>{
    e.preventDefault();e.stopPropagation();
    const profile=d.documentElement.dataset.guardianProfile;
    const source=d.getElementById(SOURCE);
    if(source?.dataset.familyRoute){
     if(boarding.hidden||boarding.disabled)return;
     w.dispatchEvent(new CustomEvent("hh-smart-match-family-action-v1",{detail:{
      routeId:source.dataset.familyRoute,stage:Number(source.dataset.familyStage),onboard:source.dataset.familyOnboard==="on",epoch:Number(source.dataset.nextVehicleEpoch)
     }}));
     try{w.navigator.vibrate?.([20,25,40])}catch(_){}
     return;
    }
    const active=readBoarding(profile);
    if(active){
     rememberTransfer(active);
     if(workboundBus(active))try{w.sessionStorage.setItem(workTransferKey,JSON.stringify(active))}catch(_){}
     saveBoarding(profile,null);
    }else{
     const x=boardingCandidate;
     if(!x||x.profile!==profile||boarding.hidden||boarding.disabled)return;
     const record={...x,confirmedAt:Date.now()};
     if(!validBoarding(record,profile,Date.now()))return;
     if(record.mode==="bus")rememberTransfer(record);
     if(profile==="m")try{
      w.sessionStorage.removeItem(workTransferKey);
      if(record.routeId==="monika-home-to-office")w.sessionStorage.removeItem(transferKey);
     }catch(_){};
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
  function update(){
   const source=d.getElementById(SOURCE);
   const profile=d.documentElement.dataset.guardianProfile;
   const qlOn=d.documentElement.dataset.shoQuietLuxury==="on";
   const familyId=source?.dataset.familyRoute||"";
   const studio=qlOn&&source?.dataset.studioProfile===profile&&/^studio-[a-zA-Z0-9-]{1,83}$/.test(familyId);
   const family=qlOn&&(studio||((profile==="m"&&["family-home-to-david-anna","family-david-anna-to-home","family-home-to-david-anna-ii","family-david-anna-to-home-ii"].includes(familyId))||(profile==="z"&&["zsolt-home-to-david-anna","zsolt-david-anna-to-home","zsolt-home-to-david-anna-ii","zsolt-david-anna-to-home-ii"].includes(familyId))));
   if(studio)display.dataset.studioProfile=profile;else delete display.dataset.studioProfile;
   const engaged=family?(source.dataset.familyOnboard==="on"?{mode:source.dataset.familyOnboardMode,line:source.dataset.familyOnboardLine}:null):qlOn?readBoarding(profile):null;
   if(family){display.dataset.familyRoute=source.dataset.familyRoute;display.dataset.familyStage=source.dataset.familyStage;display.dataset.familyOnboardMode=source.dataset.familyOnboardMode;}
   else{delete display.dataset.familyRoute;delete display.dataset.familyStage;delete display.dataset.familyOnboardMode;}
   boardingCandidate=null;delete display.dataset.transferStage;delete display.dataset.boardingEngaged;delete display.dataset.followingLine;delete display.dataset.followingTime;delete display.dataset.onwardSource;
   if(!source){paintDestinationArt(null,null);display.dataset.sourceMissing="on";reverse.hidden=true;tram.hidden=true;delete tram.dataset.vehicleMode;paintBoarding(null,engaged);showEngagedPreview(engaged);syncLayout();return;}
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
   const routeLabel=valid?(line.replace("🚌 ","")||"MENETREND"):studio?(line||"Smart Match"):"260 · MENETREND";
   const routeId=new URL(display.href,w.location.href).searchParams.get("id");
   route.textContent=valid?commuteTitle(expected,routeId,routeLabel):routeLabel;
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
   const nextReady=ql&&valid&&sameProfile&&(studio?Object.prototype.hasOwnProperty.call(boardingNames,mode):["bus","tram","hev","subway","rail","trolleybus"].includes(mode))&&validLine(mode,nextLine,studio)&&/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(nextTime);
   if(boarding&&!source.dataset.boardingLock&&(!family||source.dataset.familyNext==="on")&&nextReady&&Object.prototype.hasOwnProperty.call(boardingNames,mode)&&routeId&&/^[\w-]{1,90}$/.test(routeId)){
    const departMs=Number(source.dataset.nextVehicleEpoch);
    if(source.dataset.nextVehicleEpoch&&Number.isSafeInteger(departMs)&&Math.abs(departMs-Date.now())<4*3600000)
     boardingCandidate={profile:expected,mode,line:nextLine,time:nextTime,departMs,routeId,routeTitle:route.textContent,floor:mode==="tram"&&["low","high"].includes(source.dataset.nextVehicleFloor)?source.dataset.nextVehicleFloor:null,
      following:confirmedFollowing({departMs,following:{mode:source.dataset.followingVehicleMode,line:source.dataset.followingVehicleLine,ms:Number(source.dataset.followingVehicleEpoch)}},Date.now()),
      ...(mode==="bus"&&nextLine==="260"&&source.dataset.busDeparture&&source.dataset.busStopId?{
       busStopId:source.dataset.busStopId,busScheduledMs:Number(source.dataset.busDeparture),
       tripId:source.dataset.busTripId||null,vehicleId:source.dataset.busVehicleId||null}: {})};
   }
   const futurePreview=nextReady&&!boardingCandidate&&!engaged&&!source.dataset.boardingLock&&(!family||source.dataset.familyNext==="on")&&Object.prototype.hasOwnProperty.call(boardingNames,mode)&&Number.isSafeInteger(Number(source.dataset.nextVehicleEpoch))&&Number(source.dataset.nextVehicleEpoch)-Date.now()>=4*3600000?{mode,line:nextLine}:null;
   paintBoarding(boardingCandidate,engaged,futurePreview);
   const names={bus:"busz",tram:"villamos",hev:"HÉV",subway:"metró",metro:"metró",rail:"vonat",trolleybus:"trolibusz",trolley:"trolibusz",other:"jármű"};
   tram.hidden=ql?!nextReady:!(showTram||reserve);
   display.dataset.stableCommute=reserve?"on":"off";
   tram.dataset.available=(ql?nextReady:showTram)?"on":"off";
   display.dataset.tramConnection=(ql?nextReady:showTram)?"on":"off";
   if(nextReady){
    paintVehicleArt(mode,null,null,source.dataset.nextVehicleFloor,nextLine);
    paintDestinationArt(expected,routeId);
    tram.dataset.vehicleMode=mode;tram.dataset.line=nextLine;tramLine.textContent=nextLine;tramTime.textContent=nextTime;
    tram.setAttribute("aria-label",names[mode]+" "+nextLine+", következő indulás "+nextTime);
    tram.title=names[mode]+" "+nextLine+" · "+nextTime+" · Smart Match szerinti következő indulás";
   }else{
    paintDestinationArt(null,null);
    if(tram.dataset.vehicleMode){delete tramIcon.dataset.artKey;delete tramIcon.dataset.artKind;tramIcon.title="";tramIcon.innerHTML=originalTramIcon;}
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
   const followingBus=sameProfile&&expected==="m"&&routeId==="monika-260"&&nextReady&&mode==="bus"&&nextLine==="260"&&source.dataset.transferStage==="bus"&&(!engaged||homeboundTram(engaged));
   if(family&&sameProfile&&routeId===source.dataset.familyRoute){
    if(engaged){display.dataset.boardingEngaged="on";reverse.disabled=true;}
    if(source.dataset.familyStage!=="0"&&source.dataset.familyNext==="on")display.dataset.transferStage=mode==="bus"?"bus":"tram";
    display.dataset.onwardSource=source.dataset.onwardSource||"";
    if(nextReady&&source.dataset.familyStage!=="0"){
     statusPill.hidden=false;statusPill.textContent=engaged&&source.dataset.familyNext!=="on"?boardingStatus[engaged.mode]:source.dataset.onwardSource==="live"?"Élő":"Menetrend";
     display.dataset.urgency="unknown";
    }
    display.querySelector(".hh-smm-source-v2").textContent=source.dataset.onwardSource==="live"?"BKK ÉLŐ":"BKK MENETREND";
    display.title=source.title;display.setAttribute("aria-label",display.title);
    if(!nextReady&&(studio?source.dataset.familyStage===source.dataset.familyTotal:source.dataset.familyStage==="3")&&!engaged){note.textContent="Járműszakaszok teljesítve";route.textContent=commuteTitle(expected,routeId,routeLabel);}
   }else if(followingBus){
    display.dataset.transferStage="bus";
    statusPill.hidden=false;statusPill.textContent=busStatus(source);
    if(!live)display.dataset.urgency="unknown";
    if(engaged){display.dataset.boardingEngaged="on";reverse.disabled=true;}
    display.title="Következő járat · 260 · "+nextTime+" · "+statusPill.textContent+(live?" · BKK élő becslés":" · Nem élő adat")+" · A csatlakozás elérése nem igazolt";
    display.setAttribute("aria-label",display.title);
   }else if((!engaged||workboundBus(engaged))&&sameProfile&&expected==="m"&&routeId==="monika-home-to-office"&&nextReady&&mode==="tram"&&["17","19","41"].includes(nextLine)&&source.dataset.transferStage==="tram"){
    const onwardLive=source.dataset.onwardSource==="live";
    display.dataset.transferStage="tram";display.dataset.onwardSource=onwardLive?"live":"schedule";display.dataset.urgency="unknown";
    if(engaged){display.dataset.boardingEngaged="on";reverse.disabled=true;}
    statusPill.hidden=false;statusPill.textContent=onwardLive?"Élő":"Menetrend";
    display.querySelector(".hh-smm-source-v2").textContent=onwardLive?"BKK ÉLŐ":"BKK MENETREND";
    display.title=(engaged?"Buszon vagy · ":"")+"Következő villamos · "+nextLine+" · "+nextTime+(onwardLive?" · BKK élő indulási becslés":" · BKK menetrend, nem élő adat")+" · A csatlakozás elérése nem igazolt";
    display.setAttribute("aria-label",display.title);
   }else showEngagedPreview(engaged,source);
   syncLayout();
  }
  function attach(){
   const source=d.getElementById(SOURCE);
   if(!source){
    if(mirror)mirror.disconnect();
    observed=null;mirror=null;update();return false;
   }
   if(observed===source)return true;
   if(mirror)mirror.disconnect();
   observed=source;
   mirror=new MutationObserver(update);
   mirror.observe(source,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:["data-state","href","data-family-route","data-family-stage","data-family-total","data-studio-profile","data-studio-origin","data-family-onboard","data-family-onboard-mode","data-family-onboard-line","data-family-next","data-temporary-pin","data-urgency","data-elastic","data-elastic-source","data-elastic-delay","data-quick-reverse-id","data-quick-reverse-title","data-next-vehicle-mode","data-next-vehicle-floor","data-onward-source","data-next-vehicle-line","data-next-vehicle-time","data-next-vehicle-epoch","data-following-vehicle-mode","data-following-vehicle-line","data-following-vehicle-epoch","data-boarding-lock","data-transfer-stage","data-bus-stop-id","data-bus-departure","data-bus-trip-id","data-bus-vehicle-id"]});
   update();
   return true;
  }
  new MutationObserver(update).observe(d.documentElement,{attributes:true,attributeFilter:["data-guardian-profile","data-sho-quiet-luxury","data-sho-theme-scope","data-ql-family-ready","data-sh9-transit"]});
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
   if(!symmetric.hidden)positionBoarding();
  }
  if(typeof ResizeObserver==="function"){
   const sizeObserver=new ResizeObserver(fit);
   sizeObserver.observe(host);
   sizeObserver.observe(display);
  }
  fit();
  w.dispatchEvent(new Event("hh-smart-match-hero-mounted-v1"));
  return true;
 }
 if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",mount,{once:true});
 else if(!mount())d.addEventListener("DOMContentLoaded",mount,{once:true});
 w.HH_GUARDIAN_SMART_MATCH_MICRO_V1=Object.freeze({mount});
})(window,document);
