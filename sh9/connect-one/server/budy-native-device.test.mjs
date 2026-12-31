import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createBudyNativeDevices} from './budy-native-device.mjs';
import {nativeTestData} from './budy-native-delivery.mjs';
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222',deviceId='33333333-3333-4333-8333-333333333333',eventId='44444444-4444-4444-8444-444444444444',connectionId='55555555-5555-4555-8555-555555555555';
const code='a'.repeat(43),key='b'.repeat(43),keyHash=createHash('sha256').update(key).digest('hex'),token='fixture_fcm_token_1234567890123456789',endpoint='https://fixture.invalid/'+ 'x'.repeat(80);
const session={profile:'z'},binding={ownerId,sessionId,deviceId,connectionId,profile:'z',provider:'gmail'};
function fixture(){
 let ticket=false,paired=false,testId=null,tested=false,enabled=false,allowed=true,selected=true;
 const calls=[];
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.startsWith('SELECT sho_connect_one_private.resolve'))return {rows:[{id:allowed?deviceId:null}]};
  if(sql.startsWith('INSERT INTO sho_connect_one_private.budy_native_pairings')){ticket=true;return {rowCount:1}};
  if(sql.startsWith('WITH consumed')){if(!ticket||!allowed||args[0]!==createHash('sha256').update(code).digest('hex')||args[1]!=='z')return {rowCount:0};ticket=false;paired=true;enabled=false;tested=false;return {rowCount:1}};
  if(sql.startsWith('UPDATE')&&sql.includes('SET enabled=false,tested_at=NULL,test_id=')){if(!paired)return {rowCount:0};enabled=false;tested=false;testId=args[4];return {rowCount:1,rows:[{token}]}};
  if(sql.startsWith('UPDATE')&&sql.includes('SET tested_at=')){if(!paired||!allowed||!testId||args[0]!==keyHash||args[1]!=='z'||args[2]!==testId)return {rowCount:0};tested=true;testId=null;return {rowCount:1}};
  if(sql.startsWith('UPDATE')&&sql.includes('SET enabled=true')){if(!paired||!tested||!allowed)return {rowCount:0};enabled=true;return {rowCount:1}};
  if(sql.startsWith('UPDATE')&&sql.includes('AND fcm_token=$5 AND key_hash=$6')){if(!enabled||args[0]!==ownerId||args[1]!==sessionId||args[2]!=='z'||args[3]!==deviceId||args[4]!==token||args[5]!==keyHash)return {rowCount:0};enabled=false;tested=false;testId=null;return {rowCount:1}};
  if(sql.startsWith('SELECT d.fcm_token'))return enabled&&allowed&&selected&&args[2]==='z'&&args[5]===eventId?{rowCount:1,rows:[{token,key_hash:keyHash,sound:true}]}:{rowCount:0,rows:[]};
  if(sql.startsWith('SELECT p.sound'))return enabled&&allowed&&selected&&args[0]===keyHash&&args[1]==='z'&&args[2]===eventId?{rowCount:1,rows:[{sound:true}]}:{rowCount:0,rows:[]};
  if(sql.startsWith('WITH dropped')){ticket=false;paired=false;enabled=false;return {rowCount:1}};
  throw Error('unexpected query');
 }};
 const svc=createBudyNativeDevices({pool,random:()=>code,authorizeProfile:async(s,p)=>s.profile===p&&allowed?{id:ownerId,sessionId}:null});
 const browser={session,profile:'z',endpoint},redeem={profile:'z',code,keyHash,fcmToken:token};
 return {svc,browser,redeem,calls,revokeAccess:()=>{allowed=false},deselect:()=>{selected=false}};
}
test('pairing code is hashed and one-use; device inactive until test and confirmation',async()=>{
 const f=fixture();assert.deepEqual(await f.svc.issue(f.browser),{code,expiresIn:600});
 assert.equal(f.calls[1].args[0],createHash('sha256').update(code).digest('hex'));
 assert.deepEqual(await f.svc.redeem(f.redeem),{paired:true,enabled:false});
 await assert.rejects(f.svc.redeem(f.redeem),/notification_device_unavailable/);
 await assert.rejects(f.svc.activate(f.browser),/notification_device_unavailable/);
 assert.equal(await f.svc.readRoute({binding,eventId}),null);
 const t=await f.svc.beginTest(f.browser);
 assert.deepEqual(await f.svc.acknowledgeTest({profile:'z',deviceSecret:'c'.repeat(43),testId:t.testId}),{tested:false});
 assert.deepEqual(await f.svc.acknowledgeTest({profile:'z',deviceSecret:key,testId:t.testId}),{tested:true});
 assert.equal(await f.svc.readRoute({binding,eventId}),null);
 assert.deepEqual(await f.svc.activate(f.browser),{paired:true,enabled:true});
 assert.equal((await f.svc.readRoute({binding,eventId})).exclusive,true);
 assert.deepEqual(await f.svc.authorizeEvent({profile:'z',deviceSecret:key,eventId}),{authorized:true,sound:true});
 assert.deepEqual(await f.svc.authorizeEvent({profile:'m',deviceSecret:key,eventId}),{authorized:false});
 f.deselect();assert.equal(await f.svc.readRoute({binding,eventId}),null);
 await f.svc.revoke(f.browser);assert.equal(await f.svc.readRoute({binding,eventId}),null);
});
test('revoked profile and unverified devices cannot pair',async()=>{
 const f=fixture();await assert.rejects(f.svc.issue({...f.browser,profile:'m'}),/unauthorized_profile/);
 await f.svc.issue(f.browser);f.revokeAccess();
 await assert.rejects(f.svc.redeem(f.redeem),/notification_device_unavailable/);
 await assert.rejects(f.svc.issue(f.browser),/unauthorized_profile/);
});
test('test push payload is separate and contains no mail data',()=>{
 const now=1000,p={kind:'sho-budy-pair-test-v1',testId:eventId,expiresAt:now+60000};
 assert.deepEqual(nativeTestData(p,now),{kind:p.kind,testId:eventId,expiresAt:'61000'});
 assert.equal(nativeTestData({...p,subject:'private'},now),null);
 assert.equal(nativeTestData({...p,expiresAt:now},now),null);
});

test('unregistered token disables only the current matching lease',async()=>{
 const f=fixture();await f.svc.issue(f.browser);await f.svc.redeem(f.redeem);
 const t=await f.svc.beginTest(f.browser);await f.svc.acknowledgeTest({profile:'z',deviceSecret:key,testId:t.testId});await f.svc.activate(f.browser);
 const route=await f.svc.readRoute({binding,eventId});assert.equal(route.keyHash,keyHash);
 assert.equal(await f.svc.disableRejectedRoute({route:{...route,keyHash:'f'.repeat(64)}}),false);
 assert.equal(await f.svc.disableRejectedRoute({route:{...route,token:'stale_token_1234567890123456789012345'}}),false);
 assert.equal((await f.svc.readRoute({binding,eventId})).exclusive,true);
 assert.equal(await f.svc.disableRejectedRoute({route}),true);assert.equal(await f.svc.readRoute({binding,eventId}),null);
 assert.deepEqual(await f.svc.authorizeEvent({profile:'z',deviceSecret:key,eventId}),{authorized:false});
 await assert.rejects(f.svc.activate(f.browser),/notification_device_unavailable/);
});
