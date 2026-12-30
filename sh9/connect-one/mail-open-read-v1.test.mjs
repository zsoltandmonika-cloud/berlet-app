import test from 'node:test';
import assert from 'node:assert/strict';
import {markOpenedMail} from './mail-open-read-v1.mjs';
function fixture(overrides={}){
 const calls=[],connection={provider:'outlook',status:'active',connectionId:'test'};
 const api={async mailIdentity(p,c,o){calls.push(['identity',p,c,o]);return {address:'fixture@example.com',capabilities:{markRead:true}}},async mailAction(p,c,o){calls.push(['action',p,c,o]);return {action:'mark-read',accepted:true}}};
 return {calls,args:{api,profile:'m',connection,detail:{id:'fixture',unread:true},folder:'inbox',enabled:true,...overrides}};
}
test('explicit unread opens write only the existing mark-read operation in each provider',async()=>{
 for(const provider of ['outlook','m365','gmail']){
  const {calls,args}=fixture();args.connection.provider=provider;if(provider==='gmail')args.folder=undefined;
  assert.equal(await markOpenedMail(args),'read');assert.equal(calls.length,2);
  assert.equal(calls[1][1],'m');assert.equal(calls[1][2],args.connection);
  assert.deepEqual(calls[1][3].mailAction,{action:'mark-read',confirmed:true,expectedSender:'fixture@example.com',messageId:'fixture',...(provider==='gmail'?{}:{folder:'inbox'}),isRead:true});
 }
});
test('already read, disabled, drafts, unsupported folder and provider never write',async()=>{
 for(const overrides of [{enabled:false},{detail:{id:'fixture',unread:false}},{folder:'drafts'},{folder:'id:custom'},{connection:{provider:'unknown'}},{connection:{provider:'gmail'},folder:undefined,gmailLabel:'DRAFT'}]){
  const {calls,args}=fixture(overrides);assert.equal(await markOpenedMail(args),'skipped');assert.equal(calls.length,0);
 }
});
test('missing permission, rejected write and unknown receipt do not fake a read',async()=>{
 let f=fixture();f.args.api.mailIdentity=async()=>({address:'fixture@example.com',capabilities:{markRead:false}});assert.equal(await markOpenedMail(f.args),'unavailable');assert.equal(f.calls.length,0);
 f=fixture();f.args.api.mailAction=async()=>{throw Error('provider_permission_denied')};assert.equal(await markOpenedMail(f.args),'unconfirmed');
 f=fixture();f.args.api.mailAction=async()=>({action:'mark-read',accepted:false});assert.equal(await markOpenedMail(f.args),'unconfirmed');
 f=fixture();f.args.api.mailIdentity=async()=>{throw Error('session_changed')};await assert.rejects(markOpenedMail(f.args),/session_changed/);
});
test('profile/navigation cancellation while identity is pending prevents a late write',async()=>{
 const ctl=new AbortController(),f=fixture({signal:ctl.signal});let resolve;
 f.args.api.mailIdentity=()=>new Promise(r=>{resolve=r});
 const pending=markOpenedMail(f.args);ctl.abort();assert.equal(await pending,'cancelled');
 resolve({address:'fixture@example.com',capabilities:{markRead:true}});await Promise.resolve();assert.equal(f.calls.length,0);
});
test('timeout preserves unread state and prevents late identity from writing',async()=>{
 const f=fixture({timeoutMs:10});let resolve;f.args.api.mailIdentity=()=>new Promise(r=>{resolve=r});
 assert.equal(await markOpenedMail(f.args),'unconfirmed');resolve({address:'fixture@example.com',capabilities:{markRead:true}});await Promise.resolve();assert.equal(f.calls.length,0);
});
test('profile change between identity and write is fail closed',async()=>{
 let active=true;const f=fixture({isActive:()=>active});f.args.api.mailIdentity=async()=>{active=false;return {address:'fixture@example.com',capabilities:{markRead:true}}};
 assert.equal(await markOpenedMail(f.args),'cancelled');assert.equal(f.calls.length,0);
});
