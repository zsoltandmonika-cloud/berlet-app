import {loadStudioSources,verifyStudioSchema,studioDay} from "./schema-service-v1.mjs";
import {PARTY_DAY,PARTY_PRESETS,partySchema,heroFor} from "./studio-premium-v2.mjs?v=2-strike";
import {readHeroPack,saveHeroPack} from "./studio-private-heroes-v1.mjs";
import {loadCentralHeroes} from "./studio-central-heroes-v1.mjs?v=3-strike";
import {makeRouteSelection} from "./studio-route-select-v1.mjs";
import {activateGuardianRoute,selectableLegacy} from "./studio-guardian-select-v1.mjs";
import {readImportDraft,clearImportDraft} from "./schema-import-v1.mjs";
import {readLibrary,visibleSchemas,removeSchema} from "./schema-library-v1.mjs";
import {stopSuggestions,legKey,makeEditorChoices,chooseLegs,prepareStudioPair,makeReverseChoices,verifyAndSave} from "./schema-editor-controller-v1.mjs";
const $=id=>document.getElementById(id);
function currentProfile(){try{return localStorage.getItem("hh-profile")==="z"?"zsolt":"monika"}catch(_){return null}}
const requested=new URLSearchParams(location.search).get("profile"),profile=requested==="z"?"zsolt":requested==="m"?"monika":currentProfile();
const initialStored=currentProfile(),isCurrent=()=>currentProfile()===initialStored&&profile!==null;
document.documentElement.dataset.profile=profile==="zsolt"?"z":"m";
function studioTheme(){try{const p=new URLSearchParams(location.search),value=p.get("shoFamilyTheme")||p.get("shoTheme")||localStorage.getItem("sho-family-guard-theme-v1")||localStorage.getItem("sho-quiet-luxury-theme-v1");document.documentElement.dataset.studioTheme=value==="original"?"original":"premium"}catch(_){document.documentElement.dataset.studioTheme="premium"}}
studioTheme();window.addEventListener("storage",e=>{if(["sho-family-guard-theme-v1","sho-quiet-luxury-theme-v1"].includes(e.key))studioTheme()});window.addEventListener("pageshow",studioTheme);
$("profile").textContent=profile==="zsolt"?"Zsolt":"Mónika";
const returnId=new URLSearchParams(location.search).get("returnId"),profileCode=profile==="zsolt"?"z":"m";
const direct=new URLSearchParams(location.search).get("from")==="guardian";
const guardianUrl=new URL("../",location.href);guardianUrl.searchParams.set("shoFamilyTheme",document.documentElement.dataset.studioTheme==="original"?"original":"quietLuxury");
if(direct)document.documentElement.dataset.directSelection="true";
function returnToGuardian(){try{const from=new URL(document.referrer);if(from.origin===guardianUrl.origin&&(from.pathname===guardianUrl.pathname||from.pathname===guardianUrl.pathname+"index.html")&&history.length>1){history.back();return}}catch(_){}location.replace(guardianUrl.href)}
const backUrl=new URL("../smart-260-connect/",location.href);
backUrl.searchParams.set("profile",profileCode);
if(returnId&&/^[\w-]{1,90}$/.test(returnId)){backUrl.searchParams.set("id",returnId);backUrl.searchParams.set("pinned","1")}
$("back").href=backUrl.href;
backUrl.searchParams.delete("pinned");$("legacyEdit").href=backUrl.href;
$("legacyLibrary").href=backUrl.href;$("dockBack").href=$("back").href;
if(direct){for(const a of [$("back"),$("dockBack")]){a.href=guardianUrl.href;a.addEventListener("click",e=>{e.preventDefault();returnToGuardian()})}}
let privatePack=null,centralPack=null,selectedRouteId=returnId;
function chosenPack(){return centralPack||privatePack}
function syncPrivateHero(){const image=$("privateHero"),hero=$("routeHero"),src=chosenPack()?.images?.[hero.dataset.route];hero.dataset.private=String(!!src);image.hidden=!src;if(src){image.alt=$("heroTitle").textContent;image.src=src}else image.removeAttribute("src")}
function showHero(id,title=""){selectedRouteId=id;const h=heroFor(id,title);$("routeHero").dataset.route=h.key;$("heroTitle").textContent=h.title;$("heroDetail").textContent=h.detail;$("heroSymbol").textContent=h.symbol;for(const [el,src] of [[$("heroFrom"),h.from],[$("heroTo"),h.to]]){el.hidden=!src;if(src)el.src=src;else el.removeAttribute("src")}syncPrivateHero();refreshCarousel()}
const routeCards=profile==="monika"?[["monika-home-to-office","Otthon → Iroda"],["monika-260","Iroda → Otthon"],...PARTY_PRESETS.map(p=>[p.id,p.title.split(" · ")[0]])]:[["zsolt-home-to-morgan-stanley","Otthon → Iroda"],["zsolt-morgan-stanley-to-home","Iroda → Otthon"]];
// The existing verified-direction family II pair uses the approved family artwork.
const familyPrefix=profile==="monika"?"family":"zsolt";
routeCards.splice(2,0,
 [familyPrefix+"-home-to-david-anna-ii","Dávidékhoz #1 · 260 → 1 → 2B"],
 [familyPrefix+"-home-to-david-anna","Dávidékhoz #2 · 260 → 17/19 → 4/6"],
 [familyPrefix+"-david-anna-to-home-ii","Dávidéktól #1 · 2B → 1 → 260"],
 [familyPrefix+"-david-anna-to-home","Dávidéktól #2 · 4/6 → 17/19 → 260"]);
