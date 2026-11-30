'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const base='607c4be0d92fd2e8afc6266b606caace4868ebd9';
const css='sh9/shared/sho-responsive-layout-v1.css';
const link='<link rel="stylesheet" media="(min-width:601px)" href="/berlet-app/sh9/shared/sho-responsive-layout-v1.css?v=6">';
const registry=[
 ['sh9/shopping/smart-list.html','list','.shell'],
 ['sh9/shopping/basket-matrix-v1.html','basket','main'],
 ['sh9/shopping/store-manager-v1.html','stores','main'],
 ['sh9/lifestyle/lena-capital/index.html','capital','main'],
 ['sh9/notification-center/index.html','notifications','.nc-shell'],
 ['sh9/smart-travel/public-transport/mav/index.html','rail','#app'],
 ['sh9/smart-travel/public-transport/volan/index.html','bus','#app'],
 ['sh9/smart-travel/public-transport/index.html','public-transport','main.transport-grand',7],
 ['sh9/smart-travel/public-transport/bkk/grand-concept/index.html','bkk-grand','#app',7],
 ['sh9/smart-travel/public-transport/smart-trip/index.html','smart-trip','.st22-shell',7],
 ['sh9/smart-travel/my-trips/index.html','my-trips','.mt-shell',7]
];
const git=p=>execFileSync('git',['show',base+':'+p],{cwd:root,encoding:'utf8',maxBuffer:8e6});
test('Original markup, navigation and scripts exactly recoverable; V1 CSS unchanged',async()=>{
 const old=git(css),now=await fs.readFile(path.join(root,css),'utf8');
 assert.ok(now.startsWith(old+'\n'),'append-only shared CSS');
 const addition=now.slice(old.length);
 assert.doesNotMatch(addition,/display\s*:\s*none|visibility\s*:|pointer-events\s*:/);
 assert.deepEqual([...addition.matchAll(/@media\s*\(min-width:(\d+)px\)/g)].map(x=>Number(x[1])),[601,1050,601,601,1050,601,1050]);
 assert.ok(now.startsWith(execFileSync('git',['show','d76f79bc2837dce99521bd0b03c6e41b2fab4f72:'+css],{cwd:root,encoding:'utf8'})+'\n'),'previous accepted V2 rules preserved exactly');
 assert.match(addition,/--sho-v2-shell:1199px/);
 for(const [p,key,,version=6] of [...registry,...[["healthhub/activity-one/index.html","activity-one",null,8],["healthhub/sleep-one/index.html","sleep-one",null,8],["healthhub/nutrition/index.html","nutrition",null,8],["healthhub/digital-health/index.html","digital-health",null,8]]]){
  const entryLink=link.replace('?v=6','?v='+version);
  const s=await fs.readFile(path.join(root,p),'utf8');
  assert.equal(s.split(entryLink).length,2,p+' one stylesheet');
  assert.equal(s.split(' data-sho-responsive-v2="'+key+'"').length,2,p+' one scope');
  assert.equal(s.replace(entryLink,'').replace(' data-sho-responsive-v2="'+key+'"',''),git(p),p+' original source');
 }
 assert.equal(await fs.readFile(path.join(root,'sh9/index.html'),'utf8'),git('sh9/index.html'),'launcher unchanged');
});
const origin='https://sho-v2.invalid';
const prefix='/berlet-app/';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.gif':'image/gif'};
async function inspect(browser,tree,entry,selector,width,height){
 const ctx=await browser.newContext({viewport:{width,height},javaScriptEnabled:false,serviceWorkers:'block',deviceScaleFactor:1});
 try{
  await ctx.route('**/*',async r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin!==origin||q.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','stylesheet','image','font'].includes(q.resourceType()))return r.abort();
   const rel=decodeURIComponent(u.pathname.slice(prefix.length));
   if(q.resourceType()==='document'&&rel!==entry)return r.abort();
   if(rel.split('/').some(s=>s==='.'||s==='..'||s.includes('\\')))return r.abort();
   try{
    const f=await fs.realpath(path.join(tree,rel));
    if(!f.startsWith(tree+path.sep)||!mime[path.extname(f)])return r.abort();
    await r.fulfill({contentType:mime[path.extname(f)],body:await fs.readFile(f)});
   }catch(_){await r.abort();}
  });
  const page=await ctx.newPage();
  await page.goto(origin+prefix+entry,{waitUntil:'load',timeout:25000});
  return await page.evaluate(sel=>{
   const shell=document.querySelector(sel);
   if(!shell)throw Error('Missing registered shell '+sel);
   const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   const controls=[...document.querySelectorAll('button,a,input,select,textarea')].map(n=>({tag:n.tagName,id:n.id,href:n.getAttribute('href'),hidden:!n.getClientRects().length,rect:rect(n)}));
   return {shell:rect(shell),scrollWidth:document.documentElement.scrollWidth,controls};
  },selector);
 }finally{await ctx.close();}
}
test('Eleven actual static entries at eight widths; mobile geometry and controls preserved', {timeout:540000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'sho-v2-'));
 const baseline=path.join(tmp,'base');
 const result=[];
 let browser;
 try{
  execFileSync('git',['worktree','add','--detach',baseline,base],{cwd:root,stdio:'ignore'});
  browser=await chromium.launch();
  for(const [entry,key,selector] of registry){
   for(const [w,h] of [[360,800],[384,832],[412,915],[600,900],[601,900],[768,1024],[1050,900],[1440,900]]){
    const row={entry,key,width:w,height:h,status:'PASS'};
    try{
     const [a,b]=await Promise.all([inspect(browser,baseline,entry,selector,w,h),inspect(browser,root,entry,selector,w,h)]);
     row.before=a.shell;row.after=b.shell;
     const identity=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
     assert.deepEqual(identity(b),identity(a),'control inventory/visibility');
     if(w<=600)assert.deepEqual(b,a,'mobile geometry');
     else{
      assert.ok(b.shell[2]>=a.shell[2]-1,'shell does not shrink');
      if(w>=768)assert.ok(b.shell[2]>a.shell[2]+20,'shell expands on wide viewport');
      assert.ok(b.scrollWidth<=Math.max(w,a.scrollWidth)+1,'no additional horizontal overflow');
      assert.ok(b.shell[0]>=-1&&b.shell[0]+b.shell[2]<=w+1,'shell within viewport');
     }
    }catch(e){row.status='FAIL';row.error=e.message.slice(0,350);}
    result.push(row);
    console.log('UNIFIED_V2_CASE '+JSON.stringify(row));
   }
  }
  assert.equal(result.length,88);
  assert.equal(result.filter(x=>x.status==='FAIL').length,0,'all static layout checks must pass');
 }finally{
  console.log('UNIFIED_V2_SUMMARY '+JSON.stringify({cases:result.length,passed:result.filter(x=>x.status==='PASS').length,failed:result.filter(x=>x.status==='FAIL').length}));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});

