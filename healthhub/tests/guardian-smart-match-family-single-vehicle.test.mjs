import test from "node:test";
import assert from "node:assert/strict";
import {familyIITemplates,familyRoute,familyProgress,familyLeg,advanceFamily,familyDepartureRows,nextFamilyVehicle} from "../guardian/smart-match-family-single-vehicle-v1.mjs";
const now=Date.parse("2026-12-10T06:00:00Z");
const items=[{id:"family-home-to-david-anna",profile:"monika"},{id:"family-david-anna-to-home",profile:"monika"},{id:"zsolt-home-to-david-anna",profile:"zsolt"},{id:"zsolt-david-anna-to-home",profile:"zsolt"}];
const ev=(id,h,m)=>[id,(h*60+m)*60,(h*60+m)*60];
const stops={h:["Citronella utca",47.56,19.02],b:["Bécsi út / Vörösvári út",47.54,19.03],m:["Margit híd, budai hídfő H",47.51,19.04],r:["Boráros tér H",47.48,19.06]};
const feed={schema:"sh9.bkk.gtfs/1",source:"BKK Zrt., CC BY 4.0",sourceUrl:"https://bkk.hu/gtfs/budapest_gtfs.zip",license:"CC-BY-4.0",coverage:"stop-to-stop",live:false,feedStart:"2026-12-01",feedEnd:"2026-12-31",generatedAt:new Date(now).toISOString(),routes:["260","17","19","4","6","4-6"],stops,services:{s:{start:"2026-12-01",end:"2026-12-31",days:[1,1,1,1,1,1,1],exceptions:{}}},trips:[
 ["260","s","city",[ev("h",7,5),ev("b",7,30)],"bus"],
 ["260","s","home",[ev("b",7,2),ev("h",7,20)],"bus"],
 ["17","s","quay",[ev("b",7,7),ev("m",7,22)],"tram"],
 ["19","s","quay",[ev("b",7,10),ev("m",7,25)],"tram"],
 ["19","s","north",[ev("m",7,3),ev("b",7,20)],"tram"],
 ["4","s","south",[ev("m",7,8),ev("r",7,25)],"tram"],
 ["6","s","south",[ev("m",7,12),ev("r",7,30)],"tram"],
 ["6","s","north",[ev("r",7,4),ev("m",7,20)],"tram"],
 ["4-6","s","night",[ev("m",25,5),ev("r",25,30)],"tram"]
]};
for(const item of items)test(item.id+" one stage at a time, explicit boarding and alighting",()=>{
 let p=familyProgress(item,null,now);
 const out=item.id.includes("home-to-david");
 const lines=out?["260","17","4"]:["6","19","260"];
 assert.equal(familyRoute(item).legs.length,3);
 for(let i=0;i<3;i++){
  const leg=familyLeg(item,p),rows=familyDepartureRows(feed,leg,now),next=nextFamilyVehicle(rows,null,now);
  assert.equal(next.line,lines[i]);
  assert.equal(p.stage,i);
  p=advanceFamily(item,p,next,now);
  assert.equal(p.stage,i+1);
  assert.equal(p.boarded.line,lines[i]);
  // Explicit alight never skips another stage.
  p=advanceFamily(item,p,null,now);
  assert.equal(p.stage,i+1);assert.equal(p.boarded,null);
 }
 assert.equal(familyLeg(item,p),null);
 assert.equal(advanceFamily(item,p,{mode:"bus",line:"260",ms:now},now),null);
 assert.equal(familyProgress(item,null,now).stage,0);
});
test("A different direction, stale record, wrong profile and commute cannot reuse family progress",()=>{
 const a=items[0],p=advanceFamily(a,null,{mode:"bus",line:"260",ms:now},now);
 assert.equal(familyProgress(items[1],p,now).stage,0);
 assert.equal(familyProgress(items[2],p,now).stage,0);
 assert.equal(familyProgress(a,p,now+14400000).stage,0);
 assert.equal(familyRoute({id:a.id,profile:"zsolt"}),null);
 assert.equal(familyRoute({id:"monika-home-to-office",profile:"monika"}),null);
 assert.equal(advanceFamily(a,null,{mode:"tram",line:"17",ms:now},now),null);
});
test("Earlier direction-correct onward tram is independent of arrival time; fresh live prediction may reorder",()=>{
 const item=items[0],p=advanceFamily(item,null,{mode:"bus",line:"260",ms:now},now);
 const rows=familyDepartureRows(feed,familyLeg(item,p),now);
 assert.equal(nextFamilyVehicle(rows,null,now).line,"17");
 const r=rows.find(x=>x.line==="17"&&x.scheduledMs>now);
 const generatedAt=new Date(now).toISOString(),snapshot={schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt,rows:[{routeKey:"tram:17",stopId:r.stopId,scheduledMs:r.scheduledMs,predictedMs:r.scheduledMs+600000,delaySeconds:600,asOf:generatedAt}]};
 assert.equal(nextFamilyVehicle(rows,snapshot,now).line,"19");
 assert.equal(nextFamilyVehicle(rows,snapshot,now+91000).line,"17");
 assert.ok(!rows.some(x=>x.line==="19"&&x.stopId==="m"));
});
test("Night 4-6 service keeps the real line identifier and prior service day",()=>{
 const n=Date.parse("2026-12-10T00:00:00Z"),p={stage:2};
 const rows=familyDepartureRows({...feed,generatedAt:new Date(n).toISOString()},familyLeg(items[0],p),n);
 const next=nextFamilyVehicle(rows,null,n);
 assert.equal(next.line,"4-6");assert.equal(next.ms,Date.parse("2026-12-10T00:05:00Z"));
});
test("Missing stop or unverified feed never creates a departure",()=>{
 const leg=familyLeg(items[0],{stage:0});
 assert.throws(()=>familyDepartureRows({...feed,source:"unknown"},leg,now));
 assert.throws(()=>familyDepartureRows(feed,{...leg,from:"nonexistent"},now));
 assert.equal(nextFamilyVehicle([],null,now),null);
});

