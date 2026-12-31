import test from 'node:test';
import assert from 'node:assert/strict';
import {configureBudyNative} from './budy-native-config.mjs';
const env={CO_BUDY_NATIVE_ENABLED:'true',CO_BUDY_FIREBASE_PROJECT_ID:'fixture-project'},mailPushSend=async()=>({accepted:true});
test('native mode off loads neither credentials nor optional dependency',async()=>{
 const result=await configureBudyNative({env:{},loadAuth:async()=>{throw Error('must not load')}});
 assert.deepEqual(result,{nativePairingEnabled:false,budyNativeSender:null,budyNativeTestSender:null});
});
test('enabled mode fails closed on missing prerequisites, schema or SDK',async()=>{
 await assert.rejects(configureBudyNative({env}),/budy_native_prerequisites_missing/);
 const opts={env,budyEnabled:true,mailPushSend,pool:{query:async()=>{}}};
 await assert.rejects(configureBudyNative({...opts,env:{...env,CO_BUDY_FIREBASE_PROJECT_ID:'invalid/project'}}),/invalid_native_push_config/);
 await assert.rejects(configureBudyNative({...opts,pool:{query:async()=>{throw Error('schema missing')}}}),/schema missing/);
 await assert.rejects(configureBudyNative({...opts,loadAuth:async()=>{throw Error('missing library')}}),/budy_google_auth_library_missing/);
});
test('ADC scoped only to FCM and lazy; separate mail and test senders',async()=>{
 let options,authCalls=0;const requests=[],queries=[];
 class GoogleAuth{constructor(o){options=o}async getClient(){return {getAccessToken:async()=>{authCalls++;return {token:'fixture-oauth-token'}}}}}
 const now=1000;
 const result=await configureBudyNative({env:{...env,CO_BUDY_NATIVE_LIVE_ENABLED:'true'},budyEnabled:true,mailPushSend,pool:{query:async s=>queries.push(s)},loadAuth:async()=>({GoogleAuth}),clock:()=>now,fetcher:async(url,request)=>{requests.push({url,request});return {ok:true,json:async()=>({name:'projects/fixture-project/messages/123'})}}});
 assert.equal(result.nativePairingEnabled,true);assert.equal(authCalls,0);assert.equal(queries.length,2);
 assert.deepEqual(options,{scopes:['https://www.googleapis.com/auth/firebase.messaging'],projectId:'fixture-project'});
 const token='fixture_registration_token_1234567890',eventId='11111111-1111-4111-8111-111111111111';
 const mail={kind:'sho-connect-one-mail-v1',eventId,expiresAt:now+30000,silent:false,vibration:true};
 const check={kind:'sho-budy-pair-test-v1',testId:eventId,expiresAt:now+30000};
 assert.equal((await result.budyNativeSender({token,payload:mail})).status,'accepted');
 assert.equal((await result.budyNativeTestSender({token,payload:check})).status,'accepted');
 assert.equal((await result.budyNativeSender({token,payload:check})).status,'not_attempted');
 assert.equal(requests.length,2);assert.equal(JSON.parse(requests[0].request.body).message.data.kind,mail.kind);
 assert.equal(JSON.parse(requests[1].request.body).message.data.kind,check.kind);
});

test('pairing-only mode cannot route production mail; explicit live flag required',async()=>{
 let authCalls=0;
 class GoogleAuth{async getClient(){return {getAccessToken:async()=>{authCalls++;return {token:'fixture-oauth-token'}}}}}
 for(const value of [undefined,'false','1','TRUE']){
  const result=await configureBudyNative({env:{...env,CO_BUDY_NATIVE_LIVE_ENABLED:value},budyEnabled:true,mailPushSend,pool:{query:async()=>{}},loadAuth:async()=>({GoogleAuth}),fetcher:async()=>{throw Error('unexpected send')}});
  assert.equal(result.nativePairingEnabled,true);assert.equal(result.budyNativeSender,null);assert.equal(typeof result.budyNativeTestSender,'function');assert.equal(authCalls,0);
 }
});
