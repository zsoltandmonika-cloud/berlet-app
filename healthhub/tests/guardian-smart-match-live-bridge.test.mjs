import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const read=name=>readFileSync(new URL("../guardian/"+name,import.meta.url),"utf8");
const producer=read("guardian-live-pilot-v793.js");
const consumer=read("guardian-smart-match-micro-v1.js");
const shared=read("bkk-smart-delay-v1.js");
const now=Date.parse("2026-12-03T16:16:00Z");
const asOf=new Date(now).toISOString(), scheduledMs=Date.parse("2026-12-03T16:27:00Z");
const target={dataset:{busStopId:"007881",busDeparture:String(scheduledMs)}};
const row=(delaySeconds=60,extra={})=>({routeKey:"bus:260",stopId:"007881",scheduledMs,
 predictedMs:scheduledMs+delaySeconds*1000,delaySeconds,asOf,...extra});
const batch=(stopPredictions=[],vehiclePredictions=[])=>({delayGeneratedAt:asOf,stopPredictions,vehiclePredictions});
function harness(blocked=false){
 const events=[],cache=new Map();
 const w={dispatchEvent:e=>events.push(e.type)};
 Object.defineProperty(w,"localStorage",{get(){
  if(blocked)throw Error("storage blocked");
  return {setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k)||null,removeItem:k=>cache.delete(k)};
 }});
 class Clock extends Date{static now(){return now}}
 const ctx=vm.createContext({w,window:w,Date:Clock,Event:class{constructor(type){this.type=type}}});
 vm.runInContext(shared,ctx);
 const bridge=producer.slice(producer.indexOf("const SMART_MATCH_FYI_KEY"),producer.indexOf("// Live map visibility"));
 const delay=consumer.slice(consumer.indexOf("function busDelay"),consumer.indexOf("function mount()"));
 vm.runInContext(bridge+"\n"+delay+"\nthis.publish=shareSmartMatchPredictions;this.read=busDelay;",ctx);
 return {w,events,cache,publish:ctx.publish,read:ctx.read};
}
test("exact live departure arrives directly even with blocked localStorage",()=>{
 const h=harness(true);h.publish(batch([row(60)]));
 assert.equal(h.read(target).text,"−1 perc");
 assert.equal(h.events.length,1);
 h.publish(batch([row(-60)]));assert.equal(h.read(target).text,"+1 perc");
 assert.equal(h.events.length,2);
});
test("same verified vehicle's approximate delay is a safe fallback",()=>{
 const h=harness();h.publish(batch([], [row(0,{delayPrecision:"minute"})]));
 assert.equal(h.read(target).text,"0 perc");assert.equal(h.read(target).label,"Becsült");
 assert.equal(h.read(target).rag,"amber");
});
test("explicit empty snapshot clears current and cached values, emits update",()=>{
 const h=harness();h.publish(batch([row()]));h.publish(batch());
 assert.equal(h.w.HH_BKK_SMART_MATCH_SNAPSHOT_V1,null);
 assert.equal(h.read(target).text,undefined);assert.equal(h.cache.size,0);
 assert.equal(h.events.length,2);
});
test("stale, wrong stop and ambiguous candidates cannot become punctual",()=>{
 const h=harness();
 h.publish(batch([row()]));assert.equal(h.read(target,now+91000).text,undefined);
 h.publish(batch([row(0,{stopId:"F00590"})]));assert.equal(h.read(target).text,undefined);
 h.publish(batch([row(0),row(60)],[row(0,{delayPrecision:"minute"})]));
 assert.equal(h.read(target).text,undefined);
});
test("cross-page cache remains backward-compatible before the first live batch",()=>{
 const h=harness();h.publish(batch([row(0)]));delete h.w.HH_BKK_SMART_MATCH_SNAPSHOT_V1;
 assert.equal(h.read(target).text,"0 perc");assert.equal(h.read(target).rag,"green");
});
test("existing live event updates the micro widget without any network call",()=>{
 assert.match(consumer,/addEventListener\("hh-smart-match-predictions-updated-v1",update\)/);
 assert.doesNotMatch(consumer,/\bfetch\s*\(/);
});

test("Smart Match uses the matched physical vehicle's current map delay over a stop forecast",()=>{
 const h=harness();
 h.publish(batch([row(180)],[row(60,{delayPrecision:"minute"})]));
 assert.equal(h.read(target).text,"−1 perc");
 h.publish(batch([row(180)],[row(-60,{delayPrecision:"minute"})]));
 assert.equal(h.read(target).text,"+1 perc");
 assert.equal(h.events.length,2);
});
test("a new departure never inherits the previous vehicle delay",()=>{
 const h=harness();
 h.publish(batch([], [row(60,{delayPrecision:"minute"})]));
 const next=scheduledMs+30*60000;
 const nextTarget={dataset:{busStopId:"007881",busDeparture:String(next)}};
 assert.equal(h.read(nextTarget).text,undefined);
 h.publish(batch([], [row(-60,{scheduledMs:next,predictedMs:next-60000,delayPrecision:"minute"})]));
 assert.equal(h.read(nextTarget).text,"+1 perc");
 assert.equal(h.read(target).text,undefined);
});
test("multiple vehicle candidates never choose an arbitrary bus",()=>{
 const h=harness();
 h.publish(batch([], [row(60,{delayPrecision:"minute"}),row(-60,{delayPrecision:"minute"})]));
 assert.equal(h.read(target).text,undefined);
});

test("backend keeps delayed departures eligible until predicted departure, not scheduled time",()=>{
 const source=readFileSync(new URL("../../supabase/functions/hh-bkk-live-v793-preview/index.ts",import.meta.url),"utf8");
 const fn=source.slice(source.indexOf("function vehicleBoardingRows("),source.indexOf("// Ordered stop IDs are taken"))
  .replace("plan:PlannedIndex|null,tripId:string,update:DelayTrip,seconds:number,asOf:string,now:number):DelayRow[]","plan,tripId,update,seconds,asOf,now)");
 const signed=source.match(/^const signedDelay=.*$/m)?.[0]?.replace("(x:unknown)","(x)");
 assert.ok(signed);
 const boarding=vm.runInNewContext(signed+"\n"+fn+"\nvehicleBoardingRows"); 
 const scheduled=scheduledMs/1000;
 const plan=new Map([["trip-a",[{routeKey:"bus:260",stops:new Map([["007881",{departure:scheduled}]])}]]]);
 const update={fallbackBlocked:false,blockedStops:new Set()};
 assert.equal(boarding(plan,"trip-a",update,0,asOf,scheduled-60).length,1);
 const late=boarding(plan,"trip-a",update,240,asOf,scheduled+60);
 assert.equal(late.length,1);
 assert.equal(late[0].delaySeconds,240);
 assert.equal(late[0].scheduledMs,scheduledMs);
 assert.equal(late[0].predictedMs,scheduledMs+240000);
 assert.equal(boarding(plan,"trip-a",update,240,asOf,scheduled+241).length,0);
 assert.equal(boarding(plan,"wrong-trip",update,240,asOf,scheduled+60).length,0);
 assert.equal(boarding(plan,"trip-a",{...update,blockedStops:new Set(["007881"])},240,asOf,scheduled+60).length,0);
});

test("backend only confirms passage for a unique trip and a later scheduled stop",()=>{
 const source=readFileSync(new URL("../../supabase/functions/hh-bkk-live-v793-preview/index.ts",import.meta.url),"utf8");
 const fn=source.slice(source.indexOf("function vehicleProgressRows("),source.indexOf("async function fetchLive("))
  .replace("plan:PlannedIndex|null,tripId:string,vehicleId:string,currentStop:string|null,observed:number,now:number","plan,tripId,vehicleId,currentStop,observed,now");
 const progress=vm.runInNewContext(fn+"\nvehicleProgressRows");
 const t=scheduledMs/1000;
 const trip={routeKey:"bus:260",stops:new Map([
  ["before",{departure:t-60}],["007881",{departure:t}],["after",{departure:t+60}]
 ])};
 const plan=new Map([["trip-a",[trip]]]);
 assert.equal(progress(plan,"trip-a","bus-a","before",t,t)[0].progress,"approaching");
 assert.equal(progress(plan,"trip-a","bus-a","007881",t,t)[0].progress,"approaching");
 assert.equal(progress(plan,"trip-a","bus-a","after",t,t)[0].progress,"passed");
 assert.equal(progress(plan,"trip-a","bus-a",null,t,t).length,0);
 assert.equal(progress(plan,"trip-a","bus-a","unknown",t,t).length,0);
 assert.equal(progress(new Map([["trip-a",[trip,trip]]]),"trip-a","bus-a","after",t,t).length,0);
});
