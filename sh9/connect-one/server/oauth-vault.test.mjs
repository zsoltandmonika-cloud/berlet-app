import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createOAuthCore} from './oauth-core.mjs';
import {createTokenEnvelope} from './token-envelope.mjs';
const context={ownerId:'owner-fixture',profile:'z',provider:'gmail',issuer:'https://accounts.google.com',subject:'subject-fixture'};
const scopes='https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/calendar.readonly';
const grant={accessToken:'synthetic-access',refreshToken:'synthetic-refresh',expiresAt:100000,scopes:scopes.split(' ')};
const envelope=()=>createTokenEnvelope({keys:{k1:Buffer.alloc(32,7),k2:Buffer.alloc(32,8)},activeKeyId:'k1'});
test('vault round-trip with unique nonce and no plaintext fields',()=>{
 const v=envelope(),a=v.seal(context,grant),b=v.seal(context,grant);
 assert.deepEqual(v.open(context,a),grant);assert.notEqual(a.iv,b.iv);assert.notEqual(a.ciphertext,b.ciphertext);assert.equal(JSON.stringify(a).includes(grant.refreshToken),false);
});
test('ciphertext bound to owner, profile, provider, issuer and subject',()=>{
 const v=envelope(),a=v.seal(context,grant);
 for(const patch of [{ownerId:'other'},{profile:'m'},{provider:'outlook'},{issuer:'other'},{subject:'other'}])assert.throws(()=>v.open({...context,...patch},a),/vault_authentication_failed/);
});
test('tampering and unknown keys fail closed; rotation keeps old ciphertext readable',()=>{
 const v=envelope(),a=v.seal(context,grant),raw=Buffer.from(a.ciphertext,'base64url');raw[0]^=1;
 assert.throws(()=>v.open(context,{...a,ciphertext:raw.toString('base64url')}),/vault_authentication_failed/);
 assert.throws(()=>v.open(context,{...a,keyId:'missing'}),/vault_key_unavailable/);
 const rotated=createTokenEnvelope({keys:{k1:Buffer.alloc(32,7),k2:Buffer.alloc(32,8)},activeKeyId:'k2'});
 assert.deepEqual(rotated.open(context,a),grant);assert.equal(rotated.seal(context,grant).keyId,'k2');
});
function setup(overrides={}){
 let time=0,exchanges=0,saved=null;const rows=new Map();
 const core=createOAuthCore({
  registrations:Object.fromEntries(['gmail','outlook','m365'].map(provider=>[provider,{clientId:'fixture-'+provider,redirectUri:'https://example.invalid/callback'}])),
  transactions:{put:async(k,v)=>rows.set(k,v),take:async(k,b)=>{const v=rows.get(k);if(!v||v.ownerId!==b.ownerId||v.sessionId!==b.sessionId||v.profile!==b.profile||v.provider!==b.provider||v.expiresAt<=b.now)return null;rows.delete(k);return v}},
  authorizeProfile:async(session,profile)=>session?.owner&&session.profile===profile?{id:session.owner,sessionId:session.sid}:null,
  exchange:async()=>{exchanges++;return {...grant,scope:scopes,idToken:'synthetic-id'}},
  verifyIdentity:async()=>({issuer:context.issuer,subject:context.subject}),
  vault:{save:async(v)=>{saved=v;return {connectionId:'fixture-connection'}}},
  now:()=>time,...overrides
 });
 return {core,rows,get exchanges(){return exchanges},get saved(){return saved},setTime:v=>{time=v}};
}
const session={owner:'owner-fixture',sid:'session-1',profile:'z'};
const input={session,profile:'z',provider:'gmail'};
async function start(f,p=input){const {authorizationUrl}=await f.core.begin(p);return new URL(authorizationUrl)}
test('Google authorization URL uses offline access, PKCE S256 and random nonce/state',async()=>{
 const f=setup(),u=await start(f);const state=u.searchParams.get('state'),tx=f.rows.get(createHash('sha256').update(state).digest('base64url'));
 assert.equal(u.origin,'https://accounts.google.com');assert.equal(u.searchParams.get('access_type'),'offline');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('nonce'),tx.nonce);assert.equal(u.searchParams.get('code_challenge'),createHash('sha256').update(tx.verifier).digest('base64url'));assert.equal(f.rows.has(state),false);
});
test('Outlook consumer and Microsoft 365 organizational authorities are separate',async()=>{
 const f=setup();for(const [provider,tenant] of [['outlook','consumers'],['m365','organizations']]){const u=await start(f,{...input,provider});assert.equal(u.pathname,'/'+tenant+'/oauth2/v2.0/authorize');assert.ok(u.searchParams.get('scope').includes('offline_access'))}
});
test('callback returns connection metadata, not tokens; state consumed exactly once',async()=>{
 const f=setup(),u=await start(f),p={...input,state:u.searchParams.get('state'),code:'fixture-code'};
 assert.deepEqual(await f.core.complete(p),{connectionId:'fixture-connection',provider:'gmail',profile:'z'});assert.equal(f.saved.refreshToken,grant.refreshToken);await assert.rejects(f.core.complete(p),/invalid_or_expired_state/);assert.equal(f.exchanges,1);
});
test('cross-profile, cross-session, cross-provider and expired callbacks never exchange codes',async()=>{
 const f=setup(),u=await start(f),p={...input,state:u.searchParams.get('state'),code:'fixture-code'};
 for(const patch of [{profile:'m',session:{...session,profile:'m'}},{session:{...session,sid:'session-2'}},{provider:'outlook'}])await assert.rejects(f.core.complete({...p,...patch}),/invalid_or_expired_state/);
 f.setTime(600001);await assert.rejects(f.core.complete(p),/invalid_or_expired_state/);assert.equal(f.exchanges,0);
});
test('missing permission, refresh token or verified identity prevents storage',async()=>{
 for(const patch of [{exchange:async()=>({...grant,scope:'openid',idToken:'fake'})},{exchange:async()=>({...grant,refreshToken:'',scope:scopes,idToken:'fake'})},{verifyIdentity:async()=>null}]){
  const f=setup(patch),u=await start(f);await assert.rejects(f.core.complete({...input,state:u.searchParams.get('state'),code:'fixture-code'}),/insufficient_granted_scopes|incomplete_token_grant|unverified_provider_identity/);assert.equal(f.saved,null);
 }
});
test('unauthorized profile cannot start an OAuth transaction',async()=>{
 const f=setup();await assert.rejects(f.core.begin({...input,profile:'m'}),/unauthorized_profile/);assert.equal(f.rows.size,0);
});

