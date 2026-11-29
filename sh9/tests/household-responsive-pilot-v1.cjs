/* Synthetic local browser test. No production network, no profile data. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PNG}=require('pngjs');
const root='http://127.0.0.1:8765';
const out=process.env.SHO_PREVIEW_DIR||'household-responsive-preview';
const cases=[['mobile-384',384,832],['mobile-400',400,867],['mobile-412',412,915],['mobile-short',360,640],['tablet',768,1024],['tablet-landscape',1024,768],['desktop',1440,900],['wide',1920,1080]];
const scope=['.top','.hero','.tiles','.dock','.tile','.lifestyle-refresh'];
async function geometry(page){return page.evaluate((selectors)=>Object.fromEntries(selectors.map(s=>[s,[...document.querySelectorAll(s)].map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})])),scope)}
function equalPixels(a,b){const x=PNG.sync.read(a),y=PNG.sync.read(b);return x.width===y.width&&x.height===y.height&&Buffer.compare(x.data,y.data)===0}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true});
 try{
 for(const [name,width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  let variant='baseline';
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==root)return r.abort();
   if(u.pathname.startsWith('/berlet-app/')){
    return r.continue({url:root+'/'+variant+'/'+u.pathname.slice('/berlet-app/'.length)+u.search});
   }
   return r.continue();
  });
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const open=async v=>{variant=v;await page.goto(root+'/'+variant+'/sh9/lifestyle/index.html');await page.evaluate(()=>document.fonts.ready);await page.locator('.tiles').waitFor();await page.waitForFunction(()=>typeof window.HH_CHATGPT_PROJECT_SHORTCUT_V712?.openProject==='function');};
  await open('baseline');
  const before=await geometry(page);
  const links=await page.locator('a').evaluateAll(ns=>ns.map(n=>[n.getAttribute('href'),n.getAttribute('aria-label'),n.textContent]));
  const beforePng=await page.screenshot({path:path.join(out,name+'-before.png'),animations:'disabled',fullPage:true});
  await open('candidate');
  const after=await geometry(page);
  const afterPng=await page.screenshot({path:path.join(out,name+'-after.png'),animations:'disabled',fullPage:true});
  assert.deepEqual(await page.locator('a').evaluateAll(ns=>ns.map(n=>[n.getAttribute('href'),n.getAttribute('aria-label'),n.textContent])),links,'navigation contract changed');
  assert.equal(await page.locator('.tile').count(),4);
  assert.equal(await page.locator('.dock a,.dock button').count(),4);
  assert.equal(await page.evaluate(()=>typeof refreshLifestyleOnly==='function'&&typeof openLifestyleAskLena==='function'),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal overflow');
  if(width<=600){assert.deepEqual(after,before,'mobile geometry drift');assert.ok(equalPixels(beforePng,afterPng),'mobile screenshot pixels changed')}
  else {
   const expected=width>=1050?4:2;
   assert.equal(new Set(after['.tile'].map(r=>r[0])).size,expected,'wrong column count');
   const dock=after['.dock'][0];assert.ok(dock[1]+dock[3]<=height+1,'dock outside viewport');
   for(const tile of after['.tile'])assert.ok(tile[0]>=0&&tile[0]+tile[2]<=width+1&&tile[2]>100&&tile[3]>100,'tile geometry');
   await page.locator('.tile').last().scrollIntoViewIfNeeded();
   const visible=await page.locator('.tile').last().evaluate(n=>{const r=n.getBoundingClientRect(),dock=document.querySelector('.dock').getBoundingClientRect();return r.top>=-1&&r.bottom<=dock.top+1});
   if(!visible){await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));assert.equal(await page.locator('.tile').last().evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector('.dock').getBoundingClientRect().top+1),true,'dock overlays last tile')}
  }
  assert.equal(errors.length,0,'page errors');
  console.log('PASS '+name+(width<=600?' exact geometry and pixel match':' responsive grid and safe dock'));
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
