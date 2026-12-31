import test from 'node:test';
import assert from 'node:assert/strict';
import {projectBudyPreferences,createBudyPreferences} from './budy-mail-preferences.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333',owner='44444444-4444-4444-8444-444444444444',sessionId='55555555-5555-4555-8555-555555555555',eventId='66666666-6666-4666-8666-666666666666';
const v=(accountIds,enabled=true,sound=true)=>({accountIds,enabled,sound});
function fixture(){
 const saved=new Map(),active={z:[a,b],m:[c]},session={profile:'z'};
 const pool={query:async(sql,args)=>{
  const [id,p]=args;if(id!==owner)throw Error('wrong owner');
  if(sql.startsWith('SELECT connection_id'))return {rows:active[p].filter(x=>args[2].includes(x)).map(id=>({id}))};
  if(sql.startsWith('SELECT enabled'))return {rows:saved.has(p)?[saved.get(p)]:[]};
  if(sql.startsWith('INSERT INTO')){saved.set(p,v(args[4],args[2],args[3]));return {rows:[],rowCount:1}}
  throw Error('unexpected query');
 }};
 const service=createBudyPreferences({pool,authorizeProfile:async(s,p)=>s.profile===p?{id:owner,sessionId}:null});
 const read=profile=>service.settings({session:{profile},profile});
 const save=(profile,preferences)=>service.settings({session:{profile},profile,preferences});
 const eligible=(profile,connectionId)=>service.indicator({session:{profile},profile,eventId,resolveEvent:async()=>({profile,connectionId})});
 return {service,session,read,save,eligible,active};
}
test('default off, one/multiple accounts, no automatic new selection, profile isolation',async()=>{
 const f=fixture();assert.deepEqual(await f.read('z'),v([],false));
 await f.save('z',v([a]));await f.save('m',v([c],true,false));
 assert.deepEqual(await f.eligible('z',a),{enabled:true,sound:true});
 assert.deepEqual(await f.eligible('z',b),{enabled:false,sound:false});
 assert.deepEqual(await f.eligible('m',c),{enabled:true,sound:false});
 await f.save('z',v([a,b]));assert.deepEqual(await f.eligible('z',b),{enabled:true,sound:true});
 await f.save('z',v([a,b],false));assert.deepEqual(await f.eligible('z',a),{enabled:false,sound:false});
 assert.deepEqual(await f.read('m'),v([c],true,false));
});
test('foreign/removed accounts rejected or excluded, revoked profile denied',async()=>{
 const f=fixture();await assert.rejects(f.save('z',v([c])),/connection_not_found/);
 await f.save('z',v([a,b]));f.active.z=[b];
 assert.deepEqual(await f.read('z'),v([b]));assert.deepEqual(await f.eligible('z',a),{enabled:false,sound:false});
 await assert.rejects(f.service.settings({session:f.session,profile:'m'}),/unauthorized_profile/);
 await f.save('z',v([]));assert.deepEqual(await f.eligible('z',b),{enabled:false,sound:false});
});
test('strict schema rejects extra fields, duplicate accounts and invalid UUIDs',()=>{
 for(const bad of [v([a,a]),v(['invalid']),{...v([a]),profile:'z'},{...v([a]),sound:1}])assert.throws(()=>projectBudyPreferences(bad),/invalid_notification_binding/);
});
