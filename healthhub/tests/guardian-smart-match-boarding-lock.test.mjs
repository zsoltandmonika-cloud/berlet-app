import test from "node:test";
import assert from "node:assert/strict";
import {readConfirmedLeg,boardingGraceCandidate,followingLeg,confirmedFollowing,selectKolosyBoarding} from "../guardian/smart-match-boarding-lock-v1.mjs";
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

test("Same journey only: following leg is strictly later and not expired",()=>{const a={mode:"bus",line:"260",ms:t},b={mode:"tram",line:"17",ms:t+600000};assert.equal(followingLeg([a,b],a,t),b);assert.equal(followingLeg([a,b],b,t),null);assert.equal(followingLeg([a,b],a,b.ms+1),null);assert.deepEqual(readConfirmedLeg({...r,following:b},"m",t).following,b);assert.equal(readConfirmedLeg({...r,following:b},"m",b.ms+1).following,null);assert.equal(confirmedFollowing({...r,following:{...b,line:"bad!"}},t),null)});

test("Work to Home uses forward Kolosy tram, not an unmatched 260",()=>{const match={mode:"tram",line:"17",ms:t+300000},feed=[{mode:"tram",line:"19",departMs:t+180000},{mode:"tram",line:"41",departMs:t+180000},{mode:"bus",line:"260",departMs:t+60000}];assert.equal(selectKolosyBoarding(t,match,feed).line,"17");assert.equal(selectKolosyBoarding(t,null,feed).line,"19");assert.equal(selectKolosyBoarding(t,{...match,ms:t-1},feed).matched,false);assert.equal(selectKolosyBoarding(t,null,[feed[2]]),null);assert.equal(selectKolosyBoarding(t,null,[{...feed[0],departMs:t-1}]),null);assert.equal(selectKolosyBoarding(t,{...match,line:"260"},[]),null)});
