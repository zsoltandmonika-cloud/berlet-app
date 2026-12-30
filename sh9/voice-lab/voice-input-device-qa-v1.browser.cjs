// Real Chromium with synthetic microphone; no provider or production network.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const files=new Set(['voice-input-device-qa-v1.html','voice-input-device-qa-v1.mjs','voice-input-capture-v1.mjs','voice-input-pcm-worklet-v1.js']);
(async()=>{
 const server=http.createServer((req,res)=>{
  const name=req.url.slice(1);
  if(!files.has(name)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
  res.end(fs.readFileSync(path.join(__dirname,name)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const context=await browser.newContext({permissions:['microphone']});
  const root='http://127.0.0.1:'+server.address().port;
  const page=await context.newPage();const unexpected=[];
  await page.route('**/*',route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.origin!==root||request.method()!=='GET'||(!files.has(url.pathname.slice(1))&&url.pathname!=='/favicon.ico')){unexpected.push(request.method());return route.abort()}
   return route.continue();
  });
  await page.addInitScript(()=>{
   window.testTracks=[];const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia=async (...args)=>{const s=await original(...args);window.testTracks.push(...s.getTracks());return s};
  });
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'/voice-input-device-qa-v1.html');
  await page.locator('#state[data-phase=idle]').waitFor();
  await page.locator('#start').click();
  await page.locator('#state[data-phase=recording]').waitFor();
  await page.waitForFunction(()=>Number(document.getElementById('bytes').textContent)>=9600);
  await page.locator('#stop').click();
  await page.locator('#state[data-phase=pass]').waitFor();
  assert.ok(Number(await page.locator('#peak').textContent())>0);
  assert.ok(await page.evaluate(()=>window.testTracks.length>0&&window.testTracks.every(t=>t.readyState==='ended')));
  await page.locator('#start').click();
  await page.locator('#state[data-phase=recording]').waitFor();
  await page.waitForFunction(()=>Number(document.getElementById('bytes').textContent)>0);
  await page.locator('#cancel').click();
  await page.locator('#state[data-phase=cancelled]').waitFor();
  assert.equal(await page.locator('#bytes').textContent(),'0');
  assert.ok(await page.evaluate(()=>window.testTracks.length>=2&&window.testTracks.every(t=>t.readyState==='ended')));
  assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
  console.log('PASS: Chromium synthetic PCM capture, stop, cancel, microphone release, no upload.');
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
