/* Manual boarding: isolated pilot, no I/O, GPS, or inferred physical boarding. */
export const BOARDING_KEY="hh-smart-match-boarding-pilot-v1:";
const LEG_MODES=["bus","tram","hev","subway","rail","trolleybus"];
function validLeg(l){
 return !!(l&&LEG_MODES.includes(l.mode)&&typeof l.line==="string"&&(/^[0-9]{1,3}[A-Z]?$/.test(l.line)||(l.mode==="hev"&&/^H[0-9]{1,2}$/.test(l.line)))&&Number.isSafeInteger(l.ms));
}
// Only use a later segment of the SAME plan, never the next unrelated departure.
export function followingPlannedLeg(legs,current){
 if(!validLeg(current)||!Array.isArray(legs))return null;
 const matches=legs.filter(l=>validLeg(l)&&l.mode===current.mode&&l.line===current.line&&l.ms===current.ms);
 if(matches.length!==1)return null;
 const later=legs.filter(l=>validLeg(l)&&l.ms>current.ms&&l.ms-current.ms<14400000).sort((a,b)=>a.ms-b.ms);
 if(!later.length||(later.length>1&&later[0].ms===later[1].ms))return null;
 const {mode,line,ms}=later[0];return {mode,line,ms};
}
export function readPlannedConnection(record,now){
 const l=record?.following;
 if(!validLeg(l)||!Number.isSafeInteger(record.departMs)||l.ms<=record.departMs||l.ms-record.departMs>=14400000||l.ms<=now)return null;
 return {mode:l.mode,line:l.line,ms:l.ms};
}
export function readConfirmedLeg(record,profile,now){
 if(!record||(record.phase!==undefined&&record.phase!=="engaged")||!["m","z"].includes(profile)||record.profile!==profile||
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
 return {profile,mode:record.mode,line:record.line,time:record.time,departMs:record.departMs,confirmedAt:record.confirmedAt,
  routeId:record.routeId,routeTitle:record.routeTitle,exact:!!exact,
  busStopId:exact?record.busStopId:null,busScheduledMs:exact?record.busScheduledMs:null,
  tripId:ident?record.tripId:null,vehicleId:ident?record.vehicleId:null,following:readPlannedConnection(record,now)};
}
export function boardingGraceCandidate(now,entry,targetMs,next){
 if(entry?.dir!=="work"||!Number.isSafeInteger(targetMs)||now<targetMs||now>=targetMs+300000)return next;
 return {line:"260",mode:"bus",ms:targetMs};
}

// A transfer is a manually alighted leg, NOT a currently occupied vehicle.
// Preserve only a connection from the original plan; it is never live evidence.
export function readTransferLeg(record,profile,now){
 if(record?.phase!=="transfer"||!Number.isSafeInteger(record.alightedAt)||
  record.alightedAt<record.confirmedAt||record.alightedAt>now)return null;
 const previous=readConfirmedLeg({...record,phase:"engaged"},profile,now);
 if(!previous)return null;
 const next=readPlannedConnection(record,record.confirmedAt);
 if(!next||!["bus","tram","hev"].includes(next.mode))return null;
 return {phase:"transfer",profile,routeId:previous.routeId,routeTitle:previous.routeTitle,
  mode:next.mode,line:next.line,departMs:next.ms,
  time:new Intl.DateTimeFormat("hu-HU",{timeZone:"Europe/Budapest",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(next.ms)),
  alightedAt:record.alightedAt,stale:next.ms<=now};
}
