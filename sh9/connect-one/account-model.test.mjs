import test from 'node:test';
import assert from 'node:assert/strict';
import {COLORS,createAccount,normalizeRecord} from './account-model.mjs';

test('new accounts use distinct recognizable provider colors, not warm legacy copper',()=>{
 assert.deepEqual(COLORS,['#EA4335','#0078D4','#7B61A8','#34A853','#64748B']);
 const account=createAccount({profile:'m',provider:'gmail',id:'connection-1',label:'Personal Gmail'});
 assert.equal(account.color,'#EA4335');
});
test('mail projection preserves only explicit optional sender and importance indicators',()=>{
 const account=createAccount({profile:'z',provider:'outlook',id:'connection-2',label:'Work'});
 const row=normalizeRecord(account,'mail',{id:'message-1',title:'Quarterly close',at:'2026-12-28T10:00:00Z',unread:true,sender:'finance@example.com',starred:true,important:false});
 assert.equal(row.sender,'finance@example.com');
 assert.equal(row.starred,true);
 assert.equal(row.important,false);
 const plain=normalizeRecord(account,'mail',{id:'message-2',title:'Update',at:'2026-12-28T10:00:00Z',unread:false,starred:'yes',important:1,sender:42});
 assert.equal(Object.hasOwn(plain,'starred'),false);
 assert.equal(Object.hasOwn(plain,'important'),false);
 assert.equal(Object.hasOwn(plain,'sender'),false);
});

test('optional sender domain survives browser projection without full sender address',()=>{
 const a=createAccount({profile:'z',provider:'outlook',id:'connection-2',label:'Fixture'});
 const raw={id:'message-1',title:'Fixture',at:'2026-12-28T10:00:00Z',unread:true,sender:'Allegro'};
 const row=normalizeRecord(a,'mail',{...raw,senderDomain:'ERTESITESEK.ALLEGRO.HU',senderAddress:'notice@allegro.hu'});
 assert.equal(row.senderDomain,'ertesitesek.allegro.hu');assert.equal('senderAddress' in row,false);
 for(const d of ['','news@allegro.hu','allegro.hu/','allegro..hu','-allegro.hu','allegro.hu.','a'.repeat(254),null,{}])assert.equal('senderDomain' in normalizeRecord(a,'mail',{...raw,senderDomain:d}),false);
 assert.equal('senderDomain' in normalizeRecord(a,'mail',raw),false);
});

 test('only narrow AdóPraxis hint survives browser normalization',()=>{
 const a=createAccount({profile:'m',provider:'outlook',id:'connection-2',label:'Fixture'});const raw={id:'message-1',title:'Fixture',at:'2026-12-28T10:00:00Z',unread:true,sender:'AdóPraxis',senderDomain:'MENEDZSERPRAXIS.HU',senderBrandHint:'adopraxis'};assert.equal(normalizeRecord(a,'mail',raw).senderBrandHint,'adopraxis');for(const patch of [{senderDomain:'example.invalid'},{senderBrandHint:'unknown'},{senderBrandHint:null},{senderDomain:null}])assert.equal('senderBrandHint' in normalizeRecord(a,'mail',{...raw,...patch}),false);
 });
