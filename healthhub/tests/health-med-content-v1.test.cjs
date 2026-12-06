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
 assert.equal(links.official,'');
 assert.ok(new URL(links.officialSearch).searchParams.get('q').startsWith('site:ogyei.gov.hu/gyogyszeradatbazis'));
});

test('direct official detail uses exact brand and strength, never a similar product',()=>{
 const id=(r)=>api.productLinks(r).official.split('item=')[1]||'';
 assert.equal(id({name:'Concor Cor 2,5 mg',strength:'2,5 mg'}),'18957');
 assert.equal(id({name:'Forxiga',strength:'10 mg'}),'90054');
 assert.equal(id({name:'Inspra 25 mg',strength:'25 mg'}),'24043');
 assert.equal(id({name:'Entresto 24/26 mg',strength:'24/26 mg'}),'144008');
 assert.equal(id({name:'Rozuva-Teva 10 mg',strength:'10 mg'}),'130778');
 assert.equal(id({name:'Tolura',strength:'40 mg'}),'57705');
 assert.equal(id({name:'Aerius 5 mg'}),'');
 assert.equal(id({name:'Aerius 5 mg filmtabletta'}),'29873');
 assert.equal(id({name:'Aerius 5 mg belsőleges liofilizátum'}),'29872');
 assert.equal(id({name:'Noacid 40 mg gyomornedv-ellenálló tabletta'}),'27149');
 assert.equal(id({name:'Noacid 40 mg por oldatos injekcióhoz'}),'');
 assert.equal(id({name:'Concor 2.5 mg'}),'');
 assert.equal(id({name:'Concor Cor 2.5 mg',strength:'5 mg'}),'');
 assert.equal(id({name:'Forxiga 5 mg'}),'');
 assert.equal(id({name:'Tolura',dose:'40 mg'}),'');
 assert.equal(api.productLinks({name:'Forxiga',strength:'10mg'}).officialSearch,'');
});

test('photo cache requires exact identity and owner, never dosage inference',()=>{
 const r={name:'Synthetic A',strength:'10 mg',dosageForm:'tablet'};
 assert.ok(api.photoIdentity(r));
 assert.notEqual(api.photoKey('monika',r),api.photoKey('zsolt',r));
 assert.notEqual(api.photoKey('monika',r),api.photoKey('monika',{...r,strength:'20 mg'}));
 assert.equal(api.photoIdentity({name:'Controloc'}),'');
 assert.equal(api.photoIdentity({name:'Aerius 5 mg'}),'');
 assert.equal(api.photoIdentity({name:'Synthetic A',dose:'10 mg',dosageForm:'tablet'}),'');
 assert.equal(api.photoIdentity({name:'Concor Cor 2,5 mg',strength:'2,5 mg'}),'registry:18957');
 const png=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write('IHDR',12);png.writeUInt32BE(64,16);png.writeUInt32BE(64,20);
 assert.equal(api.pngBytes(png),true);png.writeUInt32BE(4096,16);assert.equal(api.pngBytes(png),false);assert.equal(api.pngBytes(Buffer.from('fake')),false);
});

test('automatic photos match exact public product, never ambiguous or missing strength',()=>{
 for(const r of [{name:'Concor Cor 2,5 mg',strength:'2,5 mg'},{name:'Forxiga 10 mg'},{name:'Inspra 25 mg'},{name:'Entresto 24/26 mg'},{name:'Tolura 40 mg'},{name:'Aerius 5 mg filmtabletta'}]){
  const p=api.autoPhoto({...r,profile:'PRIVATE_PROFILE',schedule:'PRIVATE_SCHEDULE'});
  assert.ok(p&&p.url.startsWith('https://')&&p.page.startsWith('https://')&&p.market&&p.pack);
  assert.ok(!JSON.stringify(p).includes('PRIVATE_'));
 }
 for(const r of [{name:'Controloc'},{name:'Aerius 5 mg'},{name:'Concor Cor 5 mg'},{name:'Forxiga 10 mg',strength:'5 mg'},{name:'Tolura',dose:'40 mg'},{name:'Aerius 5 mg belsőleges liofilizátum'}]) assert.equal(api.autoPhoto(r),null);
});

test('legacy exact Tolura row resolves the existing recorded presentation for photo and official link',()=>{
 const key={id:'med-zsolt-tolura',private:false};
 const record=api.resolve(null,'zsolt',key,'Tolura');
 assert.equal(record.strength,'40 mg');
 assert.equal(api.photoIdentity(record),'registry:57705');
 assert.ok(api.autoPhoto(record).url.includes('Tolura-28x40mg'));
 assert.equal(api.resolve(null,'monika',key,'Tolura'),null);
 assert.equal(api.resolve(null,'zsolt',{id:'other',private:false},'Tolura'),null);
 assert.equal(api.resolve(null,'zsolt',key,'Tolura 80 mg'),null);
 assert.equal(api.autoPhoto({name:'Tolura',dose:'40 mg'}),null);
});

test('general public reference exact-match only, preserves private dosage',()=>{
 const r=api.resolve(null,'zsolt',{id:'med-zsolt-tolura',private:false},'Tolura');
 assert.equal(api.publicReference(r).activeIngredient,'telmizartán');
 assert.match(api.publicReference(r).leaflet,/ema\.europa\.eu/);
 assert.equal(api.publicReference({name:'Tolura 80 mg'}),null);
 assert.equal(api.publicReference({name:'Tolura',dose:'40 mg'}),null);
});

test('legacy local vault exact ID and display identity only',()=>{
 const key={id:'imported',private:false};
 const payload={profiles:{zsolt:{medications:[{id:'imported',name:'Tolura 40 mg',strength:'40 mg',dose:'not used as strength'}]},monika:{medications:[]}}};
 const record=api.resolve(payload,'zsolt',key,'Tolura 40 mg');
 assert.equal(record.legacy,true);
 assert.equal(api.photoIdentity(record),'registry:57705');
 assert.equal(api.resolve(payload,'monika',key,'Tolura 40 mg'),null);
 assert.equal(api.resolve(payload,'zsolt',key,'Tolura 80 mg'),null);
 assert.equal(api.resolve(null,'zsolt',key,'Tolura 40 mg'),null);
 assert.deepEqual(api.identity({dataset:{},getAttribute:()=>`openHrDetail("medication", 'imported');`}),key);
});
