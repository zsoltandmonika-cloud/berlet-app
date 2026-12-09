import test from "node:test";
import assert from "node:assert/strict";
import {normalizeComfortEvidence} from "../guardian/bkk-comfort-evidence-v1.mjs";
const now=Date.UTC(2026,11,9,9,0);
const s={mode:"tram",tripId:"T",vehicleId:"V",routeId:"R",stopId:"S",serviceDate:"20261209",scheduledMs:now+60000};
const a={tripId:"T",serviceDate:"20261209",stopId:"S",departureTime:s.scheduledMs/1000,wheelchairAccessible:true};
const v={tripId:"T",vehicleId:"V",routeId:"R",lastUpdateTime:now/1000,wheelchairAccessible:true};
const match=(selection=s,stops=[a],vehicles=[v])=>normalizeComfortEvidence(selection,stops,vehicles,now);
test("exact accessibility evidence",()=>assert.equal(match()?.wheelchairAccessible,true));
test("explicit negative remains negative",()=>assert.equal(match(s,[{...a,wheelchairAccessible:false}],[{...v,wheelchairAccessible:false}])?.wheelchairAccessible,false));
const rejects=[
 ["different trip",s,[a],[{...v,tripId:"X"}]],
 ["different vehicle",s,[a],[{...v,vehicleId:"X"}]],
 ["different route",s,[a],[{...v,routeId:"X"}]],
 ["wrong day",s,[{...a,serviceDate:"20261208"}],[v]],
 ["wrong stop",s,[{...a,stopId:"X"}],[v]],
 ["30 seconds apart",s,[{...a,departureTime:a.departureTime+30}],[v]],
 ["contradictory",s,[a],[{...v,wheelchairAccessible:false}]],
 ["missing",s,[a],[{...v,wheelchairAccessible:undefined}]],
 ["old observation",s,[a],[{...v,lastUpdateTime:now/1000-90}]],
 ["future observation",s,[a],[{...v,lastUpdateTime:now/1000+11}]],
 ["ambiguous trip",s,[a,a],[v]],
 ["ambiguous vehicle",s,[a],[v,v]],
 ["uncertain departure",s,[{...a,uncertain:true}],[v]],
 ["no vehicle id",{...s,vehicleId:""},[a],[v]]
];
for(const [name,selection,stops,vehicles] of rejects)test(name,()=>assert.equal(match(selection,stops,vehicles),null));
