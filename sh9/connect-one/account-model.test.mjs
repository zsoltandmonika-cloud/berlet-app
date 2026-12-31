import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountKey,createAccount,accountsForProfile,upsertAccount,normalizeRecord,applyDelta,listRecords} from './account-model.mjs';
const account=(profile='z',provider='gmail',id='fixture-1',extra={})=>createAccount({profile,provider,id,label:'Synthetic account',...extra});
const mail=(id='item',at='2026-12-26T10:00:00Z',unread=true)=>({id,at,unread,title:'Synthetic mail'});
const event=(id='item',start='2026-12-26T10:00:00+01:00',end='2026-12-26T11:00:00+01:00')=>({id,start,end,title:'Synthetic event'});
test('10 accounts per profile across all three providers',()=>{
 let rows=[];for(const p of ['z','m'])for(let i=0;i<10;i++)rows=upsertAccount(rows,p,{profile:p,provider:['gmail','outlook','m365'][i%3],id:String(i),label:'Fixture '+i});
 assert.equal(rows.length,20);assert.equal(accountsForProfile(rows,'z').length,10);assert.equal(accountsForProfile(rows,'m').length,10);
});
test('account identity includes profile and provider',()=>{
 assert.equal(new Set([accountKey('z','gmail','1'),accountKey('m','gmail','1'),accountKey('z','outlook','1')]).size,3);
});
test('settings update replaces same account only',()=>{
 const z=account(),m=account('m');const rows=upsertAccount([z,m],'z',{...z,color:'#FFFFFF',notifications:false});assert.equal(rows.length,2);assert.equal(rows.find(a=>a.profile==='z').notifications,false);assert.equal(rows.find(a=>a.profile==='m'),m);
});
test('reject invalid profile, provider, preference and cross-profile account',()=>{
 assert.throws(()=>account('x'),/invalid_profile/);assert.throws(()=>account('z','unknown'),/invalid_provider/);assert.throws(()=>account('z','gmail','1',{color:'red'}),/invalid_preferences/);assert.throws(()=>upsertAccount([],'z',account('m')),/profile_mismatch/);
});
test('explicit metadata allowlist excludes credentials and bodies',()=>{
 const a=account('z','gmail','1',{accessToken:'fake'});const r=normalizeRecord(a,'mail',{...mail(),body:'fake body',token:'fake'});assert.equal('accessToken' in a,false);assert.equal('body' in r,false);assert.equal('token' in r,false);
});
test('same external ID across accounts and kinds remains distinct',()=>{
 const a=account(),b=account('z','outlook'),c=account('m');let rows=[];for(const x of [a,b,c])rows=applyDelta(rows,x.profile,x,'mail',{upserts:[mail()]});rows=applyDelta(rows,'z',a,'calendar',{upserts:[event()]});assert.equal(new Set(rows.map(r=>r.key)).size,4);assert.equal(listRecords(rows,[a,b,c],'z','mail').length,2);assert.equal(listRecords(rows,[a,b,c],'m','mail').length,1);
});
test('replayed update is idempotent and preserves unread changes',()=>{
 const a=account();let rows=applyDelta([],'z',a,'mail',{upserts:[mail()]});const delta={upserts:[mail('item','2026-12-26T10:00:00Z',false)]};rows=applyDelta(applyDelta(rows,'z',a,'mail',delta),'z',a,'mail',delta);assert.equal(rows.length,1);assert.equal(rows[0].unread,false);
});
test('delta deletion cannot affect another account or collection',()=>{
 const a=account(),b=account('m');let rows=applyDelta([],'z',a,'mail',{upserts:[mail()]});rows=applyDelta(rows,'m',b,'mail',{upserts:[mail()]});rows=applyDelta(rows,'z',a,'calendar',{upserts:[event()]});rows=applyDelta(rows,'z',a,'mail',{removed:['item']});assert.equal(rows.length,2);assert.ok(rows.some(r=>r.profile==='m'));assert.ok(rows.some(r=>r.kind==='calendar'));
});
test('reject cross-profile or ambiguous delta without mutating input',()=>{
 const a=account();const rows=applyDelta([],'z',a,'mail',{upserts:[mail()]});assert.throws(()=>applyDelta(rows,'m',a,'mail',{removed:['item']}),/profile_mismatch/);assert.throws(()=>applyDelta(rows,'z',a,'mail',{upserts:[mail()],removed:['item']}),/ambiguous_delta/);assert.equal(rows.length,1);
});
test('mail sort is newest-first; calendar sort earliest-first',()=>{
 const a=account();let rows=applyDelta([],'z',a,'mail',{upserts:[mail('old'),mail('new','2026-12-27T10:00:00Z')]});rows=applyDelta(rows,'z',a,'calendar',{upserts:[event('later','2026-12-27T10:00:00Z','2026-12-27T11:00:00Z'),event('first')]});assert.deepEqual(listRecords(rows,[a],'z','mail').map(r=>r.id),['new','old']);assert.deepEqual(listRecords(rows,[a],'z','calendar').map(r=>r.id),['first','later']);assert.equal(listRecords(rows,[a],'z','calendar')[0].start,'2026-12-26T09:00:00.000Z');
});
test('account selection and calendar visibility are independent',()=>{
 const a=account(),b=account('z','m365','1',{calendarVisible:false});let rows=[];for(const x of [a,b]){rows=applyDelta(rows,'z',x,'mail',{upserts:[mail()]});rows=applyDelta(rows,'z',x,'calendar',{upserts:[event()]})}assert.equal(listRecords(rows,[a,b],'z','mail',[b.key]).length,1);assert.equal(listRecords(rows,[a,b],'z','calendar',[b.key]).length,0);assert.equal(listRecords(rows,[a,b],'z','calendar').length,1);
});
test('reject missing timezone, invalid interval and unrecognized record kind',()=>{
 const a=account();assert.throws(()=>normalizeRecord(a,'mail',mail('1','2026-12-26T10:00:00')),/invalid_time/);assert.throws(()=>normalizeRecord(a,'calendar',event('1','2026-12-26T11:00:00Z','2026-12-26T10:00:00Z')),/invalid_interval/);assert.throws(()=>normalizeRecord(a,'sms',mail()),/invalid_kind/);
});

