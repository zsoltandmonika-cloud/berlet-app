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
 const c=select(rows,t+299_999,scope,b.memory,null);
 assert.equal(c.entry,bus);
 const d=select(rows,t+300_000,scope,c.memory,null);
 assert.equal(d.entry,next);
});
test("signal loss retains the known late departure until its bounded predicted deadline",()=>{
 const a=select(rows,t-10_000,scope,null,snapshot(t-10_000));
 const b=select(rows,t+30_000,scope,a.memory,null);
 assert.equal(b.entry,bus);assert.equal(b.status,"unconfirmed-hold");
 const c=select(rows,t+90_000,scope,b.memory,null);
 assert.equal(c.entry,bus);assert.equal(c.status,"unconfirmed-hold");
 const d=select(rows,t+539_999,scope,c.memory,null);
 assert.equal(d.entry,bus);
 const e=select(rows,t+540_000,scope,d.memory,null);
 assert.equal(e.entry,next);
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
 const b=select(rows,t+300_000,scope,a.memory,null);
 assert.equal(b.entry,next);assert.equal(b.status,"scheduled");
});

test("Smart Delay Follow adjusts the deadline to a newly verified delay",()=>{
 const a=select(rows,t-10_000,scope,null,snapshot(t-10_000,240));
 const b=select(rows,t+60_000,scope,a.memory,snapshot(t+60_000,480));
 assert.equal(b.entry,bus);assert.equal(b.memory.estimate.predictedMs,t+480_000);
 const c=select(rows,t+330_000,scope,b.memory,null);
 assert.equal(c.entry,bus);
 const d=select(rows,t+780_000,scope,c.memory,null);
 assert.equal(d.entry,next);
});

function movement(now,phase="approaching",extra={}){
 const doc=snapshot(now,phase==="passed"?0:240);
 doc.vehicleProgress=[{routeKey:"bus:260",stopId:"007881",scheduledMs:t,
  tripId:"trip-a",vehicleId:"bus-a",observedMs:now,progress:phase,...extra}];
 return doc;
}
test("Elastic Schedule Chaser retains an approaching bus even beyond the estimated deadline",()=>{
 const a=select(rows,t-10_000,scope,null,movement(t-10_000));
 const b=select(rows,t+600_000,scope,a.memory,movement(t+600_000));
 assert.equal(b.entry,bus);assert.equal(b.status,"vehicle-follow");
});
test("same vehicle at downstream stop releases immediately and cannot reappear from older data",()=>{
 const a=select(rows,t-10_000,scope,null,movement(t-10_000));
 const b=select(rows,t+60_000,scope,a.memory,movement(t+60_000,"passed"));
 assert.equal(b.entry,next);
 const c=select(rows,t+70_000,scope,b.memory,movement(t+50_000));
 assert.equal(c.entry,next);
});
test("different vehicle or wrong stop cannot release the locked bus",()=>{
 const a=select(rows,t-10_000,scope,null,movement(t-10_000));
 const b=select(rows,t+60_000,scope,a.memory,movement(t+60_000,"passed",{vehicleId:"bus-b"}));
 assert.equal(b.entry,bus);
 const c=select(rows,t+70_000,scope,b.memory,movement(t+70_000,"passed",{stopId:"056124"}));
 assert.equal(c.entry,bus);
});
test("fresh approaching vehicle can recover the delayed departure after page reload",()=>{
 const a=select(rows,t+600_000,scope,null,movement(t+600_000));
 assert.equal(a.entry,bus);
});
test("confirmed passage before scheduled time skips the passed departure",()=>{
 const a=select(rows,t-60_000,scope,null,movement(t-60_000));
 const b=select(rows,t-30_000,scope,a.memory,movement(t-30_000,"passed"));
 assert.equal(b.entry,next);
});

