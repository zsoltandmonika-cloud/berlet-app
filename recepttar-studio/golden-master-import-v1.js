/* Explicit, validated draft handoff. No external chat access, no automatic save. */
(function(){
 "use strict";
 const by=id=>document.getElementById(id);
 const ask=by("gmAskDialogV1"),dialog=by("gmImportDialogV1"),status=by("gmImportStatusV1"),input=by("gmImportTextV1"),theme=by("gmThemeV1");
 if(!ask||!dialog||!input)return;
 const allowedThemes=["golden","christmas","easter","thanksgiving"];
 function applyTheme(value){
  const v=allowedThemes.includes(value)?value:"golden";
  document.documentElement.dataset.cookbookTheme=v;
  if(theme)theme.value=v;
  return v
 }
 try{applyTheme(localStorage.getItem("lena:golden-theme:v1"))}catch(_){applyTheme("golden")}
 if(theme)theme.onchange=()=>{const v=applyTheme(theme.value);try{localStorage.setItem("lena:golden-theme:v1",v)}catch(_){}};
 function normalize(value){return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}
 function parse(raw){
  if(typeof raw!=="string"||raw.length>100000)throw Error("A recept szövege túl hosszú vagy hiányzik.");
  const clean=raw.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"");
  let obj;try{obj=JSON.parse(clean)}catch(_){throw Error("Nem érvényes JSON. Másold a teljes recept JSON-blokkot.")}
  if(!obj||typeof obj!=="object"||Array.isArray(obj))throw Error("Egy receptobjektum szükséges.");
  function field(key,max,required=false){
   const value=obj[key];
   if(value==null&&!required)return "";
   if(typeof value!=="string"||value.length>max||required&&!value.trim())throw Error("Hiányzó vagy hibás mező: "+key);
   return value.trim()
  }
  function lines(key,required=false){
   const value=obj[key];
   if(value==null&&!required)return [];
   if(!Array.isArray(value)||value.length>100||required&&!value.length||value.some(v=>typeof v!=="string"||!v.trim()||v.length>3000))throw Error("Hibás lista: "+key);
   return value.map(v=>v.trim())
  }
  const title=field("title",250,true);
  return {title,category:field("category",100),servings:field("servings",100),time:field("time",100),difficulty:field("difficulty",100),ingredients:lines("ingredients",true),steps:lines("steps",true),notes:lines("notes")}
 }
 function duplicate(d,recipes){
  const key=normalize(d.title);
  return recipes.find(r=>!r.deleted&&normalize(r.title)===key)||null
 }
 function showImport(){status.textContent="";input.value="";if(!dialog.open)dialog.showModal()}
 const prompt='Az előző receptet add meg egyetlen érvényes JSON objektumként a Léna Recepttárhoz. Mezők: title, category, servings, time, difficulty (szöveg); ingredients, steps, notes (szövegtömb). Minden hozzávalót, pontos mennyiséget, lépést és megjegyzést őrizz meg. Ismeretlen adat legyen üres szöveg. Ne generálj layoutot, képet vagy tápértéket. Csak a JSON-t add.';
 by("gmAskNewV1").onclick=()=>{ask.close();openStudio()};
 by("gmAskImportV1").onclick=()=>{ask.close();showImport()};
 by("gmAskChatV1").onclick=()=>{ask.close();askLena()};
 by("gmAskCloseV1").onclick=()=>ask.close();
 by("gmImportCloseV1").onclick=()=>dialog.close();
 by("gmStudioImportV1").onclick=showImport;
 by("gmImportPromptV1").onclick=async()=>{
  try{await navigator.clipboard.writeText(prompt);status.textContent="Utasítás másolva. Illeszd be a ChatGPT beszélgetésbe."}
  catch(_){status.textContent=prompt}
 };
 by("gmImportPreviewV1").onclick=()=>{
  try{
   const draft=parse(input.value),existing=duplicate(draft,allRecipes());
   if(existing){status.textContent="Már van ilyen nevű recept: "+existing.title+". Az eredeti változat nem módosult. Adj eltérő nevet, ha külön változatot szeretnél.";return}
   const cats=allCategories();
   const category=cats.find(c=>normalize(c)===normalize(draft.category));
   draft.category=category||studioCategoryFromPrompt(draft.title+" "+draft.ingredients.join(" "));
   if(by("studioDialog").open&&studioDraft&&!window.confirm("Az aktuális, nem mentett szerkesztés helyett az importált receptet nyitod meg. Folytatod?"))return;
   dialog.close();
   if(by("studioDialog").open){resetStudio();studioEditingId=null}else openStudio();
   studioDraft=draft;studioFillEditor();by("studioPreview").hidden=false;renderStudioPreview();
   by("studioStatus").textContent="✓ Importált recept. Ellenőrizd az adatokat, adj hozzá fotót, ha szeretnél, majd véglegesítsd.";
   studioRenderExactCard()
  }catch(e){status.textContent=String(e?.message||e)}
 };
 window.LENA_GOLDEN_IMPORT_V1=Object.freeze({parse,duplicate,openAsk:()=>ask.showModal(),showImport,applyTheme});
})();
