// Real browser checks. AI response is synthetic; Commons API and photo bytes are live.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const ctx=await browser.newContext({viewport:{width:412,height:915},serviceWorkers:'block'});
 const unexpected=[],failures=[];
 await ctx.route(/^https?:\/\//,r=>{
  const u=new URL(r.request().url());
  if(['commons.wikimedia.org','upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname))return r.continue();
  unexpected.push(u.hostname);return r.abort();
 });
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)failures.push({status:r.status(),host:new URL(r.url()).hostname})});
 page.on('requestfailed',r=>failures.push({host:new URL(r.url()).hostname,reason:r.failure()?.errorText}));
 try{
  await page.goto(pathToFileURL(path.resolve('qa/ask-lena-plan-b-v12/lab-photos.html')).href+'?case=no-markers#z');
  await page.locator('#ask:not([disabled])').waitFor({state:'visible',timeout:10000});
  await page.locator('#ask').click();
  const deadline=Date.now()+20000;
  while(Date.now()<deadline){
   if(await page.locator('#replyBody .reply-photo-pending').count()===0&&await page.locator('#replyBody .reply-photo,#replyBody .reply-photo-fallback').count()===5)break;
   await new Promise(resolve=>setTimeout(resolve,200));
  }
  const figures=page.locator('#replyBody figure.reply-photo');
  const n=await figures.count();
  if(n!==5)console.log('FAILED CARDS '+JSON.stringify(await page.locator('#replyBody .reply-photo-fallback').allTextContents()));
  assert.equal(n,5,'five real photo cards');
  for(let i=0;i<n;i++){
   const figure=figures.nth(i),img=figure.locator('img');
   await figure.scrollIntoViewIfNeeded();
   await img.evaluate(el=>{el.loading='eager'});
   await img.evaluate(el=>el.decode());
   const info=await figure.evaluate(el=>{const im=el.querySelector('img'),links=[...el.querySelectorAll('figcaption a')];return {alt:im.alt,image:im.src,w:im.naturalWidth,h:im.naturalHeight,source:links[0]?.href,author:links[0]?.textContent,license:links[1]?.textContent,lic:links[1]?.href}});
   assert.ok(info.w>=240&&info.h>=150,'decoded real pixels');
   assert.ok(new URL(info.source).hostname==='commons.wikimedia.org'&&new URL(info.lic).hostname.endsWith('creativecommons.org')&&info.author&&info.license,'attribution');
   console.log('REAL PHOTO '+JSON.stringify(info));
  }
  const sixth=await page.evaluate(async()=>findReplyPhoto('Semmering Railway',AbortSignal.timeout(10000)));
  assert.ok(sixth,'Semmering lookup');
  const size=await page.evaluate(async row=>{const img=new Image();img.src=row.image;await img.decode();return [img.naturalWidth,img.naturalHeight]},sixth);
  assert.ok(size[0]>=240&&size[1]>=150,'Semmering decoded');
  console.log('REAL PHOTO '+JSON.stringify(sixth));
  assert.equal(unexpected.length,0,'no paid API or other host');
  assert.equal(errors.length,0,'no JS exceptions');
  console.log('PASS 6 real licensed rail photos, 5 in actual UI, no paid calls');
 }catch(e){console.error('DIAGNOSTICS '+JSON.stringify({failures,unexpected,errors}));throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
