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

/* Phone UAT artifact: exact candidate visual assets, no live module navigation or cloud access. */
function writePhonePreview(){
 const repo=path.resolve(__dirname,'../..');
 const entry=path.join(repo,'sh9/lifestyle/index.html');
 let html=fs.readFileSync(entry,'utf8');
 let styles=0;
 html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,href)=>{
  const css=fs.readFileSync(path.resolve(path.dirname(entry),href.split('?')[0]),'utf8');
  styles++;
  return '<style>'+css+'</style>';
 });
 assert.equal(styles,3,'preview must embed all three actual stylesheets');
 html=html.replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/g,'');
 html=html.replace(/<a\b([^>]*?)\bhref="([^"]+)"([^>]*?)>/g,(_,a,href,b)=>{
  return '<a'+a+'href="#uat" data-uat-target="'+href.replace(/&/g,'&amp;').replace(/"/g,'&quot;')+'"'+b+'>';
 });
 const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'";
 html=html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'">');
 html=html.replace('</body>', '<script>function uatNotice(s){alert("UAT – szimulált művelet\\n"+s)}document.addEventListener("click",function(e){const a=e.target.closest("[data-uat-target]");if(a){e.preventDefault();e.stopImmediatePropagation();uatNotice(a.dataset.uatTarget)}},true);window.openLifestyleAskLena=function(){uatNotice("Kérdezd Lénát – éles megnyitás nélkül")};window.refreshLifestyleOnly=function(){uatNotice("Household frissítése – tesztmód");document.querySelector(".lifestyle-pull-status")?.setAttribute("data-active","false")};</script></body>');
 assert.doesNotMatch(html,/<script\b[^>]*\bsrc=|<link\b[^>]*rel="stylesheet"/);
 fs.writeFileSync(path.join(out,'household-s24-uat.html'),html);
}


