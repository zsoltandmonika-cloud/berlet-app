'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,p),'utf8');
const source=read('hh-recipe-own-cloud-cf-preview.js');
const html=read('index.html');
const voice=html.match(/<script id="lenaBookVoiceV1">([\s\S]*?)<\/script>/)[1];
function setup({server='https://vhsrupphzcjkdrusonzh.supabase.co'}={}){
 const key='hh-supabase-health-session-v1',map=new Map(),events={},calls=[];
 let writes=0,changeDuringVerify=false;
 const token='qa-token';
 const store={getItem:k=>map.get(k)||null,setItem:(k,v)=>{writes++;map.set(k,v)},removeItem:k=>{writes++;map.delete(k)}};
 const setSession=t=>map.set(key,JSON.stringify({access_token:t,refresh_token:'qa-refresh',expires_at:Math.floor(Date.now()/1000)+3600}));
 const w={HH_CENTRAL_VAULT:{supabaseUrl:server,publishableKey:'QA_PUBLIC'},localStorage:{getItem:()=>null},sessionStorage:store,addEventListener:(k,fn)=>{events[k]=fn},removeEventListener:k=>{delete events[k]}};
 async function fetch(url,opts){
  calls.push({url,headers:opts.headers});
  assert.equal(url,server+'/auth/v1/user');
  if(changeDuringVerify)setSession('other-session');
  return {ok:true,json:async()=>({id:'qa-owner'}),text:async()=>JSON.stringify({id:'qa-owner'})};
 }
 vm.runInNewContext(source,{window:w,fetch,AbortSignal});
 return {cloud:w.HH_RECIPE_OWN_CLOUD_V1,events,calls,token,setSession,clear:()=>map.delete(key),change:()=>{changeDuringVerify=true},writes:()=>writes};
}
test('both original microphones share authenticated Voice IN and the common gauge',()=>{
 new vm.Script(voice);
 assert.match(html,/sho-global-cost-gauge-v1\.js/);
 assert.match(html,/sho-field-voice-v1\.js/);
 assert.match(voice,/bookSearchVoice/);assert.match(voice,/bookCookVoice/);
 assert.match(voice,/SHOFieldVoice\?\.bind/);
 assert.match(voice,/getVoiceClient/);assert.match(voice,/hasVoiceSession/);
 assert.match(voice,/jumpLocal\(p\)/);
 assert.doesNotMatch(voice,/SpeechRecognition|rebelChef\?\.submit|\.submit\(|fetch\(/);
});
test('existing session is reused without writing credentials; identity is verified',async()=>{
 const x=setup(),client=x.cloud.getVoiceClient();assert.equal(x.cloud.hasVoiceSession(),false);
 assert.equal((await client.auth.getSession()).data.session,null);assert.equal(x.calls.length,0);
 x.setSession(x.token);assert.equal(x.cloud.hasVoiceSession(),true);
 const session=(await client.auth.getSession()).data.session;
 assert.equal(session.access_token,x.token);assert.equal(session.user.id,'qa-owner');
 assert.equal((await client.auth.getUser(x.token)).data.user.id,'qa-owner');
 assert.equal(x.writes(),0);
 x.clear();assert.equal((await client.auth.getSession()).data.session,null);
 assert.equal((await client.auth.getUser(x.token)).data.user,null);
});
test('wrong server and session changes fail closed without external inference',async()=>{
 const x=setup({server:'https://example.test'});x.setSession(x.token);
 assert.equal((await x.cloud.getVoiceClient().auth.getSession()).data.session,null);assert.equal(x.calls.length,0);
 const y=setup();y.setSession(y.token);y.change();
 assert.equal((await y.cloud.getVoiceClient().auth.getUser(y.token)).data.user,null);
});
test('auth change immediately invalidates the previous meter and voice session',async()=>{
 const x=setup(),events=[];x.setSession(x.token);
 const sub=x.cloud.getVoiceClient().auth.onAuthStateChange((e,s)=>events.push([e,s]));
 x.clear();x.events['healthhub:central-auth-changed']();
 assert.equal(events[0][0],'SIGNED_OUT');assert.equal(events[0][1],null);
 sub.data.subscription.unsubscribe();assert.equal(x.events['healthhub:central-auth-changed'],undefined);
});
