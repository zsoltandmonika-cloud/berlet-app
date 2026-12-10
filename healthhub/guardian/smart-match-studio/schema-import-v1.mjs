/* Explicit, same-tab Smart Trip → Studio draft. No clocks, provider payloads,
 * saved trip identifiers, private coordinates or auto-activation are retained.
 * Native BKK results expose names; the Studio independently resolves exact IDs. */
import {SOURCE,legChoices} from "./schema-core-v1.mjs";
export const HANDOFF_KEY="sho-smart-match-studio-import-v1";
const MODES=new Set(["bus","tram","metro","trolley","hev","rail","other"]);
const clean=(v,max=120)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=max?v.trim():null;
const fold=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const profileOf=p=>p==="m"||p==="monika"?"monika":p==="z"||p==="zsolt"?"zsolt":null;
export function nativeImportDraft(journey,profile,now=Date.now()){
 const owner=profileOf(profile);
 if(!owner||journey?.source!==SOURCE||journey.coverage!=="stop-to-stop"||!Array.isArray(journey.legs)||!journey.legs.length)throw Error("studio_import_native_only");
 const origin=clean(journey.from,85),destination=clean(journey.to,85);
 if(!origin||!destination)throw Error("studio_import_places_invalid");
 const legs=journey.legs.map(l=>{
  const mode=l.mode==="train"?"rail":l.mode;
  const line=clean(l.line,16),from=clean(l.from),to=clean(l.to),headsign=clean(l.headsign||"",120)||"";
  if(l.source!==SOURCE||l.coverage!=="stop-to-stop"||!MODES.has(mode)||!line||!from||!to||fold(from)===fold(to))throw Error("studio_import_leg_invalid");
  return {mode,line,from,to,headsign};
 });
 if(fold(legs[0].from)!==fold(origin)||fold(legs.at(-1).to)!==fold(destination))throw Error("studio_import_places_mismatch");
 return {version:1,source:SOURCE,owner,origin,destination,title:(origin+" → "+destination).slice(0,85),legs,createdAt:now};
}
export function writeImportDraft(storage,journey,profile,now=Date.now()){
 const draft=nativeImportDraft(journey,profile,now),raw=JSON.stringify(draft);
 storage.setItem(HANDOFF_KEY,raw);
 if(storage.getItem(HANDOFF_KEY)!==raw)throw Error("studio_import_write_failed");
 return draft;
}
export function readImportDraft(storage,profile,now=Date.now()){
 const raw=storage.getItem(HANDOFF_KEY);if(raw===null)return null;
 let d;try{d=JSON.parse(raw)}catch(_){throw Error("studio_import_corrupt")}
 if(d?.version!==1||d.source!==SOURCE||d.owner!==profileOf(profile)||!Number.isSafeInteger(d.createdAt)||d.createdAt>now+1000||now-d.createdAt>3600000||!Array.isArray(d.legs)||!d.legs.length)throw Error("studio_import_expired_or_profile");
 // Rebuild using a strict whitelist, never trust arbitrary storage fields.
 const checked=nativeImportDraft({source:SOURCE,coverage:"stop-to-stop",from:d.origin,to:d.destination,legs:d.legs.map(l=>({...l,source:SOURCE,coverage:"stop-to-stop"}))},d.owner,d.createdAt);
 return checked;
}
export function clearImportDraft(storage,profile,now=Date.now()){
 if(readImportDraft(storage,profile,now))storage.removeItem(HANDOFF_KEY);
}
export function resolveImport(index,draft){
 return draft.legs.map(l=>{
  // Native names may differ only by punctuation/accent. Map to official names
  // with exact normalized equality, never nearest unrelated station.
  const fromNames=new Set(),toNames=new Set();
  for(const r of index.routes)if(r.mode===l.mode&&r.line===l.line)for(const s of r.stops){
   if(fold(s.name)===fold(l.from))fromNames.add(s.name);
   if(fold(s.name)===fold(l.to))toNames.add(s.name);
  }
  const found=new Map();
  for(const from of fromNames)for(const to of toNames)for(const c of legChoices(index,from,to,{line:l.line,mode:l.mode})){
   const k=[c.routeId,c.direction,c.from.id,c.to.id].join("|");found.set(k,c);
  }
  let choices=[...found.values()];
  if(l.headsign){
   const matching=choices.filter(c=>fold(c.headsign)===fold(l.headsign));
   if(matching.length)choices=matching;
  }
  return {from:l.from,to:l.to,line:l.line,mode:l.mode,choices};
 });
}