async function rolloutLayout(browser){
 const modules=[
  {name:'travel',url:'sh9/smart-travel/index.html',shell:'.st-shell',cards:'.st-tile',dock:'.st-nav',count:9,selectors:['.st-shell','.st-hero','.st-world','.st-grid','.st-tile','.st-nav']},
  {name:'finance',url:'sh9/lifestyle/financial-center/index.html',shell:'main',cards:'main>.module',count:3,selectors:['main','.head','.grid','.glass','.module','main>.module','.assistant-fold']},
  {name:'entertainment',url:'sh9/entertainment/index.html',shell:'.wrap',cards:'.mc-feature .mc-feature-card,.bs-entertainment-feature .books-promo',count:2,selectors:['.wrap','.hero','.categories','.mc-feature .mc-feature-card,.bs-entertainment-feature .books-promo','.sh9-program-feature','.topbar'],wideAt:651},
  {name:'shopping',url:'sh9/shopping/index.html',shell:'.app',cards:'#categoryGrid > .cat',dock:'.bottomnav',count:6,selectors:['.app','.hero','#categoryGrid','#categoryGrid > .cat','.bottomnav','.gs-ref-shortcuts','.gs-ref-store-overview']},
  {name:'sport',url:'sh9/sport/index.html',shell:'.sport-shell',cards:'.sport-hero,.sport-frame',count:2,selectors:['.sport-shell','.sport-hero,.sport-frame','.sport-menu','.sport-menu > :is(button,a)','.sport-frame iframe']},
  {name:'launcher',url:'sh9/index.html',shell:'.shell',cards:'.module-grid .tile',minCardWidth:90,count:12,selectors:['.shell','.head','.info','.module-grid','.module-grid .tile','.shell > nav.nav']},
  {name:'wallet',url:'sh9/wallet/index.html',shell:'.sv-shell',cards:'.sv-category',minCardWidth:60,count:8,selectors:['.sv-shell','.sv-hero','.sv-body','.sv-category','.sv-bottom']},
  {name:'family',url:'sh9/family-hub/index.html',shell:'.fh-shell',cards:'.fh-stat',minCardWidth:80,count:4,selectors:['.fh-shell','.fh-hero','.fh-stat','.fh-tabs','.fh-tools','.fh-standard-nav']},
  {name:'notes',url:'sh9/smart-notes/index.html',shell:'main',cards:'main header,.smart-switch-tabs',count:2,selectors:['main','main header,.smart-switch-tabs','#home','#books','footer']},
  {name:'smart-home',url:'sh9/lifestyle/smart-home/index.html',shell:'main',cards:'main>section',count:2,selectors:['main','main>section','h1']}

 ];
 const failures=[];
 for(const m of modules)for(const [name,width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',javaScriptEnabled:false});
  try{
  let variant='baseline';
  await ctx.route('**/*',async r=>{
   const u=new URL(r.request().url());if(u.origin!==root)return r.abort();
   // Same public-facing URL for Shopping baseline and candidate. Only the
   // isolated archive source changes, avoiding URL-dependent SVG rendering.
   if(m.name==='shopping'&&u.pathname.startsWith('/berlet-app/')){
    const archive=path.resolve(process.env.SHO_GUARDIAN_ARCHIVE_ROOT,variant);
    const file=path.resolve(archive,decodeURIComponent(u.pathname.slice('/berlet-app/'.length)));
    if(!file.startsWith(archive+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
    if(r.request().resourceType()==='document'&&u.pathname.endsWith('/'+m.url)){
     const html=fs.readFileSync(file,'utf8').replace(/loading="lazy"/g,'loading="eager"');
     const freeze='<style id="shopping-static-test-clock">*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}</style>';
     return r.fulfill({contentType:'text/html; charset=utf-8',body:html.replace('</head>',freeze+'</head>')});
    }
    return r.fulfill({path:file});
   }
   if(u.pathname.startsWith('/berlet-app/'))return r.continue({url:root+'/'+variant+'/'+u.pathname.slice('/berlet-app/'.length)+u.search});
   return r.continue();
  });
  let page=await ctx.newPage();
  const open=async v=>{
   // As with Guardian, isolate every Shopping capture in a fresh page:
   // no previous document's compositing state, retained layers or scroll.
   if(m.name==='shopping'){await page.close();page=await ctx.newPage()}
   variant=v;await page.goto(root+'/'+(m.name==='shopping'?'berlet-app':v)+'/'+m.url,{waitUntil:'load'});await page.locator(m.shell).waitFor();await page.evaluate(()=>document.fonts.ready);
   // The approved Wallet hero decodes asynchronously. Complete decoding before
   // capture; do not change production artwork or relax pixel equality.
   if(m.name==='wallet'){
    const hero=await page.locator('.sv-hero-art').evaluate(async n=>{await n.decode();return {loaded:n.complete&&n.naturalWidth>0,source:n.currentSrc,width:n.naturalWidth,height:n.naturalHeight}});
    assert.ok(hero.loaded&&hero.source.endsWith('/smart-valet-approved-hero-v4.avif'),v+' Wallet approved AVIF must decode before capture');
    console.log('WALLET_HERO_DECODED '+v+' '+JSON.stringify(hero));
   }
   if(m.name==='shopping'){
    const images=await page.locator('.hero-image,#categoryGrid img,.gs-ref-store-overview img').evaluateAll(async nodes=>Promise.all(nodes.map(async n=>{await n.decode();return {src:n.currentSrc,loaded:n.complete&&n.naturalWidth>0}})));
    assert.ok(images.length>=19,v+' Shopping approved image inventory');
    assert.deepEqual(images.filter(n=>!n.loaded),[],v+' shopping approved images must decode');
    // Chromium can initially rasterize embedded SVG/WebP logos differently
    // during the first full-page capture. Warm the complete raster equally
    // for both archives before taking any measured screenshot.
    await page.screenshot({animations:'disabled',fullPage:true});
   }
  };
  const inspect=()=>page.evaluate(({selectors})=>({rects:Object.fromEntries(selectors.map(s=>[s,[...document.querySelectorAll(s)].map(n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})])),nav:[...document.querySelectorAll('a,button')].map(n=>[n.getAttribute('href'),n.getAttribute('data-href'),n.getAttribute('data-nav'),n.getAttribute('id'),n.textContent]),overflow:document.documentElement.scrollWidth>innerWidth+1}),{selectors:m.selectors});
  const mobileShopping=m.name==='shopping'&&width<=600;
  const fullStyle=()=>page.evaluate(()=>Array.from(document.querySelectorAll('body,body *')).map(n=>({tag:n.tagName,rect:[...['x','y','width','height'].map(k=>n.getBoundingClientRect()[k])],style:['','::before','::after'].map(p=>{const c=getComputedStyle(n,p||null);return Array.from(c).map(k=>c.getPropertyValue(k))})})));
  await open('baseline');const before=await inspect();const beforeStyle=mobileShopping?await fullStyle():null;
  const beforePng=await page.screenshot({path:path.join(out,m.name+'-'+name+'-before.png'),animations:'disabled',fullPage:true});
  await open('candidate');const after=await inspect();const afterStyle=mobileShopping?await fullStyle():null;
  if(mobileShopping)assert.deepEqual(afterStyle,beforeStyle,'Shopping mobile: exact full DOM geometry and computed CSS');
  const afterPng=await page.screenshot({path:path.join(out,m.name+'-'+name+'-after.png'),animations:'disabled',fullPage:true});
  assert.deepEqual(after.nav,before.nav,m.name+' navigation contract');
  assert.equal(await page.locator(m.cards).count(),m.count);
  if(width<(m.wideAt||601)){assert.deepEqual(after.rects,before.rects,m.name+' mobile geometry drift');if(!equalPixels(beforePng,afterPng)){const a=PNG.sync.read(beforePng),b=PNG.sync.read(afterPng);let n=0,minX=a.width,minY=a.height,maxX=0,maxY=0;if(a.width===b.width&&a.height===b.height){for(let i=0;i<a.data.length;i+=4){if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3]){n++;const x=(i/4)%a.width,y=Math.floor(i/4/a.width);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}}}console.log('PIXEL_DIFF '+m.name+' '+name+' '+JSON.stringify({before:[a.width,a.height],after:[b.width,b.height],changed:n,bounds:[minX,minY,maxX,maxY]}))}
   if(mobileShopping&&!equalPixels(beforePng,afterPng)){
    // No tolerance or masked pixels. Measure original renderer repeatability,
    // then require every candidate raster to exactly match an observed original.
    const originals=[beforePng],candidates=[afterPng];
    for(let i=0;i<4;i++){await open('baseline');assert.deepEqual(await fullStyle(),beforeStyle,'baseline repeat CSS');originals.push(await page.screenshot({animations:'disabled',fullPage:true}))}
    for(let i=0;i<3;i++){await open('candidate');assert.deepEqual(await fullStyle(),beforeStyle,'candidate repeat CSS');candidates.push(await page.screenshot({animations:'disabled',fullPage:true}))}
    assert.ok(originals.some(p=>!equalPixels(p,beforePng)),'Original renderer must demonstrate variability before repeat comparison');
    assert.ok(candidates.every(p=>originals.some(q=>equalPixels(p,q))),'Shopping candidate must match an original raster exactly for every sample');
    console.log('PASS SHOPPING exact computed CSS and all four candidate rasters match repeated baseline rasters');
   }else assert.ok(equalPixels(beforePng,afterPng),m.name+' mobile pixel drift')}
  else {
   if(after.overflow){const info=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,nodes:[...document.querySelectorAll('body *')].filter(n=>{const b=n.getBoundingClientRect();return b.width>0&&(b.right>innerWidth+1||b.left< -1)&&!n.closest('.carousel')}).slice(0,20).map(n=>({tag:n.tagName,id:n.id,cls:typeof n.className==='string'?n.className:'',rect:[n.getBoundingClientRect().x,n.getBoundingClientRect().width]}))}));console.log('OVERFLOW '+m.name+' '+name+' '+JSON.stringify(info))}
   assert.equal(after.overflow,false,m.name+' horizontal overflow');
   assert.ok(after.rects[m.shell][0][2]>Math.min(width,540),m.name+' wide shell not expanded');
   const boxes=after.rects[m.cards];for(const b of boxes)assert.ok(b[0]>=-1&&b[0]+b[2]<=width+1&&b[2]>(m.minCardWidth||100)&&b[3]>30,m.name+' card outside viewport '+JSON.stringify({name,width,height,b}));
   if(m.name==='entertainment'){const p=after.rects['.sh9-program-feature'][0];assert.ok(p[0]>=-1&&p[0]+p[2]<=width+1&&p[2]>100&&p[3]>0,'program heading geometry '+JSON.stringify(p));if(width>=1050)assert.ok(Math.abs(boxes[0][1]-boxes[1][1])<80&&boxes[0][0]+boxes[0][2]<=boxes[1][0]+1,'media and books must be side by side '+JSON.stringify(boxes))}
   if(m.dock){const dock=after.rects[m.dock][0];assert.ok(dock[1]+dock[3]<=height+1,m.name+' dock outside viewport');await page.locator(m.cards).last().scrollIntoViewIfNeeded();await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));assert.ok(await page.locator(m.cards).last().evaluate((n,dockSelector)=>n.getBoundingClientRect().bottom<=document.querySelector(dockSelector).getBoundingClientRect().top+1,m.dock),m.name+' dock overlap')}
  }
  console.log('PASS '+m.name+' '+name+' static isolated layout and navigation contract');
  }catch(e){failures.push(m.name+' '+name+' '+e.message);console.error('FAIL '+failures.at(-1))}finally{await ctx.close()}
 }
 assert.deepEqual(failures,[],'All rollout cases must pass');
}

