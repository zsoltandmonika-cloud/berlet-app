'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const base='2910bdbf604b0fda0dda4556b8cc460aef0a7ca0';
const origin='https://hh-wave6.invalid';
const prefix='/berlet-app/';
const tiles='health|records|meds|sleep|activity|digital|nutrition|ask|guardian|spark|headline|dailyhealth';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.svg':'image/svg+xml','.avif':'image/avif','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
async function openHome(browser,tree,width,height,profile,optIn){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'hu-HU',timezoneId:'Europe/Budapest',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
 let blocked=0;
 try{
  await ctx.addInitScript(p=>{try{localStorage.setItem('hh-profile',p);}catch(_){}},profile);
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   const reject=()=>{blocked++;return r.abort();};
   if(u.origin!==origin||req.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','script','stylesheet','image','font','manifest'].includes(req.resourceType()))return reject();
   let relative;
   try{relative=decodeURIComponent(u.pathname.slice(prefix.length));}catch(_){return reject();}
   if(!/^(healthhub|sh9)\//.test(relative)||relative.split('/').some(s=>s==='..'||s==='.'||s.includes('\\')))return reject();
   if(req.resourceType()==='document'&&relative!=='healthhub/index.html')return reject();
   const mime=types[path.extname(relative).toLowerCase()];
   if(!mime)return reject();
   const file=path.resolve(tree,relative);
   try{
    const actual=await fs.realpath(file);
    if(!actual.startsWith(tree+path.sep))return reject();
    await r.fulfill({status:200,contentType:mime,body:await fs.readFile(actual)});
   }catch(_){return reject();}
  });
  const page=await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00+01:00'));
  await page.goto(origin+prefix+'healthhub/index.html'+(optIn?'?hhresponsive=1':''),{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>document.documentElement.dataset.hhPremiumPreview==='on'&&document.documentElement.dataset.hhPremiumReady==='on'&&document.querySelectorAll('#home.on .hhpg-grid .hhpg-tile').length===12,{},{timeout:20000});
  await page.waitForFunction(p=>document.documentElement.dataset.hhpgProfile===p,profile,{timeout:10000});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(500);
  const inspect=()=>page.evaluate(()=>{
   const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   const home=document.querySelector('#home.on'),app=document.querySelector('.app'),hero=document.querySelector('#heroHome'),grid=home.querySelector('.hhpg-grid'),unified=document.documentElement.dataset.hhUnifiedProfile==='on',profile=unified?hero.querySelector('#hhProfileStandard652'):hero.querySelector('.profileHit');
   const visible=n=>!!n&&n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden'&&getComputedStyle(n).display!=='none';
   const entries=[...grid.querySelectorAll('.hhpg-tile')].map(n=>({key:n.dataset.key,rect:rect(n),visible:visible(n),enabled:!n.disabled}));
   const heroStyle=getComputedStyle(hero),gridStyle=getComputedStyle(grid);
   const pr=profile&&profile.getBoundingClientRect();
   const profileTarget=pr&&document.elementFromPoint(pr.x+pr.width/2,pr.y+pr.height/2);
   const profileUsable=visible(profile)&&!profile.disabled&&!!profileTarget&&profile.contains(profileTarget)&&getComputedStyle(profile).pointerEvents!=='none';
   const asset=heroStyle.backgroundImage.includes('monika-hh-hero-approved-v5261.png')?'m':heroStyle.backgroundImage.includes('zsolt-hh-hero-approved-v527.png')?'z':'other';
   const navs=[...document.querySelectorAll('nav[data-sh9-golden-bottom-nav="on"],#navHomeBar,#sh9UnifiedGlassDockV34')].filter(visible).map(rect);
   return {app:rect(app),hero:rect(hero),grid:rect(grid),profile:rect(profile),profileUsable,profileKind:unified?'unified':'legacy',asset,backgroundSize:heroStyle.backgroundSize,columns:gridStyle.gridTemplateColumns.trim().split(/\s+/).length,rows:gridStyle.gridTemplateRows.trim().split(/\s+/).length,entries,navs,overflow:document.documentElement.scrollWidth>innerWidth+1,activeProfile:document.documentElement.dataset.hhpgProfile,pilot:!!document.querySelector('link[href*="hh-responsive-home-pilot-v1.css"]')};
  });
  const metrics=await inspect();
  // Only the tile region is captured. No medical, profile portrait or daily
  // information is exported, and all network requests are blocked.
  const grid=page.locator('#home.on .hhpg-grid');
  await grid.scrollIntoViewIfNeeded();
  const screenshot=await grid.screenshot({animations:'disabled',timeout:10000});
  return {metrics,screenshot,blocked};
 }finally{await ctx.close();}
}
test('Real reconstructed HealthHub Premium Home, isolated local assets and both profiles', {timeout:300000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'hh-wave6-uat-'));
 const baseline=path.join(tmp,'baseline');
 const out=path.join(process.env.RUNNER_TEMP||tmp,'hh-wave6-uat');
 await fs.mkdir(out,{recursive:true});
 let browser;
 const summary=[];
 try{
  execFileSync('git',['worktree','add','--detach',baseline,base],{cwd:root,stdio:'ignore'});
  browser=await chromium.launch({headless:true});
  for(const [w,h] of [[384,832],[412,915],[768,1024],[1440,900]]){
   for(const p of ['z','m']){
    const label=w+'x'+h+'-'+p;
    const a=await openHome(browser,baseline,w,h,p,false);
    const b=await openHome(browser,root,w,h,p,true);
    const x=a.metrics,y=b.metrics;
    assert.equal(x.pilot,false,label+' baseline must not load pilot');
    assert.equal(y.pilot,true,label+' candidate explicit opt-in');
    assert.equal(y.activeProfile,p,label+' selected profile');
    assert.equal(y.asset,x.asset,label+' approved Hero source remains unchanged');
    assert.equal(y.asset,p,label+' approved profile Hero');
    assert.equal(y.backgroundSize,x.backgroundSize,label+' Hero scaling mode');
    assert.equal(y.entries.map(t=>t.key).join('|'),tiles,label+' exact tile inventory');
    assert.ok(y.entries.every(t=>t.visible&&t.enabled&&t.rect[2]>=44&&t.rect[3]>=44),label+' visible enabled tiles');
    assert.ok(!y.overflow,label+' no document horizontal overflow');
    console.log('REAL_HOME_GEOMETRY '+JSON.stringify({label,baseline:x,candidate:y}));
    assert.equal(y.profileKind,x.profileKind,label+' canonical profile controller unchanged');
    assert.ok(x.profileUsable&&y.profileUsable,label+' active profile control visible and hit-testable');
    assert.ok(y.profile&&x.profile&&y.profile[2]>=x.profile[2]-1&&y.profile[3]>=x.profile[3]-1&&y.profile[2]>=44&&y.profile[3]>=30,label+' active profile control retains baseline target size');
    if(w<=600){
     const {pilot:ap,...aa}=x,{pilot:bp,...bb}=y;
     assert.deepEqual(bb,aa,label+' unchanged mobile Home geometry');
     assert.ok(a.screenshot.equals(b.screenshot),label+' exact mobile tile screenshot');
    }else{
     assert.ok(y.app[2]>x.app[2],label+' expanded shell');
     assert.equal(y.columns,w>=1050?4:3,label+' responsive columns');
     assert.equal(y.rows,w>=1050?3:4,label+' no phantom grid row');
     assert.ok(Math.abs(y.hero[2]/y.hero[3]-16/9)<0.04,label+' full Hero aspect ratio');
     for(const t of y.entries)assert.ok(t.rect[0]>=y.app[0]-1&&t.rect[0]+t.rect[2]<=y.app[0]+y.app[2]+1,label+' tile inside shell');
    }
    await fs.writeFile(path.join(out,label+'-baseline-tiles.png'),a.screenshot);
    await fs.writeFile(path.join(out,label+'-candidate-tiles.png'),b.screenshot);
    summary.push({label,baseline:x,candidate:y,blockedRequests:a.blocked+b.blocked});
    console.log('REAL_HOME_UAT '+label+' PASS');
   }
  }
  console.log('REAL_HOME_UAT_SUMMARY '+JSON.stringify({cases:summary.length,passed:summary.length}));
 }finally{
  await fs.writeFile(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  if(process.env.RUNNER_TEMP)await fs.rm(tmp,{recursive:true,force:true});
 }
});
