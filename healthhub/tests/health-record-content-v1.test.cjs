'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),api=require('../health-record-content-v1.js');
test('manual explanation wins, imported fallback, no filename-derived claims',()=>{
 const manual={title:'Synthetic manual',summary:'No change. Further review is needed.'},imported={title:'Synthetic old',summary:'Other text'};
 assert.equal(api.selected({lenaExplanationManual:manual,lenaExplanationImported:imported}).value,manual);
 assert.equal(api.selected({lenaExplanationImported:imported}).value,imported);
 assert.equal(api.selected({originalName:'cardiology.pdf'}),null);
 assert.equal(api.excerpt(manual),manual.summary);
 assert.equal(api.excerpt(null),'');
 assert.equal(api.permitted({profile:'monika'},'zsolt'),false);
 assert.equal(api.permitted({profile:'monika'},'monika'),true);
});
test('exact id and readonly local adapter; normal PDF path retained',()=>{
 assert.equal(api.recordId({getAttribute:()=> "hhOpenDocumentDetail('record-1')"}),'record-1');
 assert.equal(api.recordId({getAttribute:()=> "openHrDetail('medication','record-1')"}),null);
 const src=fs.readFileSync(path.join(root,'health-record-content-v1.js'),'utf8');
 assert.match(src,/transaction\('documents','readonly'\)/);
 assert.match(src,/w\.openHrDocument\(record\.id\)/);
 assert.doesNotMatch(src,/\bfetch\(|\bput\(|readwrite|documentBlobs|XMLHttpRequest/);
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.ok(html.indexOf('health-record-content-v1.js?v=1-content-first')>html.indexOf('health-records-vertical-v1015.js?v=1015-vertical-lena'));
});
