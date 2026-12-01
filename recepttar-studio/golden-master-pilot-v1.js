/* Universal Golden Master presentation. Original recipe records and assets remain authoritative. */
(function(){
 "use strict";
 const by=id=>document.getElementById(id);
 const view=by("recipeView"),card=by("goldenMasterV1"),back=by("goldenMasterReturnV1");
 if(!view||!card||!back)return;
 const pilotId="lena-csabai-kolbaszos-burgonyaleves-dupla-2026";
 const cls="golden-master-overview-v1";
 let selected=null,active=false;
 const artCache=new Map(),artPending=new Map(),artJobs=new Map(),latestArtKey=new Map();
 const observer=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){observer.unobserve(entry.target);const job=artJobs.get(entry.target);artJobs.delete(entry.target);job?.()}}},{rootMargin:"150px"}):null;
 function beginBrowse(){observer?.disconnect();artJobs.clear()}
 const clean=()=>{latestArtKey.clear();for(const [id,url] of artCache){URL.revokeObjectURL(url);artCache.delete(id)}};
 window.addEventListener("pagehide",e=>{if(!e.persisted)clean()});
 const metrics=[["kcal","Energia","kcal"],["protein_g","Fehérje","g"],["carbs_g","Szénhidrát","g"],["fat_g","Zsír","g"],["fiber_g","Rost","g"]];
 const importMode=()=>new URLSearchParams(location.search).get("hhNutritionImport")==="1";
 function text(id,value){by(id).textContent=value==null||value===""?"–":String(value)}
 function list(id,items){
  const node=by(id);node.replaceChildren();
  for(const item of Array.isArray(items)?items:[]){
   const li=document.createElement("li");li.textContent=String(item);node.append(li)
  }
  node.scrollTop=0;
 }
 function nutrition(id){
  if(selected!==id)return;
  const n=getNutrition(id),p=n?.perServing||{};
  const values=metrics.map(([key])=>bookNutriNumber(p[key]));
  let stale=false;
  if(n?.ingredientsSignature&&window.LENA_NUTRI_STANDARD_V1155?.signature){
   const sig=window.LENA_NUTRI_STANDARD_V1155.signature(id);stale=!!sig&&sig!==n.ingredientsSignature
  }
  text("gmNutriBasisV1",stale?"Korábbi becslés · frissítendő":values.some(v=>v!==null)?"Adagonként · becslés":"Adagonként · nincs adat");
  const grid=by("gmNutriGridV1");grid.replaceChildren();
  metrics.forEach(([,label,unit],i)=>{
   const cell=document.createElement("div");cell.className="gm-metric";
   const name=document.createElement("span");name.textContent=label;
   const val=document.createElement("strong"),v=values[i];
   val.textContent=v===null?"–":v.toLocaleString("hu-HU",{maximumFractionDigits:1})+" "+unit;
   cell.append(name,val);grid.append(cell);
  });
 }
 function metadata(r,d){
  const studio=r.studioData||{},notes=(d?.notes||[]).map(String);
  const note=notes.join(" · ");
  const servings=studio.servings||note.match(/\b\d+(?:\s*[–-]\s*\d+)?\s*(?:fő|adag|személy|tányér)(?=\s|[.,;·)]|$)/iu)?.[0];
  const time=studio.time||notes.find(v=>/^\s*(?:teljes idő\s*:?\s*|elkészítési idő\s*:?\s*)?\d+(?:\s*[–-]\s*\d+)?\s*(?:perc|óra)\s*$/iu.test(v));
  return {servings,time,difficulty:studio.difficulty||null};
 }
 function setArt(node,r,kind="detail"){
  if(!node||!r)return;
  if(node.dataset)delete node.dataset.gmArtKey;
  const target=node.parentElement;
  const fallback=()=>{
   node.onerror=null;
   if(r.mime==="application/pdf"){node.removeAttribute("src");node.hidden=true;target?.classList.add("gm-no-art");return}
   node.hidden=false;node.src=r.file;target?.classList.add("gm-original-art");target?.classList.remove("gm-no-art");
  };
  // The old pilot artwork is a default only, never an override of saved recipes.
  if(r.id===pilotId&&!r.localCustom&&!r.central){
   node.hidden=false;target?.classList.remove("gm-original-art","gm-no-art");
   node.onerror=()=>{node.onerror=null;node.src="assets/golden-master-csabai-hero-v1.svg"};
   node.src="assets/golden-master-csabai-photo-preview-v1.svg";return;
  }
  fallback();
  if(!r.localCustom&&!(r.central&&r.storage==="supabase"&&r.heroPath))return;
  const key=JSON.stringify([r.id,r.localCustom?"local":r.storage||"cloud",r.localCustom?r.file:(r.heroPath||r.file||""),r.updatedAt||(!r.localCustom?r.file:"")]);
  latestArtKey.set(r.id,key);
  const apply=url=>{
   if(!url||!node.isConnected||node.dataset.gmArtKey!==key||latestArtKey.get(r.id)!==key)return;
   node.hidden=false;node.onerror=fallback;node.src=url;target?.classList.remove("gm-original-art","gm-no-art");
  };
  node.dataset.gmArtKey=key;
  if(artCache.has(key)){apply(artCache.get(key));return}
  const load=()=>{
   if(!node.isConnected||node.dataset.gmArtKey!==key)return;
   if(!artPending.has(key)){
    const pending=(async()=>{
     try{
      const row=await dbGet(r.id).catch(()=>null);
      // A synced on-device hero is reusable only for this exact acknowledged cloud revision.
      let blob=(r.localCustom||row?.syncedUpdatedAt&&String(row.syncedUpdatedAt)===String(r.updatedAt))?row?.heroBlob:null;
      if(!blob&&r.central&&r.storage==="supabase"&&r.heroPath)blob=await HH_OWN_RECIPE_CLOUD_V1.download(r.heroPath);
      if(!blob||!/^image\/(jpeg|png|webp|svg\+xml)$/i.test(blob.type))return null;
      if(latestArtKey.get(r.id)!==key)return null;
      const url=URL.createObjectURL(blob);artCache.set(key,url);
      // Bound the in-memory artwork cache to current revisions, without touching saved recipes.
      for(const [oldKey,oldUrl] of artCache){if(oldKey!==key&&JSON.parse(oldKey)[0]===r.id){URL.revokeObjectURL(oldUrl);artCache.delete(oldKey)}}
      return url
     }catch(_){return null}
    })().finally(()=>artPending.delete(key));
    artPending.set(key,pending);
   }
   artPending.get(key).then(apply);
  };
  if(kind==="browse"&&observer){artJobs.set(node,load);observer.observe(node);return}
  load();
 }
 function decorateCard(a,r,media,body){
  a.classList.add("gm-browse-card");
  const img=media.querySelector("img");
  if(img)setArt(img,r,"browse");
  else media.classList.add("gm-no-art");
  const d=getReadable(r.id),m=metadata(r,d),row=document.createElement("div");
  row.className="gm-browse-meta";
  for(const [symbol,value] of [["♟",m.servings],["◷",m.time],["♧",m.difficulty]]){
   const el=document.createElement("span");el.textContent=symbol+" "+(value||"–");row.append(el)
  }
  const nutri=body.querySelector(".book-nutri");
  body.insertBefore(row,nutri);
  const preview=document.createElement("div");preview.className="gm-browse-preview";
  const makePanel=(label,items,ordered)=>{
   const panel=document.createElement("section");panel.className="gm-browse-panel";
   const h=document.createElement("h3");h.textContent=label;panel.append(h);
   const ul=document.createElement(ordered?"ol":"ul");
   const values=Array.isArray(items)?items:[];
   for(const value of values.slice(0,3)){const li=document.createElement("li");li.textContent=String(value);ul.append(li)}
   if(!values.length){const li=document.createElement("li");li.textContent="Az eredeti kártyán";ul.append(li)}
   panel.append(ul);
   const note=document.createElement("small");note.textContent=values.length?values.length+" · Teljes lista megnyitása":"Eredeti recept megnyitása";panel.append(note);
   return panel
  };
  preview.append(makePanel("◇ Hozzávalók",d?.ingredients,false),makePanel("♨ Elkészítés",d?.steps,true));
  preview.onclick=()=>openRecipe(r.id,true);body.insertBefore(preview,nutri);
 }
 function leaveOverview(){
  active=false;view.classList.remove(cls);card.hidden=true;back.hidden=!selected;
 }
 function reset(){selected=null;const hero=by("gmHeroV1");if(hero.dataset)delete hero.dataset.gmArtKey;leaveOverview()}
 function show(id){
  reset();
  if(importMode())return false;
  const r=getRecipe(id),d=getReadable(id);
  if(!r||r.deleted)return false;
  selected=id;
  const m=metadata(r,d),has=!!(d?.ingredients?.length&&d?.steps?.length&&["verified","review"].includes(d.status));
  text("gmTitleV1",r.title);by("gmTitleV1").title=r.title;text("gmServingsV1",m.servings);text("gmTimeV1",m.time);text("gmDifficultyV1",m.difficulty);
  const hero=by("gmHeroV1");hero.alt=r.title;setArt(hero,r);
  list("gmIngredientsV1",has?d.ingredients:["A teljes eredeti kártya elérhető. A strukturált recept még feldolgozásra vár."]);
  list("gmStepsV1",has?d.steps:["Elkészítés az eredeti kártyán."]);
  by("gmFullV1").disabled=!has;by("gmIngredientsFullV1").disabled=!has;by("gmStepsFullV1").disabled=!has;
  nutrition(id);
  back.hidden=true;card.hidden=false;view.classList.add(cls);active=true;
  window.scrollTo({top:0,left:0,behavior:"instant"});
  return true;
 }
 function full(mode,anchor){
  leaveOverview();setMode(mode);
  requestAnimationFrame(()=>{
   if(!selected||active||view.hidden)return;
   if(anchor)by(anchor)?.scrollIntoView({block:"start",behavior:"instant"});
   else window.scrollTo({top:0,left:0,behavior:"instant"});
  });
 }
 by("gmBackV1").onclick=()=>by("backBtn").click();
 by("gmFullV1").onclick=()=>full("readable");
 by("gmOriginalV1").onclick=()=>full("original");
 by("gmIngredientsFullV1").onclick=()=>full("readable","ingredientsList");
 by("gmStepsFullV1").onclick=()=>full("readable","stepsList");
 back.onclick=()=>{if(selected)show(selected)};
 document.addEventListener("lena:book-home",reset);
 window.LENA_GOLDEN_MASTER_PILOT_V1=Object.freeze({show,reset,leaveOverview,nutrition,decorateCard,beginBrowse});
 if(typeof currentId!=="undefined"&&currentId)show(currentId);
 else if(typeof renderHome==="function"&&document.getElementById("grid")?.children?.length)renderHome();
})();