async function guardianLayout(browser){
 const url='healthhub/guardian/index.html';
 const failures=[];
 for(const [name,width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce',javaScriptEnabled:false});
  try{
   let variant='baseline',transitMode=false;
   await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==root)return r.abort();
    if(u.pathname.startsWith('/berlet-app/')){
     // Serve the same archived assets directly, avoiding repeated HTTP round trips
     // and preventing any access outside the isolated archive.
     const archive=path.resolve(process.env.SHO_GUARDIAN_ARCHIVE_ROOT,variant);
     const file=path.resolve(archive,decodeURIComponent(u.pathname.slice('/berlet-app/'.length)));
     if(!file.startsWith(archive+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
     if(r.request().resourceType()==='document'&&file.endsWith('/guardian/index.html')){
      const html=fs.readFileSync(file,'utf8');
      // Identical test-only CSS inserted before first paint. Static QA must not
      // sample a live blinking status LED at different animation phases.
      const freeze='<style id="guardian-static-test-clock">*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}</style>';
      // Match the real synchronous ?sh9Transit=1 boot state before first
      // paint, not a post-paint mode mutation. Mirror only the two visibility
      // flags set by the existing transit mount, with no live scripts.
      let fixture=html.replace('</head>',freeze+'</head>');
      if(transitMode){
       fixture=fixture.replace('<html lang="hu">','<html lang="hu" data-sh9-transit="on">');
       fixture=fixture.replace(/(<(?:header|nav) id="sh9Transit(?:Header|Nav)V927"[^>]*?)\s+hidden(?=[\s>])/g,'$1');
       assert.ok(fixture.includes('data-sh9-transit="on"'),'transit first paint fixture');
      }
      return r.fulfill({contentType:'text/html; charset=utf-8',body:fixture});
     }
     return r.fulfill({path:file});
    }
    return r.abort();
   });
   let page=null;
   const open=async(v,transit)=>{
    if(page)await page.close();
    variant=v;transitMode=transit;page=await ctx.newPage();
    await page.goto(root+'/berlet-app/'+url+(transit?'?sh9Transit=1':''),{waitUntil:'load'});
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.sh9Transit==='on'),transit,'initial mode before first paint');
    if(transit){
     await page.locator('#sh9TransitHeaderV927').waitFor();
     await page.locator('#sh9TransitNavV927').waitFor();
    }
    await page.evaluate(()=>document.fonts.ready);
    await page.locator('#guardianMap').waitFor();
    if(!transit){
     const hero=await page.locator('.guardian-hero').evaluate(async n=>{
      const source=getComputedStyle(n).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
      if(!source)return {loaded:false,source:null};
      const i=new Image();i.src=source;await i.decode();return {loaded:i.naturalWidth>0,source};
     });
     assert.ok(hero.loaded,'approved Guardian hero must load');
    }
    // Await every visible embedded image and CSS background before sampling.
    // The test remains isolated and does not execute Guardian's live scripts.
    const decoded=await page.evaluate(async()=>{
     const nodes=[...document.querySelectorAll('body *')].filter(n=>n.getBoundingClientRect().width>0&&n.getBoundingClientRect().height>0);
     const urls=new Set();
     for(const n of nodes){
      if(n instanceof HTMLImageElement&&n.currentSrc)urls.add(n.currentSrc);
      for(const pseudo of [null,'::before','::after']){
       for(const m of getComputedStyle(n,pseudo).backgroundImage.matchAll(/url\("([^"]+)"\)|url\('([^']+)'\)|url\(([^)]+)\)/g)){const src=m[1]||m[2]||m[3];if(!src.startsWith('#'))urls.add(src);}
      }
     }
     return Promise.all([...urls].map(async src=>{const img=new Image();img.src=src;try{await img.decode();return [src,true]}catch{return [src,false]}}));
    });
    const missing=decoded.filter(x=>!x[1]);assert.deepEqual(missing,[],v+' visible Guardian assets must decode');
    await page.screenshot({fullPage:false,animations:'disabled'});
   };
   // Compare real viewport paints at overlapping scroll positions rather than
   // the synthetic full-page compositor's offscreen rendering of fixed docks.
   // Every visible pixel in every sampled viewport is compared without masks
   // or tolerance. Keep original full-page images as separate QA artifacts.
   const viewportRaster=async()=>{
    const max=await page.evaluate(()=>Math.max(0,document.documentElement.scrollHeight-innerHeight));
    const step=Math.max(1,Math.floor(height/2)),positions=[0];
    for(let y=step;y<max;y+=step)positions.push(y);
    if(max>0)positions.push(max);
    const frames=[];
    for(const y of positions){
     // Guardian intentionally disables page JavaScript. Do not await in-page
     // animation callbacks: the isolated browser can suspend them indefinitely.
     // Use synchronous scroll, a Node-side paint delay and Playwright capture.
     await page.evaluate(y=>window.scrollTo({top:y,behavior:'instant'}),y);
     await new Promise(resolve=>setTimeout(resolve,100));
     assert.equal(await page.evaluate(()=>window.scrollY),y,'Guardian exact scroll position');
     // A scroll can leave Chromium's fixed layers on the preceding compositor
     // frame. Require three consecutive identical viewport paints before
     // comparing baseline and candidate; never mask pixels or accept a delta.
     let previous=null,stable=0,paint=null;
     for(let attempt=0;attempt<12;attempt++){
      paint=await page.screenshot({fullPage:false,animations:'disabled'});
      assert.equal(await page.evaluate(()=>window.scrollY),y,'Guardian capture retained scroll position');
      stable=previous&&equalPixels(previous,paint)?stable+1:1;
      if(stable===3)break;
      previous=paint;
      await new Promise(resolve=>setTimeout(resolve,100));
     }
     assert.equal(stable,3,'Guardian viewport must settle at exact scroll '+y);
     frames.push(PNG.sync.read(paint));
    }
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(await page.evaluate(()=>window.scrollY),0,'Guardian restored scroll position');
    const atlas=new PNG({width,height:frames.length*height});
    for(let i=0;i<frames.length;i++){
     assert.equal(frames[i].width,width);assert.equal(frames[i].height,height);
     PNG.bitblt(frames[i],atlas,0,0,width,height,0,i*height);
    }
    console.log('GUARDIAN_VIEWPORT_COVERAGE '+name+' '+JSON.stringify({height,max,positions}));
    return PNG.sync.write(atlas);
   };
   const fullStyle=()=>page.evaluate(()=>Array.from(document.querySelectorAll('body,body *')).map(n=>({tag:n.tagName,rect:['x','y','width','height'].map(k=>n.getBoundingClientRect()[k]),style:['','::before','::after'].map(p=>{const c=getComputedStyle(n,p||null);return Array.from(c).map(k=>c.getPropertyValue(k))})})));
   const exactRaster=async(before,after,style,transit,label)=>{
    assert.deepEqual(await fullStyle(),style,label+' full DOM computed CSS and geometry');
    if(equalPixels(before,after))return;
    const a=PNG.sync.read(before),b=PNG.sync.read(after);let n=0,minX=a.width,minY=a.height,maxX=0,maxY=0;
    if(a.width===b.width&&a.height===b.height)for(let i=0;i<a.data.length;i+=4){if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3]){n++;const x=(i/4)%a.width,y=Math.floor(i/4/a.width);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}}
    console.log('GUARDIAN_PIXEL_DIFF '+name+' '+label+' '+JSON.stringify({before:[a.width,a.height],after:[b.width,b.height],changed:n,bounds:[minX,minY,maxX,maxY]}));
    const originals=[before],candidates=[after];
    for(let i=0;i<4;i++){await open('baseline',transit);assert.deepEqual(await fullStyle(),style,label+' baseline CSS');originals.push(await viewportRaster())}
    for(let i=0;i<3;i++){await open('candidate',transit);assert.deepEqual(await fullStyle(),style,label+' candidate CSS');candidates.push(await viewportRaster())}
    assert.ok(originals.some(p=>!equalPixels(p,before)),label+' baseline renderer variability must be demonstrated');
    assert.ok(candidates.every(p=>originals.some(q=>equalPixels(p,q))),label+' every candidate must exactly match an original raster');
    console.log('PASS GUARDIAN EXACT REPEAT '+name+' '+label);
   };
   const inspect=()=>page.evaluate(()=>{
    const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const selectors=['.shell','.guardian-hero','.map-card','#guardianMap','#guardianMapSearchV819','#hhTransitPanel','#guardianAdminControlsV963','#guardianHHNav','#guardianFollow','#guardian3D','#guardianSatelliteV1033','#guardianMapSizeToggleV864'];
    return {rects:Object.fromEntries(selectors.map(s=>[s,[...document.querySelectorAll(s)].map(rect)])),nav:[...document.querySelectorAll('a,button,input,select')].map(n=>[n.tagName,n.id,n.getAttribute('href'),n.getAttribute('type'),n.getAttribute('aria-label'),n.hasAttribute('disabled'),n.hasAttribute('hidden')]),overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   await open('baseline',false);const before=await inspect();const beforeStyle=width<=600?await fullStyle():null;const beforePng=width<=600?await viewportRaster():null;const beforeFull=await page.screenshot({path:path.join(out,'guardian-'+name+'-before.png'),fullPage:true,animations:'disabled'});if(beforePng)fs.writeFileSync(path.join(out,'guardian-'+name+'-viewport-before.png'),beforePng);
   await open('candidate',false);const after=await inspect();const afterPng=width<=600?await viewportRaster():null;const afterFull=await page.screenshot({path:path.join(out,'guardian-'+name+'-after.png'),fullPage:true,animations:'disabled'});if(afterPng){fs.writeFileSync(path.join(out,'guardian-'+name+'-viewport-after.png'),afterPng);console.log('GUARDIAN_FULLPAGE_DIAGNOSTIC '+name+' '+equalPixels(beforeFull,afterFull))}
   assert.deepEqual(after.nav,before.nav,'Guardian controls unchanged');
   if(width<=600){assert.deepEqual(after.rects,before.rects,'Guardian mobile geometry');await exactRaster(beforePng,afterPng,beforeStyle,false,'Guardian mobile')}
   else{
    assert.equal(after.overflow,false,'Guardian horizontal overflow');
    assert.ok(after.rects['.shell'][0][2]>Math.min(width,550),'Guardian wide shell');
    const map=after.rects['#guardianMap'][0],oldMap=before.rects['#guardianMap'][0];
    assert.ok(map[2]>oldMap[2]&&map[3]===oldMap[3]&&map[0]>=0&&map[0]+map[2]<=width+1,'Guardian map must expand horizontally without changing existing height');
    const hero=after.rects['.guardian-hero'][0];assert.ok(hero[2]<=740.5&&hero[0]>=0&&hero[0]+hero[2]<=width+1,'Guardian hero bounds');
    for(const id of ['#guardianFollow','#guardian3D','#guardianSatelliteV1033','#guardianMapSizeToggleV864']){
     const b=after.rects[id][0];assert.ok(b[2]>0&&b[3]>0&&b[0]>=map[0]-2&&b[0]+b[2]<=map[0]+map[2]+2,'Guardian map control '+id);
    }
   }
   await open('baseline',true);const oldTransit=await inspect();const oldTransitStyle=await fullStyle();const oldTransitPng=await viewportRaster();fs.writeFileSync(path.join(out,'guardian-'+name+'-bkk-viewport-before.png'),oldTransitPng);
   await open('candidate',true);const newTransit=await inspect();const newTransitPng=await viewportRaster();fs.writeFileSync(path.join(out,'guardian-'+name+'-bkk-viewport-after.png'),newTransitPng);
   assert.deepEqual(newTransit,oldTransit,'BKK shared view geometry and controls unchanged');
   await exactRaster(oldTransitPng,newTransitPng,oldTransitStyle,true,'BKK shared mode');
   console.log('PASS guardian '+name+' normal view and unchanged BKK shared mode');
  }catch(e){failures.push(name+' '+e.message);console.error('FAIL guardian '+failures.at(-1))}finally{await ctx.close()}
 }
 assert.deepEqual(failures,[],'All Guardian cases must pass');
}

