/* Isolated Smart Journey Flow. Read-only Smart Match presentation. */
import {heroFor} from "./smart-match-studio/studio-premium-v2.mjs?v=2-strike";
import {centralHeroPack} from "./smart-match-studio/studio-central-heroes-v1.mjs?v=3-strike";
const d=document,w=window,asset="/berlet-app/healthhub/guardian/assets/";
let dialog,body,footer,launcher,opener,pack=null,packPending=false,packGeneration=0,paintKey="",lastCurrent="",view=null;
const el=(tag,cls,txt)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
const profile=()=>d.documentElement.dataset.guardianProfile;
const clean=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const clock=ms=>Number.isSafeInteger(ms)?new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(ms)):"—";
function image(src,cls){const n=el("img",cls);n.alt="";n.decoding="async";n.src=src;n.onerror=()=>n.remove();return n}
function auth(){return w.HH_GUARDIAN_LIVE_V785}
function privatePack(){if(pack||packPending||!auth()?.familyAuthorized||!auth()?.getClient?.())return;packPending=true;const g=packGeneration;centralHeroPack(auth().getClient()).then(p=>{if(g===packGeneration&&auth()?.familyAuthorized){pack=p;paintKey="";render()}}).catch(()=>{}).finally(()=>{if(g===packGeneration)packPending=false})}
function read(){const x=w.HH_SMART_JOURNEY_SNAPSHOT_V1;return x&&x.profile===profile()?x:null}
function init(){
 if(dialog)return;
 dialog=el("dialog");dialog.id="hhJourneyFlowV1";dialog.setAttribute("aria-label","Live Trip Flow");
 const head=el("header","jf-header"),titles=el("div");titles.append(el("h1","","LIVE TRIP FLOW"),el("small","","SMART MATCH · FAMILY GUARD"));const close=el("button","jf-close","×");close.type="button";close.setAttribute("aria-label","Utazási nézet bezárása");close.onclick=()=>{feedback(false);dialog.close()};head.append(titles,close);
 body=el("div","jf-scroll");footer=el("footer","jf-footer");dialog.append(head,body,footer);d.body.append(dialog);
 dialog.addEventListener("close",()=>{body.replaceChildren();paintKey="";lastCurrent="";view=null;opener?.focus({preventScroll:true})});
}
function feedback(opening){
 try{w.navigator.vibrate?.(opening?40:20)}catch(_){}
 if(!opening)return;
 try{
  const Audio=w.AudioContext||w.webkitAudioContext;if(!Audio)return;
  const ctx=new Audio();
  const play=()=>{const t=ctx.currentTime;const gain=ctx.createGain();gain.connect(ctx.destination);gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.035,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.19);
   for(const [freq,offset] of [[660,0],[880,.045]]){const osc=ctx.createOscillator();osc.type="sine";osc.frequency.value=freq;osc.connect(gain);osc.start(t+offset);osc.stop(t+.20)}
   w.setTimeout(()=>ctx.close().catch(()=>{}),300)};
  if(ctx.state==="suspended")ctx.resume().then(play).catch(()=>ctx.close().catch(()=>{}));else play();
 }catch(_){}
}
let opening=false;
function open(event){
 event?.preventDefault();event?.stopPropagation();
 init();if(dialog.open||opening)return;opening=true;opener=launcher;feedback(true);
 const graphic=graphicTarget();
 try{if(!w.matchMedia("(prefers-reduced-motion: reduce)").matches)graphic?.animate([{filter:"brightness(1)"},{filter:"brightness(1.35) drop-shadow(0 0 8px #e9b69f)"},{filter:"brightness(1)"}],{duration:150,easing:"ease-out"})}catch(_){}
 w.setTimeout(()=>{opening=false;if(dialog.open)return;paintKey="";dialog.showModal();privatePack();render()},150)
}
function graphicTarget(){return d.querySelector("#guardianSmartMatchMicroV1[data-symmetric='on'] .fg-sm-vehicle .fg-sm-art")}
function position(){
 const target=graphicTarget(),r=target?.getBoundingClientRect();
 const visible=!!r&&r.width>8&&r.height>8&&r.bottom>0&&r.right>0&&r.top<w.innerHeight&&r.left<w.innerWidth;
 if(!launcher&&visible){
  launcher=el("button");launcher.id="hhJourneyLauncherV1";launcher.type="button";launcher.setAttribute("aria-label","Live Trip Flow megnyitása");launcher.title="Live Trip Flow";
  launcher.style.cssText="position:fixed!important;z-index:2147483646!important;pointer-events:auto!important;display:block;background:transparent!important;border:0!important;padding:0!important;margin:0!important;box-shadow:none!important;border-radius:8px;cursor:pointer;touch-action:manipulation;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;";
  launcher.addEventListener("click",open);d.body.append(launcher)
 }
 if(!launcher)return;
 launcher.hidden=!visible;
 launcher.style.setProperty("display",visible?"block":"none","important");
 if(visible){for(const [k,v] of Object.entries({left:r.left,top:r.top,width:r.width,height:r.height}))launcher.style.setProperty(k,v+"px","important")}
}
d.addEventListener("click",e=>{
 const target=graphicTarget(),host=d.getElementById("guardianSmartMatchMicroV1");
 if(!target||!host?.contains(e.target)||e.target.closest?.("button"))return;
 const r=target.getBoundingClientRect();
 if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom){e.preventDefault();e.stopImmediatePropagation();open(e)}
},true);
w.addEventListener("scroll",position,{capture:true,passive:true});
w.visualViewport?.addEventListener("resize",position);
w.visualViewport?.addEventListener("scroll",position);
function stopsFor(leg,line){
 const core=w.HH_GUARDIAN_LIVE_FLOW_CORE_V863,network=w.HH_SMART_HUB_ROUTER_V804?.networkLines;
 if(!core||!Array.isArray(network)||!leg.from||!leg.to||!line)return null;
 const matches=[];
 for(const variant of network){if(String(variant?.id)!==line||!Array.isArray(variant.stops))continue;
 if(leg.headsign&&clean(variant.headsign)!==clean(leg.headsign))continue;
 const starts=variant.stops.map((s,i)=>[s,i]).filter(([s])=>leg.fromId?String(s.id)===leg.fromId:clean(s.name)===clean(leg.from));
 for(const [,i] of starts){const j=variant.stops.findIndex((s,k)=>k>i&&(leg.toId?String(s.id)===leg.toId:clean(s.name)===clean(leg.to)));if(j>i)matches.push({...variant,stops:variant.stops.slice(i,j+1)})}}
 const keys=new Set(matches.map(v=>v.stops.map(s=>s.id||clean(s.name)).join("|")));
 return keys.size===1?matches[0]:null;
}
function gps(){const f=w.HH_GUARDIAN_PROFILE_FOLLOW_V837,owner=profile()==="m"?"monika":"zsolt";const fix=auth()?.boundProfile===owner?f?.latestOwnFix:f?.latestAuthorizedSelectedFix;return fix?.profile===owner&&w.HH_GUARDIAN_LIVE_FLOW_CORE_V863?.isFresh(fix)?fix:null}
function render(){
 if(!dialog?.open)return;
 const x=read(),fix=gps(),legs=x?.legs||[],active=x?.activeIndex??-1,leg=legs[active],line=x?.boarded?.line,variant=leg&&line?stopsFor(leg,line):null;
 let pos=variant&&fix?w.HH_GUARDIAN_LIVE_FLOW_CORE_V863.snap(variant,fix):null;if(pos&&pos.distance>Math.max(85,fix.accuracy+40))pos=null;
 const key=JSON.stringify([x,variant?.stops.map(s=>s.name),pos?.index,!!fix,!!pack]);
 if(key===paintKey)return;paintKey=key;
 const oldScroll=body.scrollTop;const expanded=new Set([...body.querySelectorAll("details[open]")].map(n=>n.dataset.index));
 body.replaceChildren();
 if(!x||!legs.length){body.append(el("p","jf-glass","Nincs kiválasztott vagy elérhető Smart Match útvonal."));footer.textContent="SMART MATCH · ADATRA VÁR";return}
 const h=heroFor(x.id,x.title),hero=el("section","jf-glass jf-hero"),raster=auth()?.familyAuthorized?pack?.images?.[h.key]:null;
 const center=el("div");center.append(el("b","",x.title),el("small",x.boarded?"jf-good":"",x.boarded?"● UTAZÁS FOLYAMATBAN":x.completed>=legs.length?"JÁRMŰSZAKASZOK TELJESÍTVE":"TERVEZETT ÚTVONAL"));
 if(raster){hero.append(image(raster,"jf-raster"));center.style.gridColumn="1/-1";hero.append(center)}else{hero.append(h.from?image(new URL(h.from.replace("../","./"),import.meta.url).href):el("span"),center,h.to?image(new URL(h.to.replace("../","./"),import.meta.url).href):el("span"))}
 body.append(hero);
 const chips=el("div","jf-chips");legs.forEach((l,i)=>{if(i)chips.append(el("span","","›"));const n=el("span","jf-chip",i===active&&line?line:l.lines.join("/"));n.dataset.mode=l.mode;chips.append(n)});body.append(chips);
 const stats=el("div","jf-stats");for(const [label,value] of [["Várható érkezés",clock(x.arrivalMs)],["Átszállások hátra",String(Math.max(0,legs.length-Math.max(0,x.completed)-1+(x.boarded?1:0)))]]){const n=el("div","jf-glass");n.append(el("small","",label),el("b","",value));stats.append(n)}body.append(stats);
 legs.forEach((l,i)=>{
 const current=i===active&&!!x.boarded,done=i<x.completed,state=current?"active":done?"done":"future",actual=current?line:(i===x.nextIndex&&x.next?.line)||l.lines[0],card=el("section","jf-glass jf-leg");card.dataset.state=state;
 const artApi=w.HH_SMART_MATCH_VEHICLE_ART_V1,art=l.mode==="tram"?artApi?.plannedTramArt(null,actual):artApi?.selectVehicleArt(l.mode,null,null,Date.now());
 const head=el("div","jf-leg-head");if(art?.asset)head.append(image(asset+"smart-match-vehicles/"+art.asset));const copy=el("div"),badge=el("span","jf-chip",current||i===x.nextIndex&&x.next?.line?actual:l.lines.join("/"));badge.dataset.mode=l.mode;copy.append(badge,el("small",current||done?"jf-good":"",current?"● Járaton vagy":done?"✓ Teljesítve":i===x.nextIndex?"Következő járat":"Hátralévő szakasz"),el("small","",l.headsign?l.headsign+" felé":""));head.append(copy);card.append(head);
 const details=el("details");details.dataset.index=String(i);details.open=current||expanded.has(String(i));details.append(el("summary","",l.from&&l.to?l.from+" → "+l.to:l.detail||"Utazási szakasz"));
 if(i===x.nextIndex&&x.next?.time)details.append(el("small","","Indulás: "+x.next.time+" · "+(x.next.source==="live"?"BKK élő becslés":"menetrend")));
 const routeVariant=current?variant:stopsFor(l,l.lines.length===1?l.lines[0]:null);
 if(routeVariant){const ol=el("ol");routeVariant.stops.forEach((s,j)=>{const li=el("li","",s.name);if(current&&pos){if(j<=pos.index)li.dataset.passed="true";if(j===pos.index+1){li.dataset.current="true";li.append(el("small","","Következő · GPS-becslés"))}}if(j===routeVariant.stops.length-1)li.append(el("small","","Leszállás"+(current&&pos?" · "+(routeVariant.stops.length-1-pos.index)+" megálló múlva":"")));ol.append(li)});details.append(ol)}
 else{const ol=el("ol");if(l.from)ol.append(el("li","",l.from));if(l.to)ol.append(el("li","",l.to));details.append(ol,el("small","jf-unknown","A köztes megállók nem állnak igazoltan rendelkezésre."))}
 if(current&&!pos)details.append(el("small","jf-unknown","A pontos pozíció jelenleg nem igazolható."));
 card.append(details);body.append(card);
 });
 body.append(el("div","jf-glass","⌂ "+(x.destination||"Célállomás")));
 footer.textContent=(fix?"● GPS FRISS":"GPS · NINCS FRISS ADAT")+"  |  SMART MATCH SYNC";
 body.scrollTop=oldScroll;
 const segment=pos?x.id+":"+active+":"+pos.index:"";if(segment&&segment!==lastCurrent){lastCurrent=segment;body.querySelector("[data-current=true]")?.scrollIntoView({block:"center",behavior:"auto"})}
}
function refresh(){position();render()}
w.addEventListener("hh-smart-match-pin-rendered-v1",refresh);w.addEventListener("hh-smart-match-hero-mounted-v1",refresh);w.addEventListener("hh-smart-match-boarding-pilot-changed-v1",refresh);w.addEventListener("hh-guardian-own-fix-v862",render);w.addEventListener("resize",position);w.addEventListener("hh-guardian-auth-changed",()=>{packGeneration++;pack=null;packPending=false;paintKey="";if(dialog?.open){render();privatePack()}});
new MutationObserver(()=>{if(dialog?.open)dialog.close();position()}).observe(d.documentElement,{attributes:true,attributeFilter:["data-guardian-profile"]});
if(d.readyState==="loading")d.addEventListener("DOMContentLoaded",refresh);else refresh();
