// Isolated GTFS-RT adapter PoC. No I/O. Feed must originate from the trusted BKK server.
// A real static GTFS resolver is REQUIRED; the fixture resolver is not production code.
export function normalizeArrivalBatch(feed,resolve,now){
 const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
 const safeId=x=>typeof x==="string"&&x.length>0&&x.length<=160;
 const ms=x=>{if(x==null)return NaN;const n=Number(typeof x==="object"?x.toString():x);return Number.isSafeInteger(n)&&Number.isSafeInteger(n*1000)?n*1000:NaN};
 const fresh=t=>Number.isSafeInteger(t)&&t<=now&&now-t<=30000;
 const generatedMs=own(feed?.header,"timestamp")?ms(feed.header.timestamp):NaN;
 if(!fresh(generatedMs)||!Array.isArray(feed?.entity)||feed.entity.length>5000||typeof resolve!=="function")return null;
 const observations=[];
 for(const entity of feed.entity){
  const v=entity?.vehicle,t=v?.trip;
  if(!v||!t||!safeId(v.vehicle?.id)||!safeId(t.tripId)||!safeId(t.routeId)||
   !own(v,"timestamp")||!own(v,"currentStopSequence")||!own(v,"currentStatus"))continue;
  const observedMs=ms(v.timestamp),seq=v.currentStopSequence;
  if(!fresh(observedMs)||!Number.isSafeInteger(seq)||seq<0||![0,1,2].includes(v.currentStatus))continue;
  // Resolver is server-only and must uniquely resolve against verified, service-date-specific GTFS.
  // Never infer direction from bearing, nor treat missing start_date as today's date.
  const resolved=resolve({tripId:t.tripId,rawRouteId:t.routeId,
   startDate:own(t,"startDate")?t.startDate:null,startTime:own(t,"startTime")?t.startTime:null,
   directionId:own(t,"directionId")?t.directionId:null,stopSequence:seq,
   rawStopId:own(v,"stopId")?v.stopId:null,observedMs});
  if(!resolved||!safeId(resolved.tripInstanceId)||!safeId(resolved.routeKey)||!safeId(resolved.stopId)||![0,1].includes(resolved.directionId))continue;
  if(own(t,"directionId")&&t.directionId!==resolved.directionId)continue;
  if(own(v,"stopId")&&typeof v.stopId==="string"&&v.stopId.replace(/^BKK_/,"")!==resolved.stopId)continue;
  observations.push({tripInstanceId:resolved.tripInstanceId,routeKey:resolved.routeKey,
   directionId:resolved.directionId,stopId:resolved.stopId,stopSequence:seq,vehicleId:v.vehicle.id,
   observedMs,status:["INCOMING_AT","STOPPED_AT","IN_TRANSIT_TO"][v.currentStatus],
   ...(safeId(resolved.nextStopId)?{nextStopId:resolved.nextStopId}:{})});
 }
 return {schemaVersion:1,source:"BKK Zrt., CC BY 4.0",feedType:"GTFS-RT VehiclePositions",generatedMs,observations};
}
