'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const entries=['sh9/index.html','sh9/smart-travel/index.html','sh9/sport/index.html'];
const src=read('sh9/shared/sho-smart-layout-preview-v1.js');
test('Three shared preview masters activate on desktop only; zero mobile requests',()=>{
 for(const entry of entries){
  const gate=read(entry).match(/<script id="shoSmartLayoutPreviewGate">([\s\S]*?)<\/script>/g);
  assert.equal(gate.length,1);
  const js=gate[0].replace(/^<script[^>]*>|<\/script>$/g,'');
  for(const wide of [true,false])for(const [search,requested] of [['',true],['?smartLayout=0',false],['?smartLayout=1x',false],['?smartLayout=1',true],['?devicePack=v1056&smartLayout=1',true]]){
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

test('Family Guard initial desktop workspace is parser-discovered, with unchanged mode gates',()=>{
 const source=read('healthhub/guardian/index.html');
 const head=source.slice(0,source.indexOf('</head>'));
 const gate=head.match(/<script id="shoSmartLayoutPreviewGate">([\s\S]*?)<\/script>/);
 assert.ok(gate);
 assert.ok(head.indexOf("dataset.sh9Transit='on'")<gate.index,'transit restoration precedes layout gate');
 const css=head.match(/<link id="shoSmartLayoutPreviewCss"[^>]+>/);
 assert.ok(css,'stylesheet is in original head, not injected after first paint');
 assert.match(css[0],/rel="stylesheet" media="\(min-width:1050px\)" href="\/berlet-app\/sh9\/shared\/sho-smart-layout-preview-v1\.css\?v=2"/);
 assert.doesNotMatch(source,/sho-smart-layout-preview-v1\.js\?v=2/);
 const roles=[...source.matchAll(/<(?:div|main|section|nav)\b[^>]*\bdata-space-role="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(roles,['shell','layout','support','primary','canvas','secondary','dock']);
 for(const wide of [true,false])for(const [search,transit,allowed] of [['',false,true],['?smartLayout=1',false,true],['?smartLayout=0',false,false],['?smartLayout=1x',false,false],['?sh9Transit=1',false,false],['',true,false]]){
  const html={dataset:transit?{sh9Transit:'on'}:{}};
  let listener;
  const media={matches:wide,addEventListener:(type,fn)=>{assert.equal(type,'change');listener=fn},removeEventListener:()=>{listener=undefined}};
  vm.runInNewContext(gate[1],{document:{documentElement:html},URLSearchParams,location:{search},matchMedia:()=>media});
  assert.equal(html.dataset.shoSpace,wide&&allowed?'workspace':undefined);
  assert.equal(html.dataset.shoPreviewRequested,wide&&allowed?'1':undefined);
  if(!wide&&allowed){
   assert.equal(typeof listener,'function');
   media.matches=true;listener();
   assert.equal(html.dataset.shoSpace,'workspace');
   assert.equal(listener,undefined);
  }else assert.equal(listener,undefined);
 }
 const onerror=css[0].match(/onerror="([^"]+)"/);
 assert.ok(onerror);
 const html={dataset:{shoSpace:'workspace',shoPreviewRequested:'1'}};
 vm.runInNewContext(onerror[1],{document:{documentElement:html}});
 assert.deepEqual(html.dataset,{shoLayoutCssFailed:'1'});
});
