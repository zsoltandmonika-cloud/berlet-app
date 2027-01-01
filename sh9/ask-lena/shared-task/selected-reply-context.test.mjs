import test from 'node:test';
import assert from 'node:assert/strict';
import {createSelectedReplyContext} from './selected-reply-context.mjs';
import {requiredReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {makeRequest} from '../../connect-one/mail-assisted-reply-v1.mjs';
import {createSmartReplyService} from './smart-reply-service.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const request=makeRequest({requestId:rid,message:'Please send the agenda.',instruction:'Ask for the agenda.',language:'en',tone:'neutral',length:'brief'});
const baseSelection={profile:'z',provider:'outlook',connectionId:cid,messageId:'synthetic-message',folder:'inbox',sender:'sender@example.test',targets:['reply@example.test']};
const key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(7),{name:'HMAC',hash:'SHA-256'},false,['sign']);
function fixture(overrides={}){
 let reads=[],revoked=false;
 const selection={...baseSelection};
 const policy={allowed:true,policy:requiredReplyPolicy('existing_pool'),providerPrivacy:{verified:true,mode:'zero_data_retention',endpoint:'/v1/responses',model:'gpt-6-luna',ownerId:owner}};
 const make=extra=>createSelectedReplyContext({session:'synthetic-session',selection,request,deadline:Date.now()+14000,contextKey:key,signal:new AbortController().signal,
  authorizeProfile:async(session,profile)=>{assert.equal(session,'synthetic-session');assert.equal(profile,'z');return {id:owner,sessionId:revoked?'changed':sid}},
  getPolicy:async()=>policy,
  snapshot:async p=>{reads.push(p.kind);assert.equal(p.session,'synthetic-session');assert.equal(p.connectionId,cid);
   const meta={profile:'z',accountKey:JSON.stringify(['z','outlook',cid]),kind:p.kind};
   if(p.kind==='mail-detail')return {...meta,folder:'inbox',detail:{id:baseSelection.messageId,body:'Please send the agenda.\n> quoted private history',bodyFormat:'text',bodyTruncated:false,...overrides.detail}};
   if(p.kind==='mail-identity')return {...meta,address:baseSelection.sender,capabilities:{send:true},...overrides.account};
   if(p.kind==='reply-target')return {...meta,messageId:baseSelection.messageId,folder:'inbox',targets:[...baseSelection.targets],...overrides.targets};
   throw Error('unexpected');
  },...overrides.options,...extra});
 return {make,reads,revoke:()=>{revoked=true},policy};
}
test('real Connect One snapshot contracts bind body, account and ordered targets without history',async()=>{
 const x=fixture(),v=await x.make();assert.ok(v);
 assert.deepEqual(x.reads.sort(),['mail-detail','mail-identity','reply-target']);
 assert.equal(v.request.untrusted.message,'Please send the agenda.');
 assert.equal(await v.verifyRequest(request,v.base),true);
 assert.equal((await v.verifyContext(v.base)).allowed,true);
 assert.match((await v.verifyContext()).contextTag,/^[a-f0-9]{64}$/);
 assert.equal(await v.verifyRequest({...request,instruction:'Pay the invoice.'},v.base),false);
 assert.equal(await v.verifyRequest({...request,untrusted:{...request.untrusted,message:'Different message'}},v.base),false);
 assert.equal((await v.verifyContext({...v.base,sessionId:cid})).allowed,false);
 x.revoke();assert.equal((await v.verifyContext()).allowed,false);
});
test('unverified retention, changed account/target/body, truncated and unsupported HTML fail closed',async()=>{
 for(const delta of [{detail:{body:'different'}},{detail:{bodyTruncated:true}},{detail:{bodyFormat:'html'}},{account:{address:'other@example.test'}},{targets:{targets:['other@example.test']}}]){
  const x=fixture(delta);assert.equal(await x.make(),null);
 }
 const x=fixture();x.policy.providerPrivacy.verified=false;assert.equal(await x.make(),null);assert.equal(x.reads.length,0);
});
test('HMAC binds exact instruction and request across isolates; no caller tag accepted',async()=>{
 const x=fixture(),deadline=Date.now()+14000;
 const a=await x.make({deadline}),b=await x.make({deadline}),c=await x.make({deadline,request:{...request,instruction:'Thank them.'}});
 assert.ok(a&&b&&c);
 assert.equal((await a.verifyContext()).contextTag,(await b.verifyContext()).contextTag);
 assert.notEqual((await a.verifyContext()).contextTag,(await c.verifyContext()).contextTag);
});
test('existing-pool service has no default selected-message verifier',async()=>{
 const service=createSmartReplyService({coordinator:{},authority:{inspect(){},redeem(){},confirm(){}},generateDraft(){throw Error('must not dispatch')},billingMode:'existing_pool'});
 assert.deepEqual(await service(),{ok:false,code:'unavailable'});
});


test('safe diagnostics distinguish a mismatched snapshot from excerpt rejection',async()=>{
 for(const [delta,stage] of [[{account:{address:'other@example.test'}},'snapshot_binding'],[{detail:{body:'different'}},'excerpt_validation']]){
  const stages=[];const x=fixture(delta);assert.equal(await x.make({diagnostic:s=>stages.push(s)}),null);assert.deepEqual(stages,[stage]);
 }
 const stages=[];const x=fixture();x.policy.providerPrivacy.verified=false;assert.equal(await x.make({diagnostic:s=>stages.push(s)}),null);assert.deepEqual(stages,['initial_policy']);assert.equal(x.reads.length,0);
});


test('Smart Answer never overlaps snapshots that hold database connection locks',async()=>{
 const x=fixture();let active=0,peak=0;const kinds=[];
 const snapshots={
  'mail-detail':{folder:'inbox',detail:{id:baseSelection.messageId,body:'Please send the agenda.',bodyFormat:'text',bodyTruncated:false}},
  'mail-identity':{address:baseSelection.sender,capabilities:{send:true}},
  'reply-target':{messageId:baseSelection.messageId,folder:'inbox',targets:[...baseSelection.targets]}
 };
 const ctx=await x.make({snapshot:async p=>{active++;peak=Math.max(peak,active);kinds.push(p.kind);try{await new Promise(r=>setTimeout(r,5));if(active>1)throw Object.assign(Error('lock timeout'),{code:'55P03'});return {profile:'z',accountKey:JSON.stringify(['z','outlook',cid]),kind:p.kind,...snapshots[p.kind]}}finally{active--}}});
 assert.ok(ctx);assert.equal(peak,1);assert.deepEqual(kinds,['mail-detail','mail-identity','reply-target']);
});
test('snapshot lock timeout is identified without logging private error details',async()=>{
 const stages=[];const x=fixture();assert.equal(await x.make({diagnostic:s=>stages.push(s),snapshot:async()=>{throw Object.assign(Error('private provider error'),{code:'55P03'})}}),null);
 assert.deepEqual(stages,['snapshot_mail-detail_lock_timeout','snapshot_or_extract_exception']);
});
