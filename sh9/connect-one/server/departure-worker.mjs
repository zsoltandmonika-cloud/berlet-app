// Server-only Smart Departure worker candidate. No timers, live adapters or credentials.
// All external operations are injected. Never persist browser JWTs or use mail-push payloads.
import {createHash,randomUUID} from 'node:crypto';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const finiteInt=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const safeText=(s,max)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);
const point=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=46&&p.lat<=49&&p.lng>=17&&p.lng<=21?{lat:p.lat,lng:p.lng}:null;
export const departurePolicy=Object.freeze({bufferMinutes:10,maxProbes:4,minProbeGapMs:15*60000,monitorWindowMs:90*60000,maxPlanAgeMs:36*3600000,lateGraceMs:5*60000});
export function normalizeDeparturePlan(raw,now=Date.now()){
 if(!raw||!['ownerId','sessionId','connectionId','deviceId','planId'].every(k=>uuid.test(raw[k]??''))||!['z','m'].includes(raw.profile)||!['gmail','outlook','m365'].includes(raw.provider)||!safeText(raw.eventId,512)||!safeText(raw.location,240)||!['road','timetable'].includes(raw.mode)||!finiteInt(raw.eventStart,now-departurePolicy.lateGraceMs,now+departurePolicy.maxPlanAgeMs)||!finiteInt(raw.travelMinutes,1,300)||!finiteInt(raw.createdAt,now-departurePolicy.maxPlanAgeMs,now+5000)||!finiteInt(raw.probes,0,departurePolicy.maxProbes)||!finiteInt(raw.revision,0,2147483647)||!['pending','claimed','cancelled','expired'].includes(raw.state)||raw.silent!==undefined&&typeof raw.silent!=='boolean'||typeof raw.monitorTraffic!=='boolean'||raw.mode==='timetable'&&raw.monitorTraffic||!finiteInt(raw.lastProbeAt,0,now+5000))return null;
 const origin=raw.mode==='road'?point(raw.origin):null,destination=raw.mode==='road'?point(raw.destination):null;
 const timetableDeparture=raw.mode==='timetable'?raw.timetableDeparture:null;
 if(raw.mode==='timetable'&&!finiteInt(timetableDeparture,raw.eventStart-310*60000,raw.eventStart-10*60000))return null;
 if(raw.mode==='road'&&(!origin||!destination||origin.lat===destination.lat&&origin.lng===destination.lng))return null;
 return {ownerId:raw.ownerId,sessionId:raw.sessionId,connectionId:raw.connectionId,deviceId:raw.deviceId,planId:raw.planId,profile:raw.profile,provider:raw.provider,eventId:raw.eventId,location:raw.location,eventStart:raw.eventStart,travelMinutes:raw.travelMinutes,createdAt:raw.createdAt,probes:raw.probes,revision:raw.revision,state:raw.state,mode:raw.mode,monitorTraffic:raw.monitorTraffic,silent:raw.silent===true,lastProbeAt:raw.lastProbeAt,origin,destination,timetableDeparture};
}
export function departureDueAt(plan){return plan.mode==='timetable'?plan.timetableDeparture:plan.eventStart-(plan.travelMinutes+departurePolicy.bufferMinutes)*60000}
export function departureProbeDue(plan,now){
 return plan.mode==='road'&&plan.monitorTraffic&&plan.probes<departurePolicy.maxProbes&&now>=Math.min(plan.eventStart-departurePolicy.monitorWindowMs,departureDueAt(plan)-15*60000)&&now<plan.eventStart&&(!plan.lastProbeAt||now-plan.lastProbeAt>=departurePolicy.minProbeGapMs);
}
export function eventStillMatches(plan,event){
 return event?.complete===true&&event.cancelled===false&&event.private!==true&&event.id===plan.eventId&&event.start===plan.eventStart&&event.location===plan.location;
}
const sameBinding=(a,b)=>['planId','ownerId','sessionId','profile','provider','connectionId','deviceId','eventId','eventStart','location','mode','createdAt','monitorTraffic','silent','timetableDeparture'].every(k=>a[k]===b[k])&&JSON.stringify(a.origin)===JSON.stringify(b.origin)&&JSON.stringify(a.destination)===JSON.stringify(b.destination)&&b.state==='pending';
export function departureReceiptKey(plan){
 return createHash('sha256').update(JSON.stringify([plan.ownerId,plan.profile,plan.provider,plan.connectionId,plan.deviceId,plan.eventId,plan.eventStart])).digest('hex');
}
export function departurePushPayload(now,eventId=randomUUID(),silent=false){
 if(!Number.isSafeInteger(now)||!uuid.test(eventId))throw Error('invalid_departure_payload');
 // Generic lock-screen notification. No event name, address, GPS, or provider token.
 return {kind:'sho-connect-one-departure-v1',eventId,expiresAt:now+60000,...(silent===true?{silent:true}:{})};
}
export async function runDepartureTick({plan:input,authorize,readEvent,reserveProbe,estimateRoad,saveEstimate,claim,finish,send,clock=Date.now,signal}){
 let plan=normalizeDeparturePlan(input,clock());
 if(!plan||plan.state!=='pending')return {status:'inactive'};
 if(![authorize,readEvent,reserveProbe,estimateRoad,saveEstimate,claim,finish,send,clock].every(x=>typeof x==='function'))throw Error('invalid_departure_worker');
 const permitted=async()=>!signal?.aborted&&await authorize(plan,{signal})===true;
 if(!await permitted())return {status:'blocked'};
 // Do not repeatedly query calendar providers for distant plans.
 if(!departureProbeDue(plan,clock())&&clock()<departureDueAt(plan))return {status:'waiting',dueAt:departureDueAt(plan)};
 async function checkEvent(){
  if(!await permitted())return 'blocked';
  let event;try{event=await readEvent(plan,{signal})}catch{return 'unavailable'}
  if(event?.complete!==true)return 'unavailable';
  return eventStillMatches(plan,event)?'valid':'changed';
 }
 let status=await checkEvent();
 if(status!=='valid'){
  if(status==='changed')await finish({plan,state:'cancelled',signal});
  return {status};
 }
 if(departureProbeDue(plan,clock())){
  // Must atomically reserve a per-plan probe and enforce a global budget BEFORE network I/O.
  // Reservation consumes budget even when provider fails. No retries for ambiguous responses.
  const prior=plan;
  const reservation=await reserveProbe({plan,at:clock(),signal});
  const reserved=normalizeDeparturePlan(reservation,clock());
  if(reservation&&(!reserved||!sameBinding(prior,reserved)||reserved.revision!==prior.revision+1||reserved.probes!==prior.probes+1||reserved.travelMinutes!==prior.travelMinutes||reserved.lastProbeAt<=prior.lastProbeAt))throw Error('invalid_probe_reservation');
  if(reserved){
   plan=reserved;
   if(!await permitted())return {status:'blocked'};
   let estimate=null;try{estimate=await estimateRoad({origin:plan.origin,destination:plan.destination,signal})}catch{}
   if(estimate?.source==='Google Routes'&&estimate.trafficAware===true&&finiteInt(estimate.travelMinutes,1,300)){
    if(!await permitted())return {status:'blocked'};
    const updated=normalizeDeparturePlan(await saveEstimate({plan,travelMinutes:estimate.travelMinutes,signal}),clock());
    if(!updated||!sameBinding(plan,updated)||updated.revision!==plan.revision+1||updated.travelMinutes!==estimate.travelMinutes||updated.probes!==plan.probes||updated.lastProbeAt!==plan.lastProbeAt)return {status:'concurrent'};
    plan=updated;
   }
  }
 }
 const instant=clock(),due=departureDueAt(plan);
 if(instant<due)return {status:'waiting',dueAt:due};
 if(instant>due+departurePolicy.lateGraceMs||instant>=plan.eventStart){
  await finish({plan,state:'expired',signal});return {status:'expired'};
 }
 status=await checkEvent();
 if(status!=='valid'){if(status==='changed')await finish({plan,state:'cancelled',signal});return {status}}
 // Atomic CAS and unique receipt across workers/restarts; consume before attempting delivery.
 const claimed=await claim({plan,receiptKey:departureReceiptKey(plan),signal});
 if(claimed!==true)return {status:'concurrent'};
 if(!await permitted())return {status:'suppressed'};
 status=await checkEvent();
 if(status!=='valid'||clock()>=plan.eventStart||clock()>due+departurePolicy.lateGraceMs||signal?.aborted)return {status:'suppressed'};
 try{
  const result=await send({binding:plan,payload:departurePushPayload(clock(),undefined,plan.silent),signal});
  return {status:result?.accepted===true?'provider-accepted':'delivery-unknown'};
 }catch{return {status:'delivery-unknown'}}
}
