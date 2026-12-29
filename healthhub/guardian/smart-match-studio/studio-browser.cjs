/* Real browser smoke against the official committed BKK data, isolated Studio. */
const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require("../smart-260-connect/node_modules/playwright-core");
const root=path.resolve(__dirname,"../../.."),prefix="/berlet-app/";
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".json":"application/json",".webp":"image/webp",".svg":"image/svg+xml"};
const manifest=JSON.parse(fs.readFileSync(path.join(root,"healthhub/guardian/bkk-timetable-v1172/manifest.json")));
const network=JSON.parse(fs.readFileSync(path.join(root,"healthhub/guardian/bkk-network-v806.json")));
const now=Math.max(Date.parse(manifest.generatedAt),Date.parse(network.generatedAt))+60000;
const server=http.createServer((req,res)=>{
 try{
  const u=new URL(req.url,"http://127.0.0.1");
  if(!u.pathname.startsWith(prefix)){res.writeHead(404);res.end();return}
  let file=path.resolve(root,decodeURIComponent(u.pathname.slice(prefix.length)));
  if(!file.startsWith(root+path.sep))throw Error("path");
  if(fs.statSync(file).isDirectory())file=path.join(file,"index.html");
  res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});fs.createReadStream(file).pipe(res);
 }catch(_){res.writeHead(404);res.end()}
});
async function run(browser,base,device,profile){
 const context=await browser.newContext({viewport:device==="mobile"?{width:412,height:915}:{width:1280,height:800},serviceWorkers:"block"});
 const code=profile==="monika"?"m":"z";
 await context.addInitScript(({now,code})=>{Date.now=()=>now;if(!localStorage.getItem("hh-profile"))localStorage.setItem("hh-profile",code)},{now,code});
 await context.addInitScript(()=>{localStorage.setItem("hh-guardian-family-auth-v785","mock-session");const c=document.createElement("canvas");c.width=3;c.height=1;const image=c.toDataURL("image/webp");const keys=["home-office","office-home","home-family","family-home","office-party","party-home"];window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:"test"}}}),getUser:async()=>({data:{user:{id:"family-test"}}}),stopAutoRefresh(){}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{payload:{version:1,images:Object.fromEntries(keys.map(k=>[k,image]))}}})})})})})}});
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const url=base+"healthhub/guardian/smart-match-studio/";
 try{
  await page.goto(url+"?profile="+code+"&returnId="+(code==="m"?"monika-260":"zsolt-home-to-david-anna"));
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("BKK-forrás ellenőrizve"));
  assert.equal(await page.locator("html").getAttribute("data-profile"),code);
  await page.waitForFunction(()=>document.querySelector("#centralHeroStatus").textContent.includes("Központi HD képcsomag aktív"));
  assert.equal(await page.locator("#partyPanel").isVisible(),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.equal(await page.locator("#heroTabs button").count(),code==="m"?8:6);
  assert.ok(await page.locator("#heroTabs").evaluate(el=>el.scrollWidth>el.clientWidth));
  assert.ok(await page.locator("#heroTabs img").first().getAttribute("src"));
  async function checkCarouselHeight(oldMin){
   const size=await page.locator("#heroTabs button").first().evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,fit:getComputedStyle(el.querySelector("img")).objectFit}));
   assert.ok(Math.abs(size.height-2*Math.max(oldMin,size.width/3))<=2,"Double-height carousel: "+JSON.stringify(size));
   assert.equal(size.fit,code==="m"?"cover":"contain");
   if(code==="m"){
    const images=await page.locator("#heroTabs button").evaluateAll(els=>els.slice(0,4).map(el=>{
     const im=el.querySelector("img"),r=im.getBoundingClientRect(),b=el.getBoundingClientRect(),style=getComputedStyle(im);
     return {id:el.dataset.id,fit:style.objectFit,w:r.width,h:r.height,cardHeight:b.height};
    }));
    for(const im of images.slice(0,2)){assert.equal(im.fit,"cover");assert.ok(Math.abs(im.h-Math.min(im.w/2,im.cardHeight))<=2,"Proportional commute fit: "+JSON.stringify(im));}
    for(const im of images.slice(2)){assert.equal(im.fit,"contain");}
   }
  }
  await checkCarouselHeight(100);
  const familyPrefix=code==="m"?"family":"zsolt";
  async function checkFamilyII(){
   const ids=await page.locator("#heroTabs button").evaluateAll(els=>els.map(el=>el.dataset.id));
   assert.deepEqual(ids.slice(2,6),["home-to-david-anna-ii","home-to-david-anna","david-anna-to-home-ii","david-anna-to-home"].map(s=>familyPrefix+"-"+s));
   for(const [suffix,base,sequence] of [["home-to-david-anna-ii","home-to-david-anna","260 → 1 → 2B"],["david-anna-to-home-ii","david-anna-to-home","2B → 1 → 260"]]){
    const card=page.locator('#heroTabs button[data-id="'+familyPrefix+"-"+suffix+'"]');
    assert.equal(await card.count(),1);
    assert.ok((await card.getAttribute("aria-label")).includes("#1 · "+sequence));
    assert.ok((await page.locator('#heroTabs button[data-id="'+familyPrefix+"-"+base+'"]').getAttribute("aria-label")).includes("#2 · "));
    assert.equal(await card.locator("img").getAttribute("src"),await page.locator('#heroTabs button[data-id="'+familyPrefix+"-"+base+'"] img').getAttribute("src"));
   }
  }
  await checkFamilyII();
  assert.equal(await page.locator("#heroTabs button").nth(2).getAttribute("data-id"),familyPrefix+"-home-to-david-anna-ii");
  assert.match(await page.locator("#back").getAttribute("href"),/pinned=1/);
  assert.doesNotMatch(await page.locator("#legacyEdit").getAttribute("href"),/pinned=1/);
  await page.locator("#newSchema").click();
  assert.equal(await page.locator("#studioManagementDialog").isVisible(),true);
  await page.locator("#name").fill("Studio teszt");await page.locator("#origin").fill("Otthon");await page.locator("#destination").fill("Bécsi út");
  await page.getByLabel("1. BKK-megálló",{exact:true}).fill("Kocsis Sándor út");await page.getByLabel("2. BKK-megálló",{exact:true}).fill("Bécsi út / Vörösvári út");
  await page.locator("#resolve").click();
  async function pick(host){
   const selects=page.locator(host+" select");
   for(let i=0;i<await selects.count();i++){
    const select=selects.nth(i),options=await select.locator("option").evaluateAll(els=>els.map(e=>({label:e.textContent,value:e.value})));
    const o=options.find(x=>x.label.startsWith("260 · bus"));assert.ok(o);await select.selectOption(o.value);
   }
  }
  await pick("#choices");
  await page.locator("#share").check();await page.locator("#review").click();await pick("#reverseChoices");await page.locator("#review").click();
  await page.locator("#save").waitFor();assert.equal(await page.locator("#save").isEnabled(),true);
  await page.locator("#save").click();
  await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("Mentve a Studio sématárba"),null,{timeout:90000});
  const data=await page.evaluate(()=>JSON.parse(localStorage.getItem("sho-smart-match-studio-library-v1")));
  assert.equal(data.schemas.length,2);assert.ok(data.schemas.every(s=>s.owner===profile&&s.shared&&s.legs[0].line==="260"));
  assert.deepEqual(data.active,{monika:null,zsolt:null});
  const legacy=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("sh9-smart-match-active-pin")||k.startsWith("sh9-smart-match-templates")));
  assert.deepEqual(legacy,[]);
  await page.evaluate(other=>localStorage.setItem("hh-profile",other),code==="m"?"z":"m");
  await page.goto(url+"?profile="+(code==="m"?"z":"m"));
  await page.waitForFunction(()=>document.querySelectorAll("#library .entry").length===2);
  assert.equal(await page.locator("#library .entry-actions").count(),0);
  if(code==="m"){
   await page.evaluate(()=>localStorage.setItem("hh-profile","m"));await page.goto(url+"?profile=m&returnId=monika-260");await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("BKK-forrás ellenőrizve"));
   const before=await page.evaluate(()=>localStorage.getItem("sho-smart-match-studio-library-v1"));
   const sample=await page.evaluate(()=>{const c=document.createElement("canvas");c.width=3;c.height=1;return c.toDataURL("image/webp")});
   const keys=["home-office","office-home","home-family","family-home","office-party","party-home"];
   await page.locator("#newSchema").click();
   await page.locator(".hero-settings summary").click();await page.locator("#heroPackFile").setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({version:1,images:Object.fromEntries(keys.map(k=>[k,sample]))}))});
   await page.waitForFunction(()=>document.querySelector("#routeHero").dataset.private==="true");
   assert.equal(await page.evaluate(()=>localStorage.getItem("sho-smart-match-studio-library-v1")),before);
   await page.reload();await page.waitForFunction(()=>document.querySelector("#routeHero").dataset.private==="true");
   await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("BKK-forrás ellenőrizve"));
   await page.evaluate(()=>document.querySelector("#saveParty").click());await page.waitForFunction(()=>document.querySelector("#partyStatus").textContent.includes("Party-sémák mentve"),null,{timeout:90000});
   const after=await page.evaluate(()=>JSON.parse(localStorage.getItem("sho-smart-match-studio-library-v1")));
   assert.equal(after.schemas.length,4);assert.deepEqual(after.schemas.slice(0,2),JSON.parse(before).schemas);assert.deepEqual(after.active,JSON.parse(before).active);
   await page.evaluate(()=>document.querySelector("#saveParty").click());await page.waitForFunction(()=>document.querySelector("#partyStatus").textContent.includes("Nem történt felülírás"));
  }
  await page.evaluate(code=>{localStorage.setItem("hh-profile",code);localStorage.setItem("sho-family-guard-theme-v1","original")},code);
  await page.goto(url+"?profile="+code);await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("BKK-forrás ellenőrizve"));assert.equal(await page.locator("html").getAttribute("data-studio-theme"),"original");
  await page.route("**/smart-260-connect/?*",route=>route.fulfill({contentType:"text/html",body:"<html><body>Tracker test handoff</body></html>"}));
  await page.locator('#heroTabs button[data-id="'+familyPrefix+'-home-to-david-anna"]').click();await page.waitForURL("**/smart-260-connect/?*");
  const handoff=new URL(page.url()),intent=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("sho-studio-route-select-v1")));
  assert.equal(handoff.searchParams.get("pinned"),"1");assert.equal(handoff.searchParams.get("id"),code==="m"?"family-home-to-david-anna":"zsolt-home-to-david-anna");assert.equal(intent.nonce,handoff.searchParams.get("studioSelect"));assert.equal(intent.id,handoff.searchParams.get("id"));assert.equal(intent.profile,profile);
  await page.unroute("**/smart-260-connect/?*");
  await page.route("**/healthhub/guardian/?*",route=>route.fulfill({contentType:"text/html",body:"<html><body>Family Guard return</body></html>"}));
  await page.goto(url+"?profile="+code+"&from=guardian");await page.waitForFunction(()=>document.querySelector("#status").textContent.includes("BKK-forrás ellenőrizve"));
  assert.equal(await page.locator(".editor-panel").isVisible(),false);
  await checkCarouselHeight(110);
  await checkFamilyII();
  const target=code==="m"?"family-home-to-david-anna":"zsolt-home-to-david-anna";
  await page.locator('#heroTabs button[data-id="'+target+'"]').click();await page.waitForURL("**/healthhub/guardian/?*");
  assert.equal(await page.evaluate(p=>localStorage.getItem("sh9-smart-match-active-pin-v1-"+p),code),target);
  assert.deepEqual(errors,[]);
  console.log("STUDIO-BROWSER-PASS",device,profile,"real BKK save, reverse, sharing, legacy untouched");
 }finally{await context.close()}
}
async function runCopy(browser,base){
 const context=await browser.newContext({viewport:{width:412,height:915},serviceWorkers:"block"});
 const M="sh9-smart-match-templates-v1-m",Z="sh9-smart-match-templates-v1-z",MP="sh9-smart-match-active-pin-v1-m",ZP="sh9-smart-match-active-pin-v1-z";
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 const url=base+"healthhub/guardian/smart-match-studio/";
 try{
  await page.goto(url+"legacy-route-copy.html");
  await page.evaluate(({M,Z,MP,ZP})=>{localStorage.setItem("hh-profile","m");localStorage.setItem(M,"[]");localStorage.setItem(Z,"[]");localStorage.setItem(MP,"monika-260");localStorage.setItem(ZP,"zsolt-home-to-morgan-stanley")},{M,Z,MP,ZP});
  await page.reload();
  const before=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await page.locator("#previewCopy").click();
  assert.match(await page.locator("#copyStatus").textContent(),/2 új/);
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before);
  page.once("dialog",d=>d.dismiss());await page.locator("#commitCopy").click();
  assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort())),before);
  page.once("dialog",d=>d.accept());await page.locator("#commitCopy").click();
  await page.waitForFunction(()=>document.querySelector("#copyStatus").textContent.includes("2 útvonal másolva"));
  const after=await page.evaluate(({M,Z,MP,ZP})=>({m:localStorage.getItem(M),z:JSON.parse(localStorage.getItem(Z)),mp:localStorage.getItem(MP),zp:localStorage.getItem(ZP),other:JSON.stringify(Object.entries(localStorage).filter(([k])=>k!==Z).sort())}),{M,Z,MP,ZP});
  assert.equal(after.m,"[]");assert.equal(after.mp,"monika-260");assert.equal(after.zp,"zsolt-home-to-morgan-stanley");
  assert.equal(after.other,JSON.stringify(JSON.parse(before).filter(([k])=>k!==Z)));
  assert.deepEqual(after.z.map(x=>x.id).sort(),["monika-260","monika-home-to-office"]);
  assert.ok(after.z.every(x=>x.profile==="zsolt"&&!x.pinned));
  await page.locator("#previewCopy").click();assert.equal(await page.locator("#commitCopy").isEnabled(),false);
  await page.evaluate(()=>localStorage.setItem("hh-profile","z"));
  await page.reload();assert.equal(await page.locator("#previewCopy").isEnabled(),false);
  await page.goto(url+"?profile=z&from=guardian");
  assert.equal(await page.locator('#heroTabs button[data-id="monika-260"]').count(),1);
  assert.equal(await page.locator('#heroTabs button[data-id="monika-home-to-office"]').count(),1);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),ZP),"zsolt-home-to-morgan-stanley");
  assert.deepEqual(errors,[]);
  console.log("STUDIO-COPY-BROWSER-PASS", "preview, cancel, copy, idempotency, independent pins, Zsolt selector");
 }finally{await context.close()}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:["--no-sandbox"]});
  const base="http://127.0.0.1:"+server.address().port+prefix;
  await runCopy(browser,base);
  await run(browser,base,"mobile","monika");await run(browser,base,"desktop","zsolt");
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
