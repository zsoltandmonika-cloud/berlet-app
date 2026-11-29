/* Read-only Golden Master overview. Recipe IDs, original assets, checklists,
   existing Nutrition flows and edit/save functions remain authoritative. */
(function(){
 "use strict";
 const by=id=>document.getElementById(id);
 const view=by("recipeView"),card=by("goldenMasterV1"),back=by("goldenMasterReturnV1");
 if(!view||!card||!back)return;
 const pilotId="lena-csabai-kolbaszos-burgonyaleves-dupla-2026";
 const cls="golden-master-overview-v1";
 let selected=null,active=false;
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
 function leaveOverview(){
  active=false;view.classList.remove(cls);card.hidden=true;back.hidden=!selected;
 }
 function reset(){selected=null;leaveOverview()}
 function show(id){
  reset();
  if(id!==pilotId||importMode())return false;
  const r=getRecipe(id),d=getReadable(id);
  if(!r||r.deleted||!d?.ingredients?.length||!d?.steps?.length)return false;
  selected=id;
  const studio=r.studioData||{};
  text("gmTitleV1",r.title);text("gmServingsV1",studio.servings);text("gmTimeV1",studio.time);text("gmDifficultyV1",studio.difficulty);
  const hero=by("gmHeroV1");hero.alt=r.title+" · illusztráció";
  hero.onerror=()=>{hero.onerror=null;hero.src="assets/golden-master-csabai-hero-v1.svg"};
  hero.src="assets/golden-master-csabai-photo-preview-v1.svg";
  list("gmIngredientsV1",d.ingredients);list("gmStepsV1",d.steps);nutrition(id);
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
 window.LENA_GOLDEN_MASTER_PILOT_V1=Object.freeze({show,reset,leaveOverview,nutrition});
 if(typeof currentId!=="undefined"&&currentId)show(currentId);
})();
