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
const stripSpace=s=>s.replace(/ data-sho-space="(?:dashboard|workspace)"/g,'').replace(/ data-space-role="[a-z]+"/g,'').replace('<link rel="stylesheet" media="(min-width:1050px)" href="/berlet-app/sh9/shared/sho-intelligent-space-v1.css?v=1">\n','');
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
  assert.equal(s.replace(link,'').replace(' data-sho-responsive-v2="'+key+'"',''),git(p),p+' original source');
 }
 const launcher=await fs.readFile(path.join(root,'sh9/index.html'),'utf8');
 const desktopLink='<link rel="stylesheet" media="(min-width:1050px)" href="./shared/sho-desktop-layout-v1.css?v=2">';
 assert.equal(launcher.split(desktopLink).length,2,'one desktop pilot link');
 assert.equal(launcher.split(' data-sho-desktop="dashboard"').length,2,'one desktop pilot scope');
 assert.equal(stripSpace(launcher).replace(desktopLink+'\n','').replace(' data-sho-desktop="dashboard"',''),git('sh9/index.html'),'launcher source exactly preserved apart from pilot scope/link');
});
const origin='https://sho-v2.invalid';
const prefix='/berlet-app/';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.avif':'image/avif','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.gif':'image/gif'};
async function inspect(browser,tree,entry,selector,width,height,pilot=null){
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
  if(pilot)await page.evaluate(profile=>{document.documentElement.dataset.sh9GoldenProfile=profile;document.body.dataset.lpProfile=profile},pilot.profile);
  const result=await page.evaluate(sel=>{
   const shell=document.querySelector(sel);
   if(!shell)throw Error('Missing registered shell '+sel);
   const rect=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(v=>Math.round(v*100)/100)};
   const controls=[...document.querySelectorAll('button,a,input,select,textarea')].map(n=>({tag:n.tagName,id:n.id,href:n.getAttribute('href'),hidden:!n.getClientRects().length,rect:rect(n)}));
   return {shell:rect(shell),scrollWidth:document.documentElement.scrollWidth,controls};
  },selector);
  if(pilot?.workspace){
   if(pilot.transit)await page.evaluate(()=>{document.documentElement.dataset.sh9Transit='on';for(const n of document.querySelectorAll('#sh9TransitHeaderV927,#sh9TransitNavV927'))n.hidden=false});
   if(pilot.fullscreen)await page.evaluate(()=>document.querySelector('.map-card').classList.add('hh-map-full-v819'));
   result.workspace=await page.evaluate(()=>{
    const box=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const selectors=['.shell','.guardian-hero','.map-card','#guardianMap','#hhTransitPanel','#guardianHHNav','#guardianFollow','#guardian3D','#guardianSatelliteV1033','#guardianMapSizeToggleV864'];
    return {rects:Object.fromEntries(selectors.map(s=>[s,box(document.querySelector(s))])),overflow:document.documentElement.scrollWidth>innerWidth+1};
   });
   const png=await page.screenshot({animations:'disabled',path:pilot.screenshot||undefined});
   result.raster=require('node:crypto').createHash('sha256').update(png).digest('hex');
  }else if(pilot){
   result.layout=await page.evaluate(()=>{
    const box=n=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
    const hero=document.querySelector('.head'),board=document.querySelector('.module-board'),grid=document.querySelector('.module-grid'),nav=document.querySelector('.shell>nav.nav');
    const info=document.querySelector('.info');
    return {hero:box(hero),info:box(info),board:box(board),grid:box(grid),nav:box(nav),dock:box(document.querySelector('.sho-unified-dock')),navButtons:[...nav.querySelectorAll('button')].map(box),heroFit:getComputedStyle(hero).backgroundSize,columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,boardScroll:board.scrollHeight-board.clientHeight,docHeight:document.documentElement.scrollHeight,viewport:[innerWidth,innerHeight],tiles:[...grid.querySelectorAll('.tile')].map(box)};
   });
   const png=await page.screenshot({animations:'disabled',path:pilot.screenshot||undefined});
   result.raster=require('node:crypto').createHash('sha256').update(png).digest('hex');
  }
  return result;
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

