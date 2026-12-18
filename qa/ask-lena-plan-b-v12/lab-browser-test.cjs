// Run from the repository root with playwright installed. No network permitted.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const lab=pathToFileURL(path.resolve('qa/ask-lena-plan-b-v12/lab.html')).href;
const question='Melyik Európa öt legszebb panorámavasútja?';
(async()=>{
 const browser=await chromium.launch({headless:true});
 let passed=0;
 const check=(name,ok)=>{assert.ok(ok,name);console.log('PASS '+name);passed++};
 async function setup(mode='ok',width=412){
  const ctx=await browser.newContext({viewport:{width,height:915},serviceWorkers:'block'});
  let network=0;
  await ctx.route(/^https?:\/\//,r=>{network++;return r.abort()});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(lab+'?case='+mode+'#z');
  await page.locator('#ask').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.getElementById('ask').disabled);
  return {ctx,page,errors,network:()=>network};
 }
 async function ask(p){
  await p.locator('#draft').fill(question);
  await p.locator('#ask').click();
 }
 try{
  let t=await setup();
  check('LAB banner',await t.page.locator('#labBanner').isVisible());
  await ask(t.page);
  await t.page.locator('#workPercent').filter({hasText:'50%'}).waitFor({state:'visible'});
  check('50% visible',true);
  await t.page.locator('#workPercent').filter({hasText:'100%'}).waitFor({state:'visible'});
  await t.page.waitForTimeout(600);
  check('100% retained',await t.page.locator('#workPercent').isVisible() && await t.page.locator('#workPercent').textContent()==='100%');
  check('five image fixtures',await t.page.locator('#replyBody figure.reply-photo').count()===5);
  check('source section',await t.page.locator('#replySourceSection a').count()===2);
  check('quota fixture',/235\/250/.test(await t.page.locator('#googleUsageLabel').textContent()));
  check('Lilli fixture label',/LAB minta/.test(await t.page.locator('#lilliStamp').textContent()));
  check('no horizontal overflow',await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  check('no network',t.network()===0);
  check('no JS errors',t.errors.length===0);
  await t.ctx.close();
  t=await setup('no-markers');
  await ask(t.page);
  await t.page.locator('#workPercent').filter({hasText:'100%'}).waitFor({state:'visible'});
  await t.page.waitForTimeout(600);
  check('five image fixtures without model markers',await t.page.locator('#replyBody figure.reply-photo').count()===5);
  check('no duplicate images',await t.page.locator('#replyBody figure.reply-photo img').evaluateAll(imgs=>new Set(imgs.map(x=>x.alt)).size===imgs.length));
  await t.ctx.close();
  t=await setup('fallback');
  await ask(t.page);
  await t.page.locator('#workPercent').filter({hasText:'100%'}).waitFor({state:'visible'});
  await t.page.waitForTimeout(600);
  check('fallback images',await t.page.locator('#replyBody .reply-photo-fallback').count()===5);
  check('unknown quota',/nem ellenőrzött/.test(await t.page.locator('#googleUsageLabel').textContent()));
  check('Lilli warning',await t.page.locator('#lilliStamp').evaluate(e=>e.classList.contains('work-warning')));
  await t.ctx.close();
  t=await setup('slowphoto');
  await ask(t.page);
  await t.page.locator('#workPercent').filter({hasText:'100%'}).waitFor({state:'visible'});
  await t.page.locator('#clear').click();
  await t.page.waitForTimeout(2800);
  check('clear cancels old photos',await t.page.locator('#replyBody figure.reply-photo').count()===0);
  await t.ctx.close();
  t=await setup('legacy');
  await ask(t.page);
  await t.page.locator('#searchElapsed').waitFor({state:'visible'});
  check('legacy no fabricated percent',!await t.page.locator('#answerProgress').isVisible());
  await t.ctx.close();
  t=await setup();
  await t.page.locator('#draft').fill('LAB private fixture');
  await t.page.locator('#ask').click();
  check('non-reference question rejected',/csak a megadott referencia/.test(await t.page.locator('#msg').textContent()));
  check('private test no network',t.network()===0);
  await t.ctx.close();
  console.log('TOTAL '+passed+' PASS');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
