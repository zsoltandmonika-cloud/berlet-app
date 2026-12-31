import test from 'node:test';
import assert from 'node:assert/strict';
import {claimImageChild,trackedBranch,providerTerminal} from './shared-image-child.mjs';
import {createTaskActivity} from './stream-lifecycle.mjs';
import {patchGlobalBundle,patchUlcChild,patchCognitive,patchLegacy,patchAttachment} from './build-global-admission-review.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',f='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
test('child capability passes only owner, profile and exact server fence; malformed and failed claims deny',async()=>{
 const b={ownerId:a,profile:'zsolt',fence:f};let calls=0;
 const rpc=async(n,p)=>{calls++;assert.equal(n,'sho_shared_image_child_v1');assert.deepEqual(p,{p_uid:a,p_profile:'zsolt',p_fence:f});return {ok:calls===1}};
 assert.equal(await claimImageChild({...b,rpc}),true);assert.equal(await claimImageChild({...b,rpc}),false);
 assert.equal(await claimImageChild({...b,rpc,fence:'not-a-fence'}),false);assert.equal(calls,2);
});
test('unknown or unfinished work cannot release the parent',async()=>{
 const a=createTaskActivity();assert.deepEqual(await trackedBranch(a,async()=>[],Array.isArray),[]);
 assert.equal(a.seal().quiescent,true);
 const b=createTaskActivity();await assert.rejects(trackedBranch(b,async()=>{throw Error('network')},Array.isArray));assert.equal(b.seal().quiescent,false);
 const c=createTaskActivity();await trackedBranch(c,async()=>({status:'unavailable'}),x=>x.status==='ok');assert.equal(c.seal().quiescent,false);
});
test('model terminal requires usage and provider status; builder fails closed for altered or absent source',()=>{
 assert.equal(providerTerminal({status:'completed',usage:{input_tokens:1,output_tokens:2}}),true);
 assert.equal(providerTerminal({status:'completed'}),false);assert.equal(providerTerminal({status:'in_progress',usage:{input_tokens:1,output_tokens:2}}),false);
 for(const fn of [patchUlcChild,patchCognitive,patchLegacy,patchAttachment])assert.throws(()=>fn('changed'),/anchor mismatch/);
 assert.throws(()=>patchGlobalBundle({slug:'sho-lena2',version:19,files:[]}),/wrong baseline/);
});
