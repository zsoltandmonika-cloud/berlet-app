/* Independent official-feed family corridor acceptance test. */
import fs from "node:fs";
import assert from "node:assert/strict";
import {validate} from "./bkk-gtfs-core-v1105.mjs";
import {familyConnections} from "../../../../healthhub/guardian/smart-260-connect/family-corridor-v2.mjs";
const [mainPath,extraPath]=process.argv.slice(2);
const main=JSON.parse(fs.readFileSync(mainPath,"utf8"));
const extra=JSON.parse(fs.readFileSync(extraPath,"utf8"));
assert.ok(validate(main)&&validate(extra),"Official GTFS contract");
const days=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
const p=Object.fromEntries(days.map(x=>[x.type,x.value]));
const today=p.year+"-"+p.month+"-"+p.day;
let outCount=0,backCount=0;
for(let i=0;i<3;i++){
 const d=new Date(today+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+i);const date=d.toISOString().slice(0,10);
 for(const dir of ["out","back"]){
  const item={profile:"monika",multiLegDraft:true,id:dir==="out"?"family-home-to-david-anna":"family-david-anna-to-home",originWalkMin:dir==="out"?10:9,originSafetyMin:2,destinationWalkMin:dir==="out"?9:10,transferWalkMin:2,transferSafetyMin:dir==="out"?2:3,maxWaitMin:dir==="out"?6:8,maxTransferMeters:350};
  const started=performance.now(),plan=familyConnections(main,extra,date,item);
  for(const row of plan.rows){
   const lines=row.legs.map(l=>l.line),ordered=dir==="out"?lines:[...lines].reverse();
   assert.ok(ordered[0]==="260"&&["17","19"].includes(ordered[1])&&["4","6","4-6"].includes(ordered[2]));
   assert.ok(row.leaveMs<row.legs[0].depart&&row.arrivalMs>=row.legs[2].arrive);
   assert.ok(row.legs.every((leg,j)=>leg.depart<leg.arrive&&(!j||leg.depart>row.legs[j-1].arrive)));
  }
  console.log(date,dir,plan.rows.length,"verified connections",Math.round(performance.now()-started),"ms");
  if(dir==="out")outCount+=plan.rows.length;else backCount+=plan.rows.length;
 }
}
assert.ok(outCount>0&&backCount>0,"No verified family connection in one direction across 3 days");
console.log("Family corridor real-feed acceptance PASS",outCount,backCount);
