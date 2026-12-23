'use strict';
// Integrated M2 offline browser QA. Never loads production URLs or credentials.
// Uses pinned git objects and exact locally persisted candidate bytes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const sha=x=>createHash('sha256').update(x).digest('hex');
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const home=os.homedir(),dir=path.join(home,'.local/state/sho-mc-project-execution'),repo=path.join(home,'sho-mc-dynamic.jtRHhd');
const origin='https://wallet-qa.invalid',prefix='/berlet-app/',entry='sh9/wallet/index.html';
const themePath='sh9/wallet/smart-valet-sho-theme-v2.css';
const allowed=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css',themePath].sort();
function envelope(file,key='sha256'){
 const st=fs.lstatSync(file);
 guard(st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size<4000000,'UNSAFE_QA_ARTIFACT');
 const e=JSON.parse(fs.readFileSync(file,'utf8'));
 guard(typeof e.payload==='string'&&sha(e.payload)===e[key],'QA_ARTIFACT_INTEGRITY_FAILED');return JSON.parse(e.payload);
}
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.avif':'image/avif','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.ico':'image/x-icon','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.webmanifest':'application/manifest+json'};
async function main(){
 guard(process.platform==='linux'&&process.getuid()!==0,'OWNER_LOCAL_LINUX_REQUIRED');process.umask(0o077);
 const record=envelope(path.join(home,'.local/state/sho-mc-project-plans/MC-003.json'),'digest'),originalPlan=record.plan;
 const state=envelope(path.join(dir,'MC-003-W1-W4-continuation.json'));
 const aggregate=envelope(path.join(dir,'MC-003-M2-aggregate.json'));
 const supp=envelope(path.join(dir,'MC-003-W5-token-supplement.json'));
 const plan={...originalPlan,targetBaseCommit:aggregate.baseCommit};
 guard(record.status==='plan-verified'&&originalPlan.requestId==='MC-003'&&aggregate.requestId==='MC-003'&&aggregate.kind==='M2-aggregate'&&aggregate.status==='candidate-ready'&&state.status==='candidate-ready'&&state.operation===null&&state.baseCommit===aggregate.baseCommit&&state.executionDigest===aggregate.executionDigest&&state.registryDigest===originalPlan.registryDigest&&aggregate.registryDigest===state.registryDigest&&aggregate.continuationSha256===sha(JSON.stringify(state))&&aggregate.w5ScopedSha256===state.w5ScopedSha256&&JSON.stringify(state.receipts.map(r=>r.batchId))===JSON.stringify(['W1','W2','W3','W4'])&&[state,aggregate].every(x=>x.productionWrites===false&&x.releaseAuthorized===false)&&/^[a-f0-9]{40}$/.test(plan.targetBaseCommit)&&/^[a-f0-9]{40}$/.test(plan.sourceBaseCommit),'QA_AGGREGATE_BINDING_INVALID');
 const read=(ref,p)=>execFileSync('git',['-C',repo,'show',ref+':'+p],{maxBuffer:24*1024*1024,stdio:['ignore','pipe','ignore']});
 const manifest=JSON.parse(read(plan.sourceBaseCommit,'sh9/shared/golden-standard-v23.json').toString('utf8'));
 guard(sha(JSON.stringify(manifest))===supp.sourceManifestSha256&&Array.isArray(supp.tokens)&&supp.tokens.length===11,'QA_TOKEN_MANIFEST_MISMATCH');
 const files=aggregate.files,overlay=new Map(),priorOverlay=new Map();
 guard(Array.isArray(files)&&files.length>=4&&files.length<=10&&new Set(files.map(f=>f.path)).size===files.length&&allowed.every(p=>files.some(f=>f.path===p))&&aggregate.manifestSha256===sha(JSON.stringify(files.map(({content,...f})=>f))),'QA_AGGREGATE_MANIFEST_INVALID');
 for(const f of files){guard(plan.editablePaths.includes(f.path)&&f.path.endsWith('.css')&&sha(read(plan.targetBaseCommit,f.path))===f.originalSha256&&f.originalSha256===plan.fileHashes[f.path]&&typeof f.content==='string'&&sha(f.content)===f.sha256,'QA_SOURCE_HASH_MISMATCH');overlay.set(f.path,Buffer.from(f.content))}
 console.log('M2_AGGREGATE_BROWSER_INPUT=VERIFIED FILES='+files.length);
 const repairRequested=process.argv.slice(2).join(' ')==='--repair-original-parity';
 guard(process.argv.length===2||repairRequested,'QA_INVALID_ARGUMENT');
 let testedAggregate=aggregate;
 if(repairRequested){
  const {buildParityRepair}=require('./project-wallet-parity-repair.cjs');
  testedAggregate=buildParityRepair({aggregate,readOriginal:p=>read(aggregate.baseCommit,p).toString('utf8')});
  for(const [p,bytes] of overlay)priorOverlay.set(p,bytes);
  for(const f of testedAggregate.files)overlay.set(f.path,Buffer.from(f.content));
  const output=path.join(dir,'MC-003-M2-aggregate-parity-repair.json'),payload=JSON.stringify(testedAggregate);
  if(fs.existsSync(output))guard(sha(JSON.stringify(envelope(output)))===sha(payload),'PARITY_REPAIR_ALREADY_EXISTS_REVIEW');
  else fs.writeFileSync(output,JSON.stringify({payload,sha256:sha(payload)}),{flag:'wx',mode:0o600});
  console.log('M2_PARITY_REPAIR=READY FILES='+testedAggregate.files.length+' PARENT_UNCHANGED=YES');
 }
 let chromium;try{({chromium}=require('playwright'))}catch{throw Error('PLAYWRIGHT_NOT_INSTALLED')}
 let browser;try{browser=await chromium.launch({headless:true})}catch{throw Error('CHROMIUM_NOT_AVAILABLE')}
 const cache=new Map(),cases=[];
 async function run(width,height,profile,mode,candidate,prior=false){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,locale:'hu-HU',timezoneId:'Europe/Budapest',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
  const loaded=new Set();let pageErrors=0,blocked=0;
  try{
   await ctx.addInitScript(p=>{try{localStorage.setItem('hh-profile',p)}catch{}},profile);
   guard(typeof ctx.routeWebSocket==='function','WEBSOCKET_ISOLATION_UNAVAILABLE');
   await ctx.routeWebSocket('**/*',ws=>ws.close());
   await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url()),reject=()=>{blocked++;return r.abort()};
    if(u.origin!==origin||req.method()!=='GET'||!u.pathname.startsWith(prefix)||!['document','script','stylesheet','image','font','manifest'].includes(req.resourceType()))return reject();
    let p;try{p=decodeURIComponent(u.pathname.slice(prefix.length))}catch{return reject()}
    if(!/^(sh9|healthhub)\/[A-Za-z0-9_./ -]+$/.test(p)||p.split('/').some(s=>s==='.'||s==='..'||!s)||req.resourceType()==='document'&&p!==entry)return reject();
    const contentType=mime[path.extname(p).toLowerCase()];if(!contentType)return reject();
    try{
     let bytes=candidate?(prior?priorOverlay:overlay).get(p):null;
     if(!bytes){if(!cache.has(p))cache.set(p,read(plan.targetBaseCommit,p));bytes=cache.get(p)}
     if(candidate&&overlay.has(p))loaded.add(p);
     return r.fulfill({status:200,contentType,body:bytes});
    }catch{return reject()}
   });
   const page=await ctx.newPage();page.on('pageerror',()=>pageErrors++);
   await page.goto(origin+prefix+entry+'?shoTheme='+mode,{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForFunction(p=>document.documentElement.dataset.sh9GoldenProfile===p,profile,{timeout:10000});
   const keys=supp.tokens;
   if(candidate)guard(await page.evaluate(()=>typeof CSSScopeRule==='function'),'CSS_SCOPE_UNAVAILABLE');
   const probe=()=>page.evaluate(keys=>{
    const root=document.documentElement,s=getComputedStyle(root);
    const vals=Object.fromEntries(keys.map(k=>[k,s.getPropertyValue(k).trim()]));
    // Synthetic buttons exercise the exact candidate selectors in the real page cascade.
    // They never trigger Wallet handlers or access personal data.
    const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;visibility:hidden;pointer-events:none';
    host.innerHTML='<button class="sv-quick-pin-v13">QA</button><button class="sv-go-pin-v21">QA</button><section class="sv-cloud-v22" data-state="warning"><strong class="sv-cloud-title-v22">QA</strong><button class="sv-cloud-recheck-v22">QA</button></section>';
    document.body.append(host);
    const snap=sel=>{const el=host.querySelector(sel),c=getComputedStyle(el);return {color:c.color,backgroundColor:c.backgroundColor,backgroundImage:c.backgroundImage,borderColor:c.borderTopColor,fontSize:c.fontSize,fontWeight:c.fontWeight}};
    const styles=['.sv-quick-pin-v13','.sv-go-pin-v21','.sv-cloud-v22','.sv-cloud-title-v22','.sv-cloud-recheck-v22'].map(snap);host.remove();
    return {vals,styles,profile:root.dataset.sh9GoldenProfile,theme:root.dataset.shoQuietLuxury==='on',overflow:root.scrollWidth>innerWidth+2,profileButton:!!document.querySelector('#sh9LauncherProfileV1')};
   },keys);
   const actualProbe=()=>page.evaluate(()=>{
    // Exclude text/content from evidence. Record structural and computed-style differences only.
    const elementKey=el=>{const parts=[];while(el&&el!==document.body){let i=0;for(let p=el.previousElementSibling;p;p=p.previousElementSibling)i++;parts.unshift(el.tagName.toLowerCase()+':'+i);el=el.parentElement}return parts.join('/')};
    const properties=['display','visibility','position','color','backgroundColor','backgroundImage','borderTopColor','borderTopWidth','borderRadius','boxShadow','fontFamily','fontSize','fontWeight','lineHeight','paddingTop','paddingRight','paddingBottom','paddingLeft','gap','width','height','opacity','transform'];
    const visible=Array.from(document.querySelectorAll('body *')).filter(el=>el instanceof HTMLElement&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&!['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(el.tagName));
    return {count:visible.length,nodes:visible.slice(0,1200).map(el=>{const cs=getComputedStyle(el);return {key:elementKey(el),tag:el.tagName,id:el.id,classes:typeof el.className==='string'?el.className:'',styles:Object.fromEntries(properties.map(k=>[k,cs[k]]))}})};
   });
   await page.waitForLoadState('load',{timeout:45000});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   const initial=await probe();const actual=await actualProbe();
   const cssLoaded=await page.evaluate(paths=>{
    const sheets=Array.from(document.styleSheets);
    return paths.every(p=>{const s=sheets.find(x=>x.href&&new URL(x.href).pathname.endsWith('/'+p));try{return !!s&&s.cssRules.length>0}catch{return false}});
   },files.map(f=>f.path));
   let switched=null,rollback=null,rollbackActual=null;
   if(candidate&&mode==='quietLuxury'){
    const other=profile==='m'?'z':'m';
    try{await page.locator('#sh9LauncherProfileV1').click({timeout:5000});await page.waitForFunction(p=>document.documentElement.dataset.sh9GoldenProfile===p,other,{timeout:8000});switched=await probe();
     await page.locator('#sh9LauncherProfileV1').click({timeout:5000});await page.waitForFunction(p=>document.documentElement.dataset.sh9GoldenProfile===p,profile,{timeout:8000});
     await page.evaluate(()=>{if(!window.SHO_QUIET_LUXURY_V1?.setTheme)throw Error('theme setter unavailable');window.SHO_QUIET_LUXURY_V1.setTheme('original')});
     await page.waitForFunction(()=>document.documentElement.dataset.shoQuietLuxury!=='on',null,{timeout:5000});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));rollback=await probe();rollbackActual=await actualProbe();
    }catch{}
   }
   const normalized=x=>x.replace(/\s+/g,'').toLowerCase();
   // Only exact simple palette colors are compared textually; CSS may canonicalize gradient whitespace.
   const exact=(v,p)=>keys.filter(k=>/^#[0-9a-f]{6}$/i.test(manifest.profiles[p].tokens[k])).every(k=>normalized(v[k])===normalized(manifest.profiles[p].tokens[k]));
   const result={width,height,profile,mode,candidate,loaded:loaded.size,pageErrors,blocked,initial,switched,rollback,actual,rollbackActual,checks:candidate?{allFiles:loaded.size===files.length,allStylesheetsParsed:cssLoaded,visibleContent:actual.count>0,noPageErrors:pageErrors===0,profileControl:initial.profileButton,noOverflow:!initial.overflow,correctTheme:initial.theme===(mode==='quietLuxury'),...(mode==='quietLuxury'?{allTokens:keys.every(k=>!!initial.vals[k]),palette:exact(initial.vals,profile),profileSwitch:!!switched&&switched.profile!==profile&&exact(switched.vals,switched.profile)&&switched.styles[0].color!==initial.styles[0].color}: {})}:{}};
   return result;
  }finally{await ctx.close()}
 }
 function differences(base,other){
  if(!other)return {missingSnapshot:true};
  const b=new Map(base.nodes.map(n=>[n.key,n])),o=new Map(other.nodes.map(n=>[n.key,n]));
  let missing=0,added=0,changed=0;const examples=[],properties={};
  for(const [k,n] of b){
   const q=o.get(k);if(!q){missing++;continue}
   const diff=Object.keys(n.styles).filter(p=>n.styles[p]!==q.styles[p]);
   const structural=n.tag!==q.tag||n.id!==q.id||n.classes!==q.classes;
   if(!diff.length&&!structural)continue;
   changed++;
   for(const p of diff)properties[p]=(properties[p]||0)+1;
   if(examples.length<12)examples.push({key:k,tag:n.tag,structural,properties:diff,values:Object.fromEntries(diff.filter(p=>!['backgroundImage','fontFamily'].includes(p)).map(p=>[p,[n.styles[p],q.styles[p]]]))});
  }
  for(const k of o.keys())if(!b.has(k))added++;
  return {baselineCount:base.count,candidateCount:other.count,missing,added,changed,properties,examples};
 }
 try{
  for(const [w,h] of [[412,915],[768,1024],[1280,800]])for(const p of ['z','m']){
   const base=await run(w,h,p,'original',false),replica=await run(w,h,p,'original',false),original=await run(w,h,p,'original',true),quiet=await run(w,h,p,'quietLuxury',true);
   const parity=(a,b)=>!!a&&a.profile===b.profile&&a.theme===b.theme&&JSON.stringify(a.styles)===JSON.stringify(b.styles)&&JSON.stringify(a.vals)===JSON.stringify(b.vals);
   original.checks.originalVisualParity=parity(original.initial,base.initial);
   original.checks.originalPageStyleParity=JSON.stringify(original.actual)===JSON.stringify(base.actual);
   quiet.checks.liveThemeRollback=parity(quiet.rollback,base.initial);
   quiet.checks.originalPageRollbackParity=!!quiet.rollbackActual&&JSON.stringify(quiet.rollbackActual)===JSON.stringify(base.actual);
   if(repairRequested){
    const previousQuiet=await run(w,h,p,'quietLuxury',true,true);
    const priorReplica=await run(w,h,p,'quietLuxury',true,true);
    const stable=parity(previousQuiet.initial,priorReplica.initial)&&JSON.stringify(previousQuiet.actual)===JSON.stringify(priorReplica.actual)&&priorReplica.pageErrors===0;
    quiet.checks.priorQuietRepeatability=stable;
    quiet.checks.quietLuxuryPreserved=parity(quiet.initial,previousQuiet.initial)&&JSON.stringify(quiet.actual)===JSON.stringify(previousQuiet.actual)&&previousQuiet.pageErrors===0;
    if(!quiet.checks.quietLuxuryPreserved||!stable)console.log('QUIET_PARITY_DIAGNOSTIC='+JSON.stringify({width:w,height:h,profile:p,priorStable:stable,probeEqual:parity(quiet.initial,previousQuiet.initial),prior:stable?null:differences(previousQuiet.actual,priorReplica.actual),candidate:differences(previousQuiet.actual,quiet.actual)}));
   }
   const baselineStable=JSON.stringify(base.actual)===JSON.stringify(replica.actual);
   console.log('WALLET_PARITY_DIAGNOSTIC='+JSON.stringify({width:w,height:h,profile:p,baselineStable,baseline:baselineStable?null:differences(base.actual,replica.actual),original:differences(base.actual,original.actual),rollback:differences(base.actual,quiet.rollbackActual)}));
   for(const c of [original,quiet]){
    c.checks.baselineRepeatability=baselineStable;
    const failed=Object.entries(c.checks).filter(([,v])=>!v).map(([k])=>k);
    cases.push({width:w,height:h,profile:p,mode:c.mode,checks:c.checks,pageErrors:c.pageErrors,blocked:c.blocked,parityDiagnostic:differences(base.actual,c.mode==='original'?c.actual:c.rollbackActual)});
    console.log('WALLET_BROWSER_CASE='+w+'x'+h+' PROFILE='+p+' THEME='+c.mode+' FAILED='+(failed.join(',')||'NONE')+' PAGE_ERRORS='+c.pageErrors);
   }
  }
 }finally{await browser.close()}
 const failures=cases.reduce((n,c)=>n+Object.values(c.checks).filter(v=>!v).length,0);
 const report={version:1,requestId:'MC-003',kind:repairRequested?'M2-aggregate-parity-repair-browser-qa':'M2-aggregate-browser-qa',baseCommit:aggregate.baseCommit,executionDigest:aggregate.executionDigest,registryDigest:aggregate.registryDigest,manifestSha256:testedAggregate.manifestSha256,aggregateSha256:sha(JSON.stringify(testedAggregate)),parentAggregateSha256:sha(JSON.stringify(aggregate)),continuationSha256:aggregate.continuationSha256,cases,failures,offlineOnly:true,releaseAuthorized:false,productionWrites:false};
 const reportPath=path.join(dir,(repairRequested?'MC-003-M2-aggregate-parity-repair-browser-qa-':'MC-003-M2-aggregate-browser-qa-')+Date.now()+'.json'),payload=JSON.stringify(report);
 fs.writeFileSync(reportPath,JSON.stringify({payload,sha256:sha(payload)}),{flag:'wx',mode:0o600});
 console.log('MC-003 M2_AGGREGATE_BROWSER_QA='+(failures?'FAIL':'PASS')+' CASES='+cases.length+' FAILED_CHECKS='+failures+' RELEASE=NOT_AUTHORIZED');
 console.log('OFFLINE_ONLY=YES LIVE_WALLET_ACTIONS=NOT_TESTED PRODUCTION_WRITES=NO AI_CALLS=NOT_STARTED');
 if(failures)process.exitCode=1;
}
main().catch(e=>{console.error('WALLET_BROWSER_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'BROWSER_QA_UNAVAILABLE'));process.exitCode=1});
