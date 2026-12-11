"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {selectVehicleArt:select}=require("../guardian/guardian-smart-match-vehicle-art-v1.js");
const now=1780000000000,s={tripId:"t1",vehicleId:"v1",routeId:"r1",serviceDate:"20260528",scheduledMs:now+60000};
const o={...s,mode:"tram",observedMs:now,model:"CAF Urbos"};
test("No model inference from 17 or 19, route number or wheelchair accessibility",()=>{for(const line of ["17","19","41"])assert.equal(select("tram",{...s,line},null,now).kind,"unknown");assert.equal(select("tram",s,{...o,model:undefined,wheelchairAccessible:true},now).kind,"unknown")});
test("Exact fresh model selects modern or classic tram art regardless of line",()=>{assert.equal(select("tram",{...s,line:"19"},o,now).kind,"modern");assert.equal(select("tram",{...s,line:"17"},{...o,model:"ČKD Tatra T5C5K2"},now).kind,"classic")});
test("Wrong identity, route, date, epoch, mode or expired evidence falls back",()=>{for(const x of [{vehicleId:"v2"},{tripId:"t2"},{routeId:"r2"},{serviceDate:"20260529"},{scheduledMs:now},{mode:"bus"},{observedMs:now-90000},{observedMs:now+10001},{model:"unknown"}])assert.equal(select("tram",s,{...o,...x},now).kind,"unknown")});
test("Bus fallback is illustrative and exact Volvo uses its own art",()=>{assert.equal(select("bus",null,null,now).asset,"bus-generic.webp");assert.equal(select("bus",s,{...o,mode:"bus",model:"Volvo 7900"},now).asset,"bus-03.webp")});
test("Other modes do not invent artwork",()=>{assert.equal(select("hev",null,null,now).asset,null)});

test("User-approved planned floor categories never render two tram images",()=>{const {plannedTramArt}=require("../guardian/guardian-smart-match-vehicle-art-v1.js");assert.deepEqual(plannedTramArt("low"),{asset:"tram-modern-generic.webp",kind:"modern",label:"Új villamos"});assert.deepEqual(plannedTramArt("high"),{asset:"tram-classic-generic.webp",kind:"classic",label:"Régi villamos"});assert.equal(plannedTramArt(null).kind,"illustration")});

test("2B uses the approved classic illustration without inferring an exact vehicle",()=>{const {plannedTramArt}=require("../guardian/guardian-smart-match-vehicle-art-v1.js");for(const floor of [null,"low","high"])assert.equal(plannedTramArt(floor,"2B").asset,"tram-classic-generic.webp");assert.equal(plannedTramArt("low","19").kind,"modern");assert.equal(select("tram",{...s,line:"2B"},null,now).kind,"unknown")});
