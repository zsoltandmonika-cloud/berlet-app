import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mountPrivateOta} from './private-ota-runtime.mjs';
const origin='https://fixture.example',root='https://runtime.example/connect-one/v1/private-ota-';
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222';
const proof=Buffer.alloc(32,7).toString('base64url'),hash=v=>createHash('sha256').update(v).digest('hex');
const bytes=Buffer.alloc(12000,17),sha256=hash(bytes),release={applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,bytes,sha256,grants:[{ownerId,profile:'z'}]};
const req=(op,body,{auth,from=origin,method='POST',query=''}={})=>new Request(root+op+query,{method,headers:{Origin:from,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{})});
function fixture(overrides={}){
 let now=1000,revoked=false,seq=0,checks=0;
 const fallback=async()=>new Response('existing');
 const handler=mountPrivateOta({existingHandler:fallback,allowedOrigin:origin,release,clock:()=>now,random:()=>Buffer.alloc(32,++seq).toString('base64url'),authorizeProfile:async(s,p)=>s.accessToken==='valid.fixture.jwt'&&p==='z'?{id:ownerId,sessionId}:null,recheckGrant:async g=>{checks++;return !revoked&&g.ownerId===ownerId&&g.sessionId===sessionId&&g.profile==='z'},rateLimit:async()=>true,...overrides});
 return {handler,expire:()=>now+=60001,revoke:()=>revoked=true,checks:()=>checks};
}
const issue=(f,over={})=>f.handler(req('ticket',{profile:'z',proofHash:hash(proof),installedCode:76,...over},{auth:'valid.fixture.jwt'}));
const getTicket=async f=>{const r=await issue(f);assert.equal(r.status,200);return r.json()};
const body=(t,over={})=>({ticket:t.ticket,proof,profile:'z',sha256,versionCode:77,...over});
test('default-off leaves existing routes untouched and rejects bad staged bytes/grants',async()=>{
 const existingHandler=async()=>new Response('existing');
 assert.equal(mountPrivateOta({existingHandler}),existingHandler);
 assert.throws(()=>fixture({release:{...release,sha256:'0'.repeat(64)}}),/invalid_private_ota_digest/);
 assert.throws(()=>fixture({release:{...release,grants:[]}}),/invalid_private_ota_grant/);
});
test('private ticket requires authenticated eligible owner and newer exact version',async()=>{
 const f=fixture();
 assert.equal((await f.handler(req('ticket',{profile:'z',proofHash:hash(proof),installedCode:76}))).status,401);
 assert.equal((await issue(f,{profile:'m'})).status,403);
 assert.equal((await issue(f,{installedCode:77})).status,400);
 assert.equal((await issue(f,{proofHash:'bad'})).status,400);
 const t=await getTicket(f);assert.equal(t.sha256,sha256);assert.equal(t.size,12000);assert.equal(t.expiresAt,61000);
 assert.equal(Object.hasOwn(t,'downloadUrl'),false);
});
test('private download checks native proof, one use, session and exact digest',async()=>{
 const f=fixture(),t=await getTicket(f);
 assert.equal((await f.handler(req('download',body(t,{proof:Buffer.alloc(32,8).toString('base64url')})))).status,403);
 assert.equal((await f.handler(req('download',body(t,{profile:'m'})))).status,403);
 assert.equal((await f.handler(req('download',body(t,{sha256:'1'.repeat(64)})))).status,400);
 const r=await f.handler(req('download',body(t)));assert.equal(r.status,200);
 assert.equal(r.headers.get('cache-control'),'no-store, private');
 assert.equal(hash(Buffer.from(await r.arrayBuffer())),sha256);
 assert.equal(f.checks(),1);
 assert.equal((await f.handler(req('download',body(t)))).status,403);
});
test('revocation, expiry and concurrent replay fail closed',async()=>{
 const f=fixture(),t=await getTicket(f);f.revoke();
 assert.equal((await f.handler(req('download',body(t)))).status,403);
 const g=fixture(),u=await getTicket(g);g.expire();
 assert.equal((await g.handler(req('download',body(u)))).status,403);
 const h=fixture(),v=await getTicket(h);
 const results=await Promise.all([h.handler(req('download',body(v))),h.handler(req('download',body(v)))]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,403]);
});
test('no URL token, GET download, wrong origin or existing credential widening',async()=>{
 const f=fixture(),t=await getTicket(f);
 assert.equal((await f.handler(req('download',body(t),{query:'?ticket=x'}))).status,404);
 assert.equal((await f.handler(req('download',body(t),{method:'GET'}))).status,405);
 assert.equal((await f.handler(req('download',body(t),{from:'https://other.example'}))).status,403);
 assert.equal((await f.handler(req('download',body(t),{auth:'valid.fixture.jwt'}))).status,400);
 assert.equal(await (await f.handler(new Request('https://runtime.example/connect-one/v1/connections'))).text(),'existing');
});
