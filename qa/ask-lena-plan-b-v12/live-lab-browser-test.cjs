const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const h=fs.readFileSync('qa/ask-lena-plan-b-v12/live-lab.html','utf8');
const question='Melyik Európa öt legszebb panorámavasútja?';
const subjects=['Bernina Express Landwasser Viaduct','Glacier Express Oberalp Pass','Flåm Railway Kjosfossen','Bergen Railway Hardangervidda','West Highland Railway Glenfinnan Viaduct'];
const answer='LAB CI minta, nem élő keresés.\n\n'+subjects.map((s,i)=>'## '+(i+1)+'. '+s+'\n\nSzintetikus tesztszöveg.').join('\n\n')+'\n\n## Források\n\n- [Minta](https://example.invalid/reference)';
const endpoint='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-lena-lab-v1';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aM1sAAAAASUVORK5CYII=','base64');
(async()=>{
 const server=http.createServer((req,res)=>{
  if(req.url.includes('config.js')){res.setHeader('content-type','application/javascript');res.end("window.HH_CENTRAL_VAULT={publishableKey:'mock-only',supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co'}");return;}
  if(req.url.includes('.css')){res.setHeader('content-type','text/css');res.end('');return}
  if(req.url.includes('.webp')||req.url.includes('.svg')){res.statusCode=404;res.end();return}
  res.setHeader('content-type','text/html; charset=utf-8');res.end(h)
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch();
 let passed=0;const check=(n,b)=>{assert.ok(b,n);console.log('PASS '+n);passed++};
 async function setup({logged=true,available=true}={}){
  const ctx=await browser.newContext({viewport:{width:412,height:915},serviceWorkers:'block'});let used=!available,asks=0,unexpected=[],payloads=[];
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async r=>{
   const u=r.request().url();
   if(u.startsWith(origin))return r.continue();
   if(u.startsWith('https://cdn.jsdelivr.net/npm/@supabase/supabase-js'))return r.fulfill({contentType:'application/javascript',body:'window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:'+ (logged?'{access_token:"mock-session",user:{id:"mock"}}':'null') +'}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})}'});
   if(u===endpoint){
    const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization,apikey,content-type','access-control-allow-methods':'POST,OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
    const p=r.request().postDataJSON();payloads.push(p);
    if(p.action==='ask'){
     asks++;if(used)return r.fulfill({json:{ready:true,spent:0,labAvailable:false,error:'Already used'},headers});
     used=true;
     const data={ready:true,spent:1000,labAvailable:false,topic:'explorer',answer,validation:'researched',sourceCount:1,googleResearch:{status:'ok',quota:{limit:250,remaining:234,used:16,checkedAt:'2026-12-18T19:55:00Z'},resultCount:3}};
     const events=[{type:'start'},{type:'progress',phase:'start',dual:true},{type:'progress',phase:'lilli_done',status:'researched'},{type:'progress',phase:'lena_start'},{type:'preview',text:'Teszt'},{type:'final',data}];
     return r.fulfill({headers:{...headers,'content-type':'text/event-stream'},body:events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')});
    }
    return r.fulfill({headers,json:{ready:true,spent:0,labAvailable:!used}});
   }
   if(u.startsWith('https://commons.wikimedia.org/w/api.php?')){
    const subject=new URL(u).searchParams.get('gsrsearch');
    const pageTitle='File:'+subject.replaceAll(' ','_')+'.jpg';
    return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{query:{pages:[{title:pageTitle,index:1,imageinfo:[{mime:'image/jpeg',thumbwidth:640,thumbheight:360,thumburl:'https://upload.wikimedia.org/test/'+encodeURIComponent(subject)+'.png',descriptionurl:'https://commons.wikimedia.org/wiki/'+encodeURIComponent(pageTitle),extmetadata:{Artist:{value:'Fixture author'},LicenseShortName:{value:'CC BY-SA 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}}}]}]}}});
   }
   if(u.startsWith('https://upload.wikimedia.org/test/'))return r.fulfill({contentType:'image/png',body:png});
   unexpected.push(u);return r.abort();
  });
  await page.goto(origin+'/sh9/ask-lena-lab/');
  await page.locator('#labBanner').waitFor();
  await page.waitForTimeout(500);
  return {ctx,page,errors,unexpected,payloads,asks:()=>asks};
 }
 try{
  let t=await setup();
  check('pre-filled reference only',await t.page.locator('#draft').inputValue()===question&&await t.page.locator('#draft').evaluate(e=>e.readOnly));
  check('trial available',await t.page.locator('#ask').isEnabled());
  await t.page.locator('#ask').click();
  await t.page.locator('#workPercent').filter({hasText:'100%'}).waitFor({state:'visible'});
  await t.page.waitForTimeout(600);
  check('one exact ask payload',t.asks()===1&&JSON.stringify(t.payloads.find(p=>p.action==='ask'))===JSON.stringify({action:'ask',profile:'z',question,stream:true}));
  check('one shot disables send',await t.page.locator('#ask').isDisabled());
  check('actual Commons parser renders five fixtures',await t.page.locator('#replyBody figure.reply-photo').count()===5);
  check('actual license links',await t.page.locator('#replyBody figure.reply-photo a[href^="https://creativecommons.org/"]').count()===5);
  check('source visible',await t.page.locator('#replySourceSection a').count()===1);
  check('quota visible',/234\/250/.test(await t.page.locator('#googleUsageLabel').textContent()));
  check('no unexpected network',t.unexpected.length===0);
  check('no JS errors',t.errors.length===0);
  check('no horizontal overflow',await t.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await t.ctx.close();
  t=await setup({available:false});
  check('already used blocks client ask',await t.page.locator('#ask').isDisabled()&&t.asks()===0);
  await t.ctx.close();
  t=await setup({logged:false});
  check('no login blocks client ask',await t.page.locator('#ask').isDisabled()&&t.asks()===0);
  check('no login sends no endpoint request',t.payloads.length===0);
  await t.ctx.close();
  console.log('TOTAL '+passed+' PASS')
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exit(1)});
