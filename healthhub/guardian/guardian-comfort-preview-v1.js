/* Phase 1 opt-in presentation only. */
(function bundle(w,d){
 "use strict";
 const flags=new URL(w.location.href).searchParams;
 if(flags.get("comfortPreview")!=="1"||flags.get("boardingPreview")!=="1")return;
 const root=new URL("./assets/comfort-v1/",d.currentScript.src);
 const validTime=s=>/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(s||"");
 const modes={bus:"Busz",tram:"Villamos",hev:"HÉV"};
 const destinations={"monika-home-to-office":{asset:"office-rosegold.png",label:"Iroda"},"home-citronella-260":{asset:"office-rosegold.png",label:"Iroda"},"monika-260":{asset:"home-rosegold.png",label:"Home"}};
 // A line number is not evidence of the vehicle type.
 function vehicleAsset(mode,identity,evidence){
  const verified=identity&&evidence&&identity.tripId&&identity.vehicleId&&identity.serviceDate&&
   evidence.tripId===identity.tripId&&evidence.vehicleId===identity.vehicleId&&evidence.serviceDate===identity.serviceDate&&
   evidence.mode===mode&&typeof evidence.lowFloor==="boolean";
  if(mode==="tram"&&verified)return evidence.lowFloor?{asset:"tram-modern.png",label:"Új villamos",kind:"new"}:{asset:"tram-classic.png",label:"Régi villamos",kind:"old"};
  if(mode==="bus")return {asset:"bus-modern.png",label:verified&&evidence.lowFloor?"Új busz":"Busz",kind:verified&&evidence.lowFloor?"new":""};
  return {asset:null,label:modes[mode]||"Jármű",kind:""};
 }
 const css=d.createElement("style");
 css.id="fgComfortPreviewV1Style";
 css.textContent=`
#guardianSmartMatchMicroV1[data-comfort-active="on"]{position:relative!important;overflow:hidden!important}
html[data-sho-quiet-luxury="on"] #guardianSmartMatchMicroV1[data-comfort-active="on"]>.fg-comfort-v1{position:absolute!important;inset:0!important;display:grid!important;grid-template-rows:18px 36px minmax(0,1fr) 15px;gap:2px!important;padding:2px 6px!important;box-sizing:border-box!important;min-height:0!important;overflow:hidden!important;color:var(--ql-text,#fff);font:600 10px/1.1 system-ui,sans-serif}
html[data-sho-quiet-luxury="on"] #guardianSmartMatchMicroV1[data-comfort-active="on"]>:is(.hh-smm-top-v2,.hh-smm-core-v2,.hh-smm-foot-v2){visibility:hidden!important;pointer-events:none!important}
.fg-comfort-v1[hidden]{display:none!important}
.fg-comfort-v1 .fg-route{font-size:clamp(11px,3vw,16px);font-weight:800;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-inline:24px}
.fg-comfort-v1 .fg-action-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(94px,38%);gap:3px;align-items:center}
.fg-comfort-v1 .fg-action-row[data-action="off"]{grid-template-columns:minmax(0,1fr)}
.fg-comfort-v1 .fg-action-row[data-action="off"] .fg-action-slot{display:none}
.fg-comfort-v1 .fg-pill{display:grid;grid-template-columns:1fr 1fr;height:36px;align-items:center;text-align:center;border-radius:20px 6px 6px 20px;box-sizing:border-box;border:1px solid var(--fg-rim);background:linear-gradient(180deg,var(--fg-top),var(--fg-dark));box-shadow:inset 0 1px 3px #ffffff66;color:#fff;font-size:17px;font-weight:850;font-variant-numeric:tabular-nums}
.fg-comfort-v1 .fg-action-row[data-action="off"] .fg-pill{border-radius:20px}
.fg-comfort-v1 .fg-pill strong+strong{border-left:1px solid #ffffff70}
.fg-comfort-v1 .fg-action-slot{height:36px}
.fg-comfort-v1[data-mode="bus"]{--fg-rim:#9ee6ff;--fg-top:#358ebd;--fg-dark:#073553}
.fg-comfort-v1[data-mode="tram"]{--fg-rim:#ffe27a;--fg-top:#b78f29;--fg-dark:#54400d}
.fg-comfort-v1[data-mode="hev"]{--fg-rim:#b9ffcf;--fg-top:#39a96a;--fg-dark:#083f28}
.fg-comfort-v1 .fg-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));min-height:0;align-items:stretch}
.fg-comfort-v1 .fg-half{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);align-items:center;gap:3px;min-width:0;min-height:0;padding:0 3px;overflow:hidden}
.fg-comfort-v1 .fg-half+.fg-half{border-left:1px solid color-mix(in srgb,var(--ql-highlight,#d8b8a7) 45%,transparent)}
.fg-comfort-v1 .fg-art{display:grid;grid-template-rows:minmax(0,1fr) auto;align-items:center;justify-items:center;min-height:0;height:100%;min-width:0}
.fg-comfort-v1 .fg-image,.fg-comfort-v1 .fg-fallback{grid-area:1/1;min-width:0;min-height:0;width:100%;height:100%;object-fit:contain;display:grid;place-items:center}
.fg-comfort-v1 .fg-image[hidden],.fg-comfort-v1 .fg-fallback[hidden]{display:none}
.fg-comfort-v1 .fg-fallback svg{width:30px;height:30px;max-width:100%;max-height:100%}
.fg-comfort-v1 .fg-art-label{grid-area:2/1;text-align:center;font-size:10px;font-weight:750;white-space:nowrap}
.fg-comfort-v1 .fg-art-label[data-kind="new"]{color:#8de9b0}
.fg-comfort-v1 .fg-art-label[data-kind="old"]{color:#ffd27c}
.fg-comfort-v1 .fg-data{min-width:0;text-align:center;display:grid;gap:3px;align-content:center}
.fg-comfort-v1 .fg-data strong{font-size:clamp(13px,3.8vw,20px);font-variant-numeric:tabular-nums;white-space:nowrap}
.fg-comfort-v1 .fg-data span{font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fg-comfort-v1 .fg-summary{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;overflow:hidden;white-space:nowrap;font-size:10px}
.fg-comfort-v1 .fg-summary span{overflow:hidden;text-overflow:ellipsis}
.fg-comfort-v1 .fg-status[data-urgency="green"]{color:#a7f4b7}
.fg-comfort-v1 .fg-status[data-urgency="amber"]{color:#ffd27c}
.fg-comfort-v1 .fg-status[data-urgency="red"]{color:#ff9797}
.fg-comfort-v1 .fg-status[data-engaged="on"]{color:#a7f4b7}
html[data-guardian-profile="z"] .fg-comfort-v1 .fg-destination .fg-image{filter:grayscale(1)}
`;
 d.head.append(css);
 const panels=new WeakMap(),buttonStyles=new WeakMap();
 const homeGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7"/></svg>';
 const officeGlyph='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 21h18M5 21V9h5V3h8v18M10 9v12M13 6h2m-2 4h2m-2 4h2m-8-2h1m-1 4h1"/></svg>';
 function clearButton(b){
  if(!b||b.dataset.comfortPosition!=="on")return;
  delete b.dataset.comfortPosition;
  const old=buttonStyles.get(b);if(old!==undefined)b.style.cssText=old;
  buttonStyles.delete(b);b.querySelector(".fg-board-label")?.remove();
 }
 function inactive(panel,b){
  delete panel.dataset.comfortActive;
  const old=panels.get(panel);
  if(old)old.el.hidden=true;
  clearButton(b);
 }
 function mount(panel){
  let x=panels.get(panel);if(x)return x;
  const el=d.createElement("div");el.className="fg-comfort-v1";el.hidden=true;el.setAttribute("aria-hidden","true");
  el.innerHTML='<div class="fg-route"></div><div class="fg-action-row"><div class="fg-pill"><strong></strong><strong></strong></div><div class="fg-action-slot"></div></div><div class="fg-pair"><div class="fg-half fg-vehicle"><div class="fg-art"><img class="fg-image" hidden alt=""><span class="fg-fallback"></span><span class="fg-art-label"></span></div><div class="fg-data"><strong></strong><span></span></div></div><div class="fg-half fg-destination"><div class="fg-art"><img class="fg-image" hidden alt=""><span class="fg-fallback"></span><span class="fg-art-label"></span></div><div class="fg-data"><strong></strong><span></span></div></div></div><div class="fg-summary"><span class="fg-status"></span><span class="fg-note"></span></div>';
  panel.append(el);x={el,q:s=>el.querySelector(s)};panels.set(panel,x);return x;
 }
 function art(box,model,glyph){
  const img=box.querySelector("img"),fallback=box.querySelector(".fg-fallback"),label=box.querySelector(".fg-art-label");
  if(fallback.innerHTML!==glyph)fallback.innerHTML=glyph;
  label.textContent=model.label;label.dataset.kind=model.kind||"";
  const url=model.asset?new URL(model.asset,root).href:"";
  if(img.dataset.asset!==url){
   img.dataset.asset=url;img.hidden=true;fallback.hidden=false;
   img.onload=()=>{if(img.dataset.asset===url&&img.naturalWidth>0){img.hidden=false;fallback.hidden=true}};
   img.onerror=()=>{if(img.dataset.asset===url){img.hidden=true;fallback.hidden=false}};
   if(url)img.src=url;else img.removeAttribute("src");
  }
 }
 function render({panel,boarding,vehicleIcons,identity=null,evidence=null}){
  if(!panel)return;
  const html=d.documentElement,rect=panel.getBoundingClientRect(),native=panel.querySelector(".hh-smm-tram-v3");
  const mode=native?.dataset.vehicleMode,line=native?.dataset.line,time=native?.querySelector(".hh-smm-tram-copy-v3 span")?.textContent?.trim();
  let routeId;try{routeId=new URL(panel.href,w.location.href).searchParams.get("id")}catch(_){}
  const destination=destinations[routeId];
  if(html.dataset.shoQuietLuxury!=="on"||html.dataset.shoThemeScope!=="familyGuard"||html.dataset.qlFamilyReady!=="on"||html.dataset.sh9Transit==="on"||!destination||!modes[mode]||!line||!validTime(time)||native.hidden||panel.dataset.status!=="ready"||rect.width<280||rect.height<118){
   inactive(panel,boarding);return;
  }
  const x=mount(panel),q=x.q;
  x.el.hidden=false;x.el.dataset.mode=mode;panel.dataset.comfortActive="on";
  q(".fg-route").textContent=panel.querySelector(".hh-smm-route-v1")?.textContent||"";
  const [a,b]=q(".fg-pill").children;a.textContent=line;b.textContent=time;
  art(q(".fg-vehicle"),vehicleAsset(mode,identity,evidence),vehicleIcons[mode]||vehicleIcons.rail);
  art(q(".fg-destination"),destination,destination.label==="Home"?homeGlyph:officeGlyph);
  const oldBusTime=panel.querySelector(".hh-smm-bus-time-v1"),oldOriginTime=panel.querySelector(".hh-smm-time-v1"),oldOriginLabel=panel.querySelector(".hh-smm-departure-label-v1");
  q(".fg-vehicle .fg-data strong").textContent=!oldBusTime?.hidden&&validTime(oldBusTime?.textContent)?oldBusTime.textContent:time;
  q(".fg-vehicle .fg-data span").textContent=panel.dataset.boardingEngaged==="on"?"Rögzített":panel.dataset.boardingTransfer==="on"?"Tervidő":panel.dataset.elastic==="on"?(panel.querySelector(".hh-smm-source-v2")?.textContent==="BKK ÉLŐ"?"260 · élő":"260 · utolsó adat"):!oldBusTime?.hidden&&validTime(oldBusTime?.textContent)?"260 · menetrend":"Menetrendi";
  q(".fg-destination .fg-data strong").textContent=validTime(oldOriginTime?.textContent)&&!oldOriginLabel?.hidden?oldOriginTime.textContent:"–:–";
  q(".fg-destination .fg-data span").textContent=!oldOriginLabel?.hidden&&oldOriginLabel?.textContent?oldOriginLabel.textContent:"Célállomás";
  const status=panel.querySelector(".ql-smm-status"),note=panel.querySelector(".hh-smm-note-v1");
  q(".fg-status").textContent=status&&!status.hidden?status.textContent:"";
  q(".fg-status").dataset.engaged=panel.dataset.boardingEngaged||"off";
  q(".fg-status").dataset.urgency=panel.dataset.urgency||"unknown";
  q(".fg-note").textContent=note?.textContent||"";
  const show=!!(boarding&&!boarding.hidden&&!boarding.disabled);
  q(".fg-action-row").dataset.action=show?"on":"off";
  if(!show){clearButton(boarding);return}
  const slot=q(".fg-action-slot").getBoundingClientRect(),parent=boarding.offsetParent?.getBoundingClientRect();
  if(!parent||slot.width<90||slot.height<32){inactive(panel,boarding);return}
  if(!buttonStyles.has(boarding))buttonStyles.set(boarding,boarding.style.cssText);
  boarding.dataset.comfortPosition="on";
  const engaged=panel.dataset.boardingEngaged==="on",colors=engaged?["#efc080","#c0803b","#70411d"]:mode==="tram"?["#ffe27a","#b78f29","#54400d"]:mode==="hev"?["#b9ffcf","#39a96a","#083f28"]:["#9ee6ff","#358ebd","#073553"];
  const positions={left:(slot.left-parent.left)+"px",top:(slot.top-parent.top)+"px",width:slot.width+"px",height:slot.height+"px","min-width":slot.width+"px","min-height":slot.height+"px","max-width":slot.width+"px","max-height":slot.height+"px",display:"flex","align-items":"center","justify-content":"center",gap:"3px",font:"750 11px/1 system-ui,sans-serif","border-radius":"6px 20px 20px 6px",border:"1px solid "+colors[0],background:"linear-gradient(180deg,"+colors[1]+","+colors[2]+")",color:"#fff","box-shadow":"inset 0 1px 3px #ffffff66"};
  for(const [k,v] of Object.entries(positions))boarding.style.setProperty(k,v,"important");
  let label=boarding.querySelector(".fg-board-label");
  if(!label){label=d.createElement("span");label.className="fg-board-label";boarding.append(label)}
  label.textContent=engaged?"Leszállás":"Felszállás";
 }
 w.HH_GUARDIAN_COMFORT_PREVIEW_V1=Object.freeze({render:args=>{try{render(args)}catch(_){if(args?.panel)inactive(args.panel,args.boarding)}},vehicleAsset});
})(window,document);
