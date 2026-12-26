import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createProviderTokenClient} from './provider-token-client.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
import {createTokenEnvelope} from './token-envelope.mjs';
import {accountKey} from '../account-model.mjs';
const scopes=['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/calendar.readonly'];
const initial={accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresAt:1000,scopes};
const renewed={...initial,accessToken:'renewed-access',refreshToken:'rotated-refresh',expiresAt:3600000};
const regs=Object.fromEntries(['gmail','outlook','m365'].map(p=>[p,{clientId:'fixture-id',clientSecret:'fixture-secret',redirectUri:'https://example.invalid/callback'}]));
function response(data,status=200){return {ok:status<300,status,json:async()=>data}}
test('provider refresh uses fixed endpoint and server credentials, preserves omitted refresh token',async()=>{
 let req;
 const c=createProviderTokenClient({registrations:regs,now:()=>0,fetcher:async(url,opts)=>{req={url,opts};return response({access_token:'new',token_type:'Bearer',expires_in:3600})}});
 const g=await c.refresh({provider:'gmail',grant:initial});
 assert.equal(req.url,'https://oauth2.googleapis.com/token');assert.equal(req.opts.redirect,'error');assert.equal(new URLSearchParams(req.opts.body).get('grant_type'),'refresh_token');assert.equal(g.refreshToken,initial.refreshToken);assert.deepEqual(g.scopes,scopes);assert.equal(g.expiresAt,3600000);
});
test('Microsoft provider refresh replaces rotating token',async()=>{
 const c=createProviderTokenClient({registrations:regs,now:()=>0,fetcher:async(url)=>{assert.match(url,/\/organizations\/oauth2\/v2\.0\/token$/);return response({access_token:'new',refresh_token:'new-refresh',token_type:'bearer',expires_in:3600,scope:'Mail.Read Calendars.Read'})}});
 const g=await c.refresh({provider:'m365',grant:{...initial,scopes:['mail.read','calendars.read']}});
 assert.equal(g.refreshToken,'new-refresh');assert.deepEqual(g.scopes,['mail.read','calendars.read']);
});
test('provider refresh rejects lost scope, expanded scope and invalid grant',async()=>{
 for(const [data,status,error] of [
  [{access_token:'new',token_type:'bearer',expires_in:3600,scope:scopes[0]},200,/reauthentication_required/],
  [{access_token:'new',token_type:'bearer',expires_in:3600,scope:scopes.join(' ')+' extra'},200,/unexpected_scope_expansion/],
  [{error:'invalid_grant',error_description:'do not expose'},400,/reauthentication_required/]
 ]){
  const c=createProviderTokenClient({registrations:regs,fetcher:async()=>response(data,status)});
  await assert.rejects(c.refresh({provider:'gmail',grant:initial}),error);
 }
});
test('exchange checks registration binding and ignores caller endpoint',async()=>{
 let count=0;const c=createProviderTokenClient({registrations:regs,fetcher:async(url)=>{count++;assert.equal(url,'https://oauth2.googleapis.com/token');return response({access_token:'new',token_type:'Bearer',expires_in:3600})}});
 const args={provider:'gmail',clientId:'fixture-id',redirectUri:regs.gmail.redirectUri,verifier:'a'.repeat(43),code:'fixture',endpoint:'https://evil.invalid'};
 await assert.rejects(c.exchange({...args,redirectUri:'https://evil.invalid'}),/invalid_exchange_binding/);assert.equal(count,0);
 await c.exchange(args);assert.equal(count,1);
});
function fixture({expiresAt=1000,refreshError,saveError}={}){
 const context={ownerId:'owner',profile:'z',provider:'gmail',issuer:'issuer',subject:'subject'};
 const envelope=createTokenEnvelope({keys:{k:Buffer.alloc(32,7)},activeKeyId:'k'});
 let row={...context,connectionId:'c',status:'active',envelope:envelope.seal(context,{...initial,expiresAt})},refreshes=0,saves=0,tail=Promise.resolve();
 const repository={withConnectionLock:async(filter,fn)=>{
  const previous=tail;let unlock;tail=new Promise(resolve=>{unlock=resolve});await previous;
  try{return await fn({read:async()=>row,saveEnvelope:async(value)=>{if(saveError)throw Error('save_failed');saves++;row={...row,envelope:value}},markReauthenticationRequired:async()=>{row={...row,status:'reauthentication_required'}}})}finally{unlock()}
 }};
 const broker=createConnectionBroker({authorizeProfile:async(session,profile)=>session?.owner&&session.profile===profile?{id:session.owner}:null,repository,envelope,tokenClient:{refresh:async()=>{refreshes++;if(refreshError)throw Error(refreshError);return renewed}},now:()=>0});
 return {broker,get row(){return row},get refreshes(){return refreshes},get saves(){return saves},envelope,context};
}
const args={session:{owner:'owner',profile:'z'},profile:'z',provider:'gmail',connectionId:'c'};
test('fresh token is returned without refresh and never includes refresh secret',async()=>{
 const f=fixture({expiresAt:3600000});const g=await f.broker.grant(args);
 assert.equal(g.accountKey,accountKey('z','gmail','c'));assert.equal(g.accessToken,initial.accessToken);assert.equal('refreshToken' in g,false);assert.equal(f.refreshes,0);
});
test('concurrent grants rotate only once under lock and persist before return',async()=>{
 const f=fixture();const results=await Promise.all([f.broker.grant(args),f.broker.grant(args)]);
 assert.equal(f.refreshes,1);assert.equal(f.saves,1);assert.ok(results.every(g=>g.accessToken===renewed.accessToken));assert.equal(f.envelope.open(f.context,f.row.envelope).refreshToken,renewed.refreshToken);
});
test('foreign profile, owner or connection cannot decrypt or refresh',async()=>{
 const f=fixture();
 for(const bad of [{...args,profile:'m'},{...args,session:{owner:'other',profile:'z'}},{...args,connectionId:'other'}])await assert.rejects(f.broker.grant(bad),/unauthorized_profile|connection_not_found/);
 assert.equal(f.refreshes,0);
});
test('invalid grant marks reauthentication, transient error leaves connection active',async()=>{
 const f=fixture({refreshError:'reauthentication_required'});await assert.rejects(f.broker.grant(args),/reauthentication_required/);assert.equal(f.row.status,'reauthentication_required');await assert.rejects(f.broker.grant(args),/reauthentication_required/);assert.equal(f.refreshes,1);
 const t=fixture({refreshError:'token_endpoint_unavailable'});await assert.rejects(t.broker.grant(args),/token_endpoint_unavailable/);assert.equal(t.row.status,'active');
});
test('storage failure blocks return of rotated token',async()=>{
 const f=fixture({saveError:true});await assert.rejects(f.broker.grant(args),/save_failed/);assert.equal(f.saves,0);
});
