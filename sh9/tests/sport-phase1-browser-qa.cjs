'use strict';
// Browser QA for the real SHO development shell. The isolated iframe is only a
// protocol fixture: it never represents actual MecsRadar events or data.
const {chromium}=require('playwright-core');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const output=path.join(root,'artifacts/sport-phase1');
const host='https://zsoltandmonika-cloud.github.io', origin='https://mecsradar.pages.dev';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
const fixture='<!doctype html><meta charset="utf-8"><title>QA protocol fixture</title><body>QA protocol fixture (not the match calendar)<script>window.received=[];window.fixtureItems={"marci-mav":{start:new Date(Date.now()-2*86400000).toISOString()},"hun-w-handball":{start:new Date(Date.now()+3600000).toISOString()},"vasas-obuda":{start:new Date(Date.now()+7200000).toISOString()},"ftc-noi-kezi":{start:new Date(Date.now()+10800000).toISOString()},"pick-szeged":{start:new Date(Date.now()+1800000).toISOString(),status:"finished"}};window.publishFixtures=()=>parent.postMessage({type:"sh9:sport:spotlight-data",items:window.fixtureItems},"'+host+'");window.addEventListener("message",e=>{if(e.origin==="'+host+'"&&e.source===parent){window.received.push(e.data);if(e.data.type==="sh9:sport:spotlight-request")window.publishFixtures()}});parent.postMessage({type:"sh9:sport",action:"ready"},"'+host+'")</script>';
async function main(){
 await fs.mkdir(output,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 try{
 for(const profile of ['m','z']){
  const context=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'hu-HU',timezoneId:'Europe/Budapest'});
  await context.addInitScript(p=>{try{localStorage.setItem('hh-profile',p)}catch{}},profile);
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin&&route.request().resourceType()==='document')return route.fulfill({status:200,contentType:'text/html',body:fixture});
   if(u.origin!==host)return route.abort();
   let relative=decodeURIComponent(u.pathname).replace(/^\/berlet-app\//,'');
   if(relative.endsWith('/'))relative+='index.html';
   const file=path.resolve(root,relative);
   if(!file.startsWith(root+path.sep))return route.abort();
   try{const body=await fs.readFile(file);return route.fulfill({status:200,contentType:mime[path.extname(file)]||'application/octet-stream',body})}catch{return route.fulfill({status:404,body:''})}
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(host+'/berlet-app/sh9/sport/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelectorAll('.sport-slide-indicators span').length===3);
  await page.waitForFunction(()=>{const img=document.querySelector('.sport-hero-art');return img.src.includes('hungary-women-euro-approved.webp')&&img.complete&&img.naturalWidth===1672});
  assert.equal(await page.locator('html').getAttribute('data-sport-visual'),profile==='m'?'rose':'silver');
  const g=await page.evaluate(()=>{const s=document.querySelector('.sport-visual-stage').getBoundingClientRect(),m=document.querySelector('.sport-menu');return{viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,stageWidth:s.width,stageHeight:s.height,menuWidth:m.clientWidth,menuScroll:m.scrollWidth,actions:m.children.length}});
  assert.ok(g.documentWidth<=g.viewport+1,'No horizontal document overflow');
  assert.ok(Math.abs(g.stageWidth/g.stageHeight-1672/941)<0.025,'Original hero ratio');
  assert.equal(g.actions,7,'All original menu actions');
  if(await page.locator('#sport-phase1b-header-geometry').count()){
   const geometry=await page.evaluate(()=>{const header=document.querySelector('.sport-brand-v2'),r=header.getBoundingClientRect(),hero=document.querySelector('.sport-hero'),menu=document.querySelector('.sport-menu'),a=[...menu.children].map(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,height:b.height,scroll:e.scrollWidth,width:e.clientWidth}});const gold=getComputedStyle(menu.firstElementChild);return {headerTop:r.top,headerBottom:r.bottom,headerHeight:r.height,headerIntegrated:hero.contains(header),actions:a,edge:gold.borderTopColor,material:gold.backgroundImage};});
   assert.ok(geometry.headerTop>=0&&geometry.headerBottom<=g.viewport*2,'Header not clipped at top');
   assert.ok(geometry.headerIntegrated,'Header integrated into hero');
   assert.ok(g.menuScroll<=g.menuWidth+1,'All seven controls fit without horizontal scrolling');
   assert.ok(geometry.actions.every(a=>a.left>=0&&a.right<=g.viewport+1&&a.height>=43&&a.scroll<=a.width+2),'All controls visible and usable');
   if(profile==='m')assert.ok(geometry.material.includes('166, 107, 119')||geometry.material.toLowerCase().includes('#a66b77'),'Approved rose gradient');
   console.log('Phase 1B geometry',JSON.stringify(geometry));
  }
  const iframe=page.frames().find(f=>f.url().startsWith(origin));assert.ok(iframe);
  await iframe.waitForFunction(p=>window.received?.some(x=>x.type==='sh9:sport:visual-theme'&&x.palette===p),profile==='m'?'rose':'silver');
  // The tiny fixture may emit ready before the parent has installed its listener.
  // Repeat the fixture handshake once after both documents have initialized.
  await iframe.evaluate(parentOrigin=>parent.postMessage({type:'sh9:sport',action:'ready'},parentOrigin),host);
  await iframe.waitForFunction(()=>window.received.some(x=>x.type==='sh9:sport'&&x.action==='request-notifications'));
  await page.screenshot({path:path.join(output,profile+'-shell.png')});
  await page.locator('[data-sport-nav="favorites"]').click();
  await iframe.waitForFunction(()=>window.received.some(x=>x.action==='navigate'&&x.view==='favorites'));
  await page.locator('[data-sport-action="refresh"]').click();
  await iframe.waitForFunction(()=>window.received.some(x=>x.action==='refresh'));
  const other=profile==='m'?'z':'m';await page.evaluate(p=>{localStorage.setItem('hh-profile',p);window.dispatchEvent(new Event('healthhub:profile-changed'))},other);
  await iframe.waitForFunction(p=>window.received.some(x=>x.type==='sh9:sport:visual-theme'&&x.palette===p),other==='m'?'rose':'silver');
  await page.waitForFunction(()=>{const img=document.querySelector('.sport-hero-art');return img.getAttribute('src').includes('vasas.webp')&&img.complete&&img.naturalWidth===1672&&img.naturalHeight===941},null,{timeout:15000});
  await iframe.evaluate(()=>{window.fixtureItems={'marci-mav':{start:new Date(Date.now()-2*86400000).toISOString()},'hun-w-handball':{start:new Date(Date.now()-60000).toISOString(),status:'live'},'vasas-obuda':{start:new Date(Date.now()+3600000).toISOString()}};window.publishFixtures()});
  await page.waitForFunction(()=>document.querySelector('.sport-hero-art').src.includes('hungary-women-euro-approved.webp')&&document.querySelector('#sportSpotlightDate').textContent.includes('ÉLŐ'));
  await iframe.evaluate(()=>{window.fixtureItems={};window.publishFixtures()});
  await page.waitForFunction(()=>document.querySelector('.sport-visual-stage').dataset.sportSpotlightState==='empty'&&document.querySelectorAll('.sport-slide-indicators span').length===0&&document.querySelector('.sport-hero-art').style.visibility==='hidden');
  const after=await page.locator('.sport-visual-stage').boundingBox();assert.ok(Math.abs(after.height-g.stageHeight)<1,'No slideshow layout jump');
  assert.ok(errors.length===0,'Page errors: '+errors.join('; '));
  console.log(profile,JSON.stringify(g),'PASS: actual shell, chronological fixtures, expired exclusion, live priority, empty state, palette, nav, refresh, crossfade; iframe protocol fixture only');
  await context.close();
 }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
