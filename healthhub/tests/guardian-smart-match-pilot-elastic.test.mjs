import test from "node:test";
import assert from "node:assert/strict";
import {elasticTiming,matchElasticPrediction} from "../guardian/smart-match-elastic-timing-v1.mjs";
import {selectSmartMatchDeparture} from "../guardian/smart-match-departure-retention-v1.mjs";
const M=60000,t=Date.parse("2026-12-03T17:07:00Z");
const bus={dir:"home",displayMs:t,stopId:"007881",leaveMs:t-21*M};
const next={...bus,displayMs:t+25*M,leaveMs:t+4*M};
const cfg={originWalkMin:10,originSafetyMin:1,transferSafetyMin:1,maxWaitMin:3};
const feeders=[0,3,7].map((n,i)=>({line:["17","19","41"][i],boardingId:"007881",
 departMs:t+(n-10)*M,arriveMs:t+(n-4)*M,transferWalkMin:2,transferMeters:100}));
function snapshot(now,delay,approx=false){
 const asOf=new Date(now).toISOString();
 const p={routeKey:"bus:260",stopId:"007881",scheduledMs:t,predictedMs:t+delay*1000,delaySeconds:delay,asOf};
 return {schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt:asOf,
 rows:approx?[]:[p],vehicleRows:approx?[{...p,delayPrecision:"minute"}]:[]};
}
test("elastic target and office departure recalculate from actual feeder schedule",()=>{
 const a=elasticTiming(bus,cfg,snapshot(t-25*M,0),t-25*M,{feeders});
 const b=elasticTiming(bus,cfg,snapshot(t-22*M,180),t-22*M,{feeders},a);
 assert.equal(a.targetMs,t);assert.equal(a.leaveMs,t-21*M);assert.equal(a.tramLine,"17");assert.equal(a.rag,"green");
 assert.equal(b.targetMs,t+3*M);assert.equal(b.leaveMs,t-18*M);assert.equal(b.tramLine,"19");assert.equal(b.rag,"amber");
});
test("whole block RAG changes with delay, not scheduled departure clock",()=>{
 for(const [d,rag] of [[-60,"green"],[0,"green"],[60,"amber"],[300,"amber"],[301,"red"]]){
  const x=elasticTiming(bus,cfg,snapshot(t-M,d),t-M,{feeders});assert.equal(x.rag,rag);
 }
 assert.equal(elasticTiming(bus,cfg,snapshot(t-M,0,true),t-M,{feeders}).rag,"amber");
});
test("lost signal retains target time but withdraws unverified recommendation",()=>{
 const a=elasticTiming(bus,cfg,snapshot(t-M,420),t-M,{feeders});
 const b=elasticTiming(bus,cfg,null,t+M,{feeders},a);
 assert.equal(b.targetMs,t+7*M);assert.equal(b.source,"last-known");assert.equal(b.live,false);
 assert.equal(b.rag,"unknown");assert.equal(b.leaveMs,null);
 const c=elasticTiming(bus,cfg,snapshot(t+2*M,180),t+2*M,{feeders},b);
 assert.equal(c.targetMs,t+3*M);assert.equal(c.live,true);
});
test("next bus never inherits old target or delay",()=>{
 const a=elasticTiming(bus,cfg,snapshot(t-M,420),t-M,{feeders});
 const b=elasticTiming(next,cfg,null,t+10*M,{feeders},a);
 assert.equal(b.targetMs,next.displayMs);assert.equal(b.source,"schedule");
});
test("wrong stop, ambiguous match and stale feed fail closed",()=>{
 const now=t-M;
 const doc=snapshot(now,0);doc.rows[0].stopId="wrong";
 assert.equal(matchElasticPrediction(bus,doc,now),null);
 const dup=snapshot(now,0);dup.rows.push({...dup.rows[0]});
 assert.equal(matchElasticPrediction(bus,dup,now),null);
 assert.equal(matchElasticPrediction(bus,snapshot(now,0),now+90000),null);
});
test("no feeder option means no invented office departure",()=>{
 const a=elasticTiming(bus,cfg,snapshot(t-M,600),t-M,{feeders:[]});
 assert.equal(a.targetMs,t+10*M);assert.equal(a.leaveMs,null);
});
test("walk to the bus uses the elastic target and existing safety buffer",()=>{
 const e={...bus,dir:"work"};
 const a=elasticTiming(e,cfg,snapshot(t-M,180),t-M,{feeders});
 assert.equal(a.leaveMs,t-8*M);
});
test("live delay and movement preserve same bus then switch on verified passage",()=>{
 const now=t+2*M;
 const a=snapshot(now,420);
 const p={routeKey:"bus:260",stopId:bus.stopId,scheduledMs:t,tripId:"trip",vehicleId:"vehicle",observedMs:now,progress:"approaching"};
 a.vehicleProgress=[p];
 const x=selectSmartMatchDeparture([bus,next],now,"m:home",null,a);
 assert.equal(x.entry,bus);
 const y=elasticTiming(x.entry,cfg,a,now,{feeders});
 assert.equal(y.targetMs,t+7*M);
 const passedAt=t+7*M;
 const done=snapshot(passedAt,420);done.vehicleProgress=[{...p,observedMs:passedAt,progress:"passed"}];
 assert.equal(selectSmartMatchDeparture([bus,next],passedAt,"m:home",x.memory,done).entry,next);
});
