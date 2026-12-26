import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReadAdapter} from './provider-read.mjs';
const window={start:'2026-12-26T00:00:00Z',end:'2026-12-27T00:00:00Z'};
test('Gmail inbox requests only subject and metadata; unread and next token',async()=>{
 const calls=[];const a=createReadAdapter({provider:'gmail',getJson:async(url,o)=>{calls.push([url,o]);return calls.length===1?{messages:[{id:'abc'}],nextPageToken:'x+y'}:{id:'abc',internalDate:'1760000000000',labelIds:['UNREAD'],payload:{headers:[{name:'Subject',value:'test'}]},body:'not returned'}}});
 const r=await a.inbox();assert.equal(r.rows[0].title,'test');assert.equal(r.rows[0].unread,true);assert.equal(r.next,'x+y');assert.ok(calls.every(x=>x[1].method==='GET'));assert.ok(calls[1][0].includes('format=metadata'));assert.equal('body' in r.rows[0],false);
});
test('Graph mailbox metadata with immutable IDs',async()=>{
 let h;const a=createReadAdapter({provider:'m365',getJson:async(u,o)=>{h=o.headers;return {value:[{id:'a',subject:'test',receivedDateTime:'2026-12-26T09:00:00Z',isRead:true}]}}});
 const r=await a.inbox();assert.equal(r.rows[0].unread,false);assert.ok(h.Prefer.includes('ImmutableId'));
});
test('Reject foreign nextLink before transport',async()=>{
 let called=0;const a=createReadAdapter({provider:'outlook',getJson:async()=>{called++;return {value:[]}}});
 await assert.rejects(a.inbox({cursor:'https://evil.example/?x=1'}),/unsafe_graph_nextlink/);assert.equal(called,0);
});
test('Graph calendar UTC, private masking and explicit all-day warning',async()=>{
 const a=createReadAdapter({provider:'outlook',getJson:async()=>({value:[{id:'a',subject:'secret',sensitivity:'private',start:{dateTime:'2026-12-26T09:00:00',timeZone:'UTC'},end:{dateTime:'2026-12-26T10:00:00',timeZone:'UTC'}},{id:'b',isAllDay:true}]})});
 const r=await a.calendar(window);assert.equal(r.rows.length,1);assert.equal(r.rows[0].title,'Privát esemény');assert.equal(r.warnings[0].code,'all_day_not_supported');
});
test('Google timed event and pagination',async()=>{
 const a=createReadAdapter({provider:'gmail',getJson:async()=>({items:[{id:'a',summary:'test',start:{dateTime:'2026-12-26T10:00:00+01:00'},end:{dateTime:'2026-12-26T11:00:00+01:00'}}],nextPageToken:'next'})});
 const r=await a.calendar(window);assert.equal(r.rows[0].start,'2026-12-26T09:00:00.000Z');assert.equal(r.next,'next');
});
test('Reject mismatched Gmail message identity',async()=>{
 let n=0;const a=createReadAdapter({provider:'gmail',getJson:async()=>++n===1?{messages:[{id:'a'}]}:{id:'b'}});
 await assert.rejects(a.inbox(),/message_id_mismatch/);
});
test('Reject calendar cursor from mail collection',async()=>{
 const a=createReadAdapter({provider:'outlook',getJson:async()=>{throw Error('must_not_call')}});
 await assert.rejects(a.calendar({...window,cursor:'https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$skip=10'}),/unsafe_graph_nextlink/);
});
test('Reject invalid window and unknown providers',async()=>{
 assert.throws(()=>createReadAdapter({provider:'unknown',getJson:()=>{}}),/invalid_adapter/);
 const a=createReadAdapter({provider:'gmail',getJson:async()=>{throw Error('must_not_call')}});
 await assert.rejects(a.calendar({start:window.end,end:window.start}),/invalid_calendar_window/);
});
