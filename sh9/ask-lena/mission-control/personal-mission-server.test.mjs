import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ticketStore,privateHtml,createPersonalServer} from './personal-mission-server.mjs';
test('one-time tickets expire and cannot be reused',()=>{const d=mkdtempSync(join(tmpdir(),'mc-tickets-'));try{let now=100;const t=ticketStore(d,()=>now),a=t.issue();assert.equal(t.consume(a),true);assert.equal(t.consume(a),false);const b=t.issue();now+=120001;assert.equal(t.consume(b),false)}finally{rmSync(d,{recursive:true,force:true})}});
test('private copy keeps existing layout but strips hosted controllers and configuration',()=>{const h=privateHtml(readFileSync(new URL('./index.html',import.meta.url),'utf8'));assert.match(h,/id="mc-lap"/);assert.match(h,/personal-runtime-ui\.mjs/);assert.doesNotMatch(h,/script[^>]+(?:worker-status|realtime-bootstrap|central-vault)/);assert.doesNotMatch(h,/http-equiv="Content-Security-Policy"/i)});
test('real loopback HTTP: unauthenticated API denied; same-origin login; one-time ticket and logout',async()=>{
 const d=mkdtempSync(join(tmpdir(),'mc-tickets-'));let server;
 try{
  const t=ticketStore(d),w={list:()=>[],active:null},html='<h1>Test</h1>';let reads=0;
  const usageCache={get:()=>{reads++;return {source:'codex-app-server',status:'unavailable'}}};
  // Use a known free test port chosen by the OS, then construct the host value.
  const reservation=(await import('node:net')).createServer();await new Promise(ok=>reservation.listen(0,'127.0.0.1',ok));const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));
  const host='127.0.0.1:'+port,base='http://'+host;server=createPersonalServer({worker:w,tickets:t,html,ui:'',i18n:'',host,usageCache,gaugeUi:'export const fixture=true;'});await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok)});
  assert.equal((await fetch(base+'/api/missions')).status,401);assert.equal(reads,0);
  assert.equal((await fetch(base+'/codex-plan-gauge.mjs')).status,200);assert.equal(reads,0);
  const ticket=t.issue(),req=(o,b)=>fetch(base+'/api/login',{method:'POST',headers:{origin:o,'content-type':'application/json'},body:JSON.stringify(b)});
  assert.equal((await req('https://invalid.example',{ticket})).status,403);
  const r=await req(base,{ticket});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.equal((await req(base,{ticket})).status,401);
  const status=await fetch(base+'/api/missions',{headers:{cookie}});assert.equal(status.status,200);assert.deepEqual((await status.json()).codexUsage,{source:'codex-app-server',status:'unavailable'});assert.equal(reads,1);
  assert.equal((await fetch(base+'/api/logout',{method:'POST',headers:{cookie,origin:base,'content-type':'application/json'},body:'{}'})).status,200);
  assert.equal((await fetch(base+'/api/missions',{headers:{cookie}})).status,401);assert.equal(reads,1);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(d,{recursive:true,force:true})}
});

test('mobile private unix transport: exact owner and HTTPS; Secure cookie; CSRF and other accounts denied',async()=>{
 const d=mkdtempSync(join(tmpdir(),'mc-mobile-'));let server,tcp;
 try{
  const path=join(d,'mobile.sock'),host='sho-test.example.ts.net',origin='https://'+host,owner='owner@example.com';
  const w={list:()=>[],active:null},tickets=ticketStore(join(d,'tickets'));
  const opts={worker:w,tickets,html:'<h1>Mobile</h1>',ui:'',i18n:'',host,tailnetOwner:owner};
  server=createPersonalServer(opts);await new Promise((ok,no)=>{server.once('error',no);server.listen(path,ok)});
  const {request}=await import('node:http');
  const req=(url,method='GET',headers={},body)=>new Promise((ok,no)=>{
   const q=request({socketPath:path,path:url,method,headers:{host:'localhost',...headers}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>ok({status:r.statusCode,headers:r.headers,body:s}))});q.on('error',no);q.end(body)
  });
  const identity={'tailscale-user-login':owner,'x-forwarded-proto':'https','x-forwarded-host':host};
  assert.equal((await req('/')).status,403);
  assert.equal((await req('/','GET',{...identity,'tailscale-user-login':'other@example.com'})).status,403);
  assert.equal((await req('/','GET',{...identity,'x-forwarded-proto':'http'})).status,403);
  assert.equal((await req('/','GET',{...identity,'x-forwarded-host':'wrong.example.ts.net'})).status,403);
  assert.equal((await req('/','GET',{'tailscale-user-login':owner,'x-forwarded-proto':'https'})).status,403); 
  assert.equal((await req('/','GET',{...identity,host})).status,403);
  assert.equal((await req('/','GET',identity)).status,200);
  assert.equal((await req('/api/missions','GET',identity)).status,401);
  assert.equal((await req('/api/login','POST',{...identity,origin:'https://other.example','content-type':'application/json'},'{"tailnet":true}')).status,403);
  const r=await req('/api/login','POST',{...identity,origin,'content-type':'application/json'},'{"tailnet":true}');
  assert.equal(r.status,200);const cookie=r.headers['set-cookie'][0];assert.match(cookie,/^__Host-sho_mc_session=/);assert.match(cookie,/; Secure/);assert.match(cookie,/; HttpOnly/);
  const authCookie=cookie.split(';')[0];
  assert.equal((await req('/api/missions','GET',{...identity,cookie:authCookie})).status,200);
  for(let i=0;i<25;i++){
   const extra=await req('/api/login','POST',{...identity,origin,'content-type':'application/json'},'{"tailnet":true}');
   assert.equal(extra.status,200)
  }
  const renewed=await req('/api/missions','GET',{...identity,cookie:authCookie});assert.equal(renewed.status,200);assert.match(renewed.headers['set-cookie'][0],/Max-Age=28800/);
  assert.equal((await req('/api/missions','GET',{...identity,'tailscale-user-login':'other@example.com',cookie:authCookie})).status,403);
  // Even a spoofed valid identity cannot authenticate through a TCP listener.
  tcp=createPersonalServer(opts);await new Promise(ok=>tcp.listen(0,'127.0.0.1',ok));
  const q=await fetch('http://127.0.0.1:'+tcp.address().port+'/',{headers:{host,...identity}});assert.equal(q.status,403);
 }finally{if(tcp)await new Promise(ok=>tcp.close(ok));if(server)await new Promise(ok=>server.close(ok));rmSync(d,{recursive:true,force:true})}
});

