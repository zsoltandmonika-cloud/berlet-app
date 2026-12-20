// Real Chromium with synthetic network isolation. Tests the root presentation and
// original inline controls; not the live external services or real device/profile auth.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const registry=JSON.parse(fs.readFileSync(path.join(__dirname,'../../shared/golden-standard-v23.json'),'utf8'));
const base='https://qa.invalid/berlet-app/sh9/smart-travel/';
const rgb=hex=>'rgb('+[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(', ')+')';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2kAAAAASUVORK5CYII=','base64');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 try{
  for(const viewport of [{width:360,height:800},{width:412,height:892},{width:1280,height:900}]){
   const context=await browser.newContext({viewport,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',async r=>{
    if(r.request().url()===base)return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(r.request().url()===base+'public-transport/')return r.fulfill({contentType:'text/html',body:'<p>QA destination</p>'});
    if(r.request().resourceType()==='image')return r.fulfill({contentType:'image/png',body:png});
    return r.abort();
   });
   await page.goto(base,{waitUntil:'domcontentloaded'});
   assert.equal(await page.locator('.st-tile').count(),9);
   for(const profile of ['z','m','z']){
    await page.evaluate(p=>document.documentElement.dataset.sh9GoldenProfile=p,profile);
    const measured=await page.evaluate(()=>{
     const root=document.documentElement;
     const shell=document.querySelector('.st-shell'),tile=document.querySelector('.st-tile'),label=tile.querySelector('strong');
     return {bg:getComputedStyle(shell).backgroundColor,token:getComputedStyle(root).getPropertyValue('--ql-bg').trim(),label:getComputedStyle(label).fontWeight,
      overflow:document.documentElement.scrollWidth>innerWidth,
      tiles:Array.from(document.querySelectorAll('.st-tile'),el=>({w:el.getBoundingClientRect().width,h:el.getBoundingClientRect().height})),
      hero:document.querySelector('#stHeroImage').getAttribute('src')};
    });
    const expected=registry.profiles[profile].tokens['--ql-bg'];
    assert.equal(measured.bg,rgb(expected));assert.equal(measured.token.toLowerCase(),expected.toLowerCase());
    assert.equal(measured.label,'400');assert.equal(measured.overflow,false);
    assert.ok(measured.tiles.every(x=>x.w>=44&&x.h>=44),'compact controls must retain usable hit areas');
    assert.equal(measured.hero,'../assets/SH9_Smart_Travel_Hero_1402x1122.png');
    await page.locator('[data-name="Road Travel"]').click();
    await page.locator('#stModal').waitFor({state:'visible'});
    await page.keyboard.press('Escape');
    await page.locator('#stModal').waitFor({state:'hidden'});
    results.push({viewport,profile,rootTheme:true,modal:true,paidCalls:0});
   }
   await Promise.all([page.waitForURL(base+'public-transport/'),page.locator('[data-name="Public Transport"]').click()]);
   assert.deepEqual(errors,[]);
   await context.close();
  }
  console.log(JSON.stringify({ok:true,results},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