test('mail domain projection remains optional and does not propagate mailbox or invalid domain',()=>{
 const a=account('z','outlook');
 const r=normalizeRecord(a,'mail',{...mail(),sender:'Allegro',senderDomain:'ERTESITESEK.ALLEGRO.HU',senderAddress:'notice@allegro.hu'});
 assert.equal(r.senderDomain,'ertesitesek.allegro.hu');assert.equal('senderAddress' in r,false);
 for(const d of ['','news@allegro.hu','allegro.hu/','allegro..hu','-allegro.hu','allegro.hu.','a'.repeat(254),null,{}])assert.equal('senderDomain' in normalizeRecord(a,'mail',{...mail(),senderDomain:d}),false);
 assert.equal('senderDomain' in normalizeRecord(a,'calendar',{...event(),senderDomain:'allegro.hu'}),false);
});

 test('only narrow decorative brand hint survives mail normalization',()=>{
 const a=account('z','outlook');const raw={...mail(),senderDomain:'MENEDZSERPRAXIS.HU',senderBrandHint:'adopraxis'};assert.equal(normalizeRecord(a,'mail',raw).senderBrandHint,'adopraxis');for(const patch of [{senderDomain:'example.invalid'},{senderBrandHint:'unknown'},{senderBrandHint:null},{senderDomain:null}])assert.equal('senderBrandHint' in normalizeRecord(a,'mail',{...raw,...patch}),false);assert.equal('senderBrandHint' in normalizeRecord(a,'calendar',{...event(),senderBrandHint:'adopraxis',senderDomain:'menedzserpraxis.hu'}),false);
 });
