/* Explicit, same-device Mónika -> Zsolt copy of legacy Smart Match templates.
 * No tracker changes, no activation, no session state, no network or other writes.
 * Known family aliases already have independent target templates; never overwrite them.
 */
const SRC="sh9-smart-match-templates-v1-m",DST="sh9-smart-match-templates-v1-z";
const idOK=x=>typeof x==="string"&&/^[\w-]{1,89}$/.test(x)&&!x.startsWith("studio-");
const aliases=Object.freeze({
 "home-citronella-260":"zsolt-home-citronella-260",
 "family-home-to-david-anna":"zsolt-home-to-david-anna",
 "family-david-anna-to-home":"zsolt-david-anna-to-home",
 "family-home-to-david-anna-ii":"zsolt-home-to-david-anna-ii",
 "family-david-anna-to-home-ii":"zsolt-david-anna-to-home-ii"
});
const strings=["title","type","originLabel","destinationLabel","originStop","transferStop","targetStop","targetAfterStop","targetRoute","targetHeadsign","feederHeadsign","destinationTransitStop","routePriority","routeSource","walkEstimate","optionalLastBusStop"];
const numbers=["startHour","endHour","originWalkMin","originSafetyMin","transferWalkMin","transferSafetyMin","maxWaitMin","maxTransferMeters","destinationWalkMin"];
const arrays=["targetRoutes","feederRoutes","optionalLastBusRoutes","optionalShortWalkTrams"];
const schema="sh9.smart-match.template/1";
function read(raw,profile){
 const a=JSON.parse(raw??"[]");
 if(!Array.isArray(a)||a.some(x=>!x||x.profile!==profile||!idOK(x.id))||new Set(a.map(x=>x.id)).size!==a.length)throw Error("A mentett útvonaltár nem olvasható biztonságosan.");
 return a;
}
function validateVisible(a,profile){
 if(!Array.isArray(a)||a.some(x=>!x||x.profile!==profile||!idOK(x.id))||new Set(a.map(x=>x.id)).size!==a.length)throw Error("Érvénytelen útvonallista.");
 return a;
}
function copyOne(x){
 // The original homebound template predates the explicit type field.
 const type=x.type===undefined&&Array.isArray(x.feederRoutes)&&x.feederRoutes.length?"transfer":x.type;
 if(x.schema!==schema||x.multiLegDraft===true||x.favoriteRoute===true||Number.isInteger(x.originFavoriteSlot)||Number.isInteger(x.destinationFavoriteSlot)||!["walk","transfer"].includes(type)||typeof x.title!=="string"||!x.title.trim()||x.title.length>100||typeof x.targetRoute!=="string"||!x.targetRoute.trim()||x.targetRoute.length>20||typeof x.targetStop!=="string"||!x.targetStop.trim())throw Error("Külön ellenőrzést igényel.");
 const out={schema,id:x.id,profile:"zsolt",type};
 for(const k of strings){const v=x[k];if(v===undefined)continue;if(v===null&&k==="optionalLastBusStop"){out[k]=v;continue}if(typeof v!=="string"||v.length>1000)throw Error("Érvénytelen útvonalmező.");out[k]=k==="title"?v.replace(/^Mónika\s*·\s*/u,"Zsolt · "):v}
 for(const k of numbers){const v=x[k];if(v===undefined)continue;if(!Number.isFinite(v)||v<0||v>10000)throw Error("Érvénytelen időparaméter.");out[k]=v}
 if(!Number.isFinite(out.startHour)||!Number.isFinite(out.endHour)||out.startHour<0||out.endHour>24||out.startHour>=out.endHour)throw Error("Érvénytelen időablak.");
 for(const k of arrays){const v=x[k];if(v===undefined)continue;if(!Array.isArray(v)||v.length>30||v.some(s=>typeof s!=="string"||s.length>30))throw Error("Érvénytelen járatlista.");out[k]=[...v]}
 if(!Array.isArray(out.feederRoutes)||out.type==="transfer"&&(!out.feederRoutes.length||!out.originStop||!out.transferStop))throw Error("Hiányos csatlakozás.");
 if(x.reverseId!==undefined&&x.reverseId!==null){if(!idOK(x.reverseId)||x.reverseId===x.id)throw Error("Érvénytelen irányváltás.");out.reverseId=x.reverseId}
 if(x.flowSteps!==undefined){if(!Array.isArray(x.flowSteps)||x.flowSteps.length>30)throw Error("Érvénytelen útvonallépés.");out.flowSteps=x.flowSteps.map(s=>{if(!s||!["role","label","detail"].every(k=>typeof s[k]==="string"&&s[k].length<=500))throw Error("Érvénytelen útvonallépés.");return {role:s.role,label:s.label,detail:s.detail}})}
 // Do not copy pinned, boarding, focus, arrival target dates or live observations.
 return out;
}
function sameRoute(a,b){
 try{
  const comparable=x=>{const c=copyOne(x);delete c.title;return JSON.stringify(c)};
  return comparable(a)===comparable(b);
 }catch(_){return false}
}
export function previewCopy(storage,sourceVisible,targetVisible){
 if(storage.getItem("hh-profile")!=="m")throw Error("Válts Mónika profiljára a másoláshoz.");
 const sourceRaw=storage.getItem(SRC),targetRaw=storage.getItem(DST);
 const sourceSaved=read(sourceRaw,"monika"),targetSaved=read(targetRaw,"zsolt");
 const source=validateVisible(sourceVisible,"monika"),target=validateVisible(targetVisible,"zsolt");
 // Every saved entry must survive the existing library adapter.
 for(const [saved,visible] of [[sourceSaved,source],[targetSaved,target]])if(saved.some(x=>!visible.some(y=>y.id===x.id&&JSON.stringify(x)===JSON.stringify(y))))throw Error("Az útvonaltár megváltozott; nyisd meg újra.");
 const sourceById=new Map(source.map(x=>[x.id,x])),targetById=new Map(target.map(x=>[x.id,x]));
 const seen=new Set(),additions=[],rows=[];
 for(const item of source){
  if(seen.has(item.id))continue;
  const group=[item];seen.add(item.id);
  if(item.reverseId){const other=sourceById.get(item.reverseId);if(!other||other.reverseId!==item.id||seen.has(other.id)){rows.push({ids:[item.id],title:item.title||item.id,status:"review",reason:"Hiányzó vagy nem kölcsönös iránypár."});continue}group.push(other);seen.add(other.id)}
  const row={ids:group.map(x=>x.id),title:group.map(x=>x.title||x.id).join(" / ")};
  if(group.some(x=>Object.hasOwn(aliases,x.id))){
   const present=group.every(x=>Object.hasOwn(aliases,x.id)&&targetById.has(aliases[x.id]));
   rows.push({...row,status:present?"existing":"review",reason:present?"Meglévő saját Zsolt-sablon; nem írjuk felül.":"A saját megfelelője külön ellenőrzést igényel."});continue;
  }
  let copies;
  try{copies=group.map(copyOne)}catch(e){rows.push({...row,status:"review",reason:e.message});continue}
  const conflicts=copies.some(x=>targetById.has(x.id)&&!sameRoute(targetById.get(x.id),x));
  if(conflicts){rows.push({...row,status:"review",reason:"Azonos azonosító, eltérő saját útvonal; nem írjuk felül."});continue}
  const pending=copies.filter(x=>!targetById.has(x.id));
  if(!pending.length){rows.push({...row,status:"existing",reason:"Már létezik."});continue}
  if(target.length+additions.length+pending.length>24){rows.push({...row,status:"review",reason:"A meglévő 24-es helyi sablonlimit."});continue}
  additions.push(...pending);rows.push({...row,status:"copy",reason:pending.length+" új sablon."});
 }
 return {sourceRaw,targetRaw,sourceSnapshot:JSON.stringify(source),targetSnapshot:JSON.stringify(target),additions,rows};
}
export function commitCopy(storage,sourceVisible,targetVisible,preview){
 const fresh=previewCopy(storage,sourceVisible,targetVisible);
 if(!preview||JSON.stringify(fresh)!==JSON.stringify(preview))throw Error("Az előnézet óta változott az útvonaltár; kérj új előnézetet.");
 if(!fresh.additions.length)return 0;
 // One atomic localStorage write; no change to source, active pins or other keys.
 if(storage.getItem("hh-profile")!=="m"||storage.getItem(SRC)!==fresh.sourceRaw||storage.getItem(DST)!==fresh.targetRaw)throw Error("Az útvonaltár megváltozott.");
 const next=JSON.stringify([...read(fresh.targetRaw,"zsolt"),...fresh.additions]);
 storage.setItem(DST,next);
 if(storage.getItem(DST)!==next)throw Error("A mentés nem igazolható; ellenőrizd az útvonaltárat.");
 return fresh.additions.length;
}
