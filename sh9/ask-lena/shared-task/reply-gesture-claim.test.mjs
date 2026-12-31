import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplyGestureClaim} from './reply-gesture-claim.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const binding=()=>({ownerId:a,sessionId:b,requestId:c,profile:'zsolt',deadline:Date.now()+14000});
test('only exact metadata is forwarded, unknown results and errors fail closed',async()=>{
 const v=binding();let calls=0;
 const claim=createReplyGestureClaim({rpc:async(name,p)=>{calls++;assert.equal(name,'sho_reply_gesture_claim_v1');assert.deepEqual(p,{p_uid:a,p_session:b,p_request:c,p_profile:'zsolt',p_deadline:v.deadline});return {ok:true}}});
 assert.equal(await claim({...v,body:'private',contextTag:'private'}),true);
 assert.equal(calls,1);
 for(const r of [null,{ok:false},Object.create({ok:true})])assert.equal(await createReplyGestureClaim({rpc:async()=>r})(v),false);
 assert.equal(await createReplyGestureClaim({rpc:async()=>{throw Error('private')}})(v),false);
});
test('invalid, expired or overlong gesture rejected before RPC',async()=>{
 const claim=createReplyGestureClaim({rpc:async()=>{assert.fail('no RPC')}});
 for(const patch of [{requestId:'bad'},{ownerId:{}},{profile:'x'},{deadline:Date.now()-1},{deadline:Date.now()+60000}])assert.equal(await claim({...binding(),...patch}),false);
});
