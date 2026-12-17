const baseRecipes=window.LENA_RECIPES||[],baseCategories=window.LENA_CATEGORIES||[],baseReadable=window.LENA_READABLE||{};
const $=s=>document.querySelector(s);
const GH_OWNER="zsoltandmonika-cloud",GH_REPO="berlet-app",GH_BRANCH="feature/recipe-studio-v1",CLOUD_KEY_PREFIX="lena:recipe:",RECIPE_META_KEY_PREFIX="lena:recipe-meta:",CATEGORY_CONFIG_KEY="lena:category-config:v1",TASTE_KEY_PREFIX="lena:taste:",NUTRI_KEY_PREFIX="lena:nutri:",CLOUD_DIR="lena-recepttar",DB_NAME="lena-recepttar-studio-preview",DB_STORE="recipes";
baseRecipes.forEach(r=>{if(r.file&&r.file.startsWith("recipes/"))r.file="../recepttar/"+r.file});
let activeCategory="Mind",favoritesOnly=false,currentId=null,customRecipes=[],sharedRecipes=[],sharedReadable={},tasteFeedback={},nutritionCache={},categoryConfig={added:[],hidden:[]},feedbackRating=0,selectedNewBlob=null,selectedNewPreviewUrl=null;
function migrateCanonicalBaseState(){
  const flag="lena27:canonicalBaseMigration";
  if(localStorage.getItem(flag)==="1")return;
  const ids=new Set(baseRecipes.map(r=>r.id));
  const remove=[];
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(k&&k.startsWith("lena22:meta:")){
      const id=k.slice("lena22:meta:".length);
      if(ids.has(id))remove.push(k);
    }
  }
  remove.forEach(k=>localStorage.removeItem(k));
  localStorage.setItem(flag,"1");
}


function keyFav(id){return"lena21:fav:"+id}function keyText(id){return"lena21:text:"+id}function keyMeta(id){return"lena22:meta:"+id}
function keyReadable(id){return"lena25:readable:"+id}
function getReadable(id){
 let local=null;try{local=JSON.parse(localStorage.getItem(keyReadable(id))||"null")}catch(e){}
 const cloud=sharedReadable[id];
 if(cloud&&(!local||String(cloud.updatedAt||"")>=String(local.updatedAt||"")))return cloud;
 return local||cloud||baseReadable[id]||{status:"unprocessed",ingredients:[],steps:[],notes:[]}
}
function setReadable(id,v){localStorage.setItem(keyReadable(id),JSON.stringify(v))}
function clearReadableLocal(id){localStorage.removeItem(keyReadable(id))}
function statusInfo(status){if(status==="verified")return["✅ Ellenőrzött","status-verified"];if(status==="review")return["⚠️ Ellenőrzésre vár","status-review"];return["○ Nincs feldolgozva","status-unprocessed"]}
function splitLines(v){return(v||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}

function isFav(id){return localStorage.getItem(keyFav(id))==="1"}function setFav(id,v){localStorage.setItem(keyFav(id),v?"1":"0")}
function getText(id){return localStorage.getItem(keyText(id))||""}function setText(id,t){t.trim()?localStorage.setItem(keyText(id),t.trim()):localStorage.removeItem(keyText(id))}
function getMeta(id){try{return JSON.parse(localStorage.getItem(keyMeta(id))||"{}")}catch(e){return{}}}function setMeta(id,m){localStorage.setItem(keyMeta(id),JSON.stringify(m))}
function effective(r){
 const m=getMeta(r.id),hasYoutube=Object.prototype.hasOwnProperty.call(m,"youtubeId");
 return Object.assign({},r,{title:m.title||r.title,category:m.category||r.category,deleted:!!(m.deleted||m.permanentlyDeleted),youtubeId:hasYoutube?m.youtubeId:(r.youtubeId||"")})
}
function youtubeVideoId(value){
 const raw=String(value||"").trim();if(!raw)return"";
 try{
  const u=new URL(raw),host=u.hostname.toLowerCase().replace(/^www\./,"");let id="";
  if(host==="youtu.be")id=u.pathname.split("/").filter(Boolean)[0]||"";
  else if(host==="youtube.com"||host==="m.youtube.com"||host==="music.youtube.com"){
   if(u.pathname==="/watch")id=u.searchParams.get("v")||"";
   else id=(u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)||[])[1]||""
  }
  return/^[A-Za-z0-9_-]{11}$/.test(id)?id:""
 }catch(e){return""}
}
function youtubeWatchUrl(id){return id?"https://www.youtube.com/watch?v="+encodeURIComponent(id):""}
function youtubeThumbnailUrl(id,quality="hqdefault"){return id?"https://i.ytimg.com/vi/"+encodeURIComponent(id)+"/"+quality+".jpg":""}
function youtubeEmbedUrl(id){return id?"https://www.youtube-nocookie.com/embed/"+encodeURIComponent(id)+"?rel=0&playsinline=1":""}
function feedbackKey(id){return"lena:taste:local:"+id}
function historyKey(){return"lena:taste:history"}
function localFeedback(id){try{return JSON.parse(localStorage.getItem(feedbackKey(id))||"null")}catch(e){return null}}
function getRecipeFeedback(id){return tasteFeedback[id]||localFeedback(id)||{rating:0,note:"",updatedAt:null}}
async function loadTasteFeedback(){
 const merged={};
 for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k||!k.startsWith('lena:taste:local:'))continue;
   try{const v=JSON.parse(localStorage.getItem(k));if(v&&v.id)merged[v.id]=v}catch(_){}
 }
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{
     const rows=await HH_OWN_RECIPE_CLOUD_V1.listValues(TASTE_KEY_PREFIX);
     for(const row of rows){const v=row?.value;if(v?.id&&(v.rating||v.note)){
       if(!merged[v.id]||String(v.updatedAt||'')>=String(merged[v.id]?.updatedAt||''))merged[v.id]=v;
     }}
   }catch(e){console.warn('HealthHub saját ízlésprofil lekérés sikertelen:',e)}
 }
 tasteFeedback=merged;return merged
}
function tasteContextText(){
 const items=Object.values(tasteFeedback).concat(Object.keys(tasteFeedback).length?[]:allRecipes().map(r=>localFeedback(r.id)).filter(Boolean));
 const seen=new Set(),lines=[];
 items.sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
 for(const f of items){
   if(!f||seen.has(f.id)||(!f.rating&&!f.note))continue;seen.add(f.id);
   const r=getRecipe(f.id),name=r?.title||f.title||"Recept";
   lines.push("- "+name+": "+(f.rating?f.rating+"/5 csillag":"nincs csillag")+(f.note?" · Megjegyzés: "+f.note:""));
   if(lines.length>=12)break
 }
 return lines.length?lines.join("\n"):"Még nincs elmentett saját értékelés."
}
function recentCookHistory(){
 try{const a=JSON.parse(localStorage.getItem(historyKey())||"[]");return Array.isArray(a)?a:[]}catch(e){return[]}
}
function recentCookHistoryText(){
 const a=recentCookHistory().slice(0,6);return a.length?a.map(x=>"- "+x.title+" ("+new Date(x.cookedAt).toLocaleDateString("hu-HU")+")").join("\n"):"Még nincs rögzített közelmúltbeli főzés."
}
function recordCookedRecipe(id){
 const r=getRecipe(id);if(!r)return;let a=recentCookHistory().filter(x=>x.id!==id);a.unshift({id,title:r.title,cookedAt:new Date().toISOString()});a=a.slice(0,12);localStorage.setItem(historyKey(),JSON.stringify(a))
}
async function saveCurrentFeedback(){
 if(!currentId)return;const r=getRecipe(currentId);if(!r)return;
 const note=$("#feedbackNote").value.trim(),v={id:currentId,title:r.title,rating:feedbackRating,note,updatedAt:new Date().toISOString()};
 localStorage.setItem(feedbackKey(currentId),JSON.stringify(v));tasteFeedback[currentId]=v;
 $("#feedbackSaveState").textContent="✓ mentve helyben";
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{await HH_OWN_RECIPE_CLOUD_V1.putValue(TASTE_KEY_PREFIX+currentId,v);$("#feedbackSaveState").textContent="☁ HealthHub mentve"}
   catch(e){console.warn("Ízlésprofil központi mentés várakozik",e)}
 }
 toast("⭐ Saját értékelés elmentve.")
}
function renderRecipeFeedback(id){
 const f=getRecipeFeedback(id);feedbackRating=Math.max(0,Math.min(5,Number(f.rating)||0));$("#feedbackNote").value=f.note||"";
 $("#feedbackStars").querySelectorAll("button").forEach(b=>{const n=Number(b.dataset.rating);b.textContent=n<=feedbackRating?"★":"☆";b.classList.toggle("active",n<=feedbackRating)});
 $("#feedbackSaveState").textContent=f.updatedAt?"elmentve":"nincs értékelve"
}
function setFeedbackRating(n){feedbackRating=n;$("#feedbackStars").querySelectorAll("button").forEach(b=>{const x=Number(b.dataset.rating);b.textContent=x<=n?"★":"☆";b.classList.toggle("active",x<=n)})}
function nutriLocalKey(id){return"lena:nutri:local:"+id}
function localNutrition(id){try{return JSON.parse(localStorage.getItem(nutriLocalKey(id))||"null")}catch(e){return null}}
function getNutrition(id){return nutritionCache[id]||localNutrition(id)||null}
function nutriNum(v,digits=0){
 const n=Number(String(v??"").replace(",",".").replace(/[^0-9.+-]/g,""));
 if(!Number.isFinite(n))return 0;
 const p=Math.pow(10,digits);return Math.round(n*p)/p
}
function normalizeNutrition(v,id,title){
 const p=v?.perServing||v?.per_serving||v||{};
 return{
  id,title,
  servings:String(v?.servings||"4 fő").trim()||"4 fő",
  perServing:{
   kcal:Math.max(0,nutriNum(p.kcal)),
   protein_g:Math.max(0,nutriNum(p.protein_g??p.protein,1)),
   carbs_g:Math.max(0,nutriNum(p.carbs_g??p.carbs,1)),
   fat_g:Math.max(0,nutriNum(p.fat_g??p.fat,1)),
   fiber_g:Math.max(0,nutriNum(p.fiber_g??p.fiber,1))
  },
  updatedAt:new Date().toISOString(),
  source:"ai_estimate"
 }
}
// The last successful cloud nutrition read is a disposable, verified-account cache.
const nutriCloudCacheKey=account=>"lena:nutri:cloud-cache:v1:"+encodeURIComponent(account);
function readNutriCloudCache(account){
 if(!account)return null;
 try{
   const value=JSON.parse(localStorage.getItem(nutriCloudCacheKey(account))||"null");
   return value?.account===account&&Array.isArray(value.rows)?value:null;
 }catch(_){return null}
}
function mergeCachedNutrition(snapshot){
 const merged={};
 for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k||!k.startsWith('lena:nutri:local:'))continue;
   try{const v=JSON.parse(localStorage.getItem(k));if(v?.id)merged[v.id]=v}catch(_){}
 }
 for(const v of snapshot?.rows||[]){
   if(!v?.id)continue;
   const id=String(v.id),local=merged[id],pending=localStorage.getItem('lena:nutri:pending:'+id)==='1';
   if(!pending&&(!local||String(v.updatedAt||'')>=String(local.updatedAt||'')))merged[id]=v;
 }
 const previous=nutritionCache;nutritionCache=merged;
 // Do not touch the DOM for identical data.
 for(const id of new Set([...Object.keys(previous),...Object.keys(merged)])){
   if(JSON.stringify(previous[id])!==JSON.stringify(merged[id]))refreshBookNutri(id);
 }
 return merged;
}
async function loadNutritionCache(account=undefined,localOnly=false){
 if(account===undefined)account=await HH_OWN_RECIPE_CLOUD_V1?.account();
 let snapshot=readNutriCloudCache(account);
 if(account&&!localOnly){
   try{
     const rows=await HH_OWN_RECIPE_CLOUD_V1.listValues(NUTRI_KEY_PREFIX);
     if(!Array.isArray(rows))throw Error("Érvénytelen Nutri Info lista");
     // Never attach a response to a different account during a session switch.
     if(await HH_OWN_RECIPE_CLOUD_V1.account()!==account)return nutritionCache;
     snapshot={account,checkedAt:Date.now(),rows:rows.map(r=>r?.value).filter(v=>v?.id)};
     try{localStorage.setItem(nutriCloudCacheKey(account),JSON.stringify(snapshot))}catch(_){}
   }catch(e){console.warn('HealthHub Nutri Info felhőolvasás sikertelen, a helyi adatok maradnak',e)}
 }
 return mergeCachedNutrition(snapshot);
}
async function saveNutrition(v){
 localStorage.setItem(nutriLocalKey(v.id),JSON.stringify(v));nutritionCache[v.id]=v;refreshBookNutri(v.id);
 localStorage.setItem('lena:nutri:pending:'+v.id,'1');
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{await HH_OWN_RECIPE_CLOUD_V1.putValue(NUTRI_KEY_PREFIX+v.id,v);localStorage.removeItem('lena:nutri:pending:'+v.id)}
   catch(e){console.warn('HealthHub Nutri Info mentés várakozik',e)}
 }
}

/* v1154 · Finished-dish weight, needed for reliable per-gram import to HealthHub. */
async function saveFinishedWeightV1154(){
 const id=currentId,n=id?getNutrition(id):null;
 const status=$("#nutriWeightStatusV1154"),input=$("#nutriFinishedWeightV1154");
 if(!n||!input){if(status)status.textContent="Először készíts Nutri Info becslést.";return}
 const grams=Number(input.value);
 if(!Number.isInteger(grams)||grams<50||grams>50000){
  if(status)status.textContent="50–50 000 g közötti teljes készétel-tömeget adj meg.";return;
 }
 if(status)status.textContent="💾 Készétel-tömeg helyi mentése…";
 try{
  const next={...n,finishedWeightGrams:grams,weightSource:'measured',
  weightConfidence:'measured',
  ingredientsSignature:window.LENA_NUTRI_STANDARD_V1155?.signature?.(id)||n.ingredientsSignature||'',
  updatedAt:new Date().toISOString()};
  localStorage.setItem(nutriLocalKey(id),JSON.stringify(next));nutritionCache[id]=next;
  localStorage.setItem('lena:nutri:pending:'+id,'1');
  if(currentId===id)renderNutriCard(id);
  let cloud=false;
  if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{
     await HH_OWN_RECIPE_CLOUD_V1.putValue(NUTRI_KEY_PREFIX+id,next);
     const check=await HH_OWN_RECIPE_CLOUD_V1.getValue(NUTRI_KEY_PREFIX+id);
     cloud=Number(check?.finishedWeightGrams)===grams&&check.updatedAt===next.updatedAt;
     if(cloud)localStorage.removeItem('lena:nutri:pending:'+id);
   }catch(e){console.warn('Készétel-tömeg központi mentés várakozik',e)}
  }

  if(status)status.textContent=cloud?'✓ '+grams+' g · HealthHub felhőbe mentve.':'✓ '+grams+' g · Helyben mentve, felhőszinkronra vár.';
  toast(cloud?"✓ Készétel-tömeg elmentve a felhőbe.":pendingCloudNoticeV1159());
 }catch(e){
  if(status)status.textContent="⚠ Nem sikerült a felhőmentés: "+String(e?.message||e).slice(0,120);
 }
}
function formatNutriG(v){return nutriNum(v,1).toLocaleString("hu-HU",{maximumFractionDigits:1})+" g"}
function recipeServingText(id,d){
 const r=getRecipe(id),studio=r?.studioData;
 if(studio?.servings)return String(studio.servings);
 const note=(d?.notes||[]).find(x=>/\b\d+\s*(fő|adag|személy)/i.test(String(x)));
 const m=String(note||"").match(/\b\d+\s*(?:fő|adag|személy)/i);
 return m?m[0]:"4 fő"
}
function renderRecipeNutriStrip(id){
 window.LENA_GOLDEN_MASTER_PILOT_V1?.nutrition(id);
 const strip=$("#recipeNutriStrip");if(!strip)return;
 const n=getNutrition(id);
 strip.hidden=!n;
 if(!n)return;
 const p=n.perServing||{};
 $("#recipeNutriKcal").textContent=Math.round(p.kcal||0);
 $("#recipeNutriProtein").textContent=formatNutriG(p.protein_g);
 $("#recipeNutriCarbs").textContent=formatNutriG(p.carbs_g);
 $("#recipeNutriFat").textContent=formatNutriG(p.fat_g);
 $("#recipeNutriFiber").textContent=formatNutriG(p.fiber_g)
}
function renderNutriCard(id){
 const card=$("#nutriCard");if(!card)return;
 const d=getReadable(id),valid=d.status==="verified"&&d.ingredients?.length;
 card.hidden=!valid;if(!valid)return;
 const n=getNutrition(id),empty=$("#nutriEmpty"),values=$("#nutriValues");
 $("#nutriServings").textContent=n?.servings||recipeServingText(id,d);
 empty.hidden=!!n;values.hidden=!n;
 const weightInput=$("#nutriFinishedWeightV1154");
 if(weightInput)weightInput.value=n?.finishedWeightGrams||"";
 const weightStatus=$("#nutriWeightStatusV1154");
 if(weightStatus)weightStatus.textContent=n?.finishedWeightGrams?(n.weightSource==='measured'?'⚖️ Mért készétel-tömeg · felhőbe mentve':'✨ AI által becsült készétel-tömeg · mérleggel pontosítható'):"Egyszer add meg az egész elkészült étel tömegét, hogy a HealthHub 320 g-ot számolhasson.";
 if(!n)return;
 const p=n.perServing||{};
 $("#nutriKcal").textContent=Math.round(p.kcal||0);
 $("#nutriProtein").textContent=formatNutriG(p.protein_g);
 $("#nutriCarbs").textContent=formatNutriG(p.carbs_g);
 $("#nutriFat").textContent=formatNutriG(p.fat_g);
 $("#nutriFiber").textContent=formatNutriG(p.fiber_g);renderRecipeNutriStrip(id)
}
function renderHealthResult(id){
 const box=$("#healthResult"),n=getNutrition(id),r=getRecipe(id);
 if(!n||!r){box.hidden=true;return}
 box.hidden=false;$("#healthResultName").textContent=r.title;$("#healthResultServing").textContent=(n.servings||"4 fő")+" · adagonként";
 const p=n.perServing||{};$("#healthKcal").textContent=Math.round(p.kcal||0);$("#healthProtein").textContent=formatNutriG(p.protein_g);
 $("#healthCarbs").textContent=formatNutriG(p.carbs_g);$("#healthFat").textContent=formatNutriG(p.fat_g);$("#healthFiber").textContent=formatNutriG(p.fiber_g)
}
function populateHealthRecipes(preferId=null){
 const sel=$("#healthRecipeSelect");sel.innerHTML="";
 const list=allRecipes().filter(r=>!r.deleted).map(r=>({r,d:getReadable(r.id)})).filter(x=>x.d.status==="verified"&&x.d.ingredients?.length).sort((a,b)=>a.r.title.localeCompare(b.r.title,"hu"));
 list.forEach(({r})=>{const o=document.createElement("option");o.value=r.id;o.textContent=r.title;sel.appendChild(o)});
 if(!list.length){const o=document.createElement("option");o.value="";o.textContent="Nincs még strukturált recept";sel.appendChild(o);$("#healthAnalyzeBtn").disabled=true;$("#healthResult").hidden=true;return}
 $("#healthAnalyzeBtn").disabled=false;
 const id=preferId&&list.some(x=>x.r.id===preferId)?preferId:list[0].r.id;sel.value=id;renderHealthResult(id)
}
function openHealth(){
 populateHealthRecipes(currentId);$("#healthDialog").showModal()
}
async function estimateNutrition(id){
 const standard=window.LENA_NUTRI_STANDARD_V1155;
 if(standard?.generateOne){
  busy(true,'Golden Standard Nutri Info és készétel-tömeg számítása…');
  try{
   await cookbookAI().ensureReady();
   const r=await standard.generateOne(id,{force:true});
   if(currentId===id)renderNutriCard(id);
   toast(r.record?.finishedWeightGrams?'🥗 Nutri Info és készétel-tömeg becslése kész.':'🥗 Nutri Info kész · a készétel-tömeg mérésre vár.');
   return r.record;
  }catch(e){console.warn('Golden Nutri Info',e);alert('A Nutri Info most nem készült el: '+String(e?.message||e).slice(0,150));return null}
  finally{busy(false)}
 }
 const d=getReadable(id),r=getRecipe(id);if(!r||d.status!=="verified"||!d.ingredients?.length){alert("Ehhez előbb kell egy strukturált, olvasható recept.");return null}
 if(!puterAvailable()){alert("A Nutri Info AI most nem érhető el.");return null}
 const servings=recipeServingText(id,d);
 const req=[
  "Te egy élelmiszer-tápérték becslő asszisztens vagy. Becsüld meg az alábbi recept tápértékét adagonként.",
  "A becslést a megadott mennyiségekből készítsd. Ne állítsd, hogy laborpontosságú. Ha egy mennyiség bizonytalan, használj ésszerű tipikus értéket.",
  "Válaszolj KIZÁRÓLAG érvényes JSON-nal, markdown nélkül.",
  'Séma: {"servings":"4 fő","perServing":{"kcal":0,"protein_g":0,"carbs_g":0,"fat_g":0,"fiber_g":0}}',
  "Recept: "+r.title,
  "Adag: "+servings,
  "Hozzávalók:",
  d.ingredients.join("\n")
 ].join("\n");
 busy(true,"Nutri Info számítása…");
 try{
  const resp=await cookbookAI().text(req)
  const v=normalizeNutrition(parseRecipeJson(puterText(resp)),id,r.title);v.servings=servings;
   const old=getNutrition(id);
   if(old?.servings===servings&&Number.isInteger(Number(old.finishedWeightGrams))&&Number(old.finishedWeightGrams)>=50)
    v.finishedWeightGrams=Number(old.finishedWeightGrams);
  await saveNutrition(v);if(currentId===id)renderNutriCard(id);renderHealthResult(id);toast("🥗 Nutri Info elkészült.");return v
 }catch(e){console.error(e);alert("A Nutri Info számítása most nem sikerült: "+(e.message||e));return null}
 finally{busy(false)}
}


function norm(s){return(s||"").toLocaleLowerCase("hu").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/\s+/g," ").trim()}
function toast(t){const e=$("#toast");e.textContent=t;e.classList.add("show");clearTimeout(window.__tt);window.__tt=setTimeout(()=>e.classList.remove("show"),2200)}
function busy(on,text){$("#busyText").textContent=text||"Feldolgozás…";$("#busyOverlay").hidden=!on}

function openDb(){return new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(DB_STORE))r.result.createObjectStore(DB_STORE,{keyPath:"id"})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function dbPut(v){const db=await openDb();await new Promise((res,rej)=>{const tx=db.transaction(DB_STORE,"readwrite");tx.objectStore(DB_STORE).put(v);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});db.close()}
async function dbGet(id){const db=await openDb();const v=await new Promise((res,rej)=>{const tx=db.transaction(DB_STORE,"readonly"),r=tx.objectStore(DB_STORE).get(id);r.onsuccess=()=>res(r.result||null);r.onerror=()=>rej(r.error)});db.close();return v}
async function dbAll(){const db=await openDb();const v=await new Promise((res,rej)=>{const tx=db.transaction(DB_STORE,"readonly"),r=tx.objectStore(DB_STORE).getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error)});db.close();return v}
async function dbDelete(id){const db=await openDb();await new Promise((res,rej)=>{const tx=db.transaction(DB_STORE,"readwrite");tx.objectStore(DB_STORE).delete(id);tx.oncomplete=res;tx.onerror=()=>rej(tx.error)});db.close()}

/* v1159 · quota-safe, offline-first Puter operations.
 * Manual changes are local-first; do not make metered FS/KV calls at low credit. */
