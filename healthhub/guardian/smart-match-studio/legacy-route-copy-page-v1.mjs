import {selectableLegacy} from "./studio-guardian-select-v1.mjs";
import {previewCopy,commitCopy} from "./legacy-route-copy-v1.mjs";
const $=id=>document.getElementById(id);
let plan=null;
const read=()=>[selectableLegacy(localStorage,"monika"),selectableLegacy(localStorage,"zsolt")];
const status=message=>{$("copyStatus").textContent=message};
function clear(){plan=null;$("commitCopy").disabled=true;$("copyList").replaceChildren()}
function render(){
 clear();
 try{
  plan=previewCopy(localStorage,...read());
  for(const row of plan.rows){
   const a=document.createElement("article");a.className="entry";
   const title=document.createElement("strong"),detail=document.createElement("p");
   title.textContent=row.title;detail.textContent=({copy:"Másolható",existing:"Meglévő",review:"Kihagyva"}[row.status])+" · "+row.reason;
   a.append(title,detail);$("copyList").append(a);
  }
  status(plan.additions.length+" új, másolható útvonal. A mentés után Zsolt profiljában válaszd ki a kívánt sémát.");
  $("commitCopy").disabled=!plan.additions.length;
 }catch(e){clear();status(e.message)}
}
$("previewCopy").addEventListener("click",render);
$("commitCopy").addEventListener("click",()=>{
 if(!plan||!confirm("Mónika → Zsolt: "+plan.additions.length+" útvonal másolása? Az aktív utak változatlanok maradnak."))return;
 try{const n=commitCopy(localStorage,...read(),plan);clear();status("✓ "+n+" útvonal másolva. Válts Zsolt profiljára, és válaszd ki a kívánt útvonalat a Smart Match Studio-ban.")}
 catch(e){clear();status("A másolás nem igazolható: "+e.message)}
});
window.addEventListener("storage",()=>{clear();status("A helyi adatok megváltoztak. Kérj új előnézetet.")});
if(localStorage.getItem("hh-profile")!=="m"){$("previewCopy").disabled=true;status("Válts Mónika profiljára a másoláshoz.")}
