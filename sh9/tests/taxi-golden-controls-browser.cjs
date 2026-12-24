'use strict';
// Actual Taxi page and shared controls, with no live services or personal data.
const {chromium}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),origin='https://sho-taxi-qa.invalid',prefix='/berlet-app/',route='sh9/smart-travel/taxi/index.html';
const mime={html:'text/html; charset=utf-8',js:'application/javascript',mjs:'application/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',png:'image/png',avif:'image/avif',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',ico:'image/x-icon'};
(async()=>{
 const browser=await chromium.launch({headless:true});let passed=0;
 try{
  for(const [width,height] of [[412,915],[768,1024],[1280,800]])for(const profile of ['m','z'])for(const theme of ['original','quietLuxury']){
   const ctx=await browser.newContext({viewport:{width,height},locale:'hu-HU',serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce'});let errors=0;
   try{
    await ctx.addInitScript(p=>localStorage.setItem('hh-profile',p),profile);
    await ctx.routeWebSocket('**/*',ws=>ws.close());
    await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url());
     if(u.origin!==origin||req.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','script','stylesheet','image','font'].includes(req.resourceType()))return r.abort();
     let p;try{p=decodeURIComponent(u.pathname.slice(prefix.length))}catch{return r.abort()}
     if(!/^(sh9|healthhub)\/[A-Za-z0-9_./ -]+$/.test(p)||p.split('/').some(s=>!s||s==='.'||s==='..')||req.resourceType()==='document'&&p!==route)return r.abort();
     const type=mime[p.split('.').at(-1)];if(!type)return r.abort();
     try{const real=await fs.realpath(path.join(root,p));if(!real.startsWith(root+path.sep))return r.abort();return r.fulfill({status:200,contentType:type,body:await fs.readFile(real)})}catch{return r.abort()}
    });
    const page=await ctx.newPage();page.on('pageerror',()=>errors++);
    await page.goto(origin+prefix+route+'?shoTheme='+theme,{waitUntil:'load',timeout:45000});
    const control=page.locator('#sh9LauncherProfileV1'),dock=page.locator('#sh9UnifiedGlassDockV34');
    await control.waitFor({state:'visible',timeout:10000});
    if(theme==='quietLuxury')await page.locator('nav[data-ql-canonical-dock="on"]').waitFor({state:'visible',timeout:10000});
    assert.equal(await control.count(),1);assert.equal(await dock.count(),1);
    const geometry=await page.evaluate(()=>{
     const d=document.querySelector('#sh9UnifiedGlassDockV34'),b=document.querySelector('#sh9LauncherProfileV1'),r=d.getBoundingClientRect(),p=b.getBoundingClientRect(),nav=[...document.querySelectorAll('nav[data-sh9-golden-bottom-nav="on"],nav[data-ql-canonical-dock="on"]')].filter(n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'&&getComputedStyle(n).display!=='none');
     return {dock:r.width>0&&r.height>0&&r.left>=-2&&r.right<=innerWidth+2&&r.top>=-2&&r.bottom<=innerHeight+2,profile:p.width>0&&p.height>0&&p.left>=-2&&p.right<=innerWidth+2&&p.top>=-2&&p.bottom<=innerHeight+2,nav:nav.length===1&&r.bottom<=nav[0].getBoundingClientRect().top+2,overflow:document.documentElement.scrollWidth>innerWidth+2,taxi:[...document.querySelectorAll('.reference .hit[data-action]')].map(e=>e.dataset.action),map:!!document.querySelector('#taxiCurrentMapCanvas')};
    });
    assert.ok(geometry.dock&&geometry.profile&&geometry.nav&&!geometry.overflow,JSON.stringify(geometry));
    assert.deepEqual(geometry.taxi,['calc','tariff','fotaxi','bolt','city','uber']);assert.ok(geometry.map);
    assert.equal(await control.getAttribute('data-profile'),profile);
    const other=profile==='m'?'z':'m';await control.click({timeout:5000});
    await page.waitForFunction(p=>localStorage.getItem('hh-profile')===p&&document.documentElement.dataset.sh9GoldenProfile===p,other,{timeout:5000});
    assert.equal(await control.getAttribute('data-profile'),other);
    await control.click({timeout:5000});
    await page.waitForFunction(p=>localStorage.getItem('hh-profile')===p&&document.documentElement.dataset.sh9GoldenProfile===p,profile,{timeout:5000});
    await page.locator('.reference .hit[data-action="calc"]').click({timeout:5000});
    await page.locator('#calcDialog').waitFor({state:'visible'});
    await dock.waitFor({state:'hidden',timeout:5000});
    // The production route calculator supersedes the hidden legacy km/min form.
    await page.locator('#taxiRouteV2').waitFor({state:'visible',timeout:5000});
    for(const id of ['txFrom','txTo','txEstimate','txGps','txFromFav','txToFav','txFotaxiOfficial']){
     const element=page.locator('#'+id);assert.equal(await element.count(),1,id);assert.ok(await element.isVisible(),id);
    }
    assert.ok(await page.locator('#txCost').isHidden());
    assert.ok(await page.locator('#total').isHidden());
    // Offline validation only: never request an estimate, GPS or favorite data.
    await page.locator('#calcDialog .x').click({timeout:5000});
    await page.locator('#calcDialog').waitFor({state:'hidden'});
    await dock.waitFor({state:'visible',timeout:5000});
    await page.locator('.reference .hit[data-action="tariff"]').click({timeout:5000});
    await page.locator('#tariffDialog').waitFor({state:'visible'});
    await dock.waitFor({state:'hidden',timeout:5000});
    await page.locator('#tariffDialog .x').click({timeout:5000});
    await page.locator('#tariffDialog').waitFor({state:'hidden'});
    await dock.waitFor({state:'visible',timeout:5000});
    assert.equal(errors,0);
    passed++;console.log(JSON.stringify({width,height,profile,theme,status:'PASS'}));
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
 assert.equal(passed,12);console.log('TAXI_GOLDEN_CONTROLS=PASS CASES=12 LIVE_SERVICES=NOT_TESTED');
})().catch(e=>{console.error(e.message);process.exitCode=1});
