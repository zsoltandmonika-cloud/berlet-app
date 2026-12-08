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
const routes=[['guardian','healthhub/guardian/index.html']];
const sizes=[[360,780],[412,850],[412,915],[1280,800]];
const report={schema:1,scope:'actual repository HTML/CSS/JS; offline read-only; no auth or live data',cases:[]};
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
   if(!/^(healthhub|sh9)\//.test(relative)||relative.split('/').some(s=>s==='..'||s==='.'||s.includes('\\')))return reject();
   if(req.resourceType()==='document'&&relative!==file)return reject();
   const contentType=mime[path.extname(relative).toLowerCase()];
   if(!contentType)return reject();
   try{const actual=await fs.realpath(path.resolve(root,relative));if(!actual.startsWith(root+path.sep))return reject();return r.fulfill({status:200,contentType,body:await fs.readFile(actual)})}catch(_){return reject()}
  });
  const page=await ctx.newPage();page.on('pageerror',()=>errors++);
  await page.goto(origin+prefix+file+'?shoTheme='+theme,{waitUntil:'domcontentloaded',timeout:30000});
  if(id==='guardian'&&theme==='quietLuxury')await page.waitForFunction(()=>document.documentElement.dataset.qlFamilyReady==='on',null,{timeout:8000}).catch(()=>{});
  if(id==='launcher'&&theme==='quietLuxury')await page.waitForFunction(()=>!!document.querySelector('[data-ql-canonical-dock="on"]'),null,{timeout:3000}).catch(()=>{});
  if(id==='launcher'&&theme==='quietLuxury')await page.waitForFunction(()=>document.documentElement.dataset.qlLauncherIcons==='on',null,{timeout:5000}).catch(()=>{});
  await page.waitForTimeout(1200);
  const a=await page.evaluate(({id,profile,theme})=>{
   const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],r=n=>{if(!n)return null;const t=n.getBoundingClientRect();return {x:t.x,y:t.y,w:t.width,h:t.height,right:t.right,bottom:t.bottom}},visible=n=>!!n&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden'&&n.getBoundingClientRect().height>0;
   const root=document.documentElement,ql=theme==='quietLuxury',checks={},blocked=[];
   checks.theme=(root.dataset.shoQuietLuxury==='on')===ql;
   checks.noHorizontalOverflow=root.scrollWidth<=innerWidth+2;
   const dock=q('[data-ql-canonical-dock="on"]');
   if(ql){if(!visible(dock))blocked.push('canonical dock not mounted');else{
    const children=[...dock.children].filter(x=>visible(x)&&x.dataset.qlDockRole!=='back');
    checks.fiveDockSlots=children.length===5;
    checks.dockRoles=children.map(x=>x.dataset.qlDockRole).join(',')==='home,ask,sc,notifications,admin';
    checks.dockInViewport=r(dock).x>=-2&&r(dock).right<=innerWidth+2&&r(dock).bottom<=innerHeight+2;
    checks.dockGlass=getComputedStyle(dock).backdropFilter.includes('blur(');
    checks.dockProfile=dock.dataset.qlDockOwner===profile;
   }}else checks.originalNoCanonicalDock=!dock;
   let geometry={dock:r(dock)};
   if(id==='launcher'){
    const tiles=all('.module-grid>.tile'),board=q('.module-board'),grid=q('.module-grid'),hero=q('.head.hero'),info=q('.info'),quick=q('.sho-unified-dock');
    checks.twelveTiles=tiles.length===12;
    const icons=all('.module-grid>.tile>.sym>.ql-launcher-v2-icon');
    if(ql){
     checks.twelveNewIcons=icons.length===12&&dataSafeProfile();
     checks.newIconFiles=icons.length===12&&icons.every(n=>n.complete&&n.naturalWidth===256&&n.naturalHeight===256&&n.src.endsWith('-'+profile+'.svg'));
     checks.newIconsVisible=icons.length===12&&icons.every(n=>visible(n)&&getComputedStyle(n).pointerEvents==='none'&&r(n).w<=r(n.parentElement).w+2&&r(n).h<=r(n.parentElement).h+2);
     checks.nativeIconsPreserved=tiles.every(t=>{const h=t.querySelector('.sym');return h&&[...h.children].some(n=>!n.classList.contains('ql-launcher-v2-icon'))});
    }else checks.originalNoNewIcons=icons.length===0&&!root.dataset.qlLauncherIcons;
    function dataSafeProfile(){return root.dataset.qlLauncherIcons==='on'&&root.dataset.qlLauncherIconOwner===profile}
    if(ql&&innerWidth<=600&&tiles.length===12&&board&&info&&quick){
     const rows=new Map();for(const t of tiles){const y=Math.round(r(t).y);rows.set(y,(rows.get(y)||0)+1)}
     checks.threeByFour=rows.size===4&&[...rows.values()].every(x=>x===3);
     checks.tilesVisible=tiles.every(t=>r(t).bottom<=r(board).bottom+2&&r(t).x>=r(board).x-2&&r(t).right<=r(board).right+2);
     checks.equalRows=tiles.every(t=>Math.abs(r(t).h-r(info).h)<=2)&&Math.abs(r(quick).h-r(info).h)<=2;
     checks.noBoardScroll=board.scrollHeight<=board.clientHeight+2;
     checks.brandNoQuickOverlap=!!q('.brand')&&r(q('.brand')).bottom<=r(quick).y+2;
    }
    geometry={...geometry,hero:r(hero),board:r(board),grid:r(grid),info:r(info),quick:r(quick)};
   }else{
    const hero=q('.guardian-hero'),pack=q('#guardianTrioV845'),host=q('#guardianDevicePackLogoV1054'),match=q('#guardianSmartMatchMicroV1'),map=q('#guardianMap');
    if(ql){
     if(root.dataset.qlFamilyReady!=='on'||!pack||!match)blocked.push('Family Guard native authenticated/dynamic pack not ready offline');
     else{
      const ids=['guardianBatteryV841','guardianGpsCardV845','guardianHealthCardV845','guardianPackOtaV1053','guardianPackWifiV1053','guardianPackMobileV1053','guardianPackBluetoothV1053','guardianPackCloudV1053','qlSpeed','qlWeather'];
      const cells=ids.map(x=>document.getElementById(x));checks.tenTiles=cells.every(x=>x?.parentElement===pack&&visible(x));
      if(checks.tenTiles){const rows=new Map();for(const t of cells){const y=Math.round(r(t).y);rows.set(y,(rows.get(y)||0)+1)}checks.twoByFive=rows.size===2&&[...rows.values()].every(x=>x===5)}
      checks.matchVisible=visible(match)&&visible(host);
      checks.matchFullWidth=!!host&&Math.abs(r(host).w-r(pack).w)<=20;
      checks.referenceSettings=!!q('#qlGuardianSettings')&&!!q('#guardianAdminControlsV963');
      checks.integratedHeader=q('#qlGuardianBrand')?.parentElement===host&&q('#qlGuardianSettings')?.closest('a')===null;
      checks.heroProfileArtwork=getComputedStyle(host).backgroundImage.includes('family-guard-compact-'+(document.documentElement.dataset.guardianProfile==='m'?'m':'z')+'.webp')&&getComputedStyle(host).backgroundSize.split(',').some(v=>v.trim()==='cover');
      checks.heroArtworkNoExtraNode=!host.querySelector('img');
      checks.heroNoLegacyBrand=q('#qlGuardianBrand')?.children.length===1&&q('#qlGuardianBrand')?.firstElementChild?.id==='qlGuardianSettings'&&q('#qlGuardianBrand')?.getAttribute('aria-label')==='Family Guard';
      checks.noTopBack=!visible(q('#qlGuardianBack'));
      checks.headerDoesNotOverlapRoute=r(q('#qlGuardianBrand')).bottom<=r(match).y+1;
      // Simulate the synchronous first-paint state without waiting for or mutating live services.
      const wasReady=root.getAttribute('data-ql-family-ready');root.removeAttribute('data-ql-family-ready');
      try{checks.noLegacyHeroBeforeReady=getComputedStyle(hero).backgroundImage==='none'&&getComputedStyle(hero,'::before').display==='none'&&getComputedStyle(hero,'::after').display==='none'&&!q('.guardian-hero-monitor')&&!q('.guardian-hero-overlay')&&!q('.fg-brand-image-v1056')&&getComputedStyle(q('.shell')).opacity==='0';}
      finally{if(wasReady!==null)root.setAttribute('data-ql-family-ready',wasReady)}
      checks.noLegacyHeroAfterReady=getComputedStyle(hero).backgroundImage==='none'&&getComputedStyle(hero,'::before').display==='none'&&getComputedStyle(hero,'::after').display==='none'&&!q('.guardian-hero-monitor')&&!q('.guardian-hero-overlay')&&!q('.fg-brand-image-v1056')&&getComputedStyle(q('.shell')).opacity==='1';
      if(innerWidth<=600){const quick=q('#sh9UnifiedGlassDockV34'),search=q('#guardianMapSearchV819'),nav=q('#sh9GlobalNavV24');
       checks.compactStatusTiles=cells.every(t=>visible(t)&&Math.abs(r(t).h-r(quick).h)<=1&&Math.abs(r(t).h-42)<=1);
       checks.compactStatusGlyphs=cells.flatMap(t=>[...t.querySelectorAll('.hh-guardian-icon-v845,.hh-device-pack-signal-v1053 svg,.ql-extra-tile svg')]).every(n=>!visible(n)||r(n).h<=18.5);
       const expand=q('#guardianMapSizeToggleV864'),follow=q('#guardianFollow');
       checks.oneExpandSurface=visible(expand)&&getComputedStyle(expand).backgroundImage==='none'&&getComputedStyle(expand,'::before').backgroundImage===getComputedStyle(q('#sh9GlobalNavV24')).backgroundImage;
       checks.expandCornerInset=visible(expand)&&getComputedStyle(expand).top==='2px'&&getComputedStyle(expand).left==='2px';
       checks.compactMapControls=visible(follow)&&r(follow).w<=69&&r(follow).h>=31&&r(follow).h<=33;
       const mapControls=[follow,q('#guardian3D'),q('#guardianSatelliteV1033')].filter(visible);checks.alignedMapControls=mapControls.every((n,i)=>Math.abs(r(n).right-r(follow).right)<=1&&(!i||r(n).y>=r(mapControls[i-1]).bottom+1));
       const tram=q('.hh-smm-tram-icon-v3 svg');checks.compactTramGlyph=!visible(tram)||(r(tram).w<=23&&r(tram).h<=23);
       checks.compactQuickLaunch=visible(quick)&&r(quick).h<=43;
       checks.compactGlobalDock=visible(nav)&&r(nav).h<=47;
       checks.compactSearch=visible(search)&&Math.abs(r(search).h-r(quick).h)<=1&&Math.abs(r(search).w-r(quick).w)<=1&&Math.abs(r(search).x-r(quick).x)<=1;
       checks.searchRaised5px=Math.abs(r(nav).y-r(search).bottom-5)<=2;
       const energy=q('#guardianHealthCardV845');if(energy?.dataset.rag==='good')checks.energyNeutralBorder=getComputedStyle(energy).borderTopColor===getComputedStyle(cells.find(n=>n!==energy)).borderTopColor;
       checks.mapQuickGap=getComputedStyle(q('.map-card')).marginTop==='0px';
       const referenceGlass=getComputedStyle(q('#sh9UnifiedGlassDockV34'));
       const matchedSurfaces=[nav,search];
       checks.heroNoShadow=getComputedStyle(q('#guardianDevicePackLogoV1054')).boxShadow==='none'&&getComputedStyle(hero).boxShadow==='none';
       const canonicalProbe=document.createElement('div');canonicalProbe.style.cssText='position:absolute;width:0;height:0;pointer-events:none;background:var(--sho-bar-material);box-shadow:var(--sho-bar-shadow)';document.body.append(canonicalProbe);
       const bar=getComputedStyle(canonicalProbe);checks.mainPageBarMaterial=referenceGlass.backgroundImage===bar.backgroundImage&&referenceGlass.boxShadow===bar.boxShadow;
       canonicalProbe.style.background='var(--sho-card-glass)';canonicalProbe.style.boxShadow='var(--ql-shadow)';const card=getComputedStyle(canonicalProbe);checks.mainPageTileMaterial=cells.every(n=>getComputedStyle(n).backgroundImage===card.backgroundImage&&getComputedStyle(n).boxShadow===card.boxShadow);canonicalProbe.remove();
       const tokens=getComputedStyle(root),rose=root.dataset.guardianProfile==='m';checks.mainPagePalette=tokens.getPropertyValue('--ql-bg').trim().toUpperCase()===(rose?'#40232D':'#15181C')&&tokens.getPropertyValue('--ql-primary').trim().toUpperCase()===(rose?'#EEAEB8':'#C4CDD8');
       const searchParts=[q('#guardianMapSearchInputV819'),...search.querySelectorAll('.hh-map-search-row-v819>button:not(.listening)')];
       checks.searchSingleGlass=searchParts.every(n=>{const s=getComputedStyle(n);return s.backgroundImage==='none'&&s.backgroundColor==='rgba(0, 0, 0, 0)'&&s.boxShadow==='none'&&parseFloat(s.borderTopWidth)===0;});
       checks.searchDividers=searchParts.slice(1).every(n=>{const s=getComputedStyle(n,'::before');return s.content!=='none'&&s.width==='1px'&&s.pointerEvents==='none';});
       checks.searchDockRim=getComputedStyle(search).borderTopWidth===referenceGlass.borderTopWidth&&getComputedStyle(search).borderTopLeftRadius===referenceGlass.borderTopLeftRadius;
       checks.searchDockMaterial=getComputedStyle(search).backgroundImage===referenceGlass.backgroundImage&&getComputedStyle(search).boxShadow===referenceGlass.boxShadow;
       checks.quickLaunchMaterialMatch=referenceGlass.backgroundImage!=='none'&&matchedSurfaces.every(n=>n&&getComputedStyle(n).backgroundImage===referenceGlass.backgroundImage);
       if(document.documentElement.dataset.guardianProfile==='m')checks.mainPageRoseGoldLight=/ellipse at 18% 0%/.test(referenceGlass.backgroundImage)&&/ellipse at 81% 100%/.test(referenceGlass.backgroundImage);
       checks.quickLaunchShadowMatch=matchedSurfaces.every(n=>n&&getComputedStyle(n).boxShadow===referenceGlass.boxShadow);
       checks.thinDockRim=[quick,nav].every(n=>parseFloat(getComputedStyle(n).borderTopWidth)<=1);
       const rail=q('#guardianMap .maplibregl-ctrl-bottom-right'),group=rail?.querySelector('.maplibregl-ctrl-group');
       if(visible(group)){checks.slimZoomRail=Math.abs(r(group).w-28)<=1&&getComputedStyle(rail).bottom==='63px'&&[...group.querySelectorAll('button')].every(n=>!visible(n)||Math.abs(r(n).h-27)<=1);checks.zoomAboveSearch=r(group).bottom<=r(search).y+1;}
       checks.noHeaderDeadSpace=visible(quick)&&r(quick).y-r(pack).bottom<=12;
       checks.nativeProfileDelegation=!!q('#guardianProfileSwitch')&&!visible(q('#guardianProfileSwitch'))&&!!quick?.querySelector('#sh9LauncherProfileV1');
       checks.visibleMapBudget=visible(map)&&visible(search)&&visible(nav)&&Math.min(r(search).y,r(nav).y,r(map).bottom)-Math.max(0,r(map).y)>=(innerHeight>=850?270:200);
       checks.mapStartsAboveDock=visible(map)&&r(map).y<r(nav).y;
       // Offline synthetic state exercise on a temporary clone of the actual live DOM.
       const sample=match.cloneNode(true);match.replaceWith(sample);
       try{
        const sq=s=>sample.querySelector(s),foot=sq('.hh-smm-foot-v2'),status=sq('.ql-smm-status'),left=sq('.hh-smm-bus-time-v1'),right=sq('.hh-smm-time-v1'),tram=sq('.hh-smm-tram-v3'),note=sq('.hh-smm-note-v1'),transfer=sq('.hh-smm-transfer-v2');
        const contains=(a,b)=>a&&b&&b.x>=a.x-1&&b.right<=a.right+1&&b.y>=a.y-1&&b.bottom<=a.bottom+1;
        const center=b=>b.x+b.w/2;
        sample.dataset.status='ready';sample.dataset.departureFirst='on';sample.dataset.fit='normal';sample.dataset.tramConnection='on';
        for(const [sel,value] of [['.hh-smm-route-v1','260 · HOME (Citronella) - Work'],['.hh-smm-bus-time-v1','07:07'],['.hh-smm-time-v1','06:55'],['.hh-smm-bus-label-v2','260'],['.hh-smm-departure-label-v1','Otthonról'],['.hh-smm-tram-copy-v3 strong','19'],['.hh-smm-tram-copy-v3 span','07:25']]){const n=sq(sel);n.hidden=false;n.textContent=value}
        tram.hidden=false;status.hidden=false;transfer.hidden=true;transfer.textContent='';
        for(const [urgency,label] of [['green','Indulás rendben'],['amber','Indulj most'],['red','Várhatóan késő']])for(const detail of ['on','off']){
         sample.dataset.urgency=urgency;sample.dataset.departureDetail=detail;status.textContent=label;note.textContent=detail==='on'?'Menetrendi információ':'';
         const b=r(sample),f=r(foot),st=r(status),l=r(left),rt=r(right),t=r(tram);
         const key=urgency+detail;
         checks['ragGlass_'+key]=getComputedStyle(status).backgroundImage.includes('linear-gradient')&&getComputedStyle(status).boxShadow.includes('inset');
         const tramStyle=getComputedStyle(tram);checks['tramGlass_'+key]=tramStyle.backgroundImage.includes('radial-gradient')&&tramStyle.backgroundImage.includes('linear-gradient')&&(tramStyle.boxShadow.match(/inset/g)||[]).length===2;
         checks['statusCentered_'+key]=visible(status)&&Math.abs(center(st)-center(b))<=2&&getComputedStyle(foot).position==='static'&&contains(b,st);
         const ll=r(sq('.hh-smm-bus-label-v2')),rl=r(sq('.hh-smm-departure-label-v1'));
         checks['statusNoOverlap_'+key]=st.y>=t.bottom-1&&Math.max(l.right,ll.right)<=st.x+1&&st.right<=Math.min(rt.x,rl.x)+1&&contains(b,l)&&contains(b,rt)&&contains(b,t)&&contains(b,ll)&&contains(b,rl);
         checks['threeColumns_'+key]=Math.abs(center(t)-center(b))<=2&&Math.abs(l.y-rt.y)<=2&&Math.abs(ll.y-rl.y)<=2;
         const tn=sq('.hh-smm-tram-copy-v3 strong'),tt=sq('.hh-smm-tram-copy-v3 span'),ti=r(sq('.hh-smm-tram-icon-v3')),nr=r(tn),tr=r(tt);checks['tramSingleRow_'+key]=contains(t,nr)&&contains(t,ti)&&contains(t,tr)&&nr.right<=ti.x+1&&ti.right<=tr.x+1&&Math.abs(nr.y+nr.h/2-tr.y-tr.h/2)<=2&&parseFloat(getComputedStyle(tt).fontSize)>=16;
         checks['compactMatch_'+key]=r(host).h<=(detail==='on'?140:130)+1&&contains(b,st)&&contains(b,l)&&contains(b,rt)&&contains(b,ll)&&contains(b,rl)&&(!note.textContent||contains(b,r(note)));
         const glyph=n=>getComputedStyle(n,'::before').maskImage;
         sample.dataset.qlOrigin='home';const homeGlyph=glyph(right);
         sample.dataset.qlOrigin='office';const officeGlyph=glyph(right);
         checks['directionalIcons_'+key]=glyph(left)!=='none'&&homeGlyph!=='none'&&officeGlyph!=='none'&&homeGlyph!==officeGlyph;
         checks['timeTextFits_'+key]=left.scrollWidth<=left.clientWidth+1&&right.scrollWidth<=right.clientWidth+1;
         const bg=getComputedStyle(left,'::before'),og=getComputedStyle(right,'::before');checks['fullHeightIcons_'+key]=parseFloat(bg.width)===31&&parseFloat(bg.height)===34&&parseFloat(og.width)===33&&parseFloat(og.height)===36&&parseFloat(getComputedStyle(left).paddingLeft)>=35&&parseFloat(getComputedStyle(right).paddingLeft)>=37;
         checks['routeRaised3px_'+key]=getComputedStyle(sq('.hh-smm-route-v1')).top==='-3px';
         checks['largerCaptions_'+key]=[sq('.hh-smm-bus-label-v2'),sq('.hh-smm-departure-label-v1')].every(n=>parseFloat(getComputedStyle(n).fontSize)===11);
        }
       }finally{sample.replaceWith(match)}
      }
      checks.matchNoCrossProfile=match.dataset.status!=='ready'||new URL(match.href,location.href).searchParams.get('profile')===root.dataset.guardianProfile;
     }
    }else{checks.originalNoExtraTiles=!q('#qlSpeed')&&!q('#qlWeather');checks.originalDecorationRestored=!!q('.guardian-hero-monitor')&&!!q('.guardian-hero-overlay');}
    geometry={...geometry,hero:r(hero),pack:r(pack),smartMatch:r(match),map:r(map),quick:r(q('#sh9UnifiedGlassDockV34')),search:r(q('#guardianMapSearchV819')),nativeProfile:r(q('#guardianProfileSwitch'))};
   }
   return {checks,blocked,geometry};
  },{id,profile,theme});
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
 console.log(JSON.stringify(report.summary));for(const x of report.cases)if(x.blocked.length||Object.values(x.checks).some(v=>!v))console.log(JSON.stringify({id:x.id,width:x.width,height:x.height,profile:x.profile,theme:x.theme,failed:Object.keys(x.checks).filter(k=>!x.checks[k]),blocked:x.blocked,geometry:x.geometry}));if(report.summary.failed||report.summary.blockedCases)process.exitCode=1;
})().catch(()=>{console.error('QA runner failed before report completion');process.exitCode=1});
