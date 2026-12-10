import test from "node:test";
import assert from "node:assert/strict";
import {selectWorkboundOnward,selectHomeboundOnward,onwardPrediction,isWorkboundBus} from "../guardian/smart-match-dynamic-connection-v1.mjs";
const t=Date.parse("2026-12-10T07:00:00Z"),M=60000,at=m=>t+m*M;
const lock={profile:"m",routeId:"monika-home-to-office",mode:"bus",line:"260",departMs:t,busScheduledMs:t,busStopId:"ci",confirmedAt:t,following:{mode:"tram",line:"17",ms:at(15)}};
const cfg={targetRoutes:["17","19","41"],targetRoute:"17",maxTransferMeters:350,transferWalkMin:2,transferSafetyMin:1};
const input={onward:{stops:{b:[0],p:[10],q:[20],far:[999]},feeders:[{line:"260",departMs:t,arriveMs:at(10),startId:"ci",endId:"b"}],targets:[
 {line:"17",boardingId:"p",departMs:at(15),floor:"low"},
 {line:"19",boardingId:"q",departMs:at(19),floor:"high"},
 {line:"41",boardingId:"p",departMs:at(23)},
 {line:"1",boardingId:"p",departMs:at(14)},
 {line:"19",boardingId:"q",departMs:at(11)}
]}};
const dist=(a,b)=>Math.abs(a[0]-b[0]);
const choose=(now,doc=null,l=lock)=>selectWorkboundOnward(l,[input],cfg,doc,now,dist);
function snapshot(now,rows=[]){
 const generatedAt=new Date(now).toISOString();
 return {schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt,rows:rows.map(([routeKey,stopId,scheduled,predicted])=>({routeKey,stopId,scheduledMs:at(scheduled),predictedMs:at(predicted),delaySeconds:(predicted-scheduled)*60,asOf:generatedAt}))};
}
test("next tram advances while the exact boarded bus and destination remain immutable",()=>{
 const before=JSON.stringify(lock);
 assert.equal(choose(at(1)).line,"19");
 assert.equal(choose(at(1)).ms,at(11));
 assert.equal(choose(at(12)).line,"17");
 assert.equal(choose(at(16)).line,"19");
 assert.equal(choose(at(20)).line,"41");
 assert.equal(choose(at(25)),null);
 assert.equal(JSON.stringify(lock),before);
 assert.equal(choose(at(12)).floor,"low");
 assert.equal(isWorkboundBus({...lock,following:null}),true);
});
test("fresh exact tram predictions change the earliest feasible connection and source",()=>{
 const doc=snapshot(at(12),[["tram:17","p",15,22],["tram:19","q",19,18]]);
 const next=choose(at(12),doc);
 assert.equal(next.line,"19");assert.equal(next.ms,at(18));assert.equal(next.source,"live");assert.equal(next.floor,"high");
 assert.equal(choose(at(14),doc).line,"17");assert.equal(choose(at(14),doc).source,"schedule");
});
test("immediate departure board ignores bus ETA, walk buffer, captured itinerary and missing bus identity",()=>{
 const doc=snapshot(at(1),[["bus:260","ci",0,6]]);
 assert.equal(choose(at(1),doc).ms,at(11));
 assert.equal(choose(at(1),null,{...lock,departMs:at(8)}).ms,at(11));
 assert.equal(choose(at(1),snapshot(at(1),[["bus:260","b",10,20]])).ms,at(11));
 assert.equal(choose(at(1),null,{...lock,busStopId:null,busScheduledMs:null,following:null}).ms,at(11));
 assert.equal(choose(at(1),null,{...lock,profile:"z"}),null);
 assert.equal(choose(at(19)).ms,at(19),"no walk penalty even at the exact departure minute");
});
test("ambiguous or wrong-platform predictions never masquerade as live",()=>{
 const doc=snapshot(at(1),[["tram:17","p",15,20],["tram:17","p",15,21],["tram:17","q",15,18]]);
 assert.equal(onwardPrediction("tram:17","p",at(15),doc,at(1)),null);
 assert.equal(choose(at(1),doc).source,"schedule");
});
test("homebound recommendations roll forward without releasing the manually boarded tram",()=>{
 const current={routeId:"monika-260",mode:"tram",line:"17",departMs:t};
 const feeds=[{feeders:[{line:"17",departMs:t,arriveMs:at(10),startId:"k",boardingId:"b",transferWalkMin:2}]}];
 const entries=[{dir:"home",stopId:"b",displayMs:at(12)},{dir:"home",stopId:"b",displayMs:at(15)},{dir:"home",stopId:"b",displayMs:at(20)}];
 const pick=(now,doc=null)=>selectHomeboundOnward(entries,feeds,cfg,current,doc,now);
 assert.equal(pick(at(1)).displayMs,at(12));assert.equal(pick(at(14)).displayMs,at(15));assert.equal(pick(at(21)),null);
 assert.equal(pick(at(1),snapshot(at(1),[["bus:260","b",12,16]])).displayMs,at(15));
 assert.equal(pick(at(14),snapshot(at(14),[["bus:260","b",15,22]])).displayMs,at(20));
 assert.equal(current.line,"17");
});
