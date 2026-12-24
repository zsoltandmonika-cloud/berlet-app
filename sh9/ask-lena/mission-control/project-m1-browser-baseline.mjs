// M1: real, isolated DOM baseline on a pinned Git snapshot. No live actions,
// AI, network credentials, candidate writes, or release approval.
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {lstatSync} from 'node:fs';
import {sha256} from './project-dispatcher.mjs';
const require=createRequire(import.meta.url),guard=(ok,code)=>{if(!ok)throw Error(code)};
const origin='https://sho-baseline.invalid',prefix='/berlet-app/';
const pathOk=p=>typeof p==='string'&&/^(sh9|healthhub)\/[A-Za-z0-9_./ -]+$/.test(p)&&p.split('/').every(s=>s&&s!=='.'&&s!=='..');
const mime={html:'text/html; charset=utf-8',js:'application/javascript',mjs:'application/javascript',css:'text/css; charset=utf-8',json:'application/json',svg:'image/svg+xml',png:'image/png',avif:'image/avif',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',ico:'image/x-icon',webmanifest:'application/manifest+json'};
export const baselineViewports=[[412,915],[768,1024],[1280,800]];
export function createGitBaselineReader({repo}){
 const gitDir=join(repo,'.git');
 // Only .git is bound into the service namespace; the synthetic worktree
 // parent may be root-owned. Do not discover Git through that parent.
 function git(args){
  const st=lstatSync(gitDir);
  guard(st.isDirectory()&&!st.isSymbolicLink()&&st.uid===process.getuid(),'BASELINE_GIT_DIRECTORY_UNSAFE');
  try{return execFileSync('git',['--git-dir='+gitDir,...args],{cwd:'/',timeout:15000,maxBuffer:16000000,stdio:['ignore','pipe','pipe']})}
  catch(e){
   const stderr=String(e.stderr??'');
   const reason=/dubious ownership|safe.directory/i.test(stderr)?'BASELINE_GIT_OWNERSHIP':/not a git repository|not a git directory/i.test(stderr)?'BASELINE_GIT_DIRECTORY_UNAVAILABLE':/unable to read|missing blob|bad object|not a valid object|could not fetch|promisor remote|unable to find/i.test(stderr)?'BASELINE_GIT_OBJECT_UNAVAILABLE':/permission denied|read-only file system/i.test(stderr)?'BASELINE_GIT_ACCESS_DENIED':'BASELINE_GIT_COMMAND_FAILED';
   throw Error(reason);
  }
 }
 return (ref,p)=>{
  guard(/^[a-f0-9]{40}$/.test(ref)&&pathOk(p),'BASELINE_PATH_INVALID');
  const tree=git(['ls-tree','-z',ref,'--',p]).toString('utf8');
  if(!tree)return null;
  const m=/^100644 blob ([a-f0-9]{40})\t([^\0]+)\0$/.exec(tree);guard(m&&m[2]===p,'BASELINE_SOURCE_MODE_INVALID');
  return git(['cat-file','blob',m[1]]);
 };
}
export async function captureProjectBaseline({plan,readBlob,chromium=null,theme='original',overlay=null}){
 guard(Array.isArray(plan?.routes)&&plan.routes.length>0&&plan.routes.every(p=>pathOk(p)&&p.endsWith('.html'))&&typeof readBlob==='function','BASELINE_PLAN_INVALID');
 if(!chromium)try{({chromium}=require('playwright'))}catch{try{({chromium}=require(join(homedir(),'.local/node/lib/node_modules/playwright')))}catch{throw Error('PLAYWRIGHT_NOT_INSTALLED')}}
 guard(['original','quietLuxury'].includes(theme)&&(overlay===null||overlay instanceof Map),'BASELINE_VARIANT_INVALID');
 const ref=plan.targetBaseCommit,cache=new Map();
 function read(p){if(!cache.has(p))cache.set(p,overlay?.has(p)?overlay.get(p):readBlob(ref,p));return cache.get(p)}
 for(const p of plan.editablePaths){const b=readBlob(ref,p);guard(Buffer.isBuffer(b)&&sha256(b)===plan.fileHashes[p],'BASELINE_SOURCE_DRIFT')}
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-pings']});
 const cases=[];
 try{
  for(const route of plan.routes)for(const [width,height] of baselineViewports)for(const profile of ['m','z']){
   const ctx=await browser.newContext({viewport:{width,height},locale:'hu-HU',timezoneId:'Europe/Budapest',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
   let pageErrors=0,blockedRequests=0,resourceError=null;const loaded=new Map();
   try{
    await ctx.addInitScript(p=>{try{localStorage.setItem('hh-profile',p)}catch{}},profile);
    guard(typeof ctx.routeWebSocket==='function','WEBSOCKET_ISOLATION_UNAVAILABLE');
    await ctx.routeWebSocket('**/*',ws=>ws.close());
    await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url()),deny=()=>{blockedRequests++;return r.abort()};
     if(u.origin!==origin||req.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','script','stylesheet','image','font','manifest'].includes(req.resourceType()))return deny();
     let p;try{p=decodeURIComponent(u.pathname.slice(prefix.length))}catch{return deny()}
     if(!pathOk(p)||req.resourceType()==='document'&&p!==route)return deny();
     const type=mime[p.split('.').at(-1).toLowerCase()];if(!type)return deny();
     let b;try{b=read(p)}catch(e){resourceError??=e;return deny()}if(!Buffer.isBuffer(b))return deny();
     loaded.set(p,sha256(b));return r.fulfill({status:200,contentType:type,body:b});
    });
    const page=await ctx.newPage();page.on('pageerror',()=>pageErrors++);
    const response=await page.goto(origin+prefix+route+'?shoTheme='+theme,{waitUntil:'load',timeout:45000});
    guard(response?.status()===200,'BASELINE_ROUTE_NOT_LOADED');
    await page.waitForFunction(p=>document.documentElement.dataset.sh9GoldenProfile===p,profile,{timeout:10000});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    await page.waitForFunction(t=>(document.documentElement.dataset.shoQuietLuxury==='on')===(t==='quietLuxury'),theme,{timeout:10000});
    const snapshot=await page.evaluate(async({heroPath,heroDimensions})=>{
     const root=document.documentElement;
     const nodes=Array.from(document.querySelectorAll('body *')).filter(e=>e instanceof HTMLElement&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(e.tagName));
     const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility==='visible'&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
     const geometry=e=>{if(!visible(e))return null;const b=e.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),inViewport:b.x>=-2&&b.right<=innerWidth+2&&b.y>=-2&&b.bottom<=innerHeight+2}};
     const controls=Array.from(document.querySelectorAll('a[href],button,input,select,textarea,[role="button"]')).filter(visible).map(e=>[e.tagName,e.id,e.getAttribute('type')??'',e.getAttribute('href')??'',e.getAttribute('name')??'',!!e.disabled]);
     const docks=Array.from(document.querySelectorAll('nav[data-ql-canonical-dock="on"]')).filter(visible);
     const dock=docks[0],dockRoles=dock?Array.from(dock.children).filter(e=>visible(e)&&e.dataset.qlDockRole!=='back').map(e=>e.dataset.qlDockRole??''):[];
     const tokenNames=['--ql-bg','--ql-surface','--ql-primary','--ql-highlight','--ql-edge','--ql-glow','--ql-text','--ql-muted','--sho-live-accent'];
     const tokens=Object.fromEntries(tokenNames.map(n=>[n,getComputedStyle(root).getPropertyValue(n).trim()]));
     let hero={referenced:false,decoded:false,visible:false,width:0,height:0};
     if(heroPath){
      const target=new URL('/berlet-app/'+heroPath,location.origin).href;
      const isTarget=value=>{try{return new URL(value,location.href).href===target}catch{return false}};
      const matches=nodes.filter(e=>e instanceof HTMLImageElement&&isTarget(e.currentSrc||e.src)||[...getComputedStyle(e).backgroundImage.matchAll(/url\(["']?([^"')]+)["']?\)/g)].some(m=>isTarget(m[1])));
      hero.referenced=matches.length>0;
      hero.visible=matches.some(visible);
      if(hero.referenced){
       const image=new Image();image.src=target;
       try{await Promise.race([image.decode(),new Promise((_,reject)=>setTimeout(()=>reject(Error('decode timeout')),5000))]);hero.width=image.naturalWidth;hero.height=image.naturalHeight;hero.decoded=hero.width+'x'+hero.height===heroDimensions}catch{}
      }
     }
     const audit={version:2,controls,profileGeometry:geometry(document.querySelector('#sh9LauncherProfileV1')),dockCount:docks.length,dockGeometry:geometry(dock),dockRoles,tokens,hero};
     return {audit,profile:root.dataset.sh9GoldenProfile,theme:root.dataset.shoQuietLuxury==='on'?'quietLuxury':'original',overflow:root.scrollWidth>innerWidth+2,profileControl:!!document.querySelector('#sh9LauncherProfileV1'),nodeCount:nodes.length,structure:nodes.slice(0,2500).map(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return [e.tagName,e.id,typeof e.className==='string'?e.className:'',Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height),s.display,s.color,s.backgroundColor,s.fontSize,s.borderRadius]})};
    },{heroPath:plan.assetTargets?.[0]?.path??null,heroDimensions:plan.assetTargets?.[0]?.dimensions??null});
    if(resourceError)throw resourceError;
    guard(snapshot.nodeCount>0&&snapshot.nodeCount<=2500&&snapshot.profile===profile&&snapshot.theme===theme&&loaded.get(route)===sha256(read(route)),'BASELINE_DOM_NOT_VERIFIED');
    const {structure,audit,...metrics}=snapshot;
    const {controls,...observed}=audit;
    cases.push({route,width,height,profile,...metrics,audit:{...observed,controlCount:controls.length,controlsSha256:sha256(JSON.stringify(controls))},pageErrors,blockedRequests,domSha256:sha256(JSON.stringify(structure)),resources:[...loaded].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([path,sha256])=>({path,sha256}))});
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
 return cases;
}
