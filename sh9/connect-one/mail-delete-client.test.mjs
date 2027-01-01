import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectOneClient} from './live-client.mjs';
import {accountKey} from './account-model.mjs';

const connectionId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const address='fixture@example.com';
const session={accessToken:'header.payload.signature',ownerId:'owner-fixture',sessionId:'session-fixture'};

function harness({provider='gmail',mailWriteEnabled=false,mailDeleteEnabled=false}={}){
 const calls=[];
 const getSession=async()=>({...session});
 const fetcher=async(_url,options)=>{
  const body=JSON.parse(options.body);
  calls.push(body);
  const key=accountKey(body.profile,body.provider,body.connectionId);
  if(body.kind==='mail-identity')return new Response(JSON.stringify({
   profile:body.profile,accountKey:key,kind:'mail-identity',address,
   capabilities:{send:mailWriteEnabled,markRead:mailWriteEnabled,delete:mailDeleteEnabled}
  }),{status:200,headers:{'content-type':'application/json'}});
  if(body.kind==='mail-action')return new Response(JSON.stringify({
   profile:body.profile,accountKey:key,kind:'mail-action',
   result:{action:body.mailAction.action,accepted:true}
  }),{status:200,headers:{'content-type':'application/json'}});
  return new Response(JSON.stringify({error:'unexpected_fixture_request'}),{status:400,headers:{'content-type':'application/json'}});
 };
 const api=createConnectOneClient({
  apiOrigin:'https://fixture.invalid',
  callbackUrl:'https://fixture.invalid/callback',
  getSession,fetcher,mailWriteEnabled,mailDeleteEnabled
 });
 const connection={profile:'m',provider,connectionId,status:'active'};
 const deleteAction={action:'delete',confirmed:true,expectedSender:address,messageId:'original123',...(provider==='gmail'?{}:{folder:'inbox'})};
 return {api,connection,deleteAction,calls};
}

for(const provider of ['gmail','outlook']){
 test(provider+' delete-only client permits recoverable delete without enabling other writes',async()=>{
  const {api,connection,deleteAction,calls}=harness({provider,mailWriteEnabled:false,mailDeleteEnabled:true});
  const identity=await api.mailIdentity('m',connection);
  assert.equal(identity.address,address);
  assert.deepEqual(identity.capabilities,{send:false,markRead:false,delete:true});
  assert.deepEqual(await api.mailAction('m',connection,{mailAction:deleteAction}),{action:'delete',accepted:true});
  for(const action of ['send','reply','forward','mark-read']){
   await assert.rejects(api.mailAction('m',connection,{mailAction:{action,confirmed:true}}),/mail_write_disabled/);
  }
  assert.deepEqual(calls.map(x=>x.kind),['mail-identity','mail-action']);
  assert.equal(calls[1].mailAction.action,'delete');
 });

 test(provider+' general mail-write permission does not implicitly enable delete',async()=>{
  const {api,connection,deleteAction,calls}=harness({provider,mailWriteEnabled:true,mailDeleteEnabled:false});
  const identity=await api.mailIdentity('m',connection);
  assert.equal(identity.capabilities.send,true);
  assert.equal(identity.capabilities.delete,false);
  await assert.rejects(api.mailAction('m',connection,{mailAction:deleteAction}),/mail_write_disabled/);
  assert.deepEqual(await api.mailAction('m',connection,{mailAction:{action:'send',confirmed:true}}),{action:'send',accepted:true});
  assert.deepEqual(calls.map(x=>x.kind),['mail-identity','mail-action']);
 });
}

test('mail identity remains closed when neither write nor delete is enabled',async()=>{
 const {api,connection}=harness({mailWriteEnabled:false,mailDeleteEnabled:false});
 await assert.rejects(api.mailIdentity('m',connection),/mail_write_disabled/);
});


const sendConnection={profile:'z',provider:'outlook',connectionId,status:'active'};
const sendAction={action:'reply',confirmed:true,expectedSender:address,expectedReplyTo:['reply@example.com'],
 messageId:'AAMkAGI1-fixture',folder:'inbox',body:'Test reply'};