async function canCloudIOV1159(){
 const g=window.LENA_PUTER_CREDIT_GATE_V1159;
 return g?await g.permit():false;
}
function pendingCloudNoticeV1159(){
 return '💾 Biztonságosan helyben mentve. A HealthHub saját felhőszinkronja később újrapróbálható.';
}
const META_PENDING_KEY_V1159='lena:meta:pending:v1159';
function pendingMetaV1159(){
 try{return JSON.parse(localStorage.getItem(META_PENDING_KEY_V1159)||'[]').filter(x=>typeof x==='string')}catch(_){return []}
}
function markMetaPendingV1159(id,pending){
 const q=new Set(pendingMetaV1159());
 if(pending)q.add(id);else q.delete(id);
 localStorage.setItem(META_PENDING_KEY_V1159,JSON.stringify([...q]));
}
async function flushMetaPendingV1159(){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())return;
 for(const id of pendingMetaV1159()){if(!await saveRecipeMetaCloud(id,getMeta(id)))break}
}
async function flushLocalNutritionV1159(){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())return;
 const keys=[];
 for(let i=0;i<localStorage.length;i++){
   const key=localStorage.key(i);
   if(key?.startsWith('lena:nutri:pending:')&&localStorage.getItem(key)==='1')keys.push(key);
 }
 for(const key of keys){
   const id=key.slice('lena:nutri:pending:'.length),n=localNutrition(id);
   if(!n){localStorage.removeItem(key);continue}
   try{
     await HH_OWN_RECIPE_CLOUD_V1.putValue(NUTRI_KEY_PREFIX+id,n);
     localStorage.removeItem(key);
   }catch(e){console.warn('Nutri Info HealthHub szinkron várakozik',e);break}
 }
}

function puterCloudReady(){return !!(window.puter&&puter.auth&&puter.kv&&puter.fs)}
async function currentPuterUser(){
 if(!puterCloudReady()||!puter.auth.isSignedIn())return null;
 try{return await puter.auth.getUser()}catch(e){return null}
}
async function ensurePuterSignIn(forcePick=false){
 if(!puterCloudReady())throw new Error("A Puter felhő nem érhető el.");
 if(puter.auth.isSignedIn()&&!forcePick)return await currentPuterUser()||{signedIn:true};
 await puter.auth.signIn(forcePick?{request_auth:true}:{});
 if(!puter.auth.isSignedIn())throw new Error("Puter-bejelentkezés nem sikerült.");
 return await currentPuterUser()||{signedIn:true}
}
/* V1: Cloud recipe card images are cached only for a verified Puter account.
 * Show locally stored pictures first, then check metadata when stale.
 * Never read/modify the existing local-recipe DB schema or pending edit queue. */
const RECIPE_ASSET_CACHE_V1=window.LENA_RECIPE_ASSET_CACHE_V1;
const HH_OWN_RECIPE_CLOUD_V1=window.HH_RECIPE_OWN_CLOUD_V1;
let recipeCacheAccountV1='';
async function recipeCacheAccountKeyV1(){
 if(!puterCloudReady()||!puter.auth.isSignedIn())return '';
 const u=await currentPuterUser();
 return String(u?.uuid||u?.id||u?.username||u?.email||'').trim().toLowerCase();
}
function remoteRecipeCardV1(v,blob){
 const url=URL.createObjectURL(blob);
 return {id:String(v.id),title:String(v.title),category:String(v.category||'Egyéb'),
  file:url,mime:String(v.mime||blob.type||'image/jpeg'),
  originalName:String(v.originalName||v.title+'.jpg'),central:true,
  createdAt:v.createdAt||null,updatedAt:v.updatedAt||v.updated_at||null,heroPath:v.heroPath||null,processPath:v.processPath||null,storage:v.storage||"puter",
  studioData:v.studioData||null,youtubeId:String(v.youtubeId||''),_url:url};
}
function applySharedCardsV1(next,readable){
 const old=sharedRecipes;
 sharedRecipes=next;sharedReadable=readable;
 old.forEach(r=>{if(r._url)URL.revokeObjectURL(r._url)});
}
async function cardsFromCatalogueV1(rows,account,offlineOnly){
 const next=[],readable={};
 for(const entry of rows){
  const original=entry?.value||entry;
  const v=original&&account?.startsWith('sb:')&&!original.storage?{...original,storage:'supabase'}:original;
  if(!v?.id||!v?.title||!v?.cardPath)continue;
  try{
   let blob=account?await RECIPE_ASSET_CACHE_V1?.get(account,v):null;
   if(!blob&&!offlineOnly){
    // Own storage is quota-independent; legacy Puter reads are strictly read-only.
    blob=v.storage==="supabase"?await HH_OWN_RECIPE_CLOUD_V1.download(v.cardPath):await puter.fs.read(v.cardPath);
    if(account)await RECIPE_ASSET_CACHE_V1?.put(account,v,blob);
   }
   if(!blob?.size)continue;
   next.push(remoteRecipeCardV1(v,blob));
   if(v.readable)readable[String(v.id)]=v.readable;
  }catch(error){console.warn('Receptkártya képe nem elérhető:',String(v.id),error)}
 }
 return {next,readable};
}
async function loadSharedRecipes(force=false,readLegacy=false,render=true,accounts=null){
 const ownAccount=accounts?accounts.own:await HH_OWN_RECIPE_CLOUD_V1?.account(),legacyAccount=accounts?accounts.legacy:await recipeCacheAccountKeyV1();
 let next=[],readable={},successful=false;
 async function takeCatalogue(account,rows,offlineOnly){
   const result=await cardsFromCatalogueV1(rows,account,offlineOnly);
   const ids=new Set(next.map(v=>v.id));
   for(const recipe of result.next){
     if(!ids.has(recipe.id)){
       next.push(recipe);ids.add(recipe.id);
       if(result.readable[recipe.id])readable[recipe.id]=result.readable[recipe.id];
     }else if(recipe._url)URL.revokeObjectURL(recipe._url);
   }
 }
 if(ownAccount){
   const cached=await RECIPE_ASSET_CACHE_V1?.catalogue(ownAccount);
   if(cached?.rows?.length)await takeCatalogue(ownAccount,cached.rows,true);
   try{
     if(force||!cached||!RECIPE_ASSET_CACHE_V1?.fresh(cached)||next.length!==cached.rows.length){
       const rows=await HH_OWN_RECIPE_CLOUD_V1.listRecipes();
       const oldNext=next,oldReadable=readable;next=[];readable={};
       await takeCatalogue(ownAccount,rows,false);
       if(rows.length&&!next.length){next=oldNext;readable=oldReadable}
       else{oldNext.forEach(r=>r._url&&URL.revokeObjectURL(r._url));await RECIPE_ASSET_CACHE_V1?.saveCatalogue(ownAccount,rows)}
     }
     successful=true;
   }catch(error){console.warn('HealthHub recepttár átmenetileg offline, helyi kártyák maradnak:',error)}
 }
 // Keep pre-migration Puter recipes visible, but do not perform Puter writes.
 // Existing verified local asset cache works even when Puter credit is exhausted.
 if(legacyAccount){
   const old=await RECIPE_ASSET_CACHE_V1?.catalogue(legacyAccount);
   if(old?.rows?.length)await takeCatalogue(legacyAccount,old.rows,true);
   if(readLegacy&&await canCloudIOV1159()){
     try{
       const rows=(await puter.kv.list(CLOUD_KEY_PREFIX+'*',true))
         .map(r=>({...r.value,storage:'puter'})).filter(v=>v?.id&&v?.title&&v?.cardPath);
       await takeCatalogue(legacyAccount,rows,false);
       await RECIPE_ASSET_CACHE_V1?.saveCatalogue(legacyAccount,rows);
       successful=true;
     }catch(error){console.warn('Régi Puter-receptek csak a meglévő cache-ből érhetők el:',error)}
   }
 }
 // Keep the previous complete list if both remote services are temporarily offline.
 if(!successful&&!next.length&&sharedRecipes.length)return true;
 applySharedCardsV1(next,readable);if(render)renderHome();
 return successful||!!next.length
}
async function refreshSharedRecipes(render=true,force=false){
 const ok=await loadSharedRecipes(force,false,false);
 await loadCustomRecipes();
 if(render){renderHome();renderPending()}
 return ok
}

async function loadCustomRecipes(){
 customRecipes.forEach(r=>r._url&&URL.revokeObjectURL(r._url));customRecipes=[];
 const rows=await dbAll();
 for(const row of rows){
   const remote=sharedRecipes.find(x=>x.id===row.id);
   // A just-saved local image must not disappear behind an older cloud catalogue.
   if(remote&&!row.pending&&!row.localOverride&&(!row.syncedUpdatedAt||String(remote.updatedAt||"")>=String(row.syncedUpdatedAt)))continue;
   const url=URL.createObjectURL(row.blob);
   customRecipes.push({id:row.id,title:row.title,category:row.category,file:url,mime:row.mime||row.blob?.type||"image/jpeg",originalName:row.originalName||row.title+".jpg",localCustom:true,pending:!!row.pending,studio:!!row.studio,studioData:row.studioData||null,youtubeId:String(row.youtubeId||""),_url:url,_blob:row.blob});
 }
}
function allRecipes(){
 const map=new Map();baseRecipes.map(effective).forEach(r=>map.set(r.id,r));sharedRecipes.map(effective).forEach(r=>map.set(r.id,r));customRecipes.map(effective).forEach(r=>map.set(r.id,r));return Array.from(map.values())
}
function getRecipe(id){return allRecipes().find(x=>x.id===id)||null}

/* v1154: read-only recipe access for HealthHub single-tap import mode.
 * Real art comes from the saved studio hero when present, then the existing
 * original recipe card. PDFs are not treated as pictures.
 */
async function nutritionImportPhotoV1154(id){
 const r=getRecipe(id);if(!r||r.deleted)return null;
 let photo=null;
 const row=await dbGet(id).catch(()=>null);
 if(row?.heroBlob&&/^image\//.test(row.heroBlob.type||''))photo=row.heroBlob;
 if(!photo&&r.heroPath){
  try{
   photo=r.storage==='supabase'?await HH_OWN_RECIPE_CLOUD_V1.download(r.heroPath):
     puterCloudReady()&&puter.auth.isSignedIn()&&await canCloudIOV1159()?await puter.fs.read(r.heroPath):null;
  }catch(e){console.warn('Recipe hero unavailable',e)}
 }
 if(!photo){
  try{photo=await recipeCardSourceBlob(r)}catch(e){console.warn('Recipe card art unavailable',e)}
 }
 if(!photo||!/^image\/(?:jpeg|png|webp|svg\+xml)$/i.test(photo.type||''))return null;
 return photo;
}
window.LENA_RECIPE_NUTRITION_EXPORT_V1154=Object.freeze({
 recipe:id=>{const r=getRecipe(id);return r&&!r.deleted?
  {id:r.id,title:r.title,category:r.category,mime:r.mime}:null},
 nutrition:id=>getNutrition(id),
 currentRecipeId:()=>currentId,
 photo:nutritionImportPhotoV1154,
 showRecipe:id=>{if(getRecipe(id)){openRecipe(id,true);setMode('readable')}}
});


function cleanCategoryName(v){return String(v||"").trim().replace(/\s+/g," ")}
function categoryConfigLocal(){
 try{
   const v=JSON.parse(localStorage.getItem(CATEGORY_CONFIG_KEY)||"null");
   if(v&&typeof v==="object")return{added:Array.isArray(v.added)?v.added.map(cleanCategoryName).filter(Boolean):[],hidden:Array.isArray(v.hidden)?v.hidden.map(cleanCategoryName).filter(Boolean):[]}
 }catch(e){}
 return{added:[],hidden:[]}
}
function storeCategoryConfigLocal(){
 categoryConfig={added:Array.from(new Set((categoryConfig.added||[]).map(cleanCategoryName).filter(Boolean))),hidden:Array.from(new Set((categoryConfig.hidden||[]).map(cleanCategoryName).filter(Boolean)))};
 localStorage.setItem(CATEGORY_CONFIG_KEY,JSON.stringify(categoryConfig))
}
async function loadCategoryConfig(){
 const local=categoryConfigLocal(),merged={added:[...local.added],hidden:[...local.hidden]};
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{
     const remote=await HH_OWN_RECIPE_CLOUD_V1.getValue(CATEGORY_CONFIG_KEY);
     if(remote&&typeof remote==='object'){
       merged.added=[...new Set([...merged.added,...(Array.isArray(remote.added)?remote.added:[])].map(cleanCategoryName).filter(Boolean))];
       merged.hidden=[...new Set([...(Array.isArray(remote.hidden)?remote.hidden:[]),...merged.hidden].map(cleanCategoryName).filter(Boolean))];
     }
   }catch(e){console.warn('Kategória-beállítások központi olvasása sikertelen',e)}
 }
 categoryConfig=merged;storeCategoryConfigLocal();return categoryConfig
}
async function saveCategoryConfig(){
 storeCategoryConfigLocal();
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   try{await HH_OWN_RECIPE_CLOUD_V1.putValue(CATEGORY_CONFIG_KEY,{
     added:categoryConfig.added,hidden:categoryConfig.hidden,updatedAt:new Date().toISOString()
   })}catch(e){console.warn('Kategória-beállítás központi mentés várakozik',e)}
 }
}
async function saveRecipeMetaCloud(id,meta){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
   markMetaPendingV1159(id,true);return false;
 }
 try{
   await HH_OWN_RECIPE_CLOUD_V1.putValue(RECIPE_META_KEY_PREFIX+id,{id,...meta,updatedAt:new Date().toISOString()});
   markMetaPendingV1159(id,false);return true;
 }catch(e){
   markMetaPendingV1159(id,true);console.warn('Recept metaadat HealthHub szinkron várakozik',id,e);
   return false;
 }
}
async function loadCloudRecipeMeta(){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())return;
 try{
   const rows=await HH_OWN_RECIPE_CLOUD_V1.listValues(RECIPE_META_KEY_PREFIX);
   for(const row of rows){
     const v=row?.value;if(!v?.id)continue;
     const local=getMeta(String(v.id)),lu=String(local.updatedAt||''),ru=String(v.updatedAt||'');
     if(!lu||!ru||ru>=lu)setMeta(String(v.id),{...local,...v});
   }
 }catch(e){console.warn('Recept metaadat HealthHub lekérés sikertelen',e)}
}

function allCategoryNamesRaw(){
 const s=new Set(baseCategories);allRecipes().forEach(r=>r.category&&s.add(cleanCategoryName(r.category)));(categoryConfig.added||[]).forEach(c=>s.add(cleanCategoryName(c)));
 return Array.from(s).filter(Boolean).sort((a,b)=>a.localeCompare(b,"hu"))
}
function allCategories(){
 const hidden=new Set((categoryConfig.hidden||[]).map(cleanCategoryName));
 return allCategoryNamesRaw().filter(c=>!hidden.has(c))
}
function ensureManagedCategory(cat){
 cat=cleanCategoryName(cat);if(!cat)return;
 categoryConfig.hidden=(categoryConfig.hidden||[]).filter(c=>c!==cat);
 if(!baseCategories.includes(cat)&&!(categoryConfig.added||[]).includes(cat))categoryConfig.added.push(cat);
 storeCategoryConfigLocal()
}
function categoryUsage(cat){return allRecipes().filter(r=>!r.deleted&&cleanCategoryName(r.category)===cat).length}
function renderCategoryManager(){
 const box=$("#categoryManagerList");if(!box)return;box.innerHTML="";
 const hidden=new Set(categoryConfig.hidden||[]);
 allCategoryNamesRaw().forEach(cat=>{
   const row=document.createElement("div");row.className="category-manager-row"+(hidden.has(cat)?" is-hidden":"");
   const main=document.createElement("div");main.className="category-manager-main";
   const name=document.createElement("b");name.textContent=cat;
   const count=document.createElement("small");const n=categoryUsage(cat);count.textContent=n+" recept"+(hidden.has(cat)?" · elrejtve":"");
   main.append(name,count);
   const actions=document.createElement("div");actions.className="category-manager-actions";
   if(!hidden.has(cat)){
     const rename=document.createElement("button");rename.type="button";rename.className="outline-btn compact-btn";rename.textContent="Átnevezés";rename.onclick=()=>renameManagedCategory(cat);
     const hide=document.createElement("button");hide.type="button";hide.className="outline-btn compact-btn";hide.textContent="Elrejtés";hide.onclick=()=>hideManagedCategory(cat);
     actions.append(rename,hide)
   }else{
     const restore=document.createElement("button");restore.type="button";restore.className="primary-btn compact-btn";restore.textContent="Vissza";restore.onclick=()=>restoreManagedCategory(cat);actions.append(restore)
   }
   row.append(main,actions);box.appendChild(row)
 })
}
async function addManagedCategory(){
 const input=$("#newCategoryName"),cat=cleanCategoryName(input.value);if(!cat){input.focus();return}
 ensureManagedCategory(cat);await saveCategoryConfig();input.value="";fillCategoryList();renderCategoryManager();renderHome();toast("📚 Kategória hozzáadva: "+cat)
}
async function hideManagedCategory(cat){
 const n=categoryUsage(cat);
 if(n&&!confirm('A(z) "'+cat+'" kategóriában '+n+' recept van.\n\nAz elrejtés csak a kategóriagombot veszi ki, a recepteket nem törli. Folytassuk?'))return;
 if(!(categoryConfig.hidden||[]).includes(cat))categoryConfig.hidden.push(cat);
 if(activeCategory===cat)activeCategory="Mind";
 await saveCategoryConfig();fillCategoryList();renderCategoryManager();renderHome();toast("Kategória elrejtve: "+cat)
}
async function restoreManagedCategory(cat){
 categoryConfig.hidden=(categoryConfig.hidden||[]).filter(c=>c!==cat);await saveCategoryConfig();fillCategoryList();renderCategoryManager();renderHome();toast("Kategória visszaállítva: "+cat)
}
async function renameManagedCategory(oldCat){
 const next=cleanCategoryName(prompt('Új kategórianév a(z) "'+oldCat+'" helyett:',oldCat)||"");if(!next||next===oldCat)return;
 const recipes=allRecipes().filter(r=>!r.deleted&&cleanCategoryName(r.category)===oldCat);
 busy(true,"Kategória átnevezése…");
 try{
   for(const r of recipes){
     if(r.localCustom){
       const row=await dbGet(r.id);if(row){row.category=next;row.pending=true;await dbPut(row)}
     }else{
       const m={...getMeta(r.id),category:next,deleted:!!getMeta(r.id).deleted,updatedAt:new Date().toISOString()};setMeta(r.id,m);await saveRecipeMetaCloud(r.id,m)
     }
   }
   categoryConfig.hidden=[...new Set([...(categoryConfig.hidden||[]),oldCat])];
   categoryConfig.added=(categoryConfig.added||[]).filter(c=>c!==oldCat);
   ensureManagedCategory(next);await saveCategoryConfig();await loadCustomRecipes();
   if(activeCategory===oldCat)activeCategory=next;
   fillCategoryList();renderCategoryManager();renderHome();toast("📚 "+oldCat+" → "+next)
 }finally{busy(false)}
}
function fillCategoryList(){const d=$("#categoryList");d.innerHTML="";allCategories().forEach(c=>{const o=document.createElement("option");o.value=c;d.appendChild(o)})}
function fillEditCategorySelect(selectedCategory){
 const select=$("#editCategory");if(!select)return;
 const current=cleanCategoryName(selectedCategory),categories=allCategories();
 if(current&&!categories.includes(current))categories.unshift(current);
 select.innerHTML="";
 categories.forEach(c=>{const o=document.createElement("option");o.value=c;o.textContent=c;select.appendChild(o)});
 select.value=current
}

function categoryChipPalette(cat,index){
 const p=[
  ["#e7efe6","#b9ccb9","#294a32","#587b59"],
  ["#f4e2d7","#d9b8a6","#6d3d2c","#a85f43"],
  ["#f3ead0","#d8c889","#69541d","#9a7c2c"],
  ["#e0eaf0","#b6c9d5","#365667","#597b8d"],
  ["#ebe0ea","#cab7c8","#5e415b","#81617d"],
  ["#e8ead7","#c5ca9f","#4e542a","#737a3e"],
  ["#f2deda","#d8b5ae","#6e4239","#9b6558"],
  ["#dcebea","#aecbc8","#315957","#4f7d79"]
 ];
 if(cat==="Mind")return["#e5ece5","#b8c7ba","#29483a","#45674f"];
 let h=0;for(let i=0;i<cat.length;i++)h=(h*31+cat.charCodeAt(i))>>>0;return p[(h+index)%p.length]
}
function renderChips(){
 const c=$("#chips");c.innerHTML="";window.rebelChef?.offer(c);["Mind"].concat(allCategories()).forEach((cat,i)=>{
  const b=document.createElement("button"),p=categoryChipPalette(cat,i);
  b.className="chip"+(activeCategory===cat?" active":"");b.textContent=cat;
  b.style.setProperty("--chip-bg",p[0]);b.style.setProperty("--chip-border",p[1]);b.style.setProperty("--chip-ink",p[2]);b.style.setProperty("--chip-active",p[3]);
  b.onclick=()=>{activeCategory=cat;renderHome()};c.appendChild(b)
 })
}
function initCategoryStripScroll(){
 const strip=$("#chips");if(!strip)return;
 strip.tabIndex=0;strip.setAttribute("role","toolbar");strip.setAttribute("aria-label","Receptkategóriák – vízszintesen görgethető");
 strip.addEventListener("wheel",e=>{
   if(strip.scrollWidth<=strip.clientWidth)return;
   const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(!delta)return;
   const before=strip.scrollLeft;strip.scrollLeft+=delta;
   if(strip.scrollLeft!==before)e.preventDefault()
 },{passive:false});
 strip.addEventListener("keydown",e=>{
   if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight"&&e.key!=="Home"&&e.key!=="End")return;
   if(e.key==="Home")strip.scrollTo({left:0,behavior:"smooth"});
   else if(e.key==="End")strip.scrollTo({left:strip.scrollWidth,behavior:"smooth"});
   else strip.scrollBy({left:e.key==="ArrowLeft"?-220:220,behavior:"smooth"});
   e.preventDefault()
 })
}
function visibleRecipes(){const q=norm($("#search").value);return allRecipes().filter(r=>!r.deleted&&(activeCategory==="Mind"||r.category===activeCategory)&&(!favoritesOnly||isFav(r.id))&&(!q||norm(r.title+" "+r.category).includes(q))).sort((a,b)=>a.title.localeCompare(b.title,"hu"))}
const bookNutriMetrics=[["kcal","Energia","kcal"],["protein_g","Fehérje","g"],["carbs_g","Szénhidrát","g"],["fat_g","Zsír","g"],["fiber_g","Rost","g"]];
function bookNutriNumber(v){
 if(v===null||v===undefined||v===""||typeof v==="boolean")return null;
 const n=Number(typeof v==="string"?v.replace(",","."):v);return Number.isFinite(n)&&n>=0?n:null;
}
function renderBookNutri(box,id){
 if(!box)return;
 const n=getNutrition(id),p=n?.perServing||{};
 const values=bookNutriMetrics.map(([key])=>bookNutriNumber(p[key]));
 box.replaceChildren();
 const heading=document.createElement("div");heading.className="book-nutri-heading";
 const title=document.createElement("b");title.textContent="Nutri Info";
 const basis=document.createElement("small");
 const hasValues=values.some(v=>v!==null);
 let stale=false;
 if(n?.ingredientsSignature&&window.LENA_NUTRI_STANDARD_V1155?.signature){
   const sig=window.LENA_NUTRI_STANDARD_V1155.signature(id);stale=!!sig&&sig!==n.ingredientsSignature;
 }
 basis.textContent=stale?"Korábbi becslés · frissítendő":hasValues?"Adagonként · becslés":"Még nincs tápértékbecslés";
 heading.append(title,basis);box.append(heading);
 const metrics=document.createElement("div");metrics.className="book-nutri-metrics";
 bookNutriMetrics.forEach(([key,label,unit],i)=>{
  const cell=document.createElement("div");cell.className="book-nutri-metric";
  const value=document.createElement("strong"),caption=document.createElement("small"),v=values[i];
  value.textContent=v===null?"–":v.toLocaleString("hu-HU",{maximumFractionDigits:key==="kcal"?0:1})+" "+unit;
  caption.textContent=label;cell.append(value,caption);metrics.append(cell);
 });
 box.append(metrics);
}
function refreshBookNutri(id){
 const grid=$("#grid");if(!grid)return;
 for(const card of grid.children){
  if(id!=null&&String(card.dataset.recipeId)!==String(id))continue;
  renderBookNutri(card.querySelector(".book-nutri"),card.dataset.recipeId);
 }
}

