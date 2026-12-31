import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,writeFileSync,chmodSync,symlinkSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {configurePrivateOta} from './private-ota-config.mjs';
const origin='https://fixture.example',root='https://runtime.example/connect-one/v1/private-ota-';
const ownerId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222';
const bytes=Buffer.alloc(12000,17),hash=v=>createHash('sha256').update(v).digest('hex'),proof=Buffer.alloc(32,7).toString('base64url');
const info={applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,sha256:hash(bytes),signerSha256:'1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e',grants:[{ownerId,profile:'z'}]};
const req=(op,body,auth)=>new Request(root+op,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},body:JSON.stringify(body)});
test('private OTA loader is default off and never opens files or DB without exact flag',()=>{
 const existingHandler=async()=>new Response('old');
 for(const flag of [undefined,'false','1','TRUE'])assert.equal(configurePrivateOta({existingHandler,env:{CO_PRIVATE_OTA_ENABLED:flag,CO_PRIVATE_OTA_APPROVED_APK:'/unavailable'}}),existingHandler);
});
test('owner-only files and approved metadata; rechecks live ACL on each one-time redemption',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'sho-private-ota-fixture-'));
 try{
  const apk=join(dir,'fixture.apk'),manifest=join(dir,'fixture.json'),alias=join(dir,'alias.apk');
  writeFileSync(apk,bytes,{mode:0o600});writeFileSync(manifest,JSON.stringify(info),{mode:0o600});symlinkSync(apk,alias);
  let allowed=true;const queries=[];
  const opts={env:{CO_PRIVATE_OTA_ENABLED:'true',CO_PRIVATE_OTA_APPROVED_APK:apk,CO_PRIVATE_OTA_APPROVED_MANIFEST:manifest},existingHandler:async()=>new Response('old'),allowedOrigin:origin,rateLimit:async()=>true,authorizeProfile:async(s,p)=>s.accessToken==='valid.fixture.jwt'&&p==='z'?{id:ownerId,sessionId}:null,pool:{query:async(sql,args)=>{queries.push({sql,args});return {rows:[{allowed}]}}}};
  chmodSync(apk,0o644);assert.throws(()=>configurePrivateOta(opts),/invalid_private_ota_file/);chmodSync(apk,0o600);
  assert.throws(()=>configurePrivateOta({...opts,env:{...opts.env,CO_PRIVATE_OTA_APPROVED_APK:alias}}));
  writeFileSync(manifest,JSON.stringify({...info,signerSha256:'0'.repeat(64)}));assert.throws(()=>configurePrivateOta(opts),/invalid_private_ota_approval/);
  writeFileSync(manifest,JSON.stringify({...info,sha256:'0'.repeat(64)}));assert.throws(()=>configurePrivateOta(opts),/invalid_private_ota_digest/);
  writeFileSync(manifest,JSON.stringify(info));
  const handler=configurePrivateOta(opts);
  const issue=async()=>{const r=await handler(req('ticket',{profile:'z',proofHash:hash(proof),installedCode:76},'valid.fixture.jwt'));assert.equal(r.status,200);return r.json()};
  const download=t=>handler(req('download',{ticket:t.ticket,proof,profile:'z',sha256:info.sha256,versionCode:77}));
  const t=await issue();allowed=false;assert.equal((await download(t)).status,403);
  const u=await issue();allowed=true;const result=await download(u);assert.equal(result.status,200);assert.equal(hash(Buffer.from(await result.arrayBuffer())),info.sha256);
  assert.equal(queries.length,2);assert.deepEqual(queries[0].args,[ownerId,sessionId,'z']);assert.match(queries[0].sql,/widget_session_allowed/);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
