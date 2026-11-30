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
 ['sh9/smart-travel/public-transport/volan/index.html','bus','#app']
];
const batchBase='d82b3466cb36a82180c9c793c1392526989ed8a8';
const batchLink='<link rel="stylesheet" media="(min-width:601px) and (min-height:500px), (min-width:1050px)" href="/berlet-app/sh9/shared/sho-smart-layout-preview-v1.css?v=3">';
const batchGate='<script id="shoBatchRollback">(function(){try{if(new URLSearchParams(location.search).get(\'smartLayout\')===\'0\')document.documentElement.dataset.shoBatchOff=\'1\'}catch(_){}})();</script>';
const stripBatch=s=>s.replace(batchGate+batchLink,'').replace(/ data-sho-batch="(?:menu|workspace|collection|analytics|health)"/g,'').replace(/ data-batch-role="[a-z ]+"/g,'');
const changedBatch=()=>execFileSync('git',['diff','--name-only',batchBase,'HEAD'],{cwd:root,encoding:'utf8'}).trim().split('\n').filter(p=>p.endsWith('.html'));
const git=p=>execFileSync('git',['show',base+':'+p],{cwd:root,encoding:'utf8',maxBuffer:8e6});
test('Original markup, navigation and scripts exactly recoverable; V1 CSS unchanged',async()=>{
 const old=git(css),now=await fs.readFile(path.join(root,css),'utf8');
 assert.ok(now.startsWith(old+'\n'),'append-only shared CSS');
 const addition=now.slice(old.length);
 assert.doesNotMatch(addition,/display\s*:\s*none|visibility\s*:|pointer-events\s*:/);
 assert.deepEqual([...addition.matchAll(/@media\s*\(min-width:(\d+)px\)/g)].map(x=>Number(x[1])),[601,1050]);
 assert.match(addition,/--sho-v2-shell:1199px/);
 for(const [p,key] of registry){
  const s=await fs.readFile(path.join(root,p),'utf8');
  assert.equal(s.split(link).length,2,p+' one stylesheet');
  assert.equal(s.split(' data-sho-responsive-v2="'+key+'"').length,2,p+' one scope');
  assert.equal(stripBatch(s).replace(link,'').replace(' data-sho-responsive-v2="'+key+'"',''),git(p),p+' original source');
 }
 const launcher=await fs.readFile(path.join(root,'sh9/index.html'),'utf8');
 const previewGate="<script id=\"shoSmartLayoutPreviewGate\">(function(){try{var q=new URLSearchParams(location.search).get('smartLayout');if(q!==null&&q!=='1')return;var m=matchMedia('(min-width:1050px)');function start(){if(!m.matches||document.documentElement.dataset.shoPreviewRequested==='1')return;document.documentElement.dataset.shoPreviewRequested='1';var s=document.createElement('script');s.src='/berlet-app/sh9/shared/sho-smart-layout-preview-v1.js?v=2';s.async=true;document.head.appendChild(s);m.removeEventListener('change',start)}if(m.matches)start();else m.addEventListener('change',start)}catch(_){}})();</script>\n";
 assert.equal(launcher.split(previewGate).length,2,'one exact desktop gate');
 assert.equal(launcher.replace(previewGate,''),git('sh9/index.html'),'launcher unchanged except approved desktop gate');
});
const origin='https://sho-v2.invalid';
const prefix='/berlet-app/';
const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.gif':'image/gif'};
async function inspect(browser,tree,entry,selector,width,height,preview=false){
 const ctx=await browser.newContext({viewport:{width,height},javaScriptEnabled:preview,serviceWorkers:'block',deviceScaleFactor:1});
 try{
  await ctx.route('**/*',async r=>{
   const q=r.request(),u=new URL(q.url());
   if(u.origin!==origin||q.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','stylesheet','image','font',...(preview?['script']:[])].includes(q.resourceType()))return r.abort();
   const rel=decodeURIComponent(u.pathname.slice(prefix.length));
   if(q.resourceType()==='document'&&rel!==entry)return r.abort();
   if(q.resourceType()==='script'&&rel!=='sh9/shared/sho-smart-layout-preview-v1.js')return r.abort();
   if(rel.split('/').some(s=>s==='.'||s==='..'||s.includes('\\')))return r.abort();
   try{
    const f=await fs.realpath(path.join(tree,rel));
    if(!f.startsWith(tree+path.sep)||!mime[path.extname(f)])return r.abort();
    const body=preview&&q.resourceType()==='document'
     ?(await fs.readFile(f,'utf8')).replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,s=>s.startsWith('<script id="shoSmartLayoutPreviewGate">')?s:'')
     :await fs.readFile(f);
    await r.fulfill({contentType:mime[path.extname(f)],body});
   }catch(_){await r.abort();}
  });
  const page=await ctx.newPage();
  await page.goto(origin+prefix+entry,{waitUntil:'load',timeout:25000});
  if(preview){
   // Execute the normal URL gate and shared engine, not the rest of the app.
   // No external network or application data is permitted in this fixture.
   await page.locator('html[data-sho-space="module"]').waitFor({state:'attached',timeout:10000});
  }
  return await page.evaluate(sel=>{
   const shell=document.querySelector(sel);
   if(!shell)throw Error('Missing registered shell '+sel);
   const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   const controls=[...document.querySelectorAll('button,a,input,select,textarea')].map(n=>({tag:n.tagName,id:n.id,href:n.getAttribute('href'),hidden:!n.getClientRects().length,rect:rect(n)}));
   return {shell:rect(shell),scrollWidth:document.documentElement.scrollWidth,controls,...(document.documentElement.dataset.shoSpace?{roles:Object.fromEntries([...document.querySelectorAll('[data-space-role]')].map(n=>[n.dataset.spaceRole,rect(n)]))}:{})};
  },selector);
 }finally{await ctx.close();}
}
test('Seven actual static entries at eight widths; mobile geometry and controls preserved', {timeout:540000},async()=>{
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
  assert.equal(result.length,56);
  assert.equal(result.filter(x=>x.status==='FAIL').length,0,'all static layout checks must pass');
 }finally{
  console.log('UNIFIED_V2_SUMMARY '+JSON.stringify({cases:result.length,passed:result.filter(x=>x.status==='PASS').length,failed:result.filter(x=>x.status==='FAIL').length}));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});

