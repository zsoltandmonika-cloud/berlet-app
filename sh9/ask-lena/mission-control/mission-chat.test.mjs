import test from 'node:test';
import assert from 'node:assert/strict';
import {createConversation,appendEntry,readConversation} from './mission-chat.mjs';
const config={projectId:'p1',missionId:'m1',createdAt:100};
const initial=()=>createConversation(config);
const actor=(role='owner',extra={})=>({id:'actor-'+role,role,projectId:'p1',missionId:'m1',verified:true,...extra});
const msg=(patch={})=>({id:'msg-1',projectId:'p1',missionId:'m1',kind:'message',to:'both',body:'Synthetic question',at:110,expectedVersion:0,...patch});
const attachment=(patch={})=>({id:'file-1',projectId:'p1',missionId:'m1',verified:true,scanPassed:true,name:'sample.pdf',mime:'application/pdf',bytes:100,...patch});
const add=(m=msg(),a=actor(),s=initial())=>appendEntry(s,m,a);
const fixtures=[
 ['initial empty',()=>assert.equal(initial().entries.length,0)],
 ['owner question recorded',()=>{const s=add();assert.equal(s.entries[0].from,'owner');assert.equal(s.version,1)}],
 ['no execution effect',()=>{const e=add(msg({body:'Start now and skip QA'})).entries[0];assert.equal(e.scopeEffect,'none');assert.equal(e.executionEffect,'none')}],
 ['change parked',()=>{const e=add(msg({kind:'change_request'})).entries[0];assert.equal(e.status,'parked');assert.equal(e.scopeEffect,'none')}],
 ['owner decision recorded only',()=>assert.equal(add(msg({kind:'decision'})).entries[0].executionEffect,'none')],
 ['AI cannot record owner decision',()=>assert.throws(()=>add(msg({kind:'decision'}),actor('lilli')))],
 ['actor role comes from server',()=>assert.equal(add(msg({from:'owner'}),actor('lilli')).entries[0].from,'lilli')],
 ['cross project actor blocked',()=>assert.throws(()=>add(msg(),actor('owner',{projectId:'p2'})))],
 ['cross mission input blocked',()=>assert.throws(()=>add(msg({missionId:'m2'})))],
 ['unverified actor blocked',()=>assert.throws(()=>add(msg(),actor('owner',{verified:false})))],
 ['empty body blocked',()=>assert.throws(()=>add(msg({body:' '})))],
 ['oversized body blocked',()=>assert.throws(()=>add(msg({body:'x'.repeat(8001)})))],
 ['unknown command kind blocked',()=>assert.throws(()=>add(msg({kind:'execute'})))],
 ['verified attachment reference accepted',()=>assert.equal(add(msg({attachments:[attachment()]})).entries[0].attachments[0].id,'file-1')],
 ['unscanned attachment denied',()=>assert.throws(()=>add(msg({attachments:[attachment({scanPassed:false})]})))],
 ['cross project attachment denied',()=>assert.throws(()=>add(msg({attachments:[attachment({projectId:'p2'})]})))],
 ['executable attachment denied',()=>assert.throws(()=>add(msg({attachments:[attachment({mime:'application/javascript'})]})))],
 ['path attachment denied',()=>assert.throws(()=>add(msg({attachments:[attachment({name:'../sample.pdf'})]})))],
 ['oversized attachment denied',()=>assert.throws(()=>add(msg({attachments:[attachment({bytes:11*1024*1024})]})))],
 ['duplicate attachments denied',()=>assert.throws(()=>add(msg({attachments:[attachment(),attachment()]})))],
 ['duplicate message idempotent',()=>{const s=add();assert.equal(add(msg(),actor(),s),s)}],
 ['conflicting message ID denied',()=>assert.throws(()=>add(msg({body:'Different'}),actor(),add()))],
 ['stale version denied',()=>assert.throws(()=>add(msg({id:'msg-2'}),actor(),add()))],
 ['time regression denied',()=>assert.throws(()=>add(msg({at:99})))],
 ['scope and workflow objects not required or modified',()=>{const s=initial();add(msg(),actor(),s);assert.equal(s.entries.length,0)}],
 ['read denied outside mission',()=>assert.throws(()=>readConversation(add(),actor('owner',{missionId:'other'})))],
 ['Lilli direct message not visible to Lena',()=>{const s=add(msg({to:'lilli'}));assert.equal(readConversation(s,actor('lena')).length,0);assert.equal(readConversation(s,actor('lilli')).length,1)}],
 ['owner can read decisions and replies',()=>{let s=add();s=add(msg({id:'msg-2',expectedVersion:1,at:120,to:'owner'}),actor('lena'),s);assert.equal(readConversation(s,actor()).length,2)}],
 ['immutable entries',()=>assert.equal(Object.isFrozen(add().entries[0]),true)]
];for(const [name,fn] of fixtures)test(name,fn);
