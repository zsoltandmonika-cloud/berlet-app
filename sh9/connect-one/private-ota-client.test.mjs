import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPrivateOtaOffer,projectPrivateOtaTicket,requestPrivateOtaTicket} from './private-ota-client.mjs';
const offer={request:'11111111-1111-4111-8111-111111111111',profile:'z',proofHash:'a'.repeat(64),installedCode:76};
const ticket={applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,size:16000000,sha256:'b'.repeat(64),ticket:'A'.repeat(43),expiresAt:61000};
test('exact native owner, offer and newer release only',()=>{
 assert.deepEqual(projectPrivateOtaOffer(offer,'z'),offer);
 for(const x of [{...offer,profile:'m'},{...offer,proof:'secret'},{...offer,installedCode:'76'}])assert.equal(projectPrivateOtaOffer(x,'z'),null);
 assert.deepEqual(projectPrivateOtaTicket(ticket,offer,1000),ticket);
 for(const x of [{...ticket,downloadUrl:'https://public.invalid'},{...ticket,versionCode:76},{...ticket,expiresAt:1000},{...ticket,applicationId:'other'},{...ticket,size:1}])assert.equal(projectPrivateOtaTicket(x,offer,1000),null);
});
test('fixed POST endpoint with authenticated JWT, no native proof or URL ticket',async()=>{
 let captured;
 const r=await requestPrivateOtaTicket({offer,session:{accessToken:'valid.fixture.jwt'},fetcher:async(url,opts)=>{captured={url,opts};return {ok:true,text:async()=>JSON.stringify(ticket)}}});
 assert.deepEqual(r,ticket);
 assert.equal(captured.url,'https://sho-connect-one.duckdns.org/connect-one/v1/private-ota-ticket');
 assert.equal(captured.opts.redirect,'error');assert.equal(captured.opts.credentials,'omit');
 assert.deepEqual(JSON.parse(captured.opts.body),{profile:'z',proofHash:offer.proofHash,installedCode:76});
 await assert.rejects(requestPrivateOtaTicket({offer,session:{accessToken:'widget-secret'},fetcher:async()=>{throw Error('unexpected')}}),/authentication_required/);
});
