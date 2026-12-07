// Smart Arrival Alert v1: isolated pure candidate evaluator. No network, UI or sends.
// Trusted adapter must resolve exact stop, direction and service-date trip instance.
// claimed contains keys for THIS activation only. Persistent atomic claim is mandatory.
export function selectArrival(rule,batch,now,claimed=[],multiple=false){
 const id=x=>typeof x==="string"&&x.length>0&&x.length<=160;
 const age=(x,max)=>Number.isSafeInteger(x)&&x<=now&&now-x<=max;
 if(!Number.isSafeInteger(now)||!rule||rule.enabled!==true||
 !id(rule.id)||!id(rule.routeKey)||!id(rule.stopId)||![0,1].includes(rule.directionId)||
 !["approach","arrival"].includes(rule.trigger)||!Number.isSafeInteger(rule.armedAt)||
 !Number.isSafeInteger(rule.expiresAt)||now<rule.armedAt||now>=rule.expiresAt||
 (rule.tripInstanceId!==undefined&&!id(rule.tripInstanceId))||
 !Array.isArray(claimed)||claimed.some(x=>!id(x)&&!(typeof x==="string"&&x.length<=1000)))return {status:"inactive",events:[]};
 if(batch?.schemaVersion!==1||batch.source!=="BKK Zrt., CC BY 4.0"||batch.feedType!=="GTFS-RT VehiclePositions"||
 !age(batch.generatedMs,30000)||!Array.isArray(batch.observations)||batch.observations.length>5000)return {status:"data-unavailable",events:[]};
 const candidates=new Map(), conflicts=new Set(), vehicleTrips=new Map();
 for(const v of batch.observations){
  if(!v||!id(v.tripInstanceId)||!id(v.vehicleId)||!id(v.routeKey)||!age(v.observedMs,30000))continue;
  // Detect contradictory current records before narrowing by direction/stop.
  const prior=vehicleTrips.get(v.vehicleId);
  if(prior&&prior!==v.tripInstanceId){conflicts.add(prior);conflicts.add(v.tripInstanceId)}
  vehicleTrips.set(v.vehicleId,v.tripInstanceId);
  if(!candidates.has(v.tripInstanceId))candidates.set(v.tripInstanceId,[]);
  candidates.get(v.tripInstanceId).push(v);
 }
 const events=[],seen=new Set(claimed);
 for(const [trip,rows] of candidates){
  // Multiple records for one trip are ambiguous, including conflicting vehicle assignments.
  if(conflicts.has(trip)||rows.length!==1)continue;
  const v=rows[0];
  if(v.routeKey!==rule.routeKey||v.directionId!==rule.directionId||v.stopId!==rule.stopId||
    !Number.isSafeInteger(v.stopSequence)||v.stopSequence<0||v.observedMs<rule.armedAt||
    v.observedMs>=rule.expiresAt||(rule.tripInstanceId&&trip!==rule.tripInstanceId))continue;
  if(v.status!=="STOPPED_AT"&&!(rule.trigger==="approach"&&v.status==="INCOMING_AT"))continue;
  // Stable across vehicle substitution and repeated polls. Activation id must be unique.
  const key=JSON.stringify([rule.id,rule.armedAt,trip,rule.stopId,v.stopSequence]);
  if(seen.has(key))continue;
  events.push({key,ruleId:rule.id,tripInstanceId:trip,vehicleId:v.vehicleId,
    stopId:v.stopId,stopSequence:v.stopSequence,observedMs:v.observedMs,
    type:v.status==="STOPPED_AT"?"arrived":"approaching"});
 }
 events.sort((a,b)=>a.observedMs-b.observedMs||a.key.localeCompare(b.key));
 // Legacy pilot: one activation = one notification. Scheduled watchers claim each distinct trip independently.
 if(claimed.length)return {status:"already-claimed",events:[]};
 if(events.length>1&&!multiple)return {status:"ambiguous",events:[]};
 return {status:events.length?"candidate":"watching",events};
}
