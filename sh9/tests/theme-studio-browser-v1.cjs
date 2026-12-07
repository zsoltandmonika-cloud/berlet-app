'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.avif':'image/avif','.png':'image/png','.json':'application/json'};
const server=http.createServer((req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),rel=decodeURIComponent(u.pathname).replace(/^\/berlet-app\//,'');
 if(!u.pathname.startsWith('/berlet-app/')){res.writeHead(404).end();return}
 let p=path.resolve(root,rel);if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return}
 if(fs.statSync(p).isDirectory())p=path.join(p,'index.html');
 res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(p));
}catch{res.writeHead(404).end()}});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,url=origin+'/berlet-app/sh9/theme-studio/';
 const browser=await chromium.launch({headless:true});const report=[];const out=path.join(root,'artifacts/theme-studio');fs.mkdirSync(out,{recursive:true});
 try {
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});let external=0;
 await context.route('**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.continue();external++;return route.abort()});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.stack||e.message);console.error('PAGEERROR',page.url(),e.stack||e.message)});
 const check=(name,b)=>{assert.ok(b,name);report.push(name)};
 const status=async text=>page.waitForFunction(t=>document.querySelector('#status').textContent.includes(t),text,{timeout:15000});
 const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sho-theme-studio-preview-v1')));
 await page.goto(url);await status('Statikus preview betöltve: Original Standard');
 const preview=page.frameLocator('#preview');
 check('original has module board',await preview.locator('.module-board').count()>0);
 check('S24 viewport 412 x 915',await preview.locator('html').evaluate(()=>innerWidth===412&&innerHeight===915));
 check('deploy disabled initially',await page.locator('#deploy').isDisabled());
 await page.evaluate(()=>localStorage.setItem('sho-quiet-luxury-theme-v1','original'));
 await page.click('#import');await status('Main baseline azonosítva');
 await page.click('#save');await status('Statikus preview betöltve: Original Standard');
 check('baseline saved', (await state()).baseline.sourceCommit==='fb112cf4fff51d8b63eb7c5d69dc44d471806046');
 await page.reload();await status('Statikus preview betöltve: Original Standard');
 check('baseline survives reload',(await state()).baseline.id==='original');
 check('confirmation requires explicit restore',await page.locator('#verify').isDisabled());
 await page.locator('#colors input').first().evaluate(n=>{n.value='#432139';n.dispatchEvent(new Event('input',{bubbles:true}))});
 await page.click('#saveDraft');check('saved edited color',(await state()).revisions[0].profiles.m.background==='#432139');
 check('deploy requires restore confirmation',await page.locator('#deploy').isDisabled());
 await page.click('#restore');await status('Statikus preview betöltve: Original Standard');
 await page.locator('#verify').waitFor({state:'visible'});await page.click('#verify');
 check('restore confirmed',(await state()).restoreVerified===true);
 await page.click('#deploy');await status('Statikus preview betöltve: Quiet Luxury Draft');
 check('candidate selected',(await state()).active===0);
 check('candidate CSS token applied',await preview.locator('html').evaluate(n=>getComputedStyle(n).getPropertyValue('--ql-bg').trim())==='#432139');
 await page.reload();await status('Statikus preview betöltve: Quiet Luxury Draft');
 check('candidate survives reload',(await state()).active===0);
 await page.screenshot({path:path.join(out,'candidate.png'),fullPage:true});
 await page.click('#restore');await status('Statikus preview betöltve: Original Standard');
 check('original selected',(await state()).active==='original');
 check('theme attribute removed',await preview.locator('html').getAttribute('data-sho-quiet-luxury')===null);
 check('draft revision retained',(await state()).revisions.length===1);
 check('production preference untouched',await page.evaluate(()=>localStorage.getItem('sho-quiet-luxury-theme-v1'))==='original');
 await page.screenshot({path:path.join(out,'original.png'),fullPage:true});
 await page.click('#escape');await page.waitForURL('**/original-safe.html');
 check('escape independent route',await page.locator('iframe[sandbox]').count()===1);
 const nojs=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
 await nojs.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const fallback=await nojs.newPage();await fallback.goto(url+'original-safe.html');
 check('safe mode works without JS',await fallback.frameLocator('iframe').locator('.module-board').count()>0);
 await nojs.close();
 check('no external network requests',external===0);check('no uncaught parent JS errors: '+errors.join(' | '),errors.length===0);
 }finally{fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({passed:report.length,checks:report},null,2));await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
