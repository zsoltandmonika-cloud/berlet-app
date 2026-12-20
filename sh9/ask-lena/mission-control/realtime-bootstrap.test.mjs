import test from 'node:test';
import assert from 'node:assert/strict';
import {readVaultAccess,activateRealtime} from './realtime-bootstrap.mjs';
const store=x=>({getItem:k=>x[k]??null});
const key='hh-supabase-health-session-v1',remember='hh-health-vault-trusted-device-v332';
const session=JSON.stringify({access_token:'synthetic-test-only',expires_at:200,refresh_token:'not-copied'});
test('vault session reads only valid access token, respects remembered device and does not copy refresh credentials',()=>{
 assert.deepEqual(readVaultAccess(store({[key]:session}),store({}),1000),{token:'synthetic-test-only',expiresAt:200000});
 assert.equal(readVaultAccess(store({}),store({[key]:session}),1000),null);
 assert.ok(readVaultAccess(store({}),store({[key]:session,[remember]:'yes'}),1000));
 assert.equal(readVaultAccess(store({[key]:session}),store({}),160000),null);
});
test('closed cost gate prevents even authentication or SDK creation',async()=>{
 const fail=()=>{throw Error('must not execute')};
 assert.deepEqual(await activateRealtime({gate:()=>false,readAccess:fail,verifyUser:fail,createSDK:fail}),{status:'cost-blocked'});
});
test('activation binds verified user and disconnects on token change',async()=>{
 let token='synthetic-test-only',closed=false,channelsRemoved=false;
 const binding=await activateRealtime({gate:()=>true,readAccess:()=>({token}),verifyUser:async()=>({id:'00000000-0000-4000-8000-000000000001'}),createSDK:async()=>({channel(){},from(){},removeChannel(){},removeAllChannels(){channelsRemoved=true}}),bind:async ({ownerId,client})=>{assert.equal(ownerId,'00000000-0000-4000-8000-000000000001');assert.equal((await client.auth.getUser()).data.user.id,ownerId);return {stop(){closed=true}}}});
 assert.equal(binding.status,'connected-candidate');token='changed';assert.equal(binding.check(),false);assert.equal(closed,true);assert.equal(channelsRemoved,true);
});
