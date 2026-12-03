import test from "node:test";
import assert from "node:assert/strict";
import {selectSmartMatchDeparture as select} from "../guardian/smart-match-departure-retention-v1.mjs";
const t=Date.parse("2026-12-03T16:27:00Z");
const bus={dir:"home",stopId:"007881",displayMs:t};
const next={...bus,displayMs:t+20*60_000};
const rows=[bus,next],scope="m:home";
function snapshot(now,delay=240,extra={}){
 const asOf=new Date(now).toISOString();
 return {schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt:asOf,
 rows:[{routeKey:"bus:260",stopId:"007881",scheduledMs:t,predictedMs:t+delay*1000,
 delaySeconds:delay,asOf,...extra}],vehicleRows:[]};
}
test("a known late departure remains selected past its scheduled minute",()=>{
 const a=select(rows,t-60_000,scope,null,snapshot(t-60_000));
 const b=select(rows,t+60_000,scope,a.memory,snapshot(t+60_000));
 assert.equal(b.entry,bus);assert.equal(b.status,"estimated-hold");
});
test("no live data cannot immediately discard the previously displayed bus",()=>{
 const a=select(rows,t-10_000,scope,null,null);
 const b=select(rows,t+30_000,scope,a.memory,null);
 assert.equal(b.entry,bus);assert.equal(b.status,"unconfirmed-hold");
 const c=select(rows,t+90_000,scope,b.memory,null);
 assert.equal(c.entry,next);
});
test("signal loss cannot keep a stale late estimate indefinitely",()=>{
 const a=select(rows,t-10_000,scope,null,snapshot(t-10_000));
 const b=select(rows,t+30_000,scope,a.memory,null);
 assert.equal(b.entry,bus);assert.equal(b.status,"unconfirmed-hold");
 const c=select(rows,t+90_000,scope,b.memory,null);
 assert.equal(c.entry,next);
});
test("fresh uniquely matched future prediction can recover late departure after reload",()=>{
 const a=select(rows,t+60_000,scope,null,snapshot(t+60_000));
 assert.equal(a.entry,bus);
});
test("ambiguous or wrong-stop data cannot resurrect past bus",()=>{
 const snap=snapshot(t+60_000);snap.rows.push({...snap.rows[0]});
 assert.equal(select(rows,t+60_000,scope,null,snap).entry,next);
 assert.equal(select(rows,t+60_000,scope,null,snapshot(t+60_000,240,{stopId:"F00590"})).entry,next);
});
test("profile/route change discards previous retention and generic routes are untouched",()=>{
 const a=select(rows,t-10_000,scope,null,null);
 assert.equal(select(rows,t+30_000,"z:home",a.memory,null).entry,next);
 const generic=rows.map(e=>({...e,dir:"other"}));
 const b=select(generic,t-10_000,scope,null,null);
 assert.equal(select(generic,t+10_000,scope,b.memory,null).entry,generic[1]);
});
test("expiry does not claim that a vehicle actually passed",()=>{
 const a=select(rows,t-10_000,scope,null,snapshot(t-10_000,0));
 const b=select(rows,t+90_000,scope,a.memory,null);
 assert.equal(b.entry,next);assert.equal(b.status,"scheduled");
});
