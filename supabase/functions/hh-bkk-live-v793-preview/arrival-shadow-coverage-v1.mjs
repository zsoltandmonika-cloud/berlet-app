// Aggregate diagnostics only. No raw identifiers, I/O, claims or sends.
// A candidate count is NOT verified arrival evidence; exact service trip resolution still required.
export function arrivalCoverage(feed,nowMs){
 const has=(v,k)=>v!=null&&Object.prototype.hasOwnProperty.call(v,k);
 const intSeconds=v=>{if(v==null)return NaN;try{const n=Number(v.toString());return Number.isSafeInteger(n)&&n>=0?n:NaN}catch{return NaN}};
 const headerMs=intSeconds(feed?.header?.timestamp)*1000;
 const age=nowMs-headerMs;
 if(!Number.isFinite(age)||age<0||age>90000||!Array.isArray(feed?.entity)||feed.entity.length>5000)return {status:"feed-unavailable"};
 const rows=feed.entity.map(e=>e?.vehicle).filter(v=>v?.trip?.routeId==="2600");
 const count=fn=>rows.filter(fn).length;
 const physical=v=>typeof v.vehicle?.id==="string"&&v.vehicle.id.length>0;
 const trip=v=>typeof v.trip?.tripId==="string"&&v.trip.tripId.length>0;
 const date=v=>has(v.trip,"startDate")&&typeof v.trip.startDate==="string"&&/^\d{8}$/.test(v.trip.startDate);
 const dir=v=>has(v.trip,"directionId")&&[0,1].includes(v.trip.directionId);
 const stop=v=>has(v,"stopId")&&typeof v.stopId==="string"&&v.stopId.length>0;
 const seq=v=>has(v,"currentStopSequence")&&Number.isSafeInteger(v.currentStopSequence)&&v.currentStopSequence>=0;
 const status=v=>has(v,"currentStatus")&&[0,1,2].includes(v.currentStatus);
 const fresh=v=>{const a=nowMs-intSeconds(v.timestamp)*1000;return has(v,"timestamp")&&a>=0&&a<=30000};
 const gps=v=>Number.isFinite(v.position?.latitude)&&Number.isFinite(v.position?.longitude)&&Math.abs(v.position.latitude)<=90&&Math.abs(v.position.longitude)<=180;
 const complete=v=>physical(v)&&trip(v)&&date(v)&&dir(v)&&stop(v)&&seq(v)&&status(v)&&fresh(v)&&age<=30000;
 const norm=v=>stop(v)?v.stopId.replace(/^BKK_/,""):"";
 return {status:"sampled",headerAgeMs:age,rows:rows.length,physicalId:count(physical),tripId:count(trip),serviceDate:count(date),direction:count(dir),stopId:count(stop),sequence:count(seq),statusField:count(status),fresh30:count(fresh),gps:count(gps),complete:count(complete),bobitaToward:count(v=>norm(v)==="F00630"),bobitaReverse:count(v=>norm(v)==="F00631"),bobitaCandidate:count(v=>complete(v)&&v.trip.directionId===1&&norm(v)==="F00630"&&[0,1].includes(v.currentStatus))};
}
