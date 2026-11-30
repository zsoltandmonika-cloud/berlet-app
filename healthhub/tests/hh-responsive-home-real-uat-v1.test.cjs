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
   const home=document.querySelector('#home.on'),app=document.querySelector('.app'),hero=document.querySelector('#heroHome'),grid=home.querySelector('.hhpg-grid'),unified=document.documentElement.dataset.hhUnifiedProfile==='on',dockProfile=hero.querySelector('#sh9UnifiedGlassDockV34 #sh9LauncherProfileV1'),profile=dockProfile|| (unified?hero.querySelector('#hhProfileStandard652'):hero.querySelector('.profileHit'));
   const visible=n=>!!n&&n.getClientRects().length>0&&getComputedStyle(n).visibility!=='hidden'&&getComputedStyle(n).display!=='none';
   const entries=[...grid.querySelectorAll('.hhpg-tile')].map(n=>({key:n.dataset.key,rect:rect(n),visible:visible(n),enabled:!n.disabled}));
   const heroStyle=getComputedStyle(hero),gridStyle=getComputedStyle(grid);
   const pr=profile&&profile.getBoundingClientRect();
   const profileTarget=pr&&document.elementFromPoint(pr.x+pr.width/2,pr.y+pr.height/2);
   const profileUsable=visible(profile)&&!profile.disabled&&!!profileTarget&&profile.contains(profileTarget)&&getComputedStyle(profile).pointerEvents!=='none';
   const profileOcclusion=profileTarget?{tag:profileTarget.tagName,id:profileTarget.id||null,dock:!!profileTarget.closest('#sh9UnifiedGlassDockV34')}:null;
   const asset=heroStyle.backgroundImage.includes('monika-hh-hero-approved-v5261.png')?'m':heroStyle.backgroundImage.includes('zsolt-hh-hero-approved-v527.png')?'z':'other';
   const navs=[...document.querySelectorAll('nav[data-sh9-golden-bottom-nav="on"],#navHomeBar,#sh9UnifiedGlassDockV34')].filter(visible).map(rect);
   return {app:rect(app),hero:rect(hero),grid:rect(grid),profile:rect(profile),profileUsable,profileOcclusion,profileKind:dockProfile?'golden-dock':unified?'unified':'legacy',asset,backgroundSize:heroStyle.backgroundSize,columns:gridStyle.gridTemplateColumns.trim().split(/\s+/).length,rows:gridStyle.gridTemplateRows.trim().split(/\s+/).length,entries,navs,overflow:document.documentElement.scrollWidth>innerWidth+1,activeProfile:document.documentElement.dataset.hhpgProfile,pilot:!!document.querySelector('link[href*="hh-responsive-home-pilot-v1.css"]')};
  });
  const metrics=await inspect();
  // Only the tile region is captured. No medical, profile portrait or daily
  // information is exported, and all network requests are blocked.
  const grid=page.locator('#home.on .hhpg-grid');
  await grid.scrollIntoViewIfNeeded();
  const screenshot=await grid.screenshot({animations:'disabled',timeout:10000});
  // Exercise the real visible control, not the underlying native proxy.
  // Browser storage is disposable; all external and API requests stay blocked.
  let profileRoundtrip=false,profileRoundtripError=null;
  try{
   const selector=metrics.profileKind==='golden-dock'?'#sh9LauncherProfileV1':metrics.profileKind==='unified'?'#hhProfileStandard652':'#heroHome .profileHit';
   const button=page.locator(selector);
   const other=profile==='m'?'z':'m';
   for(const expected of [other,profile]){
    await button.click({timeout:5000});
    await page.waitForFunction(p=>localStorage.getItem('hh-profile')===p&&document.documentElement.dataset.hhpgProfile===p,expected,{timeout:5000});
    const actual=await inspect();
    if(actual.asset!==expected||actual.activeProfile!==expected)throw Error('profile Hero/state did not follow actual click');
   }
   profileRoundtrip=true;
  }catch(e){profileRoundtripError=String(e.message).split('\n')[0].slice(0,200);}
  // Actual Home tile opens the existing Health route; inspect layout only,
  // never export medical contents or screenshots.
  await page.locator('#home.on .hhpg-tile[data-key="health"]').click({timeout:5000});
  await page.waitForSelector('#health.on',{state:'visible',timeout:10000});
  const health=await page.evaluate(()=>{
   const app=document.querySelector('.app'),hero=document.querySelector('#health.on #heroH'),quick=document.querySelector('#health.on .quick');
   const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   return {app:rect(app),hero:rect(hero),quick:rect(quick),count:quick.querySelectorAll(':scope > .q').length,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  // Actual daily tiles; no private data or remote content is fetched.
  const daily=[];
  for(const [key,id,heroSelector,bodySelector] of [
   ['spark','spark','.detailHero','.detailBody'],
   ['headline','briefing','.detailHero','.detailBody'],
   ['dailyhealth','hhDailyHealth312','.dh312Top','.dh312Body']
  ]){
   await page.evaluate(()=>{window.show('home');window.scrollTo(0,0)});
   await page.locator('#home.on .hhpg-tile[data-key="'+key+'"]').click({timeout:5000});
   await page.waitForSelector('#'+id+'.page.on',{state:'visible',timeout:10000});
   daily.push(await page.evaluate(({id,heroSelector,bodySelector})=>{
    const active=document.getElementById(id),app=document.querySelector('.app');
    const rect=n=>{if(!n)throw Error('Missing daily layout element');const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
    return {id,app:rect(app),hero:rect(active.querySelector(heroSelector)),body:rect(active.querySelector(bodySelector)),overflow:document.documentElement.scrollWidth>innerWidth+1};
   },{id,heroSelector,bodySelector}));
  }
  return {metrics,screenshot,blocked,profileRoundtrip,profileRoundtripError,health,daily};
 }finally{await ctx.close();}
}
test('Real reconstructed HealthHub Premium Home, isolated local assets and both profiles', {timeout:480000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'hh-wave6-uat-'));
 const baseline=path.join(tmp,'baseline');
 const out=path.join(process.env.RUNNER_TEMP||tmp,'hh-wave6-uat');
 await fs.mkdir(out,{recursive:true});
 let browser;
 const summary=[];
 const failures=[];
 try{
  execFileSync('git',['worktree','add','--detach',baseline,base],{cwd:root,stdio:'ignore'});
  browser=await chromium.launch({headless:true});
  for(const [w,h] of [[384,832],[412,915],[768,1024],[1440,900]]){
   for(const p of ['z','m']){
    const label=w+'x'+h+'-'+p;
    const checks=[];
    const check=(name,fn)=>{try{fn();}catch(e){checks.push({name,error:e.message.slice(0,400)});}};
    try{
    const a=await openHome(browser,baseline,w,h,p,false);
    const b=await openHome(browser,root,w,h,p,false);
    const x=a.metrics,y=b.metrics;
    check('baseline opt-in',()=>assert.equal(x.pilot,false,label+' baseline must not load pilot'));
    check('candidate automatic activation',()=>assert.equal(y.pilot,true,label+' normal premium URL loads media-scoped stylesheet'));
    check('selected profile',()=>assert.equal(y.activeProfile,p,label+' selected profile'));
    check('Hero source',()=>assert.equal(y.asset,x.asset,label+' approved Hero source remains unchanged'));
    check('approved Hero',()=>assert.equal(y.asset,p,label+' approved profile Hero'));
    check('Hero scaling',()=>assert.equal(y.backgroundSize,x.backgroundSize,label+' Hero scaling mode'));
    check('tile inventory',()=>assert.equal(y.entries.map(t=>t.key).join('|'),tiles,label+' exact tile inventory'));
    check('tile target sizes',()=>assert.ok(y.entries.every(t=>t.visible&&t.enabled&&t.rect[2]>=44&&t.rect[3]>=44),label+' visible enabled tiles'));
    check('overflow',()=>assert.ok(!y.overflow,label+' no document horizontal overflow'));
    check('Health navigation',()=>assert.equal(b.health.count,a.health.count,label+' existing health quick controls retained'));
    check('Health layout',()=>{if(w<=600)assert.deepEqual(b.health,a.health,label+' mobile health geometry unchanged');else {assert.ok(b.health.app[2]>a.health.app[2],label+' wider Health shell');assert.ok(!b.health.overflow,label+' no Health horizontal overflow');}});
    check('Daily tile navigation and layout',()=>{
     assert.equal(b.daily.length,3);
     for(let i=0;i<3;i++){
      const before=a.daily[i],after=b.daily[i];
      assert.equal(after.id,before.id);
      if(w<=600)assert.deepEqual(after,before,label+' unchanged mobile '+after.id);
      else{
       assert.ok(after.app[2]>before.app[2],label+' daily shell expands '+after.id);
       assert.ok(after.app[2]<=840.5&&after.hero[2]<=740.5,label+' daily width caps '+after.id);
       assert.ok(!after.overflow,label+' no horizontal overflow '+after.id);
      }
     }
    });
    console.log('REAL_HOME_GEOMETRY '+JSON.stringify({label,baseline:x,candidate:y}));
    check('profile controller',()=>assert.equal(y.profileKind,x.profileKind,label+' canonical profile controller unchanged'));
    check('baseline profile hit-test',()=>assert.ok(x.profileUsable,label+' baseline active profile control visible and hit-testable'));
    check('candidate profile hit-test',()=>assert.ok(y.profileUsable,label+' candidate active profile control visible and hit-testable'));
    check('baseline profile roundtrip',()=>assert.ok(a.profileRoundtrip,label+' actual two-click profile roundtrip: '+a.profileRoundtripError));
    check('candidate profile roundtrip',()=>assert.ok(b.profileRoundtrip,label+' actual two-click profile roundtrip: '+b.profileRoundtripError));
    check('profile target size',()=>assert.ok(y.profile&&x.profile&&y.profile[2]>=x.profile[2]-1&&y.profile[3]>=x.profile[3]-1&&y.profile[2]>=44&&y.profile[3]>=30,label+' active profile control retains baseline target size'));
    if(w<=600){
     const {pilot:ap,...aa}=x,{pilot:bp,...bb}=y;
     check('mobile geometry',()=>assert.deepEqual(bb,aa,label+' unchanged mobile Home geometry'));
     check('mobile pixels',()=>assert.ok(a.screenshot.equals(b.screenshot),label+' exact mobile tile screenshot'));
    }else{
     check('expanded shell',()=>assert.ok(y.app[2]>x.app[2],label+' expanded shell'));
     check('columns',()=>assert.equal(y.columns,w>=1050?4:3,label+' responsive columns'));
     check('rows',()=>assert.equal(y.rows,w>=1050?3:4,label+' no phantom grid row'));
     check('Hero aspect',()=>assert.ok(Math.abs(y.hero[2]/y.hero[3]-16/9)<0.04,label+' full Hero aspect ratio'));
     check('tile bounds',()=>{for(const t of y.entries)assert.ok(t.rect[0]>=y.app[0]-1&&t.rect[0]+t.rect[2]<=y.app[0]+y.app[2]+1,label+' tile inside shell');});
    }
    await fs.writeFile(path.join(out,label+'-baseline-tiles.png'),a.screenshot);
    await fs.writeFile(path.join(out,label+'-candidate-tiles.png'),b.screenshot);
    summary.push({label,baseline:x,candidate:y,blockedRequests:a.blocked+b.blocked,profileRoundtrip:{baseline:a.profileRoundtrip,candidate:b.profileRoundtrip},checks,status:checks.length?'FAIL':'PASS'});
    }catch(e){checks.push({name:'case execution',error:e.message.slice(0,400)});summary.push({label,checks,status:'FAIL'});}
    if(checks.length)failures.push({label,checks});
    console.log('REAL_HOME_UAT '+JSON.stringify({label,status:checks.length?'FAIL':'PASS',checks:checks.map(c=>c.name)}));
   }
  }
  console.log('REAL_HOME_UAT_SUMMARY '+JSON.stringify({cases:summary.length,passed:summary.filter(c=>c.status==='PASS').length,failed:failures.length,failures:failures.map(f=>({label:f.label,checks:f.checks.map(c=>c.name)}))}));
  assert.equal(summary.length,8,'all UAT cases executed');
  assert.equal(failures.length,0,'all UAT checks must pass; baseline failures still block release');
 }finally{
  await fs.writeFile(path.join(out,'summary.json'),JSON.stringify(summary,null,2));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  if(process.env.RUNNER_TEMP)await fs.rm(tmp,{recursive:true,force:true});
 }
});