function renderHome(){
 window.LENA_GOLDEN_MASTER_PILOT_V1?.beginBrowse();
 renderChips();const list=visibleRecipes();$("#count").textContent=list.length;$("#grid").innerHTML="";$("#favFilter").textContent=(favoritesOnly?"★ ":"☆ ")+"Kedvencek";
 list.forEach(r=>{const a=document.createElement("article");a.className="card";a.dataset.recipeId=r.id;const media=document.createElement("div");media.className="card-media";
 if(r.mime==="application/pdf"){const d=document.createElement("div");d.className="pdf-tile";d.textContent="📄";media.appendChild(d)}else{const im=document.createElement("img");im.loading="lazy";im.src=r.file;im.alt=r.title;media.appendChild(im)}
 media.onclick=()=>openRecipe(r.id,true);const body=document.createElement("div");body.className="card-body";body.innerHTML='<h2 class="card-title"></h2><div class="card-sub"><span class="cat"></span><div class="card-actions"><button class="fav"></button><button class="open">⛶</button></div></div>';
 body.querySelector(".card-title").textContent=r.title;body.querySelector(".cat").textContent="📂 "+r.category+(r.pending?" · ⚠️ szinkronra vár":r.localCustom||r.central?" · ☁ felhő":" · alaprecept");const fav=body.querySelector(".fav");fav.textContent=isFav(r.id)?"★":"☆";fav.onclick=()=>{setFav(r.id,!isFav(r.id));if(favoritesOnly)renderHome();else fav.textContent=isFav(r.id)?"★":"☆"};body.querySelector(".open").onclick=()=>openRecipe(r.id,true);const nutri=document.createElement("section");nutri.className="book-nutri";nutri.setAttribute("aria-label","Adagonkénti tápértékbecslés");renderBookNutri(nutri,r.id);body.append(nutri);a.append(media,body);$("#grid").appendChild(a);window.LENA_GOLDEN_MASTER_PILOT_V1?.decorateCard(a,r,media,body)})
}
let homeResetFrame=0;
function showHome(push,resetFilters=false){
 document.dispatchEvent(new Event("lena:book-home"));
 if(homeResetFrame)cancelAnimationFrame(homeResetFrame);
 const root=document.documentElement;
 root.classList.add("book-home-reset-v1");
 setOriginalFullscreen(false);currentId=null;
 $("#recipeView").hidden=true;$("#homeView").hidden=false;
 if(resetFilters){activeCategory="Mind";favoritesOnly=false;$("#search").value=""}
 if(push&&location.hash!=="#home")history.pushState({view:"home"},"","#home");
 renderHome();
 const focus=document.activeElement;if(focus?.matches?.("input,textarea"))focus.blur();
 const toTop=()=>{window.scrollTo({top:0,left:0,behavior:"instant"});const sc=document.scrollingElement;if(sc)sc.scrollTop=0};
 toTop();
 homeResetFrame=requestAnimationFrame(()=>{
  if(!$("#homeView").hidden)toTop();
  homeResetFrame=requestAnimationFrame(()=>{homeResetFrame=0;root.classList.remove("book-home-reset-v1")});
 });
}
function setMode(mode){
 window.LENA_GOLDEN_MASTER_PILOT_V1?.leaveOverview();
 const o=mode==="original";if(!o)setOriginalFullscreen(false);
 $("#originalPanel").hidden=!o;$("#readablePanel").hidden=o;$("#originalMode").classList.toggle("active",o);$("#readableMode").classList.toggle("active",!o)
}
function setOriginalFullscreen(active){
 const on=!!active,button=$("#originalMode");
 document.body.classList.toggle("original-card-fullscreen",on);
 if(button){
  button.textContent=on?"← Vissza":"Eredeti kártya";
  button.setAttribute("aria-pressed",String(on));
  button.setAttribute("aria-label",on?"Vissza a normál receptnézethez":"Eredeti receptkártya teljes képernyőn")
 }
}
function toggleOriginalFullscreen(){
 const open=!document.body.classList.contains("original-card-fullscreen");
 if(open)setMode("original");
 setOriginalFullscreen(open)
}
let photoLightboxObjectUrl=null;
function closeRecipePhoto(){
 const d=$("#photoLightbox");if(d.open)d.close();
 if(photoLightboxObjectUrl){URL.revokeObjectURL(photoLightboxObjectUrl);photoLightboxObjectUrl=null}
 $("#photoLightboxImage").removeAttribute("src");$("#photoLightboxCaption").textContent="";
}
async function recipeHeroSource(r){
 if(!r)return null;
 if(r.localCustom){
   const row=await dbGet(r.id);
   if(row&&row.heroBlob){photoLightboxObjectUrl=URL.createObjectURL(row.heroBlob);return photoLightboxObjectUrl}
 }
 if(r.central&&r.heroPath){
   try{
     const b=r.storage==='supabase'?await HH_OWN_RECIPE_CLOUD_V1.download(r.heroPath):
       puterCloudReady()&&puter.auth.isSignedIn()&&await canCloudIOV1159()?await puter.fs.read(r.heroPath):null;
     if(b){photoLightboxObjectUrl=URL.createObjectURL(b);return photoLightboxObjectUrl}
   }catch(e){console.warn('Központi ételfotó nem olvasható',e)}
 }
 return r.file||null
}
async function openRecipePhoto(){
 const r=currentId?getRecipe(currentId):null;if(!r||r.mime==="application/pdf")return;
 const d=$("#photoLightbox"),img=$("#photoLightboxImage"),loading=$("#photoLightboxLoading");
 if(photoLightboxObjectUrl){URL.revokeObjectURL(photoLightboxObjectUrl);photoLightboxObjectUrl=null}
 img.removeAttribute("src");img.alt=r.title;$("#photoLightboxCaption").textContent=r.title;loading.hidden=false;
 d.showModal();
 try{
   const src=await recipeHeroSource(r);if(!src)throw new Error("Nincs megjeleníthető kép.");
   img.src=src;
 }catch(e){console.error(e);$("#photoLightboxCaption").textContent="A kép most nem tölthető be."}
 finally{loading.hidden=true}
}
function setYoutubeThumb(img,id){
 img.onerror=()=>{img.onerror=null;img.src=youtubeThumbnailUrl(id,"mqdefault")};
 img.src=youtubeThumbnailUrl(id)
}
function renderRecipeVideo(r){
 const section=$("#recipeVideoSection"),id=String(r?.youtubeId||"");if(!section)return;
 section.hidden=!id;
 if(!id){$("#recipeVideoThumb").removeAttribute("src");return}
 setYoutubeThumb($("#recipeVideoThumb"),id);
 $("#recipeVideoName").textContent=r.title+" · kapcsolódó videó";
 $("#recipeVideoCard").setAttribute("aria-label",r.title+" kapcsolódó YouTube-videójának lejátszása")
}
function renderEditYoutubePreview(){
 const raw=$("#editYoutubeUrl").value.trim(),id=youtubeVideoId(raw),box=$("#editYoutubePreview");
 box.hidden=!id;$("#editYoutubeInvalid").hidden=!raw||!!id;
 if(id)setYoutubeThumb($("#editYoutubeThumb"),id);else $("#editYoutubeThumb").removeAttribute("src")
}
function openYoutubePlayer(){
 const r=currentId?getRecipe(currentId):null,id=String(r?.youtubeId||"");if(!id)return;
 $("#youtubePlayerTitle").textContent=r.title;
 $("#youtubePlayer").src=youtubeEmbedUrl(id);
 $("#youtubeOpenExternal").href=youtubeWatchUrl(id);
 $("#youtubeDialog").showModal()
}
function closeYoutubePlayer(){
 const d=$("#youtubeDialog");if(d.open)d.close();$("#youtubePlayer").removeAttribute("src")
}
function openRecipe(id,push){
 setOriginalFullscreen(false);const r=getRecipe(id);if(!r||r.deleted){showHome(push);return}currentId=id;$("#homeView").hidden=true;$("#recipeView").hidden=false;$("#recipeCategory").textContent=r.category+(r.pending?" · ⚠️ felhőmentésre vár":r.localCustom||r.central?" · ☁ felhő":" · alaprecept");$("#recipeTitle").textContent=r.title;$("#favBtn").textContent=isFav(id)?"★":"☆";
 renderReadableFor(id);renderRecipeFeedback(id);renderRecipeNutriStrip(id);renderRecipeVideo(r);
 if(r.mime==="application/pdf"){$("#recipeImage").hidden=true;$("#recipeImageHint").hidden=true;$("#recipePdf").hidden=false;$("#recipePdf").src=r.file}else{$("#recipePdf").hidden=true;$("#recipeImage").hidden=false;$("#recipeImageHint").hidden=false;$("#recipeImage").src=r.file;$("#recipeImage").alt=r.title}
 setMode("original");if(push)history.pushState({view:"recipe",id},"","#recipe="+encodeURIComponent(id));window.scrollTo({top:0,behavior:"instant"});window.LENA_GOLDEN_MASTER_PILOT_V1?.show(id)
}
function askLena(){const r=currentId?getRecipe(currentId):null,prefix=r?"Léna, ezt a receptet nézem: "+r.title+". ":"";navigator.clipboard?.writeText(prefix).catch(()=>{});window.open("https://chatgpt.com/","_blank","noopener");if(r)toast("A recept címe a vágólapra került.")}
function recipeShareUrl(id){return location.origin+location.pathname+"#recipe="+encodeURIComponent(id)}
async function shareCurrentRecipe(){
 if(!currentId)return;const r=getRecipe(currentId);if(!r)return;const url=recipeShareUrl(r.id),data={title:r.title,text:r.title+" · Léna Recepttár",url};
 if(navigator.share){try{await navigator.share(data);return}catch(e){if(e&&e.name==="AbortError")return;console.warn("Natív megosztás nem sikerült",e)}}
 try{await navigator.clipboard.writeText(url);toast("🔗 A recept linkje a vágólapra került.")}
 catch(e){prompt("Másold ki a recept linkjét:",url)}
}
function editText(){openReadableEditor()}
function openEdit(){
 if(!currentId)return;const r=getRecipe(currentId);if(!r)return;fillCategoryList();fillEditCategorySelect(r.category);$("#editTitle").value=r.title;
 $("#editYoutubeUrl").value=youtubeWatchUrl(r.youtubeId||"");renderEditYoutubePreview();$("#editDialog").showModal()
}
async function saveEdit(){
 if(!currentId)return;const id=currentId,r=getRecipe(id);if(!r)return;
 const title=$("#editTitle").value.trim()||r.title,category=cleanCategoryName($("#editCategory").value)||r.category;
 const rawYoutube=$("#editYoutubeUrl").value.trim(),youtubeId=youtubeVideoId(rawYoutube);
 if(rawYoutube&&!youtubeId){alert("Ez nem felismerhető YouTube-link.");return}
 // Local manual metadata edits must not require Puter credit.
 busy(true,"Receptadatok helyi mentése…");
 try{
   ensureManagedCategory(category);await saveCategoryConfig();
   const prev=getMeta(id),m={...prev,title,category,youtubeId,deleted:!!prev.deleted,updatedAt:new Date().toISOString()};
   setMeta(id,m);
   const row=await dbGet(id);
   if(row){
     row.title=title;row.category=category;row.youtubeId=youtubeId;row.pending=true;
     await dbPut(row)
   }
   const saved=await saveRecipeMetaCloud(id,m);
   let cardSaved=true;
   if(row){cardSaved=await syncLocalRecipe(id,{silent:true,refresh:false});if(cardSaved)await loadSharedRecipes(true);await loadCustomRecipes()}
   $("#editDialog").close();openRecipe(id,false);renderHome();
   toast(saved&&cardSaved?"☁ Receptadatok felhőbe mentve.":pendingCloudNoticeV1159());
 }catch(e){console.error(e);alert("A mentés nem sikerült: "+(e.message||e))}
 finally{busy(false)}
}
async function deleteCurrent(){
 if(!currentId)return;const id=currentId,r=getRecipe(id);if(!r)return;
 if(!confirm("Biztosan törlöd ezt a receptet?\n\n"+r.title+"\n\nA törlés visszaállítható."))return;
 // A soft-delete never depends on AI credits, authentication, or network availability.
 // Hide locally first; queue cross-device metadata until Puter KV is available.
 const m={...getMeta(id),deleted:true,updatedAt:new Date().toISOString()};
 setMeta(id,m);markMetaPendingV1159(id,true);
 $("#editDialog").close();showHome(true);
 let synced=false;
 try{synced=await saveRecipeMetaCloud(id,m)}catch(e){console.warn("Recept törlésének felhőszinkronja függőben",e)}
 toast(synced?"☁ Recept a közös Kukában.":"🗑️ Recept elrejtve. Felhőszinkronra vár.");
}
async function resetCurrent(){
 if(!currentId)return;const id=currentId;
 try{
   const m={...getMeta(id),updatedAt:new Date().toISOString(),deleted:false};
   delete m.title;delete m.category;
   setMeta(id,m);
   const synced=await saveRecipeMetaCloud(id,m);
   const r=getRecipe(id);$("#editTitle").value=r.title;fillEditCategorySelect(r.category);
   toast(synced?"☁ Alapadatok HealthHubban visszaállítva.":pendingCloudNoticeV1159())
 }catch(e){alert("A visszaállítás nem sikerült: "+(e.message||e))}
}