test('Golden batch: real Travel and Sport entries use shared roles and preserve control inventory', {timeout:120000},async()=>{
 const browser=await chromium.launch();
 try{
  for(const [entry,selector,role] of [['sh9/smart-travel/index.html','.st-shell','controls'],['sh9/sport/index.html','.sport-shell','primary']]){
   for(const [w,h] of [[1440,900],[1920,1080],[1920,920]]){
    const [a,b]=await Promise.all([inspect(browser,root,entry,selector,w,h),inspect(browser,root,entry,selector,w,h,true)]);
    const identity=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
    assert.deepEqual(identity(b),identity(a),entry+' controls and links');
    assert.ok(b.shell[2]>=w-1&&b.scrollWidth<=w+1,entry+' full width without overflow');
    assert.ok(b.roles.support[2]<=w*.36&&b.roles[role][2]>=w*.6,entry+' content priority');
    assert.ok(b.roles.support[0]+b.roles.support[2]<=b.roles[role][0]+1,entry+' adjacent content');
    if(role==='primary')assert.ok(b.roles.primary[3]>=h*.75,entry+' functional viewport');
    console.log('GOLDEN_BATCH_PASS '+entry+' '+w+'x'+h+' '+JSON.stringify(b.roles));
   }
  }
 }finally{await browser.close();}
});

test('Universal rollout: original application source preserved, scoped roles and mobile/tablet/desktop geometry', {timeout:540000},async()=>{
 const entries=changedBatch();
 assert.ok(entries.length>=30,'batch inventory must contain at least 30 entries');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'sho-batch-'));
 const baseline=path.join(tmp,'base');
 const result=[];
 let browser;
 try{
  execFileSync('git',['worktree','add','--detach',baseline,batchBase],{cwd:root,stdio:'ignore'});
  browser=await chromium.launch();
  for(const entry of entries){
   const original=await fs.readFile(path.join(baseline,entry),'utf8');
   const current=await fs.readFile(path.join(root,entry),'utf8');
   if(entry==='healthhub/index.html'){
    assert.ok(current.includes('batchResponsiveHead')&&current.includes("get('hhresponsive')!=='0'"));
    console.log('BATCH_DYNAMIC_REVIEW '+entry+' bundle runtime required');
    continue;
   }
   assert.equal(current.split(batchGate+batchLink).length,2,entry+' one shared stylesheet and rollback');
   assert.equal(stripBatch(current),original,entry+' source recoverable');
   if(/healthhub\/(?:sleep|activity)-one\//.test(entry)){
    console.log('BATCH_DYNAMIC_REVIEW '+entry+' runtime data view required');
    continue;
   }
   assert.match(current,/data-batch-role="shell(?: layout)?"/,entry+' registered shell');
   for(const [w,h] of [[412,915],[768,1024],[1024,768],[1920,1080]]){
    const row={entry,w,h,status:'PASS'};
    try{
     // Compare the same original shell and candidate shell via its stable tag/id/class.
     const tag=current.match(/<([a-z]+)\b([^>]*?) data-batch-role="shell(?: layout)?"[^>]*>/i);
     assert.ok(tag,entry+' shell tag');
     const id=tag[2].match(/\bid="([^"]+)"/)?.[1];
     const cls=tag[2].match(/\bclass="([^"]+)"/)?.[1]?.split(/\s+/)[0];
     const selector=id?'#'+id:cls?tag[1]+'.'+cls:tag[1];
     const [a,b]=await Promise.all([inspect(browser,baseline,entry,selector,w,h),inspect(browser,root,entry,selector,w,h)]);
     row.before=a.shell;row.after=b.shell;
     const identity=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
     assert.deepEqual(identity(b),identity(a),'control inventory/visibility');
     if(w<=600)assert.deepEqual(b,a,'mobile geometry');
     else{
      assert.ok(b.shell[2]>=w*.90,'shell uses available width');
      assert.ok(b.scrollWidth<=Math.max(w,a.scrollWidth)+1,'no additional horizontal overflow');
      assert.ok(b.shell[0]>=-1&&b.shell[0]+b.shell[2]<=w+1,'shell within viewport');
     }
    }catch(e){row.status='FAIL';row.error=e.message.slice(0,350);}
    result.push(row);console.log('UNIVERSAL_BATCH_CASE '+JSON.stringify(row));
   }
  }
  assert.equal(result.filter(x=>x.status==='FAIL').length,0,'all static batch checks must pass');
 }finally{
  console.log('UNIVERSAL_BATCH_SUMMARY '+JSON.stringify({cases:result.length,passed:result.filter(x=>x.status==='PASS').length,failed:result.filter(x=>x.status==='FAIL').length}));
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',baseline],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});
