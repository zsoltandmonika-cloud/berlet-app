import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeMailData,createBudyFcmSender,createBudyDeliveryRouter} from './budy-native-delivery.mjs';
const now=100000,token='fixture_registration_token_1234567890';
const payload={kind:'sho-connect-one-mail-v1',eventId:'12345678-1234-4234-8234-123456789abc',expiresAt:now+30000,silent:false,vibration:true};
const binding={ownerId:'owner',sessionId:'session',profile:'z',connectionId:'account',deviceId:'device'};
const route={...binding,eventId:payload.eventId,token,authorized:true,exclusive:true,sound:true};
test('FCM wire payload is opaque, string-only, and time limited',async()=>{
 let req;
 const send=createBudyFcmSender({projectId:'fixture-project',getAccessToken:async()=> 'fixture-token',clock:()=>now,fetcher:async(url,options)=>{req={url,options};return {ok:true,json:async()=>({name:'projects/fixture-project/messages/123'})}}});
 assert.equal((await send({token,payload})).status,'accepted');
 const m=JSON.parse(req.options.body).message;
 assert.equal(req.url,'https://fcm.googleapis.com/v1/projects/fixture-project/messages:send');
 assert.deepEqual(m.data,nativeMailData(payload,now));assert.equal(m.android.ttl,'30s');
 assert.equal(m.android.priority,'HIGH');assert.equal(m.token,token);
 assert.equal(nativeMailData({...payload,subject:'private'},now),null);
 assert.equal(nativeMailData({...payload,expiresAt:now},now),null);
 assert.equal(nativeMailData({...payload,silent:true},now),null);
});
test('FCM explicit rejection vs ambiguous failure vs missing credentials',async()=>{
 const config={projectId:'fixture-project',getAccessToken:async()=> 'fixture-token',clock:()=>now};
 for(const [status,expected] of [[400,'rejected'],[403,'rejected'],[429,'rejected'],[503,'unknown']]){
  const send=createBudyFcmSender({...config,fetcher:async()=>({ok:false,status})});
  assert.equal((await send({token,payload})).status,expected);
 }
 const send=createBudyFcmSender({...config,fetcher:async()=>({ok:false,status:404,json:async()=>({error:{details:[{errorCode:'UNREGISTERED'}]}})})});
 assert.deepEqual(await send({token,payload}),{status:'rejected',unregistered:true});
 assert.equal((await createBudyFcmSender({...config,getAccessToken:async()=>{throw Error()}})({token,payload})).status,'not_attempted');
 assert.equal((await createBudyFcmSender({...config,fetcher:async()=>{throw Error()}})({token,payload})).status,'unknown');
});
test('native route is exclusive, quiet preference is respected, no double send',async()=>{
 const calls=[];const sendWeb=async()=>{calls.push('web');return {accepted:true}};
 const sendNative=async ({payload})=>{calls.push('native');assert.equal(payload.silent,true);assert.equal(payload.vibration,false);return {status:'accepted'}};
 const send=createBudyDeliveryRouter({clock:()=>now,sendWeb,sendNative,readRoute:async()=>({...route,sound:false})});
 assert.deepEqual(await send({binding,payload}),{accepted:true});assert.deepEqual(calls,['native']);
});
test('wrong profile/account/device/session, disabled or absent route uses ordinary push',async()=>{
 for(const r of [null,{...route,profile:'m'},{...route,connectionId:'other'},{...route,deviceId:'other'},{...route,sessionId:'other'},{...route,ownerId:'other'},{...route,authorized:false},{...route,exclusive:false},{...route,eventId:'other'}]){
  let web=0,native=0;
  const send=createBudyDeliveryRouter({clock:()=>now,readRoute:async()=>r,sendWeb:async()=>{web++;return {accepted:true}},sendNative:async()=>{native++;return {status:'accepted'}}});
  await send({binding,payload});assert.equal(web,1);assert.equal(native,0);
 }
});
test('fallback only on explicit non-delivery, never after unknown acceptance',async()=>{
 for(const status of ['accepted','not_attempted','rejected','unknown']){
  let web=0;const send=createBudyDeliveryRouter({clock:()=>now,readRoute:async()=>route,sendWeb:async()=>{web++;return {accepted:true}},sendNative:async()=>({status})});
  const result=await send({binding,payload});assert.equal(web,['not_attempted','rejected'].includes(status)?1:0);assert.equal(result.accepted,status!=='unknown');
 }
});

test('only definite UNREGISTERED downgrades the native lease; ordinary fallback remains',async()=>{
 for(const [status,unregistered] of [['accepted',false],['rejected',false],['unknown',true],['not_attempted',false],['rejected',true]]){
  for(const fails of [false,true]){
   const calls=[];const send=createBudyDeliveryRouter({clock:()=>now,readRoute:async()=>route,sendNative:async()=>({status,unregistered}),disableRejectedRoute:async({route:r})=>{assert.equal(r,route);calls.push('disable');if(fails)throw Error('fixture')},sendWeb:async()=>{calls.push('web');return {accepted:true}}});
   await send({binding,payload});assert.deepEqual(calls,status==='rejected'&&unregistered?['disable','web']:['rejected','not_attempted'].includes(status)?['web']:[]);
  }
 }
});
