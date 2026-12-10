import {profileSamples} from "./studio-route-registry-v1.mjs";
import {readStudioTemplate,isStudioId} from "./schema-tracker-bridge-v1.mjs";
import {verifyStudioSelection,familyRoute,familyProgress,journeyKey,FAMILY_KEY,STUDIO_SESSION_KEY} from "./schema-runtime-v1.mjs";
import {BOARDING_KEY,readConfirmedLeg} from "../smart-match-boarding-lock-v1.mjs?v=4";
const code=p=>p==="monika"?"m":"z";
const key=p=>"sh9-smart-match-templates-v1-"+code(p),active=p=>"sh9-smart-match-active-pin-v1-"+code(p),auto="sh9-smart-location-switch-v1-m";
const valid=(x,p)=>x&&x.profile===p&&typeof x.id==="string"&&/^[\w-]{1,90}$/.test(x.id)&&!isStudioId(x.id)&&typeof x.targetRoute==="string";
function list(storage,p){const a=JSON.parse(storage.getItem(key(p))||"[]");if(!Array.isArray(a))throw Error("A mentett útvonaltár nem olvasható.");return a}
function builtins(storage,p){const k=p==="monika"?"sh9-smart-match-deleted-samples-v940":"sh9-smart-match-deleted-samples-v940-z",a=JSON.parse(storage.getItem(k)||"[]");return profileSamples(p).filter(x=>!Array.isArray(a)||!a.includes(x.id))}
export function selectableLegacy(storage,p){const a=list(storage,p).filter(x=>valid(x,p)),ids=new Set(a.map(x=>x.id));return [...a,...builtins(storage,p).filter(x=>!ids.has(x.id))]}
function lookup(storage,p,id){return isStudioId(id)?readStudioTemplate(storage,p,id):selectableLegacy(storage,p).find(x=>x.id===id)||null}
function locked(storage,session,p,now){const c=code(p),record=JSON.parse(session.getItem(BOARDING_KEY+c)||"null");if(readConfirmedLeg(record,c,now))return true;const id=storage.getItem(active(p)),item=id&&lookup(storage,p,id);if(!item||!familyRoute(item))return false;return !!familyProgress(item,JSON.parse(session.getItem(journeyKey(item,c))||"null"),now)?.boarded}
export async function activateGuardianRoute(storage,session,p,id,{stillCurrent=()=>true,verify=verifyStudioSelection,now=()=>Date.now()}={}){
 if(!["monika","zsolt"].includes(p)||!stillCurrent()||storage.getItem("hh-profile")!==code(p))throw Error("A profil megváltozott.");
 const old=storage.getItem(active(p)),item=lookup(storage,p,id);if(!item)throw Error("Ez az útvonal nem elérhető.");
 if(old!==id&&locked(storage,session,p,now()))throw Error("Előbb szállj le az aktuális járműről.");
 const checked=isStudioId(id)?await verify(storage,p,id):item;
 if(!checked||checked.id!==id||checked.profile!==p||!stillCurrent()||storage.getItem("hh-profile")!==code(p)||storage.getItem(active(p))!==old)throw Error("Az útvonal vagy a profil megváltozott.");
 if(old!==id&&locked(storage,session,p,now()))throw Error("Előbb szállj le az aktuális járműről.");
 if(!isStudioId(id)){
  const a=list(storage,p),latest=selectableLegacy(storage,p),selected=latest.find(x=>x.id===id);
  if(!selected)throw Error("Az útvonal már nem elérhető.");
  const additions=[selected,latest.find(x=>x.id===selected.reverseId)].filter(x=>x&&!a.some(y=>y?.id===x.id));
  if(additions.length)storage.setItem(key(p),JSON.stringify([...a,...additions]));
 }
 if(p==="monika")storage.setItem(auto,"off");
 storage.setItem(active(p),id);
 if(storage.getItem(active(p))!==id)throw Error("A kitűzés nem menthető.");
 if(old!==id){for(const k of [FAMILY_KEY+code(p),STUDIO_SESSION_KEY+code(p),...(p==="monika"?["hh-smart-match-transfer-v1:m","hh-smart-match-work-transfer-v1:m"]:[])])session.removeItem(k)}
 return checked;
}
