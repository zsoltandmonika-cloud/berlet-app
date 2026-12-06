'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 try{
  for(const viewport of [{width:412,height:891},{width:1440,height:900}]){
   const page=await browser.newPage({viewport});
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.route('https://records.test/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html data-hh-records-v1015="on" data-hh-system-profile="z"><head></head><body><section id="healthSection" class="on"><div id="healthSubContent"></div></section></body></html>'}));
   await page.goto('https://records.test/');
   await page.evaluate(async()=>{
    localStorage.setItem('hh-profile','z');
    window.healthSectionKind='records';window.pdfCalls=[];window.toast=()=>{};
    window.openHrDocument=id=>window.pdfCalls.push(id);
    const docs=[{id:'one',profile:'zsolt',documentDate:'2026-09-25',originalName:'synthetic.pdf',lenaExplanationManual:{title:'Synthetic report title',summary:'Synthetic summary. No treatment change.',keyFindings:['Synthetic finding'],attention:['Synthetic follow-up'],reviewedAt:'2026-09-26'}},{id:'missing',profile:'zsolt',originalName:'missing.pdf'},{id:'other',profile:'monika',originalName:'other.pdf',lenaExplanationImported:{summary:'PRIVATE_OTHER_PROFILE'}}];
    await new Promise((ok,no)=>{const r=indexedDB.open('healthhub-healthradar-v2',1);r.onupgradeneeded=()=>r.result.createObjectStore('documents',{keyPath:'id'});r.onerror=no;r.onsuccess=()=>{const db=r.result,tx=db.transaction('documents','readwrite');docs.forEach(x=>tx.objectStore('documents').put(x));tx.oncomplete=()=>{db.close();ok()};tx.onerror=no}});
    window.renderHealthSection=async()=>{document.getElementById('healthSubContent').innerHTML='<div class="hhDocs1015 hhRsmSection"><div class="hhRsmTrack">'+docs.map(x=>'<div class="hhDocs1015Card hhRsmCard" onclick="hhOpenDocumentDetail(\''+x.id+'\')"><time class="hhDocs1015Date">2026</time><div><b>'+x.originalName+'</b><small>Labor · '+x.profile+'</small></div><div class="hhRsmActions"><button>PDF</button><button>Részletek</button><button>Léna</button></div></div>').join('')+'</div></div>'};
   });
   await page.addStyleTag({path:path.join(root,'health-records-vertical-v1015.css')});
   await page.addStyleTag({path:path.join(root,'health-record-content-v1.css')});
   await page.addScriptTag({path:path.join(root,'health-record-content-v1.js')});
   await page.evaluate(()=>window.renderHealthSection());
   await page.waitForSelector('[data-hh-record-content-v1="on"]');
   assert.equal(await page.locator('.hhRsmActions:visible').count(),0);
   assert.equal(await page.locator('.hhRcPreviewTextV1').count(),1);
   assert.equal(await page.getByText('PRIVATE_OTHER_PROFILE').count(),0);
   await page.locator('.hhDocs1015Card').first().click();
   const dialog=page.locator('#hhRecordContentDialogV1');
   await dialog.waitFor({state:'visible'});
   assert.equal(await dialog.locator('h1').textContent(),'Synthetic report title');
   assert.equal(await dialog.getByText('Synthetic summary. No treatment change.').count(),1);
   assert.equal(await dialog.locator('footer button').count(),1);
   const b=await dialog.boundingBox();assert.ok(b.width>=viewport.width-2&&b.height>=viewport.height-2,'full viewport');
   await dialog.locator('footer button').click();
   assert.deepEqual(await page.evaluate(()=>window.pdfCalls),['one']);
   assert.equal(await dialog.isVisible(),false);
   await page.locator('.hhDocs1015Card').nth(1).click();
   await dialog.waitFor({state:'visible'});
   assert.ok(await dialog.getByText('Ehhez a lelethez még nincs mentett Léna-magyarázat.',{exact:false}).isVisible());
   await page.keyboard.press('Escape');
   assert.equal(await dialog.isVisible(),false);
   await page.locator('.hhDocs1015Card').nth(2).click();
   await page.waitForTimeout(100);
   assert.equal(await dialog.isVisible(),false);
   await page.locator('.hhDocs1015Card').first().focus();
   await page.keyboard.press('Enter');await dialog.waitFor({state:'visible'});
   await page.evaluate(()=>{localStorage.setItem('hh-profile','m');window.dispatchEvent(new Event('healthhub:profile-changed'))});
   assert.equal(await dialog.isVisible(),false);
   assert.equal(await page.getByText('Synthetic summary. No treatment change.').count(),0);
   assert.deepEqual(errors,[]);
   await page.close();
  }
  console.log('PASS: synthetic desktop + S24-sized mobile content-first card, PDF ID, missing explanation, profile switch and keyboard');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
