'use strict';
/* Full checked-out application browser QA, isolated origin and no live personal data.
 * No production access, writes, credentials, service workers or external network.
 * Reports geometry only, not text, profile names, records or screenshots. */
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../..');
const origin='https://quiet-luxury-qa.invalid', prefix='/berlet-app/';
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.avif':'image/avif','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
const groups={"static":[["travel","sh9/smart-travel/index.html"],["shopping","sh9/shopping/index.html"],["household","sh9/lifestyle/index.html"],["wallet","sh9/wallet/index.html"]],"complex":[["entertainment","sh9/entertainment/index.html"],["nutrition","healthhub/nutrition/index.html"],["activity","healthhub/activity-one/index.html"],["sleep","healthhub/sleep-one/index.html"]],"other":[["notes","sh9/smart-notes/index.html"],["sport","sh9/sport/index.html"],["health","healthhub/index.html"]],"submodules":[["my-trips","sh9/smart-travel/my-trips/index.html"],["book-studio","sh9/entertainment/book-studio/index.html"],["culture","sh9/entertainment/kultura/index.html"],["events","sh9/entertainment/rendezvenyek/index.html"]],"financeFamily":[["financial-center","sh9/lifestyle/financial-center/index.html"],["home-expenses","sh9/lifestyle/lakas-fizetnivalok/index.html"],["capital","sh9/lifestyle/lena-capital/index.html"],["family-tasks","sh9/family-hub/index.html"]],"transport":[["public-transport","sh9/smart-travel/public-transport/index.html"],["smart-trip","sh9/smart-travel/public-transport/smart-trip/index.html"],["bkk","sh9/smart-travel/public-transport/bkk/index.html"],["bkk-grand","sh9/smart-travel/public-transport/bkk/grand-concept/index.html"],["taxi","sh9/smart-travel/taxi/index.html"]],"services":[["media-center","sh9/entertainment/media-center/index.html"],["smart-home","sh9/lifestyle/smart-home/index.html"],["intelligence-center","sh9/lena-intelligence-center/index.html"],["notifications","sh9/notification-center/index.html"]],"finalModules":[["smart-match","healthhub/guardian/smart-260-connect/index.html"],["digital-health","healthhub/digital-health/index.html"],["smart-connect","staging/smart-connect/index.html"]]};
const routes=groups[process.env.QL_GROUP];if(!routes)throw Error('Unknown QA group');
const sizes=[[412,915],[768,1024],[1280,800]];
const report={schema:2,scope:'actual repository HTML/CSS/JS; offline read-only; no auth or live data',cases:[]};
async function run(browser,id,file,width,height,profile,theme){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'hu-HU',timezoneId:'Europe/Budapest',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
 let blocked=0,errors=0;
 try{
  await ctx.addInitScript(p=>{try{localStorage.setItem('hh-profile',p)}catch(_){}},profile);
  await ctx.routeWebSocket('**/*',ws=>ws.close());
  await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   const reject=()=>{blocked++;return r.abort()};
   if(u.origin!==origin||req.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','script','stylesheet','image','font','manifest'].includes(req.resourceType()))return reject();
   let relative;try{relative=decodeURIComponent(u.pathname.slice(prefix.length))}catch(_){return reject()}
   if(!/^(healthhub|sh9|staging\/smart-connect)\//.test(relative)||relative.split('/').some(s=>s==='..'||s==='.'||s.includes('\\')))return reject();
   if(req.resourceType()==='document'&&relative!==file)return reject();
   const contentType=mime[path.extname(relative).toLowerCase()];
   if(!contentType)return reject();
   try{const actual=await fs.realpath(path.resolve(root,relative));if(!actual.startsWith(root+path.sep))return reject();return r.fulfill({status:200,contentType,body:await fs.readFile(actual)})}catch(_){return reject()}
  });
  const page=await ctx.newPage();page.on('pageerror',()=>errors++);
  await page.goto(origin+prefix+file+'?shoTheme='+theme,{waitUntil:'domcontentloaded',timeout:30000});
  if(id==='health'){
   await page.waitForSelector('#home.on .hhpg-tile[data-key="health"]',{state:'visible',timeout:20000});
   await page.locator('#home.on .hhpg-tile[data-key="health"]').click({timeout:5000});
   await page.waitForSelector('#health.on',{state:'visible',timeout:10000});
  }
  if(theme==='quietLuxury'&&!['submodules','financeFamily','transport','services','finalModules'].includes(process.env.QL_GROUP))await page.waitForFunction(()=>!!document.querySelector('[data-ql-canonical-dock="on"]'),null,{timeout:5000}).catch(()=>{});
  if(theme==='quietLuxury')await page.waitForFunction(id=>{const s=document.documentElement.dataset;if(['my-trips','book-studio','culture','events','financial-center','home-expenses','capital','family-tasks','public-transport','smart-trip','bkk','bkk-grand','taxi','media-center','smart-home','intelligence-center','notifications','smart-match','digital-health','smart-connect'].includes(id))return s.qlSubmodule===id&&s.qlSubmoduleArt===(id==='taxi'?'frame':'on');if(['travel','shopping','household','wallet'].includes(id))return s.qlModuleArt===id;if(id==='sport')return ['m','z'].includes(s.qlSportArt);if(id==='health')return ['m','z'].includes(s.qlHealthHero);if(['nutrition','entertainment','activity','sleep','notes'].includes(id))return s.qlComplex===id&&['m','z'].includes(s.qlComplexArt);return false},id,{timeout:5000}).catch(()=>{});
  if(theme==='quietLuxury'&&["home-expenses","smart-match","digital-health","media-center","smart-home","intelligence-center","book-studio","financial-center","capital","culture","events","my-trips","public-transport","smart-trip","bkk","bkk-grand","taxi","family-tasks","notifications","smart-connect"].includes(id))await page.waitForFunction(()=>!!document.querySelector('nav[data-ql-canonical-dock="on"]'),null,{timeout:5000}).catch(()=>{});
  await page.waitForTimeout(500);
  let expectedHousingPhoto=null;
  if(id==='home-expenses'){const source=await fs.readFile(path.join(root,'sh9/lifestyle/assets/embedded-golden.css'),'utf8');const match=source.match(/\.pixel-hero\s*\{[^}]*background-image\s*:\s*url\("([^"]+)"\)/);if(!match)throw Error('original embedded hero missing');expectedHousingPhoto=match[1];}
  const a=await page.evaluate(({id,profile,theme,expectedHousingPhoto})=>{
   const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],r=n=>{if(!n)return null;const t=n.getBoundingClientRect();return {x:t.x,y:t.y,w:t.width,h:t.height,right:t.right,bottom:t.bottom}},visible=n=>!!n&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden'&&n.getBoundingClientRect().height>0;
   const root=document.documentElement,ql=theme==='quietLuxury',checks={},blocked=[];
   checks.theme=(root.dataset.shoQuietLuxury==='on')===ql;
   checks.noHorizontalOverflow=root.scrollWidth<=innerWidth+2;
   const sub=['my-trips','book-studio','culture','events','financial-center','home-expenses','capital','family-tasks','public-transport','smart-trip','bkk','bkk-grand','taxi','media-center','smart-home','intelligence-center','notifications','smart-match','digital-health','smart-connect'].includes(id);
   if(sub){
    const selector={'my-trips':'.mt-hero','book-studio':'.bshelf-appbar',culture:'.hero',events:'.hero','financial-center':'main>.head','home-expenses':'.pixel-hero',capital:'.hero.glass','family-tasks':'.fh-hero','public-transport':'.transport-visual','smart-trip':'.st22-header',bkk:'.bkk-first-fold>figure.hero','bkk-grand':'section.hero',taxi:'.reference','media-center':'.media-intro-v6','smart-home':'main>header','intelligence-center':'main>.head',notifications:'.nc-hero','smart-match':'.hero.glass','digital-health':'.hero-art','smart-connect':'.sc-first-screen>header'}[id],hero=q(selector),img=q('.ql-submodule-art');
    const nativeOwner=id==='my-trips'?root.dataset.mtProfile:id==='family-tasks'?root.dataset.fhProfile:id==='smart-trip'?root.dataset.st22Profile:id==='digital-health'?root.dataset.hhDigitalDockProfile:id==='smart-connect'?q('#scMain')?.dataset.profile:null,expected=['m','z'].includes(nativeOwner)?nativeOwner:profile;
    checks.nativeHero=visible(hero);
    if(ql&&id==='taxi'){
     checks.frameOnly=!img&&root.dataset.qlSubmoduleArt==='frame'&&root.dataset.qlSubmoduleOwner===expected&&!!hero&&getComputedStyle(hero).outlineStyle==='solid';
    }else if(ql){
     if(!img)blocked.push('submodule artwork not mounted');
     else{
      checks.imageDecoded=img.complete&&img.naturalWidth===1920&&img.naturalHeight===1080;
      checks.imageProfile=root.dataset.qlSubmodule===id&&root.dataset.qlSubmoduleOwner===expected&&img.src.endsWith('-'+expected+'.svg');
      checks.decorativeOnly=img.getAttribute('aria-hidden')==='true'&&getComputedStyle(img).pointerEvents==='none';
      checks.artVisible=visible(img);
      checks.imageContained=!!hero&&r(img).x>=r(hero).x-2&&r(img).right<=r(hero).right+2&&r(img).bottom<=r(hero).bottom+2;
     }
    }else checks.originalNoArtwork=!img&&!root.dataset.qlSubmodule;
    if(id==='my-trips'){
     checks.originalImage=!!q('.mt-hero>img:not(.ql-submodule-art)');
     checks.nativeControls=!!q('#mtProfile')&&visible(q('#mtReload'))&&(visible(q('#mtProfile'))||visible(q('#sh9LauncherProfileV1')));
    }else if(id==='book-studio'){
     checks.nativeControls=['#bshelfSearchToggle','#bshelfSortToggle','#bshelfSettingsToggle'].every(s=>visible(q(s)))&&!!q('#uploadFile')&&visible(q('#bshelfFront'));
    }else if(id==='financial-center'){
     checks.nativeControls=visible(q('main>.head h1'))&&visible(q('#refresh'))&&visible(q('#housingTile'))&&visible(q('#familyBudgetTile'))&&!!q('#assistantFold #total');
    }else if(id==='home-expenses'){
     checks.nativeControls=visible(q('#dashboardPaymentTile'))&&!!q('#heroTotal')&&!!q('.pixel-hero-copy h2');
     checks.originalPhoto=!!hero&&!!expectedHousingPhoto&&getComputedStyle(hero).backgroundImage==='url("'+expectedHousingPhoto+'")';
    }else if(id==='capital'){
     checks.nativeControls=visible(q('.hero #nav'))&&visible(q('.hero #status'))&&!!q('#dd')&&!!q('#bar')&&!!q('#p1')&&!!q('#p2');
    }else if(id==='family-tasks'){
     checks.nativeControls=!!q('#fhProfileSwitch')&&(visible(q('#fhProfileSwitch'))||visible(q('#sh9LauncherProfileV1')))&&visible(q('.fh-tabs'))&&!!q('#fhAdd');
     checks.originalPhoto=!!hero&&getComputedStyle(hero).backgroundImage.includes('family-tasks-hero-approved-v881.webp');
    }else if(id==='public-transport'){checks.originalImage=!!q('#transportPoster[src]');checks.nativeControls=all('.transport-options .transport-choice').length===4&&visible(q('#smartTripOpen'));}
    else if(id==='smart-trip'){checks.originalImage=!!q('.st22-hero-img[src]');checks.nativeControls=visible(q('#st22From'))&&visible(q('#st22To'))&&visible(q('#st22Swap'));}
    else if(id==='bkk'){checks.originalImage=!!q('.bkk-first-fold>figure.hero>img:not(.ql-submodule-art)');checks.nativeControls=all('.quick>a').length===4;}
    else if(id==='bkk-grand'){checks.originalImage=!!q('section.hero>.hero-img');checks.nativeControls=visible(q('#from'))&&visible(q('#to'))&&visible(q('#swap'));}
    else if(id==='taxi'){checks.originalImage=!!q('.reference>img[src]');checks.nativeControls=all('.reference .hit[data-action]').length===6&&!!q('#taxiCurrentMapCanvas');}
    else if(id==='media-center'){checks.nativeControls=visible(q('#media-title'))&&visible(q('#mediaFullScreen'))&&all('.media-tiles-glass .grid>a.tile').length===6;checks.originalMediaLinks=all('.media-tiles-glass .grid>a.tile').every(n=>!!n.getAttribute('href'));}
    else if(id==='smart-home'){checks.nativeControls=visible(q('#open'))&&all('main section a.action').length>=4;checks.originalHomeLinks=all('main a[href]').some(n=>n.getAttribute('href')==='https://home.google.com/')&&all('main a[href]').some(n=>n.getAttribute('href').endsWith('/main/sh9/lifestyle/smart-home/sho-smart-home.user.js'));}
    else if(id==='intelligence-center'){checks.nativeControls=visible(q('#ready'))&&visible(q('#refresh'))&&['#speed','#reasoning','#memory','#health','#latency','#congestion'].every(s=>!!q(s));}
    else if(id==='notifications'){checks.nativeControls=visible(q('#ncHeroUnread'))&&visible(q('#ncCount'))&&all('.nc-tabs [data-nc-tab]').length===3&&!!q('#ncMarkAllRead')&&!!q('#ncConfirmDelete');checks.nativeBellRetained=!!q('.nc-hero-visual svg');}
    else if(id==='smart-match'){checks.nativeControls=['#heroTime','#heroDetail','#countdown','#ring','#routeFlow'].every(s=>!!q(s))&&visible(q('#heroTime'))&&visible(q('#countdown'));checks.nativeDelayRetained=!!q('#hhSmartDelayHeroV1')&&!!q('#templates')&&!!q('#editor');}
    else if(id==='digital-health'){checks.originalImage=!!q('#heroPicture[src]');checks.nativeControls=visible(q('#dwClockTime'))&&all('.periods [data-period]').length===3&&['#usage','#evening','#coverage','#timeline','#apps'].every(s=>!!q(s));}
    else if(id==='smart-connect'){checks.nativeControls=visible(q('#scMain h1'))&&visible(q('#openFavorite'))&&!!q('#cards')&&!!q('#favoritesList')&&!!q('#vcfFile')&&!!q('#favCloudSave');checks.nativeGreenLogo=!!q('.sc-first-screen>header .logo');}
    else{checks.nativeControls=visible(q('.hero h1'))&&visible(q('#faveOnly'))&&all('#catalog .card .open').length>0;}
    const canonicalIds=["home-expenses","smart-match","digital-health","media-center","smart-home","intelligence-center","book-studio","financial-center","capital","culture","events","my-trips","public-transport","smart-trip","bkk","bkk-grand","taxi","family-tasks","notifications","smart-connect"];
    const dock=q('nav[data-ql-canonical-dock="on"]');
    if(canonicalIds.includes(id)){
     if(ql){
      if(!dock)blocked.push('canonical submodule dock did not mount');
      else{
       const slots=[...dock.children].filter(n=>n.matches('a,button')&&n.dataset.qlDockRole!=='back');
       checks.canonicalFive=slots.map(n=>n.dataset.qlDockRole).join(',')==='home,ask,sc,notifications,admin'&&slots.every(visible);
       checks.singleCanonicalDock=all('nav[data-ql-canonical-dock="on"]').length===1;
       const standalone=['book-studio','financial-center','capital','media-center','smart-home','intelligence-center','home-expenses','smart-match'].includes(id);
       checks.nativeBackRetained=standalone?visible(q(({'book-studio':'.bshelf-back','financial-center':'main>.head a','capital':'main>.top a','media-center':'.top a.back','smart-home':'main>header a','intelligence-center':'main>.head a','home-expenses':'.sho-back','smart-match':'main nav.top a'})[id])):visible(dock.querySelector('[data-ql-dock-role="back"]'));
       if(standalone){
        checks.singleStandaloneDock=all('nav[data-ql-standalone-dock="on"]').length===1;
        checks.standaloneDestinations=slots.map(n=>n.getAttribute('href')).join('|')==='/berlet-app/sh9/|/berlet-app/healthhub/index.html?sh9nav=admin&sh9cfg=asklena|/berlet-app/staging/smart-connect/?view=connect|/berlet-app/sh9/notification-center/|/berlet-app/healthhub/index.html?sh9nav=admin';
       }
       checks.canonicalGlass=getComputedStyle(dock).backdropFilter.includes('blur(');
       checks.canonicalGeometry=r(dock).x>=-2&&r(dock).right<=innerWidth+2&&r(dock).bottom<=innerHeight+2;
       checks.canonicalSlotsContained=slots.every(n=>r(n).x>=r(dock).x-2&&r(n).right<=r(dock).right+2);
       checks.canonicalGreenSC=getComputedStyle(dock.querySelector('[data-ql-dock-role="sc"]')).color==='rgb(102, 233, 164)';
       if(id==='digital-health'){
        const sc=dock.querySelector('[data-ql-dock-role="sc"]'),svg=sc?.querySelector('svg'),label=sc?.querySelector('span');
        checks.digitalSCIconGreen=!!svg&&getComputedStyle(svg).stroke==='rgb(102, 233, 164)';
        checks.digitalSCLabelGreen=!!label&&getComputedStyle(label).color==='rgb(102, 233, 164)';
       }
       checks.canonicalProfile=dock.dataset.qlDockOwner===(id==='digital-health'?expected:id==='smart-match'&&['m','z'].includes(document.body.dataset.smartMatchProfile)?document.body.dataset.smartMatchProfile:profile);
       if(id==='home-expenses'){
        const native=q('.phone>nav[data-batch-role="dock"]'),tabs=[q('#housingNav'),q('#familyBudgetNav')];
        checks.nativeHousingTabs=!!native&&tabs.every(n=>n&&n.querySelectorAll('button').length===4)&&tabs.filter(visible).length===1;
        checks.housingRailNoOverlap=visible(native)&&r(native).bottom<=r(dock).y+2;
       }
      }
     }else {
      checks.originalNoCanonicalDock=!dock;
      if(['book-studio','financial-center','capital','media-center','smart-home','intelligence-center','home-expenses','smart-match'].includes(id))checks.originalNoStandaloneDock=!q('nav[data-ql-standalone-dock]')&&!document.body.hasAttribute('data-ql-extra-dock');
     }
    }
    return {checks,blocked,geometry:{hero:r(hero),art:r(img),dock:r(dock)},limitations:['Offline; native handlers and live actions not exercised']};
   }
   const dock=q('[data-ql-canonical-dock="on"]');
   if(ql){if(!visible(dock))blocked.push('canonical dock not mounted');else{
    const children=[...dock.children].filter(x=>visible(x)&&x.dataset.qlDockRole!=='back');
    checks.fiveDockSlots=children.length===5;
    checks.dockRoles=children.map(x=>x.dataset.qlDockRole).join(',')==='home,ask,sc,notifications,admin';
    checks.dockInViewport=r(dock).x>=-2&&r(dock).right<=innerWidth+2&&r(dock).bottom<=innerHeight+2;
    checks.dockGlass=getComputedStyle(dock).backdropFilter.includes('blur(');
    checks.dockProfile=dock.dataset.qlDockOwner===(id==='notes'?root.dataset.notesProfile:profile);
   }}else checks.originalNoCanonicalDock=!dock;
   let geometry={dock:r(dock)};
   const data=root.dataset;
   const modules=['travel','shopping','household','wallet'];
   const artSelector=modules.includes(id)?'.ql-module-art':id==='sport'?'.ql-sport-art':id==='health'?'.ql-health-hero-art':id==='nutrition'?'.ql-complex-art':id==='notes'?'.ql-complex-header-art':['entertainment','activity','sleep'].includes(id)?'.ql-complex-hero-band':null;
   if(ql){
    if(artSelector){
     const layer=q(artSelector),img=layer?.matches('img')?layer:layer?.querySelector('img');
     if(!layer||!img)blocked.push('candidate art did not mount');
     else{
      checks.imageDecoded=img.complete&&img.naturalWidth>0&&img.naturalHeight>0;
      checks.imageProfile=modules.includes(id)?data.qlModuleOwner===profile:id==='sport'?data.qlSportArt===profile:id==='health'?data.qlHealthHero===profile:data.qlComplexArt===(id==='notes'?data.notesProfile:profile);
      checks.decorativeOnly=layer.getAttribute('aria-hidden')==='true'&&getComputedStyle(layer).pointerEvents==='none';
      // Health is a nested panel, so an inactive native panel is not claimed as visual acceptance.
      if(id!=='health')checks.artVisible=visible(layer);
      else checks.healthLandingVisible=visible(q('#health.on'))&&visible(layer);
      geometry.art=r(layer);
      if(['entertainment','activity','sleep'].includes(id)){
       const nativeSelector={entertainment:'.hero',activity:'#hhActivityPage191 .a191Hero',sleep:'#hhSleepPage .hhSleepDoctorHero'}[id],native=q(nativeSelector);
       checks.nativeHeroPreserved=visible(native)&&native.previousElementSibling===layer;
       checks.bandNoNativeOverlap=!!native&&r(layer).bottom<=r(native).y+2;
       if(!checks.bandNoNativeOverlap&&native){const parent=native.parentElement;geometry.gridDiagnostic={parentDisplay:getComputedStyle(parent).display,parent:r(parent),band:r(layer),native:r(native),bandRow:getComputedStyle(layer).gridRow,nativeRow:getComputedStyle(native).gridRow,bandColumn:getComputedStyle(layer).gridColumn,nativeColumn:getComputedStyle(native).gridColumn,batch:root.dataset.shoBatch||null,batchOff:root.dataset.shoBatchOff||null}}
       checks.bandHeight=r(layer).h>=54&&r(layer).h<=90;
       if(id==='entertainment'){
        checks.nativeCategories=all('.hero .categories .cat').length===4;
        if(innerWidth<=650)checks.nativePixelArtwork=getComputedStyle(native).backgroundImage.includes('sho-approved-mobile-hero-v3.webp')&&['.pixel-mobile-home','.pixel-mobile-heart','.pixel-mobile-bell','.pixel-mobile-favlist'].every(s=>visible(q(s)));
       }else if(id==='activity'){
        checks.nativeActivityImage=!!native?.querySelector(':scope > img:not(.ql-complex-hero-band img)');
        checks.nativeActivityActions=!!native&&['.runnerProfile','.cal','.weather','.gear'].every(s=>!!native.querySelector('.a191HeroHits '+s));
       }else checks.nativeSleepActions=!!native&&!!native.querySelector('.hhSleepProfileHit')&&!!native.querySelector('.hhSleepProfileName');
      }
      if(id==='notes')checks.nativeHeaderControls=visible(q('main>header .heading'))&&visible(q('#profileSwitch'))&&visible(q('main>header .smart-switch-tabs'));
     }
    }else{
     checks.frameMounted=data.qlComplex===id&&data.qlComplexOwner===(id==='notes'?data.notesProfile:profile);
    }
    if(['shopping','household'].includes(id)){
     const rail=q('nav[data-ql-special-native="on"]'),kept=rail?all('nav[data-ql-special-native="on"]>[data-ql-special-native-role="keep"]'):[];
     checks.nativeRail=visible(rail)&&kept.length===2&&kept.every(visible);
     if(visible(rail)&&visible(dock))checks.railNoOverlap=r(rail).bottom<=r(dock).y+2;
     geometry.rail=r(rail);
    }
    if(id==='notes'){
     checks.editorControls=!!q('#edit #save')&&!!q('#edit #paperView');
     checks.nativeProfileValid=['m','z'].includes(data.notesProfile);
     checks.offlineProfileSwitchDisabled=q('#profileSwitch')?.disabled===true;
    }
   }else{
    checks.originalNoArtwork=!q('.ql-module-art,.ql-sport-art,.ql-health-hero-art,.ql-complex-art,.ql-complex-hero-band,.ql-complex-header-art');
    checks.originalNoSpecialRail=!q('[data-ql-special-native]');
    checks.originalNoComplex=!data.qlComplex;
   }
   if(id==='shopping'){
    const logos=all('.gs-ref-store-logos .gs-ref-logo');
    checks.twelveBrandLogos=logos.length===12&&logos.every(x=>!!x.querySelector('img[src]')&&x.getAttribute('href')?.startsWith('https://'));
    checks.noBrandReplacement=logos.every(x=>!x.querySelector('.ql-module-art,.ql-complex-art'));
   }
   return {checks,blocked,geometry,limitations:id==='notes'?['Authenticated Notes profile selection and data access not tested; theme follows native offline profile']:[]};
  },{id,profile,theme,expectedHousingPhoto});
  // Geometry-only simulation of pinned mode; does not change saved templates or contact BKK.
  if(id==='smart-match'&&theme==='quietLuxury'){
   const v=await page.evaluate(()=>{
    const b=document.body,was=b.classList.contains('pinned');b.classList.add('pinned');
    try{const dock=document.querySelector('nav[data-ql-standalone-dock="on"]'),rail=document.querySelector('#pinnedActions'),timeline=document.querySelector('#timelinePanel'),r=x=>x?.getBoundingClientRect();
     const dr=r(dock),rr=r(rail),tr=r(timeline);
     return {pinRailRetained:!!rr&&rr.height>0&&[...rail.querySelectorAll('button,select')].length===3,pinRailNoOverlap:!!dr&&!!rr&&rr.bottom<=dr.top+2,pinTimelineRetained:!!tr&&tr.height>0&&tr.bottom<=rr.top+2};
    }finally{if(!was)b.classList.remove('pinned')}
   });Object.assign(a.checks,v);
  }
  // Simulate the existing native reader's hidden-state transition without loading a book or touching records.
  if(id==='book-studio'&&theme==='quietLuxury'){
   const dock=page.locator('nav[data-ql-standalone-dock="on"]'),reader=page.locator('#reader');
   const original=await reader.getAttribute('hidden');
   if(original!==null&&await dock.count()===1){
    try{
     await reader.evaluate(n=>{n.hidden=false});
     await dock.waitFor({state:'hidden',timeout:2000});
     a.checks.readerDockHidden=await dock.isHidden()&&await page.locator('body').getAttribute('data-ql-extra-dock')===null;
    }catch(_){a.checks.readerDockHidden=false}
    finally{await reader.evaluate(n=>{n.hidden=true})}
    try{await dock.waitFor({state:'visible',timeout:2000});a.checks.readerDockRestored=await dock.isVisible()&&await page.locator('body').getAttribute('data-ql-extra-dock')==='on'}catch(_){a.checks.readerDockRestored=false}
   }else a.blocked.push('reader state simulation unavailable');
  }
  return {id,width,height,profile,theme,...a,blockedRequests:blocked,pageErrors:errors};
 }catch(_){return {id,width,height,profile,theme,checks:{navigationCompleted:false},blocked:['navigation or evaluation did not complete'],blockedRequests:blocked,pageErrors:errors}}
 finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [id,file] of routes)for(const [width,height] of sizes)for(const profile of ['m','z'])for(const theme of ['quietLuxury','original'])report.cases.push(await run(browser,id,file,width,height,profile,theme))}
 finally{await browser.close()}
 const checks=report.cases.flatMap(x=>Object.values(x.checks));report.summary={cases:report.cases.length,passed:checks.filter(Boolean).length,failed:checks.filter(x=>!x).length,blockedCases:report.cases.filter(x=>x.blocked.length).length};
 const out=path.join(root,'artifacts','quiet-luxury-qa');await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify(report.summary));for(const c of report.cases){const failed=Object.entries(c.checks).filter(([,v])=>!v).map(([k])=>k);if(failed.length||c.blocked.length)console.log(JSON.stringify({id:c.id,width:c.width,height:c.height,profile:c.profile,theme:c.theme,failed,blocked:c.blocked,gridDiagnostic:c.geometry?.gridDiagnostic}));}if(report.summary.failed||report.summary.blockedCases)process.exitCode=1;
})().catch(()=>{console.error('QA runner failed before report completion');process.exitCode=1});
