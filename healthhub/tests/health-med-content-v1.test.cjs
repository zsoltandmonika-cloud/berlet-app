'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const api=require('../health-med-content-v1.js');
test('exact ID and name within active owner; no cross-profile or ambiguous records',()=>{
 const a={id:'a',name:'Synthetic A',strength:'10 mg',schedule:'Saved schedule',purpose:'Saved explanation'};
 const b={id:'a',name:'Synthetic A',strength:'20 mg',purpose:'Other owner'};
 const payload={profiles:{zsolt:{medications:[a]},monika:{medications:[b]}}};
 const key={id:'a',private:true};
 assert.equal(api.resolve(payload,'zsolt',key,a.name),a);
 assert.equal(api.resolve(payload,'monika',key,b.name),b);
 assert.equal(api.resolve(payload,'zsolt',key,'Wrong name'),null);
 assert.equal(api.resolve({profiles:{zsolt:{medications:[a,a]}}},'zsolt',key,a.name),null);
 assert.equal(api.resolve(payload,'monika',{id:'med-zsolt-tolura',private:false},'Tolura'),null);
 assert.equal(api.resolve(payload,'zsolt',{id:'med-zsolt-tolura',private:false},'Tolura').legacy,true);
 assert.deepEqual(api.identity({dataset:{hhPrivateMed:'1',hhMedId:'a'}}),key);
});
test('readonly adapter and original editor delegation, product lookup limited to product identity',()=>{
 const s=fs.readFileSync(path.join(__dirname,'../health-med-content-v1.js'),'utf8');
 assert.match(s,/transaction\('meta','readonly'\)/);
 assert.match(s,/edit\.click\(\)/);
 assert.doesNotMatch(s,/\bfetch\(|\bput\(|readwrite|XMLHttpRequest/);
 assert.match(s,/record\.schedule\|\|record\.dose/);
 const links=api.productLinks({name:'Synthetic A 10 mg',strength:'10 mg',schedule:'PRIVATE_SCHEDULE',profile:'PRIVATE_PROFILE',note:'PRIVATE_NOTE'});
 assert.equal(new URL(links.images).searchParams.get('q'),'Synthetic A 10 mg gyógyszer csomagolás');
 assert.ok(Object.values(links).every(x=>!x.includes('PRIVATE_')));
 assert.equal(new URL(links.official).hostname,'ogyei.gov.hu');
});
