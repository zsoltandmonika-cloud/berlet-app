import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setImmediate as tick} from 'node:timers/promises';

const authKey='hh-guardian-family-auth-v785';
async function page(t,profile){
 const sub=randomUUID();
 const token=(session_id=randomUUID())=>'fixture.'+Buffer.from(JSON.stringify({sub,session_id,exp:Date.now()/1000+120})).toString('base64url')+'.fixture';
 const session={access_token:token()};
 const store=new Map([[authKey,JSON.stringify(session)],['hh-profile',profile]]);
 const listeners={},elements={};
 const auth={
  getSession:async()=>({data:{session}}),
  getUser:async()=>({data:{user:{id:sub}}}),
  onAuthStateChange:fn=>{listeners.auth=fn}
 };
 const window={
  HH_CENTRAL_VAULT:{enabled:true,supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'fixture'},
  supabase:{createClient:()=>({auth})},
  addEventListener:(key,fn)=>{listeners[key]=fn}
 };
 const document={getElementById:id=>elements[id]={hidden:true,removeAttribute(k){delete this[k]},setAttribute(k,v){this[k]=v}}};
 const response=()=>Response.json({ticket:'A'.repeat(43),applicationId:'hu.zsoltmonika.healthhubbridge',version:'0.15.50',versionCode:77,size:15852832,sha256:'f'.repeat(64),expiresAt:Date.now()+60000});
 const globals={window,document,localStorage:{getItem:k=>store.get(k)},location:{},fetch:async()=>response()};
 for(const [k,v] of Object.entries(globals)){
  const old=Object.getOwnPropertyDescriptor(globalThis,k);
  Object.defineProperty(globalThis,k,{configurable:true,writable:true,value:v});
  t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k]);
 }
 await import('./private-ota-page.mjs?test='+randomUUID());
 await tick();
 t.after(()=>listeners.pagehide());
 assert.equal(elements['ota-start'].href,'healthhubconnect://private-ota-start');
 const request=randomUUID();
 return {store,listeners,token,response,ready:elements['ota-ready'],
  offer:()=>listeners['sho-private-ota-offer']({detail:{request,profile,installedCode:76,proofHash:'a'.repeat(64)}}),
  take:()=>window.__shoPrivateOtaTakeResult(request)};
}
for(const profile of ['z','m']){
 test(profile+' hands off once',async t=>{
  const p=await page(t,profile);
  await p.offer();
  assert.equal(JSON.parse(p.take()).versionCode,77);
  assert.equal(p.take(),null);
 });
 for(const [label,change] of Object.entries({
  logout:p=>p.listeners.auth('SIGNED_OUT',null),
  removed:p=>p.store.delete(authKey),
  replaced:p=>p.store.set(authKey,JSON.stringify({access_token:p.token()})),
  switched:p=>p.store.set('hh-profile',profile==='z'?'m':'z'),
  clear:p=>p.listeners.storage({key:null}),
  pagehide:p=>p.listeners.pagehide()
 })){
  test(profile+' refuses stale ticket after '+label,async t=>{
   const p=await page(t,profile);
   await p.offer();
   assert.equal(p.ready.hidden,false);
   change(p);
   assert.equal(p.take(),null);
   assert.equal(p.ready.hidden,true);
  });
 }
 test(profile+' ignores late ticket after logout',async t=>{
  const p=await page(t,profile);
  let deliver,signal;
  globalThis.fetch=(_,options)=>new Promise(resolve=>{signal=options.signal;deliver=resolve});
  const pending=p.offer();
  await tick();
  p.listeners.storage({key:authKey});
  assert.equal(signal.aborted,true);
  deliver(p.response());
  await pending;
  assert.equal(p.take(),null);
  assert.equal(p.ready.hidden,true);
  assert.equal(location.href,undefined);
 });
}
