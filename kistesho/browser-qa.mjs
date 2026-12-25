// kisteSHO v1: actual client DOM, local-only navigation, no real account or AI calls.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.KISTESHO_PLAYWRIGHT_MODULE||'playwright');
const origin='http://127.0.0.1:8879',production='https://zsoltandmonika-cloud.github.io';
const status=()=>fetch(origin+'/__kistesho/status').then(r=>{if(!r.ok)throw Error('MIRROR_NOT_READY');return r.json()});
const initial=await status();
const out=path.join(os.homedir(),'.local/state/kistesho/qa',new Date().toISOString().replace(/[:.]/g,'-'));
await fs.mkdir(out,{recursive:true,mode:0o700});
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-dev-shm-usage']});
const report={schema:'kistesho.qa/1',commit:initial.commit,network:'loopback-only',liveCalls:0,pages:[],blockCount:0};
const views=[{name:'desktop-z',profile:'z',viewport:{width:1440,height:900}},{name:'desktop-m',profile:'m',viewport:{width:1440,height:900}},{name:'mobile-z',profile:'z',viewport:{width:412,height:892},deviceScaleFactor:3,isMobile:true,hasTouch:true},{name:'mobile-m',profile:'m',viewport:{width:412,height:892},deviceScaleFactor:3,isMobile:true,hasTouch:true}];
const queue=['/berlet-app/sh9/','/berlet-app/healthhub/','/berlet-app/sh9/ask-lena/','/berlet-app/healthhub/guardian/','/berlet-app/sh9/smart-travel/','/berlet-app/sh9/entertainment/','/berlet-app/sh9/shopping/','/berlet-app/sh9/sport/','/berlet-app/sh9/wallet/','/berlet-app/sh9/lifestyle/','/berlet-app/healthhub/nutrition/','/berlet-app/healthhub/activity-one/','/berlet-app/healthhub/sleep-one/'];
function localRoute(raw,base){
 try {const u=new URL(raw,base);if(![origin,production].includes(u.origin)||!u.pathname.startsWith('/berlet-app/'))return null;
 if(!u.pathname.endsWith('/')&&!/\.html?$/i.test(u.pathname))return null;
 return u.pathname;
 } catch{return null}
}
const limit=Math.max(queue.length,Math.min(50,Number(process.env.KISTESHO_MAX_PAGES)||30));
try{
 for(const view of views){
  const {name,profile,...options}=view;
  const context=await browser.newContext({...options,serviceWorkers:'block',acceptDownloads:false});
  await context.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||!['GET','HEAD'].includes(r.request().method())){report.blockCount++;return r.abort();}
   return r.continue();
  });
  if(typeof context.routeWebSocket!=='function')throw Error('PLAYWRIGHT_WEBSOCKET_ISOLATION_REQUIRED');
  await context.routeWebSocket('**/*',ws=>ws.close());
  const seen=new Set(),pending=[...queue];
  while(pending.length&&seen.size<limit){
   const url=pending.shift();if(seen.has(url))continue;seen.add(url);
   const started=performance.now(),errors=[];
   // One fresh page per route prevents prior heavy modules from accumulating DOM/render state.
   const page=await context.newPage();
   let stage='navigation',http=null,result=null,links=[],file=null;
   const err=e=>{if(errors.length<10)errors.push(String(e.name||'Error'))};
   page.on('pageerror',err);
   try{
    const response=await page.goto(origin+url+'#'+profile,{waitUntil:'domcontentloaded',timeout:30000});
    http=response?.status()??null;stage='dom';
    result=await page.evaluate(()=>({title:document.title,heading:document.querySelector('h1')?.innerText||'',width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
      links:[...document.querySelectorAll('a[href],button[data-module],button[onclick]')].map(a=>({label:(a.getAttribute('aria-label')||a.innerText||a.getAttribute('data-module')||'').trim().slice(0,100),href:a.getAttribute('href')||a.getAttribute('onclick')?.match(/location\.(?:assign|replace)\(\s*['"]([^'"]+)['"]\s*\)/)?.[1]||null}))}));
    links=result.links.map(l=>({label:l.label,path:l.href?localRoute(l.href,origin+url):null}));
    for(const l of links)if(l.path&&!seen.has(l.path)&&!pending.includes(l.path))pending.push(l.path);
    stage='screenshot';
    const target=name+'-'+String(seen.size).padStart(3,'0')+'.png';
    // Keep the mobile device emulation, but capture CSS pixels instead of allocating 9x pixels.
    await page.screenshot({path:path.join(out,target),timeout:18000,animations:'disabled',scale:'css'});
    file=target;stage='complete';
    report.pages.push({view:name,requestedProfile:profile,path:url,http,title:result.title,heading:result.heading,overflow:result.scrollWidth>result.width+2,ms:Math.round(performance.now()-started),screenshot:file,links,errors});
   }catch(e){report.pages.push({view:name,requestedProfile:profile,path:url,http,error:String(e.name||'Error'),failureStage:stage,ms:Math.round(performance.now()-started),overflow:result?result.scrollWidth>result.width+2:false,errors});}
   finally{page.off('pageerror',err);await page.close().catch(()=>{});}
   const last=report.pages.at(-1);
   console.log(JSON.stringify({event:'kistesho.page',view:name,route:url,completed:report.pages.length,expected:views.length*queue.length,stage,http:last.http??null,ok:!last.error&&Number.isInteger(last.http)&&last.http<400,ms:last.ms}));
  }
  await context.close();
 }
}finally{
 await browser.close();
 const final=await status().catch(()=>null);
 report.snapshotStable=final?.commit===initial.commit;
 await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2),{mode:0o600});
}
console.log(JSON.stringify({commit:report.commit,snapshotStable:report.snapshotStable,pages:report.pages.length,blocked:report.blockCount,report:path.join(out,'report.json')}));
if(!report.snapshotStable||report.pages.some(p=>p.error||!Number.isInteger(p.http)||p.http>=400))process.exitCode=2;
