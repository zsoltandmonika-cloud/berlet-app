import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recipientAddress,recipientSuggestions,participantGroups,addSelectedRecipients} from './recipient-intelligence.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const scope={profile:'m',ownerId:a,sessionId:b,accounts:[{profile:'m',provider:'gmail',connectionId:c,status:'active'}]};
const now=Date.parse('2026-12-28T12:00:00Z');
const base={profile:'m',ownerId:a,sessionId:b,provider:'gmail',connectionId:c,source:'history',lastUsedAt:now-1000,count:2};
const r=(email,name,more={})=>({...base,email,name,...more});
test('strict addresses and no header injection',()=>{
 for(const bad of ['x','x@a','a..b@example.com','a@example.com\nBcc: b@example.com','Name <a@example.com>','a,b@example.com',null])assert.equal(recipientAddress(bad),null);
 assert.equal(recipientAddress('  a+test@example.com  '),'a+test@example.com');
});
test('accent-insensitive prefix, exact address, dedup and explicit exclusion',()=>{
 const rows=[r('a@example.com','Ágnes'),r('A@example.com','Ágnes',{count:9}),r('b@example.com','Ágota',{lastUsedAt:now-10}),r('c@example.com','Nagy Ágnes'),r('d@example.com','Béla')];
 assert.deepEqual(recipientSuggestions({scope,rows,query:'agnes',now}).map(x=>x.email),['a@example.com','c@example.com']);
 assert.deepEqual(recipientSuggestions({scope,rows,query:'ag',exclude:['A@example.com'],now}).map(x=>x.email),['b@example.com','c@example.com']);
 assert.equal(recipientSuggestions({scope,rows,query:'a@example.com',now})[0].count,9);
});
test('fails closed across owner, session, profile, account and disconnected binding',()=>{
 const rows=[r('ok@example.com','OK'),r('z@example.com','Z',{profile:'z'}),r('session@example.com','X',{sessionId:c}),r('owner@example.com','X',{ownerId:b}),r('account@example.com','X',{connectionId:a}),r('provider@example.com','X',{provider:'m365'})];
 assert.deepEqual(recipientSuggestions({scope,rows,now}).map(x=>x.email),['ok@example.com']);
 assert.deepEqual(recipientSuggestions({scope:{...scope,accounts:[]},rows,now}),[]);
 assert.throws(()=>recipientSuggestions({scope:{...scope,accounts:[{...scope.accounts[0],status:'reauthentication_required'}]},rows,now}),/invalid_recipient_scope/);
});
test('groups stay account-scoped, dedup and never auto-add',()=>{
 const members=[{email:'one@example.com'},{email:'two@example.com'}],g={...base,members};
 const suggestions=participantGroups({scope,groups:[g,{...g,profile:'z'},{...g,members:[...members,{email:'bad'}]}],now});
 assert.equal(suggestions.length,1);
 const selected=addSelectedRecipients([],suggestions[0].members);
 assert.equal(selected.length,2);
 assert.equal(addSelectedRecipients(selected,[{email:'ONE@example.com'}]).length,2);
 assert.deepEqual(addSelectedRecipients([],[]),[]);
});

test('mail predictive ranking blends frequency and recency without changing default Calendar ranking',()=>{
 const rows=[r('rare@example.com','Ágnes',{count:1,lastUsedAt:now-1000}),r('often@example.com','Ágnes',{count:20,lastUsedAt:now-86400000}),r('exact@example.com','A',{count:1,lastUsedAt:now-86400000*20}),r('private@example.com','Ágnes',{profile:'z',count:1000})];
 assert.deepEqual(recipientSuggestions({scope,rows,query:'ag',now}).map(x=>x.email),['rare@example.com','often@example.com']);
 assert.deepEqual(recipientSuggestions({scope,rows,query:'ag',now,ranking:'predictive'}).map(x=>x.email),['often@example.com','rare@example.com']);
 assert.equal(recipientSuggestions({scope,rows,query:'a',now,ranking:'predictive'})[0].email,'exact@example.com');
});
