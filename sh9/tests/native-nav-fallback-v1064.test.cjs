'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const home=read('index.html'), wiring=read('sho-preview/sho-wiring-v2.js');
test('SHO live modules have real first-party HTTPS fallback links',()=>{
 const routes={'Egészség':'healthhub/','Biztonság':'healthhub/guardian/','Utazás':'sh9/smart-travel/','Szórakozás':'sh9/entertainment/','Bevásárlás':'sh9/shopping/','Sport':'sh9/sport/','Wallet':'sh9/wallet/','Életmód':'sh9/lifestyle/','Táplálkozás':'healthhub/nutrition/','Aktivitás':'healthhub/activity-one/?source=sho','Alvás':'healthhub/sleep-one/?source=sho'};
 for(const [name,href] of Object.entries(routes)){
  const tag='<a class="tile" data-module="'+name+'" href="/berlet-app/'+href+'"';
  assert.ok(home.includes(tag),name+' must have a real fallback link');
  assert.ok(!home.includes('<button class="tile" data-module="'+name+'"'),name+' must not depend on JS');
 }
});
test('Native fallback link visuals and default navigation stay enabled when JS runs',()=>{
 assert.ok(home.includes('.module-grid>a.tile{text-decoration:none;color:inherit}'));
 assert.ok(wiring.includes("if(el.tagName==='A'&&el.hasAttribute('href'))return;"));
 assert.ok(home.includes('data-nav="Ask Léna"'));
 assert.ok(wiring.includes("$('ask').onclick=openAsk"));
 assert.ok(!home.includes('data-nav="Idővonal"'));
 assert.ok(home.includes('sh9-ota-indicator-v1043.js'));
});
