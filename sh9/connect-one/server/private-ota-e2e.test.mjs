// Cross-branch exact web client + real Node loopback HTTP adapter, only synthetic bytes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {mountPrivateOta} from './private-ota-runtime.mjs';
import {createLocalRuntime} from './local-runtime.mjs';
const web=process.env.PRIVATE_OTA_WEB_CLIENT;
if(!web)throw Error('pinned web client required');
const {requestPrivateOtaTicket,projectPrivateOtaOffer,projectPrivateOtaTicket}=await import(pathToFileURL(web).href);
const hash=v=>createHash('sha256').update(v).digest('hex');
const origin='https://zsoltandmonika-cloud.github.io',externalOrigin='https://sho-connect-one.duckdns.org';
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222';
const proof=Buffer.alloc(32,7).toString('base64url'),bytes=Buffer.alloc(16000,93);
const release={applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,sha256:hash(bytes),bytes,grants:[{ownerId,profile:'z'}]};
test('actual web module -> private HTTP ticket -> native-shaped POST -> exact APK bytes; replay and revocation rejected',async()=>{
 let allowed=true;
 const existingHandler=async()=>new Response('existing',{status:200});
 const handler=mountPrivateOta({existingHandler,allowedOrigin:origin,release,rateLimit:async()=>true,
  authorizeProfile:async(s,p)=>s.accessToken==='valid.fixture.jwt'&&p==='z'?{id:ownerId,sessionId}:null,
  recheckGrant:async g=>allowed&&g.ownerId===ownerId&&g.sessionId===sessionId&&g.profile==='z'});
 const server=createLocalRuntime({handler,externalOrigin,ready:true,mailWriteEnabled:true});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 const local='http://127.0.0.1:'+server.address().port;
 const fetcher=(url,options)=>{assert.equal(new URL(url).origin,externalOrigin);return fetch(local+new URL(url).pathname,{...options,headers:{...options.headers,Origin:origin}})};
 try{
  const offer=projectPrivateOtaOffer({request:'33333333-3333-4333-8333-333333333333',profile:'z',proofHash:hash(proof),installedCode:76},'z');
  const issue=async()=>projectPrivateOtaTicket(await requestPrivateOtaTicket({offer,session:{accessToken:'valid.fixture.jwt'},fetcher}),offer,Date.now());
  const download=async(t,over={})=>fetch(local+'/connect-one/v1/private-ota-download',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({ticket:t.ticket,proof,profile:'z',sha256:t.sha256,versionCode:t.versionCode,...over})});
  const t=await issue();assert.ok(t);assert.equal(Object.hasOwn(t,'downloadUrl'),false);
  assert.equal((await download(t,{profile:'m'})).status,403);
  const r=await download(t);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/vnd.android.package-archive');assert.equal(Number(r.headers.get('content-length')),bytes.length);assert.equal(hash(Buffer.from(await r.arrayBuffer())),release.sha256);
  assert.equal((await download(t)).status,403);
  const u=await issue();allowed=false;assert.equal((await download(u)).status,403);
  const old=await fetch(local+'/connect-one/health');assert.equal((await old.json()).ready,true);
 }finally{server.closeAllConnections();await new Promise(ok=>server.close(ok))}
});