function batch(now,items){
 const asOf=new Date(now).toISOString();
 return {schemaVersion:1,source:"BKK Zrt., CC BY 4.0",generatedAt:asOf,
 rows:items.filter(i=>i.delay!==undefined).map(i=>({routeKey:"bus:260",stopId:i.entry.stopId,
  scheduledMs:i.entry.displayMs,predictedMs:i.entry.displayMs+i.delay*1000,delaySeconds:i.delay,asOf})),
 vehicleRows:[],vehicleProgress:items.filter(i=>i.phase).map(i=>({routeKey:"bus:260",
  stopId:i.entry.stopId,scheduledMs:i.entry.displayMs,tripId:i.id,vehicleId:i.id+"-bus",observedMs:now,progress:i.phase}))};
}
const observation=(entry,id,phase="approaching",delay=0)=>({entry,id,phase,delay});
test("next vehicle pre-match never replaces the still approaching active bus",()=>{
 const now=t-60000;
 const a=select(rows,now,scope,null,batch(now,[observation(bus,"a","approaching",240),observation(next,"b","approaching",60)]));
 assert.equal(a.entry,bus);
 assert.equal(a.memory.identity.tripId,"a");
 assert.equal(a.memory.standby.identity.tripId,"b");
 assert.equal(a.memory.standby.estimate.predictedMs,next.displayMs+60000);
});
test("handover promotes only next bus's own pre-match during brief loss",()=>{
 const now=t-10000;
 const a=select(rows,now,scope,null,batch(now,[observation(bus,"a"),observation(next,"b","approaching",120)]));
 const b=select(rows,now+30000,scope,a.memory,batch(now+30000,[observation(bus,"a","passed")]));
 assert.equal(b.entry,next);assert.equal(b.memory.identity.tripId,"b");
 assert.equal(b.memory.estimate.predictedMs,next.displayMs+120000);
 const c=select(rows,now+45000,scope,b.memory,batch(now+45000,[observation(next,"b","approaching",180)]));
 assert.equal(c.entry,next);assert.equal(c.memory.estimate.predictedMs,next.displayMs+180000);
});
test("missing standby match retries automatically on later batches",()=>{
 const now=t-10000;
 const a=select(rows,now,scope,null,batch(now,[observation(bus,"a")]));
 assert.equal(a.memory.standby,null);
 const b=select(rows,now+30000,scope,a.memory,batch(now+30000,[observation(bus,"a","passed")]));
 assert.equal(b.entry,next);assert.equal(b.memory.identity,null);
 const c=select(rows,now+45000,scope,b.memory,batch(now+45000,[observation(next,"b","approaching",60)]));
 assert.equal(c.entry,next);assert.equal(c.memory.identity.tripId,"b");
 assert.equal(c.memory.estimate.predictedMs,next.displayMs+60000);
});
test("expired standby never becomes a current match",()=>{
 const now=t-60000;
 const a=select(rows,now,scope,null,batch(now,[observation(bus,"a"),observation(next,"b")]));
 const b=select(rows,now+90000,scope,a.memory,batch(now+90000,[observation(bus,"a","passed")]));
 assert.equal(b.entry,next);assert.equal(b.memory.identity,null);assert.equal(b.memory.estimate,null);
});
test("standby remains route/profile scoped",()=>{
 const now=t-10000;
 const a=select(rows,now,scope,null,batch(now,[observation(bus,"a"),observation(next,"b")]));
 const b=select(rows,now+30000,"z:home",a.memory,null);
 assert.equal(b.entry,next);assert.equal(b.memory.identity,null);assert.equal(b.memory.estimate,null);
});
test("confirmed passed standby is not promoted",()=>{
 const later={...next,displayMs:next.displayMs+20*60000};
 const now=t-10000;
 const a=select([bus,next,later],now,scope,null,batch(now,[observation(bus,"a"),observation(next,"b")]));
 const b=select([bus,next,later],now+30000,scope,a.memory,batch(now+30000,[observation(bus,"a","passed"),observation(next,"b","passed")]));
 assert.equal(b.entry,later);assert.equal(b.memory.identity,null);
});
test("five consecutive handovers are automatic and isolated",()=>{
 const timetable=Array.from({length:6},(_,i)=>({...bus,displayMs:t+i*20*60000}));
 let now=t-10000;
 let state=select(timetable,now,scope,null,batch(now,[observation(timetable[0],"0"),observation(timetable[1],"1")]));
 for(let i=0;i<5;i++){
  now=timetable[i].displayMs+10000;
  const items=[observation(timetable[i],String(i),"passed"),observation(timetable[i+1],String(i+1),"approaching",60)];
  if(timetable[i+2])items.push(observation(timetable[i+2],String(i+2)));
  state=select(timetable,now,scope,state.memory,batch(now,items));
  assert.equal(state.entry,timetable[i+1]);
  assert.equal(state.memory.identity.tripId,String(i+1));
  assert.equal(state.memory.estimate.predictedMs,timetable[i+1].displayMs+60000);
 }
});

test("07:47 scheduled / 07:52 delayed: conflicting passage does not release at 07:47",()=>{
 const departure=Date.parse("2026-12-09T06:47:00Z");
 const e={dir:"work",stopId:"007881",displayMs:departure},n={...e,displayMs:departure+30*60_000};
 const list=[e,n],s="m:work";
 const live=(now,phase)=>batch(now,[observation(e,"a",phase,300)]);
 const a=select(list,departure-10_000,s,null,live(departure-10_000,"approaching"));
 const b=select(list,departure,s,a.memory,live(departure,"passed"));
 assert.equal(b.entry,e);assert.equal(b.memory.estimate.predictedMs,departure+300_000);
 assert.equal(b.memory.identity.tripId,"a");
 const c=select(list,departure+299_999,s,b.memory,null);
 assert.equal(c.entry,e);
 const d=select(list,departure+300_000,s,c.memory,live(departure+300_000,"passed"));
 assert.equal(d.entry,n);
});
test("conflicting passage with missing prediction retains previous delayed target for full grace",()=>{
 const a=select(rows,t-10_000,scope,null,batch(t-10_000,[observation(bus,"a","approaching",300)]));
 const at=t+1_000;
 const conflict=batch(at,[{entry:bus,id:"a",phase:"passed"}]);
 const b=select(rows,at,scope,a.memory,conflict);
 assert.equal(b.entry,bus);assert.equal(b.memory.estimate.predictedMs,t+300_000);
 const c=select(rows,t+599_999,scope,b.memory,null);
 assert.equal(c.entry,bus);
 assert.equal(select(rows,t+600_000,scope,c.memory,null).entry,next);
});
test("fresh delayed target recovers even if the same batch contains an early passed flag",()=>{
 const at=t+1000,doc=batch(at,[observation(bus,"a","passed",300)]);
 const a=select(rows,at,scope,null,doc);
 assert.equal(a.entry,bus);assert.equal(a.memory.estimate.predictedMs,t+300_000);
});
