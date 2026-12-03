/* Elastic Schedule Chaser: exact boarding selection with verified stop progress.
 * Reuses existing sanitized prediction and vehicle progress rows.
 * Predicted departure and timeout are never proof of passage.
 * No I/O, timers, storage writes or network.
 */
const GRACE=90_000, MAX_DELAY=7_200_000;
const norm=x=>typeof x==="string"?x.replace(/^BKK_/,""):"";
const bus=e=>e&&["home","work"].includes(e.dir)&&!!norm(e.stopId)&&Number.isSafeInteger(e.displayMs);
const key=e=>bus(e)?e.dir+"|"+norm(e.stopId)+"|"+e.displayMs:null;
function estimate(entry,snapshot,now){
 if(!bus(entry)||snapshot?.schemaVersion!==1||snapshot.source!=="BKK Zrt., CC BY 4.0")return null;
 const stamp=Date.parse(snapshot.generatedAt);
 if(!Number.isFinite(stamp)||stamp>now+10_000||now-stamp>=GRACE)return null;
 const matches=rows=>Array.isArray(rows)?rows.filter(p=>p?.routeKey==="bus:260"&&
  norm(p.stopId)===norm(entry.stopId)&&Number.isSafeInteger(p.scheduledMs)&&
  Math.abs(p.scheduledMs-entry.displayMs)<=30_000&&Number.isSafeInteger(p.predictedMs)&&
  Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&
  Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30_000&&
  p.asOf===snapshot.generatedAt&&p.predictedMs<=entry.displayMs+MAX_DELAY+30_000&&
  p.predictedMs>=now-GRACE):[];
 if(!Array.isArray(snapshot.rows)||snapshot.rows.length>1800)return null;
 const exact=matches(snapshot.rows);
 if(exact.length>1)return null;
 const fallback=Array.isArray(snapshot.vehicleRows)&&snapshot.vehicleRows.length<=400?
  matches(snapshot.vehicleRows).filter(p=>p.delayPrecision==="minute"):[];
 const p=exact[0]||(fallback.length===1?fallback[0]:null);
 return p?{predictedMs:p.predictedMs,stamp}:null;
}

// A unique, recent observation of the same vehicle/trip at a downstream stop
// releases immediately. Prediction/timeout is only the fallback when progress
// is unavailable, never evidence of actual passage.
function progress(entry,snapshot,now){
 if(!bus(entry)||snapshot?.schemaVersion!==1||snapshot.source!=="BKK Zrt., CC BY 4.0"||
  !Array.isArray(snapshot.vehicleProgress)||snapshot.vehicleProgress.length>400)return null;
 const matches=snapshot.vehicleProgress.filter(p=>p?.routeKey==="bus:260"&&
  norm(p.stopId)===norm(entry.stopId)&&Number.isSafeInteger(p.scheduledMs)&&
  Math.abs(p.scheduledMs-entry.displayMs)<=30_000&&
  typeof p.tripId==="string"&&p.tripId.length>0&&p.tripId.length<=160&&
  typeof p.vehicleId==="string"&&p.vehicleId.length>0&&p.vehicleId.length<=160&&
  Number.isSafeInteger(p.observedMs)&&p.observedMs<=now+10_000&&now-p.observedMs<GRACE&&
  ["approaching","passed"].includes(p.progress));
 return matches.length===1?matches[0]:null;
}
const sameVehicle=(a,b)=>a&&b&&a.vehicleId===b.vehicleId&&a.tripId===b.tripId;
export function selectSmartMatchDeparture(entries,now,scope,previous,snapshot){
 const memory=previous?.scope===scope?previous:null;
 let released=Number.isSafeInteger(memory?.releasedThrough)?memory.releasedThrough:-Infinity;
 const prior=memory?entries.find(e=>key(e)&&key(e)===memory.key):null;
 if(prior&&prior.displayMs>released){
  const fresh=estimate(prior,snapshot,now),old=memory.estimate;
  const previousEstimate=old&&Number.isSafeInteger(old.predictedMs)&&Number.isFinite(old.stamp)&&
   old.stamp<=now+10_000&&old.predictedMs<=prior.displayMs+MAX_DELAY+30_000?old:null;
  const live=fresh&&(!previousEstimate||fresh.stamp>=previousEstimate.stamp)?fresh:null;
  const retained=live||previousEstimate;
  const observed=progress(prior,snapshot,now);
  const oldIdentity=memory.identity;
  const trusted=observed&&(!oldIdentity||sameVehicle(observed,oldIdentity)&&
   observed.observedMs>=oldIdentity.observedMs)?observed:null;
  const identity=trusted||oldIdentity||null;
  const deadline=Math.min(prior.displayMs+MAX_DELAY+GRACE,
   Math.max(prior.displayMs+GRACE,retained?retained.predictedMs+GRACE:0));
  const hardLimit=prior.displayMs+MAX_DELAY+GRACE;
  if(trusted?.progress==="passed"){
   released=Math.max(released,prior.displayMs);
  }else if(now<hardLimit&&(prior.displayMs>=now||trusted?.progress==="approaching"||now<deadline||
   identity?.progress==="approaching"&&now-identity.observedMs<GRACE)){
   return {entry:prior,memory:{scope,key:key(prior),estimate:retained,identity,releasedThrough:released},
    status:prior.displayMs>=now?"scheduled":trusted?"vehicle-follow":live?"estimated-hold":"unconfirmed-hold"};
  }else{
   // Bounded uncertainty release is not a verified physical departure.
   released=Math.max(released,prior.displayMs);
  }
 }
 const remaining=entries.filter(e=>!bus(e)||e.displayMs>released);
 const eligible=remaining.filter(e=>bus(e)&&e.displayMs<now&&now-e.displayMs<=MAX_DELAY)
  .map(entry=>({entry,estimate:estimate(entry,snapshot,now),identity:progress(entry,snapshot,now)}))
  .filter(x=>x.identity?.progress==="approaching"||x.identity?.progress!=="passed"&&x.estimate?.predictedMs>now);
 const recovered=eligible.length===1?eligible[0]:null;
 let entry=recovered?.entry||remaining.find(x=>x.displayMs>=now)||null;
 // A unique verified downstream stop is also authoritative on initial load.
 while(bus(entry)&&progress(entry,snapshot,now)?.progress==="passed"){
  released=Math.max(released,entry.displayMs);
  entry=remaining.find(x=>x.displayMs>released&&x.displayMs>=now)||null;
 }
 const live=entry?estimate(entry,snapshot,now):null;
 const identity=entry?progress(entry,snapshot,now):null;
 return {entry,memory:key(entry)?{scope,key:key(entry),estimate:live,identity,releasedThrough:released}:
  Number.isFinite(released)?{scope,key:null,releasedThrough:released}:null,
  status:entry===recovered?.entry?"estimated-hold":"scheduled"};
}
