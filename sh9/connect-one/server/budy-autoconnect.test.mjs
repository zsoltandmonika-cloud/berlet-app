import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createBudyAutoConnect} from './budy-autoconnect.mjs';
import {createConnectOneHttp} from './http-handler.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222',deviceId='33333333-3333-4333-8333-333333333333';
const code='a'.repeat(43),lease='b'.repeat(43),proof='c'.repeat(43),keyHash=hash(lease),proofHash=hash(proof),fcmToken='fixture_native_registration_1234567890';
const endpoint='https://fixture.invalid/'+ 'x'.repeat(80),profile='z',session={profile};
const input={session,profile,endpoint,keyHash,proofHash},redeem={profile,code,keyHash,proof,fcmToken};
const expected=hash(['sho-budy-autoconnect-v1',code,keyHash,proofHash].join(':'));
function fixture(){
 const calls=[];let ticket=null,paired=false,allowed=true;
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  if(sql.startsWith('SELECT sho_connect_one_private.resolve'))return {rows:[{id:allowed?deviceId:null}]};
  if(sql.startsWith('SELECT 1 FROM'))return {rowCount:paired&&args[4]===keyHash?1:0};
  if(sql.startsWith('INSERT INTO')){if(paired||!allowed)return {rowCount:0};ticket=args[0];return {rowCount:1}}
  if(sql.startsWith('WITH consumed')){if(!ticket||ticket!==args[0]||args[1]!==profile||!allowed||paired)return {rowCount:0};ticket=null;paired=true;return {rowCount:1}}
  throw Error('unexpected query');
 }};
 const auto=createBudyAutoConnect({pool,random:()=>code,authorizeProfile:async(s,p)=>s.profile===p&&allowed?{id:ownerId,sessionId}:null});
 return {auto,calls,deny:()=>{allowed=false}};
}
test('AutoConnect binds one-use grant to native proof and lease, never returns a live route',async()=>{
 const {auto,calls}=fixture();
 assert.deepEqual(await auto.status(input),{paired:false});
 assert.deepEqual(await auto.issue(input),{code,expiresIn:120});
 const insert=calls.find(c=>c.sql.startsWith('INSERT INTO'));
 assert.deepEqual(insert.args,[expected,ownerId,sessionId,profile,deviceId]);
 assert.ok(!JSON.stringify(insert).includes(proof));
 assert.notEqual(expected,hash(code));
 await assert.rejects(auto.redeem({...redeem,proof:'d'.repeat(43)}),/notification_device_unavailable/);
 await assert.rejects(auto.redeem({...redeem,keyHash:'f'.repeat(64)}),/notification_device_unavailable/);
 await assert.rejects(auto.redeem({...redeem,profile:'m'}),/notification_device_unavailable/);
 await assert.rejects(auto.redeem({...redeem,proof:undefined}),/invalid_notification_binding/);
 assert.deepEqual(await auto.redeem(redeem),{paired:true,enabled:false});
 const consumed=calls.filter(c=>c.sql.startsWith('WITH consumed')).at(-1);
 assert.deepEqual(consumed.args,[expected,profile,keyHash,fcmToken]);
 assert.match(consumed.sql,/WHERE d\.expires_at<=clock_timestamp\(\)/);
 assert.deepEqual(await auto.status(input),{paired:true});
 assert.deepEqual(await auto.status({...input,keyHash:'f'.repeat(64)}),{paired:false});
 await assert.rejects(auto.issue(input),/notification_device_unavailable/);
 await assert.rejects(auto.redeem(redeem),/notification_device_unavailable/);
});
test('AutoConnect checks authorization, input shapes and cancellation before touching data',async()=>{
 const {auto,calls,deny}=fixture();
 await assert.rejects(auto.issue({...input,profile:'m'}),/unauthorized_profile/);
 await assert.rejects(auto.issue({...input,proofHash:keyHash}),/invalid_notification_binding/);
 await assert.rejects(auto.status({...input,keyHash:[keyHash]}),/invalid_notification_binding/);
 const ctrl=new AbortController();ctrl.abort();
 await assert.rejects(auto.issue({...input,signal:ctrl.signal}),/unauthorized_profile/);
 assert.equal(calls.length,0);
 await auto.issue(input);deny();
 await assert.rejects(auto.redeem(redeem),/notification_device_unavailable/);
 await assert.rejects(auto.status(input),/unauthorized_profile/);
});
test('HTTP AutoConnect strictly projects status, grants and proof-bound redemption',async()=>{
 const origin='https://fixture.invalid',calls=[];
 const service={begin:async()=>{},complete:async()=>{},connections:async()=>[],snapshot:async()=>{},
  budyNativePair:async a=>{calls.push(a);return a.action==='auto-status'?{paired:true,private:'omit'}:{code,expiresIn:120,private:'omit'}},
  budyNativeRedeem:async a=>{calls.push(a);return {paired:true,enabled:false,private:'omit'}}};
 const handle=createConnectOneHttp({service,allowedOrigin:origin,rateLimit:async()=>true});
 const req=(op,body,bearer='fixture-session')=>new Request(origin+'/connect-one/v1/'+op,{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const pair={profile,endpoint,keyHash,action:'auto-status'};
 const s=await handle(req('budy-native-pair',pair));assert.equal(s.status,200);assert.deepEqual(await s.json(),{paired:true});
 const g=await handle(req('budy-native-pair',{...pair,action:'auto-issue',proofHash}));assert.equal(g.status,200);assert.deepEqual(await g.json(),{code,expiresIn:120});assert.match(g.headers.get('cache-control'),/no-store/);
 for(const body of [{...pair,keyHash:[keyHash]},{...pair,proofHash},{...pair,action:'auto-issue'},{...pair,action:'auto-issue',proofHash:keyHash},{...pair,action:'issue'}]){
  assert.equal((await handle(req('budy-native-pair',body))).status,400);
 }
 assert.equal(calls.length,2);
 const native={profile,keyHash,proof,fcmToken};
 const r=await handle(req('budy-native-redeem',native,code));assert.equal(r.status,200);assert.deepEqual(await r.json(),{paired:true,enabled:false});assert.equal(calls.at(-1).proof,proof);
 assert.equal((await handle(req('budy-native-redeem',{...native,proof:[proof]},code))).status,400);
});
