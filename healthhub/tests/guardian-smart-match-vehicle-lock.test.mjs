import test from "node:test";
import assert from "node:assert/strict";
import {advanceVehicleLock as step,SIGNAL_HOLD_MS,MAX_LOCK_AFTER_SCHEDULE_MS} from "../guardian/smart-match-vehicle-lock-v1.mjs";
const start=Date.parse("2026-12-03T16:27:00Z");
const target={routeKey:"bus:260",stopId:"007881",scheduledMs:start,serviceDate:"2026-12-03"};
const next={...target,scheduledMs:start+30*60_000};
const scope="m:home";
function obs(now,extra={}){
 return {...target,verified:true,vehicleId:"bus-a",tripId:"trip-a",observedMs:now,delayObservedMs:now,
  delaySeconds:180,progress:"approaching",...extra};
}
function at(previous,now,observations=[],selected=target,routeScope=scope){
 return step(previous,{scope:routeScope,target:selected,observations,now});
}
test("a delayed bus remains locked after scheduled departure, even when next timetable row is selected",()=>{
 const a=at(null,start-60_000,[obs(start-60_000)]);
 const b=at(a,start+60_000,[obs(start+60_000)],next);
 assert.equal(b.phase,"LOCKED");assert.equal(b.target.scheduledMs,start);
 assert.equal(b.displayDelaySeconds,180);assert.equal(b.delayStatus,"live");
});
test("short signal loss retains only explicitly last-known fresh delay",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+30_000,[],next);
 assert.equal(b.phase,"HOLD");assert.equal(b.delayStatus,"last-known");assert.equal(b.displayDelaySeconds,180);
});
test("return of the same vehicle resumes live tracking",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+30_000,[]);
 const c=at(b,start+60_000,[obs(start+60_000,{delaySeconds:240})],next);
 assert.equal(c.phase,"LOCKED");assert.equal(c.displayDelaySeconds,240);
 assert.equal(c.delayStatus,"live");assert.equal(c.vehicleId,"bus-a");
});
test("verified passage releases; the next distinct departure can lock",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+60_000,[obs(start+60_000,{progress:"passed"})],next);
 assert.equal(b.phase,"RELEASE");assert.equal(b.reason,"verified-passage");
 const c=at(b,start+75_000,[obs(start+75_000,{...next,vehicleId:"bus-b",tripId:"trip-b"})],next);
 assert.equal(c.phase,"LOCKED");assert.equal(c.vehicleId,"bus-b");
});
test("signal timeout releases without pretending the bus passed",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+SIGNAL_HOLD_MS,[],next);
 assert.equal(b.phase,"RELEASE");assert.equal(b.reason,"signal-timeout");
 assert.equal(b.displayDelaySeconds,undefined);
 assert.equal(at(b,start+100_000,[obs(start+100_000)]).phase,"RELEASE");
});
test("wrong vehicle cannot steal the lock, even at same stop and time",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+30_000,[obs(start+30_000,{vehicleId:"bus-b",tripId:"trip-b",progress:"passed"})]);
 assert.equal(b.phase,"HOLD");assert.equal(b.vehicleId,"bus-a");
});
test("ambiguous or unverified initial observations cannot lock",()=>{
 assert.equal(at(null,start,[obs(start),obs(start,{vehicleId:"b"})]).phase,"SEARCH");
 assert.equal(at(null,start,[obs(start,{verified:false})]).phase,"SEARCH");
 assert.equal(at(null,start,[obs(start,{progress:"unknown"})]).phase,"SEARCH");
 assert.equal(at(null,start,[obs(start,{stopId:"F00590"})]).phase,"SEARCH");
 assert.equal(at(null,start,[obs(start,{serviceDate:"2026-12-02"})]).phase,"SEARCH");
});
test("replayed snapshot never extends freshness or timeout",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+30_000,[obs(start)]);
 assert.equal(b.phase,"LOCKED");assert.equal(b.lastObservedMs,start);
 assert.equal(at(b,start+SIGNAL_HOLD_MS,[obs(start)]).reason,"signal-timeout");
});
test("fresh movement with expired delay never displays a fabricated zero",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+SIGNAL_HOLD_MS,[obs(start+SIGNAL_HOLD_MS,{delaySeconds:undefined,delayObservedMs:undefined})]);
 assert.equal(b.phase,"LOCKED");assert.equal(b.delayStatus,"unknown");assert.equal(b.displayDelaySeconds,null);
});
test("profile or direction switch discards the old lock",()=>{
 const a=at(null,start,[obs(start)]);
 const b=at(a,start+30_000,[],next,"m:work");
 assert.equal(b.phase,"SEARCH");assert.equal(b.target.scheduledMs,next.scheduledMs);assert.equal(b.vehicleId,undefined);
});
test("hard timeout prevents indefinite tracking even with continued signals",()=>{
 const a=at(null,start,[obs(start)]);
 const now=start+MAX_LOCK_AFTER_SCHEDULE_MS;
 assert.equal(at(a,now,[obs(now)]).reason,"absolute-timeout");
});
