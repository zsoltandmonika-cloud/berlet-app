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
  const t=ticketStore(d),w={list:()=>[],active:null},html='<h1>Test</h1>';
  // Use a known free test port chosen by the OS, then construct the host value.
  const reservation=(await import('node:net')).createServer();await new Promise(ok=>reservation.listen(0,'127.0.0.1',ok));const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));
  const host='127.0.0.1:'+port,base='http://'+host;server=createPersonalServer({worker:w,tickets:t,html,ui:'',i18n:'',host});await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok)});
  assert.equal((await fetch(base+'/api/missions')).status,401);
  const ticket=t.issue(),req=(o,b)=>fetch(base+'/api/login',{method:'POST',headers:{origin:o,'content-type':'application/json'},body:JSON.stringify(b)});
  assert.equal((await req('https://invalid.example',{ticket})).status,403);
  const r=await req(base,{ticket});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.equal((await req(base,{ticket})).status,401);
  assert.equal((await fetch(base+'/api/missions',{headers:{cookie}})).status,200);
  assert.equal((await fetch(base+'/api/logout',{method:'POST',headers:{cookie,origin:base,'content-type':'application/json'},body:'{}'})).status,200);
  assert.equal((await fetch(base+'/api/missions',{headers:{cookie}})).status,401);
 }finally{if(server)await new Promise(ok=>server.close(ok));rmSync(d,{recursive:true,force:true})}
});
