// Smart Arrival Alert v1: isolated pure candidate evaluator. No network, UI or sends.
// Trusted adapter must resolve exact stop, direction and service-date trip instance.
// claimed contains keys for THIS activation only. Persistent atomic claim is mandatory.
export function selectArrival(rule,batch,now,claimed=[],multiple=false,previous=null){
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
 // Previous observation is only evidence when the same unique vehicle/trip was
 // approaching the target and is now at or heading to its verified next stop.
 // A passage is not proof of doors opening. Never infer from timetable alone.
 const priorByTrip=new Map(),priorVehicleTrips=new Map(),priorConflicts=new Set();
 if(multiple&&rule.routeKey==="bus:260"&&rule.trigger==="arrival"&&Number.isSafeInteger(previous?.generatedMs)&&
 previous.generatedMs<batch.generatedMs&&age(previous.generatedMs,60000)&&Array.isArray(previous.observations)){
  for(const p of previous.observations){
   if(!p||!id(p.tripInstanceId)||!id(p.vehicleId)||!age(p.observedMs,60000))continue;
   const old=priorVehicleTrips.get(p.vehicleId);
   if(old&&old!==p.tripInstanceId){priorConflicts.add(old);priorConflicts.add(p.tripInstanceId)}
   priorVehicleTrips.set(p.vehicleId,p.tripInstanceId);
   const list=priorByTrip.get(p.tripInstanceId)||[];list.push(p);priorByTrip.set(p.tripInstanceId,list);
  }
 }
 const events=[],seen=new Set(claimed);
 for(const [trip,rows] of candidates){
  // Multiple records for one trip are ambiguous, including conflicting vehicle assignments.
  if(conflicts.has(trip)||rows.length!==1)continue;
  const v=rows[0];
  if(v.routeKey!==rule.routeKey||v.directionId!==rule.directionId||
    !Number.isSafeInteger(v.stopSequence)||v.stopSequence<0||v.observedMs<rule.armedAt||
    v.observedMs>=rule.expiresAt||(rule.tripInstanceId&&trip!==rule.tripInstanceId))continue;
  const direct=v.stopId===rule.stopId&&(v.status==="STOPPED_AT"||(rule.trigger==="approach"&&v.status==="INCOMING_AT"));
  const priorRows=priorByTrip.get(trip),p=priorRows?.[0];
  const passage=!direct&&p&&priorRows.length===1&&!priorConflicts.has(trip)&&
    p.vehicleId===v.vehicleId&&p.routeKey===v.routeKey&&p.directionId===v.directionId&&p.stopId===rule.stopId&&
    ["INCOMING_AT","IN_TRANSIT_TO"].includes(p.status)&&["INCOMING_AT","IN_TRANSIT_TO","STOPPED_AT"].includes(v.status)&&
    id(p.nextStopId)&&p.nextStopId===v.stopId&&v.stopId!==p.stopId&&
    Number.isSafeInteger(p.stopSequence)&&p.stopSequence>=0&&v.stopSequence>p.stopSequence&&
    p.observedMs>=rule.armedAt&&v.observedMs>p.observedMs&&v.observedMs-p.observedMs<=60000;
  if(!direct&&!passage)continue;
  const seq=passage?p.stopSequence:v.stopSequence;
  // Stable across direct and passage observations; durable per-trip claim deduplicates.
  const key=JSON.stringify([rule.id,rule.armedAt,trip,rule.stopId,seq]);
  if(seen.has(key))continue;
  events.push({key,ruleId:rule.id,tripInstanceId:trip,vehicleId:v.vehicleId,
    stopId:rule.stopId,stopSequence:seq,observedMs:v.observedMs,
    type:passage||v.status==="STOPPED_AT"?"arrived":"approaching",...(passage?{evidence:"next-stop-transition"}:{})});
 }
 events.sort((a,b)=>a.observedMs-b.observedMs||a.key.localeCompare(b.key));
 // Legacy pilot: one activation = one notification. Scheduled watchers claim each distinct trip independently.
 if(claimed.length)return {status:"already-claimed",events:[]};
 if(events.length>1&&!multiple)return {status:"ambiguous",events:[]};
 return {status:events.length?"candidate":"watching",events};
}
