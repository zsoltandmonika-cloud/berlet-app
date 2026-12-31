import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runMailNotificationTick} from './mail-notification-worker.mjs';
import {notificationPreference} from '../notification-policy.mjs';
import {createBudyEventStore} from './budy-event-store.mjs';
import {createConnectOneHttp} from './http-handler.mjs';
const b={ownerId:'11111111-1111-4111-8111-111111111111',sessionId:'22222222-2222-4222-8222-222222222222',connectionId:'33333333-3333-4333-8333-333333333333',deviceId:'44444444-4444-4444-8444-444444444444',profile:'m',provider:'gmail'};
const eventId='55555555-5555-4555-8555-555555555555';
const now=Date.parse('2026-12-27T09:00:00Z');
const preference=notificationPreference({enabled:true});
const key=id=>createHash('sha256').update(JSON.stringify([b.ownerId,b.profile,b.provider,b.connectionId,b.deviceId,id])).digest('hex');
function fixture({record=true,baseline=false}={}){
 const recorded=[],sent=[];
 const config={binding:b,cursor:baseline?null:'cursor1',clock:()=>now,authorizeBinding:async()=>({authorized:true,permission:true,preference}),readChanges:async()=>({complete:true,cursor:'cursor2',events:[{id:'abc123',receivedAt:now-1000,unread:true},{id:'abc456',receivedAt:now,unread:true}]}),commitBatch:async ({eventKeys,includeClaimedKeys})=>{assert.equal(Boolean(includeClaimedKeys),record);return {committed:true,claimed:baseline?0:1,claimedKeys:baseline?[]:[key('abc123')]}},send:async x=>{sent.push(x);return {accepted:true}},...(record?{recordBudyEvent:async x=>{recorded.push(x);return true}}:{})};
 return {config,recorded,sent};
}
test('only actually claimed item is mapped before sending; push contains no message ID',async()=>{
 const f=fixture();assert.equal((await runMailNotificationTick(f.config)).status,'provider-accepted');
 assert.equal(f.recorded.length,1);assert.equal(f.recorded[0].itemId,'abc123');
 assert.equal(f.recorded[0].eventId,f.sent[0].payload.eventId);
 assert.doesNotMatch(JSON.stringify(f.sent[0].payload),/abc123|abc456|connectionId|ownerId/);
});
test('baseline and disabled feature do not create mappings',async()=>{
 const base=fixture({baseline:true});assert.equal((await runMailNotificationTick(base.config)).status,'baseline');assert.equal(base.recorded.length,0);assert.equal(base.sent.length,0);
 const old=fixture({record:false});assert.equal((await runMailNotificationTick(old.config)).status,'provider-accepted');assert.equal(old.recorded.length,0);
});
test('mapping failure retains generic notification',async()=>{
 const f=fixture();f.config.recordBudyEvent=async()=>{throw Error('db unavailable')};
 assert.equal((await runMailNotificationTick(f.config)).status,'provider-accepted');assert.equal(f.sent.length,1);
});
test('store uses bound SQL parameters and rejects invalid IDs',async()=>{
 const calls=[];const store=createBudyEventStore({pool:{query:async(sql,args)=>{calls.push({sql,args});return {rowCount:1,rows:[{provider:b.provider,connectionId:b.connectionId,deviceId:b.deviceId,itemId:'abc123'}]}}}});
 assert.equal(await store.record({binding:b,eventId,itemId:'abc123'}),true);
 assert.deepEqual(calls[0].args,[eventId,b.ownerId,b.profile,b.provider,b.connectionId,b.deviceId,b.sessionId,'abc123']);
 const v=await store.resolve({ownerId:b.ownerId,sessionId:b.sessionId,profile:b.profile,eventId});assert.equal(v.itemId,'abc123');
 assert.deepEqual(calls[1].args,[eventId,b.ownerId,b.sessionId,b.profile]);
 assert.match(calls[1].sql,/e.owner_id=\$2 AND e.session_id=\$3 AND e.profile=\$4/);assert.match(calls[1].sql,/24 hours/);
 await assert.rejects(store.record({binding:b,eventId:'invalid',itemId:'abc123'}),/invalid_notification_binding/);
});
test('HTTP resolver validates opaque event and excludes unexpected response fields',async()=>{
 const origin='https://example.org';let calls=0;
 const service={begin:async()=>{},complete:async()=>{},snapshot:async()=>{},connections:async()=>{},resolveBudyEvent:async input=>{calls++;assert.equal(input.profile,'m');return {kind:'mail',eventId,profile:'m',provider:'gmail',connectionId:b.connectionId,itemId:'abc123',sender:'private'}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const req=(body,auth=true)=>new Request('https://api.example.org/connect-one/v1/mail-notification-event',{method:'POST',headers:{origin,'content-type':'application/json',...(auth?{authorization:'Bearer fixture'}:{})},body:JSON.stringify(body)});
 assert.equal((await handle(req({profile:'m',eventId},false))).status,401);
 assert.equal((await handle(req({profile:'m',eventId,provider:'gmail'}))).status,400);
 assert.equal((await handle(req({profile:'m',eventId:'invalid'}))).status,400);
 const response=await handle(req({profile:'m',eventId}));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store, private');assert.deepEqual(await response.json(),{kind:'mail',eventId,profile:'m',provider:'gmail',connectionId:b.connectionId,itemId:'abc123'});assert.equal(calls,1);
});
