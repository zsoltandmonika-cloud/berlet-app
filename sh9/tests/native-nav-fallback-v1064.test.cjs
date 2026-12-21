'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const home=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8');
const wiring=fs.readFileSync(path.resolve(__dirname,'../sho-preview/sho-wiring-v2.js'),'utf8');
const bottom=fs.readFileSync(path.resolve(__dirname,'../shared/sh9-golden-bottom-nav-v924.js'),'utf8');
test('SH9 core modules are genuine first-party HTTPS links, not JS-only buttons',()=>{
 for(const [name,href] of [
  ['Egészség','/berlet-app/healthhub/'],
  ['Biztonság','/berlet-app/healthhub/guardian/'],
  ['Utazás','/berlet-app/sh9/smart-travel/']]){
  const attr='<a class="tile" data-module="'+name+'" href="'+href+'">';
  assert.ok(home.includes(attr),name+' must have an HTML fallback hyperlink');
  assert.ok(!home.includes('<button class="tile" data-module="'+name+'"'),name+' cannot depend on script click handler');
  assert.equal(new URL(href,'https://example.com/berlet-app/sh9/').origin,'https://example.com');
 }
});
test('Native fallback link visuals and default navigation stay enabled when JS runs',()=>{
 assert.match(home,/\.module-grid>a\.tile\{text-decoration:none;color:inherit;font:inherit;cursor:pointer;padding:2px 6px\}/);
 assert.match(wiring,/if\(el\.tagName==='A'&&el\.hasAttribute\('href'\)\)return;el\.onclick=\(\)=>navModule\(el\.dataset\.module\)/);
 assert.match(home,/data-module="Szórakozás"/);
 assert.match(home,/data-module="Bevásárlás"/);
 assert.match(bottom,/ASK_FALLBACK/);
 assert.match(bottom,/Ask Léna/);
 assert.doesNotMatch(home,/data-nav="Idővonal"/);
 assert.match(home,/sh9-ota-indicator-v1043\.js/);
});
