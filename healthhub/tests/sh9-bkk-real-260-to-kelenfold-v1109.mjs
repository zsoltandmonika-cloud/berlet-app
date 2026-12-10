/* SH9 v1109 actual official BKK feed acceptance gate.
 * Citronella utca -> Kelenföld vasútállomás M
 * Original regression: Monday 2026-11-02 17:53 Budapest.
 * Replay the same corridor and local time on the first covered Monday of the current feed.
 * Do not search other dates for a passing result or relax freshness checks.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import {findConnections,toConnectionPack}
 from "../../sh9/smart-travel/lena-native/bkk/bkk-one-transfer-v1109.mjs";
import {normalize} from "../../supabase/functions/hh-lena-handover-preview/trip-pack-core.mjs";
import {validate,wallEpoch} from "../../sh9/smart-travel/lena-native/bkk/bkk-gtfs-core-v1105.mjs";
const path="sh9/smart-travel/lena-native/bkk/data/bkk-selected-routes-v1106.json";
const data=JSON.parse(fs.readFileSync(path,"utf8"));
const at=Date.now();
assert.ok(validate(data,at),"Current official GTFS snapshot must pass source and freshness validation");
const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(at)).map(p=>[p.type,p.value]));
const today=`${parts.year}-${parts.month}-${parts.day}`;
const first=today>data.feedStart?today:data.feedStart;
const monday=new Date(first+"T12:00:00Z");
monday.setUTCDate(monday.getUTCDate()+(8-monday.getUTCDay())%7);
const travelDate=monday.toISOString().slice(0,10);
assert.ok(travelDate<=data.feedEnd,`No covered Monday in current BKK feed (${first}–${data.feedEnd})`);
const request={date:travelDate,mode:"depart",
 when:new Date(wallEpoch(travelDate,17*60+53)).toISOString(),
 from:"Citronella utca",to:"Kelenföld vasútállomás M"};
console.log("Official BKK acceptance date",travelDate,"feed",data.feedStart,data.feedEnd);
const matches=findConnections(data,request,at);
const stops=Object.values(data.stops);
if(!matches.length){
 const from=stops.filter(x=>x[0].toLowerCase().includes("citronella")).map(x=>x[0]);
 const to=stops.filter(x=>x[0].toLowerCase().includes("kelenföld")).map(x=>x[0]);
 const interchange=stops.filter(x=>x[0].toLowerCase().includes("vörösvári")).map(x=>x[0]);
 console.error("Official source candidate stops:",JSON.stringify({from,to,interchange}));
 const core=await import("../../sh9/smart-travel/lena-native/bkk/bkk-gtfs-core-v1105.mjs");
 const bus=core.find(data,{...request,to:"Bécsi út / Vörösvári út"},at);
 const tram=core.find(data,{...request,from:"Bécsi út / Vörösvári út"},at);
 const coords=Object.entries(data.stops).filter(([id,x])=>
  x[0]==="Bécsi út / Vörösvári út").map(([id,x])=>({id,stop:x,
  lines:[...new Set(data.trips.filter(t=>t[3].some(e=>e[0]===id)).map(t=>t[0]))]}));
 console.error("BKK real transfer diagnostic",JSON.stringify({
  bus:bus.slice(0,5),tram:tram.slice(0,5),coords,
  busTripCount:data.trips.filter(t=>t[0]==="260").length,
  tramTripCount:data.trips.filter(t=>t[0]==="19").length
 }));
 throw Error("Citronella -> Kelenföld must find real one-transfer BKK option");
}
const matching=matches.find(x=>x.transfers===1&&x.legs.length===2&&
 x.legs[0].line==="260"&&x.legs[1].line==="19");
if(!matching){
 console.error("Actual connections",JSON.stringify(matches.map(x=>({
  lines:x.legs.map(y=>y.line),departure:x.departure,arrival:x.arrival,
  transfer:x.transfer
 }))));
 throw Error("Expected 260→19 connection missing on official "+travelDate+" schedule");
}
const pack=normalize(toConnectionPack(request,matching));
assert.equal(pack.segments.length,2);
assert.deepEqual(pack.segments.map(x=>x.line),["260","19"]);
assert.equal(pack.travelDate,travelDate);
assert.match(pack.summary,/gyalog|séta|légvonal/i);
assert.equal(pack.sources[0].name,"BKK Zrt., CC BY 4.0");
console.log("ACTUAL BKK 260→19 SH9 TripPack PASS",JSON.stringify({
 from:pack.from,to:pack.to,departure:pack.departure,arrival:pack.arrival,
 segments:pack.segments,transfer:matching.transfer
},null,2));
