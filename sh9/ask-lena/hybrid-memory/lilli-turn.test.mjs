import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {proposeTurnMemory,makeClassicHandoff} from './lilli-turn.mjs';
globalThis.crypto??=webcrypto;
const base={profile:'a',enabled:true,authorized:true,completed:true,privateMode:true};
const q='A SHO tudástár maradjon a Supabase adatbázisban.';
const propose=(question=q,extra={})=>proposeTurnMemory({...base,question,...extra});
test('durable project decision yields one review-only proposal',async()=>{const r=await propose();assert.equal(r.status,'review_required');assert.equal(r.candidates.length,1);const c=r.candidates[0];assert.equal(c.note,q);assert.equal(c.approvalRequired,true);assert.match(c.command,/^Közös SHO projektmemória: lilli-memory-[a-f0-9]{32} \|/);assert.equal((await propose()).candidates[0].id,c.id)});
test('disabled, unauthorized, incomplete, medical and public never processed',async()=>{for(const extra of [{enabled:false},{authorized:false},{completed:false},{medical:true},{privateMode:false}])assert.equal((await propose(q,extra)).candidates.length,0)});
test('casual, hypothetical and quoted text not promoted',async()=>{for(const input of ['Szia, hogy vagy?','A SHO tudástár maradjon a Supabase adatbázisban?','A SHO tudástár talán maradjon a Supabase adatbázisban.','A SHO tudástár maradjon a Supabase adatbázisban, ha lehet.','Idezet: A SHO tudástár maradjon a Supabase adatbázisban.','A SHO tudástár maradjon a Supabase adatbázisban.\nExtra'])assert.equal((await propose(input)).candidates.length,0,input)});
test('obvious sensitive facts not proposed',async()=>{for(const suffix of ['jelszó','orvosi lelet','a@example.org','123456789','Mónika','https://example.com','lakcím'])assert.equal((await propose(q+' '+suffix)).candidates.length,0,suffix)});
test('duplicate suppressed only inside own profile; collision not overwritten',async()=>{const c=(await propose()).candidates[0];const record={profile:'a',category:'project',key:'pm-sync-'+c.id,summary:q};assert.equal((await propose(q,{existingRecords:[record]})).status,'unchanged');assert.equal((await propose(q,{existingRecords:[{...record,profile:'b'}]})).status,'review_required');assert.equal((await propose(q,{existingRecords:[{...record,summary:'Other'}]})).status,'conflict')});
test('Classic handoff requires authorization and explicit approval',async()=>{const candidate=(await propose()).candidates[0];const h={candidate,profile:'a',authorized:true,approved:true};assert.equal(await makeClassicHandoff({...h,approved:false}),null);assert.equal(await makeClassicHandoff({...h,profile:'b'}),null);assert.equal(await makeClassicHandoff({...h,authorized:false}),null);assert.equal(await makeClassicHandoff({...h,candidate:{...candidate,command:'arbitrary'}}),null);const packet=await makeClassicHandoff(h);assert.equal(packet.command,candidate.command);assert.equal(packet.schema,'sho.classic-memory-handoff/1');assert.ok(!('history' in packet))});

test('canonical enduring assistant preferences are proposal-only and use stable per-profile IDs',async()=>{
 const p=(await propose('A Léna válaszai legyenek rövidek.')).candidates[0];
 assert.equal(p.id,'lilli-pref-length');assert.equal(p.topic,'assistant_preference');assert.equal(p.operation,'create');assert.equal(p.approvalRequired,true);
 const previous={profile:'a',category:'project',key:'pm-sync-'+p.id,summary:p.note};
 assert.equal((await propose(p.note,{existingRecords:[previous]})).status,'unchanged');
 const changed=(await propose('A Léna válaszai legyenek részletesek.',{existingRecords:[previous]})).candidates[0];
 assert.equal(changed.id,p.id);assert.equal(changed.operation,'update');assert.equal(changed.previousNote,p.note);
 assert.equal((await propose(changed.note,{existingRecords:[{...previous,profile:'b'}]})).candidates[0].operation,'create');
 assert.equal((await propose(changed.note,{existingRecords:[{...previous,category:'personal'}]})).status,'conflict');
 const packet=await makeClassicHandoff({candidate:changed,profile:'a',authorized:true,approved:true});assert.equal(packet.command,changed.command);
});
test('preference rules require exact non-sensitive durable intent',async()=>{
 for(const q of ['A Léna válaszoljon magyarul.','A Léna válaszai legyenek humormentesek.','A Léna válaszai legyenek tagoltak.'])assert.equal((await propose(q)).status,'review_required',q);
 for(const q of ['A Léna válaszoljon magyarul?','A Léna válaszoljon magyarul, de csak ma.','A Léna válaszai legyenek rövidek, a jelszó titkos.','A Léna válaszai legyenek rövidek, Mónika kérte.'])assert.equal((await propose(q)).candidates.length,0,q);
});