function sendHarness(makeResponse){
 let calls=0;
 const api=createConnectOneClient({
  apiOrigin:'https://fixture.invalid',callbackUrl:'https://fixture.invalid/callback',
  getSession:async()=>({...session}),
  fetcher:async()=>{calls++;return makeResponse()},
  mailWriteEnabled:true,mailFullComposeEnabled:true
 });
 return {api,calls:()=>calls,send:()=>api.mailFullSend('z',sendConnection,{mailAction:sendAction,signal:new AbortController().signal})};
}
test('full send classifies a non-JSON proxy 404 as a definite rejection',async()=>{
 const h=sendHarness(()=>new Response('Not Found',{status:404,headers:{'content-type':'text/plain'}}));
 await assert.rejects(h.send(),{message:'mail_action_rejected'});
 assert.equal(h.calls(),1);
});
test('full send keeps non-JSON 5xx outcomes uncertain and never retries',async()=>{
 const h=sendHarness(()=>new Response('Bad Gateway',{status:502,headers:{'content-type':'text/plain'}}));
 await assert.rejects(h.send(),{message:'mail_action_outcome_unknown'});
 assert.equal(h.calls(),1);
});
test('full send keeps malformed 2xx outcomes uncertain and never retries',async()=>{
 const h=sendHarness(()=>new Response('accepted but not JSON',{status:200,headers:{'content-type':'text/plain'}}));
 await assert.rejects(h.send(),{message:'mail_action_outcome_unknown'});
 assert.equal(h.calls(),1);
});
test('full send maps non-JSON authentication and rate-limit responses safely',async()=>{
 for(const [status,error] of [[401,'reauthentication_required'],[429,'rate_limited']]){
  const h=sendHarness(()=>new Response('Rejected',{status,headers:{'content-type':'text/plain'}}));
  await assert.rejects(h.send(),{message:error});
  assert.equal(h.calls(),1);
 }
});
test('full send accepts only the expected provider response schema',async()=>{
 const h=sendHarness(()=>new Response(JSON.stringify({
  accountKey:accountKey('z','outlook',connectionId),profile:'z',kind:'mail-full-send',
  result:{action:'reply',accepted:true}
 }),{status:200,headers:{'content-type':'application/json'}}));
 assert.deepEqual(await h.send(),{action:'reply',accepted:true});
 assert.equal(h.calls(),1);
});

test('recent list and entire mailbox search bind page token and preserve provider folder',async()=>{
 const token='a'.repeat(32),calls=[];
 const key=accountKey('z','outlook',connectionId);
 const row={key:JSON.stringify([key,'mail','fixture']),accountKey:key,profile:'z',kind:'mail',id:'fixture',title:'old mail',at:'2017-01-01T00:00:00Z',unread:true};
 const api=createConnectOneClient({apiOrigin:'https://fixture.invalid',callbackUrl:'https://fixture.invalid/callback',getSession:async()=>({...session}),fetcher:async(_url,o)=>{
  const b=JSON.parse(o.body);calls.push(b);
  return new Response(JSON.stringify(b.kind==='mail-search'?{accountKey:key,profile:'z',kind:b.kind,rows:[{...row,folder:'archive'}],warnings:[],nextPageToken:token}:{accountKey:key,kind:b.kind,folder:'inbox',rows:[row],warnings:[],complete:false,paginationComplete:false,nextPageToken:token}),{status:200,headers:{'content-type':'application/json'}});
 }});
 const first=await api.snapshot('z',sendConnection,{kind:'mail',folder:'inbox',maxPages:1,mailRecent:true});
 await api.snapshot('z',sendConnection,{kind:'mail',folder:'inbox',maxPages:1,mailRecent:true,mailPageToken:first.nextPageToken});
 const search=await api.searchMailbox('z',sendConnection,{query:'old mail'});
 assert.equal(search.rows[0].folder,'archive');assert.equal(search.rows[0].at,'2017-01-01T00:00:00.000Z');
 assert.equal(calls[0].mailRecent,true);assert.equal(calls[1].mailPageToken,token);
 assert.equal(calls[2].mailQuery,'old mail');assert.equal('folder' in calls[2],false);assert.equal('mailRecent' in calls[2],false);
 await assert.rejects(api.searchMailbox('m',sendConnection,{query:'old mail'}),/invalid_live_response/);
 await assert.rejects(api.searchMailbox('z',sendConnection,{query:'old mail',mailPageToken:'https://evil.example'}),/invalid_mail_search/);
 assert.equal(calls.length,3);
});