function refreshCarousel(){for(const b of $("heroTabs").children){const h=heroFor(b.dataset.id,b.dataset.title),src=chosenPack()?.images?.[h.key]||h.from||h.to,img=b.querySelector("img");img.hidden=!src;if(src)img.src=src;else img.removeAttribute("src");b.setAttribute("aria-pressed",String(b.dataset.id===selectedRouteId))}}
async function selectRoute(id,title){
 if(state.busy||!isCurrent())return;
 state.busy=true;const report=$("routeSelectStatus");report.textContent="Útvonal betöltése…";showHero(id,title);
 for(const b of $("heroTabs").children)b.disabled=true;
 try{
  const preset=PARTY_PRESETS.find(p=>p.id===id),before=readLibrary(localStorage);
  if(preset){
   if(profile!=="monika")throw Error("Ez Mónika útvonala.");
   if(!before.schemas.some(s=>s.id===id)){
    const sources=state.sources||await loadStudioSources(),schema=partySchema(sources.index,preset,profile);
    if(studioDay()<=PARTY_DAY){const proof=await verifyStudioSchema(schema,sources,{day:PARTY_DAY});if(!proof.available)throw Error("A december 11-i járat nem igazolt.");}
    await verifyAndSave({storage:localStorage,sources,profile,schemas:[schema],stillCurrent:()=>isCurrent()&&readLibrary(localStorage).revision===before.revision});
   }
  }
  if(!isCurrent())throw Error("A profil megváltozott.");
  if(direct){await activateGuardianRoute(localStorage,sessionStorage,profile,id,{stillCurrent:isCurrent});returnToGuardian();return}
  const u=new URL("../smart-260-connect/",location.href);u.searchParams.set("profile",profileCode);u.searchParams.set("id",id);u.searchParams.set("pinned","1");
  u.searchParams.set("studioSelect",makeRouteSelection(sessionStorage,profile,id));
  location.assign(u.href);
 }catch(e){report.textContent="Nem sikerült betölteni: "+e.message;state.busy=false;for(const b of $("heroTabs").children)b.disabled=false}
}
if(direct){try{const legacy=selectableLegacy(localStorage,profile),entries=visibleSchemas(readLibrary(localStorage),profile),valid=new Set([...legacy,...entries].map(s=>s.id));if(profile==="monika")for(const p of PARTY_PRESETS)valid.add(p.id);for(let i=routeCards.length-1;i>=0;i--)if(!valid.has(routeCards[i][0]))routeCards.splice(i,1);const seen=new Set(routeCards.map(x=>x[0]));for(const s of [...legacy,...entries])if(!seen.has(s.id)){routeCards.push([s.id,s.title.replace(/^(Mónika|Zsolt)\s*·\s*/,"")]);seen.add(s.id)}}catch(e){$("routeSelectStatus").textContent=e.message}}
for(const [id,title] of routeCards){const b=document.createElement("button");b.type="button";b.dataset.id=id;b.dataset.title=title;b.setAttribute("aria-label",title);const img=document.createElement("img");img.alt="";img.hidden=true;const label=document.createElement("span");label.textContent=title;b.append(img,label);b.addEventListener("click",()=>selectRoute(id,title));$("heroTabs").append(b)}
showHero(returnId||routeCards[0][0]);
loadCentralHeroes().then(p=>{if(p){centralPack=p;syncPrivateHero();refreshCarousel();$("centralHeroStatus").textContent="✓ Központi HD képcsomag aktív."}else $("centralHeroStatus").textContent="Központi HD képek: családi bejelentkezés szükséges."}).catch(()=>{$("centralHeroStatus").textContent="Központi HD képek átmenetileg nem elérhetők."});
readHeroPack().then(p=>{privatePack=p;syncPrivateHero();refreshCarousel();if(p)$("heroPackStatus").textContent="✓ HD csomag betöltve ezen az eszközön."}).catch(()=>{});
$("heroPackFile").addEventListener("change",async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>4000000)throw Error("Túl nagy csomag.");privatePack=await saveHeroPack(JSON.parse(await file.text()));syncPrivateHero();refreshCarousel();$("heroPackStatus").textContent="✓ Mind a hat privát HD hero kép betöltve."}catch(err){$("heroPackStatus").textContent="A képcsomag nem változott: "+err.message}finally{e.target.value=""}});
const state={sources:null,waypoints:["",""],draft:null,groups:[],backGroups:[],selections:[],backSelections:[],schemas:null,revision:0,busy:false,editing:null};
function status(message,error=false){$("status").textContent=message;$("status").dataset.error=String(error)}
function el(tag,text,parent){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n}
function button(text,parent,fn){const b=el("button",text,parent);b.type="button";b.className="secondary";b.addEventListener("click",fn);return b}
function invalidate(all=false){
 state.revision++;state.schemas=null;$("save").disabled=true;$("preview").replaceChildren();
 state.backGroups=[];state.backSelections=[];$("reverseChoices").replaceChildren();
 if(all){state.groups=[];state.selections=[];$("choices").replaceChildren();$("review").disabled=true;}
}
function drawWaypoints(){
 const host=$("waypoints");host.replaceChildren();
 state.waypoints.forEach((v,i)=>{
  const row=el("div",null,host);row.className="waypoint";el("span",String(i+1),row);
  const input=el("input",null,row);input.type="text";input.required=true;input.maxLength=120;input.value=v;input.setAttribute("list","stops");input.setAttribute("aria-label",(i+1)+". BKK-megálló");
  input.addEventListener("input",()=>{state.waypoints[i]=input.value;state.draft=null;invalidate(true);suggest(input.value)});
  input.addEventListener("focus",()=>suggest(input.value));
  if(i>0)button("↑",row,()=>{[state.waypoints[i-1],state.waypoints[i]]=[state.waypoints[i],state.waypoints[i-1]];state.draft=null;invalidate(true);drawWaypoints()}).setAttribute("aria-label","Megálló feljebb");
  if(state.waypoints.length>2)button("×",row,()=>{state.waypoints.splice(i,1);state.draft=null;invalidate(true);drawWaypoints()}).setAttribute("aria-label","Megálló eltávolítása");
 });
}
function suggest(q){if(!state.sources)return;const list=$("stops");list.replaceChildren();for(const name of stopSuggestions(state.sources.index,q)){const o=el("option",null,list);o.value=name}}
function drawGroups(groups,selections,host,reverse=false){
 host.replaceChildren();
 groups.forEach((g,i)=>{
  const block=el("div",null,host);block.className="leg";el("strong",(i+1)+". "+g.from+" → "+g.to,block);
  if(!g.choices.length){el("small","Nincs igazolt közvetlen járat. Adj meg további átszállási megállót.",block);return}
  if(g.choices.length===1){const l=g.choices[0];selections[i]=legKey(l);const b=el("span",l.line,block);b.className="mode";b.dataset.mode=l.mode;el("small",l.headsign+" · "+l.from.id+" → "+l.to.id,block);return}
  const select=el("select",null,block);select.setAttribute("aria-label",(reverse?"Visszaút":"Odaút")+" "+(i+1)+". járat");
  const placeholder=el("option","Válassz járatot és irányt…",select);placeholder.value="";
  for(const l of g.choices){const o=el("option",l.line+" · "+l.mode+" · "+l.headsign+" · "+l.from.id+" → "+l.to.id,select);o.value=legKey(l)}
  select.value=selections[i]||"";
  select.addEventListener("change",()=>{selections[i]=select.value;state.revision++;state.schemas=null;$("save").disabled=true;$("preview").replaceChildren();if(!reverse){state.backGroups=[];state.backSelections=[];$("reverseChoices").replaceChildren()}});
 });
}
function resolve(){
 try{
  if(!state.sources)throw Error("A hiteles BKK-forrás nem érhető el.");
  invalidate(true);
  state.groups=makeEditorChoices(state.sources.index,{waypoints:state.waypoints,draft:state.draft});
  state.selections=state.groups.map(g=>g.choices.length===1?legKey(g.choices[0]):"");
  drawGroups(state.groups,state.selections,$("choices"));
  $("review").disabled=state.groups.some(g=>!g.choices.length);
  status($("review").disabled?"Pontosítsd a megállókat.":"Járatjavaslatok elkészültek. Ellenőrizd a kiválasztott irányokat.");
 }catch(e){status(e.message,true)}
}
function id(){return "studio-"+crypto.randomUUID()}
function review(){
 try{
  if(!$("editor").reportValidity())return;
  const legs=chooseLegs(state.groups,state.selections),index=state.sources.index;
  const meta={id:state.editing?.id||id(),reverseId:state.editing?.reverseId||id(),title:$("name").value,origin:$("origin").value,destination:$("destination").value,owner:profile,shared:$("share").checked,legs};
  // Keep the draft IDs stable between reverse-direction reviews.
  if(!state.editing)state.editing={id:meta.id,reverseId:meta.reverseId};
  if(state.editing?.existingPair&&!$("reverse").checked)throw Error("A mentett útvonalpár mindkét irányát tartsd meg; külön törölheted a párt.");
  if($("reverse").checked){
   if(!state.backGroups.length){
    const [forward]=prepareStudioPair(index,meta);
    state.backGroups=makeReverseChoices(index,forward);
    state.backSelections=state.backGroups.map(g=>g.choices.length===1?legKey(g.choices[0]):"");
    drawGroups(state.backGroups,state.backSelections,$("reverseChoices"),true);
   }
   meta.reverseLegs=chooseLegs(state.backGroups,state.backSelections);
  }
  state.schemas=prepareStudioPair(index,meta);
  const preview=$("preview");preview.replaceChildren();
  for(const s of state.schemas){
   const b=el("div",null,preview);b.className="leg";el("strong",s.title,b);
   for(const l of s.legs){const badge=el("span",l.line,b);badge.className="mode";badge.dataset.mode=l.mode}
   for(const t of s.transitions)el("small","Átszállás · kb. "+t.approxMeters+" m légvonalban",b);
  }
  $("save").disabled=false;status("Szerkezeti ellenőrzés kész. Mentéskor minden szakasz menetrendjét ellenőrizzük.");
 }catch(e){status(e.message==="studio_selection_required"?"Válaszd ki minden szakasz pontos járatát és irányát, majd ellenőrizd újra.":e.message,true)}
}
function reset(){
 showHero(returnId);
 state.waypoints=["",""];state.draft=null;state.editing=null;$("editor").reset();$("importNote").hidden=true;$("cancel").hidden=true;invalidate(true);drawWaypoints();
}
function edit(schema){
 showHero(schema.id,schema.title);
 state.editing={id:schema.id,reverseId:schema.reverseId,existingPair:!!schema.reverseId};
 state.draft={legs:schema.legs.map(l=>({mode:l.mode,line:l.line,from:l.from.name,to:l.to.name,headsign:l.headsign}))};
 state.waypoints=[schema.legs[0].from.name,...schema.legs.map(l=>l.to.name)];
 $("name").value=schema.title;$("origin").value=schema.origin;$("destination").value=schema.destination;
 $("share").checked=schema.shared;$("reverse").checked=!!schema.reverseId;
 // Editing an existing paired route without its reverse would violate the
 // reciprocal library invariant. Retain the pair until explicitly removed.
 $("cancel").hidden=false;drawWaypoints();resolve();
 state.selections=state.groups.map((g,i)=>g.choices.some(l=>legKey(l)===legKey(schema.legs[i]))?legKey(schema.legs[i]):state.selections[i]);
 drawGroups(state.groups,state.selections,$("choices"));
 $("editor").scrollIntoView({block:"start"});status("Mentett séma szerkesztése. Az éles útvonal nem változik.");
}
function library(){
 const host=$("library");host.replaceChildren();
 try{
  const entries=visibleSchemas(readLibrary(localStorage),profile);
  if(!entries.length){el("p","Még nincs Studio-séma.",host);return}
  for(const s of entries){
   const item=el("article",null,host);item.className="entry";const heading=el("strong",s.title,item);const artwork=button("Megnyitás",item,()=>selectRoute(s.id,s.title));artwork.className="secondary";
   el("small"," · "+(s.shared?"Megosztott":"Saját")+" · "+s.legs.length+" járműszakasz",item);
   const lines=el("div",null,item);for(const l of s.legs){const b=el("span",l.line,lines);b.className="mode";b.dataset.mode=l.mode}
   if(s.owner===profile){const actions=el("div",null,item);actions.className="entry-actions";
    button("Szerkesztés",actions,()=>{if(!state.busy)edit(s)});
    button("Törlés",actions,()=>{if(!state.busy&&isCurrent()&&confirm("Törlöd ezt a Studio-sémát? "+s.title)){try{removeSchema(localStorage,profile,s.id);library();status("Séma törölve.")}catch(e){status(e.message,true)}}});
   }
  }
 }catch(e){status(e.message,true)}
}
$("add").onclick=()=>{state.waypoints.push("");state.draft=null;invalidate(true);drawWaypoints()};
$("resolve").onclick=resolve;$("review").onclick=review;$("cancel").onclick=reset;
for(const name of ["name","origin","destination"])$(name).addEventListener("input",()=>invalidate(false));
for(const name of ["reverse","share"])$(name).addEventListener("change",()=>invalidate(false));
$("editor").addEventListener("submit",async e=>{
 e.preventDefault();if(!state.schemas||state.busy||!isCurrent())return;
 const revision=state.revision,schemas=state.schemas;state.busy=true;$("save").disabled=true;status("Hivatalos BKK-menetrend ellenőrzése…");
 try{
  await verifyAndSave({storage:localStorage,sources:state.sources,profile,schemas,stillCurrent:()=>isCurrent()&&revision===state.revision});
  if(state.draft)try{clearImportDraft(sessionStorage,profile)}catch(_){}
  reset();library();status("✓ Mentve a Studio sématárba. Az éles Smart Match nem változott.");
 }catch(e){status("A mentés nem történt meg: "+e.message,true)}
 finally{state.busy=false;$("save").disabled=!state.schemas}
});
drawWaypoints();library();
// Management is separate from route activation; scrolling the strip never pins a route.
const panel=document.querySelector(".editor-panel"),lib=$("librarySection"),tabs=$("heroTabs");
const dlg=document.createElement("dialog");dlg.id="studioManagementDialog";dlg.setAttribute("aria-label","Schema Management");
const top=el("div",null,dlg);top.className="management-head";el("strong","SCHEMA MANAGEMENT",top);const exit=button("×",top,()=>dlg.close());exit.setAttribute("aria-label","Bezárás");
document.body.append(dlg);dlg.append(panel,lib);
function openManagement(){if(!dlg.open)dlg.showModal()}
function visibleCard(){const left=tabs.getBoundingClientRect().left;return [...tabs.children].sort((a,b)=>Math.abs(a.getBoundingClientRect().left-left)-Math.abs(b.getBoundingClientRect().left-left))[0]}
$("newSchema").onclick=()=>{if(state.busy)return;reset();openManagement();panel.scrollIntoView({block:"start"})};
$("editSchema").onclick=()=>{if(state.busy||!isCurrent())return;const card=visibleCard(),id=card?.dataset.id;try{
 const schema=visibleSchemas(readLibrary(localStorage),profile).find(s=>s.id===id);
 if(schema&&schema.owner===profile){openManagement();edit(schema);return}
 // Legacy templates retain their native editor and storage contract.
 if(selectableLegacy(localStorage,profile).some(s=>s.id===id)){const u=new URL("../smart-260-connect/",location.href);u.searchParams.set("profile",profileCode);u.searchParams.set("id",id);location.assign(u.href);return}
 openManagement();lib.scrollIntoView({block:"start"});status("A kiválasztott séma nem saját Studio-séma. A sématárban a szerkeszthető útvonalak érhetők el.");
 }catch(e){openManagement();status(e.message,true)}};
