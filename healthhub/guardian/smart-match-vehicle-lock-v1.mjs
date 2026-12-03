/* Isolated Smart Match vehicle-lock policy. No I/O, timers, DOM or network.
 * An adapter must supply unique, verified BKK trip/vehicle identity and
 * stop progression; raw proximity or missing predictions are NOT passage.
 * Not imported by production until the live observation contract is verified.
 */
export const SIGNAL_HOLD_MS=90_000;
export const MAX_LOCK_AFTER_SCHEDULE_MS=122*60_000; // existing +120 min delay bound + 2 min margin
const normStop=x=>typeof x==="string"?x.replace(/^BKK_/,""):"";
const text=x=>typeof x==="string"&&x.length>0&&x.length<=160;
const integer=Number.isSafeInteger;
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x);
const targetOK=t=>t?.routeKey==="bus:260"&&text(normStop(t.stopId))&&integer(t.scheduledMs)&&date(t.serviceDate);
const sameTarget=(o,t)=>targetOK(t)&&o.routeKey===t.routeKey&&normStop(o.stopId)===normStop(t.stopId)&&
 o.serviceDate===t.serviceDate&&integer(o.scheduledMs)&&Math.abs(o.scheduledMs-t.scheduledMs)<=30_000;
const fresh=(ms,now)=>integer(ms)&&ms<=now&&now-ms<SIGNAL_HOLD_MS;
const observationOK=(o,t,now)=>o?.verified===true&&sameTarget(o,t)&&text(o.tripId)&&text(o.vehicleId)&&
 fresh(o.observedMs,now)&&["approaching","passed","unknown"].includes(o.progress);
const sameVehicle=(a,b)=>a.vehicleId===b.vehicleId&&a.tripId===b.tripId&&a.serviceDate===b.serviceDate;
const sameSelection=(a,b)=>a&&b&&a.routeKey===b.routeKey&&normStop(a.stopId)===normStop(b.stopId)&&
 a.scheduledMs===b.scheduledMs&&a.serviceDate===b.serviceDate;
const delayOK=(o,now)=>Number.isInteger(o.delaySeconds)&&o.delaySeconds>=-1800&&o.delaySeconds<=7200&&
 fresh(o.delayObservedMs,now)&&o.delayObservedMs<=o.observedMs+10_000;
const result=(phase,scope,target,reason,extra={})=>({phase,scope,target,reason,...extra});
function value(lock,now,isCurrent){
 const freshDelay=fresh(lock.delayObservedMs,now);
 return {...lock,displayDelaySeconds:freshDelay?lock.lastDelaySeconds:null,
  delayStatus:freshDelay?(isCurrent?"live":"last-known"):"unknown"};
}
export function advanceVehicleLock(previous,{scope,target,observations=[],now}){
 if(!text(scope)||!integer(now))throw new TypeError("Invalid vehicle-lock context");
 const prior=previous?.scope===scope?previous:null;
 const active=prior?.phase==="LOCKED"||prior?.phase==="HOLD";
 const selected=active?prior.target:target;
 if(!targetOK(selected))return result("SEARCH",scope,null,"no-target");
 // A released target cannot be immediately re-acquired; a different scheduled
 // departure or a different profile/route scope is required.
 if(prior?.phase==="RELEASE"&&sameSelection(prior.target,selected))return prior;
 const candidates=(Array.isArray(observations)?observations:[]).filter(o=>observationOK(o,selected,now));
 if(!active){
  if(now>=selected.scheduledMs+MAX_LOCK_AFTER_SCHEDULE_MS)
   return result("RELEASE",scope,selected,"absolute-timeout");
  if(candidates.length!==1||candidates[0].progress!=="approaching")
   return result("SEARCH",scope,selected,"no-unique-approaching-vehicle");
  const o=candidates[0],hasDelay=delayOK(o,now);
  const lock={vehicleId:o.vehicleId,tripId:o.tripId,serviceDate:o.serviceDate,
   lastObservedMs:o.observedMs,lastDelaySeconds:hasDelay?o.delaySeconds:null,
   delayObservedMs:hasDelay?o.delayObservedMs:null};
  return result("LOCKED",scope,selected,"unique-match",value(lock,now,hasDelay));
 }
 if(now>=selected.scheduledMs+MAX_LOCK_AFTER_SCHEDULE_MS)
  return result("RELEASE",scope,selected,"absolute-timeout");
 const matching=candidates.filter(o=>sameVehicle(o,prior)&&o.observedMs>prior.lastObservedMs);
 if(matching.length===1){
  const o=matching[0];
  if(o.progress==="passed")return result("RELEASE",scope,selected,"verified-passage");
  const hasDelay=delayOK(o,now)&&(!integer(prior.delayObservedMs)||o.delayObservedMs>=prior.delayObservedMs);
  const lock={vehicleId:prior.vehicleId,tripId:prior.tripId,serviceDate:prior.serviceDate,
   lastObservedMs:o.observedMs,lastDelaySeconds:hasDelay?o.delaySeconds:prior.lastDelaySeconds,
   delayObservedMs:hasDelay?o.delayObservedMs:prior.delayObservedMs};
  return result("LOCKED",scope,selected,"same-vehicle",value(lock,now,hasDelay));
 }
 if(now-prior.lastObservedMs>=SIGNAL_HOLD_MS)return result("RELEASE",scope,selected,"signal-timeout");
 // Re-rendering the exact same still-fresh observation is not signal loss.
 const unchanged=candidates.length===1&&sameVehicle(candidates[0],prior)&&
  candidates[0].observedMs===prior.lastObservedMs;
 const lock={vehicleId:prior.vehicleId,tripId:prior.tripId,serviceDate:prior.serviceDate,
  lastObservedMs:prior.lastObservedMs,lastDelaySeconds:prior.lastDelaySeconds,delayObservedMs:prior.delayObservedMs};
 if(unchanged&&prior.phase==="LOCKED")return result("LOCKED",scope,selected,"same-snapshot",
  value(lock,now,prior.delayStatus==="live"));
 return result("HOLD",scope,selected,"signal-gap-or-conflict",value(lock,now,false));
}
