// Real disposable PostgreSQL integration test. Never point at production.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createTokenEnvelope} from './token-envelope.mjs';
import {createPostgresRepository} from './postgres-repository.mjs';
import {createConnectionBroker} from './connection-broker.mjs';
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
 }finally{await pool.end()}
});
