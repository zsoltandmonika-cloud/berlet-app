/* Compatibility facade. Existing Golden Standard route registry and session
 * remain unchanged; only Studio-prefixed items use the generic branch. */
import * as legacy from "../smart-match-family-single-vehicle-v1.mjs?v=2";
import {studioRoute,studioProgress,studioCurrentLeg,advanceStudio,STUDIO_SESSION_KEY,readStudioTemplate,isStudioId} from "./schema-tracker-bridge-v1.mjs";
import {buildSchema} from "./schema-core-v1.mjs";
export const FAMILY_KEY=legacy.FAMILY_KEY;
export const {familyIITemplates,familyDay,familyDepartureRows,nextFamilyVehicle}=legacy;
export {STUDIO_SESSION_KEY,isStudioId};
export const familyRoute=item=>studioRoute(item)||legacy.familyRoute(item);
export const familyProgress=(item,record,now)=>studioRoute(item)?studioProgress(item,record,now):legacy.familyProgress(item,record,now);
export const familyLeg=(item,record)=>studioRoute(item)?studioCurrentLeg(item,record):legacy.familyLeg(item,record);
export const advanceFamily=(item,record,vehicle,now)=>studioRoute(item)?advanceStudio(item,record,vehicle,now):legacy.advanceFamily(item,record,vehicle,now);
export const journeyKey=(item,profile)=>(studioRoute(item)?STUDIO_SESSION_KEY:FAMILY_KEY)+profile;
export async function loadStudioCurrentLeg(item,leg,date=familyDay(Date.now())){
 const {loadStudioSources,readStudioLeg}=await import("./schema-service-v1.mjs");
 const sources=await loadStudioSources(),schema=buildSchema(sources.index,item.studioSchema);
 const stage=studioRoute(item).legs.findIndex(l=>l.exactLeg===leg.exactLeg||l.exactLeg.routeId===leg.exactLeg.routeId&&l.exactLeg.direction===leg.exactLeg.direction&&l.exactLeg.from.id===leg.exactLeg.from.id&&l.exactLeg.to.id===leg.exactLeg.to.id);
 if(stage<0)throw Error("studio_leg_invalid");
 return readStudioLeg(schema.legs[stage],sources,{day:date});
}
// Verify all legs before switching the existing active route pointer.
// There is only one authoritative active route per profile, shared with the
// existing selector. No copied Studio schemas in the legacy template store.
export async function verifyStudioSelection(storage,profile,id){
 const item=readStudioTemplate(storage,profile,id);
 if(!item)throw Error("studio_activation_invalid");
 const {loadStudioSources,verifyStudioSchema}=await import("./schema-service-v1.mjs");
 const sources=await loadStudioSources(),schema=buildSchema(sources.index,item.studioSchema);
 const proof=await verifyStudioSchema(schema,sources);
 if(!proof.available)throw Error("studio_service_not_verified");
 const current=readStudioTemplate(storage,profile,id);
 if(!current||JSON.stringify(current.studioSchema)!==JSON.stringify(item.studioSchema))throw Error("studio_schema_changed");
 return current;
}