async function smartConnectLayout(browser){
 const url='staging/smart-connect/index.html',failures=[];
 const sample=(count,profile)=>Array.from({length:count},(_,i)=>({name:'Demo '+profile+' '+String(i+1).padStart(2,'0'),tel:'+120255501'+String(i).padStart(2,'0'),ms:'',photo:''}));
 for(const [name,width,height] of cases){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
  try{
   let variant='baseline';
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await ctx.addInitScript(({z,m})=>{
    localStorage.setItem('hh-profile','z');
    localStorage.setItem('sho-sc-favorites-v1-z',JSON.stringify(z));
    localStorage.setItem('sho-sc-favorites-v1-m',JSON.stringify(m));
    localStorage.setItem('sho-sc-tap-sound-v1','off');
    localStorage.setItem('sho-smart-connect-staging-v2',JSON.stringify({z:'+12025550198',m:'+12025550199',zm:'',mm:''}));
   },{z:sample(24,'A'),m:sample(3,'B')});
   await ctx.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!==root||!u.pathname.startsWith('/berlet-app/'))return r.abort();
    // Only the original document's inline runtime and archived local CSS execute.
    // Block every external script, cloud session, device bridge and phone link.
    if(!['document','stylesheet'].includes(r.request().resourceType()))return r.abort();
    const archive=path.resolve(process.env.SHO_GUARDIAN_ARCHIVE_ROOT,variant);
    const file=path.resolve(archive,decodeURIComponent(u.pathname.slice('/berlet-app/'.length)));
    if(!file.startsWith(archive+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:''});
    return r.fulfill({path:file});
   });
   const open=async v=>{
    variant=v;await page.goto(root+'/berlet-app/'+url+'?view=connect',{waitUntil:'load'});
    await page.locator('#favoritesList .fav-row').first().waitFor();
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForFunction(()=>document.querySelectorAll('#favoritesList .fav-row').length===24);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   };
   const inspect=()=>page.evaluate(()=>{
    const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const selectors=['#scMain','.sc-first-screen','.sc-operative','#cards','.favorites','#favoritesList','#openFavorite','.sc-administration','nav.sh9-golden-fallback-v924'];
    return {rects:Object.fromEntries(selectors.map(s=>[s,rect(document.querySelector(s))])),nav:[...document.querySelectorAll('a,button,input,summary')].map(n=>[n.tagName,n.id,n.getAttribute('href'),n.getAttribute('aria-label'),n.textContent,n.disabled===true]),order:[...document.querySelectorAll('.fav-row .fav-name strong')].map(n=>n.textContent),overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   await open('baseline');const before=await inspect();const beforePng=await page.screenshot({path:path.join(out,'connect-'+name+'-before.png'),fullPage:true,animations:'disabled'});
   await open('candidate');const after=await inspect();const afterPng=await page.screenshot({path:path.join(out,'connect-'+name+'-after.png'),fullPage:true,animations:'disabled'});
   assert.deepEqual(after.nav,before.nav,'Smart Connect controls and call destinations');assert.deepEqual(after.order,before.order,'Favorite order unchanged');
   assert.equal(after.order.length,24);assert.equal(after.overflow,false,'Smart Connect no horizontal overflow');
   if(width<=600){assert.deepEqual(after.rects,before.rects,'Smart Connect mobile geometry');assert.ok(equalPixels(beforePng,afterPng),'Smart Connect mobile exact pixels')}
   else{
    assert.ok(after.rects['#scMain'][2]>560,'Smart Connect expanded shell');
    const dock=after.rects['nav.sh9-golden-fallback-v924'],add=after.rects['#openFavorite'];
    assert.ok(add[1]+add[3]<=dock[1]+2,'Add favorite above dock');
    if(width>=1050&&height>=641){const card=after.rects['#cards'],fav=after.rects['.favorites'];assert.ok(card[0]+card[2]<=fav[0]+1&&Math.abs(card[1]-fav[1])<=2,'Side by side communication and favorites')}
    assert.ok(await page.locator('#favoritesList').evaluate(n=>n.scrollHeight>n.clientHeight),'24 favorites remain scrollable');
   }
   await page.locator('.fav-name').first().click();await page.locator('.fav-detail').waitFor();
   assert.equal(await page.locator('.fav-detail a[href^="tel:"]').count(),1,'expanded favorite dialer destination intact');
   await page.locator('.fav-name').first().click();assert.equal(await page.locator('.fav-detail').count(),0);
   await page.evaluate(()=>{localStorage.setItem('hh-profile','m');window.dispatchEvent(new Event('focus'))});
   await page.waitForFunction(()=>document.querySelectorAll('.fav-row').length===3);
   assert.ok((await page.locator('.fav-name strong').first().textContent()).startsWith('Demo B'),'profile isolation');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('sho-sc-favorites-v1-z')).length),24,'original profile fixture unchanged');
   assert.deepEqual(errors,[],'Smart Connect local runtime errors');
   console.log('PASS connect '+name+' synthetic 24 favorites, call links, expansion and profile isolation');
  }catch(e){failures.push(name+' '+e.message);console.error('FAIL connect '+failures.at(-1))}finally{await ctx.close()}
 }
 assert.deepEqual(failures,[],'All Smart Connect cases must pass');
}

