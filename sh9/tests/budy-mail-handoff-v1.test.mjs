import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {eventHash,parseEventHash,consumeEventHash,projectResolvedMail,attachBudyRelay} from '../shared/budy-mail-handoff-v1.mjs';
const id='12345678-1234-4234-8234-123456789abc', cid='22345678-1234-4234-8234-123456789abc';
const base='https://example.org/berlet-app/sh9/';
const valid=()=>({kind:'sho-connect-one-mail-v1',eventId:id,expiresAt:Date.now()+30000,silent:false,vibration:true});
const response={kind:'mail',eventId:id,profile:'z',provider:'gmail',connectionId:cid,itemId:'abc123'};
const connection={profile:'z',provider:'gmail',connectionId:cid,status:'active'};
test('opaque fragment only; consumes valid and malformed Budy links',()=>{
 assert.equal(parseEventHash(eventHash(id)),id);
 assert.equal(eventHash('https://evil.example/'),'');
 assert.equal(parseEventHash('#sho-budy-event-'+id+'?private=1'),null);
 let replacement;const location={hash:eventHash(id),pathname:'/live.html',search:'?x=1'};
 const history={state:null,replaceState:(s,t,url)=>replacement=url};
 assert.equal(consumeEventHash({location,history}),id);assert.equal(replacement,'/live.html?x=1');
 location.hash='#sho-budy-event-bad';replacement=null;assert.equal(consumeEventHash({location,history}),null);assert.equal(replacement,'/live.html?x=1');
});
test('exact target must be active in the current profile and match event',()=>{
 const context={profile:'z',id,connections:[connection]};
 assert.deepEqual(projectResolvedMail(response,context),{connection,itemId:'abc123'});
 for(const raw of [{...response,profile:'m'},{...response,provider:'outlook'},{...response,eventId:cid},{...response,subject:'private'},{...response,itemId:'\ninvalid'},null])assert.equal(projectResolvedMail(raw,context),null);
 assert.equal(projectResolvedMail(response,{...context,connections:[{...connection,status:'revoked'}]}),null);
 assert.equal(projectResolvedMail(response,{...context,profile:'m'}),null);
});
test('relay trusts current controller only, validates original payload, suppresses second sound',async()=>{
 const controller={},calls=[];let listener;
 const sw={controller,addEventListener:(type,fn)=>listener=fn,removeEventListener:(type,fn)=>{if(listener===fn)listener=null}};
 const detach=attachBudyRelay({serviceWorker:sw,indicator:{offer:async e=>calls.push(e)}});
 const data={kind:'sho-budy-mail-relay-v1',event:valid()};
 listener({source:{},data});listener({source:controller,data:{...data,event:{...data.event,subject:'private'}}});
 listener({source:controller,data:{...data,event:{...data.event,silent:true,vibration:true}}});
 listener({source:controller,data});await Promise.resolve();
 assert.equal(calls.length,1);assert.equal(calls[0].silent,true);assert.equal(calls[0].vibration,false);
 detach();assert.equal(listener,null);
});
const source=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
function worker(enabled){
 const events=new Map(),shown=[],opened=[],relays=[];
 const focused={url:base+'index.html',focused:true,visibilityState:'visible',postMessage:x=>relays.push(x)};
 const other={url:base+'other.html',focused:false,visibilityState:'visible',postMessage:()=>{throw Error('wrong client')}};
 const self={location:new URL(base+'sw.js'),registration:{scope:base,showNotification:async(title,opts)=>shown.push({title,opts})},clients:{matchAll:async options=>options.includeUncontrolled?[]:[other,focused],openWindow:async url=>opened.push(url)},addEventListener:(name,fn)=>events.set(name,fn)};
 vm.runInNewContext(enabled?source.replace('const BUDY_MAIL_HANDOFF=false;','const BUDY_MAIL_HANDOFF=true;'):source,{self,URL,caches:{},fetch:()=>{}});
 async function dispatch(name,input){let pending;events.get(name)({...input,waitUntil:p=>pending=p});await pending;}
 return {shown,opened,relays,push:data=>dispatch('push',{data:{json:()=>data}}),click:data=>dispatch('notificationclick',{notification:{data,close(){}}})};
}
test('release gate off preserves existing generic notification',async()=>{
 assert.match(source,/const BUDY_MAIL_HANDOFF=false;/);
 const w=worker(false);await w.push(valid());assert.equal(w.relays.length,0);assert.equal(w.shown[0].opts.data.eventId,undefined);
 await w.click(w.shown[0].opts.data);assert.equal(w.opened[0],base+'connect-one/live.html');
});
test('gated pilot relays only opaque event to focused window; no private fields',async()=>{
 const w=worker(true);await w.push({...valid(),subject:'private'});assert.equal(w.shown.length,0);
 await w.push(valid());assert.equal(w.shown.length,1);assert.equal(w.shown[0].opts.data.eventId,id);assert.equal(w.relays.length,1);
 assert.equal(w.relays[0].event.eventId,id);assert.equal(w.shown[0].opts.silent,false);
 await w.click(w.shown[0].opts.data);assert.equal(w.opened[0],base+'connect-one/live.html'+eventHash(id));
 await w.click({kind:'sho-connect-one-mail-v1',eventId:'https://evil.example/'});assert.equal(w.opened[1],base+'connect-one/live.html');
 await w.click({kind:'sho-test-v3',eventId:id});assert.equal(w.opened[2],base+'notification-center/');
});
