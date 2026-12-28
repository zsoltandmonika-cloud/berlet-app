import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runDepartureTick,departureDueAt,departureProbeDue,normalizeDeparturePlan,departureReceiptKey,departurePushPayload} from './departure-worker.mjs';
import {createDeparturePushDelivery,verifyDeparturePush} from './departure-push-delivery.mjs';
const now=Date.parse('2026-12-28T10:00:00Z');
const ids=['a','b','c','d','e'].map(x=>x.repeat(8)+'-'+x.repeat(4)+'-'+x.repeat(4)+'-'+x.repeat(4)+'-'+x.repeat(12));
const plan={ownerId:ids[0],sessionId:ids[1],connectionId:ids[2],deviceId:ids[3],planId:ids[4],profile:'m',provider:'gmail',eventId:'fixture',location:'Example street',eventStart:now+40*60000,travelMinutes:30,createdAt:now-60000,probes:0,revision:0,state:'pending',mode:'road',monitorTraffic:true,lastProbeAt:0,origin:{lat:47.5,lng:19.1},destination:{lat:47.6,lng:19.2}};
function fixture(p=plan,{minutes=30,source='Google Routes',authorized=true,eventPatch={},claimOk=true,budget=true,sendFails=false}={}){
 const calls=[];let current=p,consumed=false;
 const opts={plan:p,clock:()=>now,authorize:async()=>authorized,readEvent:async()=>{calls.push('read');return {complete:true,cancelled:false,id:p.eventId,start:p.eventStart,location:p.location,...eventPatch}},reserveProbe:async({plan,at})=>{calls.push('reserve');if(!budget)return null;return current={...plan,revision:plan.revision+1,probes:plan.probes+1,lastProbeAt:at}},estimateRoad:async()=>{calls.push('estimate');return {source,trafficAware:source==='Google Routes',travelMinutes:minutes}},saveEstimate:async({plan,travelMinutes})=>{calls.push('save');return current={...plan,travelMinutes,revision:plan.revision+1}},claim:async({receiptKey})=>{calls.push('claim');assert.equal(receiptKey,departureReceiptKey(p));if(consumed||!claimOk)return false;consumed=true;return true},finish:async({state})=>calls.push(state),send:async({payload})=>{calls.push('send');assert.deepEqual(Object.keys(payload).sort(),(p.silent?['eventId','expiresAt','kind','silent']:['eventId','expiresAt','kind']));assert.equal(payload.kind,'sho-connect-one-departure-v1');if(sendFails)throw Error('network');return {accepted:true}}};
 return {calls,opts,current:()=>current};
}
test('not due, no provider read; exact timetable departure retained',async()=>{
 const p={...plan,eventStart:now+180*60000},f=fixture(p);
 assert.equal((await runDepartureTick(f.opts)).status,'waiting');assert.deepEqual(f.calls,[]);
 const t=normalizeDeparturePlan({...plan,mode:'timetable',monitorTraffic:false,timetableDeparture:now-60000},now);
 assert.equal(departureDueAt(t),now-60000);assert.equal(departureProbeDue(t,now),false);
});
test('traffic probe reserved before network; longer trip recalculates departure',async()=>{
 const f=fixture({...plan,eventStart:now+45*60000},{minutes:35});
 assert.equal((await runDepartureTick(f.opts)).status,'provider-accepted');
 assert.ok(f.calls.indexOf('reserve')<f.calls.indexOf('estimate'));assert.ok(f.calls.indexOf('save')<f.calls.indexOf('claim'));assert.ok(f.calls.indexOf('claim')<f.calls.indexOf('send'));
 assert.equal(f.current().probes,1);
});
test('budget and OSRM fallback cannot masquerade as traffic correction',async()=>{
 const f=fixture({...plan,eventStart:now+45*60000},{budget:false});
 assert.equal((await runDepartureTick(f.opts)).status,'waiting');assert.ok(!f.calls.includes('estimate'));
 const g=fixture({...plan,eventStart:now+45*60000},{minutes:60,source:'OpenStreetMap / OSRM'});
 assert.equal((await runDepartureTick(g.opts)).status,'waiting');assert.ok(!g.calls.includes('save'));
 assert.equal(departureProbeDue({...plan,probes:4},now),false);
 assert.equal(departureProbeDue({...plan,lastProbeAt:now-60000},now),false);
});
test('changed or unavailable event, revoked permission, duplicate receipt, unknown send',async()=>{
 for(const patch of [{cancelled:true},{location:'Changed'},{start:now+1000},{private:true}]){
  const f=fixture(plan,{eventPatch:patch});assert.equal((await runDepartureTick(f.opts)).status,'changed');assert.ok(f.calls.includes('cancelled'));assert.ok(!f.calls.includes('send'));
 }
 const partial=fixture(plan,{eventPatch:{complete:false}});assert.equal((await runDepartureTick(partial.opts)).status,'unavailable');assert.ok(!partial.calls.includes('send'));
 const denied=fixture(plan,{authorized:false});assert.equal((await runDepartureTick(denied.opts)).status,'blocked');assert.deepEqual(denied.calls,[]);
 const race=fixture(plan,{claimOk:false});assert.equal((await runDepartureTick(race.opts)).status,'concurrent');assert.ok(!race.calls.includes('send'));
 const bad=fixture(plan,{sendFails:true});assert.equal((await runDepartureTick(bad.opts)).status,'delivery-unknown');assert.equal(bad.calls.filter(x=>x==='send').length,1);
});
test('dedicated signed push contract excludes event data and rejects tampering or expiry',async()=>{
 const secret='a'.repeat(64),payload=departurePushPayload(now,ids[4]);let n=0;
 const send=createDeparturePushDelivery({supabaseUrl:'https://fixture.supabase.co',secret,clock:()=>now,fetcher:async(url,o)=>{
  n++;assert.equal(url,'https://fixture.supabase.co/functions/v1/sho-connect-one-departure-push-v1');assert.equal(o.redirect,'error');
  const sig=o.headers['x-sho-departure-signature'];assert.ok(verifyDeparturePush(o.body,sig,secret,now));assert.equal(verifyDeparturePush(o.body+' ',sig,secret,now),null);assert.equal(verifyDeparturePush(o.body,sig,secret,now+60001),null);
  assert.ok(!o.body.includes(plan.location));assert.ok(!o.body.includes(plan.eventId));return new Response(JSON.stringify({accepted:true}));
 }});
 assert.deepEqual(await send({binding:plan,payload}),{accepted:true});
 await assert.rejects(send({binding:plan,payload:{...payload,title:'private'}}),/invalid_departure_push/);assert.equal(n,1);
});