test('pull-refresh locks vertical downward gestures only; horizontal swipe stays horizontal',async()=>{
 const {pullDirection}=await import('./mail-pull-refresh.mjs');
 assert.equal(pullDirection(2,5),'pending');assert.equal(pullDirection(4,22),'pull');
 assert.equal(pullDirection(-35,8),'ignore');assert.equal(pullDirection(0,-25),'ignore');
 assert.equal(pullDirection(30,34),'ignore');assert.equal(pullDirection(0,100,'ignore'),'ignore');
 assert.equal(pullDirection(40,90,'pull'),'pull');
});
test('refresh reconciles authoritative head and retains previously loaded older pages',async()=>{
 const {mergeRefreshedMail}=await import('./mail-pull-refresh.mjs');
 const row=(key,day,unread=false)=>({key,at:'2026-12-'+day+'T00:00:00.000Z',unread});
 const previous=[row('removed','30'),row('a','29'),row('b','20'),row('older','15'),{key:'expired',at:'2026-08-01T00:00:00.000Z'}];
 const fresh=[row('new','31',true),row('a','29',true),row('b','20')];
 const now=Date.parse('2027-01-01T00:00:00Z');
 assert.deepEqual(mergeRefreshedMail(previous,fresh,{hasNext:true,now}).map(r=>r.key),['new','a','b','older']);
 assert.equal(mergeRefreshedMail(previous,fresh,{hasNext:true,now})[1].unread,true);
 assert.deepEqual(mergeRefreshedMail(previous,fresh,{hasNext:false,now}),fresh);
 assert.deepEqual(mergeRefreshedMail(previous,[],{hasNext:false,now}),[]);
});
test('touch refresh fires once, only at top and after release; cleanup removes handlers',async()=>{
 const {attachMailPullRefresh}=await import('./mail-pull-refresh.mjs');
 const handlers=new Map(),scroller={scrollTop:0,addEventListener:(n,f)=>handlers.set(n,f),removeEventListener:n=>handlers.delete(n)};
 const target={closest:()=>null},view={contains:()=>true,isConnected:true},indicator={hidden:true,dataset:{},style:{setProperty(){}}},label={textContent:''};
 let calls=0,busy=false,resolve;
 const h=attachMailPullRefresh({scroller,view,indicator,label,isActive:()=>true,isBusy:()=>busy,onRefresh:()=>{calls++;return new Promise(r=>resolve=r)}});
 const emit=(name,x,y)=>{const event={target,touches:name==='touchend'?[]:[{identifier:1,clientX:x,clientY:y}],cancelable:true,preventDefault(){this.prevented=true},stopImmediatePropagation(){}};handlers.get(name)(event);return event};
 emit('touchstart',0,0);assert.equal(emit('touchmove',-80,9).prevented,undefined);emit('touchend',-80,9);assert.equal(calls,0);
 scroller.scrollTop=20;emit('touchstart',0,0);emit('touchmove',0,110);emit('touchend',0,110);assert.equal(calls,0);
 scroller.scrollTop=0;emit('touchstart',0,0);emit('touchmove',1,30);emit('touchend',1,30);assert.equal(calls,0);
 emit('touchstart',0,0);assert.equal(emit('touchmove',0,95).prevented,true);assert.equal(indicator.dataset.state,'ready');assert.equal(calls,0);
 emit('touchend',0,95);assert.equal(calls,1);assert.equal(indicator.dataset.state,'refreshing');
 assert.equal(await h.trigger(),false);resolve(true);await Promise.resolve();assert.equal(indicator.hidden,true);
 busy=true;assert.equal(await h.trigger(),false);assert.equal(calls,1);
 h.dispose();assert.equal(handlers.size,0);assert.equal(await h.trigger(),false);
});
