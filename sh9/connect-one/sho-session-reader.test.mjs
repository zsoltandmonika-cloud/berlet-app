import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createExistingShoSessionReader,describeShoAuthStorage} from './sho-session-reader.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const fresh=()=>({sub:owner,session_id:sid,exp:Date.now()/1000+3600});
const expired=()=>({...fresh(),exp:Date.now()/1000-1});
const token=claims=>'x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x';
const session=claims=>({access_token:token(claims)});
const decode=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString());
function fixture({profile='m',sessions=[session(fresh())],users=[],refresh=null,switchOnWait=false}={}){
 let current=profile,reads=0,verifies=0,refreshes=0,waits=0;const failures=[];
 const reader=createExistingShoSessionReader({currentProfile:()=>current,decodePayload:decode,onFailure:c=>failures.push(c),wait:async()=>{waits++;if(switchOnWait)current=profile==='m'?'z':'m';},client:{auth:{
  getSession:async()=>({data:{session:sessions[Math.min(reads++,sessions.length-1)]}}),
  getUser:async t=>users[verifies++]??{data:{user:{id:decode(t).sub}}},
  refreshSession:async()=>{refreshes++;return {data:{session:refresh}}},
 }}});
 return {reader,failures,counts:()=>({reads,verifies,refreshes,waits})};
}
for(const profile of ['z','m']){
 test(profile+' normal path verifies once without retry',async()=>{
  const f=fixture({profile});
  assert.equal((await f.reader(profile,{recover:true})).sessionId,sid);
  assert.deepEqual(f.counts(),{reads:1,verifies:1,refreshes:0,waits:0});
 });
 test(profile+' startup recovers a delayed existing session',async()=>{
  const f=fixture({profile,sessions:[null,session(fresh())]});
  assert.equal((await f.reader(profile,{recover:true})).ownerId,owner);
  assert.deepEqual(f.counts(),{reads:2,verifies:1,refreshes:0,waits:1});
 });
}
test('only an existing expired session is refreshed and reverified',async()=>{
 const e={error:{status:401,code:'bad_jwt'}};
 const f=fixture({sessions:[session(expired())],users:[e,e],refresh:session(fresh())});
 assert.equal((await f.reader('m',{recover:true})).sessionId,sid);
 assert.deepEqual(f.counts(),{reads:2,verifies:3,refreshes:1,waits:1});
});
test('network error retries without forcing token renewal',async()=>{
 const f=fixture({users:[{error:{status:503}}]});
 assert.equal((await f.reader('m',{recover:true})).ownerId,owner);
 assert.deepEqual(f.counts(),{reads:2,verifies:2,refreshes:0,waits:1});
});
test('missing session does not elevate widget lease or trigger login',async()=>{
 const f=fixture({sessions:[null]});
 assert.equal(await f.reader('m',{recover:true}),null);
 assert.deepEqual(f.failures,['missing']);
 assert.deepEqual(f.counts(),{reads:2,verifies:0,refreshes:0,waits:1});
});
test('explicitly revoked session never refreshed',async()=>{
 const f=fixture({users:[{error:{status:401,code:'session_not_found'}}]});
 assert.equal(await f.reader('m',{recover:true}),null);
 assert.deepEqual(f.failures,['rejected']);
 assert.deepEqual(f.counts(),{reads:1,verifies:1,refreshes:0,waits:0});
});
test('profile switch during wait fails closed',async()=>{
 const f=fixture({sessions:[null,session(fresh())],switchOnWait:true});
 assert.equal(await f.reader('m',{recover:true}),null);
 assert.deepEqual(f.failures,['changed']);
 assert.deepEqual(f.counts(),{reads:1,verifies:0,refreshes:0,waits:1});
});
test('different owner or session rejected on recovery',async()=>{
 for(const claims of [{...fresh(),sub:other},{...fresh(),session_id:other}]){
  const f=fixture({sessions:[session(fresh()),session(claims)],users:[{error:{status:503}}]});
  assert.equal(await f.reader('m',{recover:true}),null);
  assert.deepEqual(f.failures,['changed']);
  assert.deepEqual(f.counts(),{reads:2,verifies:1,refreshes:0,waits:1});
 }
});
test('different session returned by renewal rejected before verification',async()=>{
 const e={error:{status:401,code:'bad_jwt'}};
 const f=fixture({sessions:[session(expired())],users:[e,e],refresh:session({...fresh(),session_id:other})});
 assert.equal(await f.reader('m',{recover:true}),null);
 assert.deepEqual(f.failures,['changed']);
 assert.deepEqual(f.counts(),{reads:2,verifies:2,refreshes:1,waits:1});
});
test('ordinary operation never retries or refreshes explicitly',async()=>{
 const f=fixture({users:[{error:{status:503}}]});
 assert.equal(await f.reader('m'),null);
 assert.deepEqual(f.counts(),{reads:1,verifies:1,refreshes:0,waits:0});
});

test('storage diagnostics return categories only and never mutate storage',()=>{
 const fixture=[
 [null,'absent'],[undefined,'absent'],['{','invalid'],['[]','invalid'],
 [JSON.stringify({access_token:'private-fixture'}),'incomplete'],
 [JSON.stringify({access_token:'private-fixture',refresh_token:'private-refresh'}),'present'],
 ['x'.repeat(262145),'invalid']
 ];
 for(const [raw,expected] of fixture)assert.equal(describeShoAuthStorage(()=>raw),expected);
 assert.equal(describeShoAuthStorage(()=>{throw Error('private-error')}),'unavailable');
});
