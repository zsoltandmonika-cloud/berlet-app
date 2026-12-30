// Real Chromium with synthetic microphone; no provider or production network.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright-core');
const files=new Set(['voice-input-device-qa-v1.html','voice-input-device-qa-v1.mjs','voice-input-capture-v1.mjs','voice-input-pcm-worklet-v1.js']);
(async()=>{
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
  if(!files.has(name)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
  res.end(fs.readFileSync(path.join(__dirname,name)));
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 const wavDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'sho-voice-qa-'));
 const wav=path.join(wavDir,'signal.wav');
 // Deterministic non-silent local test signal; no recorded voice.
 const rate=48000,n=rate*10,buf=Buffer.alloc(44+n*2);
 buf.write('RIFF',0);buf.writeUInt32LE(buf.length-8,4);buf.write('WAVEfmt ',8);
 buf.writeUInt32LE(16,16);buf.writeUInt16LE(1,20);buf.writeUInt16LE(1,22);
 buf.writeUInt32LE(rate,24);buf.writeUInt32LE(rate*2,28);buf.writeUInt16LE(2,32);
 buf.writeUInt16LE(16,34);buf.write('data',36);buf.writeUInt32LE(n*2,40);
 for(let i=0;i<n;i++)buf.writeInt16LE(Math.round(10000*Math.sin(i*2*Math.PI*440/rate)),44+i*2);
 fs.writeFileSync(wav,buf);
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav]});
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
  await page.waitForFunction(()=>['pass','no-signal','error'].includes(document.getElementById('state').dataset.phase));
  assert.equal(await page.locator('#state').getAttribute('data-phase'),'pass',JSON.stringify({state:await page.locator('#state').textContent(),bytes:await page.locator('#bytes').textContent(),peak:await page.locator('#peak').textContent()}));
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
  // Serve the same four static files in memory; no requests to external hosts.
  const httpsPage=await context.newPage();
  const allowedOrigin='https://zsoltandmonika-cloud.github.io';
  const approvedPath='/berlet-app/sh9/voice-lab/voice-input-device-qa-v1.html';
  await httpsPage.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url()),name=u.pathname.split('/').pop();
   if(![allowedOrigin,'https://unapproved.invalid'].includes(u.origin)||req.method()!=='GET'||!files.has(name))return route.abort();
   return route.fulfill({status:200,contentType:name.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8',body:fs.readFileSync(path.join(__dirname,name))});
  });
  await httpsPage.goto(allowedOrigin+approvedPath);
  await httpsPage.locator('#state[data-phase=idle]').waitFor();
  await httpsPage.locator('#start').click();
  await httpsPage.locator('#state[data-phase=recording]').waitFor();
  await httpsPage.waitForFunction(()=>Number(document.getElementById('bytes').textContent)>=9600);
  await httpsPage.locator('#stop').click();
  await httpsPage.locator('#state[data-phase=pass]').waitFor();
  await httpsPage.goto(allowedOrigin+'/other/voice-input-device-qa-v1.html');
  await httpsPage.locator('#state[data-phase=blocked]').waitFor();
  assert.ok(await httpsPage.locator('#start').isDisabled());
  await httpsPage.goto('https://unapproved.invalid'+approvedPath);
  await httpsPage.locator('#state[data-phase=blocked]').waitFor();
  assert.ok(await httpsPage.locator('#start').isDisabled());
  await httpsPage.close();
  console.log('PASS: exact approved HTTPS route captures PCM; other origins and paths remain blocked.');
  console.log('PASS: Chromium synthetic PCM capture, stop, cancel, microphone release, no upload.');
 }finally{await browser?.close();await new Promise(r=>server.close(r));fs.rmSync(wavDir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