test('Golden Desktop pilot: actual SHO entry, both profiles, exact mobile/tablet pixels and fullscreen geometry', {timeout:300000},async()=>{
 const entry='sh9/index.html',ref='4afd8d13cfd5288f64a5fe6f1e73bca4d6ddf96e';
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'sho-desktop-')),previous=path.join(tmp,'base');
 const output=process.env.SHO_DESKTOP_PREVIEW_DIR||path.join(tmp,'screens');
 let browser;
 try{
  await fs.mkdir(output,{recursive:true});
  execFileSync('git',['worktree','add','--detach',previous,ref],{cwd:root,stdio:'ignore'});
  const src=await fs.readFile(path.join(root,entry),'utf8');
  assert.equal(stripSpace(src).replace(' data-sho-desktop="dashboard"','').replace('<link rel="stylesheet" media="(min-width:1050px)" href="./shared/sho-desktop-layout-v1.css?v=2">\n',''),await fs.readFile(path.join(previous,entry),'utf8'));
  browser=await chromium.launch();
  const identity=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
  for(const [w,h] of [[412,915],[915,412],[768,1024],[1024,768],[1050,700],[1440,900],[1920,1080],[1920,920]])for(const profile of ['z','m']){
   const name=w+'x'+h+'-'+profile;
   const [a,b]=await Promise.all([inspect(browser,previous,entry,'.shell',w,h,{profile,screenshot:path.join(output,name+'-before.png')}),inspect(browser,root,entry,'.shell',w,h,{profile,screenshot:path.join(output,name+'-after.png')})]);
   assert.deepEqual(identity(b),identity(a),name+' controls/links');
   if(w<1050){assert.deepEqual(b,a,name+' mobile/tablet exact layout and raster');}
   else{
    const x=b.layout;
    assert.ok(b.shell[2]>=w-1&&b.shell[2]<=w+1,name+' full viewport width');
    assert.ok(b.scrollWidth<=w+1,name+' horizontal overflow');
    assert.equal(x.heroFit,'contain',name+' no hero cropping');
    assert.equal(x.tiles.length,12);
    assert.equal(x.columns,w>=1600?4:3);
    assert.ok(x.hero[0]+x.hero[2]<=x.board[0]+1,name+' hero and modules side by side');
    assert.ok(x.nav[2]>=w-1,name+' full width navigation');
    assert.ok(x.dock[1]+x.dock[3]<=x.hero[1]+x.hero[3]+1,name+' dock within hero');
    for(const t of x.tiles){
     assert.ok(t[2]>=90&&t[2]<=300.5&&t[3]>=44&&t[3]<=132.5&&t[0]>=x.board[0]-1&&t[0]+t[2]<=x.board[0]+x.board[2]+1,name+' rational tile size and bounds');
    }
    assert.ok(x.info[0]>=x.hero[0]+x.hero[2]-1&&x.info[1]+x.info[3]<=x.board[1]+1,name+' information row before navigation tiles');
    assert.ok(x.info[3]>=112&&x.info[3]<=177,name+' information panel size');
    assert.ok(x.hero[2]<=w*.36,name+' hero does not dominate');
    for(const n of x.navButtons)assert.ok(n[2]<=181&&n[3]>=44,name+' compact dock controls');
    if(w>=1440){assert.ok(x.docHeight<=h+1,name+' no page scrolling');assert.ok(x.boardScroll<=1,name+' all 12 tiles visible');assert.ok(x.board[1]+x.board[3]<=x.nav[1]+1,name+' no dock overlap');}
   }
   console.log('DESKTOP_PILOT_PASS '+name+' '+JSON.stringify(b.layout));
  }
 }finally{
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',previous],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});

test('Intelligent space engine: idempotent annotation, untouched source, Guardian workspace and protected modes', {timeout:300000},async()=>{
 const entry='healthhub/guardian/index.html',ref='4afd8d13cfd5288f64a5fe6f1e73bca4d6ddf96e';
 const report=JSON.parse(execFileSync('python3',['sh9/devtools/intelligent-space.py','--path','sh9/index.html','--path',entry],{cwd:root,encoding:'utf8'}));
 assert.equal(report.counts['already-integrated'],2,'actual engine recognizes both pilot pages');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'sho-space-')),previous=path.join(tmp,'base');
 const output=process.env.SHO_DESKTOP_PREVIEW_DIR||path.join(tmp,'screens');
 let browser;
 try{
  await fs.mkdir(output,{recursive:true});
  execFileSync('git',['worktree','add','--detach',previous,ref],{cwd:root,stdio:'ignore'});
  assert.equal(stripSpace(await fs.readFile(path.join(root,entry),'utf8')),await fs.readFile(path.join(previous,entry),'utf8'),'original Guardian source exactly recoverable');
  browser=await chromium.launch();
  const identity=x=>x.controls.map(({tag,id,href,hidden})=>({tag,id,href,hidden}));
  for(const [w,h] of [[412,915],[915,412],[768,1024],[1024,768],[1440,900],[1920,1080],[1920,920]])for(const profile of ['z','m']){
   const name='guardian-'+w+'x'+h+'-'+profile;
   const opts={workspace:true,profile};
   const [a,b]=await Promise.all([inspect(browser,previous,entry,'.shell',w,h,{...opts,screenshot:path.join(output,name+'-before.png')}),inspect(browser,root,entry,'.shell',w,h,{...opts,screenshot:path.join(output,name+'-after.png')})]);
   assert.deepEqual(identity(b),identity(a),name+' controls/links');
   if(w<1050){assert.deepEqual(b,a,name+' unchanged geometry/raster');}
   else{
    const x=b.workspace.rects,hero=x['.guardian-hero'],map=x['#guardianMap'],shell=x['.shell'];
    assert.equal(b.workspace.overflow,false,name+' no horizontal overflow');
    assert.ok(shell[2]>=w-1,name+' full shell');
    assert.ok(map[2]>=w*.6&&map[3]>=h*.75,name+' primary map area');
    assert.ok(hero[0]+hero[2]<=map[0]+1,name+' side-by-side');
    const side=x['#hhTransitPanel'];
    assert.ok(side[2]>0&&side[3]>=200&&side[0]+side[2]<=map[0]+1&&side[1]>=hero[1]+hero[3]-1&&side[1]+side[3]<=map[1]+map[3]+8,name+' functional sidebar fills available space without covering map');
    for(const id of ['#guardianFollow','#guardian3D','#guardianSatelliteV1033','#guardianMapSizeToggleV864']){
     const t=x[id];assert.ok(t[2]>0&&t[3]>0&&t[0]>=map[0]-2&&t[0]+t[2]<=map[0]+map[2]+2,name+' controls within map');
    }
   }
   console.log('SPACE_ENGINE_PASS '+name+' '+JSON.stringify(b.workspace));
  }
  for(const mode of ['transit','fullscreen']){
   const opts={workspace:true,profile:'z',[mode]:true};
   const [a,b]=await Promise.all([inspect(browser,previous,entry,'.shell',1920,1080,opts),inspect(browser,root,entry,'.shell',1920,1080,opts)]);
   assert.deepEqual(b.workspace,a.workspace,mode+' protected geometry');
  }
 }finally{
  if(browser)await browser.close();
  try{execFileSync('git',['worktree','remove','--force',previous],{cwd:root,stdio:'ignore'});}catch(_){}
  await fs.rm(tmp,{recursive:true,force:true});
 }
});
