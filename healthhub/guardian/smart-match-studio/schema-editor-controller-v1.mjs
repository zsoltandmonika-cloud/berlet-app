/* Studio controller: UI-independent operations with explicit review and save.
 * No tracker mutation, no activation of legacy templates, no cloud writes. */
import {buildSchema,resolveWaypoints,reverseChoices,profileCanUse} from "./schema-core-v1.mjs";
import {resolveImport} from "./schema-import-v1.mjs";
import {verifyStudioSchema} from "./schema-service-v1.mjs";
import {saveSchemas,readLibrary,visibleSchemas,activateSchema} from "./schema-library-v1.mjs";
export const legKey=l=>JSON.stringify([l.routeId,l.direction,l.from.id,l.to.id]);
const fold=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function stopSuggestions(index,query="",limit=12){
 const q=fold(query),names=new Map();
 for(const r of index.routes)for(const s of r.stops)if(!names.has(fold(s.name)))names.set(fold(s.name),s.name);
 return [...names].filter(([key])=>key.includes(q)).sort(([a],[b])=>Number(b.startsWith(q))-Number(a.startsWith(q))||a.localeCompare(b,"hu")).slice(0,limit).map(([,name])=>name);
}
export function makeEditorChoices(index,{waypoints,draft,preferences=[]}){
 return draft?resolveImport(index,draft):resolveWaypoints(index,waypoints,preferences);
}
export function chooseLegs(groups,selections){
 if(!groups.length||selections.length!==groups.length)throw Error("studio_selection_required");
 return groups.map((group,i)=>{
  const choices=group.choices;
  if(choices.length===1)return choices[0];
  const leg=choices.find(l=>legKey(l)===selections[i]);
  if(!leg)throw Error("studio_selection_required");
  return leg;
 });
}
export function prepareStudioPair(index,{id,reverseId,title,origin,destination,owner,shared,legs,reverseLegs=null}){
 const base={id,title,origin,destination,owner,shared,legs,reverseId:reverseLegs?reverseId:null};
 const forward=buildSchema(index,base);
 if(!reverseLegs)return [forward];
 return [forward,buildSchema(index,{...base,id:reverseId,reverseId:id,title:(destination+" → "+origin).slice(0,85),origin:destination,destination:origin,legs:reverseLegs})];
}
export function makeReverseChoices(index,forward){return reverseChoices(index,forward)}
export async function verifyAndSave({storage,sources,profile,schemas,activate=false,stillCurrent=()=>true}){
 if(!schemas.length||schemas.some(s=>s.owner!==profile))throw Error("studio_owner_required");
 const entries=[];
 for(const schema of schemas){
  if(!stillCurrent())throw Error("studio_editor_changed");
  const proof=await verifyStudioSchema(schema,sources);
  if(!proof.available)throw Error("studio_service_not_verified");
  entries.push({schema,proof});
 }
 if(!stillCurrent())throw Error("studio_editor_changed");
 return saveSchemas(storage,sources.index,profile,entries,{activateId:activate?schemas[0].id:null});
}
export async function verifyAndActivate({storage,sources,profile,id,stillCurrent=()=>true}){
 const s=visibleSchemas(readLibrary(storage),profile).find(x=>x.id===id);
 if(!s||!profileCanUse(s,profile))throw Error("studio_activation_invalid");
 const schema=buildSchema(sources.index,s),proof=await verifyStudioSchema(schema,sources);
 if(!stillCurrent())throw Error("studio_editor_changed");
 return activateSchema(storage,profile,id,proof);
}