test('Gmail delete consent requests gmail.modify even when mark-read is disabled',async()=>{
 const registration={gmail:{clientId:'fixture-gmail',redirectUri:'https://example.invalid/callback',mailWrite:true,markRead:false,mailDelete:true}};
 const modify='https://www.googleapis.com/auth/gmail.modify';
 const f=setup({registrations:registration}),u=await start(f);
 assert.ok(u.searchParams.get('scope').split(' ').includes(modify));
 await assert.rejects(f.core.complete({...input,state:u.searchParams.get('state'),code:'fixture-code'}),/insufficient_granted_scopes/);
 assert.equal(f.saved,null);
 const h=setup({registrations:{gmail:{...registration.gmail,mailDelete:false}}}),v=await start(h);
 assert.equal(v.searchParams.get('scope').split(' ').includes(modify),false);
});
test('Gmail send consent is opt-in and incomplete write consent never replaces prior grant',async()=>{
 const registration={gmail:{clientId:'fixture-gmail',redirectUri:'https://example.invalid/callback',mailWrite:true}};
 const send='https://www.googleapis.com/auth/gmail.send';
 const f=setup({registrations:registration}),u=await start(f);
 assert.ok(u.searchParams.get('scope').split(' ').includes(send));
 await assert.rejects(f.core.complete({...input,state:u.searchParams.get('state'),code:'fixture-code'}),/insufficient_granted_scopes/);assert.equal(f.saved,null);
 const g=setup({registrations:registration,exchange:async()=>({...grant,scope:scopes+' '+send,idToken:'synthetic-id'})}),v=await start(g);
 await g.core.complete({...input,state:v.searchParams.get('state'),code:'fixture-code'});assert.ok(g.saved.scopes.includes(send));
 const plain=setup(),w=await start(plain);assert.equal(w.searchParams.get('scope').split(' ').includes(send),false);
});


test('Gmail modify consent is separately opt-in and accepts equivalent Google scope grant',async()=>{
 const send='https://www.googleapis.com/auth/gmail.send',modify='https://www.googleapis.com/auth/gmail.modify';
 const registration={gmail:{clientId:'fixture-gmail',redirectUri:'https://example.invalid/callback',mailWrite:true,markRead:true}};
 const f=setup({registrations:registration,exchange:async()=>({...grant,scope:scopes+' '+send,idToken:'synthetic-id'})}),u=await start(f);
 assert.ok(u.searchParams.get('scope').split(' ').includes(modify));
 await assert.rejects(f.core.complete({...input,state:u.searchParams.get('state'),code:'fixture-code'}),/insufficient_granted_scopes/);assert.equal(f.saved,null);
 const g=setup({registrations:registration,exchange:async()=>({...grant,scope:'https://www.googleapis.com/auth/calendar.readonly '+modify,idToken:'synthetic-id'})}),v=await start(g);
 await g.core.complete({...input,state:v.searchParams.get('state'),code:'fixture-code'});assert.ok(g.saved.scopes.includes(modify));
 const h=setup({registrations:{gmail:{...registration.gmail,markRead:false}}}),w=await start(h);
 assert.equal(w.searchParams.get('scope').split(' ').includes(modify),false);
});

test('Gmail delete-only consent requests gmail.modify without gmail.send',async()=>{
 const registration={gmail:{clientId:'fixture-gmail',redirectUri:'https://example.invalid/callback',mailWrite:false,mailDelete:true,markRead:false}};
 const modify='https://www.googleapis.com/auth/gmail.modify',send='https://www.googleapis.com/auth/gmail.send';
 const f=setup({registrations:registration}),u=await start(f);
 const scopes=u.searchParams.get('scope').split(' ');
 assert.ok(scopes.includes(modify));assert.equal(scopes.includes(send),false);
});
test('Outlook and M365 delete-only consent requests Mail.ReadWrite without Mail.Send',async()=>{
 for(const provider of ['outlook','m365']){
  const registration={[provider]:{clientId:'fixture-'+provider,redirectUri:'https://example.invalid/callback',mailWrite:false,mailDelete:true}};
  const f=setup({registrations:registration}),u=await start(f,{...input,provider});
  const scopes=u.searchParams.get('scope').toLowerCase().split(' ');
  assert.ok(scopes.includes('mail.readwrite'));assert.equal(scopes.includes('mail.send'),false);
 }
});
