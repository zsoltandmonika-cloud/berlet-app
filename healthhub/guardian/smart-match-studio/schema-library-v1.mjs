/* Profile-aware Studio library. Browser-local, same origin/device.
 * Shared entries are readable by either household profile, owner edits only.
 * One atomic storage record: schema pairs are never half-written.
 * No cloud sync, no writes into legacy template/active-pin/session keys. */
import {SCHEMA,profileCanUse,buildSchema} from "./schema-core-v1.mjs";
export const LIBRARY_KEY="sho-smart-match-studio-library-v1";
const profiles=["monika","zsolt"],empty=()=>({version:1,revision:0,schemas:[],active:{monika:null,zsolt:null}});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function validId(id){return typeof id==="string"&&/^studio-[a-zA-Z0-9-]{1,83}$/.test(id)}
function validSchema(s){
 return s?.schema===SCHEMA&&validId(s.id)&&profiles.includes(s.owner)&&typeof s.shared==="boolean"&&
  typeof s.title==="string"&&s.title.length>0&&s.title.length<=85&&
  typeof s.origin==="string"&&s.origin.length>0&&s.origin.length<=85&&
  typeof s.destination==="string"&&s.destination.length>0&&s.destination.length<=85&&
  (s.reverseId===null||validId(s.reverseId)&&s.reverseId!==s.id)&&Array.isArray(s.legs)&&s.legs.length>0&&
  s.legs.every(l=>l&&typeof l.routeId==="string"&&typeof l.line==="string"&&typeof l.mode==="string"&&typeof l.direction==="string"&&typeof l.from?.id==="string"&&typeof l.to?.id==="string")&&
  Array.isArray(s.transitions)&&s.transitions.length===s.legs.length-1;
}
export function readLibrary(storage){
 const raw=storage.getItem(LIBRARY_KEY);
 if(raw===null)return empty();
 let doc;
 try{doc=JSON.parse(raw)}catch(_){throw Error("studio_library_corrupt")}
 if(doc?.version!==1||!Number.isSafeInteger(doc.revision)||doc.revision<0||!Array.isArray(doc.schemas)||!doc.schemas.every(validSchema)||new Set(doc.schemas.map(s=>s.id)).size!==doc.schemas.length||!doc.active||!profiles.every(p=>own(doc.active,p)&&(doc.active[p]===null||doc.schemas.some(s=>s.id===doc.active[p]&&profileCanUse(s,p)))))throw Error("studio_library_corrupt");
 return doc;
}
function writeLibrary(storage,before,next){
 if(readLibrary(storage).revision!==before.revision)throw Error("studio_library_changed");
 const doc={...next,version:1,revision:before.revision+1},raw=JSON.stringify(doc);
 storage.setItem(LIBRARY_KEY,raw);
 if(storage.getItem(LIBRARY_KEY)!==raw)throw Error("studio_library_write_unconfirmed");
 return doc;
}
export function visibleSchemas(doc,profile){return doc.schemas.filter(s=>profileCanUse(s,profile))}
function assertProfile(profile){if(!profiles.includes(profile))throw Error("studio_profile_invalid")}
function checkedEvidence(schema,proof,now){
 if(!proof||proof.source!=="BKK Zrt., CC BY 4.0"||proof.available!==true||!Array.isArray(proof.legs)||proof.legs.length!==schema.legs.length||
  !Number.isFinite(Date.parse(proof.generatedAt))||Date.parse(proof.generatedAt)>now+60000||now-Date.parse(proof.generatedAt)>=36*3600000||
  !proof.legs.every((p,i)=>p.available===true&&p.count>0&&p.routeId===schema.legs[i].routeId&&p.line===schema.legs[i].line&&p.fromStopId===schema.legs[i].from.id&&p.toStopId===schema.legs[i].to.id))throw Error("studio_service_not_verified");
}
// Validation proof is not persisted as a permanent authorization. Runtime
// must recheck official service each time a schema is activated.
export function saveSchemas(storage,index,profile,entries,{activateId=null,now=Date.now()}={}){
 assertProfile(profile);
 const before=readLibrary(storage);
 if(!Array.isArray(entries)||!entries.length)throw Error("studio_save_empty");
 const incoming=entries.map(({schema,proof})=>{
  const checked=buildSchema(index,schema);
  if(checked.owner!==profile)throw Error("studio_owner_required");
  if(before.schemas.some(s=>s.id===checked.id&&s.owner!==profile))throw Error("studio_owner_required");
  checkedEvidence(checked,proof,now);
  return checked;
 });
 if(new Set(incoming.map(s=>s.id)).size!==incoming.length)throw Error("studio_duplicate_id");
 const ids=new Set(incoming.map(s=>s.id));
 const schemas=[...before.schemas.filter(s=>!ids.has(s.id)),...incoming];
 for(const s of schemas){
  if(!s.reverseId)continue;
  const reverse=schemas.find(x=>x.id===s.reverseId);
  if(!reverse||reverse.reverseId!==s.id||reverse.owner!==s.owner||reverse.shared!==s.shared)throw Error("studio_pair_invalid");
 }
 const active={...before.active};
 for(const p of profiles)if(active[p]&&!schemas.some(s=>s.id===active[p]&&profileCanUse(s,p)))active[p]=null;
 if(activateId!==null){
  if(!incoming.some(s=>s.id===activateId))throw Error("studio_activation_invalid");
  active[profile]=activateId;
 }
 return writeLibrary(storage,before,{schemas,active});
}
export function activateSchema(storage,profile,id,proof,{now=Date.now()}={}){
 assertProfile(profile);
 const before=readLibrary(storage),schema=visibleSchemas(before,profile).find(s=>s.id===id);
 if(!schema)throw Error("studio_activation_invalid");
 checkedEvidence(schema,proof,now);
 return writeLibrary(storage,before,{schemas:before.schemas,active:{...before.active,[profile]:id}});
}
export function removeSchema(storage,profile,id){
 assertProfile(profile);
 const before=readLibrary(storage),s=before.schemas.find(s=>s.id===id);
 if(!s||s.owner!==profile)throw Error("studio_owner_required");
 // Deletion is explicit and scoped to the requested schema. An existing
 // reciprocal schema is retained as a standalone route, never silently lost.
 const schemas=before.schemas.filter(x=>x.id!==id).map(x=>x.reverseId===id?{...x,reverseId:null}:x);
 const active={...before.active};
 for(const p of profiles)if(active[p]===id)active[p]=null;
 return writeLibrary(storage,before,{schemas,active});
}
