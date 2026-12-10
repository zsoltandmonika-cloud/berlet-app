/* Family route: exactly one active vehicle stage. Independent of commute and
 * the dormant three-leg connection optimiser. No GPS, ETA or transfer matching. */
import {active,validate,wallEpoch} from "../../sh9/smart-travel/lena-native/bkk/bkk-gtfs-core-v1105.mjs";
import {onwardPrediction} from "./smart-match-dynamic-connection-v1.mjs?v=2";
const HOME="Citronella utca",BECSI="Bécsi út / Vörösvári út",MARGIT="Margit híd, budai hídfő H",BORAROS="Boráros tér H";
const make=(mode,lines,from,to,feed)=>Object.freeze({mode,lines:Object.freeze(lines),from,to,feed});
const outbound=Object.freeze([make("bus",["260"],HOME,BECSI,"main"),make("tram",["17","19"],BECSI,MARGIT,"main"),make("tram",["4","6","4-6"],MARGIT,BORAROS,"ring")]);
const inbound=Object.freeze([...outbound].reverse().map(l=>make(l.mode,[...l.lines],l.to,l.from,l.feed)));
// Alternative II: preserve the approved exact stops and direction.
const KOCSIS="Kocsis Sándor út",MESTER="Mester utca / Könyves Kálmán körút",HALLER="Haller utca / Mester utca";
const shard=(mode,line,from,to,headsign)=>Object.freeze({...make(mode,[line],from,to,"shards"),headsign});
const iiOut=Object.freeze([
 shard("bus","260",KOCSIS,BECSI,"Óbudai rendelőintézet"),
 shard("tram","1",BECSI,MESTER,"Kelenföld vasútállomás M"),
 shard("tram","2B",MESTER,HALLER,"Jászai Mari tér")
]);
const iiBack=Object.freeze([
 shard("tram","2B",HALLER,MESTER,"P.erzsébet, Pacsirtatelep"),
 shard("tram","1",MESTER,BECSI,"Bécsi út / Vörösvári út"),
 shard("bus","260",BECSI,KOCSIS,"Harsánylejtő")
]);
const routes=Object.freeze({
 "family-home-to-david-anna":{profile:"monika",legs:outbound},
 "family-david-anna-to-home":{profile:"monika",legs:inbound},
 "zsolt-home-to-david-anna":{profile:"zsolt",legs:outbound},
 "zsolt-david-anna-to-home":{profile:"zsolt",legs:inbound},
 "family-home-to-david-anna-ii":{profile:"monika",legs:iiOut},
 "family-david-anna-to-home-ii":{profile:"monika",legs:iiBack},
 "zsolt-home-to-david-anna-ii":{profile:"zsolt",legs:iiOut},
 "zsolt-david-anna-to-home-ii":{profile:"zsolt",legs:iiBack}
});
export function familyRoute(item){return Object.prototype.hasOwnProperty.call(routes,item?.id)&&routes[item.id].profile===item.profile?routes[item.id]:null}
export const FAMILY_KEY="hh-smart-match-family-stage-v1:";
export function familyProgress(item,record,now=Date.now()){
 const route=familyRoute(item);
 if(!route)return null;
 const fresh={routeId:item.id,stage:0,boarded:null,at:now};
 if(!record||record.routeId!==item.id||!Number.isInteger(record.stage)||record.stage<0||record.stage>route.legs.length||!Number.isSafeInteger(record.at)||record.at>now||now-record.at>=14400000)return fresh;
 if(record.boarded){
  const leg=route.legs[record.stage-1],b=record.boarded;
  if(!leg||b.mode!==leg.mode||!leg.lines.includes(b.line)||!Number.isSafeInteger(b.ms)||Math.abs(b.ms-record.at)>=14400000)return fresh;
 }
 return {routeId:item.id,stage:record.stage,boarded:record.boarded?{mode:record.boarded.mode,line:record.boarded.line,ms:record.boarded.ms}:null,at:record.at};
}
export function familyLeg(item,progress){return familyRoute(item)?.legs[progress?.stage]||null}
export function advanceFamily(item,record,vehicle,now=Date.now()){
 const p=familyProgress(item,record,now);if(!p)return null;
 if(p.boarded)return {...p,boarded:null,at:now}; // explicit alighting, same onward stage
 const leg=familyLeg(item,p);
 if(!leg||!vehicle||vehicle.mode!==leg.mode||!leg.lines.includes(vehicle.line)||!Number.isSafeInteger(vehicle.ms)||Math.abs(vehicle.ms-now)>=14400000)return null;
 return {...p,stage:p.stage+1,boarded:{mode:vehicle.mode,line:vehicle.line,ms:vehicle.ms},at:now};
}
const clean=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const shift=(day,n)=>{const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"});
export function familyDay(ms){const p=Object.fromEntries(fmt.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return [p.year,p.month,p.day].join("-")}
export function familyDepartureRows(data,leg,now=Date.now(),day=familyDay(now)){
 if(!leg||!validate(data,now)||!leg.lines.some(l=>data.routes.includes(l)))throw Error("family_feed_invalid");
 if(day<data.feedStart||day>data.feedEnd)throw Error("family_feed_outside_calendar");
 const from=new Set(Object.entries(data.stops).filter(([,s])=>clean(s[0])===clean(leg.from)).map(([id])=>id));
 const to=new Set(Object.entries(data.stops).filter(([,s])=>clean(s[0])===clean(leg.to)).map(([id])=>id));
 if(!from.size||!to.size)throw Error("family_stop_missing");
 const pivot=day===familyDay(now)?now:wallEpoch(day,0);
 const dates=[shift(day,-1),day,shift(day,1)].filter(d=>d>=data.feedStart&&d<=data.feedEnd);
 const epochCache=new Map(),epoch=(d,s)=>{const k=d+"|"+s;if(!epochCache.has(k))epochCache.set(k,wallEpoch(d,Math.floor(s/60))+(s%60)*1000);return epochCache.get(k)};
 const rows=[],seen=new Set();
 for(const [line,service,head,events,mode] of data.trips){
  if(mode!==leg.mode||!leg.lines.includes(line))continue;
  const i=events.findIndex(e=>from.has(e[0]));
  if(i<0||!events.slice(i+1).some(e=>to.has(e[0])))continue; // exact direction
  for(const d of dates){
   if(!active(data.services[service],d))continue;
   const scheduledMs=epoch(d,events[i][2]),stopId=events[i][0];
   if(!Number.isSafeInteger(scheduledMs)||scheduledMs<pivot-7200000||scheduledMs>pivot+48*3600000)continue;
   const key=line+"|"+stopId+"|"+scheduledMs;
   if(seen.has(key))continue;seen.add(key);
   rows.push({mode,line,stopId,scheduledMs});
  }
 }
 return rows.sort((a,b)=>a.scheduledMs-b.scheduledMs||a.line.localeCompare(b.line));
}
export function nextFamilyVehicle(rows,snapshot,now=Date.now()){
 const candidates=[];
 for(const r of rows||[]){
  const p=onwardPrediction(r.mode+":"+r.line,r.stopId,r.scheduledMs,snapshot,now);
  const ms=p?.predictedMs??r.scheduledMs;
  if(!Number.isSafeInteger(ms)||ms<now)continue;
  candidates.push({...r,ms,source:p?"live":"schedule"});
 }
 return candidates.sort((a,b)=>a.ms-b.ms||a.scheduledMs-b.scheduledMs||a.line.localeCompare(b.line))[0]||null;
}

export function familyIITemplates(profile){
 if(!["monika","zsolt"].includes(profile))return [];
 const prefix=profile==="monika"?"family":"zsolt",out=prefix+"-home-to-david-anna-ii",back=prefix+"-david-anna-to-home-ii";
 return [out,back].map((id,i)=>{
  const legs=routes[id].legs,first=legs[0],last=legs[2];
  const originLabel=i?"Dávid & Anna Otthona":"Otthon",destinationLabel=i?"Otthon":"Dávid & Anna Otthona";
  const key=l=>l.mode==="bus"?l.lines[0]:"tram:"+l.lines[0];
  return {schema:"sh9.smart-match.template/1",id,profile,reverseId:i?out:back,type:"transfer",favoriteRoute:true,multiLegDraft:true,
   title:i?"Dávid & Anna → Home II.":"Home → Dávid & Anna II.",
   originLabel,destinationLabel,originFavoriteSlot:i?7:0,destinationFavoriteSlot:i?0:7,
   originStop:first.from,transferStop:first.to,targetStop:last.from,targetRoute:key(last),targetRoutes:[key(last)],
   targetAfterStop:last.to,destinationTransitStop:last.to,targetHeadsign:last.headsign,feederRoutes:legs.slice(0,2).map(key),
   startHour:6,endHour:22,originWalkMin:i?7:5,originSafetyMin:2,transferWalkMin:5,transferSafetyMin:2,maxWaitMin:6,maxTransferMeters:350,
   destinationWalkMin:i?5:7,routeSource:"BKK official full route/day shards",
   flowSteps:[{role:"origin",label:originLabel,detail:first.from},...legs.map(l=>({role:l.mode,label:l.lines[0],detail:l.from+" → "+l.to})),{role:"destination",label:destinationLabel,detail:last.to}]};
 });
}
