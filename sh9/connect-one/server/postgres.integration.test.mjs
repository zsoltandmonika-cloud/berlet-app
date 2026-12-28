import {createDepartureStore} from './departure-store.mjs';
import {departureReceiptKey} from './departure-worker.mjs';
import {createMailNotificationStore} from './mail-notification-store.mjs';
// Real disposable PostgreSQL integration test. Never point at production.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createTokenEnvelope} from './token-envelope.mjs';
import {createPostgresRepository} from './postgres-repository.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
import {createConnectOneService} from './service.mjs';
const url=process.env.CONNECT_ONE_TEST_DATABASE_URL;
const pgModule=process.env.CONNECT_ONE_PG_MODULE;
if(!url||!pgModule)throw Error('disposable PostgreSQL test configuration required');
const {Pool}=await import(pgModule);
const pool=new Pool({connectionString:url,max:5});
const envelope=createTokenEnvelope({keys:{test:Buffer.alloc(32,7)},activeKeyId:'test'});
const stores=createPostgresRepository({pool,envelope});
const scopes=['https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/calendar.readonly'];
const identity={ownerId:'fixture-owner',profile:'z',provider:'gmail',issuer:'fixture-issuer',subject:'fixture-subject'};
const grant={accessToken:'fixture-access',refreshToken:'fixture-refresh',expiresAt:Date.now()+1000,scopes};
const hash=()=>randomBytes(32).toString('base64url');
function transaction(patch={}){return {ownerId:identity.ownerId,sessionId:'fixture-session',profile:'z',provider:'gmail',verifier:hash(),nonce:hash(),redirectUri:'https://example.invalid/callback',clientId:'fixture-client',expiresAt:Date.now()+600000,...patch}}
const takeArgs={ownerId:identity.ownerId,sessionId:'fixture-session',profile:'z',provider:'gmail',now:Date.now()};
const session={owner:identity.ownerId,profile:'z'};
const authorizeProfile=async(s,p)=>s?.profile===p?{id:s.owner}:null;
test('real PostgreSQL transaction isolation and durable credential lifecycle',async t=>{
 try{
  await t.test('database uses restricted role, RLS enforced, no superuser or bypass',async()=>{
   const r=await pool.query('SELECT current_user AS role,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
   assert.equal(r.rows[0].role,'sho_connect_one_broker_test');
   assert.equal(r.rows[0].rolsuper,false);assert.equal(r.rows[0].rolbypassrls,false);
   const p=await pool.query("SELECT relrowsecurity,relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sho_connect_one_private' AND c.relname IN ('oauth_transactions','connections')");
   assert.equal(p.rows.length,2);assert.ok(p.rows.every(x=>x.relrowsecurity&&x.relforcerowsecurity));
  });
  await t.test('atomic callback consumption; wrong profile cannot steal state',async()=>{
   const key=hash(),tx=transaction();await stores.transactions.put(key,tx);
   assert.equal(await stores.transactions.take(key,{...takeArgs,profile:'m'}),null);
   const result=await Promise.all([stores.transactions.take(key,takeArgs),stores.transactions.take(key,takeArgs)]);
   assert.equal(result.filter(Boolean).length,1);assert.equal(result.find(Boolean).verifier,tx.verifier);
  });
  await t.test('expired OAuth state cannot be consumed and is purgeable',async()=>{
   const key=hash();await stores.transactions.put(key,transaction({expiresAt:Date.now()-1}));
   assert.equal(await stores.transactions.take(key,{...takeArgs,now:0}),null);assert.ok(await stores.transactions.purgeExpired()>=1);
  });
  const a=await stores.vault.save({...identity,...grant});
  await t.test('upsert retains stable connection ID and persists only ciphertext',async()=>{
   const duplicate=await stores.vault.save({...identity,...grant});assert.equal(duplicate.connectionId,a.connectionId);
   const r=await pool.query('SELECT envelope FROM sho_connect_one_private.connections WHERE connection_id=$1',[a.connectionId]);
   assert.equal(JSON.stringify(r.rows[0].envelope).includes(grant.refreshToken),false);assert.equal(envelope.open(identity,r.rows[0].envelope).refreshToken,grant.refreshToken);
  });
  let calls=0;
  const broker=createConnectionBroker({authorizeProfile,repository:stores.repository,envelope,tokenClient:{refresh:async()=>{calls++;await new Promise(r=>setTimeout(r,100));return {...grant,accessToken:'fixture-new',refreshToken:'fixture-rotated',expiresAt:Date.now()+3600000}}}});
  const args={session,profile:'z',provider:'gmail',connectionId:a.connectionId};
  await t.test('two independent PostgreSQL connections refresh exactly once',async()=>{
   const result=await Promise.all([broker.grant(args),broker.grant(args)]);assert.equal(calls,1);assert.ok(result.every(x=>x.accessToken==='fixture-new'));
  });
  await t.test('foreign owner and foreign profile cannot read a connection',async()=>{
   await assert.rejects(broker.grant({...args,session:{owner:'different',profile:'z'}}),/connection_not_found/);
   await assert.rejects(broker.grant({...args,profile:'m',session:{...session,profile:'m'}}),/connection_not_found/);
  });
  await t.test('revoked grant status survives denial and transaction commit',async()=>{
   await stores.vault.save({...identity,...grant});
   const revoked=createConnectionBroker({authorizeProfile,repository:stores.repository,envelope,tokenClient:{refresh:async()=>{throw Error('reauthentication_required')}}});
   await assert.rejects(revoked.grant(args),/reauthentication_required/);
   const r=await pool.query('SELECT status FROM sho_connect_one_private.connections WHERE connection_id=$1',[a.connectionId]);assert.equal(r.rows[0].status,'reauthentication_required');
   await assert.rejects(broker.grant(args),/reauthentication_required/);assert.equal(calls,1);
  });
  await t.test('failed transaction rolls back credential changes',async()=>{
   const filter={ownerId:identity.ownerId,profile:'z',provider:'gmail',connectionId:a.connectionId};
   await assert.rejects(stores.repository.withConnectionLock(filter,async locked=>{await locked.saveEnvelope(envelope.seal(identity,{...grant,accessToken:'must-rollback'}));throw Error('fixture_abort')}),/fixture_abort/);
   const r=await pool.query('SELECT envelope FROM sho_connect_one_private.connections WHERE connection_id=$1',[a.connectionId]);assert.equal(envelope.open(identity,r.rows[0].envelope).accessToken,grant.accessToken);
  });
  await t.test('composed OAuth to durable account to provider snapshot with synthetic API',async()=>{
   const ownerSession={owner:'composed-owner',profile:'m',sid:'composed-session'};
   const calls=[];
   const mock=async (url,opts)=>{
    calls.push({url,method:opts.method});
    const response=data=>({ok:true,status:200,json:async()=>data});
    if(url==='https://oauth2.googleapis.com/token'){
     assert.equal(new URLSearchParams(opts.body).get('grant_type'),'authorization_code');
     return response({access_token:'composed-access',refresh_token:'composed-refresh',id_token:'composed-id',token_type:'Bearer',expires_in:3600,scope:scopes.join(' ')});
    }
    assert.equal(opts.headers.Authorization,'Bearer composed-access');
    if(url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?'))return response({messages:[{id:'fixture-message'}]});
    if(url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/fixture-message?'))return response({id:'fixture-message',internalDate:'1760000000000',labelIds:['UNREAD'],payload:{headers:[{name:'Subject',value:'Synthetic message'}]}});
    throw Error('unexpected_request');
   };
   const service=createConnectOneService({
    pool,registrations:{gmail:{clientId:'fixture-client',clientSecret:'fixture-secret',redirectUri:'https://example.invalid/callback'}},
    keys:{test:Buffer.alloc(32,7)},activeKeyId:'test',
    authorizeProfile:async(s,p)=>s?.profile===p?{id:s.owner,sessionId:s.sid}:null,
    verifyIdentity:async({nonce,idToken})=>{assert.equal(idToken,'composed-id');assert.ok(nonce);return {issuer:'fixture-issuer',subject:'composed-subject'}},
    fetcher:mock
   });
   const input={session:ownerSession,profile:'m',provider:'gmail'};
   const {authorizationUrl}=await service.begin(input);
   const result=await service.complete({...input,state:new URL(authorizationUrl).searchParams.get('state'),code:'fixture-code'});
   assert.equal('accessToken' in result,false);
   const snapshot=await service.snapshot({...input,connectionId:result.connectionId,kind:'mail'});
   assert.equal(snapshot.complete,true);assert.equal(snapshot.rows[0].title,'Synthetic message');assert.equal(snapshot.rows[0].profile,'m');
   await assert.rejects(service.snapshot({...input,session:{...ownerSession,owner:'foreign-owner'},connectionId:result.connectionId,kind:'mail'}),/connection_not_found/);
   assert.equal(calls.length,3);
   const settings={name:'Magán',color:'#aabbcc',signature:'Üdvözlettel,\nTeszt'};
   const prefsInput={...input,connectionId:result.connectionId,kind:'account-preferences',preferences:settings};
   assert.deepEqual((await service.snapshot(prefsInput)).data,settings);
   const listed=await service.connections({session:ownerSession,profile:'m'});
   assert.deepEqual(listed.find(x=>x.connectionId===result.connectionId).preferences,settings);
   await assert.rejects(service.snapshot({...prefsInput,session:{...ownerSession,owner:'foreign-owner'}}),/connection_not_found/);
   await assert.rejects(service.snapshot({...prefsInput,profile:'z',session:{...ownerSession,profile:'z'}}),/connection_not_found/);
   await stores.vault.save({ownerId:ownerSession.owner,profile:'m',provider:'gmail',issuer:'fixture-issuer',subject:'composed-subject',...grant});
   assert.deepEqual((await service.connections({session:ownerSession,profile:'m'})).find(x=>x.connectionId===result.connectionId).preferences,settings);
   assert.equal(calls.length,3);
   const smartRule={id:'11111111-1111-4111-8111-111111111111',name:'Munka',query:'',unreadOnly:true,accountKeys:[JSON.stringify(['m','gmail',result.connectionId])]};
   assert.deepEqual(await service.smartFolders({session:ownerSession,profile:'m'}),[]);
   assert.deepEqual(await service.smartFolders({session:ownerSession,profile:'m',rules:[smartRule]}),[smartRule]);
   assert.deepEqual(await service.smartFolders({session:ownerSession,profile:'m'}),[smartRule]);
   assert.deepEqual(await service.smartFolders({session:{...ownerSession,owner:'foreign-owner'},profile:'m'}),[]);
   await assert.rejects(service.smartFolders({session:{...ownerSession,owner:'foreign-owner'},profile:'m',rules:[smartRule]}),/invalid_smart_folders/);
   assert.deepEqual(await service.smartFolders({session:{...ownerSession,profile:'z'},profile:'z'}),[]);
   await assert.rejects(service.smartFolders({session:{...ownerSession,profile:'z'},profile:'z',rules:[smartRule]}),/invalid_smart_folders/);
   assert.deepEqual(await service.smartFolders({session:ownerSession,profile:'m',rules:[]}),[]);
   const notifications={enabled:true,sound:'silent',vibration:true,quiet:true,start:'22:00',end:'07:00',showContent:false};
   const withNotifications={...settings,notifications};
   assert.deepEqual((await service.snapshot({...prefsInput,preferences:withNotifications})).data,withNotifications);
   assert.deepEqual((await service.connections({session:ownerSession,profile:'m'})).find(x=>x.connectionId===result.connectionId).preferences,withNotifications);
   await service.snapshot({...prefsInput,preferences:settings});
   assert.deepEqual((await service.connections({session:ownerSession,profile:'m'})).find(x=>x.connectionId===result.connectionId).preferences,withNotifications);
   await assert.rejects(service.snapshot({...prefsInput,session:{...ownerSession,owner:'foreign-owner'},preferences:withNotifications}),/connection_not_found/);
   const store=createMailNotificationStore({pool});
   const b={ownerId:'11111111-1111-4111-8111-111111111111',sessionId:'22222222-2222-4222-8222-222222222222',deviceId:'33333333-3333-4333-8333-333333333333',profile:'m',provider:'gmail'};
   const newAccount=await stores.vault.save({...identity,ownerId:b.ownerId,profile:b.profile,...grant});
   b.connectionId=newAccount.connectionId;
   await assert.rejects(store.enrollVerified({...b,ownerId:'44444444-4444-4444-8444-444444444444'}),/connection_not_found/);
   assert.deepEqual(await store.enrollVerified(b),{cursor:null});
   assert.deepEqual(await store.commitBatch({binding:b,expectedCursor:null,nextCursor:'first',eventKeys:[]}),{committed:true,claimed:0});
   const key='a'.repeat(64),batch={binding:b,expectedCursor:'first',nextCursor:'second',eventKeys:[key]};
   const claims=await Promise.all([store.commitBatch(batch),store.commitBatch(batch)]);
   assert.equal(claims.filter(x=>x.committed).length,1);assert.equal(claims.filter(x=>x.claimed===1).length,1);
   assert.deepEqual(await store.commitBatch({...batch,expectedCursor:'second',nextCursor:'third'}),{committed:true,claimed:0});
   const newer={...b,sessionId:'55555555-5555-4555-8555-555555555555'};
   assert.deepEqual(await store.enrollVerified(newer),{cursor:null});
   assert.equal(await store.read(b),null);assert.equal(await store.disable(b),false);
   assert.equal(await store.disable(newer),true);assert.equal(await store.read(newer),null);
   // Disposable database: atomic budget, CAS and durable once-only delivery.
   const now=Date.now(),departure=createDepartureStore({pool,clock:()=>now,dailyProbeLimit:1});
   const plan={...b,planId:'66666666-6666-4666-8666-666666666666',eventId:'synthetic-event',location:'Example street',eventStart:now+40*60000,travelMinutes:30,createdAt:now-60000,probes:0,revision:0,state:'pending',mode:'road',monitorTraffic:true,lastProbeAt:0,origin:{lat:47.5,lng:19.1},destination:{lat:47.6,lng:19.2}};
   assert.ok(await departure.enrollVerified(plan));
   assert.equal(await departure.enrollVerified({...plan,planId:'77777777-7777-4777-8777-777777777777'}),null);
   assert.equal(await departure.enrollVerified({...plan,planId:'88888888-8888-4888-8888-888888888888',eventId:'foreign',ownerId:'99999999-9999-4999-8999-999999999999'}),null);
   const reservations=await Promise.all([departure.reserveProbe({plan,at:now}),departure.reserveProbe({plan,at:now})]);
   assert.equal(reservations.filter(Boolean).length,1);
   const reserved=reservations.find(Boolean);
   assert.equal(reserved.probes,1);
   const second={...plan,planId:'77777777-7777-4777-8777-777777777777',eventId:'synthetic-event-2'};
   assert.ok(await departure.enrollVerified(second));assert.equal(await departure.reserveProbe({plan:second,at:now}),null);
   const updated=await departure.saveEstimate({plan:reserved,travelMinutes:35});
   const receiptKey=departureReceiptKey(updated);
   const results=await Promise.all([departure.claim({plan:updated,receiptKey}),departure.claim({plan:updated,receiptKey})]);
   assert.equal(results.filter(Boolean).length,1);
   assert.equal(await departure.claim({plan:updated,receiptKey}),false);
   assert.equal((await departure.eventStatus(updated)).state,'claimed');
   assert.equal((await departure.eventStatus({...updated,sessionId:newer.sessionId})),null);
   assert.equal((await departure.eventStatus(second)).state,'pending');
   assert.equal(await departure.cancelEvent({...second,sessionId:newer.sessionId}),false);
   assert.equal(await departure.cancelEvent(second),true);
   assert.equal(await departure.cancelEvent(second),false);
   assert.equal((await departure.eventStatus(second)).state,'cancelled');
   assert.equal((await departure.listPending()).length,0);
   const third={...plan,planId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',eventId:'synthetic-event-3'};
   const fourth={...plan,planId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',eventId:'synthetic-event-4'};
   assert.ok(await departure.enrollVerified(third));assert.ok(await departure.enrollVerified(fourth));
   assert.equal(await departure.invalidateCalendarEvent({...third,profile:third.profile==='m'?'z':'m'}),0);
   assert.equal(await departure.invalidateCalendarEvent(third),1);
   assert.equal((await departure.eventStatus(third)).state,'cancelled');
   assert.equal((await departure.eventStatus(fourth)).state,'pending');
   assert.equal(await departure.invalidateCalendarEvent(third),0);
   await departure.cancelEvent(fourth);



  });
 }finally{await pool.end()}
});
