import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createExistingShoSessionReader} from './sho-session-reader.mjs';

const ownerId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const sessionId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const encodeToken=claims=>'header.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.signature';
const decodePayload=token=>JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
const makeSession=exp=>({access_token:encodeToken({sub:ownerId,session_id:sessionId,exp}),refresh_token:'fixture-refresh-token'});

function harness({initialSession,renewedSession=null,getUser}={}){
 const calls={getSession:0,refreshSession:0,getUser:[]};
 const client={auth:{
  async getSession(){calls.getSession++;return {data:{session:initialSession},error:null}},
  async refreshSession(){calls.refreshSession++;return {data:{session:renewedSession},error:renewedSession?null:{status:400}}},
  async getUser(token){calls.getUser.push(token);return getUser?getUser(token,calls):{data:{user:{id:ownerId}},error:null}}
 }};
 return {client,calls};
}

test('returns the existing verified SHO session without refreshing a valid token',async()=>{
 const session=makeSession(Math.floor(Date.now()/1000)+3600);
 const {client,calls}=harness({initialSession:session});
 const read=createExistingShoSessionReader({client,currentProfile:()=> 'm',decodePayload});
 assert.deepEqual(await read('m'),{accessToken:session.access_token,ownerId,sessionId});
 assert.equal(calls.refreshSession,0);
 assert.equal(calls.getUser.length,1);
});

test('refreshes an expired stored token before validating it',async()=>{
 const oldSession=makeSession(Math.floor(Date.now()/1000)-10);
 const freshSession=makeSession(Math.floor(Date.now()/1000)+3600);
 const {client,calls}=harness({initialSession:oldSession,renewedSession:freshSession});
 const read=createExistingShoSessionReader({client,currentProfile:()=> 'm',decodePayload});
 assert.deepEqual(await read('m'),{accessToken:freshSession.access_token,ownerId,sessionId});
 assert.equal(calls.refreshSession,1);
 assert.deepEqual(calls.getUser,[freshSession.access_token]);
});

test('refreshes once after Supabase rejects an otherwise current token',async()=>{
 const oldSession=makeSession(Math.floor(Date.now()/1000)+3600);
 const freshSession=makeSession(Math.floor(Date.now()/1000)+7200);
 const {client,calls}=harness({
  initialSession:oldSession,renewedSession:freshSession,
  getUser(token,seen){return seen.getUser.length===1
   ?{data:{user:null},error:{status:401,code:'bad_jwt'}}
   :{data:{user:{id:ownerId}},error:null}}
 });
 const read=createExistingShoSessionReader({client,currentProfile:()=> 'm',decodePayload});
 assert.deepEqual(await read('m'),{accessToken:freshSession.access_token,ownerId,sessionId});
 assert.equal(calls.refreshSession,1);
 assert.deepEqual(calls.getUser,[oldSession.access_token,freshSession.access_token]);
});

test('returns null when no saved SHO session exists',async()=>{
 const {client,calls}=harness({initialSession:null});
 const read=createExistingShoSessionReader({client,currentProfile:()=> 'm',decodePayload});
 assert.equal(await read('m'),null);
 assert.equal(calls.refreshSession,1);
 assert.equal(calls.getUser.length,0);
});

test('does not read or refresh another profile session',async()=>{
 const {client,calls}=harness({initialSession:makeSession(Math.floor(Date.now()/1000)+3600)});
 const read=createExistingShoSessionReader({client,currentProfile:()=> 'z',decodePayload});
 assert.equal(await read('m'),null);
 assert.equal(calls.getSession,0);
 assert.equal(calls.refreshSession,0);
});

test('Connect One reuses the Family Guard auth client when present and enables refresh on fallback',async()=>{
 const source=await readFile(new URL('./live-page.mjs',import.meta.url),'utf8');
 assert.match(source,/HH_GUARDIAN_LIVE_V785/);
 assert.match(source,/autoRefreshToken:true/);
 assert.match(source,/detectSessionInUrl:true/);
});
