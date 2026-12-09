/* Manual boarding: isolated pilot, no I/O, GPS, or inferred physical boarding. */
export function followingLeg(legs,current,now){
 if(!current||!Number.isSafeInteger(current.ms)||!Array.isArray(legs))return null;
 return legs.filter(l=>l&&["bus","tram","hev","subway","rail","trolleybus"].includes(l.mode)&&typeof l.line==="string"&&(/^[0-9]{1,3}[A-Z]?$/.test(l.line)||(l.mode==="hev"&&/^H[0-9]{1,2}$/.test(l.line)))&&Number.isSafeInteger(l.ms)&&l.ms>current.ms&&l.ms>=now&&l.ms-current.ms<14400000).sort((a,b)=>a.ms-b.ms)[0]||null;
}
export function confirmedFollowing(record,now){
 const x=record?.following;
 if(!x||!Number.isSafeInteger(record.departMs)||!Number.isSafeInteger(now)||!["bus","tram","hev","subway","rail","trolleybus"].includes(x.mode)||typeof x.line!=="string"||!(/^[0-9]{1,3}[A-Z]?$/.test(x.line)||(x.mode==="hev"&&/^H[0-9]{1,2}$/.test(x.line)))||!Number.isSafeInteger(x.ms)||x.ms<=record.departMs||x.ms<now||x.ms-record.departMs>=14400000)return null;
 return {mode:x.mode,line:x.line,ms:x.ms};
}
export const BOARDING_KEY="hh-smart-match-boarding-pilot-v1:";
export function readConfirmedLeg(record,profile,now){
 if(!record||!["m","z"].includes(profile)||record.profile!==profile||
  !["bus","tram","hev"].includes(record.mode)||
  typeof record.line!=="string"||!(/^[0-9]{1,3}[A-Z]?$/.test(record.line)||(record.mode==="hev"&&/^H[0-9]{1,2}$/.test(record.line)))||
  !Number.isSafeInteger(record.confirmedAt)||record.confirmedAt>now||now-record.confirmedAt>=14400000||
  !Number.isSafeInteger(record.departMs)||Math.abs(record.departMs-record.confirmedAt)>=14400000||
  typeof record.routeId!=="string"||!/^[\w-]{1,90}$/.test(record.routeId)||
  typeof record.routeTitle!=="string"||record.routeTitle.length>120||
  typeof record.time!=="string"||!/^(?:[01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(record.time))return null;
 const exact=record.mode==="bus"&&record.line==="260"&&
  typeof record.busStopId==="string"&&/^[\w:-]{1,80}$/.test(record.busStopId)&&
  Number.isSafeInteger(record.busScheduledMs)&&Math.abs(record.departMs-record.busScheduledMs)<=7230000;
 const ident=exact&&typeof record.tripId==="string"&&record.tripId.length>0&&record.tripId.length<=160&&
  typeof record.vehicleId==="string"&&record.vehicleId.length>0&&record.vehicleId.length<=160;
 return {profile,mode:record.mode,line:record.line,floor:record.mode==="tram"&&["low","high"].includes(record.floor)?record.floor:null,time:record.time,departMs:record.departMs,confirmedAt:record.confirmedAt,
  routeId:record.routeId,routeTitle:record.routeTitle,exact:!!exact,
  busStopId:exact?record.busStopId:null,busScheduledMs:exact?record.busScheduledMs:null,
  tripId:ident?record.tripId:null,vehicleId:ident?record.vehicleId:null,following:confirmedFollowing(record,now)};
}
export function boardingGraceCandidate(now,entry,targetMs,next){
 if(entry?.dir!=="work"||!Number.isSafeInteger(targetMs)||now<targetMs||now>=targetMs+300000)return next;
 return {line:"260",mode:"bus",ms:targetMs};
}

export function selectKolosyBoarding(now,matched,feeders){
 // All feeders come from compute()'s forward Kolosy -> transfer-stop trip scan.
 const valid=f=>f&&["17","19","41"].includes(f.line)&&f.mode==="tram"&&Number.isSafeInteger(f.ms)&&f.ms>=now;
 if(valid(matched))return {...matched,matched:true};
 const best=(feeders||[]).filter(f=>f&&f.mode==="tram").map(f=>({line:f.line,mode:f.mode,ms:f.departMs,floor:f.floor})).filter(valid).sort((a,b)=>a.ms-b.ms||Number(a.line==="41")-Number(b.line==="41"))[0];
 return best?{...best,matched:false}:null;
}
