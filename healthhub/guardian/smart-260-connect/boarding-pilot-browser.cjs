/* Real browser, actual production JS + actual boarding CSS, isolated synthetic
 * journey data. No external API, GPS, authentication or account data. */
"use strict";
const fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const ROOT=path.resolve(__dirname,"../../..");
const folder=path.join(ROOT,"artifacts","boarding-pilot");
fs.mkdirSync(folder,{recursive:true});
const main=fs.readFileSync(path.join(ROOT,"healthhub/guardian/index.html"),"utf8");
const boardingCss=main.match(/<style id="guardian-smart-match-boarding-preview-v1">[\s\S]*?<\/style>/)?.[0];
assert.ok(boardingCss,"actual boarding CSS exists");
const symmetryCss=main.match(/<style id="guardian-smart-match-symmetric-v1">[\s\S]*?<\/style>/)?.[0];
assert.ok(symmetryCss,"actual symmetric layout CSS exists");
const releaseFlag=main.match(/<html\b[^>]*\bdata-smart-match-boarding="on"/)?.[0];
assert.ok(releaseFlag,"release candidate enables the normal Family Guard page");
const themeCss=fs.readFileSync(path.join(ROOT,"sh9/shared/golden-standard-v23.css"),"utf8").replace(/^@import[^;]+;/m,"");
const shell='<html lang="hu" data-smart-match-boarding="on" data-guardian-profile="m" data-sho-quiet-luxury="on" data-sho-theme-scope="familyGuard" data-ql-family-ready="on" data-hh-device-pack-live-v1056="on"><head><meta name="viewport" content="width=device-width,initial-scale=1">'+boardingCss+symmetryCss+'<style>'+themeCss+'</style><style>body{margin:0;background:var(--ql-bg);color:var(--ql-text);font:14px system-ui}.shell{max-width:560px;margin:auto}.guardian-hero{padding:10px}#guardianDevicePackLogoV1054{position:relative;min-height:145px;border:1px solid var(--ql-edge);background:var(--sho-card-glass);border-radius:12px;padding:8px 48px;text-align:center}#guardianSmartMatchMicroV1{color:inherit;text-decoration:none;display:block;height:138px;box-sizing:border-box}.hh-smm-core-v2,.hh-smm-foot-v2{display:grid;gap:4px}.hh-smm-tram-v3{display:flex;justify-content:center;align-items:center;gap:4px}.hh-smm-tram-icon-v3 svg{width:24px;height:24px}.hh-smm-tram-copy-v3{display:flex;gap:8px}[hidden]{display:none!important}</style></head><body><main class="shell" data-hh-skin="lena-premium"><div class="guardian-hero"><div id="guardianTrioV845"><div id="guardianDevicePackLogoV1054" data-live-logo-v1056="ready"></div></div></div></main>';
const basePath="/berlet-app/healthhub/guardian/";
const fixture=mode=>shell+(mode==="native"?'<section id="hhTransitPanel"></section><script type="module" src="'+basePath+'guardian-smart-match-pin-v1.mjs"></script>':'<section id="hhTransitPanel"><a id="hhSmartMatchPinV1"><small class="hh-smart-match-pin-label"></small><strong id="hhSmartMatchPinTimeV1"></strong><span id="hhSmartMatchPinNoteV1"></span></a></section>')+'<script defer src="'+basePath+'guardian-smart-match-vehicle-art-v1.js"></script><script defer src="'+basePath+'guardian-smart-match-destination-art-v1.js"></script><script defer src="'+basePath+'guardian-smart-match-micro-v1.js"></script></body></html>';
// Production CSS cascade, original compact hero track, isolated journey data.
const productionHead=main.slice(0,main.indexOf("</head>")).match(/<link\b[^>]*rel="stylesheet"[^>]*>|<style\b[^>]*>[\s\S]*?<\/style>/g).filter(x=>!/<link[^>]*href="https?:/.test(x)).join("\n");
const compactFixture=()=>'<html lang="hu" data-smart-match-boarding="on" data-guardian-profile="m" data-sho-quiet-luxury="on" data-sho-theme-scope="familyGuard" data-ql-family-ready="on" data-hh-device-pack-live-v1056="on"><head><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+basePath+'">'+productionHead+'</head><body><div class="shell" data-hh-skin="lena-premium" data-space-role="shell"><main><section class="intro guardian-hero" data-space-role="support"><div id="guardianTrioV845" class="hh-guardian-trio-v845"><div id="guardianDevicePackLogoV1054" data-live-logo-v1056="ready"><div id="qlGuardianBrand">Family Guard</div></div></div></section><section id="hhTransitPanel"><a id="hhSmartMatchPinV1"><small class="hh-smart-match-pin-label"></small><strong id="hhSmartMatchPinTimeV1"></strong><span id="hhSmartMatchPinNoteV1"></span></a></section></main></div><script defer src="guardian-smart-match-vehicle-art-v1.js"></script><script defer src="guardian-smart-match-destination-art-v1.js"></script><script defer src="guardian-smart-match-micro-v1.js"></script></body></html>';
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");
 if(u.pathname===basePath+"tests/boarding-fixture"){res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end((u.searchParams.get("fixture")==="compact"?compactFixture():fixture(u.searchParams.get("fixture"))).replace('data-guardian-profile="m"',u.searchParams.get("profile")==="z"?'data-guardian-profile="z"':'data-guardian-profile="m"'));return}
 if(!u.pathname.startsWith("/berlet-app/")){res.writeHead(404);res.end();return}
 const file=path.resolve(ROOT,decodeURIComponent(u.pathname.slice(12)));
 if(!file.startsWith(ROOT+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.writeHead(200,{"Content-Type":file.endsWith(".json")?"application/json":file.endsWith(".webp")?"image/webp":file.endsWith(".css")?"text/css":file.endsWith(".svg")?"image/svg+xml":file.endsWith(".png")?"image/png":"text/javascript","Cache-Control":"no-store"});fs.createReadStream(file).pipe(res);
});
const KEY="hh-smart-match-boarding-pilot-v1:m";
const records=[["bus","260","Buszon vagy","rgb(105, 200, 255)"],["tram","17","Villamoson vagy","rgb(255, 224, 90)"],["hev","H5","HÉV-en vagy","rgb(112, 217, 154)"]];
const epoch=Date.parse("2026-12-09T06:47:00Z");
async function setup(context,base){
 await context.route("**/*",route=>route.request().url().startsWith(base)?route.continue():route.abort());
 await context.addInitScript(t=>{window.__clock=t;Date.now=()=>window.__clock},epoch);
}
async function publish(page,mode,line,following=null,profile="m",routeId="monika-home-to-office",floor=""){
 await page.evaluate(({mode,line,following,profile,routeId,floor})=>{
  const c=document.getElementById("hhSmartMatchPinV1");
  document.documentElement.dataset.guardianProfile=profile;
  c.href="/berlet-app/healthhub/guardian/smart-260-connect/?profile="+profile+"&pinned=1&id="+encodeURIComponent(routeId);
  Object.assign(c.dataset,{state:"ready",nextVehicleMode:mode,nextVehicleFloor:floor,nextVehicleLine:line,nextVehicleTime:"07:52",nextVehicleEpoch:String(Date.now()+300000),urgency:"amber",busStopId:"007881",busDeparture:String(Date.now()),busTripId:"fixture-trip",busVehicleId:"fixture-bus",quickReverseId:"monika-260"});
  Object.assign(c.dataset,{followingVehicleMode:following?.mode||"",followingVehicleLine:following?.line||"",followingVehicleEpoch:following?String(Date.now()+following.minutes*60000):""});
  c.querySelector(".hh-smart-match-pin-label").textContent="🚌 260 · CITRONELLA";
  c.querySelector("#hhSmartMatchPinTimeV1").textContent="07:52";
  c.querySelector("#hhSmartMatchPinNoteV1").textContent=["monika-260","zsolt-morgan-stanley-to-home"].includes(routeId)?"Irodából 07:40":"Otthonról 07:40";
  window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"));
 },{mode,line,following,profile,routeId,floor});
}
async function check(browser,base,device){
 const context=await browser.newContext({viewport:device==="mobile"?{width:412,height:915}:{width:1280,height:800},hasTouch:device==="mobile",isMobile:device==="mobile",serviceWorkers:"block"});
 await setup(context,base);
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",d=>{errors.push("Unexpected confirmation dialog: "+d.message());d.dismiss()});
 const url=base+"healthhub/guardian/tests/boarding-fixture";
 const button=page.locator("#qlSmartMatchBoardingPreviewV1");
 try{
  await page.goto(url+"?boardingPreview=0");await page.locator("#guardianSmartMatchMicroV1").waitFor();
  await publish(page,"bus","260");
  assert.equal(await button.count(),0,"explicit rollback has no boarding control");
  await page.goto(url+"?sh9Transit=1");await page.locator("#guardianSmartMatchMicroV1").waitFor();
  assert.equal(await button.count(),0,"dedicated transit page has no boarding control");
  await page.goto(url);
  await publish(page,"bus","260");await button.waitFor({state:"visible"});
  await page.locator(".hh-smm-destination-art-v1").waitFor({state:"visible"});
  assert.equal(await page.locator(".hh-smm-destination-art-v1").getAttribute("data-kind"),"home");
  const pair=page.locator(".fg-sm-symmetric-v1 .fg-sm-pair");
  await pair.waitFor({state:"visible"});
  await page.locator(".fg-sm-vehicle-images img").waitFor();
  assert.equal(await page.locator(".fg-sm-vehicle-caption").textContent(),"Busz");
  assert.ok((await page.locator(".fg-sm-rag").evaluate(e=>getComputedStyle(e).backgroundImage)).includes("linear-gradient"));
  const geometry=await pair.evaluate(e=>{const [a,b]=e.children;return {a:a.getBoundingClientRect().width,b:b.getBoundingClientRect().width,width:e.getBoundingClientRect().width,overflow:e.scrollWidth>e.clientWidth+1}});
  assert.ok(geometry.a>0&&Math.abs(geometry.a-geometry.b)<=1&&Math.abs(geometry.a+geometry.b-geometry.width)<=1&&!geometry.overflow,"equal 50/50 cells, no horizontal overflow");
  assert.equal(await page.locator(".fg-sm-symmetric-v1 .fg-sm-pill").innerText().then(s=>s.replace(/\s+/g," ").trim()),"260 07:52");
  await button.locator(".fg-sm-action-label").waitFor();
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  assert.equal(await button.evaluate(e=>e.closest("a")===null),true,"native button must stay outside the anchor");
  const rect=await button.evaluate(e=>{const a=e.getBoundingClientRect(),b=document.querySelector(".fg-sm-action-slot").getBoundingClientRect();return {dx:Math.abs(a.x-b.x),dy:Math.abs(a.y-b.y),dw:Math.abs(a.width-b.width),dh:Math.abs(a.height-b.height)}});
  assert.ok(Object.values(rect).every(n=>n<=1),"button matches its action slot");
  await page.screenshot({path:path.join(folder,device+"-symmetric.png")});
  await page.evaluate(()=>{const c=document.getElementById("hhSmartMatchPinV1");c.dataset.nextVehicleEpoch=String(Date.now()+5*3600000);window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
  assert.equal(await button.isVisible(),true);assert.equal(await button.isEnabled(),false);assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),KEY),null);
  await publish(page,"bus","260");assert.equal(await button.isEnabled(),true);
  const origin=page.locator(".fg-sm-origin-info .fg-sm-data strong");
  assert.equal(await origin.textContent(),"07:42","Home reminder is exactly ten minutes before the first bus");
  await publish(page,"tram","17",null,"m","monika-260");
  assert.equal(await origin.textContent(),"07:42","Office reminder is exactly ten minutes before the first tram");
  await page.evaluate(()=>{
   const c=document.getElementById("hhSmartMatchPinV1");
   c.dataset.nextVehicleTime="11:22";c.dataset.nextVehicleEpoch=String(Date.parse("2026-12-09T10:22:00Z"));
   c.querySelector("#hhSmartMatchPinNoteV1").textContent="Kolosy tér · 17 11:22 · 260-as csatlakozás nem igazolt";
   window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"));
  });
  assert.equal(await origin.textContent(),"11:12","No old origin or transfer time can override the first vehicle reminder");
  await page.evaluate(()=>{
   const c=document.getElementById("hhSmartMatchPinV1");
   window.__clock=Date.parse("2026-12-09T22:50:00Z");
   c.dataset.nextVehicleTime="00:04";c.dataset.nextVehicleEpoch=String(Date.parse("2026-12-09T23:04:00Z"));
   c.querySelector("#hhSmartMatchPinNoteV1").textContent="Holnap · Irodából 00:01";
   window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"));
  });
  assert.equal(await origin.textContent(),"23:54","Midnight wraps to previous calendar day");
  assert.equal(await page.locator(".fg-sm-origin-info .fg-sm-data span").textContent(),"Bécsi Corner");
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T06:47:00Z")});
  await publish(page,"bus","260",null,"z","zsolt-home-to-morgan-stanley");
  assert.notEqual(await origin.textContent(),"07:42","Unrelated profile does not inherit commute reminder");
  await publish(page,"bus","260");
  console.log("ORIGIN-MINUS10-PASS",device,"both directions, updated time, midnight, profile isolation");

  for(const [mode,line,status,color] of records){
   await publish(page,mode,line);
   await button.waitFor({state:"visible"});
   const appearance=await button.evaluate(e=>{const c=getComputedStyle(e);return {color:c.color,opacity:c.opacity,background:getComputedStyle(e,"::before").backgroundImage,backgroundPosition:getComputedStyle(e,"::before").backgroundPosition,rim:c.borderTopColor,icon:getComputedStyle(e.querySelector("svg")).color,pill:getComputedStyle(document.querySelector(".fg-sm-pill")).backgroundImage,pillPosition:getComputedStyle(document.querySelector(".fg-sm-pill")).backgroundPosition};});
   assert.equal(appearance.color,"rgb(255, 255, 255)",mode+" CTA white label");
   assert.equal(appearance.icon,appearance.color,"CTA white icon");
   assert.equal(appearance.opacity,"1","active CTA full opacity");
   assert.match(appearance.background,/fg-approved-reference-texture-v1\.webp/,"actual raster texture from approved reference");
   assert.ok(appearance.background!==appearance.pill||appearance.backgroundPosition!==appearance.pillPosition,"action visually distinct from BKK departure pill");
   assert.equal(await button.evaluate(e=>getComputedStyle(e).getPropertyValue("--boarding-preview-color").trim()),({bus:"#69c8ff",tram:"#ffe05a",hev:"#70d99a"})[mode],"original mode token retained");
   assert.equal(await button.getAttribute("aria-pressed"),"false");
   await button.click();
   assert.equal(await button.getAttribute("aria-pressed"),"true");
   assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Leszállás");
   assert.equal(await button.evaluate(e=>getComputedStyle(e).color),"rgb(244, 255, 239)","confirmed alight retains green state");
   assert.equal(await page.locator(".ql-smm-status").textContent(),status);
   assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-vehicle-mode"),mode);
   assert.equal(await page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)).line,KEY),line);
   await publish(page,"bus","999");
   assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),line,"new schedule must not overwrite engaged leg");
   await page.screenshot({path:path.join(folder,device+"-"+mode+"-engaged.png")});
   await button.click();
   assert.equal(await button.getAttribute("aria-pressed"),"false");
   assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),KEY),null);
  }
  // Work - Home: the same action button still describes actual manual boarding;
  // the main recommendation follows the next bus and updates only from the source.
  await publish(page,"tram","19",null,"m","monika-260","low");
  await button.click();
  await publish(page,"bus","260",null,"m","monika-260");
  await page.evaluate(()=>{const c=document.getElementById("hhSmartMatchPinV1");Object.assign(c.dataset,{transferStage:"bus",boardingLock:"manual-tram-follow",elastic:"on",elasticSource:"live",elasticDelay:"180",urgency:"amber"});window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
  assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),"260");
  assert.equal(await page.locator(".fg-sm-rag").textContent(),"Késik 3 p");
  assert.equal(await button.getAttribute("aria-pressed"),"true");
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Leszállás");
  await page.evaluate(()=>{const c=document.getElementById("hhSmartMatchPinV1");c.dataset.elasticDelay="300";window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
  assert.equal(await page.locator(".fg-sm-rag").textContent(),"Késik 5 p");
  await page.evaluate(()=>{const c=document.getElementById("hhSmartMatchPinV1");c.dataset.elasticSource="last-known";window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
  assert.equal(await page.locator(".fg-sm-rag").textContent(),"Utolsó adat");
  await button.click();
  await page.evaluate(()=>{document.getElementById("hhSmartMatchPinV1").dataset.boardingLock="";window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
  assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),"260");
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  await button.click();assert.equal(await page.locator(".ql-smm-status").textContent(),"Buszon vagy");
  await button.click();
  await page.evaluate(()=>{const c=document.getElementById("hhSmartMatchPinV1");for(const k of ["transferStage","boardingLock","elastic","elasticSource","elasticDelay"])delete c.dataset[k]});
  console.log("MANUAL-NEXT-LEG-PASS",device);
  // Actual Golden Standard tokens; both profile/direction pairs are synthetic journey fixtures.
  for(const [profile,id,kind,filter,background] of [
   ["m","monika-home-to-office","home","none","#40232D"],
   ["m","monika-260","office","none","#40232D"],
   ["z","zsolt-home-to-morgan-stanley","home","grayscale(1)","#15181c"],
   ["z","zsolt-morgan-stanley-to-home","office","grayscale(1)","#15181c"]
  ]){
   await publish(page,"bus","260",null,profile,id);
   const art=page.locator(".hh-smm-destination-art-v1");
   await art.waitFor({state:"visible"});
   assert.equal(await art.getAttribute("data-kind"),kind);
   assert.equal(await page.locator(".fg-sm-route").textContent(),kind==="home"?"Home - Work":"Work - Home");
   assert.equal(await art.locator("img").evaluate(e=>getComputedStyle(e).filter),filter);
   assert.equal(await art.locator("img").evaluate(e=>e.complete&&e.naturalWidth>0),true);
   const theme=await button.evaluate(e=>({rim:getComputedStyle(e).borderTopColor,highlight:getComputedStyle(document.documentElement).getPropertyValue("--ql-highlight").trim(),color:getComputedStyle(e).color}));
   assert.equal(theme.rim,profile==="m"?"rgb(255, 228, 229)":"rgb(238, 242, 246)","CTA rim follows profile theme");
   assert.equal(theme.color,"rgb(255, 255, 255)");
   assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--ql-bg").trim().toLowerCase()),background.toLowerCase());
   assert.equal(await page.locator(".fg-sm-symmetric-v1 .fg-sm-destination img").count(),1);
   await page.locator("#guardianDevicePackLogoV1054").screenshot({path:path.join(folder,device+"-"+profile+"-"+kind+".png")});
   console.log("PROFILE-ART-PASS",device,profile,kind,filter);
  }
  await publish(page,"bus","260");
  // Workbound: the first manual click advances to the captured tram, not a new unrelated plan.
  for(const tramLine of ["17","19","41"]){
   await publish(page,"bus","260",{mode:"tram",line:tramLine,minutes:15});await button.click();
   assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),tramLine);
   assert.equal(await page.locator(".fg-sm-pill").innerText().then(x=>x.replace(/\s+/g," ").trim()),tramLine+" 08:02");
   assert.equal(await page.locator(".fg-sm-origin-info .fg-sm-data span").textContent(),"Buszon vagy");
   assert.equal(await page.locator(".fg-sm-rag").textContent(),"Menetrend");
   assert.equal(await button.getAttribute("data-vehicle-mode"),"bus");
   assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Leszállás");
   await publish(page,"bus","999",{mode:"tram",line:"1",minutes:30});
   assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),tramLine);
   await button.click();
  }
  await publish(page,"bus","260",{mode:"tram",line:"17",minutes:15});await button.click();
  // Exercise native controller separately with the manually confirmed record.
  const saved=await page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),KEY);
  assert.equal(saved.vehicleId,"fixture-bus");
  // An old planned transfer must not masquerade as the next departure during feed outage.
  await context.route("**/bkk-feed-client-v1106.mjs",r=>r.abort());
  await page.goto(url+"?fixture=native");
  const pin=page.locator("#hhSmartMatchPinV1");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="exact-departure");
  assert.equal(await pin.getAttribute("data-next-vehicle-line"),"260");
  assert.equal(await pin.getAttribute("data-transfer-stage"),"tram-wait");
  assert.equal(await pin.getAttribute("data-bus-vehicle-id"),"fixture-bus");
  assert.equal(await pin.getAttribute("data-elastic"),"off");
  await page.evaluate(()=>{window.__clock+=20*60000;window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"));window.dispatchEvent(new Event("hh-smart-location-check-v1"));window.dispatchEvent(new Event("hh-smart-match-quick-reverse-v1"))});
  assert.equal(await pin.getAttribute("data-next-vehicle-line"),"260");
  // Ordinary navigation (not explicit reload) must still preserve the journey.
  await page.goto(url+"?fixture=native&navigation=1");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="exact-departure");
  assert.equal(await button.getAttribute("aria-pressed"),"true");
  await page.evaluate(()=>document.documentElement.dataset.guardianProfile="z");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="");
  assert.notEqual(await button.getAttribute("aria-pressed"),"true","other profile cannot inherit engagement");
  await page.evaluate(()=>document.documentElement.dataset.guardianProfile="m");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="exact-departure");
  await button.click();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="");
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),KEY),null);
  assert.equal(await pin.getAttribute("data-next-vehicle-line"),"");
  assert.equal(await button.isVisible(),false,"No invented onward boarding during feed outage");
  console.log("WORKBOUND-NEXT-LEG-PASS",device);
  // Deterministic production controller, real GTFS matcher, synthetic public data.
  await context.unroute("**/bkk-feed-client-v1106.mjs");
  const ev=(id,h,m)=>[id,(h*60+m)*60,(h*60+m)*60];
  const feed={schema:"sh9.bkk.gtfs/1",source:"BKK Zrt., CC BY 4.0",sourceUrl:"https://bkk.hu/gtfs/budapest_gtfs.zip",license:"CC-BY-4.0",coverage:"stop-to-stop",live:false,feedStart:"2026-12-01",feedEnd:"2026-12-31",generatedAt:new Date(epoch).toISOString(),routes:["17","19","41","260"],stops:{
   "007881":["Citronella utca",47.5611,19.025],b:["Bécsi út / Vörösvári út",47.541,19.035],p:["Bécsi út / Vörösvári út",47.54105,19.035],d:["Óbudai rendelőintézet",47.535,19.030],k:["Kolosy tér",47.52693,19.03802]
  },services:{s:{start:"2026-12-01",end:"2026-12-31",days:[1,1,1,1,1,1,1],exceptions:{}}},trips:[
   ["260","s","Óbudai rendelőintézet",[ev("007881",7,47),ev("b",8,0),ev("d",8,5)],"bus"],
   ["17","s","Savoya Park",[ev("p",7,49),ev("k",7,57)],"tram"],
   ["17","s","Savoya Park",[ev("p",8,10),ev("k",8,18)],"tram"],
   ["19","s","Kelenföld vasútállomás",[ev("p",8,15),ev("k",8,23)],"tram"],
   ["41","s","Kamaraerdei Ifjúsági Park",[ev("p",8,22),ev("k",8,30)],"tram"],
   ["17","s","Bécsi út / Vörösvári út",[ev("k",8,0),ev("p",8,10)],"tram"]
  ],tripAccessibility:[0,1,1,2,2,1]};
  await context.route("**/bkk-feed-client-v1106.mjs",r=>r.fulfill({contentType:"text/javascript",body:"export async function readOfficialSnapshot(){return "+JSON.stringify({data:feed,manifest:{fixture:true}})+"}"}));
  await page.evaluate(({key,record})=>sessionStorage.setItem(key,JSON.stringify(record)),{key:KEY,record:saved});
  await page.goto(url+"?fixture=native");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleTime==="07:49");
  assert.equal(await pin.getAttribute("data-next-vehicle-time"),"07:49","Show departure now even though boarded bus arrives at 08:00");
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T06:50:00Z");window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleTime==="08:10");
  assert.equal(await pin.getAttribute("data-next-vehicle-line"),"17");
  assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),"17");
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T07:12:00Z");window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="19");
  await page.evaluate(()=>{
   const generatedAt=new Date(Date.now()).toISOString();
   window.HH_BKK_SMART_MATCH_SNAPSHOT_V1={schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt,rows:[
    {routeKey:"tram:19",stopId:"p",scheduledMs:Date.parse("2026-12-09T07:15:00Z"),predictedMs:Date.parse("2026-12-09T07:25:00Z"),delaySeconds:600,asOf:generatedAt},
    {routeKey:"tram:41",stopId:"p",scheduledMs:Date.parse("2026-12-09T07:22:00Z"),predictedMs:Date.parse("2026-12-09T07:21:00Z"),delaySeconds:-60,asOf:generatedAt}
   ]};window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"));
  });
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="41");
  assert.equal(await pin.getAttribute("data-next-vehicle-time"),"08:21");
  assert.equal(await pin.getAttribute("data-onward-source"),"live");
  assert.equal(await page.locator(".hh-smm-tram-v3").getAttribute("data-line"),"41");
  assert.equal(await page.locator(".fg-sm-rag").textContent(),"Élő");
  assert.equal(await button.getAttribute("data-vehicle-mode"),"bus");
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Leszállás");
  assert.deepEqual(await page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),KEY),saved);
  await page.evaluate(()=>{window.__clock+=120000;window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="19"&&document.getElementById("hhSmartMatchPinV1")?.dataset.onwardSource==="schedule");
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T07:16:00Z");window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="41");
  await button.click();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="");
  assert.equal(await pin.getAttribute("data-next-vehicle-line"),"41");
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  await button.click();
  assert.equal(await page.evaluate(k=>JSON.parse(sessionStorage.getItem(k)).line,KEY),"41");
  await button.click();
  console.log("DYNAMIC-NEXT-LEG-PASS",device,"17 → 19 → 41, fresh prediction, stale fallback, exact boarded bus, manual alight/reboard");
  // Explicit refresh starts a new session, not a resumption of the last leg.
  await page.evaluate(({key,record})=>{
   localStorage.setItem("sh9-smart-match-active-pin-v1-m","monika-home-to-office");
   sessionStorage.setItem(key,JSON.stringify(record));
   sessionStorage.setItem("hh-smart-match-boarding-pilot-v1:z","other-profile-sentinel");
   sessionStorage.setItem("hh-smart-match-work-transfer-v1:m",JSON.stringify(record));
   sessionStorage.setItem("hh-smart-match-transfer-v1:m",JSON.stringify({profile:"m",routeId:"monika-260",at:Date.now()}));
   localStorage.setItem("sh9-smart-match-departure-focus-v1-m","stale-focus");
   localStorage.setItem("sh9-smart-match-departure-focus-v1-z","other-profile-focus");
  },{key:KEY,record:saved});
  await page.goto(url+"?fixture=native&resetCase=1");
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.transferStage==="tram");
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="260"&&document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="");
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  assert.equal(await pin.getAttribute("data-transfer-stage"),"");
  const reset=await page.evaluate(key=>({
   boarding:sessionStorage.getItem(key),work:sessionStorage.getItem("hh-smart-match-work-transfer-v1:m"),home:sessionStorage.getItem("hh-smart-match-transfer-v1:m"),
   focus:localStorage.getItem("sh9-smart-match-departure-focus-v1-m"),other:sessionStorage.getItem("hh-smart-match-boarding-pilot-v1:z"),otherFocus:localStorage.getItem("sh9-smart-match-departure-focus-v1-z"),
   route:localStorage.getItem("sh9-smart-match-active-pin-v1-m")
  }),KEY);
  assert.deepEqual(reset,{boarding:null,work:null,home:null,focus:null,other:"other-profile-sentinel",otherFocus:"other-profile-focus",route:"monika-home-to-office"});
  await button.click();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.transferStage==="tram");
  await page.evaluate(()=>{window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"));window.dispatchEvent(new Event("focus"));});
  assert.equal(await button.getAttribute("aria-pressed"),"true","live refresh must not reset");
  await button.click();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.boardingLock==="");
  assert.ok(await page.evaluate(()=>sessionStorage.getItem("hh-smart-match-work-transfer-v1:m")));
  await page.reload();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleLine==="260"&&document.getElementById("hhSmartMatchPinV1")?.dataset.transferStage==="");
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("hh-smart-match-work-transfer-v1:m")),null);
  assert.equal(await button.locator(".fg-sm-action-label").textContent(),"Felszállás");
  console.log("EXPLICIT-SESSION-RESET-PASS",device,"boarded and alighted stages, first vehicle, other profile and normal refresh preserved");
  await page.goto(url+"?boardingPreview=0&fixture=native");
  await page.locator("#hhSmartMatchPinV1").waitFor();
  assert.equal(await button.count(),0,"rollback suppresses normal-page UI");
  assert.notEqual(await page.locator("#hhSmartMatchPinV1").getAttribute("data-boarding-lock"),"exact-departure");
  assert.deepEqual(errors,[]);
  console.log("BOARDING-PILOT-BROWSER-PASS",device,"colors, confirm, undo, reload, profile isolation, native lock");
 }finally{await context.close()}
}
async function checkFamily(browser,base,device,profile){
 const context=await browser.newContext({viewport:device==="mobile"?{width:412,height:915}:{width:1280,height:800},serviceWorkers:"block"});
 await setup(context,base);
 const ev=(id,h,m)=>[id,(h*60+m)*60,(h*60+m)*60];
 const stops={h:["Citronella utca",47.56,19.02],b:["Bécsi út / Vörösvári út",47.54,19.03],m:["Margit híd, budai hídfő H",47.51,19.04],r:["Boráros tér H",47.48,19.06]};
 const data={schema:"sh9.bkk.gtfs/1",source:"BKK Zrt., CC BY 4.0",sourceUrl:"https://bkk.hu/gtfs/budapest_gtfs.zip",license:"CC-BY-4.0",coverage:"stop-to-stop",live:false,feedStart:"2026-12-01",feedEnd:"2026-12-31",generatedAt:new Date(epoch).toISOString(),routes:["260","17","19","4","6"],stops,services:{s:{start:"2026-12-01",end:"2026-12-31",days:[1,1,1,1,1,1,1],exceptions:{}}},trips:[
 ["260","s","city",[ev("h",7,48),ev("b",8,5)],"bus"],
 ["260","s","home",[ev("b",7,55),ev("h",8,20)],"bus"],
 ["17","s","quay",[ev("b",7,49),ev("m",8,5)],"tram"],
 ["19","s","quay",[ev("b",7,52),ev("m",8,10)],"tram"],
 ["19","s","north",[ev("m",7,51),ev("b",8,10)],"tram"],
 ["4","s","south",[ev("m",7,50),ev("r",8,10)],"tram"],
 ["6","s","north",[ev("r",7,48),ev("m",8,12)],"tram"]
 ]};
 const fulfill=r=>r.fulfill({contentType:"text/javascript",body:"export async function "+(r.request().url().includes("family-corridor")?"readFamily46":"readOfficialSnapshot")+"(){return "+JSON.stringify({data,manifest:{fixture:true}})+"}"});
 await context.route("**/bkk-feed-client-v1106.mjs",fulfill);
 await context.route("**/family-corridor-v2.mjs*",fulfill);
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const prefix=profile==="m"?"family":"zsolt",out=prefix+"-home-to-david-anna",back=prefix+"-david-anna-to-home",key="hh-smart-match-family-stage-v1:"+profile;
 await context.addInitScript(({profile,out,back})=>{
  const type=profile==="m"?"monika":"zsolt";
  const items=[{id:out,reverseId:back,profile:type,title:"Home → Dávid & Anna",targetRoute:"4",multiLegDraft:true},{id:back,reverseId:out,profile:type,title:"Dávid & Anna → Home",targetRoute:"260",multiLegDraft:true}];
  if(!localStorage.getItem("sh9-smart-match-templates-v1-"+profile)){
   localStorage.setItem("sh9-smart-match-templates-v1-"+profile,JSON.stringify(items));
   localStorage.setItem("sh9-smart-match-active-pin-v1-"+profile,out);
  }
  localStorage.setItem("sh9-smart-location-switch-v1-m","off");
 },{profile,out,back});
 const url=base+"healthhub/guardian/tests/boarding-fixture?fixture=native&profile="+profile;
 const pin=page.locator("#hhSmartMatchPinV1"),button=page.locator("#qlSmartMatchBoardingPreviewV1");
 const wait=async(line,stage,onboard)=>{await page.waitForFunction(({line,stage,onboard})=>{const e=document.getElementById("hhSmartMatchPinV1"),b=document.getElementById("qlSmartMatchBoardingPreviewV1");return e?.dataset.nextVehicleLine===line&&e.dataset.familyStage===String(stage)&&e.dataset.familyOnboard===(onboard?"on":"")&&b?.getAttribute("aria-pressed")===String(onboard)},{line,stage,onboard});};
 try{
  await page.goto(url);
  await wait("260",0,false);
  await button.click();await wait("17",1,true);
  await page.evaluate(()=>{window.__clock+=3*60000;window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
  await wait("19",1,true);
  await button.click();await wait("19",1,false);
  await button.click();await wait("4",2,true);
  await button.click();await wait("4",2,false);
  await button.click();await wait("4",3,true);
  await button.click();
  await page.waitForFunction(()=>{const e=document.getElementById("hhSmartMatchPinV1");return e?.dataset.familyStage==="3"&&e.dataset.familyOnboard===""&&e.dataset.nextVehicleLine===""});
  assert.equal(await button.isVisible(),false);
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T06:47:00Z");window.dispatchEvent(new Event("hh-smart-match-quick-reverse-v1"))});
  await wait("6",0,false);
  await button.click();await wait("19",1,true);
  await button.click();await wait("19",1,false);
  await button.click();await wait("260",2,true);
  await button.click();await wait("260",2,false);
  await button.click();await wait("260",3,true);
  await button.click();
  await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.familyNext==="");
  await page.reload();await wait("6",0,false);
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),key),null);
  await button.click();await wait("19",1,true);
  await page.reload();await wait("6",0,false);
  assert.deepEqual(errors,[]);
  console.log("FAMILY-SINGLE-VEHICLE-PASS",device,profile,"both directions, immediate next, dynamic replacement, explicit reset");
 }finally{await context.close()}
}
async function checkFamilyII(browser,base,device,profile){
 const context=await browser.newContext({viewport:device==="mobile"?{width:412,height:915}:{width:1280,height:800},serviceWorkers:"block"});
 await setup(context,base);
 // Only replace the transport adapter. Production pin, profile, route registry,
 // sequence, current clock, prediction selector and real UI remain in use.
 await context.route("**/smart-match-family-ii-shards-v1.mjs*",r=>r.fulfill({contentType:"text/javascript",body:
  "export async function readFamilyIIRows(leg){const line=leg.lines[0],mode=leg.mode,stopId=leg.from;return [Date.parse('2026-12-09T06:48:00Z'),Date.parse('2026-12-09T06:55:00Z'),Date.parse('2026-12-09T07:05:00Z')].map(scheduledMs=>({line,mode,stopId,scheduledMs}))}"}));
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const prefix=profile==="m"?"family":"zsolt",out=prefix+"-home-to-david-anna-ii",back=prefix+"-david-anna-to-home-ii",key="hh-smart-match-family-stage-v1:"+profile;
 await context.addInitScript(({profile,out,back})=>{
  const owner=profile==="m"?"monika":"zsolt";
  const items=[{id:out,reverseId:back,profile:owner,title:"Home → Dávid & Anna II.",targetRoute:"tram:2B",multiLegDraft:true},{id:back,reverseId:out,profile:owner,title:"Dávid & Anna → Home II.",targetRoute:"260",multiLegDraft:true}];
  if(!localStorage.getItem("sh9-smart-match-templates-v1-"+profile)){
   localStorage.setItem("sh9-smart-match-templates-v1-"+profile,JSON.stringify(items));
   localStorage.setItem("sh9-smart-match-active-pin-v1-"+profile,out);
  }
  localStorage.setItem("sh9-smart-location-switch-v1-m","off");
 },{profile,out,back});
 const url=base+"healthhub/guardian/tests/boarding-fixture?fixture=native&profile="+profile;
 const pin=page.locator("#hhSmartMatchPinV1"),button=page.locator("#qlSmartMatchBoardingPreviewV1");
 const wait=async(line,stage,onboard)=>{await page.waitForFunction(({line,stage,onboard})=>{const e=document.getElementById("hhSmartMatchPinV1"),b=document.getElementById("qlSmartMatchBoardingPreviewV1");return e?.dataset.nextVehicleLine===line&&e.dataset.familyStage===String(stage)&&e.dataset.familyOnboard===(onboard?"on":"")&&b?.getAttribute("aria-pressed")===String(onboard)},{line,stage,onboard});};
 async function run(lines){
  await wait(lines[0],0,false);
  for(let i=0;i<3;i++){
   await button.click();await wait(lines[Math.min(i+1,2)],i+1,true);
   if(i===0){
    await page.evaluate(()=>{window.__clock+=2*60000;window.dispatchEvent(new Event("hh-smart-match-predictions-updated-v1"))});
    await page.waitForFunction(()=>document.getElementById("hhSmartMatchPinV1")?.dataset.nextVehicleTime==="07:55");
   }
   await button.click();
   if(i<2)await wait(lines[i+1],i+1,false);
  }
  await page.waitForFunction(()=>{const e=document.getElementById("hhSmartMatchPinV1");return e?.dataset.familyStage==="3"&&e.dataset.familyOnboard===""&&e.dataset.nextVehicleLine===""});
 }
 try{
  await page.goto(url);await run(["260","1","2B"]);
  await page.evaluate(()=>{window.__clock=Date.parse("2026-12-09T06:47:00Z");window.dispatchEvent(new Event("hh-smart-match-quick-reverse-v1"))});
  await run(["2B","1","260"]);
  assert.equal(await pin.getAttribute("data-family-route"),back);
  await page.reload();await wait("2B",0,false);
  assert.equal(await page.evaluate(k=>sessionStorage.getItem(k),key),null);
  await button.click();await wait("1",1,true);
  await page.reload();await wait("2B",0,false);
  assert.deepEqual(errors,[]);
  console.log("FAMILY-II-SINGLE-VEHICLE-PASS",device,profile,"260 / 1 / 2B, reverse, dynamic time, reset");
 }finally{await context.close()}
}
async function checkStudio(browser,base,device,profile){
 const context=await browser.newContext({viewport:device==="mobile"?{width:412,height:915}:{width:1280,height:800},serviceWorkers:"block"});
 await setup(context,base);
 const {networkIndex,resolveWaypoints,buildSchema}=await import("../smart-match-studio/schema-core-v1.mjs");
 const network=JSON.parse(fs.readFileSync(path.join(ROOT,"healthhub/guardian/bkk-network-v806.json"),"utf8"));
 const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,"healthhub/guardian/bkk-timetable-v1172/manifest.json"),"utf8"));
 const now=Math.max(Date.parse(network.generatedAt),Date.parse(manifest.generatedAt))+60000;
 const index=networkIndex(network,now),places=["Kocsis Sándor út","Bécsi út / Vörösvári út","Mester utca / Könyves Kálmán körút","Haller utca / Mester utca"],lines=["260","1","2B"];
 const legs=(reverse=false)=>resolveWaypoints(index,reverse?[...places].reverse():places,(reverse?[...lines].reverse():lines).map(line=>({line,mode:line==="260"?"bus":"tram"}))).map(g=>g.choices[0]);
 const a=buildSchema(index,{id:"studio-qa-out",reverseId:"studio-qa-back",title:"Studio QA oda",origin:"Otthon",destination:"Dávidék",owner:"monika",shared:true,legs:legs()});
 const b=buildSchema(index,{...a,id:"studio-qa-back",reverseId:a.id,title:"Studio QA vissza",origin:"Dávidék",destination:"Otthon",legs:legs(true)});
 const one=buildSchema(index,{...a,id:"studio-qa-single",reverseId:null,title:"Studio QA egy",destination:"Bécsi út",legs:legs().slice(0,1)});
 await context.addInitScript(({schemas,profile,now})=>{
  window.__clock=now;
  localStorage.setItem("hh-profile",profile);
  if(!localStorage.getItem("sho-smart-match-studio-library-v1")){
   localStorage.setItem("sho-smart-match-studio-library-v1",JSON.stringify({version:1,revision:0,schemas,active:{monika:null,zsolt:null}}));
   localStorage.setItem("sh9-smart-match-active-pin-v1-"+profile,schemas[0].id);
  }
  localStorage.setItem("sh9-smart-location-switch-v1-m","off");
 },{schemas:[a,b,one],profile,now});
 // Actual full BKK shards; no invented timetable. The service adapter is
 // production code and the selected current leg is validated against GTFS.
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const url=base+"healthhub/guardian/tests/boarding-fixture?fixture=native&profile="+profile;
 const button=page.locator("#qlSmartMatchBoardingPreviewV1");
 const wait=async(line,stage,onboard)=>{await page.waitForFunction(({line,stage,onboard})=>{const e=document.getElementById("hhSmartMatchPinV1"),b=document.getElementById("qlSmartMatchBoardingPreviewV1");return e?.dataset.nextVehicleLine===line&&e.dataset.familyStage===String(stage)&&e.dataset.familyOnboard===(onboard?"on":"")&&b?.getAttribute("aria-pressed")===String(onboard)&&e.dataset.studioProfile===document.documentElement.dataset.guardianProfile},{line,stage,onboard},{timeout:90000});};
 async function run(lines){
  await wait(lines[0],0,false);
  for(let i=0;i<lines.length;i++){
   await button.click();await wait(lines[Math.min(i+1,lines.length-1)],i+1,true);
   await button.click();if(i<lines.length-1)await wait(lines[i+1],i+1,false);
  }
  await page.waitForFunction(()=>{const e=document.getElementById("hhSmartMatchPinV1");return e?.dataset.familyStage===e?.dataset.familyTotal&&e?.dataset.familyOnboard===""&&e?.dataset.nextVehicleLine===""});
 }
 try{
  await page.goto(url);await run(["260","1","2B"]);
  const reverse=page.locator("#qlSmartMatchQuickReverse");await reverse.waitFor({state:"visible"});
  await reverse.click();await run(["2B","1","260"]);
  assert.equal(await page.evaluate(p=>localStorage.getItem("sh9-smart-match-active-pin-v1-"+p),profile),"studio-qa-back");
  await reverse.click();await wait("260",0,false);
  assert.equal(await page.evaluate(p=>localStorage.getItem("sh9-smart-match-active-pin-v1-"+p),profile),"studio-qa-out");
  await reverse.click();await wait("2B",0,false);
  await page.reload();await wait("2B",0,false);
  await button.click();await wait("1",1,true);
  await page.reload();await wait("2B",0,false);
  assert.equal(await page.evaluate(p=>sessionStorage.getItem("hh-smart-match-family-stage-v1:"+p),profile),null);
  await page.evaluate(p=>localStorage.setItem("sh9-smart-match-active-pin-v1-"+p,"studio-qa-single"),profile);
  await page.reload();await run(["260"]);
  assert.equal(await page.locator("#qlSmartMatchQuickReverse").isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log("STUDIO-NATIVE-TRACKER-PASS",device,profile,"official BKK, both directions, variable length, reload, legacy session untouched");
 }finally{await context.close()}
}
async function checkCompact(browser,base){
 for(const [width,height,touch=true] of [[412,915],[360,800],[1024,600],[1280,800],[960,450],[900,460,false],[1200,480],[800,1280],[768,1024]]){
  const portraitTablet=width>600&&height>width,heroHeight=portraitTablet?200:180,artHeight=portraitTablet?101:81;
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:2.625,serviceWorkers:"block"});
  await setup(context,base);
  const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>{errors.push("Unexpected confirmation dialog: "+d.message());d.dismiss()});
  try{
   await page.goto(base+"healthhub/guardian/tests/boarding-fixture?fixture=compact");
   await page.locator("#guardianSmartMatchMicroV1").waitFor();
   for(const [profile,id] of [["m","monika-home-to-office"],["z","zsolt-morgan-stanley-to-home"]]){
    await publish(page,"bus","260",{mode:"tram",line:"17",minutes:15},profile,id);
    const button=page.locator("#qlSmartMatchBoardingPreviewV1");
    await button.locator(".fg-sm-action-label").waitFor();
    await page.locator(".hh-smm-destination-art-v1").waitFor({state:"visible"});
    const reverse=page.locator("#qlSmartMatchQuickReverse");
    await reverse.waitFor({state:"visible"});
    await page.evaluate(()=>{window.__reverseClickCount=0;if(!window.__reverseTestListener){window.__reverseTestListener=()=>window.__reverseClickCount++;window.addEventListener("hh-smart-match-quick-reverse-v1",window.__reverseTestListener)}});
    const position=await reverse.evaluate(e=>{const r=e.getBoundingClientRect(),h=e.parentElement.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {left:r.left-h.left,top:r.top-h.top,clickable:hit===e||e.contains(hit)}});
    assert.ok(position.left>=0&&position.left<=7&&position.top>=0&&position.top<=7&&position.clickable,"quick switch accessible at top left");
    await reverse.click();
    assert.equal(await page.evaluate(()=>window.__reverseClickCount),1);
    assert.ok((await page.locator(".hh-smm-destination-art-v1 img").getAttribute("src")).endsWith(profile==="m"?"home-lakokert-v2.webp":"office-rosegold.webp"));
    for(const phase of ["waiting","onboard"]){
     if(phase==="onboard")await button.click();
     assert.equal(await page.locator(".fg-sm-route").textContent(),profile==="m"?"Home - Work":"Work - Home");
     await page.locator(".fg-sm-vehicle-images img").waitFor({state:"visible"});
     const g=await page.evaluate(()=>{
      const q=s=>document.querySelector(s),box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
      const host=box(q("#guardianDevicePackLogoV1054")),card=box(q("#guardianSmartMatchMicroV1")),panel=box(q(".fg-sm-symmetric-v1")),pair=q(".fg-sm-pair"),[a,b]=[...pair.children].map(box),slot=box(q(".fg-sm-action-slot")),action=box(q("#qlSmartMatchBoardingPreviewV1")),summary=box(q(".fg-sm-summary")),control=box(q(".fg-sm-control")),info=box(q(".fg-sm-info-row")),pill=box(q(".fg-sm-pill"));
      return {viewport:innerWidth,host,card,panel,a,b,slot,action,summary,control,info,pill,art:[...q(".fg-sm-pair").querySelectorAll(".fg-sm-art")].map(box),vehicleFrame:box(q(".fg-sm-vehicle .hh-smm-tram-icon-v3")),vehicleImage:box(q(".fg-sm-vehicle-images img")),horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1};
     });
     console.log("COMPACT-GEOMETRY",width,height,profile,phase,JSON.stringify(g));
     assert.ok(!g.horizontalOverflow,"page horizontal overflow");
     assert.ok(g.a.w>0&&Math.abs(g.a.w-g.b.w)<=1,"50/50");
     assert.ok(g.b.right<=g.a.x+1,"origin left, vehicle right");
     assert.ok(g.slot.right<=g.a.x+2&&g.action.x<g.a.x,"unchanged CTA moves with origin-side slot");
     assert.ok(g.slot.right<g.pill.x-15&&g.pill.x-g.slot.right>=28,"distinct middle decorative section with two functional side sections");
     const hit=await button.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)});
     assert.ok(hit,"moved boarding/alighting button remains clickable");
     const radii=await page.evaluate(()=>{const corners=s=>{const c=getComputedStyle(document.querySelector(s));return [c.borderTopLeftRadius,c.borderTopRightRadius,c.borderBottomRightRadius,c.borderBottomLeftRadius]};return {boarding:corners("#qlSmartMatchBoardingPreviewV1"),vehicle:corners(".fg-sm-pill")}});
     assert.deepEqual(radii.boarding,["16px","16px","16px","16px"],"independent fully rounded CTA");
     assert.deepEqual(radii.vehicle,["16px","16px","16px","16px"],"independent fully rounded departure pill");
     const skin=await page.evaluate(()=>{const q=s=>document.querySelector(s),host=getComputedStyle(q("#guardianDevicePackLogoV1054")),control=getComputedStyle(q(".fg-sm-control"),"::before");return {hero:host.backgroundImage,housing:control.backgroundImage,filter:control.filter,button:host.getPropertyValue("--fg-reference-sprite")}});
     const skinName=profile==="m"?"rosegold":"silver";
     assert.ok(skin.hero.includes(profile==="m"?"fg-approved-reference-texture-v1.webp":"fg-metal-silver-hero-v1.svg")&&skin.housing.includes("fg-approved-reference-texture-v1.webp")&&skin.button.includes("fg-approved-reference-texture-v1.webp"),"real reference raster layers active");assert.equal(skin.filter,profile==="m"?"none":"grayscale(1)","profile-specific material tint");
     const raster=await page.request.get(base+"healthhub/guardian/assets/fg-approved-reference-texture-v1.webp");assert.ok(raster.ok(),"approved source graphic exists");const decoded=await page.evaluate(async url=>{const img=new Image();img.src=url;await img.decode();return [img.naturalWidth,img.naturalHeight]},raster.url());assert.deepEqual(decoded,[360,172],"browser decodes actual reference texture");
     console.log("PILL-ORIENTATION-PASS",width,profile,phase,JSON.stringify(radii));

     const baseline=await page.evaluate(()=>{
      const q=s=>document.querySelector(s),snapshot=()=>Object.fromEntries([".fg-sm-pair",".fg-sm-destination",".fg-sm-vehicle",".fg-sm-destination .fg-sm-art",".fg-sm-vehicle .fg-sm-art",".fg-sm-pill",".fg-sm-action-slot",".fg-sm-summary"].map(s=>{const e=q(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return [s,{x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontSize,bg:c.backgroundImage}]}));
      const sheet=q("#guardian-smart-match-symmetric-v1").sheet,indices=[...sheet.cssRules].map((r,i)=>[r,i]).filter(([r])=>{if(!r.selectorText||!r.style)return false;const sel=r.selectorText.replace(/\s*>\s*/g,">");return (sel==="#guardianSmartMatchMicroV1 .fg-sm-pair>.fg-sm-destination"&&(r.style.order==="-1"||r.style.getPropertyValue("border-right")!==""))||(sel==='#guardianSmartMatchMicroV1 .fg-sm-symmetric-v1[data-action="on"] .fg-sm-action-slot'&&r.style.order==="-1")}).map(([r,i])=>({i,css:r.cssText}));
      const actual=snapshot();
      for(const {i} of [...indices].reverse())sheet.deleteRule(i);
      const old=snapshot();
      for(const {i,css} of indices)sheet.insertRule(css,i);
      return {actual,old,rules:indices.length};
     });
     assert.equal(baseline.rules,3,"exactly the position-only rules toggled");
     for(const [selector,actual] of Object.entries(baseline.actual)){
      const old=baseline.old[selector];
      assert.ok(Math.abs(actual.w-old.w)<=1&&Math.abs(actual.h-old.h)<=1&&Math.abs(actual.y-old.y)<=1,"unchanged size and vertical position "+selector);
      assert.equal(actual.font,old.font);assert.equal(actual.bg,old.bg);
      if(selector===".fg-sm-pair"||selector===".fg-sm-summary")assert.ok(Math.abs(actual.x-old.x)<=1,"unchanged shared layout "+selector);
     }
     console.log("TILE-SWAP-PASS",width,profile,phase,"origin left / vehicle right / CTA left / unchanged dimensions");

     assert.equal(g.host.h,heroHeight,"symmetric hero track");
     if(width>600){
      const tablet=await page.evaluate(()=>({matches:matchMedia("(min-width:601px) and (max-width:1049px) and (orientation:landscape), (min-width:1050px) and (orientation:landscape) and (any-pointer:coarse)").matches,rows:getComputedStyle(document.getElementById("guardianTrioV845")).gridTemplateRows}));
      assert.ok(tablet.matches||portraitTablet,"tablet breakpoint active");
      assert.equal(tablet.rows,`${heroHeight}px 68px 68px`,"tablet status tile heights retained");
     }
     assert.ok(g.card.y-g.host.y<=31,"card moves up");
     assert.ok(Math.abs(g.art[0].h-artHeight)<=1&&Math.abs(g.vehicleFrame.h-artHeight)<=1,"actual artwork frames 10px taller inside original hero");
     assert.ok(g.vehicleFrame.w>=(width<=600?width-235:Math.min(200,g.a.w-8)),"wider actual vehicle frame");
     assert.ok(g.vehicleImage.h>=artHeight-5,"image uses tall frame");
     const artFit=await page.evaluate(()=>[...document.querySelectorAll(".fg-sm-art img")].map(e=>{const r=e.getBoundingClientRect(),f=e.closest(".fg-sm-art").getBoundingClientRect();return {left:r.left-f.left,top:r.top-f.top,right:f.right-r.right,bottom:f.bottom-r.bottom}}));assert.ok(artFit.every(e=>Object.values(e).every(v=>v>=-1)),"complete image bounds inside art frame: "+JSON.stringify(artFit));
     assert.ok(g.a.h>8&&g.art.every(x=>x.w>8&&x.h>8),"visible illustration area");
     assert.ok(g.card.x>=g.host.x-1&&g.card.right<=g.host.right+1&&g.card.bottom<=g.host.bottom+1,"card remains inside original host");
     assert.ok(g.summary.y>=g.a.y-15&&g.summary.bottom<=g.control.y&&g.info.bottom<=g.pill.y+2&&g.pill.bottom<=g.control.bottom+1&&g.control.bottom<=g.card.bottom+1&&g.a.bottom<=g.control.y+1,"floating RAG above control, information, actions, no layout overlap");
     assert.equal(await page.locator(".fg-sm-note").isVisible(),false,"long note hidden");
     const center=await page.locator(".fg-sm-rag").evaluate(e=>{if(e.hidden)return null;const a=e.getBoundingClientRect(),b=document.querySelector(".fg-sm-symmetric-v1").getBoundingClientRect();return Math.abs(a.x+a.width/2-b.x-b.width/2)});
     assert.ok(center===null||center<=1,"RAG pill horizontally centered");
     assert.ok(Math.abs(g.action.x-g.slot.x)<=1&&Math.abs(g.action.y-g.slot.y)<=1&&Math.abs(g.action.w-g.slot.w)<=1&&Math.abs(g.action.h-g.slot.h)<=1,"button aligns to slot");
     await page.locator("#guardianDevicePackLogoV1054").screenshot({path:path.join(folder,"compact-"+width+"-"+profile+"-"+phase+".png")});
    }
    await button.click();
   }
   // Compare the actual contained artwork, not just its grid cell.
   const artGeometry=()=>page.locator(".fg-sm-vehicle-images img").evaluate(e=>{
    const f=e.closest(".hh-smm-tram-icon-v3").getBoundingClientRect(),r=e.getBoundingClientRect();
    const scale=Math.min(r.width/e.naturalWidth,r.height/e.naturalHeight);
    const caption=document.querySelector(".fg-sm-vehicle-caption").getBoundingClientRect();
    return {frameW:f.width,frameH:f.height,centerX:r.x+r.width/2-f.x,centerY:r.y+r.height/2-f.y,visibleH:e.naturalHeight*scale,captionY:caption.y-f.y,fit:getComputedStyle(e).objectFit};
   });
   await publish(page,"bus","260",null,"m","monika-home-to-office");
   await page.locator('.fg-sm-vehicle-images img[src$="bus-generic.webp"]').waitFor({state:"visible"});
   const busArt=await artGeometry();
   assert.equal(busArt.fit,"contain");
   const buildingGeometry=()=>page.locator(".hh-smm-destination-art-v1 img").evaluate(e=>{
    const f=document.querySelector(".fg-sm-vehicle .hh-smm-tram-icon-v3").getBoundingClientRect(),r=e.getBoundingClientRect();
    const scale=Math.min(r.width/e.naturalWidth,r.height/e.naturalHeight);
    return {visibleH:e.naturalHeight*scale,centerY:r.y+r.height/2-f.y,top:r.y,height:r.height,fit:getComputedStyle(e).objectFit};
   });
   await page.locator('.hh-smm-destination-art-v1 img[src$="home-lakokert-v2.webp"]').waitFor({state:"visible"});
   const homeArt=await buildingGeometry();
   const homeCaptionFont=await page.locator(".fg-sm-origin-info .fg-sm-data>span").evaluate(e=>{const c=getComputedStyle(e);return {size:c.fontSize,weight:c.fontWeight,family:c.fontFamily}});

   assert.ok(Math.abs(busArt.visibleH-artHeight*.98)<=1.5&&Math.abs(busArt.centerY-(busArt.frameH/2))<=1.5,"bus fits in enlarged frame");
   assert.ok(Math.abs(homeArt.visibleH-artHeight*.98)<=1.5&&Math.abs(homeArt.centerY-busArt.centerY)<=1,"home artwork aligned in enlarged frame "+JSON.stringify(homeArt));
   console.log("HOME-ART-FRAME-PLUS10-PASS",width,JSON.stringify(homeArt));
   for(const [floor,label,file,line] of [["low","Új villamos","tram-modern-generic.webp","17"],["high","Régi villamos","tram-classic-generic.webp","19"],["high","Régi villamos","tram-classic-generic.webp","41"],["","Villamos","tram-modern-generic.webp","41"]]){
    await publish(page,"tram",line,{mode:"bus",line:"260",minutes:15},"m","monika-260",floor);
    await page.evaluate(()=>{document.querySelector("#hhSmartMatchPinNoteV1").textContent="Irodából 07:40 · 🚋 41 07:52 · Kolosy tér · hosszú átszállási részletek";window.dispatchEvent(new Event("hh-smart-match-pin-rendered-v1"))});
    await page.locator('.fg-sm-vehicle-images img[src$="'+file+'"]').waitFor({state:"visible"});
    assert.equal(await page.locator(".fg-sm-route").textContent(),"Work - Home");
    assert.equal(await page.locator(".fg-sm-vehicle-caption").textContent(),label);
    assert.equal(await page.locator(".fg-sm-note").isVisible(),false,"Work - Home long note hidden");
    const ragCenter=await page.locator(".fg-sm-rag").evaluate(e=>{if(e.hidden)return null;const a=e.getBoundingClientRect(),b=document.querySelector(".fg-sm-symmetric-v1").getBoundingClientRect();return Math.abs(a.x+a.width/2-b.x-b.width/2)});
    assert.ok(ragCenter===null||ragCenter<=1,"Work - Home RAG centered");
    assert.equal(await page.locator(".fg-sm-vehicle-images img").count(),1);
    const tramArt=await artGeometry();
    await page.locator('.hh-smm-destination-art-v1 img[src$="office-becsi-corner-v3.webp"]').waitFor({state:"visible"});
    assert.equal(await page.locator(".hh-smm-destination-art-v1 img").getAttribute("alt"),"Bécsi Corner Irodaház");
    assert.equal(await page.locator(".hh-smm-destination-art-v1").getAttribute("title"),"Bécsi Corner Irodaház");
    const buildingName=page.locator('.fg-sm-origin-info .fg-sm-data>span[data-building-name="on"]');
    assert.equal(await buildingName.textContent(),"Bécsi Corner");
    assert.ok((await buildingName.getAttribute("title")).includes("Bécsi Corner Irodaház"),"full office name preserved in tooltip");
    const centerArt=await page.locator(".fg-sm-control").evaluate(e=>({overlay:getComputedStyle(e,"::after").display,texture:getComputedStyle(e,"::before").backgroundImage}));
    assert.equal(centerArt.overlay,"none","return route must not paint the legacy tram icon over the approved metallic center");
    assert.match(centerArt.texture,/fg-approved-reference-texture-v1\.webp/,"approved raster center remains visible");
    const officeCaptionFont=await buildingName.evaluate(e=>{const c=getComputedStyle(e);return {size:c.fontSize,weight:c.fontWeight,family:c.fontFamily}});
    assert.deepEqual(officeCaptionFont,homeCaptionFont,"Office and home caption typography identical at "+width);
    console.log("ORIGIN-CAPTION-FONT-PASS",width,JSON.stringify(officeCaptionFont));
    assert.ok(await buildingName.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1),"Complete office caption fits "+width);

    const officeArt=await buildingGeometry();
    const order=await page.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect();return {origin:q(".fg-sm-destination").x,vehicle:q(".fg-sm-vehicle").x,pill:q(".fg-sm-pill").x,slot:q(".fg-sm-action-slot").x}});
    assert.ok(order.origin<order.vehicle&&order.slot<order.pill,"office left, tram right, original buttons swapped as shown");

    assert.ok(Math.abs(tramArt.visibleH-artHeight*.98)<=1.5&&Math.abs(tramArt.centerY-(tramArt.frameH/2))<=1.5,"tram fits in enlarged frame");
    assert.ok(Math.abs(officeArt.visibleH-artHeight*.98)<=1.5&&Math.abs(officeArt.centerY-tramArt.centerY)<=1,"office artwork aligned in enlarged frame "+JSON.stringify(officeArt));
    assert.equal(await page.locator(".fg-sm-note").textContent(),"","long note not copied into compact footer");
    assert.equal(await page.locator(".hh-smm-note-v1").isVisible(),false);
    assert.equal(await page.locator(".hh-smm-transfer-v2").isVisible(),false);
    console.log("OFFICE-ART-FRAME-PLUS10-PASS",width,line,JSON.stringify(officeArt));
    for(const k of ["frameW","frameH","centerX","centerY","visibleH","captionY"])assert.ok(Math.abs(busArt[k]-tramArt[k])<=1,"bus and tram same "+k+": "+JSON.stringify({busArt,tramArt}));
    assert.equal(tramArt.fit,"contain");
    console.log("VEHICLE-ALIGN-PASS",width,floor||"illustration",JSON.stringify({busArt,tramArt}));
    assert.equal(await page.locator(".fg-sm-vehicle .fg-sm-data").isVisible(),false);
    await page.locator("#guardianDevicePackLogoV1054").screenshot({path:path.join(folder,"compact-"+width+"-kolosy-"+(floor||"illustration")+".png")});
   }
   if(portraitTablet){
    const gap=await page.evaluate(()=>{
     const hero=document.querySelector(".guardian-hero"),grid=document.getElementById("guardianTrioV845");
     const native=document.createElement("button");native.id="guardianProfileSwitch";native.className="guardian-standard-profile";native.style.visibility="hidden";native.textContent="Profile";hero.append(native);
     const dock=document.createElement("div");dock.id="sh9UnifiedGlassDockV34";hero.append(dock);
     const out={nativeDisplay:getComputedStyle(native).display,gap:dock.getBoundingClientRect().top-grid.getBoundingClientRect().bottom};
     dock.remove();out.restored=getComputedStyle(native).display!=="none";native.remove();return out;
    });
    assert.equal(gap.nativeDisplay,"none","redundant profile box removed with Quick Launch present");
    assert.ok(gap.gap>=0&&gap.gap<=7,"portrait tablet gap <= 7px: "+JSON.stringify(gap));
    assert.ok(gap.restored,"native profile control remains available without dock");
   }
   assert.deepEqual(errors,[]);
   console.log("COMPACT-PRODUCTION-CSS-PASS",width,height);
  }finally{await context.close()}
 }
}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const base="http://127.0.0.1:"+server.address().port+"/berlet-app/";
 let browser;try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:["--no-sandbox"]});
  for(const device of ["desktop","mobile"])await check(browser,base,device);
  for(const device of ["desktop","mobile"])for(const profile of ["m","z"])await checkFamily(browser,base,device,profile);
  for(const device of ["desktop","mobile"])for(const profile of ["m","z"])await checkFamilyII(browser,base,device,profile);
  for(const [device,profile] of [["desktop","z"],["mobile","m"]])await checkStudio(browser,base,device,profile);
  await checkCompact(browser,base);
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