import {createDepartureScheduler} from './departure-scheduler.mjs';
test('scheduler is off by default, only a deliberate activation can process plans',async()=>{
 const f=fixture();
 let reads=0;
 const store={listPending:async()=>{reads++;return [plan]},reserveProbe:f.opts.reserveProbe,saveEstimate:f.opts.saveEstimate,claim:f.opts.claim,finish:f.opts.finish,touch:async()=>{},prune:async()=>{}};
 const opts={store,authorize:f.opts.authorize,readEvent:f.opts.readEvent,estimateRoad:f.opts.estimateRoad,send:f.opts.send,clock:()=>now};
 const disabled=createDepartureScheduler(opts);
 assert.equal(disabled.start(),false);assert.deepEqual(await disabled.tick(),{processed:0,failed:0});assert.equal(reads,0);
 const enabled=createDepartureScheduler({...opts,enabled:true});
 assert.deepEqual(await enabled.tick(),{processed:1,failed:0});assert.equal(reads,1);
 await enabled.stop();assert.deepEqual(await enabled.tick(),{processed:0,failed:0});
});

import {dispatchVerifiedDeparturePush} from './departure-push-edge-candidate/contract.mjs';
import {createHmac} from 'node:crypto';
test('edge receiver authenticates session twice, revalidates device and projects exact profile only',async()=>{
 const secret='a'.repeat(64),payload=departurePushPayload(now,ids[4]);
 const request={ownerId:plan.ownerId,sessionId:plan.sessionId,profile:'m',deviceId:plan.deviceId,issuedAt:now,payload};
 const raw=JSON.stringify(request),signature=createHmac('sha256',Buffer.from(secret,'hex')).update(raw).digest('hex');
 const device={id:plan.deviceId,user_id:plan.ownerId,profile_key:'monika',enabled:true,last_test_at:'fixture',endpoint:'https://fcm.googleapis.com/fcm/send/'+ 'a'.repeat(80),p256dh:'fixture-key',auth_secret:'fixture-auth'};
 let checks=0,claims=0,sends=0;
 const opts={raw,signature,secret,clock:()=>now,authorizeSessionDevice:async()=>{checks++;return true},findDevice:async()=>device,claim:async()=>++claims===1,deliver:async(d,p)=>{sends++;assert.deepEqual(p,{...payload,profile:'m'});return true}};
 assert.deepEqual(await dispatchVerifiedDeparturePush(opts),{status:200,accepted:true});assert.equal(checks,2);assert.equal(sends,1);
 assert.equal((await dispatchVerifiedDeparturePush(opts)).status,409);assert.equal(sends,1);
 assert.equal((await dispatchVerifiedDeparturePush({...opts,raw:raw+' '})).status,401);
 assert.equal((await dispatchVerifiedDeparturePush({...opts,authorizeSessionDevice:async()=>false})).status,403);
 assert.equal((await dispatchVerifiedDeparturePush({...opts,findDevice:async()=>({...device,profile_key:'zsolt'})})).status,403);
 assert.equal((await dispatchVerifiedDeparturePush({...opts,findDevice:async()=>({...device,endpoint:'https://evil.invalid/'+ 'a'.repeat(80)})})).status,403);
 let count=0;assert.equal((await dispatchVerifiedDeparturePush({...opts,claim:async()=>true,authorizeSessionDevice:async()=>++count===1})).status,403);
 let finds=0;assert.equal((await dispatchVerifiedDeparturePush({...opts,claim:async()=>true,findDevice:async()=>++finds===1?device:{...device,p256dh:'rotated'}})).status,403);
 assert.equal(sends,1);
});