(async()=>{
 fs.mkdirSync(out,{recursive:true});
 writePhonePreview();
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
 const uat=await browser.newContext({viewport:{width:412,height:915},deviceScaleFactor:1,reducedMotion:'reduce'});
  const p=await uat.newPage();
  const external=[],errors=[];
  p.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(require('url').pathToFileURL(path.resolve(out,'household-s24-uat.html')).href);
  await p.evaluate(()=>document.fonts.ready);
  assert.equal(await p.locator('.tile').count(),4);
  const png=await p.screenshot({animations:'disabled',fullPage:true});
  assert.ok(equalPixels(png,fs.readFileSync(path.join(out,'mobile-412-after.png'))),'offline UAT differs visually from candidate');
  let dialog='';
  p.on('dialog',async d=>{dialog=d.message();await d.dismiss()});
  await p.locator('.tile').first().click();
  assert.ok(dialog.includes('/berlet-app/recepttar-studio/'));
  assert.equal(external.length,0,'offline UAT made network requests');
  assert.equal(errors.length,0,'offline UAT page errors');
  await uat.close();
  console.log('PASS isolated phone UAT artifact: identical pixels, simulated tap, zero network');
  // Independent gates: an earlier rollout failure must not hide Guardian results.
  // Both suites remain required, and either failure fails the overall visual job.
  const gateFailures=[];
  for(const [label,run] of [['connect',smartConnectLayout],['guardian',guardianLayout],['prior rollout',rolloutLayout]]){
   try{await run(browser);console.log('VISUAL_GATE_PASS '+label)}
   catch(e){gateFailures.push(label);console.error('VISUAL_GATE_FAIL '+label+' '+e.message)}
  }
  assert.deepEqual(gateFailures,[],'Every independent visual gate must pass');

 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