test("Committed official BKK snapshots support every single stage in both directions",async()=>{
 const fs=await import("node:fs");
 const base=new URL("../../sh9/smart-travel/lena-native/bkk/data/",import.meta.url);
 const main=JSON.parse(fs.readFileSync(new URL("bkk-selected-routes-v1106.json",base),"utf8"));
 const ring=JSON.parse(fs.readFileSync(new URL("bkk-family-46-v1.json",base),"utf8"));
 const at=Math.max(Date.parse(main.generatedAt),Date.parse(ring.generatedAt));
 for(const item of items.slice(0,2))for(let stage=0;stage<3;stage++){
  const leg=familyLeg(item,{stage});
  const rows=familyDepartureRows(leg.feed==="ring"?ring:main,leg,at);
  const next=nextFamilyVehicle(rows,null,at);
  assert.ok(next,item.id+" stage "+stage+" requires an official departure");
  assert.ok(leg.lines.includes(next.line));
  assert.equal(next.mode,leg.mode);
  assert.equal(next.source,"schedule");
  console.log("FAMILY-OFFICIAL-FEED-PASS",item.id,stage,next.line,leg.from,leg.to);
 }
});

test("Alternative II is independent, reciprocal and preserves the exact approved three legs for each profile",()=>{
 for(const profile of ["monika","zsolt"]){
  const [out,back]=familyIITemplates(profile);
  assert.equal(out.reverseId,back.id);assert.equal(back.reverseId,out.id);
  for(const item of [out,back]){
   const forward=item===out,expected=forward?["260","1","2B"]:["2B","1","260"];
   assert.equal(item.profile,profile);
   assert.ok(item.title.endsWith("II."));
   assert.deepEqual(familyRoute(item).legs.map(x=>x.lines[0]),expected);
   assert.equal(familyRoute(item).legs[0].from,forward?"Kocsis Sándor út":"Haller utca / Mester utca");
   assert.equal(familyRoute(item).legs[2].to,forward?"Haller utca / Mester utca":"Kocsis Sándor út");
   let p=familyProgress(item,null,now);
   for(const line of expected){
    const l=familyLeg(item,p);
    p=advanceFamily(item,p,{mode:l.mode,line,ms:now},now);assert.equal(p.boarded.line,line);
    p=advanceFamily(item,p,null,now);assert.equal(p.boarded,null);
   }
   assert.equal(p.stage,3);
   assert.equal(familyLeg(item,p),null);
   assert.equal(familyProgress(item,{...p,routeId:item.id.slice(0,-3)},now).stage,0);
  }
  assert.equal(familyRoute({...out,profile:profile==="monika"?"zsolt":"monika"}),null);
 }
});
test("Actual full BKK shards verify all six alternative II stop pairs and departures",async()=>{
 const fs=await import("node:fs"),{createHash}=await import("node:crypto"),{createRequire}=await import("node:module");
 const require=createRequire(import.meta.url),api=require("../guardian/guardian-bkk-timetable-shards-v1172.js");
 const {familyIIStopPairs,familyIIRows}=await import("../guardian/smart-match-family-ii-shards-v1.mjs");
 const {familyDay}=await import("../guardian/smart-match-family-single-vehicle-v1.mjs");
 const root=new URL("../guardian/",import.meta.url),dir=new URL("bkk-timetable-v1172/",root);
 const raw=JSON.parse(fs.readFileSync(new URL("manifest.json",dir),"utf8"));
 const network=JSON.parse(fs.readFileSync(new URL("bkk-network-v806.json",root),"utf8"));
 const at=Math.max(Date.parse(raw.generatedAt),Date.parse(network.generatedAt));
 const manifest=api.validateManifest(raw,at);assert.ok(manifest);
 const date=manifest.days.find(d=>d>familyDay(at))||familyDay(at);
 const pivot=Date.parse(date+"T06:00:00Z");
 for(const item of familyIITemplates("monika"))for(let stage=0;stage<3;stage++){
  const leg=familyLeg(item,{stage}),pairs=familyIIStopPairs(network,leg,at);
  const ids=api.resolveRouteIds([{legs:[{line:{id:leg.lines[0],mode:leg.mode}}]}],manifest);
  assert.equal(ids.length,1);
  const meta=manifest.routes[ids[0]],shard=meta.shards[date];
  assert.ok(shard,leg.lines[0]+" "+date);
  const bytes=fs.readFileSync(new URL(shard.path,dir));
  assert.equal(bytes.length,shard.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),shard.sha256);
  const trips=api.validateShard(JSON.parse(bytes),ids[0],date,meta);
  assert.ok(trips);
  const rows=familyIIRows(trips,leg,pairs,date),next=nextFamilyVehicle(rows,null,pivot);
  assert.ok(next,item.id+" "+stage+" requires a real departure");
  assert.equal(next.line,leg.lines[0]);assert.equal(next.mode,leg.mode);
  console.log("FAMILY-II-OFFICIAL-PASS",item.id,stage,next.line,leg.from,leg.to);
 }
 assert.throws(()=>familyIIStopPairs({...network,source:"unverified"},familyLeg(familyIITemplates("monika")[0],{stage:0}),at));
});
test("Smart Location chooses directions inside variant II, never variant I or work",async()=>{
 const {routePair,chooseLocation}=await import("../guardian/guardian-smart-location-family-v2.mjs");
 const slots=[{label:"Otthon",place:{lat:47.56,lng:19.02}},{label:"Dávid és Anna",place:{lat:47.47,lng:19.08}}];
 const fix=(lat,lng)=>({lat,lng,profile:"monika",source:"HH One Native GPS",ts:now,accuracy:10});
 assert.equal(routePair("family-home-to-david-anna-ii"),"familyII");
 assert.equal(chooseLocation(fix(47.56,19.02),slots,now,"familyII").routeId,"family-home-to-david-anna-ii");
 assert.equal(chooseLocation(fix(47.47,19.08),slots,now,"familyII").routeId,"family-david-anna-to-home-ii");
 assert.equal(chooseLocation(fix(47.56,19.02),slots,now,"family").routeId,"family-home-to-david-anna");
});