import {createDepartureEventReader,projectDepartureEvent,createDepartureRoadEstimator} from './departure-background-adapters.mjs';
import {accountKey} from '../account-model.mjs';
test('background reads exact event only, private and revoked records never disclose content',async()=>{
 const row={id:plan.eventId,status:'confirmed',start:{dateTime:new Date(plan.eventStart).toISOString()},location:plan.location};
 let calls=0;
 const options={clock:()=>now,authorizeGrant:async()=>({accountKey:accountKey(plan.profile,plan.provider,plan.connectionId),accessToken:'fixture',expiresAt:now+120000}),fetcher:async(url,o)=>{
  calls++;assert.equal(new URL(url).pathname,'/calendar/v3/calendars/primary/events/fixture');assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.headers.Authorization,'Bearer fixture');return new Response(JSON.stringify(row));
 }};
 assert.deepEqual(await createDepartureEventReader(options)(plan),{complete:true,id:plan.eventId,cancelled:false,private:false,start:plan.eventStart,location:plan.location});
 assert.equal((await createDepartureEventReader({...options,authorizeGrant:async()=>null})(plan)).complete,false);
 assert.equal((await createDepartureEventReader(options)({...plan,eventId:'../foreign'})).complete,false);assert.equal(calls,1);
 assert.deepEqual(projectDepartureEvent('gmail',{...row,visibility:'private'},plan.eventId),{complete:true,id:plan.eventId,cancelled:false,private:true});
 assert.equal(projectDepartureEvent('gmail',{...row,id:'different'},plan.eventId).complete,false);
 assert.equal((await createDepartureEventReader({...options,fetcher:async()=>new Response(null,{status:404})})(plan)).cancelled,true);
 assert.equal((await createDepartureEventReader({...options,fetcher:async()=>new Response(null,{status:429})})(plan)).complete,false);
});
test('road adapter is default off; current traffic only, no fallback or credentials in body',async()=>{
 const opts={apiKey:'fixture-key-'.repeat(3),fetcher:async(url,o)=>{
  assert.equal(url,'https://routes.googleapis.com/directions/v2:computeRoutes');assert.equal(o.headers['X-Goog-FieldMask'],'routes.duration');assert.equal(o.redirect,'error');
  const body=JSON.parse(o.body);assert.equal(body.routingPreference,'TRAFFIC_AWARE');assert.equal(body.travelMode,'DRIVE');assert.equal(body.origin.location.latLng.latitude,47.5);
  return new Response(JSON.stringify({routes:[{duration:'1601s'}]}));
 }};
 const points={origin:plan.origin,destination:plan.destination};
 await assert.rejects(createDepartureRoadEstimator(opts)(points),/departure_traffic_disabled/);
 assert.deepEqual(await createDepartureRoadEstimator({...opts,enabled:true})(points),{source:'Google Routes',trafficAware:true,travelMinutes:27});
 await assert.rejects(createDepartureRoadEstimator({...opts,enabled:true,fetcher:async()=>new Response(null,{status:503})})(points),/departure_traffic_unavailable/);
});

import {validateDepartureAction} from './departure-runtime.mjs';
test('enrollment is an explicit fixed-time user action with no caller-supplied profile or content',()=>{
 const x={action:'enroll',endpoint:'https://fcm.googleapis.com/fcm/send/'+ 'a'.repeat(80),eventId:'fixture',eventStart:plan.eventStart,departureAt:now,confirmed:true};
 assert.deepEqual(validateDepartureAction(x),x);
 for(const patch of [{confirmed:false},{profile:'z'},{location:'private'},{departureAt:plan.eventStart},{eventId:'../foreign'}])assert.throws(()=>validateDepartureAction({...x,...patch}),/invalid_departure_action/);
 const status={action:'status',endpoint:x.endpoint,eventId:x.eventId,eventStart:x.eventStart};assert.deepEqual(validateDepartureAction(status),status);
 assert.throws(()=>validateDepartureAction({...status,departureAt:now}),/invalid_departure_action/);
});

test('Sound OFF travels from stored plan to generic push without private metadata',async()=>{const f=fixture({...plan,silent:true});assert.equal(normalizeDeparturePlan({...plan,silent:true},now).silent,true);assert.equal(normalizeDeparturePlan({...plan,silent:'true'},now),null);assert.equal(departurePushPayload(now,ids[0],true).silent,true);assert.equal((await runDepartureTick(f.opts)).status,'provider-accepted');});