/* Actual standalone runtime: seeded synthetic records in an isolated browser
   database. No live Dropbox, OAuth, Supabase, wearable or network calls. */
const healthBase='d76f79bc2837dce99521bd0b03c6e41b2fab4f72';
const healthStatic=[
 ['healthhub/nutrition/index.html','nutrition','main.shell'],
 ['healthhub/digital-health/index.html','digital-health','main.shell']
];
const healthRuntime=[
 {entry:'healthhub/activity-one/index.html',key:'activity-one',shell:'#hhActivityPage191',hero:'.a191Hero',ready:'.a191Top .a191Kpi',groups:['.a191Top','.a191Small','.a191Chart','.a191Periods'],dock:'#activityGoldenBottom',expected:[4,5]},
 {entry:'healthhub/sleep-one/index.html',key:'sleep-one',shell:'#hhSleepPage',hero:'.hhSleepDoctorHero',ready:'.hh428Cards .hh428Card',groups:['.hh428Cards','.hhSleepFactors381','.hhSleepTimeline386','.hh428Calendar'],dock:'#sleepGoldenBottom'}
];
async function inspectHealth(browser,tree,m,w,h,profile){
 const ctx=await browser.newContext({viewport:{width:w,height:h},serviceWorkers:'block',acceptDownloads:false,deviceScaleFactor:1,locale:'hu-HU',timezoneId:'Europe/Budapest'});
 try{
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin!==origin||q.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','stylesheet','image','font','script'].includes(q.resourceType()))return r.abort();
   const rel=decodeURIComponent(u.pathname.slice(prefix.length));
   if(q.resourceType()==='document'&&rel==='__synthetic_health_fixture__')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Isolated synthetic fixture</title>'});
   if(q.resourceType()==='document'&&rel!==m.entry)return r.abort();
   if(rel.split('/').some(s=>s==='.'||s==='..'||s.includes('\\')))return r.abort();
   const types={...mime,'.js':'application/javascript','.mjs':'application/javascript'};
   try{
    const f=await fs.realpath(path.join(tree,rel));
    if(!f.startsWith(tree+path.sep)||!types[path.extname(f)])return r.abort();
    await r.fulfill({contentType:types[path.extname(f)],body:await fs.readFile(f)});
   }catch(_){await r.abort();}
  });
  const page=await ctx.newPage();
  await page.clock.setFixedTime(new Date('2026-11-29T10:00:00+01:00'));
  await page.goto(origin+prefix+'__synthetic_health_fixture__');
  await page.evaluate(async p=>{
   localStorage.setItem('hh-profile',p);
   const db=await new Promise((ok,no)=>{
    const r=indexedDB.open('healthhub-connect-v1',3);
    r.onupgradeneeded=()=>{for(const n of ['imports','activity'])if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n,{keyPath:'id'});};
    r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
   });
   await new Promise((ok,no)=>{
    const tx=db.transaction(['imports','activity'],'readwrite');
    for(const [owner,steps] of [['zsolt',3456],['monika',6789]]){
     const day='2026-11-29',startTime='2026-11-28T22:00:00.000Z',endTime='2026-11-29T06:00:00.000Z';
     const bundle={profile:owner,exportedAt:'2026-11-29T08:30:00.000Z',records:{
      dailyActivity:[{date:day,steps,distanceMeters:steps/2,activeMinutes:35,caloriesKcal:200,activeCaloriesKcal:200}],
      exerciseSessions:[],sleepSessions:[{id:'synthetic-'+owner,startTime,endTime,sourcePackage:'Synthetic browser QA',stages:[
       {stage:4,startTime,endTime:'2026-11-29T02:00:00.000Z'},{stage:5,startTime:'2026-11-29T02:00:00.000Z',endTime}]}]
     }};
     tx.objectStore('imports').put({id:'synthetic-'+owner,profile:owner,importedAt:bundle.exportedAt,bundle});
     tx.objectStore('activity').put({id:'synthetic-day-'+owner,profile:owner,date:day,steps,distanceMeters:steps/2,caloriesKcal:200});
    }
    tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);
   });db.close();
  },profile);
  await page.goto(origin+prefix+m.entry,{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForSelector(m.ready,{state:'visible',timeout:30000});
  // Confirm the approved skin has loaded, not merely the legacy skeleton.
  await page.waitForFunction(k=>k==='activity-one'?document.documentElement.dataset.hhActivityLenaPremium==='on':document.documentElement.dataset.hhSleepGlass==='on',m.key,{timeout:15000});
  await page.waitForSelector(m.dock,{state:'visible',timeout:10000});
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(500);
  return await page.evaluate(m=>{
   const shell=document.querySelector(m.shell),hero=shell.querySelector(m.hero),dock=document.querySelector(m.dock);
   const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   const groups=m.groups.map(sel=>{const n=shell.querySelector(sel);return n?{selector:sel,rect:rect(n),count:n.children.length,columns:getComputedStyle(n).gridTemplateColumns,overflow:n.scrollWidth>n.clientWidth+1}:null;});
   const controls=[...shell.querySelectorAll('button,a,input,select,textarea')].map(n=>({tag:n.tagName,id:n.id,hidden:!n.getClientRects().length}));
   const profile=localStorage.getItem('hh-profile');
   const metrics={shell:rect(shell),hero:rect(hero),dock:rect(dock),groups,controls,profile,overflow:shell.scrollWidth>shell.clientWidth+1};
   return metrics;
  },m);
 }finally{await ctx.close();}
}
test('HealthHub standalone layouts: actual isolated Activity/Sleep runtime and Nutrition/Digital markup', {timeout:540000},async()=>{
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'sho-v2-health-'));
 const baseline=path.join(tmp,'base');
 const result=[];
 let browser;
 try{
  execFileSync('git',['worktree','add','--detach',baseline,healthBase],{cwd:root,stdio:'ignore'});
  browser=await chromium.launch();
  const widths=[[360,800],[384,832],[412,915],[600,900],[601,900],[768,1024],[1050,900],[1440,900]];
  for(const [entry,key,selector] of healthStatic)for(const [w,h] of widths){
   const row={key,w,h,status:'PASS'};
   try{
    const [a,b]=await Promise.all([inspect(browser,baseline,entry,selector,w,h),inspect(browser,root,entry,selector,w,h)]);
    if(w<=600)assert.deepEqual(b,a,'mobile geometry');
    else{
     const ids=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
     assert.deepEqual(ids(b),ids(a),'unchanged controls');
     assert.ok(b.shell[2]>Math.min(600,w)-2,'wide shell');
     assert.ok(b.shell[2]<=840.5,'same HealthHub content width');
     assert.ok(b.scrollWidth<=Math.max(w,a.scrollWidth)+1,'no additional horizontal overflow');
    }
   }catch(e){row.status='FAIL';row.error=e.message.slice(0,350);}
   result.push(row);console.log('HEALTH_V2_CASE '+JSON.stringify(row));
  }
  for(const m of healthRuntime)for(const [w,h] of [[384,832],[412,915],[768,1024],[1440,900]])for(const p of ['z','m']){
   const row={key:m.key,w,h,p,status:'PASS'};
   try{
    const [a,b]=await Promise.all([inspectHealth(browser,baseline,m,w,h,p),inspectHealth(browser,root,m,w,h,p)]);
    assert.equal(b.profile,p,'profile unchanged');
    assert.deepEqual(b.controls,a.controls,'unchanged runtime control inventory');
    assert.equal(b.groups.filter(Boolean).length,a.groups.filter(Boolean).length,'same internal groups');
    assert.deepEqual(b.groups.map(g=>g?.count),a.groups.map(g=>g?.count),'same internal item counts');
    if(w<=600)assert.deepEqual(b,a,'unchanged mobile runtime geometry');
    else{
     assert.ok(b.shell[2]>a.shell[2]+20,'expanded actual runtime shell');
     assert.ok(b.shell[2]<=840.5,'HealthHub shell cap');
     assert.ok(b.hero[2]<=740.5&&b.hero[2]>0,'approved hero cap');
     assert.ok(!b.overflow,'no horizontal shell overflow');
     assert.ok(b.dock[2]<=650.5&&b.dock[2]>a.dock[2],'Golden dock width');
     if(m.key==='activity-one'&&w>=1050)assert.equal(b.groups[1].columns.trim().split(/\s+/).length,5,'five secondary KPI columns');
     if(m.key==='sleep-one')assert.ok(b.groups[0]&&b.groups[0].count>=3,'real sleep summary tiles');
    }
    row.before=a.shell;row.after=b.shell;
   }catch(e){row.status='FAIL';row.error=e.message.slice(0,350);}
   result.push(row);console.log('HEALTH_V2_CASE '+JSON.stringify(row));
  }
  assert.equal(result.length,32);
  assert.equal(result.filter(x=>x.status==='FAIL').length,0,'all HealthHub layout cases must pass');
 }finally{
  console.log('HEALTH_V2_SUMMARY '+JSON.stringify({cases:result.length,passed:result.filter(x=>x.status==='PASS').length,failed:result.filter(x=>x.status==='FAIL').length}));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});
