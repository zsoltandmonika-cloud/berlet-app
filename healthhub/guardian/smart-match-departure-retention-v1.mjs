/* Elastic Schedule Chaser: exact boarding selection with verified stop progress.
 * Reuses existing sanitized prediction and vehicle progress rows.
 * Predicted departure and timeout are never proof of passage.
 * No I/O, timers, storage writes or network.
 */
import {matchElasticPrediction} from "./smart-match-elastic-timing-v1.mjs?v=1";
const GRACE=90_000, HOLD_GRACE=300_000, MAX_DELAY=7_200_000;
const norm=x=>typeof x==="string"?x.replace(/^BKK_/,""):"";
const bus=e=>e&&["home","work"].includes(e.dir)&&!!norm(e.stopId)&&Number.isSafeInteger(e.displayMs);
const key=e=>bus(e)?e.dir+"|"+norm(e.stopId)+"|"+e.displayMs:null;
function estimate(entry,snapshot,now){
 const p=matchElasticPrediction(entry,snapshot,now);
 return p?{predictedMs:p.predictedMs,stamp:Date.parse(snapshot.generatedAt)}:null;
}

// A downstream observation can release the exact trip unless it contradicts
// a verified positive-delay target. An observation dated before that target
// must not discard the bus at the original scheduled minute.
function contradictsLateTarget(entry,observation,prediction){
 return observation?.progress==="passed"&&Number.isSafeInteger(prediction?.predictedMs)&&
  prediction.predictedMs>entry.displayMs&&observation.observedMs<prediction.predictedMs;
}
// No prediction or timeout alone proves physical passage.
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
 const observation=matches.length===1?matches[0]:null;
 return contradictsLateTarget(entry,observation,estimate(entry,snapshot,now))?null:observation;
}
const sameVehicle=(a,b)=>a&&b&&a.vehicleId===b.vehicleId&&a.tripId===b.tripId;
// Standby is a single exact next departure, never an alternative active bus.
// Re-evaluate on every existing batch; old observations never count as live.
function nextStandby(entries,entry,old,snapshot,now){
 if(!bus(entry))return null;
 const next=entries.find(e=>bus(e)&&e.dir===entry.dir&&e.displayMs>entry.displayMs);
 if(!next)return null;
 const id=key(next),observed=progress(next,snapshot,now),live=estimate(next,snapshot,now);
 if(observed?.progress==="passed")return null;
 const prior=old?.key===id?old:null;
 // Do not retain contradictory physical identities or replay older observations.
 const conflict=prior?.identity&&observed&&!sameVehicle(prior.identity,observed);
 if(conflict)return null;
 const identity=observed&&(!prior?.identity||observed.observedMs>=prior.identity.observedMs)?observed:
  prior?.identity&&now-prior.identity.observedMs<GRACE?prior.identity:null;
 const predicted=live&&(!prior?.estimate||live.stamp>=prior.estimate.stamp)?live:
  prior?.estimate&&now-prior.estimate.stamp<GRACE?prior.estimate:null;
 return identity||predicted?{key:id,identity,estimate:predicted}:null;
}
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
   observed.observedMs>=oldIdentity.observedMs)&&!contradictsLateTarget(prior,observed,retained)?observed:null;
  const identity=trusted||oldIdentity||null;
  const deadline=Math.min(prior.displayMs+MAX_DELAY+HOLD_GRACE,
   Math.max(prior.displayMs+HOLD_GRACE,retained?retained.predictedMs+HOLD_GRACE:0));
  const hardLimit=prior.displayMs+MAX_DELAY+HOLD_GRACE;
  if(trusted?.progress==="passed"){
   released=Math.max(released,prior.displayMs);
  }else if(now<hardLimit&&(prior.displayMs>=now||trusted?.progress==="approaching"||now<deadline||
   identity?.progress==="approaching"&&now-identity.observedMs<GRACE)){
   return {entry:prior,memory:{scope,key:key(prior),estimate:retained,identity,releasedThrough:released,
    standby:nextStandby(entries,prior,memory.standby,snapshot,now)},
    status:prior.displayMs>=now?"scheduled":trusted?"vehicle-follow":live?"estimated-hold":"unconfirmed-hold"};
  }else{
   // Bounded uncertainty release is not a verified physical departure.
   released=Math.max(released,prior.displayMs);
  }
 }
 const remaining=entries.filter(e=>!bus(e)||e.displayMs>released);
 const eligible=remaining.filter(e=>bus(e)&&e.displayMs<now&&now-e.displayMs<=MAX_DELAY)
  .map(entry=>{
   const live=estimate(entry,snapshot,now),identity=progress(entry,snapshot,now);
   const standby=memory?.standby?.key===key(entry)?memory.standby:null;
   const compatible=(!identity||!standby?.identity||sameVehicle(identity,standby.identity))&&identity?.progress!=="passed";
   const cached=compatible&&standby?.estimate&&now-standby.estimate.stamp<GRACE?standby.estimate:null;
   const cachedIdentity=compatible&&standby?.identity&&now-standby.identity.observedMs<GRACE?standby.identity:null;
   return {entry,estimate:live||cached,identity:identity||cachedIdentity};
  })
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
 const standby=memory?.standby?.key===key(entry)?memory.standby:null;
 // A recent pre-match can seed the newly selected bus during a missing batch.
 // Only current observations may be displayed as live. Never inherit old bus data.
 const cachedIdentity=standby?.identity&&now-standby.identity.observedMs<GRACE&&
  standby.identity.progress==="approaching"&&(!identity||sameVehicle(identity,standby.identity))?standby.identity:null;
 const cachedEstimate=standby?.estimate&&now-standby.estimate.stamp<GRACE&&
  (!identity||!standby.identity||sameVehicle(identity,standby.identity))?standby.estimate:null;
 return {entry,memory:key(entry)?{scope,key:key(entry),estimate:live||cachedEstimate,identity:identity||cachedIdentity,releasedThrough:released,
  standby:nextStandby(entries,entry,null,snapshot,now)}:
  Number.isFinite(released)?{scope,key:null,releasedThrough:released}:null,
  status:entry===recovered?.entry?"estimated-hold":"scheduled"};
}
