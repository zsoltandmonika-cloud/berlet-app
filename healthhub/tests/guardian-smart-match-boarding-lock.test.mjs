import test from "node:test";
import assert from "node:assert/strict";
import {readConfirmedLeg,boardingGraceCandidate,followingPlannedLeg,readPlannedConnection} from "../guardian/smart-match-boarding-lock-v1.mjs";
const t=Date.parse("2026-12-09T06:52:00Z");
const r={profile:"m",mode:"bus",line:"260",time:"07:52",departMs:t,confirmedAt:t,routeId:"monika-home-to-office",routeTitle:"260 · HOME - Work",busStopId:"007881",busScheduledMs:t-300000,tripId:"trip-a",vehicleId:"bus-a"};
test("explicit bus confirmation survives scheduled departure and retains exact trip when known",()=>{
 const a=readConfirmedLeg(r,"m",t+600000);assert.equal(a.exact,true);assert.equal(a.busScheduledMs,t-300000);assert.equal(a.vehicleId,"bus-a");
});
test("no fabricated identity when no live trip exists",()=>{
 const a=readConfirmedLeg({...r,tripId:null,vehicleId:null},"m",t);assert.equal(a.exact,true);assert.equal(a.vehicleId,null);
});
test("profile separation and expiry",()=>{
 assert.equal(readConfirmedLeg(r,"z",t),null);assert.equal(readConfirmedLeg(r,"m",t+14400000),null);
 assert.equal(readConfirmedLeg({...r,confirmedAt:t+1},"m",t),null);
});
test("missing exact bus data stays manual leg only",()=>{
 const a=readConfirmedLeg({...r,busStopId:"",busScheduledMs:null},"m",t);assert.equal(a.exact,false);assert.equal(a.vehicleId,null);
});
test("tram and HÉV remain distinct manual legs",()=>{
 for(const [mode,line] of [["tram","17"],["hev","H5"]]){const a=readConfirmedLeg({...r,mode,line},"m",t);assert.equal(a.mode,mode);assert.equal(a.exact,false);}
});
test("home-to-work bus stays boardable throughout corrected grace; other routes unchanged",()=>{
 const n={mode:"tram",line:"17",ms:t+600000},e={dir:"work"};
 assert.equal(boardingGraceCandidate(t-1,e,t,n),n);
 assert.equal(boardingGraceCandidate(t,e,t,n).line,"260");
 assert.equal(boardingGraceCandidate(t+299999,e,t,n).line,"260");
 assert.equal(boardingGraceCandidate(t+300000,e,t,n),n);
 assert.equal(boardingGraceCandidate(t,{dir:"home"},t,n),n);
});

test("following connection comes only from the same exact planned leg",()=>{
 const bus={mode:"bus",line:"260",ms:t},tram={mode:"tram",line:"19",ms:t+900000};
 assert.deepEqual(followingPlannedLeg([tram,bus],bus),tram);
 assert.equal(followingPlannedLeg([tram],bus),null);
 assert.equal(followingPlannedLeg([bus,bus,tram],bus),null);
 assert.equal(followingPlannedLeg([bus,tram,{...tram,line:"17"}],bus),null);
 assert.equal(followingPlannedLeg([bus,{...tram,ms:t}],bus),null);
 assert.equal(followingPlannedLeg([bus,{...tram,ms:t+14400000}],bus),null);
});
test("planned connection survives manual boarding without pretending to be live",()=>{
 const following={mode:"tram",line:"19",ms:t+900000};
 assert.deepEqual(readConfirmedLeg({...r,following},"m",t+1000).following,following);
 assert.equal(readConfirmedLeg({...r,following},"m",t+900000).following,null);
 assert.equal(readConfirmedLeg({...r,following},"z",t),null);
 assert.equal(readPlannedConnection({...r,following:{...following,line:"?"}},t),null);
 assert.equal(readPlannedConnection({...r,following:{...following,ms:t-1}},t),null);
 assert.equal(readPlannedConnection(r,t),null);
});