if(new URLSearchParams(location.search).get("import")==="1")openManagement();

function showPartyPresets(){
 if(profile!=="monika")return;
 $("partyPanel").hidden=true;
 for(const p of PARTY_PRESETS)button(p.title+" · "+p.segments.map(s=>s.line).join(" + "),$("partyPresets"),()=>selectRoute(p.id,p.title));
 $("saveParty").onclick=async()=>{
  if(!state.sources||state.busy||!isCurrent())return;
  const report=$("partyStatus");state.busy=true;$("saveParty").disabled=true;
  try{
   const before=readLibrary(localStorage),missing=PARTY_PRESETS.filter(p=>!before.schemas.some(s=>s.id===p.id));
   if(!missing.length){report.textContent="Mindkét party séma már elérhető. Nem történt felülírás.";return}
   const schemas=missing.map(p=>partySchema(state.sources.index,p,profile));
   report.textContent="BKK-menetrend ellenőrzése…";
   const revision=state.revision;
   if(studioDay()<=PARTY_DAY)for(const schema of schemas){const proof=await verifyStudioSchema(schema,state.sources,{day:PARTY_DAY});if(!proof.available)throw Error("A december 11-i járat nem igazolt.");}
   await verifyAndSave({storage:localStorage,sources:state.sources,profile,schemas,stillCurrent:()=>isCurrent()&&revision===state.revision&&readLibrary(localStorage).revision===before.revision});
   library();report.textContent="✓ Party-sémák mentve. A meglévő útvonalak és aktív kitűzések változatlanok.";
  }catch(e){report.textContent="Nem történt mentés: "+e.message}
  finally{state.busy=false;$("saveParty").disabled=false}
 };
}
showPartyPresets();
try{
 state.sources=await loadStudioSources();status("✓ BKK-forrás ellenőrizve. Add meg a megállókat.");
 if(new URLSearchParams(location.search).get("import")==="1"){
  const draft=readImportDraft(sessionStorage,profile);
  if(!draft)throw Error("Nincs érvényes Smart Trip import.");
  state.draft=draft;showHero(null,draft.title);state.waypoints=[draft.legs[0].from,...draft.legs.map(l=>l.to)];
  $("name").value=draft.title;$("origin").value=draft.origin;$("destination").value=draft.destination;
  $("importNote").hidden=false;$("importNote").textContent="Smart Trip import · korábbi időpontok nélkül. Ellenőrizd a megállókat és irányokat.";
  $("cancel").hidden=false;drawWaypoints();resolve();
 }
}catch(e){status("BKK-forrás/import: "+e.message,true)}
