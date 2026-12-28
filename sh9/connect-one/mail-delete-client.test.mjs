import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectOneClient} from './live-client.mjs';
import {accountKey} from './account-model.mjs';

const connectionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const address='fixture@example.com';
const session={accessToken:'header.payload.signature',ownerId:'owner-fixture',sessionId:'session-fixture'};

function harness({provider='gmail',mailWriteEnabled=false,mailDeleteEnabled=false}={}){
 const calls=[];
 const getSession=async()=>({...session});
 const fetcher=async(_url,options)=>{
  const body=JSON.parse(options.body);
  calls.push(body);
  const key=accountKey(body.profile,body.provider,body.connectionId);
  if(body.kind==='mail-identity')return new Response(JSON.stringify({
   profile:body.profile,accountKey:key,kind:'mail-identity',address,
   capabilities:{send:mailWriteEnabled,markRead:mailWriteEnabled,delete:mailDeleteEnabled}
  }),{status:200,headers:{'content-type':'application/json'}});
  if(body.kind==='mail-action')return new Response(JSON.stringify({
   profile:body.profile,accountKey:key,kind:'mail-action',
   result:{action:body.mailAction.action,accepted:true}
  }),{status:200,headers:{'content-type':'application/json'}});
  return new Response(JSON.stringify({error:'unexpected_fixture_request'}),{status:400,headers:{'content-type':'application/json'}});
 };
 const api=createConnectOneClient({
  apiOrigin:'https://fixture.invalid',
  callbackUrl:'https://fixture.invalid/callback',
  getSession,fetcher,mailWriteEnabled,mailDeleteEnabled
 });
 const connection={profile:'m',provider,connectionId,status:'active'};
 const deleteAction={action:'delete',confirmed:true,expectedSender:address,messageId:'original123',...(provider==='gmail'?{}:{folder:'inbox'})};
 return {api,connection,deleteAction,calls};
}

for(const provider of ['gmail','outlook']){
 test(provider+' delete-only client permits recoverable delete without enabling other writes',async()=>{
  const {api,connection,deleteAction,calls}=harness({provider,mailWriteEnabled:false,mailDeleteEnabled:true});
  const identity=await api.mailIdentity('m',connection);
  assert.equal(identity.address,address);
  assert.deepEqual(identity.capabilities,{send:false,markRead:false,delete:true});
  assert.deepEqual(await api.mailAction('m',connection,{mailAction:deleteAction}),{action:'delete',accepted:true});
  for(const action of ['send','reply','forward','mark-read']){
   await assert.rejects(api.mailAction('m',connection,{mailAction:{action,confirmed:true}}),/mail_write_disabled/);
  }
  assert.deepEqual(calls.map(x=>x.kind),['mail-identity','mail-action']);
  assert.equal(calls[1].mailAction.action,'delete');
 });

 test(provider+' general mail-write permission does not implicitly enable delete',async()=>{
  const {api,connection,deleteAction,calls}=harness({provider,mailWriteEnabled:true,mailDeleteEnabled:false});
  const identity=await api.mailIdentity('m',connection);
  assert.equal(identity.capabilities.send,true);
  assert.equal(identity.capabilities.delete,false);
  await assert.rejects(api.mailAction('m',connection,{mailAction:deleteAction}),/mail_write_disabled/);
  assert.deepEqual(await api.mailAction('m',connection,{mailAction:{action:'send',confirmed:true}}),{action:'send',accepted:true});
  assert.deepEqual(calls.map(x=>x.kind),['mail-identity','mail-action']);
 });
}

test('mail identity remains closed when neither write nor delete is enabled',async()=>{
 const {api,connection}=harness({mailWriteEnabled:false,mailDeleteEnabled:false});
 await assert.rejects(api.mailIdentity('m',connection),/mail_write_disabled/);
});
