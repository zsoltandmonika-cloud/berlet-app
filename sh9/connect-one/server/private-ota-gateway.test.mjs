// Local Caddy -> real Node adapter and loader. No external requests or APK.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {configurePrivateOta} from './private-ota-config.mjs';
import {createLocalRuntime} from './local-runtime.mjs';

const origin='https://zsoltandmonika-cloud.github.io';
const hash=v=>createHash('sha256').update(v).digest('hex');
const loopback='127.0.0.1';
const listen=async server=>{
 server.listen(0,loopback);
 await once(server,'listening');
 return server.address().port;
};

test('private gateway forwards only the approved pair and preserves Build 77 bytes', {timeout:30000}, async t=>{
 const dir=mkdtempSync(join(tmpdir(),'sho-gateway-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const bytes=Buffer.alloc(15852832,37);
 const ownerId=randomUUID(),sessionId=randomUUID();
 const meta={applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,
  signerSha256:'1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e',
  sha256:hash(bytes),grants:[{ownerId,profile:'z'}]};
 const file=(name,data)=>{
  const path=join(dir,name);
  writeFileSync(path,data,{mode:0o600});
  return path;
 };
 let active=true;
 const handler=configurePrivateOta({
  env:{CO_PRIVATE_OTA_ENABLED:'true',CO_PRIVATE_OTA_APPROVED_MANIFEST:file('approved.json',JSON.stringify(meta)),
       CO_PRIVATE_OTA_APPROVED_APK:file('synthetic.bin',bytes)},
  existingHandler:()=>new Response('existing'),allowedOrigin:origin,rateLimit:async()=>true,
  authorizeProfile:async s=>s.accessToken==='test.fixture.jwt'?{id:ownerId,sessionId}:null,
  pool:{query:async(sql,params)=>({rows:[{allowed:active&&sql.includes('widget_session_allowed')&&
   JSON.stringify(params)===JSON.stringify([ownerId,sessionId,'z'])}]})}
 });
 const server=createLocalRuntime({handler,externalOrigin:'https://sho-connect-one.duckdns.org',ready:true});
 const upstream=await listen(server);
 t.after(()=>{server.closeAllConnections();server.close()});
 const probe=createServer();
 const port=await listen(probe);
 await new Promise(resolve=>probe.close(resolve));
 const snippet=readFileSync(new URL('./private-ota.caddy',import.meta.url),'utf8');
 assert.equal(snippet.match(/127\.0\.0\.1:8892/g)?.length,1);
 const config=file('Caddyfile',`{
 admin off
 auto_https off
}
http://127.0.0.1:${port} {
 bind 127.0.0.1
 @connect_one path /connect-one/health
 handle @connect_one {
  reverse_proxy 127.0.0.1:${upstream}
 }
 ${snippet.replace(':8892',':'+upstream)}
 handle {
  respond 404
 }
}
`);
 const child=spawn(process.env.CADDY_BIN||'caddy',['run','--config',config,'--adapter','caddyfile'],
  {cwd:dir,env:{PATH:process.env.PATH,HOME:dir},stdio:'ignore'});
 await once(child,'spawn');
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){const done=once(child,'exit');child.kill();await done}});
 const base='http://127.0.0.1:'+port+'/connect-one/';
 for(let i=0;i<100;i++){
  try{const health=await fetch(base+'health');assert.equal((await health.json()).ready,true);break}
  catch(e){if(i===99||child.exitCode!==null)throw e;await delay(40)}
 }
 const api=base+'v1/private-ota-';
 const headers={Origin:origin,'Content-Type':'application/json'};
 const post=(route,data,extra={})=>fetch(api+route,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(data),redirect:'error'});
 for(const route of ['ticket','download']){
  assert.equal((await fetch(api+route)).status,404);
  assert.equal((await post(route+'-extra',{})).status,404);
  const pre=await fetch(api+route,{method:'OPTIONS',headers});
  assert.equal(pre.status,204);
  assert.equal(pre.headers.get('access-control-allow-origin'),origin);
 }
 assert.equal((await post('ticket',{})).status,401);
 assert.equal((await post('ticket',{},{Origin:'https://fixture.invalid'})).status,403);
 const proof=randomBytes(32).toString('base64url');
 const issue=async(profile='z',installedCode=76)=>post('ticket',{profile,installedCode,proofHash:hash(proof)},{Authorization:'Bearer test.fixture.jwt'});
 assert.equal((await issue('m')).status,403);
 assert.equal((await issue('z',77)).status,400);
 const download=ticket=>post('download',{ticket,proof,profile:'z',sha256:meta.sha256,versionCode:77});
 const {ticket}=await (await issue()).json();
 const res=await download(ticket);
 assert.equal(res.status,200);
 assert.match(res.headers.get('cache-control'),/no-store/);
 assert.equal(res.headers.get('content-type'),'application/vnd.android.package-archive');
 assert.equal(Number(res.headers.get('content-length')),bytes.length);
 assert.equal(hash(Buffer.from(await res.arrayBuffer())),meta.sha256);
 assert.equal((await download(ticket)).status,403);
 const second=await (await issue()).json();
 active=false;
 assert.equal((await download(second.ticket)).status,403);
});
