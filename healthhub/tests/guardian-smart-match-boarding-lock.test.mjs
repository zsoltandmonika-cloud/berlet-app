import test from "node:test";
import assert from "node:assert/strict";
import {readConfirmedLeg,boardingGraceCandidate,followingPlannedLeg,readPlannedConnection,readTransferLeg} from "../guardian/smart-match-boarding-lock-v1.mjs";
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

test("alighting changes to planned transfer, not occupied vehicle",()=>{
 const following={mode:"tram",line:"19",ms:t+900000};
 const record={...r,following,phase:"transfer",alightedAt:t+300000};
 const a=readTransferLeg(record,"m",t+300000);
 assert.equal(a.mode,"tram");assert.equal(a.line,"19");assert.equal(a.departMs,following.ms);
 assert.equal(a.phase,"transfer");assert.equal(a.stale,false);
 assert.equal(readConfirmedLeg(record,"m",t+300000),null);
 assert.equal(a.vehicleId,undefined);assert.equal(a.tripId,undefined);
 assert.equal(readTransferLeg(record,"z",t+300000),null);
 assert.equal(readTransferLeg(record,"m",t+14400000),null);
});
test("missed planned connection remains explicitly stale, never live",()=>{
 const following={mode:"tram",line:"19",ms:t+900000};
 const record={...r,following,phase:"transfer",alightedAt:t+1000000};
 const a=readTransferLeg(record,"m",t+1000000);
 assert.equal(a.stale,true);assert.equal(a.line,"19");
 assert.equal(readTransferLeg({...record,following:null},"m",t+1000000),null);
 assert.equal(readTransferLeg({...record,alightedAt:t+1000001},"m",t+1000000),null);
 assert.equal(readTransferLeg({...record,alightedAt:t-1},"m",t+1000000),null);
});
test("manual boarding of next leg does not inherit prior bus identity",()=>{
 const following={mode:"tram",line:"19",ms:t+900000};
 const a=readTransferLeg({...r,following,phase:"transfer",alightedAt:t+300000},"m",t+300000);
 const b=readConfirmedLeg({profile:a.profile,mode:a.mode,line:a.line,time:a.time,departMs:a.departMs,routeId:a.routeId,routeTitle:a.routeTitle,phase:"engaged",confirmedAt:t+900000},"m",t+900000);
 assert.equal(b.line,"19");assert.equal(b.exact,false);assert.equal(b.vehicleId,null);assert.equal(b.following,null);
});
