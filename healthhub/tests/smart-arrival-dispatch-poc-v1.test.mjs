import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dispatchArrival} from '../../supabase/functions/_shared/smart-arrival-dispatch-poc-v1.mjs';
test('exact target only, atomic claim, expiry and authorization gates',async()=>{
 const activation={id:'12345678-1234-1234-1234-123456789abc',userId:'12345678-1234-1234-1234-123456789abd',deviceId:'12345678-1234-1234-1234-123456789abe',profile:'zsolt',routeKey:'bus:260',directionId:1,stopId:'F00630',enabled:true,armedAt:100000,expiresAt:200000};
 const event={ruleId:activation.id,stopId:'F00630',type:'approaching',observedMs:120000,key:'one-event'};
 let claimed=false,sends=0,records=0;
 const args={activation,event,now:125000,authorize:async()=>true,claim:async()=>{if(claimed)return null;claimed=true;return {id:activation.id}},send:async(a,p)=>{assert.equal(a.deviceId,activation.deviceId);assert.deepEqual(p,{kind:'sho-arrival-v1',eventId:activation.id,expiresAt:180000});sends++;return 'provider-accepted'},record:async()=>{records++}};
 const check=async(a,status)=>assert.equal((await dispatchArrival(a)).status,status);
 await check(args,'provider-accepted');
 await check(args,'already-claimed');
 await check({...args,activation:{...activation,profile:'monika'}},'rejected');
 await check({...args,now:155001},'rejected');
 await check({...args,event:{...event,stopId:'F00631'}},'rejected');
 await check({...args,authorize:async()=>false},'unauthorized');
 await check({...args,activation:{...activation,stopId:'008412'}},'rejected');
 await check({...args,activation:{...activation,directionId:0}},'rejected');
 assert.equal(sends,1);assert.equal(records,1);
});
