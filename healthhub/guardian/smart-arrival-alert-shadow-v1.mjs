// Smart Arrival pilot: read-only aggregate evidence from a trusted decoded BKK feed.
// Call from the existing BKK fetch path in a gated shadow integration, not a second poller.
// Never sends notifications, writes to storage, exposes IDs or considers scheduled data arrival evidence.
import {normalizeArrivalBatch} from './smart-arrival-alert-gtfs-v1.mjs';
import {selectArrival} from './smart-arrival-alert-core-v1.mjs';

export function auditPilotBatch(feed,resolve,now){
 const own=(x,k)=>x!=null&&Object.prototype.hasOwnProperty.call(x,k);
 const data=Array.isArray(feed?.entity)?feed.entity:[];
 const rows=data.filter(e=>e?.vehicle?.trip?.routeId==='2600').map(e=>e.vehicle);
 const coverage={vehicles:rows.length,physicalId:0,tripId:0,serviceDate:0,direction:0,stopId:0,sequence:0,status:0,timestamp:0,resolved:0,bobitaToward:0,bobitaReverse:0};
 for(const v of rows){
  if(typeof v.vehicle?.id==='string'&&v.vehicle.id)coverage.physicalId++;
  if(typeof v.trip?.tripId==='string'&&v.trip.tripId)coverage.tripId++;
  if(own(v.trip,'startDate')&&/^\d{8}$/.test(v.trip.startDate||''))coverage.serviceDate++;
  if(own(v.trip,'directionId')&&[0,1].includes(v.trip.directionId))coverage.direction++;
  if(own(v,'stopId')&&typeof v.stopId==='string'&&v.stopId)coverage.stopId++;
  if(own(v,'currentStopSequence')&&Number.isSafeInteger(v.currentStopSequence)&&v.currentStopSequence>=0)coverage.sequence++;
  if(own(v,'currentStatus')&&[0,1,2].includes(v.currentStatus))coverage.status++;
  if(own(v,'timestamp'))coverage.timestamp++;
 }
 const batch=normalizeArrivalBatch(feed,resolve,now);
 if(!batch)return {status:'data-unavailable',coverage,candidate:false};
 coverage.resolved=batch.observations.filter(v=>v.routeKey==='bus:260').length;
 coverage.bobitaToward=batch.observations.filter(v=>v.routeKey==='bus:260'&&v.stopId==='F00630'&&v.directionId===1).length;
 coverage.bobitaReverse=batch.observations.filter(v=>v.routeKey==='bus:260'&&v.stopId==='F00631'&&v.directionId===0).length;
 // Shadow-only evaluation: no persistent activation and no external side effects.
 const result=selectArrival({id:'shadow',enabled:true,routeKey:'bus:260',stopId:'F00630',directionId:1,trigger:'approach',armedAt:now-30000,expiresAt:now+1},batch,now);
 return {status:result.status,coverage,candidate:result.events.length===1};
}
