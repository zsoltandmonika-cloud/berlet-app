'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const home=read('index.html'),wiring=read('sho-preview/sho-wiring-v2.js'),css=read('main-review/main-v9.css');
test('SH9 core modules are genuine first-party HTTPS links, not JS-only buttons',()=>{
 for(const [name,href] of [
  ['Egészség','/berlet-app/healthhub/'],
  ['Biztonság','/berlet-app/healthhub/guardian/'],
  ['Utazás','/berlet-app/sh9/smart-travel/'],
  ['Szórakozás','/berlet-app/sh9/entertainment/?entTheme=rose-v2'],
  ['Bevásárlás','/berlet-app/sh9/shopping/?cart=24c22b7b']]){
  const links=[...home.matchAll(/<a\b[^>]*>/g)].filter(m=>m[0].includes('data-module="'+name+'"'));
  assert.equal(links.length,1,name+' must have exactly one native link');
  assert.ok(links[0][0].includes('class="tile"'));
  assert.ok(links[0][0].includes('href="'+href+'"'));
  assert.doesNotMatch(links[0][0],/\bonclick\s*=/i);
  assert.ok(![...home.matchAll(/<button\b[^>]*>/g)].some(m=>m[0].includes('data-module="'+name+'"')));
  assert.equal(new URL(href,'https://example.test/berlet-app/sh9/').origin,'https://example.test');
 }
});
test('Native fallback link visuals and default navigation stay enabled when JS runs',()=>{
 assert.match(home,/\.module-grid>a\.tile\{[^}]*color:inherit;[^}]*text-decoration:none/);
 assert.match(css,/#moduleGrid\.module-grid>\.tile\{/);
 assert.match(css,/#moduleGrid\.module-grid>\.tile>\.sym\{/);
 assert.match(css,/#moduleGrid\.module-grid>\.tile>b\{/);
 assert.doesNotMatch(css,/#moduleGrid\.module-grid>button\.tile/);
 const block=wiring.match(/d\.querySelectorAll\('\[data-module\]'\)\.forEach\(el=>\{[\s\S]*?\n\}\);/);
 assert.ok(block,'module event binding must exist');
 const anchor={tagName:'A',hasAttribute:k=>k==='href',onclick:null,dataset:{module:'Egészség'}};
 const button={tagName:'BUTTON',hasAttribute:()=>false,onclick:null,dataset:{module:'Kapcsolatok'}};
 const calls=[];
 vm.runInNewContext(block[0],{d:{querySelectorAll:()=>[anchor,button]},navModule:v=>calls.push(v)});
 assert.equal(anchor.onclick,null);
 assert.equal(typeof button.onclick,'function');button.onclick();
 assert.deepEqual(calls,['Kapcsolatok']);
 assert.match(home,/data-nav="Ask Léna"/);
 assert.match(wiring,/function openAsk\(\)\{[\s\S]*?goto\('\/berlet-app\/sh9\/ask-lena\//);
 assert.doesNotMatch(home,/data-nav="Idővonal"/);
 assert.match(home,/sh9-ota-indicator-v1043\.js/);
});
