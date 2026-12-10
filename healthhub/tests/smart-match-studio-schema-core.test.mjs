import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {SCHEMA,networkIndex,legChoices,resolveWaypoints,buildSchema,importPlanner,reverseChoices,validateService,profileCanUse} from "../guardian/smart-match-studio/schema-core-v1.mjs";
const require=createRequire(import.meta.url);
const api=require("../guardian/guardian-bkk-timetable-shards-v1172.js");
const root=new URL("../guardian/",import.meta.url),dir=new URL("bkk-timetable-v1172/",root);
const network=JSON.parse(readFileSync(new URL("bkk-network-v806.json",root),"utf8"));
const raw=JSON.parse(readFileSync(new URL("manifest.json",dir),"utf8"));
const now=Math.max(Date.parse(network.generatedAt),Date.parse(raw.generatedAt));
const index=networkIndex(network,now),manifest=api.validateManifest(raw,now);
const meta={id:"studio-reference-ii",title:"Home → Dávid & Anna II.",origin:"Otthon",destination:"Dávidék",owner:"monika",shared:true,reverseId:"studio-reference-ii-back"};
const routes=[
 {places:["Citronella utca","Bécsi út / Vörösvári út","Margit híd, budai hídfő H","Boráros tér H"],lines:["260","17","4"]},
 {places:["Kocsis Sándor út","Bécsi út / Vörösvári út","Mester utca / Könyves Kálmán körút","Haller utca / Mester utca"],lines:["260","1","2B"]}
];
function resolve(route,reverse=false){
 const places=reverse?[...route.places].reverse():route.places,lines=reverse?[...route.lines].reverse():route.lines;
 return resolveWaypoints(index,places,lines.map((line)=>({line,mode:line==="260"?"bus":"tram"}))).map((x,i)=>{
  assert.ok(x.choices.length,"Official stop pair missing: "+places[i]+" → "+places[i+1]);
  return x.choices[0];
 });
}
function readTrips(legs,day){
 return [...new Set(legs.map(l=>l.routeId))].flatMap(id=>{
  const r=manifest.routes[id],shard=r?.shards?.[day];assert.ok(shard,id+" "+day);
  const bytes=readFileSync(new URL(shard.path,dir));
  assert.equal(bytes.length,shard.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"),shard.sha256);
  const trips=api.validateShard(JSON.parse(bytes),id,day,r);
  assert.ok(trips);assert.equal(trips.length,shard.tripCount);
  return trips;
 });
}
test("Real BKK network supports both approved reference routes, each direction; existing engine untouched",()=>{
 for(const route of routes)for(const reverse of [false,true]){
  const legs=resolve(route,reverse),schema=buildSchema(index,{...meta,legs});
  assert.equal(schema.schema,SCHEMA);
  assert.deepEqual(schema.legs.map(l=>l.line),reverse?[...route.lines].reverse():route.lines);
  const options=reverseChoices(index,schema);assert.ok(options.every(x=>x.choices.length));
  assert.equal(schema.transitions.length,2);
  assert.ok(schema.transitions.every(t=>t.kind==="walk-estimate"&&t.approxMeters>=0));
 }
});
test("Time-independent planner import uses exact GTFS route, mode, direction and stop IDs, strips clocks and GPS",()=>{
 const legs=resolve(routes[1]),plan={legs:legs.map(l=>({line:{id:l.line,gtfsRouteId:l.routeId,mode:l.mode,direction:l.direction},enter:l.from,exit:l.to,tripId:"obsolete"})),timing:{departure:"2026-12-10T12:00:00Z",arrival:"2026-12-10T13:00:00Z"},origin:{lat:1,lng:2}};
 const schema=importPlanner(index,plan,meta);
 assert.deepEqual(schema.legs.map(l=>l.line),["260","1","2B"]);
 assert.ok(!JSON.stringify(schema).includes("obsolete"));
 assert.ok(!("timing" in schema));
 assert.equal(schema.origin,"Otthon");assert.equal(schema.destination,"Dávidék");
 assert.throws(()=>importPlanner(index,{legs:[{...plan.legs[0],line:{id:"260",mode:"bus"}}]},meta),/exact_ids/);
 assert.throws(()=>buildSchema(index,{...meta,legs:[{...legs[0],to:{id:"fake"}}]}),/direction/);
 assert.throws(()=>networkIndex({...network,source:"untrusted"},now),/invalid/);
 assert.throws(()=>networkIndex(network,now+37*3600000),/invalid/);
});
test("Both reference routes have exact directional timetable evidence on an official service day",()=>{
 assert.ok(manifest);
 const day=manifest.days.find(d=>Object.values(manifest.routes).some(r=>r.shards[d])&&d>=new Date(now).toISOString().slice(0,10));
 assert.ok(day);
 for(const route of routes)for(const reverse of [false,true]){
  const legs=resolve(route,reverse),schema=buildSchema(index,{...meta,legs});
  const trips=readTrips(legs,day);
  const result=validateService(schema,manifest,trips,day);
  assert.ok(result.every(x=>x.available),JSON.stringify(result));
  assert.ok(validateService(schema,manifest,[],day).every(x=>!x.available));
  console.log("STUDIO-REAL-FEED-PASS",legs.map(l=>l.line).join(" → "),day,result.map(x=>x.count).join("/"));
 }
});
test("A schema can contain any number of stages; owner/share stays explicit and does not activate anything",()=>{
 const legs=resolve(routes[1]),schema=buildSchema(index,{...meta,legs:[...legs,...resolve(routes[1],true),...legs]});
 assert.equal(schema.legs.length,9);assert.equal(schema.transitions.length,8);
 assert.equal(profileCanUse(schema,"zsolt"),true);
 assert.equal(profileCanUse({...schema,shared:false},"zsolt"),false);
 assert.equal(profileCanUse({...schema,shared:false},"monika"),true);
 assert.equal(profileCanUse(schema,"unknown"),false);
 assert.throws(()=>buildSchema(index,{...meta,owner:"unknown",legs}),/invalid/);
 assert.throws(()=>buildSchema(index,{...meta,id:"monika-260",legs}),/invalid/);
});