function filenameTitle(name){return(name||"").replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").trim()}
async function processImage(file){const bm=await createImageBitmap(file,{imageOrientation:"from-image"}),max=1800,scale=Math.min(1,max/Math.max(bm.width,bm.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(bm.width*scale));c.height=Math.max(1,Math.round(bm.height*scale));const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.imageSmoothingEnabled=true;x.imageSmoothingQuality="high";x.drawImage(bm,0,0,c.width,c.height);bm.close();return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Képfeldolgozási hiba")),"image/jpeg",.9))}
function resetAddForm(){selectedNewBlob=null;if(selectedNewPreviewUrl){URL.revokeObjectURL(selectedNewPreviewUrl);selectedNewPreviewUrl=null}$("#newImageInput").value="";$("#newPreviewWrap").hidden=true;$("#newPreview").removeAttribute("src");$("#newTitle").value="";$("#newCategory").value="";$("#newCentralSync").checked=true}
function openAdd(){fillCategoryList();resetAddForm();$("#addDialog").showModal()}
async function handleNewImage(file){if(!file)return;busy(true,"Kép optimalizálása…");try{selectedNewBlob=await processImage(file);if(selectedNewPreviewUrl)URL.revokeObjectURL(selectedNewPreviewUrl);selectedNewPreviewUrl=URL.createObjectURL(selectedNewBlob);$("#newPreview").src=selectedNewPreviewUrl;$("#newPreviewWrap").hidden=false;if(!$("#newTitle").value.trim())$("#newTitle").value=filenameTitle(file.name)}catch(e){console.error(e);alert("A kép feldolgozása nem sikerült.")}finally{busy(false)}}
function newId(){return"u"+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}
async function saveNew(){
 const title=$("#newTitle").value.trim(),category=cleanCategoryName($("#newCategory").value);if(!selectedNewBlob){alert("Először válassz vagy fotózz egy receptképet.");return}if(!title){alert("Add meg a recept nevét.");return}if(!category){alert("Add meg a kategóriát.");return}
 ensureManagedCategory(category);await saveCategoryConfig();
 const id=newId();await dbPut({id,title,category,originalName:title+".jpg",blob:selectedNewBlob,pending:true,createdAt:Date.now()});$("#addDialog").close();await loadCustomRecipes();activeCategory="Mind";favoritesOnly=false;showHome(false);
 const synced=await syncLocalRecipe(id);if(!synced)toast(pendingCloudNoticeV1159())
}


const cookbookAI=()=>window.LENA_COOKBOOK_AI_V2;
function puterAvailable(){return !!cookbookAI()?.available()}
function ensurePuterAiSession(){if(!puterAvailable())throw Error("A Cookbook AI kapcsolat nem töltődött be.");return true}
function puterImageErrorMessage(error){return String(error?.message||"A képgenerálás sikertelen.")}
async function updateStudioProviderBadge(){
 const b=$("#studioProviderBadge");if(!b)return;
 b.textContent="ELLENŐRZÉS…";b.classList.remove("provider-ready");b.classList.add("provider-offline");
 try{const r=await cookbookAI().status();if(!r.ready){b.textContent="HELYI MÓD";return}b.textContent="CLOUDFLARE";b.classList.remove("provider-offline");b.classList.add("provider-ready")}catch{b.textContent="HELYI MÓD"}
}
function puterText(resp){return String(resp||"").trim()}
async function puterVisionChat(prompt,file){return cookbookAI().vision(prompt,file)}

function parseRecipeJson(text){
 let s=String(text||"").trim();
 s=s.replace(/^\s*\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`\s*$/,"").trim();
 const first=s.indexOf("{"),last=s.lastIndexOf("}");if(first>=0&&last>first)s=s.slice(first,last+1);
 return JSON.parse(s)
}
function studioQualityIssues(x){
 const issues=[],tw=x.title.split(/\s+/).filter(Boolean).length;
 if(tw<3||tw>9)issues.push("A cím legyen 3–9 szavas, konkrét és étvágygerjesztő.");
 if(/^(csirkés|sertéses|marhás|zöldséges|tésztás|leves|desszert|egytálétel)$/i.test(x.title))issues.push("A cím túl általános.");
 if(x.ingredients.length<4)issues.push("Kevés a hozzávaló.");
 if(x.steps.length<4)issues.push("Kevés az elkészítési lépés.");
 const promptLeak=/\b(szeretnék|szeretnem|ebből|ebbol|valami|legyen|főre szeretnék|fo-re szeretnek|készíts nekem|keszits nekem)\b/i;
 if(x.ingredients.some(v=>promptLeak.test(v)))issues.push("Felhasználói kérés szövege került a hozzávalók közé.");
 if(x.steps.some(v=>promptLeak.test(v)))issues.push("Felhasználói kérés szövege került az elkészítés közé.");
 if(x.ingredients.some(v=>v.length>95))issues.push("Túl hosszú hozzávalósor.");
 return issues
}
function normalizeStudioDraft(d){
 if(!d||typeof d!=="object")throw new Error("A receptválasz nem értelmezhető.");
 const x={
  title:String(d.title||"").replace(/\s+/g," ").trim(),
  category:String(d.category||"Egyébb").replace(/\s+/g," ").trim(),
  servings:String(d.servings||"4 fő").replace(/\s+/g," ").trim(),
  time:String(d.time||"30–40 perc").replace(/\s+/g," ").trim(),
  difficulty:String(d.difficulty||"Könnyű").replace(/\s+/g," ").trim(),
  ingredients:Array.isArray(d.ingredients)?d.ingredients.map(v=>String(v).replace(/\s+/g," ").trim()).filter(Boolean):[],
  steps:Array.isArray(d.steps)?d.steps.map(v=>String(v).replace(/\s+/g," ").trim()).filter(Boolean):[],
  notes:Array.isArray(d.notes)?d.notes.map(v=>String(v).replace(/\s+/g," ").trim()).filter(Boolean):[]
 };
 if(!x.title||!x.ingredients.length||!x.steps.length)throw new Error("A receptválasz hiányos.");
 const issues=studioQualityIssues(x);if(issues.length){const e=new Error("Minőségi ellenőrzés: "+issues.join(" "));e.qualityIssues=issues;throw e}
 return x
}
function dataUrlToBlob(url){
 const m=String(url||"").match(/^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.*)$/);
 if(!m)throw new Error("A képgenerátor nem data URL képet adott vissza.");
 const bin=atob(m[2]),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
 return new Blob([a],{type:m[1]||"image/png"})
}
async function generatedImageBlob(image){
 const src=image&&image.src;if(!src)throw new Error("A képgenerátor nem adott vissza képet.");
 if(String(src).startsWith("data:"))return dataUrlToBlob(src);
 const response=await fetch(src);if(!response.ok)throw new Error("A generált kép nem tölthető le.");
 return response.blob()
}
function studioAiPrompt(userText,currentRecipe=null){
 const categories=allCategories().join(", ");
 const schema='{"title":"...","category":"...","servings":"4 fő","time":"30 perc","difficulty":"Könnyű","ingredients":["..."],"steps":["..."],"notes":["..."]}';
 const taste=tasteContextText();
 let p="Te Léna vagy, a Léna Recepttár magyar receptasszisztense. Készíts pontos, hétköznapi konyhában megbízhatóan elkészíthető receptet. Alapértelmezésben 4 főre tervezz, kivéve ha a felhasználó más adagszámot kér. Tartsd meg a felhasználó által megadott mennyiségeket, adagokat és korlátozásokat. A mennyiségek legyenek konkrétak, az elkészítés sorrendhelyes, 4–9 lépés. A recept CÍME legyen étvágygerjesztő, konkrét és 3–7 szavas: nevezze meg a fő alapanyagot ÉS az ízvilágot/elkészítést/mártást. Tilos az egyszavas vagy semmitmondó cím, például: 'Csirkés', 'Zöldséges', 'Tésztás'. Jó cím például: 'Magyaros tejfölös-paprikás csirkemellragu', 'Krémes fokhagymás-gombás penne'. Válaszolj KIZÁRÓLAG érvényes JSON objektummal, markdown nélkül. Séma: "+schema+". Kategória lehetőleg ezek közül: "+categories+".\n\nSAJÁT ÍZLÉSPROFIL (jelzés, nem merev szabály):\n"+taste+"\n\n";
 if(currentRecipe)p+="Jelenlegi recept:\n"+JSON.stringify(currentRecipe)+"\n\nMódosítási kérés:\n"+userText+"\n\nA teljes frissített receptet add vissza.";
 else p+="Felhasználói kérés:\n"+userText;
 return p
}
async function puterRecipe(prompt,currentRecipe=null){
 const req=studioAiPrompt(prompt,currentRecipe);
 let resp=await cookbookAI().text(req),raw=puterText(resp);
 try{return normalizeStudioDraft(parseRecipeJson(raw))}
 catch(firstQuality){
   console.warn("Studio quality retry",firstQuality);
   const issues=firstQuality.qualityIssues||[firstQuality.message];
   const retry=req+"\n\nFONTOS MINŐSÉGI JAVÍTÁS: Az előző válasz nem ment át az ellenőrzésen. Hibák: "+issues.join(" | ")+
     "\nAz előző válasz: "+raw+
     "\nKészítsd újra a TELJES JSON receptet. Ne ismételd a felhasználó kérőmondatát hozzávalóként. A cím legyen konkrét, természetes magyar receptnév, ne általános jelző.";
   resp=await cookbookAI().text(retry);return normalizeStudioDraft(parseRecipeJson(puterText(resp)))
 }
}
async function puterFoodImage(recipe,kind="hero"){
 const compact=(v,max)=>Array.from(String(v??"").replace(/\s+/gu," ").trim()).slice(0,max).join("");
 const title=compact(recipe.title,100);
 const ingredients=(recipe.ingredients||[]).slice(0,8).map(x=>compact(x,42)).filter(Boolean).join(", ");
 const isSteps=kind==="steps";
 const prompt=isSteps?
   "Six photorealistic cooking stages in a 2 by 3 contact sheet. Dish: "+title+". Ingredients: "+ingredients+". Stages: "+(recipe.steps||[]).slice(0,6).map((s,i)=>(i+1)+": "+compact(s,80)).join("; ")+". Warm rustic kitchen, consistent cookware, no writing or people.":
   "Photorealistic Hungarian food magazine photo. Finished dish: "+title+". Ingredients: "+ingredients+". Rustic kitchen, warm natural side light, centered appetizing dish, no writing or people.";
 return cookbookAI().image(prompt,isSteps?"steps":"hero")
}


let studioFridgeFile=null,studioFridgeUrl=null,studioFridgeIdeas=[];

function fridgeVisionPrompt(){
 return [
  "Te Léna vagy, egy magyar konyhai asszisztens. Elemezd ezt a hűtő-, kamra- vagy alapanyagfotót.",
  "Csak olyan élelmiszert nevezz meg, amely ténylegesen látható vagy a csomagolás alapján ésszerűen azonosítható. Ne találj ki rejtett alapanyagokat.",
  "Az items listába rövid, magyar alapanyagnevek kerüljenek, becsült mennyiséggel csak akkor, ha a képből ésszerűen megállapítható.",
  "Az uncertain listába tedd, amit nem tudsz biztosan azonosítani.",
  "Adj 3 rövid, otthoni receptötletet a látható alapanyagokra építve. A missing listában csak a valószínűleg még szükséges alapanyagok legyenek.",
  "Válaszolj kizárólag JSON-nal ebben a sémában:",
  '{"items":["..."],"uncertain":["..."],"ideas":[{"title":"...","why":"...","missing":["..."]}]}'
 ].join("\n")
}
function cleanFridgeVision(v){
 if(!v||typeof v!=="object")throw new Error("A képelemzés válasza nem értelmezhető.");
 return{
  items:Array.isArray(v.items)?v.items.map(String).map(s=>s.trim()).filter(Boolean):[],
  uncertain:Array.isArray(v.uncertain)?v.uncertain.map(String).map(s=>s.trim()).filter(Boolean):[],
  ideas:Array.isArray(v.ideas)?v.ideas.slice(0,4).map(x=>({title:String(x?.title||"").trim(),why:String(x?.why||"").trim(),missing:Array.isArray(x?.missing)?x.missing.map(String).filter(Boolean):[]})).filter(x=>x.title):[]
 }
}
function renderFridgeIdeas(){
 const box=$("#studioFridgeIdeas");box.innerHTML="";
 if(!studioFridgeIdeas.length){const d=document.createElement("div");d.className="empty-admin";d.textContent="Az alapanyaglista alapján a Recept Studio készít majd javaslatot.";box.appendChild(d);return}
 studioFridgeIdeas.forEach((idea,i)=>{
   const b=document.createElement("button");b.type="button";b.className="fridge-idea";
   const t=document.createElement("b");t.textContent=idea.title;const s=document.createElement("small");
   s.textContent=(idea.why||"Jó kiindulás a felismert alapanyagokból.")+(idea.missing.length?" · Még kellhet: "+idea.missing.join(", "):" · Valószínűleg minden fő alapanyag megvan.");
   b.append(t,s);b.onclick=()=>useFridgeInventory(idea.title);box.appendChild(b)
 })
}
function useFridgeInventory(chosenIdea=""){
 const items=splitLines($("#studioDetectedItems").value);if(!items.length){alert("Nem látok használható alapanyaglistát.");return}
 let p="Ezek az alapanyagok vannak itthon: "+items.join(", ")+". ";
 if(chosenIdea)p+="Ezt szeretném elkészíteni: "+chosenIdea+". ";
 p+="Elsősorban a meglévő alapanyagokat használd, és külön jelezd, ha valami alapvető hozzávaló még szükséges. Adj pontos, teljes receptet.";
 $("#studioPrompt").value=p;studioGenerate()
}
async function analyzeFridgePhoto(file){
 if(!file)return;studioFridgeFile=file;
 if(studioFridgeUrl)URL.revokeObjectURL(studioFridgeUrl);studioFridgeUrl=URL.createObjectURL(file);$("#studioFridgePreview").src=studioFridgeUrl;
 $("#studioFridgeResult").hidden=false;$("#studioDetectedItems").value="";$("#studioFridgeIdeas").innerHTML="";$("#studioUncertain").hidden=true;
 busy(true,"Léna körbenéz a hűtőben…");
 try{
   if(!puterAvailable())throw new Error("A Cookbook képelemző AI nem érhető el.");
   const resp=await puterVisionChat(fridgeVisionPrompt(),file);
   const vision=cleanFridgeVision(parseRecipeJson(puterText(resp)));
   if(!vision.items.length)throw new Error("Nem sikerült biztosan felismerhető alapanyagot találni.");
   $("#studioDetectedItems").value=vision.items.join("\n");studioFridgeIdeas=vision.ideas;renderFridgeIdeas();
   if(vision.uncertain.length){$("#studioUncertain").hidden=false;$("#studioUncertain").textContent="🤔 Bizonytalan felismerés: "+vision.uncertain.join(", ")+" · Ezt érdemes ellenőrizni."}
   $("#studioStatus").textContent="✓ A fotó elemzése elkészült. Ellenőrizd a listát, válassz egy ötletet vagy készíttess receptet az összes felismert alapanyagból."
 }catch(e){
   console.error(e);$("#studioDetectedItems").value="";studioFridgeIdeas=[];renderFridgeIdeas();$("#studioUncertain").hidden=false;$("#studioUncertain").textContent="A képelemzés most nem sikerült: "+e.message;
 }finally{busy(false)}
}

let studioDraft=null,studioPhotoBlob=null,studioPhotoUrl=null,studioProcessBlob=null,studioProcessUrl=null,studioCardPreviewUrl=null,studioEditingId=null,studioImageGenerating=false,studioCardDirty=false;

function studioIcon(category,title){
 const n=norm((category||"")+" "+(title||""));
 if(n.includes("teszta")||n.includes("penne")||n.includes("fus"))return"🍝";
 if(n.includes("leves"))return"🍲";
 if(n.includes("kenyer")||n.includes("pek"))return"🥖";
 if(n.includes("desszert")||n.includes("torta")||n.includes("suti"))return"🍰";
 if(n.includes("salata"))return"🥗";
 return"🥘"
}
function studioCategoryFromPrompt(p){
 const n=norm(p);
 if(/leves|kremleves/.test(n))return"Levesek";
 if(/penne|fusilli|spagetti|teszta|carbonara/.test(n))return"Tészták";
 if(/kenyer|zsemle|pogacsa|focaccia|stangli/.test(n))return"Kenyerek, Pékárú";
 if(/torta|suti|desszert|keksz|golyo/.test(n))return"Desszertek";
 if(/magyaros|paprikas|csirkepaprikas|lecso|fozelek|rakott krumpli|gulyas|porkolt/.test(n))return"Hungarikum";
 return"Egyébb"
}
function studioIngredientCandidates(prompt){
 const n=norm(prompt),out=[];
 function qtyFor(pattern,def){
   const raw=String(prompt||"").replace(/,/g,".");
   const m=raw.match(new RegExp("(\\d+(?:\\.\\d+)?)\\s*(kg|g|dkg|ml|l)?\\s*"+pattern,"i"));
   return m?((m[1]+" "+(m[2]||"")).trim()):def
 }
 if(n.includes("csirkemell"))out.push(qtyFor("csirkemell(?:em|et|ből|bol)?","1 kg")+" csirkemell");
 else if(n.includes("csirk"))out.push(qtyFor("csirk(?:e|ét|et|ebol|éből)?","1 kg")+" csirkehús");
 if(n.includes("paprika")){out.push("2 db húsos paprika");out.push("1,5 ek őrölt pirospaprika")}
 if(n.includes("tejfol"))out.push(qtyFor("tejf[oö]l","400 g")+" tejföl");
 if(n.includes("brokk"))out.push("1 nagy fej brokkoli");
 if(n.includes("cukkini"))out.push("2 közepes cukkini");
 if(n.includes("tejszin"))out.push(qtyFor("tejsz[ií]n","250 ml")+" főzőtejszín");
 if(n.includes("gouda"))out.push("150 g reszelt Gouda");
 if(n.includes("penne"))out.push(qtyFor("penne","500 g")+" penne");
 if(n.includes("fusilli"))out.push(qtyFor("fusilli","500 g")+" fusilli");
 if(n.includes("gomba"))out.push("300 g gomba");
 if(n.includes("rizs"))out.push("300 g rizs");
 if(n.includes("krumpli")||n.includes("burgonya"))out.push("800 g burgonya");
 if(n.includes("paradics"))out.push("400 g paradicsom");
 if(/magyaros|paprikas|tejfol/.test(n)){out.push("1 nagy vöröshagyma");out.push("2 gerezd fokhagyma")}
 if(!out.length)out.push("500 g választott fő hozzávaló");
 if(!out.some(x=>norm(x).includes("olaj")))out.push("2 ek olaj");
 if(!out.some(x=>norm(x).includes("so")))out.push("Só és frissen őrölt bors");
 return [...new Set(out)].slice(0,12)
}
function studioTitleFromPrompt(p,ingredients,category){
 const n=norm(p);
 if(n.includes("csirk")&&n.includes("tejfol")&&n.includes("paprika"))return n.includes("magyaros")?"Magyaros tejfölös-paprikás csirkemellragu":"Tejfölös-paprikás csirkemellragu";
 if(n.includes("csirk")&&n.includes("tejfol"))return"Tejfölös csirkemellragu";
 if(n.includes("csirk")&&n.includes("paprika"))return"Paprikás csirkemellragu";
 if(n.includes("csirk")&&n.includes("brokk"))return n.includes("tejszin")?"Krémes brokkolis csirkemell":"Brokkolis csirkemell serpenyőben";
 if(n.includes("penne")&&n.includes("gomba"))return n.includes("tejszin")?"Krémes gombás penne":"Fokhagymás-gombás penne";
 if(n.includes("fusilli")&&n.includes("brokk")&&n.includes("cukkini"))return"Brokkolis-cukkinis fusilli";
 const names=[];[["csirk","csirkemell"],["brokk","brokkoli"],["cukkini","cukkini"],["gomba","gomba"],["penne","penne"],["fusilli","fusilli"],["rizs","rizs"],["krumpli","burgonya"],["paradics","paradicsom"]].forEach(([k,v])=>{if(n.includes(k))names.push(v)});
 const main=names.slice(0,2).join("–");
 if(main)return (n.includes("magyaros")?"Magyaros ":"")+(n.includes("kremes")||n.includes("tejszin")?"krémes ":"")+main+" egytálétel";
 return category==="Levesek"?"Házi krémleves":category==="Tészták"?"Krémes házi tészta":"Léna házias serpenyős fogása"
}
function studioLocalDraft(prompt){
 const category=studioCategoryFromPrompt(prompt),ingredients=studioIngredientCandidates(prompt),title=studioTitleFromPrompt(prompt,ingredients,category);
 const n=norm(prompt),servings=(n.match(/(\d+)\s*(fo|adag)/)||[])[1];
 let steps=[
   "Készítsd elő és darabold fel a fő hozzávalókat.",
   "Egy nagy serpenyőben vagy lábasban hevítsd fel az olajat, majd kezdd el pirítani a fő hozzávalókat.",
   "Add hozzá a többi hozzávalót, ízesítsd, és közepes lángon főzd össze, amíg minden megfelelően megpuhul.",
   "A végén állítsd be a krémességet és a fűszerezést, majd frissen tálald."
 ];
 if(n.includes("csirk")&&n.includes("tejfol")&&n.includes("paprika")){
   steps=[
    "A csirkemellet vágd nagyobb falatnyi kockákra, a hagymát és a paprikát aprítsd fel.",
    "Az olajon dinszteld üvegesre a hagymát, majd húzd le röviden a tűzről és keverd hozzá az őrölt pirospaprikát.",
    "Add hozzá a csirkemellet, pirítsd körbe, majd tedd bele a paprikát és a fokhagymát.",
    "Sózd, borsozd, önts alá kevés vizet, és fedő alatt párold 15–20 percig, amíg a hús megpuhul.",
    "A tejfölt keverd simára kevés forró szafttal, majd alacsony lángon forgasd a raguhoz. Ne forrald erősen.",
    "Kóstold, igazítsd a fűszerezést, és nokedlivel, rizzsel vagy friss kenyérrel tálald."
   ]
 }
 if(category==="Tészták")steps.splice(0,1,"A tésztát főzd al dentére, és tegyél félre egy kevés főzővizet.");
 if(category==="Levesek"){steps[1]="A hagymás-fűszeres alapon párold át a zöldségeket.";steps[2]="Öntsd fel alaplével, főzd puhára, majd turmixold krémesre."}
 return{title,category,servings:servings?servings+" fő":"4–6 fő",time:n.includes("csirk")&&n.includes("tejfol")?"35–40 perc":"30–35 perc",difficulty:"Könnyű",ingredients,steps,notes:["Helyi tartalék-javaslat, ha az AI szolgáltatás átmenetileg nem érhető el."]}
}
function resetStudio(){
 studioCardDirty=false;studioDraft=null;studioPhotoBlob=null;studioProcessBlob=null;if(studioPhotoUrl){URL.revokeObjectURL(studioPhotoUrl);studioPhotoUrl=null}if(studioProcessUrl){URL.revokeObjectURL(studioProcessUrl);studioProcessUrl=null}if(studioFridgeUrl){URL.revokeObjectURL(studioFridgeUrl);studioFridgeUrl=null}studioFridgeFile=null;studioFridgeIdeas=[];$("#studioHero").style.backgroundImage="";$("#studioHero").classList.remove("has-photo")
 $("#studioPrompt").value="";$("#studioFridgeCamera").value="";$("#studioFridgeGallery").value="";$("#studioFridgeResult").hidden=true;$("#studioDetectedItems").value="";$("#studioFridgeIdeas").innerHTML="";$("#studioUncertain").hidden=true;$("#studioPreview").hidden=true;$("#studioPhotoPreview").hidden=true;$("#studioPhotoPreview").removeAttribute("src");$("#studioPhotoInput").value="";$("#studioExactCardWrap").hidden=true;$("#studioExactCard").removeAttribute("src");setStudioPreviewMode("card");
 $("#studioStatus").textContent="AI-recept és ételfotó a HealthHub-kapcsolaton keresztül.";
 $("#studioCentralSync").checked=true;$("#studioDialogTitle").textContent="✨ Új recept készítése";$("#studioFinalize").textContent="✅ Véglegesítés és mentés"
}
function openStudio(){studioEditingId=null;fillCategoryList();resetStudio();updateStudioProviderBadge();$("#studioDialog").showModal()}
async function recipeStudioSource(r){
 const readable=getReadable(r.id),saved=r.studioData||{};
 return{
  title:r.title,category:r.category,servings:saved.servings||recipeServingText(r.id,readable)||"4 fő",time:saved.time||"30–40 perc",difficulty:saved.difficulty||"Könnyű",
  ingredients:(saved.ingredients&&saved.ingredients.length?saved.ingredients:readable.ingredients)||[],
  steps:(saved.steps&&saved.steps.length?saved.steps:readable.steps)||[],
  notes:(saved.notes&&saved.notes.length?saved.notes:readable.notes)||[]
 }
}
async function loadStudioArtwork(r){
 let hero=null,process=null;
 if(r.localCustom){const row=await dbGet(r.id);hero=row&&row.heroBlob;process=row&&row.processBlob}
 else if(r.central){
  const own=r.storage==='supabase',legacy=!own&&puterCloudReady()&&puter.auth.isSignedIn()&&await canCloudIOV1159();
  if(own||legacy){
   if(r.heroPath)try{hero=own?await HH_OWN_RECIPE_CLOUD_V1.download(r.heroPath):await puter.fs.read(r.heroPath)}
    catch(e){console.warn('Recept címlapkép nem tölthető be',e)}
   if(r.processPath)try{process=own?await HH_OWN_RECIPE_CLOUD_V1.download(r.processPath):await puter.fs.read(r.processPath)}
    catch(e){console.warn('Recept lépésképek nem tölthetők be',e)}
  }
 }
 studioPhotoBlob=hero||null;studioProcessBlob=process||null;
 if(studioPhotoBlob){studioPhotoUrl=URL.createObjectURL(studioPhotoBlob);$("#studioPhotoPreview").src=studioPhotoUrl;$("#studioPhotoPreview").hidden=false;$("#studioHero").style.backgroundImage='linear-gradient(rgba(0,0,0,.08),rgba(0,0,0,.42)),url("'+studioPhotoUrl+'")';$("#studioHero").classList.add("has-photo")}
}
// Card files remain user-editable on every recipe, including GitHub base cards and PDFs.
async function recipeCardSourceBlob(r){
 if(!r)throw new Error("A recept nem található.");
 const local=await dbGet(r.id);
 if(local?.blob)return local.blob;
 if(!r.file)throw new Error("Nem található az eredeti receptkártya.");
 const res=await fetch(r.file);
 if(!res.ok)throw new Error("Az eredeti receptkártya nem olvasható ("+res.status+").");
 return res.blob();
}
async function replaceCurrentCardImage(file){
 const id=currentId,r=id?getRecipe(id):null;
 if(!r||!file)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)){alert("PNG, JPG vagy WebP képet válassz.");return}
 if(file.size>15*1024*1024){alert("A kép legfeljebb 15 MB lehet.");return}
 busy(true,"Eredeti képes receptkártya helyi mentése…");
 try{
   const previous=await dbGet(id),readable=previous?.readable||getReadable(id);
   await dbPut({
     id,title:r.title,category:r.category,blob:file,mime:file.type,
     originalName:file.name||r.title+".png",heroBlob:previous?.heroBlob||null,
     processBlob:previous?.processBlob||null,pending:true,localOverride:false,
     createdAt:previous?.createdAt||r.createdAt||Date.now(),
     readable,studioData:previous?.studioData||r.studioData||null,
     studio:!!(previous?.studio||r.studioData),
     youtubeId:String(r.youtubeId||previous?.youtubeId||"")
   });
   const synced=await syncLocalRecipe(id,{silent:true,refresh:false});
   if(synced)await loadSharedRecipes(true);
   await loadCustomRecipes();
   renderHome();openRecipe(id,false);
   toast(synced?"☁ Az új receptkártya a HealthHub-felhőben mentve és visszaellenőrizve.":pendingCloudNoticeV1159());
 }catch(e){
   console.error(e);alert("A képkártya mentése nem sikerült: "+(e.message||e))
 }finally{busy(false)}
}
async function openCurrentRecipeInStudio(){
 if(!currentId)return;const r=getRecipe(currentId);if(!r)return;const source=await recipeStudioSource(r);
 $("#editDialog").close();fillCategoryList();resetStudio();studioEditingId=r.id;studioDraft=source;await loadStudioArtwork(r);studioFillEditor();$("#studioPreview").hidden=false;renderStudioPreview();
 $("#studioDialogTitle").textContent="🎨 Recept szerkesztése";$("#studioFinalize").textContent="☁ Mentés a felhőbe";$("#studioCentralSync").checked=true;updateStudioProviderBadge();
 $("#studioStatus").textContent="A meglévő képes kártya változatlan marad. A Kártya frissítése gombbal újragenerálható, vagy a receptoldalon a Kártyakép cseréje gombbal pontosan feltölthető.";
 if(r.mime!=="application/pdf"){$("#studioExactCard").src=r.file;$("#studioExactCardWrap").hidden=false}else $("#studioExactCardWrap").hidden=true;
 $("#studioDialog").showModal()
}
function studioPullEditor(){
 if(!studioDraft)return null;
 studioDraft.title=$("#studioTitle").value.trim()||studioDraft.title;
 studioDraft.category=$("#studioCategory").value.trim()||studioDraft.category;
 studioDraft.servings=$("#studioServings").value.trim()||studioDraft.servings;
 studioDraft.time=$("#studioTime").value.trim()||studioDraft.time;
 studioDraft.ingredients=splitLines($("#studioIngredients").value);
 studioDraft.steps=splitLines($("#studioSteps").value);
 studioDraft.notes=splitLines($("#studioNotes").value);
 return studioDraft
}
function studioFillEditor(){
 const d=studioDraft;if(!d)return;
 $("#studioTitle").value=d.title;$("#studioCategory").value=d.category;$("#studioServings").value=d.servings;$("#studioTime").value=d.time;
 $("#studioIngredients").value=d.ingredients.join("\n");$("#studioSteps").value=d.steps.join("\n");$("#studioNotes").value=(d.notes||[]).join("\n")
}
function setStudioPreviewMode(mode){
 const card=mode!=="readable";$("#studioCardPanel").hidden=!card;$("#studioReadablePreview").hidden=card;
 $("#studioCardTab").classList.toggle("active",card);$("#studioReadableTab").classList.toggle("active",!card)
}
function renderStudioReadablePreview(d){
 $("#studioReadableTitle").textContent=d.title;$("#studioReadableMeta").innerHTML="";
 [d.category,d.servings,d.time,d.difficulty].filter(Boolean).forEach(v=>{const s=document.createElement("span");s.textContent=v;$("#studioReadableMeta").appendChild(s)});
 $("#studioReadableIngredients").innerHTML="";d.ingredients.forEach(v=>{const row=document.createElement("label");row.className="ingredient-row";const cb=document.createElement("input");cb.type="checkbox";cb.disabled=true;const s=document.createElement("span");s.textContent=v;row.append(cb,s);$("#studioReadableIngredients").appendChild(row)});
 $("#studioReadableSteps").innerHTML="";d.steps.forEach(v=>{const li=document.createElement("li");li.textContent=v;$("#studioReadableSteps").appendChild(li)});
 const notes=d.notes||[];$("#studioReadableNotes").innerHTML="";$("#studioReadableNotesBox").hidden=!notes.length;notes.forEach(v=>{const p=document.createElement("p");p.textContent=v;$("#studioReadableNotes").appendChild(p)})
}
function renderStudioPreview(){
 const d=studioPullEditor()||studioDraft;if(!d)return;
 $("#studioPreviewTitle").textContent=d.title;$("#studioPreviewCategory").textContent=d.category;
 $("#studioHeroEmoji").textContent=studioIcon(d.category,d.title);
 $("#studioPreviewMeta").innerHTML="";
 [d.servings,d.time,d.difficulty].filter(Boolean).forEach(x=>{const s=document.createElement("span");s.textContent=x;$("#studioPreviewMeta").appendChild(s)});
 $("#studioPreviewIngredients").innerHTML="";d.ingredients.slice(0,8).forEach(x=>{const li=document.createElement("li");li.textContent=x;$("#studioPreviewIngredients").appendChild(li)});
 $("#studioPreviewSteps").innerHTML="";d.steps.slice(0,4).forEach(x=>{const li=document.createElement("li");li.textContent=x;$("#studioPreviewSteps").appendChild(li)});
 renderStudioReadablePreview(d)
}
async function studioGenerate(){
 const prompt=$("#studioPrompt").value.trim();if(!prompt){alert("Írd le, milyen receptet szeretnél.");return}
 busy(true,"Léna receptjavaslatot készít…");
 try{
   studioDraft=await puterRecipe(prompt);
   $("#studioStatus").textContent="✓ AI receptjavaslat elkészült. Finomíthatod, generálhatsz hozzá ételfotót, majd véglegesítheted.";
 }catch(e){
   console.error(e);studioDraft=studioLocalDraft(prompt);
   $("#studioStatus").textContent="⚠ AI hívás most nem sikerült ("+e.message+"). Helyi prototípus-javaslatot mutatok helyette.";
 }
 studioFillEditor();$("#studioPreview").hidden=false;renderStudioPreview();$("#studioPreview").scrollIntoView({behavior:"smooth",block:"start"});busy(false);studioRenderExactCard()
}
async function studioRefine(){
 if(!studioDraft)return;studioPullEditor();const q=$("#studioRefineText").value.trim(),n=norm(q);if(!q)return;
 busy(true,"Léna finomítja a receptet…");
 try{
   studioDraft=await puterRecipe(q,studioDraft);studioFillEditor();renderStudioPreview();$("#studioRefineText").value="";toast("✓ Recept finomítva.");return
 }catch(e){console.error(e);toast("AI finomítás most nem sikerült, helyi módosítást alkalmazok.")}
 finally{busy(false)}
 const mult=(n.match(/(\d+)\s*(fo|adag)/)||[])[1];if(mult)studioDraft.servings=mult+" fő";
 if(n.includes("csipos")&&!studioDraft.ingredients.some(x=>norm(x).includes("chili")))studioDraft.ingredients.push("Chilipehely ízlés szerint");
 if(n.includes("laktozmentes"))studioDraft.ingredients=studioDraft.ingredients.map(x=>x.replace(/tejszín/gi,"laktózmentes tejszín").replace(/gouda/gi,"laktózmentes Gouda"));
 const pen=(n.match(/(\d+)\s*g\s*penne/)||[])[1];if(pen){const i=studioDraft.ingredients.findIndex(x=>norm(x).includes("penne"));if(i>=0)studioDraft.ingredients[i]=pen+" g penne";else studioDraft.ingredients.unshift(pen+" g penne")}
 if(n.includes("gyors"))studioDraft.time="20–25 perc";
 studioDraft.notes=(studioDraft.notes||[]).concat("Finomítási kérés: "+q);
 studioFillEditor();renderStudioPreview();$("#studioRefineText").value=""
}
async function studioGenerateImage(options={}){
 const photoOnly=options.photoOnly===true;
 if(!studioDraft||studioImageGenerating)return;studioPullEditor();
 studioImageGenerating=true;$("#studioStatus").textContent="⏳ A Golden címlapkép generálása elindult…";
 busy(true,"Cookbook AI előkészítése…");
 try{
   ensurePuterAiSession();busy(true,"Golden címlapkép generálása…");
   const raw=await puterFoodImage(studioDraft,"hero");studioPhotoBlob=await processImage(raw);studioCardDirty=true;
   if(studioPhotoUrl)URL.revokeObjectURL(studioPhotoUrl);studioPhotoUrl=URL.createObjectURL(studioPhotoBlob);
   $("#studioPhotoPreview").src=studioPhotoUrl;$("#studioPhotoPreview").hidden=false;
   $("#studioHero").style.backgroundImage='linear-gradient(rgba(0,0,0,.08),rgba(0,0,0,.42)),url("'+studioPhotoUrl+'")';$("#studioHero").classList.add("has-photo");
   if(photoOnly){await studioRenderExactCard();$("#studioStatus").textContent="✓ Új ételfotó elkészült. Ellenőrizd az előnézetet, majd mentsd, ha tetszik.";toast("✓ Új ételfotó elkészült.");return}
   $("#studioStatus").textContent="⏳ A címlapkép elkészült, készülnek a részletes lépésillusztrációk…";
   busy(true,"Hat részletes lépésillusztráció készítése…");
   try{const stepsRaw=await puterFoodImage(studioDraft,"steps");studioProcessBlob=await processImage(stepsRaw);if(studioProcessUrl)URL.revokeObjectURL(studioProcessUrl);studioProcessUrl=URL.createObjectURL(studioProcessBlob)}
   catch(stepError){console.warn("A lépésillusztrációk külön generálása nem sikerült; a korábbi képsor megmarad",stepError)}
   await studioRenderExactCard();$("#studioStatus").textContent="✓ Golden címlapkép és részletes kártya elkészült.";toast("✓ Golden címlapkép és részletes kártya elkészült.")
 }catch(e){const message=puterImageErrorMessage(e);console.error(e);$("#studioStatus").textContent="⚠ A képgenerálás nem sikerült: "+message;alert("A képgenerálás nem sikerült: "+message)}finally{studioImageGenerating=false;busy(false)}
}
async function studioHandlePhoto(file){
 if(!file)return;busy(true,"Ételfotó előkészítése…");try{studioPhotoBlob=await processImage(file);studioCardDirty=true;studioProcessBlob=null;if(studioProcessUrl){URL.revokeObjectURL(studioProcessUrl);studioProcessUrl=null}if(studioPhotoUrl)URL.revokeObjectURL(studioPhotoUrl);studioPhotoUrl=URL.createObjectURL(studioPhotoBlob);$("#studioPhotoPreview").src=studioPhotoUrl;$("#studioPhotoPreview").hidden=false;$("#studioHero").style.backgroundImage='linear-gradient(rgba(0,0,0,.08),rgba(0,0,0,.42)),url("'+studioPhotoUrl+'")';$("#studioHero").classList.add("has-photo")}catch(e){console.error(e);alert("A kép feldolgozása nem sikerült.");busy(false);return}busy(false);await studioRenderExactCard()
}
async function studioRenderExactCard(){
 if(!studioDraft)return;const d=studioPullEditor();busy(true,"Golden kártya előnézet készítése…");
 try{
   const blob=await studioCardBlob(d);if(studioCardPreviewUrl)URL.revokeObjectURL(studioCardPreviewUrl);studioCardPreviewUrl=URL.createObjectURL(blob);
   $("#studioExactCard").src=studioCardPreviewUrl;$("#studioExactCardWrap").hidden=false;setStudioPreviewMode("card");$("#studioExactCardWrap").scrollIntoView({behavior:"smooth",block:"nearest"})
 }catch(e){console.error(e);toast("Kártyaelőnézet hiba: "+e.message)}finally{if(!studioImageGenerating)busy(false)}
}
function canvasTextTokens(ctx,text,maxWidth){
 const tokens=[];
 String(text||"").trim().split(/\s+/).filter(Boolean).forEach(word=>{
   const pieces=word.match(/[^-]+-?/g)||[word];
   pieces.forEach((piece,pieceIndex)=>{
     let chunk="",chunkIndex=0;
     [...piece].forEach(ch=>{
       const test=chunk+ch;
       if(chunk&&ctx.measureText(test).width>maxWidth){tokens.push({text:chunk,attach:pieceIndex>0||chunkIndex>0});chunk=ch;chunkIndex++}
       else chunk=test
     });
     if(chunk)tokens.push({text:chunk,attach:pieceIndex>0||chunkIndex>0})
   })
 });
 return tokens
}
function canvasTextLines(ctx,text,maxWidth){
 const lines=[];let line="";
 canvasTextTokens(ctx,text,maxWidth).forEach(token=>{
   const separator=line&&!token.attach?" ":"",test=line+separator+token.text;
   if(line&&ctx.measureText(test).width>maxWidth){lines.push(line);line=token.text}else line=test
 });
 if(line)lines.push(line);return lines
}
function canvasWrap(ctx,text,x,y,maxWidth,lineHeight,maxLines){
 const lines=canvasTextLines(ctx,text,maxWidth),visible=maxLines?lines.slice(0,maxLines):lines;
 visible.forEach(line=>{ctx.fillText(line,x,y);y+=lineHeight});return y
}
function drawGoldenTitle(ctx,text,x,y,maxWidth,maxHeight){
 let size=60,lineHeight=62,lines=[];
 for(;size>=34;size-=2){
   ctx.font=`900 ${size}px Georgia`;lineHeight=Math.round(size*1.04);lines=canvasTextLines(ctx,String(text||"").toUpperCase(),maxWidth);
   if(lines.length<=4&&size+(Math.max(0,lines.length-1)*lineHeight)<=maxHeight)break
 }
 lines.slice(0,4).forEach(line=>{ctx.fillText(line,x,y);y+=lineHeight});return y
}
function roundRectPath(ctx,x,y,w,h,r){
 const rr=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+rr,y);ctx.arcTo(x+w,y,x+w,y+h,rr);ctx.arcTo(x+w,y+h,x,y+h,rr);ctx.arcTo(x,y+h,x,y,rr);ctx.arcTo(x,y,x+w,y,rr);ctx.closePath()
}
function fillRound(ctx,x,y,w,h,r,fill){roundRectPath(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill()}
function strokeRound(ctx,x,y,w,h,r,stroke,width=1){roundRectPath(ctx,x,y,w,h,r);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
function canvasChip(ctx,text,x,y,padX=18){
 ctx.font="900 21px Arial";const w=ctx.measureText(text).width+padX*2;fillRound(ctx,x,y-30,w,42,21,"rgba(255,255,255,.90)");ctx.fillStyle="#234637";ctx.fillText(text,x+padX,y);return w
}
function ingredientEmoji(text){
 const n=norm(text||"");
 if(n.includes("brokk"))return"🥦";if(n.includes("cukkini"))return"🥒";if(n.includes("paradics"))return"🍅";
 if(n.includes("paprika"))return"🫑";if(n.includes("hagyma"))return"🧅";if(n.includes("fokhagy"))return"🧄";
 if(n.includes("sajt"))return"🧀";if(n.includes("csirk"))return"🍗";if(n.includes("krumpli")||n.includes("burgonya"))return"🥔";
 if(n.includes("gomba"))return"🍄";if(n.includes("citrom"))return"🍋";if(n.includes("rizs"))return"🍚";
 return"🌿"
}
function drawCover(ctx,bm,x,y,w,h,focusX=.5,focusY=.5){
 const scale=Math.max(w/bm.width,h/bm.height),dw=bm.width*scale,dh=bm.height*scale;
 const dx=x-(dw-w)*focusX,dy=y-(dh-h)*focusY;ctx.drawImage(bm,dx,dy,dw,dh)
}
function magazineStepPhoto(ctx,processBm,heroBm,x,y,w,h,index){
 ctx.save();roundRectPath(ctx,x,y,w,h,18);ctx.clip();
 if(processBm){
  const cols=2,rows=3,cw=processBm.width/cols,ch=processBm.height/rows,sx=(index%cols)*cw,sy=Math.floor(index/cols)*ch;
  ctx.drawImage(processBm,sx,sy,cw,ch,x,y,w,h)
 }
 else if(heroBm){const fx=[.15,.35,.55,.75,.45,.65][index%6],fy=[.25,.45,.65,.35,.55,.75][index%6];drawCover(ctx,heroBm,x,y,w,h,fx,fy)}
 else{const g=ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,"#e3e8db");g.addColorStop(1,"#f1dfc9");ctx.fillStyle=g;ctx.fillRect(x,y,w,h)}
 ctx.restore();strokeRound(ctx,x,y,w,h,18,"#d8d2c6",2)
}
async function studioLegacyCardBlobV1(d){
 const c=document.createElement("canvas");c.width=1200;c.height=1840;const x=c.getContext("2d");
 const cream="#f7f1e5",ink="#2b241f",green="#355f38",green2="#234c2b",line="#cdbda7",muted="#6f6258";
 x.fillStyle=cream;x.fillRect(0,0,c.width,c.height);
 let bm=null,processBm=null;if(studioPhotoBlob)bm=await createImageBitmap(studioPhotoBlob,{imageOrientation:"from-image"});if(studioProcessBlob)processBm=await createImageBitmap(studioProcessBlob,{imageOrientation:"from-image"});

 // FELSŐ MAGAZIN FEJLÉC — a klasszikus Fusilli Golden Standard arányai.
 x.fillStyle="#fffaf0";x.fillRect(0,0,1200,530);
 if(bm){
   x.save();x.beginPath();x.moveTo(600,0);x.quadraticCurveTo(650,130,610,260);x.quadraticCurveTo(570,400,640,530);x.lineTo(1200,530);x.lineTo(1200,0);x.closePath();x.clip();
   drawCover(x,bm,535,-5,690,540,.52,.48);x.restore()
 }else{
   const g=x.createLinearGradient(590,0,1200,530);g.addColorStop(0,"#e2e9d9");g.addColorStop(1,"#d4c39f");x.fillStyle=g;x.fillRect(590,0,610,530)
 }
 x.fillStyle=green;x.font="900 27px Arial";canvasWrap(x,(d.category||"LÉNA RECEPT").toUpperCase(),32,55,535,28,2);
 x.fillStyle=ink;drawGoldenTitle(x,d.title,30,122,535,184);

 // zöld szalag
 const ribbonY=315;fillRound(x,30,ribbonY,535,58,7,green);
 x.fillStyle="#fff";x.font="900 21px Arial";x.fillText("RÉSZLETESEN ILLUSZTRÁLT RECEPT",52,ribbonY+37);
 x.fillStyle="#7d4e3b";x.font="700 17px Arial";x.fillText("LÉNA RECEPTTÁR · GOLDEN STANDARD",32,394);

 // meta ikon sor
 fillRound(x,28,410,540,110,14,"#fffdf8");strokeRound(x,28,410,540,110,14,line,2);
 const metas=[["👥",d.servings||"4 fő","ADAG"],["⏱",d.time||"30 perc","IDŐ"],["🍲",d.difficulty||"Könnyű","FŐZÉS"],["🍳",d.category||"Recept","STÍLUS"]];
 const cellW=540/4;metas.forEach((m,i)=>{
   const cx=28+i*cellW;if(i)x.fillStyle="#d9cec0",x.fillRect(cx,423,2,82);
   x.textAlign="center";x.font="27px serif";x.fillText(m[0],cx+cellW/2,441);
   x.fillStyle=ink;x.font="900 15px Arial";canvasWrap(x,m[1],cx+cellW/2,466,cellW-24,17,2);
   x.fillStyle=muted;x.font="900 11px Arial";x.fillText(m[2],cx+cellW/2,509);x.textAlign="left"
 });

 // ALSÓ RÉSZ 3 OSZLOP: HOZZÁVALÓ / KÉPSOR / LÉPÉSEK
 const top=570,leftX=20,leftW=300,photoX=338,photoW=305,rightX=662,rightW=518,bodyH=970;
 fillRound(x,leftX,top,leftW,bodyH,18,"#fffaf2");strokeRound(x,leftX,top,leftW,bodyH,18,line,2);
 fillRound(x,rightX,top,rightW,bodyH,18,"#fffaf2");strokeRound(x,rightX,top,rightW,bodyH,18,line,2);

 fillRound(x,leftX+14,top-26,205,52,8,green);x.fillStyle="#fff";x.font="900 20px Arial";x.fillText("HOZZÁVALÓK",leftX+32,top+8);
 fillRound(x,rightX+14,top-26,390,52,8,green);x.fillStyle="#fff";x.font="900 20px Arial";x.fillText("ELKÉSZÍTÉS LÉPÉSRŐL LÉPÉSRE",rightX+32,top+8);

 // hozzávalók
 let iy=625;x.font="19px Arial";
 d.ingredients.slice(0,16).forEach(v=>{
   if(iy>1400)return;
   x.fillStyle=green;x.beginPath();x.arc(leftX+26,iy-6,5,0,Math.PI*2);x.fill();
   x.fillStyle=ink;x.font="19px Arial";iy=canvasWrap(x,v,leftX+43,iy,leftW-58,25,2)+6
 });

 // dekoratív alapanyag ikonok
 const deco=d.ingredients.slice(0,4).map(ingredientEmoji);x.font="53px serif";let ex=leftX+26;deco.forEach(e=>{x.fillText(e,ex,1502);ex+=64});

 // középső képsor
 const ph=142,gap=15;for(let i=0;i<6;i++){const py=top+34+i*(ph+gap);magazineStepPhoto(x,processBm,bm,photoX,py,photoW,ph,i)}

 // lépések — hat, a képsorral pontosan egy vonalba rendezett blokk.
 d.steps.slice(0,6).forEach((v,i)=>{
   const sy=top+34+i*(ph+gap);
   fillRound(x,rightX+18,sy+10,38,38,9,green);x.fillStyle="#fff";x.font="900 20px Arial";x.textAlign="center";x.fillText(String(i+1),rightX+37,sy+37);x.textAlign="left";
   x.fillStyle=ink;x.font="19px Arial";canvasWrap(x,v,rightX+70,sy+32,rightW-92,25,4);
   if(i<5){x.fillStyle="#ddcfbd";x.fillRect(rightX+70,sy+ph+7,rightW-92,1)}
 });

 // Golden Standard alsó információs kártyák
 const notes=(d.notes||[]).filter(Boolean);
 const bottomY=1575,bottomH=188,bottoms=[
  {x:20,w:365,title:"💡 LÉNA TIPP",text:notes[0]||"Kóstolás után, közvetlenül tálalás előtt igazítsd véglegesre a fűszerezést."},
  {x:402,w:386,title:"✨ VARIÁCIÓK",text:notes[1]||"A fő alapanyagokat azonos arányban szezonális változatra is cserélheted."},
  {x:805,w:375,title:"🧊 TÁROLÁS",text:notes[2]||"Hűtőben, jól záródó dobozban 2–3 napig tartható. Újramelegítéskor adj hozzá kevés vizet."}
 ];
 bottoms.forEach(b=>{fillRound(x,b.x,bottomY,b.w,bottomH,16,"#fffaf2");strokeRound(x,b.x,bottomY,b.w,bottomH,16,line,2);x.fillStyle=green2;x.font="900 18px Arial";x.fillText(b.title,b.x+18,bottomY+34);x.fillStyle=ink;x.font="17px Arial";canvasWrap(x,b.text,b.x+18,bottomY+69,b.w-36,23,4)});
 x.strokeStyle="#d8cab6";x.lineWidth=2;x.beginPath();x.moveTo(28,1792);x.lineTo(1172,1792);x.stroke();
 x.fillStyle="#9a4b3d";x.font="18px Georgia";x.textAlign="center";x.fillText("♡ Jó étvágyat kívánunk! Léna Recepttár · Golden Standard ♡",600,1822);x.textAlign="left";
 if(bm)bm.close();if(processBm)processBm.close();
 return await new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error("Kártyagenerálási hiba")),"image/jpeg",.95))
}
/* Deterministic Golden Master archival summary; all full text remains in studioData/readable. */
async function studioCardBlob(d){
 const c=document.createElement("canvas");c.width=1080;c.height=2340;
 const x=c.getContext("2d"),bg="#101610",gold="#c0a266",cream="#fff4df",body="#f3e7d1";
 x.fillStyle=bg;x.fillRect(0,0,c.width,c.height);
 x.fillStyle=gold;x.font="700 24px Arial";x.textAlign="center";x.fillText("LÉNA RECEPTTÁR · GOLDEN MASTER",540,55);x.textAlign="left";
 const artX=32,artY=82,artW=1016,artH=642;
 let bm=null;
 try{
  if(studioPhotoBlob)bm=await createImageBitmap(studioPhotoBlob,{imageOrientation:"from-image"});
  x.save();roundRectPath(x,artX,artY,artW,artH,30);x.clip();
  if(bm)drawCover(x,bm,artX,artY,artW,artH);
  else{
   const grad=x.createLinearGradient(0,artY,0,artY+artH);grad.addColorStop(0,"#303a28");grad.addColorStop(1,"#171e14");x.fillStyle=grad;x.fillRect(artX,artY,artW,artH);
   x.textAlign="center";x.fillStyle=gold;x.font="120px Georgia";x.fillText("❧",540,artY+320);x.font="700 26px Arial";x.fillText("ÉTELFOTÓ NÉLKÜL",540,artY+400);x.textAlign="left";
  }
  x.restore();strokeRound(x,artX,artY,artW,artH,30,gold,2);
 }finally{if(bm)bm.close()}
 let titleSize=56,lines=[];
 for(;titleSize>=28;titleSize-=2){x.font="700 "+titleSize+"px Georgia";lines=canvasTextLines(x,d.title,980);if(lines.length<=3)break}
 x.fillStyle=cream;x.textAlign="center";lines.slice(0,3).forEach((line,i)=>x.fillText(line,540,770+i*titleSize*1.08));x.textAlign="left";
 fillRound(x,32,930,1016,94,22,"#20251b");strokeRound(x,32,930,1016,94,22,gold,2);
 [d.servings,d.time,d.difficulty].forEach((v,i)=>{x.fillStyle=cream;x.font="700 27px Arial";x.textAlign="center";const val=String(v||"–");const arr=canvasTextLines(x,val,300);arr.slice(0,2).forEach((s,j)=>x.fillText(s,32+1016*(i+.5)/3,975+j*29));x.textAlign="left"});
 function panel(title,items,y,h,ordered){
  fillRound(x,32,y,1016,h,25,"#20251b");strokeRound(x,32,y,1016,h,25,"#887242",2);
  x.font="700 39px Georgia";x.fillStyle=cream;x.fillText(title,62,y+55);
  x.font="26px Arial";x.fillStyle=body;
  let yy=y+108,shown=0;const limit=y+h-55;
  for(let i=0;i<items.length;i++){
   const line=(ordered?(i+1)+". ":"• ")+String(items[i]),ls=canvasTextLines(x,line,948);
   if(yy+(ls.length-1)*34>limit)break;
   ls.forEach(v=>{x.fillText(v,65,yy);yy+=34});yy+=10;shown++;
  }
  if(shown<items.length){x.fillStyle=gold;x.font="700 22px Arial";x.fillText("+"+(items.length-shown)+" · Teljes lista a receptnézetben",65,y+h-20)}
 }
 panel("◇ Hozzávalók",d.ingredients||[],1048,475,false);
 panel("♨ Elkészítés",d.steps||[],1544,556,true);
 fillRound(x,32,2120,1016,135,22,"#20291d");strokeRound(x,32,2120,1016,135,22,gold,2);
 x.fillStyle=cream;x.font="700 28px Georgia";x.fillText("Nutri Info",60,2160);
 x.font="23px Arial";x.fillStyle=gold;
 ["Energia","Fehérje","Szénhidrát","Zsír","Rost"].forEach((v,i)=>{x.textAlign="center";x.fillText(v,32+1016*(i+.5)/5,2202);x.fillText("–",32+1016*(i+.5)/5,2234)});x.textAlign="center";
 x.fillStyle=gold;x.font="20px Arial";x.fillText("Teljes recept és aktuális Nutri Info a Léna Recepttárban",540,2305);x.textAlign="left";
 return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(new Error("Kártyagenerálási hiba")),"image/jpeg",.92));
}
async function studioFinalize(){
 let savedId=null;
 if(!studioDraft)return;const d=studioPullEditor();if(!d.title||!d.category||!d.ingredients.length||!d.steps.length){alert("A véglegesítéshez kell cím, kategória, hozzávaló és elkészítés.");return}
 // Generate and preserve the Golden card locally before attempting cloud sync.
 busy(true,"Golden kártya készítése és helyi mentés…");
 try{
   const editing=studioEditingId,previous=editing?await dbGet(editing):null,id=editing||newId(),existingYoutubeId=editing?String(getRecipe(id)?.youtubeId||previous?.youtubeId||""):"",readable={status:"verified",source:"studio_golden_v2",ingredients:d.ingredients,steps:d.steps,notes:[d.servings+" · "+d.time+" · "+d.difficulty].concat(d.notes||[]),updatedAt:new Date().toISOString()};
   const blob=editing&&!studioCardDirty?await recipeCardSourceBlob(getRecipe(id)):await studioCardBlob(d);
   const wasCentral=!!(editing&&getRecipe(id)?.central);
   await dbPut({id,title:d.title,category:d.category,originalName:editing&&!studioCardDirty?(getRecipe(id)?.originalName||d.title+".png"):d.title+".jpg",blob,mime:blob.type||"image/jpeg",heroBlob:studioPhotoBlob||null,processBlob:studioProcessBlob||null,pending:true,localOverride:false,createdAt:previous?.createdAt||getRecipe(id)?.createdAt||Date.now(),readable,studio:true,studioData:{title:d.title,category:d.category,servings:d.servings,time:d.time,difficulty:d.difficulty,ingredients:d.ingredients,steps:d.steps,notes:d.notes||[]},youtubeId:existingYoutubeId});
   savedId=id;
   const earlierReadable=editing?getReadable(id):null;
   const ingredientsChanged=!!editing&&(
    JSON.stringify((earlierReadable?.ingredients||[]).map(x=>String(x).trim()))!==JSON.stringify(d.ingredients.map(x=>String(x).trim()))||
    (getNutrition(id)?.servings&&getNutrition(id).servings!==d.servings)
   );
   setReadable(id,readable);const meta=getMeta(id);meta.title=d.title;meta.category=d.category;meta.deleted=false;meta.updatedAt=new Date().toISOString();setMeta(id,meta);await saveRecipeMetaCloud(id,meta);
   const synced=await syncLocalRecipe(id,{silent:true,refresh:false});
   if(synced)await loadSharedRecipes(true);
   await loadCustomRecipes();$("#studioDialog").close();activeCategory="Mind";favoritesOnly=false;
   if(editing){renderHome();history.replaceState({view:"recipe",id},"","#recipe="+encodeURIComponent(id));openRecipe(id,false)}else showHome(false);
   const nutriStandard=window.LENA_NUTRI_STANDARD_V1155;
   let nutriResult=null;
   if(nutriStandard?.afterGoldenSave){
    if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
     nutriResult={ok:false,reason:'A recept helyben mentve. A Nutri Info felhőmentéséhez HealthHub-belépés kell.'};
    }else{
     busy(true,'🥗 Golden Standard Nutri Info automatikus számítása…');
     try{nutriResult=await nutriStandard.afterGoldenSave(id,{ingredientsChanged})}
     catch(e){nutriResult={ok:false,reason:String(e?.message||e)}}
    }
   }
   const savedMessage=synced?'☁ Recept és Golden kártya felhőben mentve.':pendingCloudNoticeV1159();
   toast(savedMessage+(nutriResult?.ok?' 🥗 Nutri Info kész.':nutriResult?.ok===false?' ⚠️ Nutri Info pótlásra vár.':''));
   if(nutriResult?.ok===false){
    const label=$("#nutriAutoStatusV1155");
    if(label)label.textContent='⚠️ A Golden kártya mentve, de a Nutri Info még hiányzik: '+nutriResult.reason;
    console.warn('Golden nutrition pending for recipe '+id+': '+nutriResult.reason);
   }
   studioEditingId=null;return id
 }catch(e){console.error(e);alert(savedId?"A recept helyben mentve. Ellenőrizd a szinkronizálást.":"A recept mentése nem sikerült: "+e.message);return savedId}finally{busy(false)}
}

async function updateCloudStatus(){
 const s=$("#cloudAccountStatus");if(!s)return;
 try{
   if(await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
     const u=await HH_OWN_RECIPE_CLOUD_V1.user();
     s.textContent='✓ HealthHub saját tárhely csatlakoztatva'+(u.email?' · '+u.email:'');
     return;
   }
 }catch(e){console.warn('HealthHub tárolókapcsolat nem elérhető',e)}
 s.textContent='Nincs aktív HealthHub-belépés. A helyi receptmentés ettől függetlenül működik.';
}
async function openSyncSettings(){
 if($("#adminDialog").open)$("#adminDialog").close();
 $("#syncDialog").showModal();await updateCloudStatus();
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.())await syncPendingToCloud();
}
function cloudSignIn(forcePick=false){
 // Keep the user in Recept Stúdió; account switching validates new credentials
 // before replacing the existing HealthHub session.
 const form=$("#syncLoginFormV1164"),feedback=$("#syncLoginStateV1164");
 form.hidden=false;feedback.textContent=forcePick
  ?'Fiókváltás: add meg a másik jogosult HealthHub-fiók adatait.'
  :'A HealthHub családi fiókoddal jelentkezhetsz be.';
 form.elements.email.value='';form.elements.password.value='';
 form.elements.email.focus();
}
async function submitCloudLoginV1164(event){
 event.preventDefault();
 const form=$("#syncLoginFormV1164"),feedback=$("#syncLoginStateV1164");
 const btn=$("#syncLoginSubmitV1164"),email=form.elements.email.value.trim(),
  password=form.elements.password.value,remember=!!form.elements.remember.checked;
 if(!email||!password){feedback.textContent='Add meg az e-mail-címet és a jelszót.';return}
 btn.disabled=true;feedback.textContent='HealthHub-fiók és családi jogosultság ellenőrzése…';
 try{
   const user=await HH_OWN_RECIPE_CLOUD_V1.signIn(email,password,remember);
   feedback.textContent='✓ Sikeres HealthHub-belépés: '+(user.email||'családi fiók');
   form.elements.password.value='';form.hidden=true;
   await cloudRefresh();
 }catch(error){
   feedback.textContent='⚠ '+String(error?.message||error).slice(0,180);
   form.elements.password.value='';
 }finally{btn.disabled=false}
}
async function cloudRefresh(){
 const s=$("#cloudAccountStatus");s.textContent='Szinkronizálás a HealthHub saját tárhelyével…';
 try{
   if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.()){
     s.textContent='Előbb jelentkezz be a HealthHubba, majd térj vissza a Recept Stúdióba.';
     return;
   }
   await loadCloudRecipeMeta();await loadCategoryConfig();
   const n=await syncPendingToCloud();
   await refreshSharedRecipes(true,true);
   await loadTasteFeedback();await loadNutritionCache();await updateCloudStatus();
   toast(n?'☁ '+n+' recept saját tárhelyre szinkronizálva.':'✓ HealthHub recepttár frissítve.');
 }catch(e){console.warn('HealthHub recepttár frissítési hiba',e);s.textContent='⚠ A kapcsolat jelenleg nem érhető el. Helyi receptek megmaradtak.'}
}
let legacyPuterLoading=null;
function loadLegacyPuterSDK(){
 if(puterCloudReady()&&window.LENA_PUTER_CREDIT_GATE_V1159)return Promise.resolve();
 if(legacyPuterLoading)return legacyPuterLoading;
 function load(src){return new Promise((resolve,reject)=>{const script=document.createElement("script");script.src=src;script.onload=resolve;script.onerror=()=>{script.remove();reject(Error("Betöltési hiba"))};document.head.appendChild(script)})}
 legacyPuterLoading=(async()=>{if(!puterCloudReady())await load("https://js.puter.com/v2/");if(!window.LENA_PUTER_CREDIT_GATE_V1159)await load("hh-puter-credit-gate-v1159.js?v=1159-cloud-safe");if(!puterCloudReady())throw Error("Régi import nem elérhető")})().finally(()=>{legacyPuterLoading=null});return legacyPuterLoading;
}
async function importLegacyPuterV1(){
 const status=$("#cloudAccountStatus");
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.()){status.textContent='A régi Puter-adatok átvételéhez HealthHub-belépés szükséges.';return}
 if(!puterCloudReady()){
   status.textContent='Régi adatok átvétele: a Puter-importmodul betöltése…';
   try{await loadLegacyPuterSDK();status.textContent='A régi Puter-importmodul betöltődött. Kattints ismét az átvétel gombra a régi fiók belépéséhez.'}catch(e){status.textContent='A régi importmodul nem érhető el: '+e.message}return
 }
 if(!puter.auth.isSignedIn()){
   status.textContent='A régi Puter-fiók belépése az adatátvételhez…';
   try{await ensurePuterSignIn();status.textContent='Régi fiók csatlakoztatva. Kattints ismét az átvétel gombra.'}catch(e){status.textContent='A régi fiók belépése nem sikerült: '+e.message}return
 }
 await loadSharedRecipes(true,true);
 const legacy=sharedRecipes.filter(r=>r.storage==='puter'),own=new Set(
   (await HH_OWN_RECIPE_CLOUD_V1.listRecipes()).map(r=>r.id)
 );
 let migrated=0,blocked=0;
 busy(true,'Régi Puter-receptek biztonságos másolása…');
 try{
   for(const r of legacy){
     if(own.has(r.id))continue;
     try{
       const cached=await dbGet(r.id),res=cached?.blob||await (await fetch(r.file)).blob();
       if(!res?.size)throw Error('Hiányzó receptkép');
       let hero=cached?.heroBlob||null,process=cached?.processBlob||null;
       // Do not silently mark a rich recipe migrated with missing artwork.
       if((r.heroPath&&!hero)||(r.processPath&&!process)){
         if(!await canCloudIOV1159())throw Error('A Puter-képátvételre jelenleg nincs keret.');
         if(r.heroPath&&!hero)hero=await puter.fs.read(r.heroPath);
         if(r.processPath&&!process)process=await puter.fs.read(r.processPath);
       }
       await dbPut({
         ...cached,id:r.id,title:r.title,category:r.category,blob:res,heroBlob:hero,processBlob:process,
         mime:r.mime||res.type,originalName:r.originalName||r.title+'.jpg',pending:true,
         createdAt:cached?.createdAt||r.createdAt||Date.now(),
         readable:cached?.readable||getReadable(r.id),studioData:cached?.studioData||r.studioData||null,
         youtubeId:String(r.youtubeId||'')
       });
       if(!await syncLocalRecipe(r.id,{silent:true,refresh:false}))throw Error('HealthHub felhőmentés nem sikerült');
       own.add(r.id);migrated++;
     }catch(e){blocked++;console.warn('Régi Puter-recept megőrizve, átvétel várakozik:',r.id,e)}
   }
   // Copy legacy Puter KV only when its read allowance is available; never overwrite HealthHub edits.
   if(await canCloudIOV1159()){
     for(const prefix of [RECIPE_META_KEY_PREFIX,TASTE_KEY_PREFIX,NUTRI_KEY_PREFIX]){
       try{
         const rows=await puter.kv.list(prefix+'*',true);
         for(const entry of rows){
           const key=entry?.key, value=entry?.value;
           if(!key||!value||await HH_OWN_RECIPE_CLOUD_V1.getValue(key))continue;
           await HH_OWN_RECIPE_CLOUD_V1.putValue(key,value);
         }
       }catch(e){console.warn('Régi Puter-beállítások részleges átvétele:',prefix,e);blocked++}
     }
     try{
       const oldCategory=await puter.kv.get(CATEGORY_CONFIG_KEY);
       if(oldCategory&&!await HH_OWN_RECIPE_CLOUD_V1.getValue(CATEGORY_CONFIG_KEY))
         await HH_OWN_RECIPE_CLOUD_V1.putValue(CATEGORY_CONFIG_KEY,oldCategory);
     }catch(e){console.warn('Régi kategóriák átadása várakozik:',e);blocked++}
   }else blocked++;
   await loadCloudRecipeMeta();await loadCategoryConfig();await loadTasteFeedback();await loadNutritionCache();
   await loadSharedRecipes(true);await loadCustomRecipes();renderHome();renderPending();
   status.textContent='HealthHub átvétel: '+migrated+' új recept átmentve, '+blocked+' elem ellenőrzésre vár. A Puter-adatok változatlanok.';
   toast('☁ '+migrated+' recept átvéve. Régi adat nem törölve.');
 }finally{busy(false)}
}

async function syncLocalRecipe(id,{silent=false,refresh=true}={}){
 const row=await dbGet(id);if(!row)return false;
 try{
   if(!HH_OWN_RECIPE_CLOUD_V1?.available||!await HH_OWN_RECIPE_CLOUD_V1.available()){
     if(!silent)toast('💾 Recept helyben mentve. HealthHub-belépés után szinkronizálható.');
     return false;
   }
   if(!silent)busy(true,'Mentés a saját HealthHub-tárhelyre…');
   const account=await HH_OWN_RECIPE_CLOUD_V1.account();
   const saved=await HH_OWN_RECIPE_CLOUD_V1.putRecipe(row);
   // Use the acknowledged database revision, not a guessed client timestamp.
   row.syncedUpdatedAt=saved?.updated_at||null;
   row.pending=false;await dbPut(row);
   // Seed the existing versioned cache from the exact bytes just saved. No extra download.
   if(account&&row.syncedUpdatedAt&&await HH_OWN_RECIPE_CLOUD_V1.account()===account){
     try{await RECIPE_ASSET_CACHE_V1?.put(account,{id,updatedAt:row.syncedUpdatedAt,cardPath:saved.card_path},row.blob)}
     catch(e){console.warn("Receptkártya helyi cache-frissítése sikertelen",e)}
   }
   if(refresh){await loadSharedRecipes(true);await loadCustomRecipes();renderHome();renderPending()}
   if(!silent)toast('✓ Recept mentve a HealthHub saját felhőjébe.');
   return true;
 }catch(e){
   console.warn('HealthHub saját receptmentés függőben, helyi másolat megmaradt:',e);
   if(!silent)toast('💾 Helyben mentve. Központi mentésre vár.');
   return false;
 }finally{if(!silent)busy(false)}
}
async function syncPendingToCloud(){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())return 0;
 const rows=(await dbAll()).filter(r=>r.pending);
 let ok=0;for(const row of rows){if(await syncLocalRecipe(row.id,{silent:true,refresh:false}))ok++}
 await flushMetaPendingV1159();
 await flushLocalNutritionV1159();
 if(ok){await loadSharedRecipes(true);await loadCustomRecipes();renderHome();renderPending()}
 return ok
}
function renderPending(){const box=$("#pendingList");box.innerHTML="";const list=customRecipes.slice().sort((a,b)=>a.title.localeCompare(b.title,"hu"));if(!list.length){const e=document.createElement("div");e.className="empty-admin";e.textContent="Nincs csak helyben tárolt új recept.";box.appendChild(e);return}list.forEach(r=>{const row=document.createElement("div");row.className="deleted-item";const main=document.createElement("div");main.className="deleted-main",t=document.createElement("div");t.className="deleted-title";t.textContent=r.title;const c=document.createElement("div");c.className="deleted-cat";c.textContent=r.category+(r.pending?" · szinkronra vár":" · feltöltve, frissítésre vár");main.append(t,c);const b=document.createElement("button");b.className="sync-btn";b.textContent=r.pending?"☁ Feltöltés":"✓ Fent";b.disabled=!r.pending;b.onclick=()=>syncLocalRecipe(r.id);row.append(main,b);box.appendChild(row)})}
function clearRecipeLocalState(id,{keepMeta=false}={}){
 const exact=[keyFav(id),keyText(id),keyReadable(id),feedbackKey(id),nutriLocalKey(id),cookStepKey(id)];
 if(!keepMeta)exact.push(keyMeta(id));
 exact.forEach(k=>localStorage.removeItem(k));
 const prefixes=["lena25:checked:"+id+":","lena25:stepchecked:"+id+":"];
 const remove=[];
 for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(k&&prefixes.some(p=>k.startsWith(p)))remove.push(k)
 }
 remove.forEach(k=>localStorage.removeItem(k));
 const history=recentCookHistory().filter(x=>x.id!==id);localStorage.setItem(historyKey(),JSON.stringify(history));
 delete tasteFeedback[id];delete nutritionCache[id]
}
function puterDeleteNotFound(error){
 const code=String(error&&(error.code||error.errorCode||error.error?.code)||"").toLowerCase();
 const message=String(error&&(error.message||error.msg||error.error?.message)||"").toLowerCase();
 return code.includes("not_found")||code.includes("not-found")||message.includes("not found")||message.includes("nem található")
}
async function deleteCloudRecipeData(id){
 if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())throw Error('A végleges felhőtörléshez HealthHub-belépés szükséges.');
 await HH_OWN_RECIPE_CLOUD_V1.deleteRecipe(id);
 for(const prefix of [RECIPE_META_KEY_PREFIX,TASTE_KEY_PREFIX,NUTRI_KEY_PREFIX]){
   await HH_OWN_RECIPE_CLOUD_V1.deleteValue(prefix+id)
 }
}
async function permanentlyDeleteRecipe(id){
 const r=getRecipe(id);if(!r||!r.deleted)return;
 const builtIn=baseRecipes.some(x=>x.id===id),cloudRecipe=sharedRecipes.some(x=>x.id===id),legacyOnly=sharedRecipes.some(x=>x.id===id&&x.storage==="puter")&&!sharedRecipes.some(x=>x.id===id&&x.storage==="supabase");
 const action=builtIn?"véglegesen elrejted":"véglegesen törlöd";
 if(!confirm("Biztosan "+action+" ezt a receptet?\n\n"+r.title+"\n\nEz a művelet nem vonható vissza."))return;
 const answer=prompt("Biztonsági megerősítésként írd be: TÖRLÉS");
 if(norm(answer)!=="torles"){if(answer!==null)toast("A végleges törlés megszakadt.");return}
 busy(true,builtIn?"Recept végleges elrejtése…":"Recept végleges törlése…");
 try{
   if(cloudRecipe&&!legacyOnly)await deleteCloudRecipeData(id);
   try{await dbDelete(id)}catch(e){console.warn("A helyi receptrekord nem törölhető",e);if(!builtIn&&!cloudRecipe)throw e}
   sharedRecipes.filter(x=>x.id===id).forEach(x=>x._url&&URL.revokeObjectURL(x._url));
   customRecipes.filter(x=>x.id===id).forEach(x=>x._url&&URL.revokeObjectURL(x._url));
   sharedRecipes=sharedRecipes.filter(x=>x.id!==id);customRecipes=customRecipes.filter(x=>x.id!==id);delete sharedReadable[id];
   if(builtIn||legacyOnly){
     // Puter stays read-only: retain a tombstone instead of deleting legacy cloud files.
     const m={...getMeta(id),deleted:true,permanentlyDeleted:true,updatedAt:new Date().toISOString()};
     setMeta(id,m);await saveRecipeMetaCloud(id,m);clearRecipeLocalState(id,{keepMeta:true})
   }else clearRecipeLocalState(id);
   renderDeleted();renderPending();renderHome();toast(builtIn?"Recept véglegesen elrejtve.":"Recept véglegesen törölve.")
 }catch(e){
   console.error("Végleges recepttörlés hiba",e);alert("A végleges törlés nem sikerült. A recept a Kukában maradt.\n\n"+(e.msg||e.message||e))
 }finally{busy(false)}
}
function renderDeleted(){
 const box=$("#deletedList");box.innerHTML="";
 const del=allRecipes().filter(r=>r.deleted&&!getMeta(r.id).permanentlyDeleted).sort((a,b)=>a.title.localeCompare(b.title,"hu"));
 if(!del.length){const e=document.createElement("div");e.className="empty-admin";e.textContent="A kuka üres.";box.appendChild(e);return}
 del.forEach(r=>{
   const row=document.createElement("div");row.className="deleted-item";
   const main=document.createElement("div");main.className="deleted-main";
   const t=document.createElement("div");t.className="deleted-title";t.textContent=r.title;
   const c=document.createElement("div");c.className="deleted-cat";c.textContent=r.category;main.append(t,c);
   const actions=document.createElement("div");actions.className="deleted-actions";
   const restore=document.createElement("button");restore.className="restore-btn";restore.textContent="↩ Vissza";
   restore.onclick=async()=>{const m=getMeta(r.id);m.deleted=false;m.updatedAt=new Date().toISOString();setMeta(r.id,m);await saveRecipeMetaCloud(r.id,m);renderDeleted();renderHome();toast("Recept visszaállítva.")};
   const permanent=document.createElement("button");permanent.className="danger-btn deleted-permanent-btn";permanent.textContent=baseRecipes.some(x=>x.id===r.id)?"Végleges elrejtés":"Végleges törlés";permanent.onclick=()=>permanentlyDeleteRecipe(r.id);
   actions.append(restore,permanent);row.append(main,actions);box.appendChild(row)
 })
}
function openAdmin(){renderPending();renderDeleted();renderCategoryManager();$("#adminDialog").showModal()}


function ingredientCheckKey(id,i){return"lena25:checked:"+id+":"+i}
function stepCheckKey(id,i){return"lena25:stepchecked:"+id+":"+i}
function playCheckClick(checked){
 try{
  const ac=ensureCookAudio();if(!ac)return;
  const sound=()=>{
   const now=ac.currentTime+.008,o=ac.createOscillator(),g=ac.createGain();
   o.type="triangle";o.frequency.setValueAtTime(checked?760:560,now);o.frequency.exponentialRampToValueAtTime(checked?920:460,now+.04);
   g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.045,now+.004);g.gain.exponentialRampToValueAtTime(.0001,now+.045);
   o.connect(g);g.connect(ac.destination);o.start(now);o.stop(now+.05)
  };
  if(ac.state==="suspended")ac.resume().then(sound).catch(()=>{});else sound()
 }catch(e){}
}
function currentReadableFont(){let n=parseInt(localStorage.getItem("lena25:font")||"18",10);if(!Number.isFinite(n))n=18;return Math.max(15,Math.min(26,n))}
function applyReadableFont(){
 const n=currentReadableFont(),box=$("#readableContent");if(box)box.style.setProperty("--readable-size",n+"px");if($("#fontSizeLabel"))$("#fontSizeLabel").textContent=n
}
function renderIngredientList(id,ingredients){
 const box=$("#ingredientsList");box.innerHTML="";
 const rows=ingredients.map((item,i)=>({item,i,checked:localStorage.getItem(ingredientCheckKey(id,i))==="1"}));
 const checked=rows.filter(r=>r.checked),open=rows.filter(r=>!r.checked);
 function group(title,list,done){
  if(!list.length)return;
  if(checked.length&&open.length){const h=document.createElement("div");h.className="ingredient-group-title "+(done?"done":"open");h.textContent=title;box.appendChild(h)}
  list.forEach(r=>{
    const label=document.createElement("label");label.className="ingredient-row"+(r.checked?" checked":"");
    const cb=document.createElement("input");cb.type="checkbox";cb.checked=r.checked;
    const span=document.createElement("span");span.textContent=r.item;
    cb.onchange=()=>{playCheckClick(cb.checked);localStorage.setItem(ingredientCheckKey(id,r.i),cb.checked?"1":"0");renderIngredientList(id,ingredients)};
    label.append(cb,span);box.appendChild(label)
  })
 }
 group("✓ Kipipálva",checked,true);
 group("Még nincs kipipálva",open,false)
}
function renderStepList(id,steps){
 const box=$("#stepsList");box.innerHTML="";
 steps.forEach((step,i)=>{
  const checked=localStorage.getItem(stepCheckKey(id,i))==="1",li=document.createElement("li"),label=document.createElement("label"),cb=document.createElement("input"),span=document.createElement("span");
  li.className=checked?"checked":"";label.className="step-row";cb.type="checkbox";cb.checked=checked;span.className="step-text";span.textContent=step;
  cb.onchange=()=>{playCheckClick(cb.checked);localStorage.setItem(stepCheckKey(id,i),cb.checked?"1":"0");li.classList.toggle("checked",cb.checked)};
  label.append(cb,span);li.appendChild(label);box.appendChild(li)
 })
}
function renderReadableFor(id){
 const d=getReadable(id),info=statusInfo(d.status),badge=$("#readableStatusBadge");
 if(badge){badge.textContent=info[0];badge.className="status-badge "+info[1]}
 const hasData=Array.isArray(d.ingredients)&&d.ingredients.length>0&&Array.isArray(d.steps)&&d.steps.length>0;
 const readable=(d.status==="verified"||d.status==="review")&&hasData;
 const verified=d.status==="verified"&&hasData;
 $("#readableMode").hidden=!readable;
 $("#cookModeBtn").hidden=!verified;
 $("#prepareReadable").textContent=d.status==="unprocessed"?"⚡ Feldolgozás":d.status==="review"?"✏️ Ellenőrzés / javítás":"✏️ Recept javítása";
 $("#prepareReadable").classList.toggle("force-process",d.status==="unprocessed");
 $("#ingredientsList").innerHTML="";$("#stepsList").innerHTML="";$("#notesList").innerHTML="";$("#notesSection").hidden=true;
 if(!readable){setMode("original");return}
 renderIngredientList(id,d.ingredients);
 renderStepList(id,d.steps);
 const notes=Array.isArray(d.notes)?d.notes:[];
 if(notes.length){$("#notesSection").hidden=false;notes.forEach(n=>{const p=document.createElement("p");p.textContent=n;$("#notesList").appendChild(p)})}
 applyReadableFont();renderNutriCard(id)
}
let cookState={id:null,steps:[],index:0,timerSeconds:0,timerRemaining:0,timerEnd:0,timerRunning:false,timerInterval:null,wakeLock:null,audioCtx:null};
function cookStepKey(id){return"lena:cookstep:"+id}
function parseCookDuration(text){
 const s=String(text||"").toLocaleLowerCase("hu").replace(/,/g,".");
 if(/fél\s+ór/.test(s))return{seconds:1800,label:"30 perc"};
 const range=s.match(/(\d+(?:\.\d+)?)\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(másodperc|másodpercig|mp|perc|percig|óra|óráig|órán)/i);
 const one=s.match(/(\d+(?:\.\d+)?)\s*(másodperc|másodpercig|mp|perc|percig|óra|óráig|órán)/i);
 const m=range||one;if(!m)return null;
 const amount=range?Number(m[2]):Number(m[1]),unit=range?m[3]:m[2];if(!Number.isFinite(amount)||amount<=0)return null;
 let seconds=amount;if(/perc/.test(unit))seconds*=60;else if(/ór/.test(unit))seconds*=3600;
 seconds=Math.max(1,Math.round(seconds));
 const label=seconds>=3600&&seconds%3600===0?(seconds/3600)+" óra":seconds>=60&&seconds%60===0?(seconds/60)+" perc":seconds+" mp";
 return{seconds,label}
}
function formatCookTime(sec){
 sec=Math.max(0,Math.ceil(sec));const h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;
 return h?String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0"):String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")
}
async function requestCookWakeLock(){
 try{if("wakeLock"in navigator&&document.visibilityState==="visible")cookState.wakeLock=await navigator.wakeLock.request("screen")}catch(e){console.warn("Wake lock nem érhető el",e)}
}
function releaseCookWakeLock(){try{cookState.wakeLock?.release()}catch(e){}cookState.wakeLock=null}
function ensureCookAudio(){
 try{
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
  if(!cookState.audioCtx||cookState.audioCtx.state==="closed")cookState.audioCtx=new AC();
  if(cookState.audioCtx.state==="suspended")cookState.audioCtx.resume().catch(()=>{});
  return cookState.audioCtx
 }catch(e){return null}
}
function cookBeep(){
 try{
  const ac=ensureCookAudio();if(ac){
   const now=ac.currentTime+.03;
   [0,.36].forEach((t,i)=>{
    const o=ac.createOscillator(),g=ac.createGain();
    o.type="sine";o.frequency.value=i?1040:880;
    g.gain.setValueAtTime(.0001,now+t);
    g.gain.exponentialRampToValueAtTime(.24,now+t+.025);
    g.gain.exponentialRampToValueAtTime(.0001,now+t+.24);
    o.connect(g);g.connect(ac.destination);o.start(now+t);o.stop(now+t+.26)
   })
  }
 }catch(e){}
 try{navigator.vibrate?.([300,150,420])}catch(e){}
}
function updateCookTimerDial(done=false){
 const dial=$("#cookTimerDial");if(!dial)return;
 const total=Math.max(1,cookState.timerSeconds||cookState.timerRemaining||1);
 const remaining=Math.max(0,cookState.timerRemaining||0);
 const progress=Math.max(0,Math.min(1,1-(remaining/total)));
 dial.style.setProperty("--timer-progress",String(progress));
 dial.classList.toggle("timer-done",!!done);
 $("#cookTimerStateText").textContent=done?"kész, jöhet a következő lépés":cookState.timerRunning?"hátralévő idő":"szünet"
}
function renderCookTimer(){
 const box=$("#cookTimerBox"),start=$("#cookTimerStart"),running=$("#cookTimerRunning"),presets=$("#cookTimerPresets"),det=parseCookDuration(cookState.steps[cookState.index]||"");
 box.hidden=false;
 if(cookState.timerRunning||cookState.timerRemaining>0){
  start.hidden=true;presets.hidden=true;running.hidden=false;
  $("#cookTimerDisplay").textContent=formatCookTime(cookState.timerRemaining);
  $("#cookTimerPause").textContent=cookState.timerRunning?"⏸ Szünet":"▶ Folytatás";
  updateCookTimerDial(false);return
 }
 running.hidden=true;presets.hidden=false;
 if(det){
  start.hidden=false;start.textContent="⏱ "+det.label+" indítása";
  start.dataset.seconds=String(det.seconds);start.dataset.label=det.label
 }else{
  start.hidden=true;start.dataset.seconds="";start.dataset.label=""
 }
}
function renderCookStep(){
 const n=cookState.steps.length,i=Math.max(0,Math.min(cookState.index,n-1));cookState.index=i;
 $("#cookStepCount").textContent=(i+1)+" / "+n+" lépés";$("#cookStepNumber").textContent=i+1;$("#cookStepText").textContent=cookState.steps[i]||"";
 $("#cookProgressBar").style.width=((i+1)/Math.max(1,n)*100)+"%";$("#cookPrev").disabled=i===0;$("#cookNext").textContent=i===n-1?"✓ Kész":"Következő →";
 localStorage.setItem(cookStepKey(cookState.id),String(i));renderCookTimer()
}
async function openCookMode(){
 if(!currentId)return;const d=getReadable(currentId),r=getRecipe(currentId);if(!r||d.status!=="verified"||!d.steps?.length)return;
 cookState.id=currentId;cookState.steps=d.steps.slice();cookState.index=Math.max(0,Math.min(parseInt(localStorage.getItem(cookStepKey(currentId))||"0",10)||0,d.steps.length-1));
 $("#cookRecipeTitle").textContent=r.title;renderCookStep();$("#cookModeDialog").showModal();await requestCookWakeLock()
}
function closeCookMode(){releaseCookWakeLock();if($("#cookModeDialog").open)$("#cookModeDialog").close()}
function cookNext(){
 if(cookState.index<cookState.steps.length-1){cookState.index++;renderCookStep();return}
 localStorage.removeItem(cookStepKey(cookState.id));recordCookedRecipe(cookState.id);closeCookMode();toast("👨‍🍳 Kész. Jó étvágyat!")
}
function cookPrev(){if(cookState.index>0){cookState.index--;renderCookStep()}}
function updateCookTimer(){
 if(!cookState.timerRunning)return;
 cookState.timerRemaining=Math.max(0,Math.ceil((cookState.timerEnd-Date.now())/1000));
 $("#cookTimerDisplay").textContent=formatCookTime(cookState.timerRemaining);updateCookTimerDial(false);
 if(cookState.timerRemaining<=0){
  cookState.timerRunning=false;clearInterval(cookState.timerInterval);cookState.timerInterval=null;
  $("#cookTimerDisplay").textContent="KÉSZ!";$("#cookTimerPause").textContent="▶ Újra";
  updateCookTimerDial(true);cookBeep();toast("🔔 Léna Timer: lejárt az idő.")
 }
}
function startCookTimerSeconds(sec,label="Időzítő"){
 sec=Math.max(1,Math.round(Number(sec)||0));if(!sec)return;
 ensureCookAudio();clearInterval(cookState.timerInterval);
 cookState.timerSeconds=sec;cookState.timerRemaining=sec;cookState.timerEnd=Date.now()+sec*1000;cookState.timerRunning=true;
 $("#cookTimerLabel").textContent=label+" · "+(cookState.index+1)+". lépés";
 $("#cookTimerDial").classList.remove("timer-done");renderCookTimer();updateCookTimer();
 cookState.timerInterval=setInterval(updateCookTimer,250)
}
function startCookTimer(){
 const b=$("#cookTimerStart"),sec=parseInt(b.dataset.seconds||"0",10);if(!sec)return;
 startCookTimerSeconds(sec,b.dataset.label||"Időzítő")
}
function startCookPreset(minutes){
 const m=Math.max(1,Number(minutes)||0);startCookTimerSeconds(m*60,m+" perc")
}
function addCookTimer(seconds){
 if(!(cookState.timerRemaining>0))return;
 cookState.timerRemaining+=seconds;cookState.timerSeconds+=seconds;
 if(cookState.timerRunning)cookState.timerEnd+=seconds*1000;
 $("#cookTimerDisplay").textContent=formatCookTime(cookState.timerRemaining);updateCookTimerDial(false)
}
function pauseCookTimer(){
 if(cookState.timerRunning){
  cookState.timerRemaining=Math.max(0,Math.ceil((cookState.timerEnd-Date.now())/1000));
  cookState.timerRunning=false;clearInterval(cookState.timerInterval);cookState.timerInterval=null
 }else if(cookState.timerRemaining>0){
  ensureCookAudio();cookState.timerEnd=Date.now()+cookState.timerRemaining*1000;cookState.timerRunning=true;
  clearInterval(cookState.timerInterval);cookState.timerInterval=setInterval(updateCookTimer,250)
 }
 renderCookTimer()
}
function resetCookTimer(){
 cookState.timerRunning=false;clearInterval(cookState.timerInterval);cookState.timerInterval=null;
 cookState.timerRemaining=0;cookState.timerSeconds=0;cookState.timerEnd=0;
 $("#cookTimerDial")?.classList.remove("timer-done");renderCookTimer()
}

const GOLDEN_TIMER_KEY="lena25:goldenTimerSeconds";
let goldenTimerState={duration:600,remaining:600,end:0,running:false,interval:null,alarming:false,alarmNodes:[],alarmTimeout:null};
function goldenTimerStoredDuration(){
 const n=parseInt(localStorage.getItem(GOLDEN_TIMER_KEY)||"600",10);return Number.isFinite(n)?Math.max(60,Math.min(10800,n)):600
}
function saveGoldenTimerDuration(){localStorage.setItem(GOLDEN_TIMER_KEY,String(goldenTimerState.duration))}
function renderGoldenTimer(){
 const s=goldenTimerState;
 const displayText=s.alarming?"KÉSZ!":formatCookTime(s.remaining);
 const statusText=s.alarming?"RIASZTÁS":s.running?"FUT":"KÉSZEN";
 const captionText=s.alarming?"lejárt az idő":s.running?"hátralévő idő":s.remaining===0?"válassz új időt":"válassz időt vagy indítsd el";
 const startText=s.running?"⏸ Szünet":s.remaining===0?"▶ Újra":"▶ Indítás";
 const statusClass=s.alarming?" alarm":s.running?" running":"";
 const display=$("#goldenTimerDisplay"),status=$("#goldenTimerStatus"),start=$("#goldenTimerStart");
 if(display)display.textContent=displayText;
 if(status){status.textContent=statusText;status.className="golden-timer-status"+statusClass}
 if($("#goldenTimerCaption"))$("#goldenTimerCaption").textContent=captionText;
 if(start)start.textContent=startText;
 if($("#goldenTimerStopAlarm"))$("#goldenTimerStopAlarm").hidden=!s.alarming;
 $("#goldenTimerPresets")?.querySelectorAll("[data-golden-minutes]").forEach(b=>b.classList.toggle("active",Number(b.dataset.goldenMinutes)*60===s.duration));

 const homeDisplay=$("#homeTimerDisplay"),homeStatus=$("#homeTimerStatus"),homeDial=$("#homeTimerDial");
 if(homeDisplay)homeDisplay.textContent=displayText;
 if(homeStatus){homeStatus.textContent=statusText;homeStatus.className="home-timer-status"+statusClass}
 if($("#homeTimerCaption"))$("#homeTimerCaption").textContent=captionText;
 if($("#homeTimerStart"))$("#homeTimerStart").textContent=startText;
 if($("#homeTimerStopAlarm"))$("#homeTimerStopAlarm").hidden=!s.alarming;
 $("#homeTimerPresets")?.querySelectorAll("[data-home-timer-minutes]").forEach(b=>b.classList.toggle("active",Number(b.dataset.homeTimerMinutes)*60===s.duration));
 if(homeDial){
  const total=Math.max(1,s.duration||s.remaining||1),ratio=Math.max(0,Math.min(1,s.remaining/total)),elapsed=Math.max(0,total-s.remaining);
  homeDial.style.setProperty("--home-timer-progress",(ratio*360)+"deg");
  homeDial.style.setProperty("--home-timer-hand",((elapsed%60)*6)+"deg");
  homeDial.classList.toggle("alarm",s.alarming)
 }
}
function primeGoldenTimerAudio(){
 try{const ac=ensureCookAudio();if(!ac)return;const o=ac.createOscillator(),g=ac.createGain(),now=ac.currentTime;o.connect(g);g.connect(ac.destination);g.gain.value=.0001;o.start(now);o.stop(now+.01)}catch(e){}
}
function stopGoldenTimerAlarm(){
 clearTimeout(goldenTimerState.alarmTimeout);goldenTimerState.alarmTimeout=null;
 goldenTimerState.alarmNodes.forEach(o=>{try{o.stop()}catch(e){}});goldenTimerState.alarmNodes=[];goldenTimerState.alarming=false;renderGoldenTimer()
}
function startGoldenTimerAlarm(){
 stopGoldenTimerAlarm();goldenTimerState.alarming=true;renderGoldenTimer();
 try{
  const ac=ensureCookAudio();if(ac){
   const start=ac.currentTime+.02;
   for(let t=0;t<5;t+=.5){
    [0,.18].forEach((offset,i)=>{
     const o=ac.createOscillator(),g=ac.createGain(),at=start+t+offset;o.type="triangle";o.frequency.value=i?1320:880;
     g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(i?.3:.34,at+.018);g.gain.exponentialRampToValueAtTime(.0001,at+.15);
     o.connect(g);g.connect(ac.destination);o.start(at);o.stop(at+.17);goldenTimerState.alarmNodes.push(o)
    })
   }
  }
 }catch(e){}
 goldenTimerState.alarmTimeout=setTimeout(stopGoldenTimerAlarm,5000);toast("🔔 Léna Golden Timer: lejárt az idő.")
}
function goldenTimerTick(){
 if(!goldenTimerState.running)return;
 goldenTimerState.remaining=Math.max(0,Math.ceil((goldenTimerState.end-Date.now())/1000));renderGoldenTimer();
 if(goldenTimerState.remaining<=0){goldenTimerState.running=false;clearInterval(goldenTimerState.interval);goldenTimerState.interval=null;startGoldenTimerAlarm()}
}
function setGoldenTimer(minutes){
 stopGoldenTimerAlarm();const sec=Math.max(60,Math.min(10800,Math.round(Number(minutes)||10)*60));
 goldenTimerState.running=false;clearInterval(goldenTimerState.interval);goldenTimerState.interval=null;goldenTimerState.duration=sec;goldenTimerState.remaining=sec;goldenTimerState.end=0;saveGoldenTimerDuration();renderGoldenTimer()
}
function adjustGoldenTimer(seconds){
 stopGoldenTimerAlarm();const s=goldenTimerState;
 if(s.running){s.remaining=Math.max(0,Math.min(10800,s.remaining+seconds));s.duration=Math.max(60,Math.min(10800,s.duration+seconds));s.end=Date.now()+s.remaining*1000;saveGoldenTimerDuration();if(s.remaining===0){s.running=false;clearInterval(s.interval);s.interval=null;startGoldenTimerAlarm();return}}
 else{s.remaining=Math.max(0,Math.min(10800,s.remaining+seconds));s.duration=Math.max(60,s.remaining||60);saveGoldenTimerDuration()}
 renderGoldenTimer()
}
function toggleGoldenTimer(){
 stopGoldenTimerAlarm();const s=goldenTimerState;
 if(s.running){s.remaining=Math.max(0,Math.ceil((s.end-Date.now())/1000));s.running=false;clearInterval(s.interval);s.interval=null;renderGoldenTimer();return}
 if(s.remaining<=0)s.remaining=s.duration||600;primeGoldenTimerAudio();s.running=true;s.end=Date.now()+s.remaining*1000;clearInterval(s.interval);s.interval=setInterval(goldenTimerTick,250);renderGoldenTimer()
}
function resetGoldenTimer(){
 stopGoldenTimerAlarm();const s=goldenTimerState;s.running=false;clearInterval(s.interval);s.interval=null;s.remaining=s.duration;s.end=0;renderGoldenTimer()
}
function initGoldenTimer(){goldenTimerState.duration=goldenTimerStoredDuration();goldenTimerState.remaining=goldenTimerState.duration;renderGoldenTimer()}
function openHomeTimer(){renderGoldenTimer();const d=$("#homeTimerDialog");if(d&&!d.open)d.showModal()}
function closeHomeTimer(){const d=$("#homeTimerDialog");if(d?.open)d.close()}


let whatCookFridgeUrl=null,whatCookFridgeRun=0,whatCookFridgeBusy=false;
function clearWhatCookFridge(){
 ++whatCookFridgeRun;
 if(whatCookFridgeUrl){URL.revokeObjectURL(whatCookFridgeUrl);whatCookFridgeUrl=null}
 $("#whatCookFridgePreview").removeAttribute("src");
 $("#whatCookFridgeItems").value="";$("#whatCookFridgeIdeas").replaceChildren();
 $("#whatCookFridgeUncertain").hidden=true;$("#whatCookFridgeResult").hidden=true;
 $("#whatCookFridgeCamera").value="";$("#whatCookFridgeGallery").value="";
}
function whatCookCombinedPrompt(){
 const items=splitLines($("#whatCookFridgeItems").value);
 const q=$("#whatCookPrompt").value.trim();
 return (items.length?"Ezek a felismert, ellenőrizhető alapanyagok vannak itthon: "+items.join(", ")+". Elsősorban ezekből főzzünk; jelezd, mi hiányozhat. ":"")+q;
}
async function analyzeWhatCookFridge(file){
 if(!file||whatCookFridgeBusy)return;
 clearWhatCookFridge();const run=whatCookFridgeRun;
 whatCookFridgeUrl=URL.createObjectURL(file);$("#whatCookFridgePreview").src=whatCookFridgeUrl;
 $("#whatCookFridgeResult").hidden=false;whatCookFridgeBusy=true;
 const buttons=["#whatCookFridgeCameraBtn","#whatCookFridgeGalleryBtn","#generateWhatCook"].map($);
 buttons.forEach(b=>b.disabled=true);
 busy(true,"Léna körbenéz a hűtőben…");
 try{
   const vision=cleanFridgeVision(parseRecipeJson(puterText(await puterVisionChat(fridgeVisionPrompt(),file))));
   if(run!==whatCookFridgeRun)return;
   if(!vision.items.length)throw Error("Nem sikerült biztosan felismerhető alapanyagot találni.");
   $("#whatCookFridgeItems").value=vision.items.join("\n");
   const warning=$("#whatCookFridgeUncertain");
   if(vision.uncertain.length){warning.hidden=false;warning.textContent="🤔 Ellenőrizendő: "+vision.uncertain.join(", ")}
   const box=$("#whatCookFridgeIdeas");
   vision.ideas.forEach(idea=>{
     const b=document.createElement("button");b.type="button";b.className="fridge-idea";
     const t=document.createElement("b");t.textContent=idea.title;
     const m=document.createElement("small");m.textContent=(idea.why||"")+(idea.missing.length?" · Még kellhet: "+idea.missing.join(", "):"");
     b.append(t,m);b.onclick=()=>{
       const items=splitLines($("#whatCookFridgeItems").value);if(!items.length){alert("Ellenőrizd az alapanyaglistát.");return}
       const prompt=whatCookCombinedPrompt()+" Készíts teljes receptet ehhez: "+idea.title+".";
       $("#whatCookDialog").close();openStudio();$("#studioPrompt").value=prompt;studioGenerate();
     };box.appendChild(b);
   });
 }catch(e){if(run===whatCookFridgeRun){const warning=$("#whatCookFridgeUncertain");warning.hidden=false;warning.textContent="A képelemzés nem készült el: "+String(e?.message||e).slice(0,180)}}
 finally{whatCookFridgeBusy=false;buttons.forEach(b=>b.disabled=false);busy(false)}
}

let whatCookIdeas=[];
function whatCookPromptText(userText){
 const catalog=allRecipes().filter(r=>!r.deleted).slice(0,100).map(r=>r.title+" ["+r.category+"]").join("; ");
 return [
  "Te Léna vagy, Zsolt és Mónika digitális receptkönyvének konyhai asszisztense.",
  "Adj pontosan 4, egymástól érdemben különböző vacsora/étel ötletet a felhasználó aktuális kérésére.",
  "Alapértelmezésben 4 főre tervezz. Új ötletnél a prompt mezőben szerepeljen, hogy 4 főre készüljön, kivéve ha a felhasználó más adagszámot kér.",
  "Vedd figyelembe a saját értékeléseket és megjegyzéseket, de ne kezeld őket merev tiltásként. Lehetőleg ne ismételd a közelmúltban főzött ételeket, ha van jó alternatíva.",
  "Ha a meglévő recepttárból ajánlasz valamit, az existingTitle mezőben PONTOSAN a katalógusban szereplő címet add. Új ötletnél existingTitle legyen üres.",
  "A prompt mező legyen rövid magyar mondat, amelyből a Recept Studio teljes receptet tud generálni.",
  "Válasz kizárólag JSON legyen ebben a sémában:",
  '{"ideas":[{"title":"...","why":"...","time":"...","existingTitle":"","prompt":"..."}]}',
  "",
  "AKTUÁLIS KÉRÉS:",
  userText,
  "",
  "SAJÁT ÍZLÉSPROFIL:",
  tasteContextText(),
  "",
  "MOSTANÁBAN FŐZÖTT:",
  recentCookHistoryText(),
  "",
  "MEGLÉVŐ RECEPTTÁR:",
  catalog
 ].join("\n")
}
function cleanWhatCookIdeas(v){
 const a=Array.isArray(v?.ideas)?v.ideas:[];
 return a.slice(0,4).map(x=>({
  title:String(x?.title||"").trim(),
  why:String(x?.why||"").trim(),
  time:String(x?.time||"").trim(),
  existingTitle:String(x?.existingTitle||"").trim(),
  prompt:String(x?.prompt||"").trim()
 })).filter(x=>x.title)
}
function renderWhatCookContext(){
 const rated=Object.values(tasteFeedback).filter(x=>x&&(x.rating||x.note)).length,hist=recentCookHistory().length;
 $("#whatCookContext").textContent="Léna figyelembe veszi: "+rated+" saját értékelés · "+Math.min(hist,6)+" közelmúltbeli főzés · "+allRecipes().filter(r=>!r.deleted).length+" recept a tárban."
}
function openWhatCook(){
 renderWhatCookContext();$("#whatCookResults").innerHTML="";$("#whatCookDialog").showModal();setTimeout(()=>$("#whatCookPrompt").focus(),80)
}
function openWhatCookWith(text=""){
 openWhatCook();
 if(text){$("#whatCookPrompt").value=text;setTimeout(()=>{$("#whatCookPrompt").focus();$("#whatCookPrompt").setSelectionRange($("#whatCookPrompt").value.length,$("#whatCookPrompt").value.length)},100)}
}
function openStudioStock(){
 openStudio();
 setTimeout(()=>{
   const box=document.querySelector(".fridge-scan-box");
   box?.scrollIntoView({behavior:"smooth",block:"start"});
   box?.classList.add("banner-target-pulse");
   setTimeout(()=>box?.classList.remove("banner-target-pulse"),1400);
 },120)
}

function renderWhatCookIdeas(){
 const box=$("#whatCookResults");box.innerHTML="";
 whatCookIdeas.forEach((idea,i)=>{
   const card=document.createElement("article");card.className="what-cook-card";
   const num=document.createElement("div");num.className="what-cook-num";num.textContent=i+1;
   const copy=document.createElement("div");copy.className="what-cook-copy";
   const h=document.createElement("h3");h.textContent=idea.title;
   const why=document.createElement("p");why.textContent=idea.why||"Jó választás a megadott szempontok alapján.";
   const meta=document.createElement("div");meta.className="what-cook-meta";meta.textContent=idea.time?"⏱ "+idea.time:"";
   const btn=document.createElement("button");btn.type="button";btn.className="what-cook-pick";
   const existing=idea.existingTitle?allRecipes().find(r=>norm(r.title)===norm(idea.existingTitle)&&!r.deleted):null;
   btn.textContent=existing?"📖 Megnyitom":"✨ Készítsük el a receptet";
   btn.onclick=()=>{
     $("#whatCookDialog").close();
     if(existing){openRecipe(existing.id,true);return}
     openStudio();const p0=idea.prompt||("Készíts teljes receptet ehhez: "+idea.title+". "+idea.why);$("#studioPrompt").value=/\b\d+\s*(fő|adag|személy)/i.test(p0)?p0:(p0+" 4 főre.");studioGenerate()
   };
   copy.append(h,why,meta,btn);card.append(num,copy);box.appendChild(card)
 })
}
async function generateWhatCook(){
 if(whatCookFridgeBusy)return;
 const q=whatCookCombinedPrompt();if(!q){alert("Írd le legalább röviden, mire vágytok vagy mi van otthon.");return}
 busy(true,"Léna összerak 4 személyre szabott ötletet…");
 try{
  if(!puterAvailable())throw new Error("A Cookbook AI nem érhető el.");
  const resp=await cookbookAI().text(whatCookPromptText(q))
  whatCookIdeas=cleanWhatCookIdeas(parseRecipeJson(puterText(resp)));if(!whatCookIdeas.length)throw new Error("Nem érkezett használható ötlet.");
  renderWhatCookIdeas()
 }catch(e){console.error(e);$("#whatCookResults").innerHTML='<div class="empty-admin">Most nem sikerült AI-javaslatot kérni. A Recept Studio ettől még működik.</div>'}
 finally{busy(false)}
}


function readableVisionPrompt(r){
 return [
  "Te Léna vagy, a Léna Recepttár receptfeldolgozó asszisztense.",
  "A mellékelt képen egy receptkártya látható. A képen ténylegesen olvasható receptet alakítsd strukturált adattá.",
  "NE találj ki új hozzávalót, mennyiséget vagy elkészítési lépést. Ha egy rész nem olvasható biztosan, inkább hagyd ki.",
  "A hozzávalókat külön sorokban, mennyiséggel együtt add meg. Az elkészítést logikus, számozás nélküli lépésekre bontsd.",
  "A megjegyzésekbe csak a képen szereplő tippek/opciók kerüljenek.",
  "A recept címe kontextusként: "+r.title+".",
  "Válaszolj kizárólag érvényes JSON-nal, markdown nélkül ebben a sémában:",
  '{"ingredients":["..."],"steps":["..."],"notes":["..."]}'
 ].join("\n")
}
async function recipeImageFileForVision(r){
 if(!r||r.mime==="application/pdf")throw new Error("PDF automatikus feldolgozása még nem támogatott.");
 let src=r.file;
 if(r.central&&r.heroUrl)src=r.heroUrl;
 let blob=r._blob instanceof Blob?r._blob:null;
 if(!blob){
   if(!src)throw new Error("Ehhez a recepthez nincs feldolgozható kép.");
   const res=await fetch(src);
   if(!res.ok)throw new Error("A receptkép nem tölthető be.");
   blob=await res.blob()
 }
 if(!blob.type.startsWith("image/"))throw new Error("A receptkártya nem felismerhető képfájl.");
 const ext=(blob.type.split("/")[1]||"jpg").replace("jpeg","jpg").replace(/[^a-z0-9]/gi,"")||"jpg";
 return new File([blob],(r.title||"recept")+"."+ext,{type:blob.type})
}
function cleanReadableVision(v){
 if(!v||typeof v!=="object")throw new Error("A feldolgozás válasza nem értelmezhető.");
 const ingredients=Array.isArray(v.ingredients)?v.ingredients.map(String).map(s=>s.trim()).filter(Boolean):[];
 const steps=Array.isArray(v.steps)?v.steps.map(String).map(s=>s.trim()).filter(Boolean):[];
 const notes=Array.isArray(v.notes)?v.notes.map(String).map(s=>s.trim()).filter(Boolean):[];
 if(ingredients.length<2||steps.length<2)throw new Error("A képről nem sikerült elég receptadatot kiolvasni.");
 return{ingredients,steps,notes}
}
async function forceReadableProcessing(){
 if(!currentId)return;
 const r=getRecipe(currentId);if(!r)return;
 if(r.mime==="application/pdf"){alert("Ehhez most a képes receptfeldolgozás működik. A PDF-ekhez külön feldolgozást teszek majd.");openReadableEditor();return}
 busy(true,"⚡ Léna előkészíti a receptfeldolgozást…");
 try{
   ensurePuterAiSession();busy(true,"⚡ Léna feldolgozza a receptkártyát…");
   const file=await recipeImageFileForVision(r);
   const resp=await puterVisionChat(readableVisionPrompt(r),file);
   const out=cleanReadableVision(parseRecipeJson(puterText(resp)));
   setReadable(currentId,{status:"review",ingredients:out.ingredients,steps:out.steps,notes:out.notes,source:"vision_force_v1",updatedAt:new Date().toISOString()});
   renderReadableFor(currentId);setMode("readable");
   toast("⚡ Feldolgozva. Nézd át, majd jelöld Ellenőrzöttnek.");
 }catch(e){
   console.error("Recept feldolgozás hiba",e);
   const msg="A recept automatikus feldolgozása most nem sikerült ("+String(e?.code||e?.message||"AI-hiba").slice(0,120)+"). Megnyitom a kézi szerkesztőt, a recept megmarad.";
   alert(msg);
   openReadableEditor();
 }finally{busy(false)}
}
function handlePrepareReadable(){
 if(!currentId)return;
 const d=getReadable(currentId);
 if((d.status||"unprocessed")==="unprocessed")forceReadableProcessing();
 else openReadableEditor()
}

function openReadableEditor(){
 if(!currentId)return;const d=getReadable(currentId);
 $("#structuredStatus").value=d.status||"unprocessed";
 $("#ingredientsEditor").value=(d.ingredients||[]).join("\n");
 $("#stepsEditor").value=(d.steps||[]).join("\n");
 $("#notesEditor").value=(d.notes||[]).join("\n");
 $("#structuredDialog").showModal()
}
async function saveStructuredReadableToCloud(id,data){
 const r=getRecipe(id);if(!r)throw new Error("A recept nem található.");
 const previous=await dbGet(id),card=await recipeCardSourceBlob(r);
 await dbPut({
   id,title:r.title,category:r.category,originalName:previous?.originalName||r.originalName||r.title+".jpg",
   blob:card,mime:previous?.mime||r.mime||card.type||"image/jpeg",
   heroBlob:previous?.heroBlob||null,processBlob:previous?.processBlob||null,
   pending:true,localOverride:false,createdAt:previous?.createdAt||r.createdAt||Date.now(),
   readable:data,studio:!!(previous?.studio||r.studioData),studioData:previous?.studioData||r.studioData||null,
   youtubeId:String(r.youtubeId||previous?.youtubeId||"")
 });
 setReadable(id,data);
 const synced=await syncLocalRecipe(id,{silent:true,refresh:false});
 if(synced)await loadSharedRecipes(true);
 await loadCustomRecipes();
 return synced;
}
async function saveStructuredReadable(){
 if(!currentId)return;const id=currentId;
 const status=$("#structuredStatus").value,ingredients=splitLines($("#ingredientsEditor").value),steps=splitLines($("#stepsEditor").value),notes=splitLines($("#notesEditor").value);
 if(status==="verified"&&(!ingredients.length||!steps.length)){alert("Ellenőrzött recepthez kell legalább egy hozzávaló és egy elkészítési lépés.");return}
 busy(true,"Receptlépések helyi mentése…");
 try{
   const data={status,ingredients,steps,notes,source:"manual_cloud_editor",updatedAt:new Date().toISOString()};
   const synced=await saveStructuredReadableToCloud(id,data);
   $("#structuredDialog").close();renderReadableFor(id);setMode(status==="verified"?"readable":"original");
   toast(synced?"☁ A recept szövege felhőbe mentve, visszaellenőrizve.":pendingCloudNoticeV1159());
 }catch(e){console.error(e);alert("Nem sikerült a recept szövegét elmenteni: "+(e.message||e))}
 finally{busy(false)}
}
function resetIngredientChecks(){
 if(!currentId)return;const d=getReadable(currentId);(d.ingredients||[]).forEach((_,i)=>localStorage.removeItem(ingredientCheckKey(currentId,i)));(d.steps||[]).forEach((_,i)=>localStorage.removeItem(stepCheckKey(currentId,i)));renderReadableFor(currentId);toast("Minden pipa törölve.")
}
function changeReadableFont(delta){
 const n=Math.max(15,Math.min(26,currentReadableFont()+delta));localStorage.setItem("lena25:font",String(n));applyReadableFont()
}
async function clearStructuredOverride(){
 if(!currentId||!confirm("Visszaállítsuk a recept eredeti feldolgozott adatait a felhőben is?"))return;
 const id=currentId;
 try{
   if(!await HH_OWN_RECIPE_CLOUD_V1?.available?.())throw new Error("HealthHub bejelentkezés szükséges");
   const fallback=baseReadable[id]||{status:"unprocessed",ingredients:[],steps:[],notes:[]};
   const data={...fallback,updatedAt:new Date().toISOString()};
   const ok=await saveStructuredReadableToCloud(id,data);
   $("#structuredDialog").close();renderReadableFor(id);
   toast(ok?"☁ Eredeti receptadatok felhőbe visszaállítva.":"⚠️ A visszaállítás felhőszinkronra vár.");
 }catch(e){alert("A visszaállítás nem sikerült: "+(e.message||e))}
}

initCategoryStripScroll();
$("#healthBannerBtn").onclick=openHealth;$("#closeHealth").onclick=()=>$("#healthDialog").close();$("#healthRecipeSelect").onchange=e=>renderHealthResult(e.target.value);$("#healthAnalyzeBtn").onclick=()=>{const id=$("#healthRecipeSelect").value;if(id)estimateNutrition(id)};$("#nutriAnalyzeRecipe").onclick=()=>currentId&&estimateNutrition(currentId);$("#nutriSaveWeightV1154").onclick=saveFinishedWeightV1154;$("#nutriRefreshRecipe").onclick=()=>currentId&&estimateNutrition(currentId);
$("#whatCookBtn").onclick=openWhatCook;
$("#bannerHomeStock").onclick=openStudioStock;
$("#bannerTime").onclick=()=>openWhatCookWith("Kb. 30 percünk van, 4 főre szeretnénk valamit. ");
$("#bannerAvoid").onclick=()=>openWhatCookWith("4 főre főzünk. Ma kerüljük: ");
$("#bannerPersonal").onclick=openWhatCook;
$("#whatCookFridgeCameraBtn").onclick=()=>$("#whatCookFridgeCamera").click();
$("#whatCookFridgeGalleryBtn").onclick=()=>$("#whatCookFridgeGallery").click();
$("#whatCookFridgeCamera").onchange=e=>analyzeWhatCookFridge(e.target.files?.[0]);
$("#whatCookFridgeGallery").onchange=e=>analyzeWhatCookFridge(e.target.files?.[0]);
$("#whatCookFridgeClear").onclick=clearWhatCookFridge;
$("#whatCookDialog").addEventListener("close",clearWhatCookFridge);
$("#closeWhatCook").onclick=()=>$("#whatCookDialog").close();$("#generateWhatCook").onclick=generateWhatCook;$("#whatCookDialog").querySelectorAll("[data-what]").forEach(b=>b.onclick=()=>{$("#whatCookPrompt").value=b.dataset.what;generateWhatCook()});
$("#feedbackStars").querySelectorAll("button").forEach(b=>b.onclick=()=>setFeedbackRating(Number(b.dataset.rating)));$("#saveFeedback").onclick=saveCurrentFeedback;
$("#search").oninput=renderHome;$("#clearSearch").onclick=()=>{$("#search").value="";renderHome()};$("#favFilter").onclick=()=>{favoritesOnly=!favoritesOnly;renderHome()};
$("#prepareReadable").onclick=handlePrepareReadable;
$("#fontMinus").onclick=()=>changeReadableFont(-1);
$("#fontPlus").onclick=()=>changeReadableFont(1);
$("#resetChecks").onclick=resetIngredientChecks;
$("#cookModeBtn").onclick=openCookMode;$("#closeCookMode").onclick=closeCookMode;$("#cookPrev").onclick=cookPrev;$("#cookNext").onclick=cookNext;$("#cookTimerStart").onclick=startCookTimer;$("#cookTimerPause").onclick=pauseCookTimer;$("#cookTimerReset").onclick=resetCookTimer;
$("#cookTimerPresets").querySelectorAll("[data-cook-minutes]").forEach(b=>b.onclick=()=>startCookPreset(Number(b.dataset.cookMinutes)));
$("#cookTimerPlus1").onclick=()=>addCookTimer(60);$("#cookTimerPlus5").onclick=()=>addCookTimer(300);
$("#cookModeDialog").addEventListener("close",releaseCookWakeLock);
initGoldenTimer();
$("#homeTimerBtn").onclick=openHomeTimer;$("#recipeTimerBtn").onclick=openHomeTimer;$("#closeHomeTimer").onclick=closeHomeTimer;$("#homeTimerStart").onclick=toggleGoldenTimer;$("#homeTimerReset").onclick=resetGoldenTimer;$("#homeTimerStopAlarm").onclick=stopGoldenTimerAlarm;
$("#homeTimerMinus1").onclick=()=>adjustGoldenTimer(-60);$("#homeTimerPlus1").onclick=()=>adjustGoldenTimer(60);$("#homeTimerPlus5").onclick=()=>adjustGoldenTimer(300);
$("#homeTimerPresets").querySelectorAll("[data-home-timer-minutes]").forEach(b=>b.onclick=()=>setGoldenTimer(Number(b.dataset.homeTimerMinutes)));
$("#homeTimerDialog").onclick=e=>{if(e.target===$("#homeTimerDialog"))closeHomeTimer()};
$("#saveStructured").onclick=saveStructuredReadable;
$("#clearStructured").onclick=clearStructuredOverride;
$("#studioBtn").onclick=openStudio;$("#addRecipeBtn").onclick=openAdd;$("#chooseImageBtn").onclick=()=>$("#newImageInput").click();$("#newImageInput").onchange=e=>handleNewImage(e.target.files&&e.target.files[0]);$("#saveNewRecipe").onclick=saveNew;
function openShoHomeFromCookbook(){document.dispatchEvent(new Event("lena:book-home"));window.location.assign("/berlet-app/sh9/")}
$("#topHome").onclick=openShoHomeFromCookbook;$("#homeBtn").onclick=openShoHomeFromCookbook;$("#healthRadarExportBtn").onclick=()=>toast("❤️ HealthRadar export előkészítve. Ezt a funkciót később aktiváljuk.");$("#backBtn").onclick=()=>history.back();$("#shareBtn").onclick=shareCurrentRecipe;$("#editBtn").onclick=openEdit;$("#editFullRecipeBtn").onclick=openCurrentRecipeInStudio;$("#replaceCardImageBtn").onclick=()=>{if(!currentId)return;$("#replaceCardImageInput").value="";$("#replaceCardImageInput").click()};$("#replaceCardImageInput").onchange=e=>replaceCurrentCardImage(e.target.files?.[0]);$("#editRegenerateCard").onclick=openCurrentRecipeInStudio;
async function openRecipePhotoEditorV1(){
 if(!currentId)return;
 await openCurrentRecipeInStudio();
 if(!$("#studioDialog").open)return;
 requestAnimationFrame(()=>{$("#studioNewPhotoV1").scrollIntoView({block:"center",behavior:"instant"});$("#studioNewPhotoV1").focus({preventScroll:true})});
}
$("#recipeNewPhotoV1").onclick=openRecipePhotoEditorV1;
$("#editNewPhotoV1").onclick=openRecipePhotoEditorV1;$("#navHome").onclick=openShoHomeFromCookbook;$("#navFav").onclick=()=>{favoritesOnly=true;showHome(true)};$("#navAdmin").onclick=openAdmin;$("#navAsk").onclick=()=>{if(window.LENA_GOLDEN_IMPORT_V1)window.LENA_GOLDEN_IMPORT_V1.openAsk();else askLena()};
$("#closeAdmin").onclick=()=>$("#adminDialog").close();$("#addCategoryBtn").onclick=addManagedCategory;$("#newCategoryName").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addManagedCategory()}});$("#adminStudio").onclick=()=>{$("#adminDialog").close();openStudio()};$("#adminAddRecipe").onclick=()=>{$("#adminDialog").close();openAdd()};$("#syncSettingsBtn").onclick=openSyncSettings;$("#closeSync").onclick=()=>$("#syncDialog").close();$("#cloudSignIn").onclick=()=>cloudSignIn(false);$("#cloudSwitchAccount").onclick=()=>cloudSignIn(true);$("#cloudRefresh").onclick=cloudRefresh;
$("#syncLoginFormV1164").addEventListener("submit",submitCloudLoginV1164);$("#syncLoginCancelV1164").onclick=()=>{$("#syncLoginFormV1164").hidden=true;$("#syncLoginStateV1164").textContent=""};
$("#importLegacyPuterV1").onclick=importLegacyPuterV1;
$("#closeStudio").onclick=()=>$("#studioDialog").close();
$("#recipeImage").onclick=()=>{if(!document.body.classList.contains("original-card-fullscreen"))openRecipePhoto()};$("#closePhotoLightbox").onclick=closeRecipePhoto;$("#photoLightbox").onclick=e=>{if(e.target===$("#photoLightbox"))closeRecipePhoto()};$("#photoLightbox").addEventListener("close",()=>{if(photoLightboxObjectUrl){URL.revokeObjectURL(photoLightboxObjectUrl);photoLightboxObjectUrl=null}});
$("#studioGenerate").onclick=studioGenerate;$("#studioGenerateImage").onclick=()=>studioGenerateImage();$("#studioNewPhotoV1").onclick=()=>studioGenerateImage({photoOnly:true});$("#studioFridgeCameraBtn").onclick=()=>$("#studioFridgeCamera").click();$("#studioFridgeGalleryBtn").onclick=()=>$("#studioFridgeGallery").click();$("#studioFridgeCamera").onchange=e=>analyzeFridgePhoto(e.target.files&&e.target.files[0]);$("#studioFridgeGallery").onchange=e=>analyzeFridgePhoto(e.target.files&&e.target.files[0]);$("#studioUseInventory").onclick=()=>useFridgeInventory();$("#studioCardTab").onclick=()=>setStudioPreviewMode("card");$("#studioReadableTab").onclick=()=>setStudioPreviewMode("readable");
$("#studioRefine").onclick=studioRefine;
$("#studioRegenerateCard").onclick=()=>{studioCardDirty=true;studioPullEditor();renderStudioPreview();studioRenderExactCard()};
$("#studioFinalize").onclick=studioFinalize;
$("#studioChoosePhoto").onclick=()=>$("#studioPhotoInput").click();
$("#studioPhotoInput").onchange=e=>studioHandlePhoto(e.target.files&&e.target.files[0]);
["#studioTitle","#studioCategory","#studioServings","#studioTime","#studioIngredients","#studioSteps","#studioNotes"].forEach(s=>$(s).addEventListener("input",()=>{if(studioDraft)renderStudioPreview()}));
$("#recipeVideoCard").onclick=openYoutubePlayer;$("#closeYoutube").onclick=closeYoutubePlayer;$("#youtubeDialog").onclick=e=>{if(e.target===$("#youtubeDialog"))closeYoutubePlayer()};$("#youtubeDialog").addEventListener("close",()=>$("#youtubePlayer").removeAttribute("src"));
$("#editYoutubeUrl").addEventListener("input",renderEditYoutubePreview);$("#editYoutubeClear").onclick=()=>{$("#editYoutubeUrl").value="";renderEditYoutubePreview();$("#editYoutubeUrl").focus()};
$("#favBtn").onclick=()=>{if(!currentId)return;setFav(currentId,!isFav(currentId));$("#favBtn").textContent=isFav(currentId)?"★":"☆"};$("#originalMode").onclick=toggleOriginalFullscreen;$("#readableMode").onclick=()=>setMode("readable");$("#editReadable").onclick=editText;$("#saveRecipe").onclick=saveEdit;$("#deleteRecipe").onclick=deleteCurrent;$("#resetRecipe").onclick=resetCurrent;
$("#saveText").onclick=()=>{if(!currentId)return;setText(currentId,$("#textEditor").value);$("#textDialog").close();const t=getText(currentId);$("#readableText").textContent=t;$("#readableMode").hidden=!t;if(t){setMode("readable");toast("Javított receptszöveg elmentve.")}else{setMode("original");toast("Olvasható szöveg törölve.")}};
/* v1163: recipe metadata and nutrition live in HealthHub private storage.
 * Puter is retained only for optional AI generation and legacy read-only import. */
window.LENA_NUTRI_STANDARD_CONTEXT_V1155=Object.freeze({
 allRecipes,getRecipe,getReadable,getNutrition,recipeServingText,
 puterAvailable,ensureSignedIn:()=>cookbookAI().ensureReady(),loadNutritionCache,providerStatus:()=>cookbookAI().status(),
 healthHubReady:()=>HH_OWN_RECIPE_CLOUD_V1?.available?.(),
 chatNutrition:async prompt=>parseRecipeJson(await cookbookAI().text(prompt)),
 setCloudNutrition:async(id,value)=>HH_OWN_RECIPE_CLOUD_V1.putValue(NUTRI_KEY_PREFIX+id,value),
 getCloudNutrition:async id=>HH_OWN_RECIPE_CLOUD_V1.getValue(NUTRI_KEY_PREFIX+id),
 cacheNutrition:(id,value)=>{localStorage.setItem(nutriLocalKey(id),JSON.stringify(value));nutritionCache[id]=value;refreshBookNutri(id);},
 renderNutrition:id=>{
  refreshBookNutri(id);
  if(currentId===id){renderRecipeNutriStrip(id);renderNutriCard(id)}
  if($("#healthRecipeSelect")?.value===id)renderHealthResult(id);
 }
});
let __lastCentralRefresh=Date.now();
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-__lastCentralRefresh>15*60*1000){__lastCentralRefresh=Date.now();refreshSharedRecipes(true);loadTasteFeedback();loadNutritionCache()}if(!document.hidden&&$("#cookModeDialog").open&&!cookState.wakeLock)requestCookWakeLock()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.body.classList.contains("original-card-fullscreen"))setOriginalFullscreen(false)});
window.addEventListener("popstate",e=>{const st=e.state;if(st&&st.view==="recipe"&&st.id){openRecipe(st.id,false);return}showHome(false)});
function openInitialRoute(preservePending=false){
 const match=location.hash.match(/^#recipe=(.+)$/);let id=null;try{id=match?decodeURIComponent(match[1]):null}catch(e){}
 if(id&&getRecipe(id)){history.replaceState({view:"recipe",id},"",location.pathname+location.search+"#recipe="+encodeURIComponent(id));openRecipe(id,false);return}
 if(id&&preservePending){renderHome();return}
 history.replaceState({view:"home"},"",location.pathname+location.search+"#home");renderHome()
}
// Reuse existing verified-account catalogue and image blobs. No second view or UI layer.
async function hydrateCachedRecipeBook(accounts){
 const own=accounts.own,legacy=accounts.legacy;
 const catalogue=own?await RECIPE_ASSET_CACHE_V1?.catalogue(own):null;
 if(!catalogue||!readNutriCloudCache(own))return {complete:false,fresh:false};
 const result=await cardsFromCatalogueV1(catalogue.rows,own,true);
 let complete=result.next.length===catalogue.rows.length;
 if(legacy){
   const old=await RECIPE_ASSET_CACHE_V1?.catalogue(legacy);
   if(old){
     const extra=await cardsFromCatalogueV1(old.rows,legacy,true);
     complete=complete&&extra.next.length===old.rows.length;
     const ids=new Set(result.next.map(r=>r.id));
     for(const r of extra.next){
       if(ids.has(r.id)){URL.revokeObjectURL(r._url);continue}
       ids.add(r.id);result.next.push(r);
       if(extra.readable[r.id])result.readable[r.id]=extra.readable[r.id];
     }
   }
 }
 if(!complete){
   result.next.forEach(r=>URL.revokeObjectURL(r._url));
   return {complete:false,fresh:false};
 }
 applySharedCardsV1(result.next,result.readable);
 return {complete:true,fresh:!!RECIPE_ASSET_CACHE_V1?.fresh(catalogue)};
}
function publishRecipeBook(){
 window.LENA_RECIPE_BOOT_PENDING_V2=false;
 if(!currentId)openInitialRoute(false);
 window.LENA_RECIPE_LOCAL_FIRST_BOOT_V1=Date.now();
 window.LENA_NUTRI_STANDARD_V1155?.refresh?.();
}
function homeDataSignature(){
 return JSON.stringify([categoryConfig,visibleRecipes().map(r=>[r.id,r.title,r.category,r.file,r.pending])]);
}
window.LENA_RECIPE_BOOT_PENDING_V2=true;
(async()=>{
 migrateCanonicalBaseState();
 categoryConfig=categoryConfigLocal();
 // Existing authentication is mandatory for private cache access; do not weaken it.
 const [own,legacy]=await Promise.all([HH_OWN_RECIPE_CLOUD_V1?.account(),recipeCacheAccountKeyV1()]);
 const accounts={own,legacy};
 const cached=await hydrateCachedRecipeBook(accounts);
 if(cached.complete){
   await loadCustomRecipes();
   await loadNutritionCache(own,true);
   publishRecipeBook();
   const before=homeDataSignature();
   // Revalidate in the existing asynchronous boot, never block the warm first render.
   await Promise.all([
     cached.fresh?Promise.resolve():loadSharedRecipes(false,false,false,accounts),
     loadCloudRecipeMeta(),loadCategoryConfig(),loadTasteFeedback(),loadNutritionCache(own)
   ]);
   if(!currentId&&before!==homeDataSignature())renderHome();
   window.LENA_NUTRI_STANDARD_V1155?.refresh?.();
 }else if(own||legacy){
   // First visit / missing cache: assemble available data before rendering the list.
   await Promise.all([loadSharedRecipes(false,false,false,accounts),loadCloudRecipeMeta(),
     loadCategoryConfig(),loadTasteFeedback(),loadNutritionCache(own)]);
   await loadCustomRecipes();
   publishRecipeBook();
 }else{
   // Signed-out / unavailable cloud: retain existing local recipes and pending edits.
   await loadCustomRecipes();
   await loadNutritionCache(null,true);
   publishRecipeBook();
 }
 updateStudioProviderBadge();
 if(await HH_OWN_RECIPE_CLOUD_V1?.available?.())await syncPendingToCloud();
})().catch(async e=>{
 console.error(e);
 if(window.LENA_RECIPE_BOOT_PENDING_V2){
   try{await loadCustomRecipes();mergeCachedNutrition(null)}catch(_){}
   publishRecipeBook();
 }
});
