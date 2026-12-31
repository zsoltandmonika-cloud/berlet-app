import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewedStandardPayload,REVIEWED_STANDARD,REVIEWED_CONSENT} from '../../connect-one/reviewed-standard-privacy.mjs';
import {makeRequest} from '../../connect-one/mail-assisted-reply-v1.mjs';
import {requiredReplyPolicy,matchesReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {createSelectedReplyContext} from './selected-reply-context.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',cid='cccccccc-cccc-4ccc-8ccc-cccccccccccc',rid='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const request=makeRequest({requestId:rid,message:'Please send the agenda.',instruction:'Ask for the agenda.',language:'en',tone:'neutral',length:'brief'});
const source='Hello team.\nPlease send the agenda.\nRegards, sender@example.test';
test('standard policy never impersonates ZDR; no automatic fallback',()=>{
 const p=requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD);
 assert.equal(p.retention,'provider_standard_up_to_30_days');assert.equal(p.providerStore,false);
 assert.equal(matchesReplyPolicy(p,requiredReplyPolicy('existing_pool')),false);
 assert.equal(requiredReplyPolicy('zero_credit','server',REVIEWED_STANDARD),null);
});
test('screen only exact excerpt, deny obvious identifiers, sensitive source and preview',()=>{
 assert.equal(reviewedStandardPayload(request,source),true);
 assert.equal(reviewedStandardPayload(request,'Unrelated source'),false);
 assert.equal(reviewedStandardPayload(request,source+'\nMedical diagnosis'),false);
 for(const instruction of ['Ask about password','Contact test@example.test','Account 12345678'])assert.equal(reviewedStandardPayload({...request,instruction},source),false);
 assert.equal(reviewedStandardPayload({...request,preview:'My medical record'},source),false);
});
test('consent and trusted standard route proof are required before mailbox read; canonical excerpt checked',async()=>{
 const contextKey=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(9),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 let reads=0;
 const policy={allowed:true,policy:requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD),reviewedStandardAllowed:true,providerPrivacy:{verified:true,mode:'standard',store:false,maxAbuseMonitoringDays:30,endpoint:'/v1/responses',model:'gpt-6-luna',ownerId:owner}};
 const selection={profile:'z',provider:'outlook',connectionId:cid,messageId:'synthetic-message',folder:'inbox',sender:'sender@example.test',targets:['reply@example.test']};
 const run=patch=>createSelectedReplyContext({session:'fixture',selection,request,deadline:Date.now()+14000,contextKey,signal:new AbortController().signal,privacyMode:REVIEWED_STANDARD,privacyConsent:REVIEWED_CONSENT,authorizeProfile:async()=>({id:owner,sessionId:sid}),getPolicy:async()=>policy,snapshot:async p=>{reads++;const m={profile:'z',accountKey:JSON.stringify(['z','outlook',cid]),kind:p.kind};if(p.kind==='mail-detail')return {...m,folder:'inbox',detail:{id:selection.messageId,body:source,bodyFormat:'text',bodyTruncated:false}};if(p.kind==='mail-identity')return {...m,address:selection.sender,capabilities:{send:true}};return {...m,messageId:selection.messageId,folder:'inbox',targets:selection.targets}},...patch});
 assert.equal(await run({privacyConsent:undefined}),null);assert.equal(reads,0);
 policy.providerPrivacy.mode='zero_data_retention';assert.equal(await run(),null);assert.equal(reads,0);
 policy.providerPrivacy.mode='standard';const x=await run();assert.ok(x);assert.equal(x.request.untrusted.message,request.untrusted.message);
 assert.equal((await x.verifyContext()).allowed,true);
 policy.reviewedStandardAllowed=false;assert.equal((await x.verifyContext()).allowed,false);
});
