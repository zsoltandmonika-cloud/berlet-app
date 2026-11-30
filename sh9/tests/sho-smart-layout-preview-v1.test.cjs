'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const entries=['sh9/index.html','healthhub/guardian/index.html','sh9/smart-travel/index.html','sh9/sport/index.html'];
const src=read('sh9/shared/sho-smart-layout-preview-v1.js');
test('Approved masters activate on desktop only; new modules opt-in; zero mobile requests',()=>{
 for(const [i,entry] of entries.entries()){
  const gate=read(entry).match(/<script id="shoSmartLayoutPreviewGate">([\s\S]*?)<\/script>/g);
  assert.equal(gate.length,1);
  const js=gate[0].replace(/^<script[^>]*>|<\/script>$/g,'');
  for(const wide of [true,false])for(const [search,requested] of [['',i<2],['?smartLayout=0',false],['?smartLayout=1x',false],['?smartLayout=1',true],['?devicePack=v1056&smartLayout=1',true]]){
   const active=wide&&requested;
   const requests=[],html={dataset:{}};
   vm.runInNewContext(js,{URLSearchParams,matchMedia:()=>({matches:wide,addEventListener(){},removeEventListener(){}}),location:{search},document:{documentElement:html,createElement:()=>({}),head:{appendChild:n=>requests.push(n.src)}}});
   assert.equal(requests.length,active?1:0);
   assert.equal(html.dataset.shoPreviewRequested,active?'1':undefined);
   if(active)assert.equal(requests[0],'/berlet-app/sh9/shared/sho-smart-layout-preview-v1.js?v=2');
  }
 }
});
test('Preview applies roles only after local stylesheet load; protects transit mode and ambiguous DOM',()=>{
 for(const kind of ['dashboard','workspace','travel','sport'])for(const mode of ['normal','transit','ambiguous','disabled']){
  const dashboard=kind==='dashboard';
  const nodes=[],links=[],html={dataset:{shoPreviewRequested:mode==='disabled'?'0':'1',sh9Transit:mode==='transit'?'on':undefined}};
  const document={documentElement:html,body:{dataset:{lpModule:dashboard?'launcher':undefined}},readyState:'complete',
   querySelectorAll:selector=>{if(selector==='body > main.st-shell'&&kind!=='travel'||selector==='body > main.sport-shell'&&kind!=='sport')return [];const n={dataset:{},hasAttribute:()=>false};nodes.push(n);return mode==='ambiguous'?[]:[n]},
   createElement:()=>({addEventListener:(type,fn)=>{assert.equal(type,'load');document.load=fn}}),
   head:{appendChild:n=>links.push(n)}};
  let resize=0;
  vm.runInNewContext(src,{document,innerWidth:1920,requestAnimationFrame:fn=>fn(),window:{dispatchEvent:()=>resize++},Event:class{}});
  if(mode!=='normal'){assert.equal(links.length,0);assert.equal(html.dataset.shoSpace,undefined);continue}
  assert.equal(links.length,1);assert.equal(links[0].media,'(min-width:1050px)');assert.equal(html.dataset.shoSpace,undefined);
  assert.ok(nodes.every(n=>!n.dataset.spaceRole));
  document.load();
  assert.equal(html.dataset.shoSpace,dashboard?'dashboard':kind==='workspace'?'workspace':'module');
  assert.equal(nodes.filter(n=>n.dataset.spaceRole).length,kind==='dashboard'||kind==='travel'?5:kind==='sport'?3:7);
  assert.equal(resize,1);
 }
});
