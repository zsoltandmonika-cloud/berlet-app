// Real PWA DOM and native file inputs with synthetic authenticated responses.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve(__dirname,'..'),origin='https://zsoltandmonika-cloud.github.io',base=origin+'/berlet-app/sh9/ask-lena/index.html';
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 try{
 for(const view of [{profile:'z',width:1440,height:900,mobile:false},{profile:'m',width:412,height:892,mobile:true}]){
  const c=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.mobile,hasTouch:view.mobile,serviceWorkers:'block'});
  const page=await c.newPage(),attachmentCalls=[],publicAsks=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await c.route('**/*',async r=>{
   const url=new URL(r.request().url()),p=url.pathname;
   if(url.origin===origin&&p.endsWith('/ask-lena/index.html'))return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.origin===origin&&p.endsWith('/universal-input-v1.js'))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(root,'universal-input-v1.js'))});
   if(url.origin===origin&&p.endsWith('/universal-input-v1.css'))return r.fulfill({contentType:'text/css',body:fs.readFileSync(path.join(root,'universal-input-v1.css'))});
   if(p.endsWith('/central-vault/config.js'))return r.fulfill({contentType:'application/javascript',body:"window.HH_CENTRAL_VAULT={supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'QA_ONLY'};"});
   if(p.endsWith('/supabase.min.js'))return r.fulfill({contentType:'application/javascript',body:"window.supabase={createClient:()=>({from:()=>({select:()=>({abortSignal:async()=>({data:[{profile_key:'monika'},{profile_key:'zsolt'}]})})}),auth:{getSession:async()=>({data:{session:{access_token:'QA_ONLY',user:{id:'qa-only-user'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};"});
   if(p.includes('/functions/v1/')){
    const data=r.request().postDataJSON();
    let result={ready:true,spent:0,pilotRemaining:null,budgetLimit:null,pics:{},rows:[]};
    if(p.endsWith('/sho-lena-universal-input-v1')){
      attachmentCalls.push(data);result={...result,privateMode:true,engine:'Private Universal Input',attachmentsProcessed:data.attachments.length,validation:'not_needed',answer:'## QA privát csatolmány\n\n[M1] Tesztválasz.',topic:'luxury',media:[]};
    }else if(data.action==='ask')publicAsks.push(data);
    return r.fulfill({contentType:'application/json',body:JSON.stringify(result),headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type'}});
   }
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}});
   return r.abort();
  });
  await page.goto(base+'#'+view.profile,{waitUntil:'domcontentloaded'});
  await page.locator('#draft').waitFor({state:'visible',timeout:12000});
  await page.waitForFunction(()=>!!document.getElementById('lenaInputPlus')&&!document.getElementById('lenaInputPlus').disabled,{},{timeout:12000});
  await page.locator('#lenaInputPlus').click();
  await page.locator('#lenaInputMenu').waitFor({state:'visible'});
  assert.equal(await page.locator('#lenaInputCamera').getAttribute('capture'),'environment');
  assert.equal(await page.locator('#lenaInputFiles').getAttribute('multiple'),'');
  assert.equal(await page.locator('#lenaCameraAction').isVisible(),true);
  assert.equal(await page.locator('#lenaGalleryAction').isVisible(),true);
  const photo=await page.evaluate(()=>{const cv=document.createElement('canvas');cv.width=64;cv.height=64;const g=cv.getContext('2d');g.fillStyle='red';g.fillRect(0,0,64,64);return cv.toDataURL('image/png').split(',')[1]});
  await page.locator('#lenaInputCamera').setInputFiles({name:'fixture-camera.png',mimeType:'image/png',buffer:Buffer.from(photo,'base64')});
  await page.waitForFunction(()=>document.querySelectorAll('.lena-input-chip').length===1);
  await page.locator('#lenaInputFiles').setInputFiles([{name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.7\nsynthetic')},{name:'fixture.csv',mimeType:'text/csv',buffer:Buffer.from('x,y\n1,2')}]);
  await page.waitForFunction(()=>document.querySelectorAll('.lena-input-chip').length===3);
  assert.equal(attachmentCalls.length,0);
  assert.equal(await page.locator('#brief').inputValue(),'');
  await page.locator('#draft').fill('Kérlek értelmezd.');
  await page.locator('#ask').click();
  await page.locator('#replyBody').getByText('QA privát csatolmány',{exact:true}).waitFor({state:'visible',timeout:12000});
  assert.equal(attachmentCalls.length,1);assert.equal(publicAsks.length,0);
  assert.equal(attachmentCalls[0].profile,view.profile);
  assert.equal(attachmentCalls[0].attachments.length,3);
  assert.equal(attachmentCalls[0].attachments[0].mime,'image/jpeg');
  assert.equal(attachmentCalls[0].attachments[1].mime,'application/pdf');
  assert.equal(attachmentCalls[0].attachments[2].mime,'text/csv');
  assert.equal(attachmentCalls[0].history,undefined);
  assert.equal(await page.locator('#brief').inputValue(),'');
  await page.locator('#clear').click();
  await page.waitForFunction(()=>document.querySelectorAll('.lena-input-chip').length===0);
  assert.equal(await page.locator('#draft').inputValue(),'');
  assert.equal(await page.locator('#lenaInputPlus').isEnabled(),true);
  assert.deepEqual(errors,[]);
  results.push({profile:view.profile,viewport:view.width+'x'+view.height,cameraCapture:true,multiUpload:true,privateOnly:true,clear:true,liveProviderCalls:0});
  await c.close();
 }
 }finally{await browser.close()}
 console.log(JSON.stringify({ok:true,results}));
})().catch(e=>{console.error(e);process.exitCode=1});
