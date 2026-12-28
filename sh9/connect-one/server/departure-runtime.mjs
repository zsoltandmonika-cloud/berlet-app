// Fixed departure enrollment pilot; the user explicitly confirms the proposed clock.
// Server verifies event identity, time, session and device; does not assert a client
// timetable is an independently verified server route. Road auto-enrollment is separate.
import {randomUUID} from 'node:crypto';
import {createDepartureStore} from './departure-store.mjs';
import {createDepartureScheduler} from './departure-scheduler.mjs';
import {createDepartureBackgroundAdapters,createDepartureRoadEstimator} from './departure-background-adapters.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function validateDepartureAction(input){
 const x=input,keys=x?.action==='enroll'?['action','endpoint','eventId','eventStart','departureAt','confirmed',...(Object.hasOwn(x,'silent')?['silent']:[])]:['action','endpoint','eventId','eventStart'];
 if(!x||!['status','enroll','cancel'].includes(x.action)||Object.keys(x).sort().join(',')!==keys.sort().join(',')||typeof x.endpoint!=='string'||x.endpoint.length<60||x.endpoint.length>1800||typeof x.eventId!=='string'||!/^[A-Za-z0-9_+=-]{1,512}$/.test(x.eventId)||!Number.isSafeInteger(x.eventStart)||x.eventStart<=0||x.action==='enroll'&&(x.confirmed!==true||x.silent!==undefined&&typeof x.silent!=='boolean'||!Number.isSafeInteger(x.departureAt)||x.departureAt>x.eventStart-600000||x.departureAt<x.eventStart-310*60000))throw Error('invalid_departure_action');
 return x;
}
export function createDepartureRuntime({pool,repository,envelope,tokenClient,authorizeProfile,send,clock=Date.now,fetcher=globalThis.fetch,enabled=false,trafficEnabled=false,trafficKey,dailyProbeLimit=8}){
 const store=createDepartureStore({pool,clock,dailyProbeLimit}),adapters=createDepartureBackgroundAdapters({pool,repository,envelope,tokenClient,fetcher,clock});
 const scheduler=createDepartureScheduler({store,...adapters,estimateRoad:createDepartureRoadEstimator({apiKey:trafficKey,enabled:trafficEnabled,fetcher}),send,clock,enabled});
 return Object.freeze({...scheduler,
  async invalidateCalendarEvent({session,profile,provider,connectionId,eventId,ownerId,sessionId}){
   const a=await authorizeProfile(session,profile);
   if(a?.id!==ownerId||a?.sessionId!==sessionId)throw Error('unauthorized_profile');
   return store.invalidateCalendarEvent({ownerId,profile,provider,connectionId,eventId});
  },
  async action({session,profile,provider,connectionId,departureAction,signal}){
   if(!enabled)throw Error('departure_unavailable');
   const x=validateDepartureAction(departureAction);
   const a=await authorizeProfile(session,profile);
   if(!uuid.test(a?.id??'')||!uuid.test(a?.sessionId??'')||!uuid.test(connectionId??'')||signal?.aborted)throw Error('unauthorized_profile');
   const same=async()=>{const r=await authorizeProfile(session,profile);if(signal?.aborted||r?.id!==a.id||r?.sessionId!==a.sessionId)throw Error('unauthorized_profile')};
   const q=await pool.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,$4,NULL) AS id',[a.id,a.sessionId,profile,x.endpoint]);
   const deviceId=q.rows[0]?.id;
   if(!uuid.test(deviceId??''))return {registered:false,state:'none',dueAt:null};
   const binding={ownerId:a.id,sessionId:a.sessionId,profile,provider,connectionId,deviceId,eventId:x.eventId,eventStart:x.eventStart};
   await same();
   if(!await adapters.authorize(binding,{signal}))throw Error('unauthorized_profile');
   if(x.action==='enroll'){
    const now=clock();
    if(x.departureAt<now+120000||x.eventStart>now+36*3600000)throw Error('departure_time_outside_window');
    const event=await adapters.readEvent(binding,{signal});
    if(event.complete!==true||event.cancelled!==false||event.private===true||event.start!==x.eventStart||!event.location)throw Error('departure_event_changed');
    await same();if(!await adapters.authorize(binding,{signal}))throw Error('unauthorized_profile');
    await store.enrollVerified({...binding,planId:randomUUID(),location:event.location,travelMinutes:Math.max(1,Math.ceil((x.eventStart-x.departureAt)/60000)-10),createdAt:now,probes:0,revision:0,state:'pending',mode:'timetable',monitorTraffic:false,silent:x.silent===true,lastProbeAt:0,timetableDeparture:x.departureAt});
   }else if(x.action==='cancel'){
    await same();await store.cancelEvent(binding);
   }
   const current=await store.eventStatus(binding);await same();
   return {registered:true,state:current?.state??'none',dueAt:current?.dueAt??null};
  }
 });
}
