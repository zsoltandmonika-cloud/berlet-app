import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {createOidcVerifier} from './oidc-verifier.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const pub={...publicKey.export({format:'jwk'}),kid:'fixture-key',alg:'RS256',use:'sig'};
const consumer='9188040d-6c67-4c5b-b112-36a304b66dad',tenant='12345678-1234-1234-1234-123456789abc';
const issuer=tid=>'https://login.microsoftonline.com/'+tid+'/v2.0';
const at='fixture-access',time=1760000000;
const claims={iss:'https://accounts.google.com',aud:'fixture-client',sub:'fixture-subject',nonce:'fixture-nonce',iat:time-10,exp:time+3600,at_hash:createHash('sha256').update(at).digest().subarray(0,16).toString('base64url')};
function token(c=claims,header={alg:'RS256',kid:'fixture-key'}){
 const part=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const signed=part(header)+'.'+part(c);return signed+'.'+sign('RSA-SHA256',Buffer.from(signed),privateKey).toString('base64url');
}
const input={provider:'gmail',clientId:'fixture-client',nonce:'fixture-nonce',accessToken:at};
function fixture({list,allowedM365Tenants=[tenant]}={}){
 const urls=[];
 const verifier=createOidcVerifier({now:()=>time*1000,allowedM365Tenants,fetcher:async(url,options)=>{
  urls.push(url);assert.equal(options.redirect,'error');
  return {ok:true,json:async()=>({keys:list??[url.includes('googleapis')?pub:{...pub,issuer:'https://login.microsoftonline.com/{tenantid}/v2.0'}]})};
 }});
 return {verifier,urls};
}
test('Google signed identity, canonical issuer, access-token binding and fixed key endpoint',async()=>{
 const f=fixture();assert.deepEqual(await f.verifier({...input,idToken:token({...claims,iss:'accounts.google.com'})}),{issuer:'https://accounts.google.com',subject:claims.sub});
 assert.deepEqual(f.urls,['https://www.googleapis.com/oauth2/v3/certs']);
});
test('Reject bad issuer, audience, nonce, expiry, azp and access-token hash',async()=>{
 const f=fixture();
 for(const patch of [{iss:'https://evil.invalid'},{aud:'other'},{nonce:'other'},{exp:time},{azp:'other'},{at_hash:'other'}])await assert.rejects(f.verifier({...input,idToken:token({...claims,...patch})}),/unverified_provider_identity/);
 assert.equal(f.urls.length,0);
});
test('Reject tampered signature and algorithm substitution',async()=>{
 const f=fixture(),parts=token().split('.');const raw=Buffer.from(parts[2],'base64url');raw[0]^=1;parts[2]=raw.toString('base64url');
 await assert.rejects(f.verifier({...input,idToken:parts.join('.')}),/unverified_provider_identity/);
 await assert.rejects(f.verifier({...input,idToken:token(claims,{alg:'none',kid:'fixture-key'})}),/unverified_provider_identity/);
});
test('Microsoft personal and explicitly authorized enterprise tenant are distinct',async()=>{
 const f=fixture();
 for(const [provider,tid] of [['outlook',consumer],['m365',tenant]]){
  const c={...claims,iss:issuer(tid),tid,ver:'2.0'};
  assert.deepEqual(await f.verifier({...input,provider,idToken:token(c)}),{issuer:issuer(tid),subject:claims.sub});
 }
 assert.deepEqual(f.urls,['https://login.microsoftonline.com/common/discovery/v2.0/keys']);
});
test('Reject unapproved corporate tenant and mismatched issuer or key issuer',async()=>{
 const c={...claims,iss:issuer(tenant),tid:tenant,ver:'2.0'};
 await assert.rejects(fixture({allowedM365Tenants:[]}).verifier({...input,provider:'m365',idToken:token(c)}),/unverified_provider_identity/);
 await assert.rejects(fixture().verifier({...input,provider:'outlook',idToken:token(c)}),/unverified_provider_identity/);
 await assert.rejects(fixture({list:[{...pub,issuer:issuer(consumer)}]}).verifier({...input,provider:'m365',idToken:token(c)}),/unverified_provider_identity/);
});
test('Unknown signing key triggers one refresh only, then denial',async()=>{
 const f=fixture({list:[]});await assert.rejects(f.verifier({...input,idToken:token()}),/unverified_provider_identity/);assert.equal(f.urls.length,2);
});
