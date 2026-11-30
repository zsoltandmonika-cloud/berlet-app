'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const baseline='2910bdbf604b0fda0dda4556b8cc460aef0a7ca0';
const index='healthhub/index.html';
const css=read('healthhub/hh-responsive-home-pilot-v1.css');
const marker='  // Unified V2: default wide premium layout; explicit hhresponsive=0 retains legacy.';
test('Default wide premium layout with explicit legacy opt-out; bootstrap reversal',()=>{
 const old=execFileSync('git',['show',baseline+':'+index],{cwd:root,encoding:'utf8',maxBuffer:2e6});
 const src=read(index);
 assert.equal(src.split(marker).length,2);
 const start=src.indexOf(marker);
 const end=src.indexOf("\n",src.indexOf("?'<link rel=",start));
 assert.ok(end>start);
 const injected=src.slice(start,end);
 assert.ok(injected.includes("premiumEntry&&new URLSearchParams(location.search).get('hhresponsive')!=='0'"));
 assert.ok(injected.includes('media="(min-width:601px)"'));
 assert.equal(src.slice(end,end+2),"\n\n");
 const reverted=src.slice(0,start)+src.slice(end+2);
 assert.equal(reverted.replace('+dockPrepaint+responsiveHomePilot+', '+dockPrepaint+'),old);
});
test('Every responsive rule is confined to premium active Home at 601px and above',()=>{
 const stripped=css.replace(/\/\*[\s\S]*?\*\//g,'');
 const media=[...stripped.matchAll(/@media\s*\(min-width:(\d+)px\)/g)].map(m=>Number(m[1]));
 assert.deepEqual(media,[601,1050]);
 const selectors=[...stripped.matchAll(/(?:^|\n)\s*(html[^\n{]+)\{/g)].map(m=>m[1]);
 assert.equal(selectors.length,7);
 for(const s of selectors){
  assert.ok(s.startsWith('html[data-hh-premium-preview="on"]'));
  assert.ok(s.includes('#home.on'));
 }
 assert.doesNotMatch(stripped,/display\s*:\s*none|visibility\s*:|pointer-events\s*:|position\s*:/);
});
test('Actual bundle, Home runtime, approved styles and existing navigation assets are unchanged',()=>{
 for(const file of ['healthhub/bundle/HHB13_01.js','healthhub/premium-glass-home-v520.js','healthhub/premium-glass-home-v520.css','healthhub/premium-home-compact-v525.css','sh9/shared/sh9-golden-bottom-nav-v924.js','sh9/shared/sh9-golden-bottom-nav-v924.css']){
  const old=execFileSync('git',['show',baseline+':'+file],{cwd:root,maxBuffer:4e6});
  assert.deepEqual(fs.readFileSync(path.join(root,file)),old,file);
 }
});

test('Isolated synthetic Home geometry at eight widths, both profiles, and inactive Home',async()=>{
 const {chromium}=require('playwright');
 const browser=await chromium.launch({headless:true});
 const runtime=read('healthhub/premium-glass-home-v520.js');
 const tileBlock=runtime.match(/var TILES=\[([\s\S]*?)\];/)[1];
 const tiles=[...tileBlock.matchAll(/\['([^']+)','([^']+)'\]/g)].map(m=>[m[1],m[2]]);
 assert.equal(tiles.length,12);
 const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
 // Use real approved Home styles with a synthetic DOM and the actual tile
 // inventory. Never execute HealthHub runtime, OAuth, storage or health APIs.
 const original=read('healthhub/premium-glass-home-v520.css')+'\n'+read('healthhub/premium-home-compact-v525.css');
 const chunk=read('healthhub/bundle/HHB13_01.js');
 const key='window.HH_CHUNKS[1]=';
 const bundle=JSON.parse(chunk.slice(chunk.indexOf(key)+key.length).trim().replace(/;$/,''));
 const app=bundle.match(/\.app\{width:min\(100vw,420px\);[^}]+\}/)[0];
 const fixture=profile=>'<!doctype html><html data-hh-premium-preview="on" data-hhpg-profile="'+profile+'"><head><meta charset="utf-8"><style>html,body{margin:0}*{box-sizing:border-box}'+app+'.page{display:none}.page.on{display:block}.hero{position:relative}'+original+'</style></head><body><main class="app"><section id="home" class="page on"><div id="heroHome" class="hero"><button class="profileHit" aria-label="Profile"></button><div class="heroCopy"><div class="screenTitle">HealthHub</div></div></div><div class="surface homeSurface"><div class="hhpg-eyebrow"><span>HealthHub</span><span>DEMO</span></div><div class="hhpg-grid">'+tiles.map(([k,label])=>'<button class="hhpg-tile" data-key="'+escape(k)+'"><span class="hhpg-icon">○</span><span class="hhpg-label">'+escape(label)+'</span></button>').join('')+'</div></div></section><section id="health" class="page">Synthetic other screen</section></main></body></html>';
 const cases=[[360,640],[384,832],[400,867],[412,915],[768,1024],[1024,768],[1440,900],[1920,1080]];
 try{
  for(const [width,height] of cases){
   for(const profile of ['z','m']){
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    try{
     await ctx.route('**/*',r=>r.abort());
     const page=await ctx.newPage();
     await page.setContent(fixture(profile),{waitUntil:'load'});
     const inspect=()=>page.evaluate(()=>{
      const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
      const app=document.querySelector('.app'),grid=document.querySelector('.hhpg-grid');
      return {app:rect(app),hero:rect(document.querySelector('#heroHome')),grid:rect(grid),columns:getComputedStyle(grid).gridTemplateColumns,tiles:[...grid.children].map(n=>({key:n.dataset.key,rect:rect(n)})),overflow:document.documentElement.scrollWidth>innerWidth};
     });
     const before=await inspect();
     await page.addStyleTag({content:css});
     const after=await inspect();
     assert.deepEqual(after.tiles.map(t=>t.key),tiles.map(t=>t[0]));
     assert.equal(after.overflow,false);
     if(width<=600){assert.deepEqual(after,before,'mobile geometry must be identical');}
     else{
      assert.ok(after.app[2]>before.app[2]);
      assert.ok(after.hero[2]<=740);
      assert.equal(after.columns.trim().split(/\s+/).length,width>=1050?4:3);
      for(const t of after.tiles){assert.ok(t.rect[0]>=after.app[0]-1&&t.rect[0]+t.rect[2]<=after.app[0]+after.app[2]+1&&t.rect[2]>44&&t.rect[3]>=44);}
     }
     await page.evaluate(()=>{document.querySelector('#home').classList.remove('on');document.querySelector('#health').classList.add('on')});
     assert.equal((await inspect()).app[2],before.app[2],'Other screen retains original width');
     await page.evaluate(()=>{document.querySelector('#health').classList.remove('on');document.querySelector('#home').classList.add('on');delete document.documentElement.dataset.hhPremiumPreview});
     assert.equal((await inspect()).app[2],before.app[2],'Classic fallback retains original width');
    }finally{await ctx.close();}
   }
  }
 }finally{await browser.close();}
});
