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
const marker='  // Wave 6 experimental Home layout; explicitly opt in, never change classic fallback.';
test('Only explicit premium URL opt-in can change the reconstructed document',()=>{
 const old=execFileSync('git',['show',baseline+':'+index],{cwd:root,encoding:'utf8',maxBuffer:2e6});
 const src=read(index);
 assert.equal(src.split(marker).length,2);
 const start=src.indexOf(marker);
 const end=src.indexOf("\n",src.indexOf("?'<link rel=",start));
 assert.ok(end>start);
 const injected=src.slice(start,end);
 assert.ok(injected.includes("premiumEntry&&new URLSearchParams(location.search).get('hhresponsive')==='1'"));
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
