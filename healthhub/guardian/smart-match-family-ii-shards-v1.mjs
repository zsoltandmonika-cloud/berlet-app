/* Reuse the official route/day shards for exactly ONE family II leg.
 * No new polling, GPS, route optimization or data writes. */
import "./guardian-bkk-timetable-shards-v1172.js";
import {stopPairs,departures,wall} from "./family-favorite-route-v1.mjs?v=1";
import {familyDay} from "./smart-match-family-single-vehicle-v1.mjs?v=2";
const ROOT=new URL("./",import.meta.url),SOURCE="BKK Zrt., CC BY 4.0";
export function familyIIStopPairs(network,leg,now=Date.now()){
 const stamp=Date.parse(network?.generatedAt);
 if(network?.schemaVersion!==1||network.source!==SOURCE||!Array.isArray(network.routes)||!Number.isFinite(stamp)||stamp>now+60000||now-stamp>36*3600000||leg?.feed!=="shards"||leg.lines?.length!==1)throw Error("family_ii_network_invalid");
 const pairs=stopPairs(network,{...leg,line:leg.lines[0]});
 if(!pairs.size)throw Error("family_ii_direction_missing");
 return pairs;
}
export function familyIIRows(trips,leg,pairs,date){
 const next=new Date(date+"T12:00:00Z");next.setUTCDate(next.getUTCDate()+1);
 return departures(trips,{...leg,line:leg.lines[0]},pairs,date,wall(date,"00:00"),wall(next.toISOString().slice(0,10),"00:00"))
  .map(r=>({mode:r.mode,line:r.line,stopId:r.stopId,scheduledMs:r.depart}));
}
export async function readFamilyIIRows(leg,date=familyDay(Date.now())){
 const api=window.HH_BKK_TIMETABLE_SHARDS_V1172,baseUrl=new URL("bkk-timetable-v1172/",ROOT).href;
 const [manifest,res]=await Promise.all([api.loadManifest({baseUrl}),fetch(new URL("bkk-network-v806.json",ROOT),{cache:"no-store"})]);
 if(!manifest?.days.includes(date)||!res.ok)throw Error("family_ii_feed_unavailable");
 const pairs=familyIIStopPairs(await res.json(),leg),plans=[{legs:[{line:{id:leg.lines[0],mode:leg.mode}}]}];
 const ids=api.resolveRouteIds(plans,manifest);
 if(ids.length!==1)throw Error("family_ii_route_ambiguous");
 const result=await api.loadForPlans(plans,{mode:"depart",at:wall(date,"12:00")},{manifest});
 if(result.failedCount||!result.requestedCount||!result.days.includes(date))throw Error("family_ii_shard_invalid");
 const rows=familyIIRows(result.trips,leg,pairs,date);
 // Tomorrow's rows are used only if the existing verified request included them.
 const tomorrow=new Date(date+"T12:00:00Z");tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 const day=tomorrow.toISOString().slice(0,10);
 if(result.days.includes(day))rows.push(...familyIIRows(result.trips,leg,pairs,day));
 return rows.sort((a,b)=>a.scheduledMs-b.scheduledMs);
}
