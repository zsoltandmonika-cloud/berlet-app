/* Studio's official BKK service adapter. On demand only, no polling or writes.
 * Existing checksum-verified route/day loader is reused without modification. */
import "../guardian-bkk-timetable-shards-v1172.js";
import {networkIndex,validateService,SOURCE} from "./schema-core-v1.mjs";
const ROOT=new URL("../",import.meta.url),DAY_MS=86400000;
export function studioDay(ms=Date.now()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(ms));
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day;
}
export async function loadStudioSources({api=globalThis.window?.HH_BKK_TIMETABLE_SHARDS_V1172,fetcher=globalThis.fetch,now=Date.now()}={}){
 if(!api||typeof fetcher!=="function")throw Error("studio_source_unavailable");
 const [raw,res]=await Promise.all([
  api.loadManifest({baseUrl:new URL("bkk-timetable-v1172/",ROOT).href,fetcher}),
  fetcher(new URL("bkk-network-v806.json",ROOT).href,{cache:"no-store"})
 ]);
 const manifest=api.validateManifest(raw,now);
 if(!manifest||!res.ok||!manifest.days.includes(studioDay(now)))throw Error("studio_source_invalid");
 return {index:networkIndex(await res.json(),now),manifest,api,fetcher};
}
function dayAnchor(day){
 if(typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error("studio_day_invalid");
 const ms=Date.parse(day+"T12:00:00Z");
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==day)throw Error("studio_day_invalid");
 return ms;
}
export async function verifyStudioSchema(schema,sources,{day=studioDay(),now=Date.now()}={}){
 const {api,manifest,fetcher}=sources;
 if(!api.validateManifest(manifest,now)||!manifest.days.includes(day))throw Error("studio_service_day_unavailable");
 const plans=[{legs:schema.legs.map(l=>({line:{id:l.line,mode:l.mode,gtfsRouteId:l.routeId}}))}];
 const expected=[...new Set(schema.legs.map(l=>l.routeId))].sort();
 const resolved=api.resolveRouteIds(plans,manifest);
 if(JSON.stringify(expected)!==JSON.stringify(resolved))throw Error("studio_route_id_mismatch");
 const result=await api.loadForPlans(plans,{mode:"depart",at:dayAnchor(day)},{manifest,fetcher,now});
 if(result.failedCount||!result.requestedCount||!result.days.includes(day))throw Error("studio_shards_unavailable");
 // Shards use absolute epoch minutes. Include only boardings on the selected
 // Budapest calendar day, including overnight services from previous shards.
 const trips=result.trips.map(t=>({...t,stops:t.stops.map(s=>studioDay(s[2]*60000)===day?s:[...s.slice(0,3),1,s[4]??0])}));
 const legs=validateService(schema,manifest,trips,day).map((proof,i)=>({...proof,fromStopId:schema.legs[i].from.id,toStopId:schema.legs[i].to.id}));
 return {source:SOURCE,day,generatedAt:manifest.generatedAt,available:legs.every(l=>l.available),legs};
}
export function studioDepartureRows(trips,leg,day){
 dayAnchor(day);
 const rows=new Map();
 for(const trip of trips||[]){
  if(trip.routeId!==leg.routeId||trip.line!==leg.line||trip.mode!==leg.mode||!Array.isArray(trip.stops))continue;
  for(let i=0;i<trip.stops.length-1;i++){
   const s=trip.stops[i],ms=s[2]*60000;
   if(s[0]!==leg.from.id||s[3]===1||!Number.isSafeInteger(ms)||studioDay(ms)!==day)continue;
   if(!trip.stops.slice(i+1).some(t=>t[0]===leg.to.id&&t[4]!==1&&t[1]>s[2]))continue;
   rows.set(ms,{mode:leg.mode,line:leg.line,stopId:leg.from.id,scheduledMs:ms});
  }
 }
 return [...rows.values()].sort((a,b)=>a.scheduledMs-b.scheduledMs);
}
export async function readStudioLeg(leg,sources,{day=studioDay(),now=Date.now()}={}){
 const {api,manifest,fetcher}=sources;
 if(!api.validateManifest(manifest,now)||!manifest.days.includes(day))throw Error("studio_service_day_unavailable");
 const plan=[{legs:[{line:{id:leg.line,mode:leg.mode,gtfsRouteId:leg.routeId}}]}];
 if(api.resolveRouteIds(plan,manifest)[0]!==leg.routeId)throw Error("studio_route_id_mismatch");
 const result=await api.loadForPlans(plan,{mode:"depart",at:dayAnchor(day)},{manifest,fetcher,now});
 if(result.failedCount||!result.requestedCount||!result.days.includes(day))throw Error("studio_shards_unavailable");
 const rows=studioDepartureRows(result.trips,leg,day),tomorrow=new Date(dayAnchor(day)+DAY_MS).toISOString().slice(0,10);
 if(result.days.includes(tomorrow))rows.push(...studioDepartureRows(result.trips,leg,tomorrow));
 return rows;
}