test('direct PWA controller on private Unix socket: exact owner and origin, CORS preflight, separate short-lived bearer and no cookie',async()=>{
 const d=mkdtempSync(join(tmpdir(),'mc-pwa-'));let server;
 try{
  let now=100;const path=join(d,'mobile.sock'),host='sho-test.example.ts.net',owner='owner@example.com',origin='https://zsoltandmonika-cloud.github.io',w={list:()=>[{id:'m-test'}],active:null};
  const tickets=ticketStore(join(d,'tickets')),opts={worker:w,tickets,html:'<h1>Mobile</h1>',ui:'',i18n:'',host,tailnetOwner:owner,pwaOrigin:origin,now:()=>now};
  assert.throws(()=>createPersonalServer({...opts,pwaOrigin:'https://evil.example'}),/INVALID_PWA_ORIGIN/);
  server=createPersonalServer(opts);await new Promise((ok,no)=>{server.once('error',no);server.listen(path,ok)});
  const {request}=await import('node:http');
  const identity={host:'localhost','tailscale-user-login':owner,'x-forwarded-proto':'https','x-forwarded-host':host,origin};
  const req=(url,method='GET',headers={},body)=>new Promise((ok,no)=>{
   const q=request({socketPath:path,path:url,method,headers:{...identity,...headers}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>ok({status:r.statusCode,headers:r.headers,body:s?JSON.parse(s):null}))});q.on('error',no);q.end(body)
  });
  const pre={'access-control-request-method':'POST','access-control-request-headers':'content-type, authorization','access-control-request-private-network':'true'};
  const p=await req('/pwa-api/login','OPTIONS',pre);assert.equal(p.status,204);assert.equal(p.headers['access-control-allow-origin'],origin);assert.equal(p.headers['access-control-allow-private-network'],'true');assert.equal(p.headers['access-control-allow-credentials'],undefined);
  assert.equal((await req('/pwa-api/login','OPTIONS',{...pre,origin:'https://evil.example'})).status,403);
  assert.equal((await req('/pwa-api/login','OPTIONS',{...pre,'tailscale-user-login':'other@example.com'})).status,403);
  assert.equal((await req('/pwa-api/login','OPTIONS',{...pre,'access-control-request-headers':'x-any'})).status,403);
  assert.equal((await req('/pwa-api/missions')).status,401);
  assert.equal((await req('/api/missions')).status,403);
  const login=await req('/pwa-api/login','POST',{'content-type':'application/json'},'{"tailnet":true,"personalControl":true}');
  assert.equal(login.status,200);assert.equal(login.headers['set-cookie'],undefined);assert.equal(login.body.mode,'personal-self-hosted-control');
  const auth={authorization:'Bearer '+login.body.sessionToken};
  assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
  // More than the former 12-session limit, with neither logout nor expiry.
  for(let i=0;i<30;i++){
   const extra=await req('/pwa-api/login','POST',{'content-type':'application/json'},'{"tailnet":true,"personalControl":true}');
   assert.equal(extra.status,200);assert.equal(extra.body.authenticated,true)
  }
  assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
  // Active session survives the original absolute two-hour deadline.
  now+=3600001;assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
  now+=3600001;assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
  // Reclaim abandoned tokens at capacity without refusing owner login.
  for(let i=0;i<140;i++){
   assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
   const extra=await req('/pwa-api/login','POST',{'content-type':'application/json'},'{"tailnet":true,"personalControl":true}');
   assert.equal(extra.status,200)
  }
  assert.equal((await req('/pwa-api/missions','GET',auth)).status,200);
  assert.equal((await req('/pwa-api/missions','GET',{...auth,'tailscale-user-login':'other@example.com'})).status,403);
  assert.equal((await req('/pwa-api/missions','GET',{...auth,origin:'https://evil.example'})).status,403);
  assert.equal((await req('/api/missions','GET',{...auth,origin:'https://'+host})).status,401);
  assert.equal((await req('/pwa-api/logout','POST',{...auth,'content-type':'application/json'},'{}')).status,200);
  assert.equal((await req('/pwa-api/missions','GET',auth)).status,401);
  const again=await req('/pwa-api/login','POST',{'content-type':'application/json'},'{"tailnet":true,"personalControl":true}');
  now+=7200001;
  assert.equal((await req('/pwa-api/missions','GET',{authorization:'Bearer '+again.body.sessionToken})).status,401);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(d,{recursive:true,force:true})}
});
