import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectOneClient} from '../../connect-one/live-client.mjs';
import {createReplyGateway} from '../../connect-one/mail-reply-gateway.mjs';
import {LIVE_CONFIG} from '../../connect-one/live-config.mjs';
const scope={profile:'z',ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',provider:'outlook',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',folder:'inbox',messageId:'synthetic-message',sender:'sender@example.test',targets:['reply@example.test']};
const input={message:'Egyeztethetjük a találkozó napirendjét?',instruction:'Köszönd meg, és kérd el a napirendet.',language:'hu',tone:'neutral',length:'brief'};
function fixture({enabled=true,transport=true,busy=false,swapBefore=false,swapAfter=false,malformed=false}={}){
 let calls=0,reads=0;
 // This fixture intentionally tests the ZDR wire contract without standard-mode consent.
 const config={...LIVE_CONFIG,mailAssistedReplyEnabled:enabled,mailAssistedReplyServerTransport:transport,mailAssistedReplyPrivacyMode:'zero_data_retention'};
 const api=createConnectOneClient({...config,getSession:async()=>({accessToken:'fixture.jwt',ownerId:scope.ownerId,sessionId:swapBefore||swapAfter&&reads++>0?'dddddddd-dddd-4ddd-8ddd-dddddddddddd':scope.sessionId}),fetcher:async(url,o)=>{
  calls++;assert.equal(url,config.apiOrigin+'/connect-one/v1/smart-answer');assert.equal(o.headers.Authorization,'Bearer fixture.jwt');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');
  const b=JSON.parse(o.body);assert.deepEqual(Object.keys(b).sort(),['deadline','profile','request','selection']);assert.equal(b.profile,'z');
  assert.equal(b.selection.messageId,scope.messageId);assert.equal(b.selection.sender,scope.sender);
  assert.doesNotMatch(JSON.stringify(b),/ownerId|sessionId|accessToken|mailConsent|creditUse/);
  if(busy)return Response.json({ok:false,code:'busy'},{status:409});
  return Response.json({ok:true,response:{version:b.request.version,requestId:b.request.requestId,draft:'Köszönöm! Elküldenéd kérlek a találkozó napirendjét?',missingFacts:[],...(malformed?{send:true}:{})}});
 }});
 const gateway=createReplyGateway({config,currentBinding:()=>scope,billingMode:'existing_pool',serverDraft:api.smartAnswer});
 return {run:()=>gateway.generate(input,new AbortController().signal),calls:()=>calls};
}
test('PWA existing authenticated client calls one draft-only operation and independently validates HU response',async()=>{
 const x=fixture();assert.equal((await x.run()).draft,'Köszönöm! Elküldenéd kérlek a találkozó napirendjét?');assert.equal(x.calls(),1);
});
test('disabled and stale session before POST never transmit; late session changes discard result',async()=>{
 for(const option of [{enabled:false},{transport:false},{swapBefore:true}]){
  const x=fixture(option);await assert.rejects(x.run());assert.equal(x.calls(),0);
 }
 const x=fixture({swapAfter:true});await assert.rejects(x.run(),/reply_mismatch/);assert.equal(x.calls(),1);
});
test('busy is explicit without retries; malformed response rejected',async()=>{
 const x=fixture({busy:true});await assert.rejects(x.run(),/busy/);assert.equal(x.calls(),1);
 const y=fixture({malformed:true});await assert.rejects(y.run());assert.equal(y.calls(),1);
});
