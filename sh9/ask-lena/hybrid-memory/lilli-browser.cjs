// Real browser, synthetic current-session identity and API. All external traffic blocked.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/ask-lena/';
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 try{
 for(const view of [{profile:'z',width:1440,height:900},{profile:'z',width:412,height:892},{profile:'z',width:412,height:892,streaming:true},{profile:'m',width:412,height:892}]){
 const p=view.profile==='m'?'monika':'zsolt';
 const ctx=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.width===412,hasTouch:view.width===412,serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const u=r.request().url();
  if(u===root+'index.html'||u===root+'index.html?signaturePilot=1&v=voice3')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  for(const name of ['sho-continuous-readback-v1.js','sho-stream-readback-v3.js'])if(u.startsWith(root.replace('ask-lena/','shared/')+name+'?'))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(__dirname,'../../shared',name),'utf8')});
  for(const name of ['context.mjs','lilli-turn.mjs'])if(u===root+'hybrid-memory/'+name)return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(__dirname,name),'utf8')});
  if(u.includes('/central-vault/config.js'))return r.fulfill({contentType:'application/javascript',body:"window.HH_CENTRAL_VAULT={supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'QA_ONLY'};"});
  if(u.includes('/supabase.min.js'))return r.fulfill({contentType:'application/javascript',body:
   "window.supabase={createClient:()=>({from:(table)=>{const eq={};const q={select:()=>q,eq:(k,v)=>(eq[k]=v,q),limit:async()=>{window.__qa.reads.push({table,eq});if(table==='hh_profile_access')return {data:window.__qa.granted?[{profile_key:eq.profile_key}]:[]};return {data:window.__qa.rows.filter(r=>r.profile_key===eq.profile_key&&r.record_key===eq.record_key)}} ,abortSignal:async()=>({data:[]})};return q},auth:{getSession:async()=>({data:{session:window.__qa.session}}),onAuthStateChange:fn=>(window.__qa.authChange=fn,{data:{subscription:{unsubscribe(){}}}})}})};"});
  return r.abort();
 });
 await page.addInitScript(()=>{
  window.__qa={session:{access_token:'QA_ONLY',user:{id:'qa-only-user'}},granted:true,reads:[],rows:[],asks:[],writes:[]};
  window.__qa.speech=[];
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{speaking:false,pending:false,speak(u){window.__qa.speech.push({text:u.text,lang:u.lang});this.speaking=true;},cancel(){this.speaking=false;},getVoices(){return []}}});
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  const real=window.fetch;
  window.fetch=async (url,options={})=>{
   if(!String(url).includes('/functions/v1/'))return real(url,options);
   const d=JSON.parse(options.body||'{}');
   if(['init','status'].includes(d.action))return Response.json({ready:true,spent:0,pics:{}});
   if(d.action==='history_list')return Response.json({ok:true,rows:[]});
   if(d.action!=='ask')return Response.json({error:'fixture only'},{status:400});
   window.__qa.asks.push(d);
   const q=String(d.question).split('\n\n[Asszisztensi')[0];
   if(q.startsWith('Közös SHO projektmemória: ')){
    window.__qa.writes.push(d);
    const [key,note]=q.slice('Közös SHO projektmemória: '.length).split(' | ');
    const row={profile_key:d.profile==='m'?'monika':'zsolt',record_key:'pm-sync-'+key,category:'project',summary:note};
    window.__qa.rows=window.__qa.rows.filter(r=>r.profile_key!==row.profile_key||r.record_key!==row.record_key).concat(row);
    return Response.json({answer:'QA mentve.',engine:'Shared Project Memory',topic:'luxury',privateMode:true,validation:'not_needed'});
   }
   const frames=[{type:'final',data:{ready:true,spent:0,answer:'QA befejezett válasz.',engine:'Hybrid ULC',topic:'luxury',privateMode:true,validation:'not_needed',media:[],mediaPending:false}},{type:'ulc_done',spent:0,media:[],relatedSources:[]}];
   return new Response(frames.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
  };
 });
 await page.goto(root+'index.html'+(view.streaming?'?signaturePilot=1&v=voice3':'')+'#'+view.profile,{waitUntil:'domcontentloaded'});
 await page.locator('#draft').waitFor({state:'visible',timeout:10000});
 await page.waitForFunction(()=>typeof recallOwner==='string'&&recallOwner==='qa-only-user');
 const send=async q=>{await page.locator('#draft').fill(q);await page.locator('#ask').click();await page.waitForFunction(()=>!busy&&document.getElementById('draft').value==='');};
 await page.waitForFunction(()=>ready===true);
 if(view.streaming){
  assert.equal(await page.evaluate(()=>typeof window.shoSignatureReadback?.stop),'function');
  await send('QA nyilvános keresési próba');
  assert.equal(await page.evaluate(()=>window.__qa.asks.length),1,'streaming must not prevent search');
  assert.match(await page.locator('#replyBody').textContent(),/QA befejezett válasz/);
 }
 if(!view.streaming&&view.width===412){
  await send('QA mobil felolvasási próba');
  assert.equal(await page.locator('#answerSources').isVisible(),false,'fixture has no sources');
  await page.locator('#speak').waitFor({state:'visible',timeout:5000});
  assert.equal(await page.locator('.voiceField > #speak').count(),1,'single speaker inside input');
  assert.equal(await page.locator('#answerActions #speak').count(),0,'no duplicate action');
  const bounds=await page.locator('#speak').evaluate(b=>{const r=b.getBoundingClientRect(),d=document.getElementById('draft').getBoundingClientRect(),m=document.getElementById('mic').getBoundingClientRect();return {inside:r.left>=d.left&&r.right<=d.right&&r.top>=d.top&&r.bottom<=d.bottom,overlap:r.right>m.left&&m.width>0}});
  assert.equal(bounds.inside,true,'speaker fits inside input');assert.equal(bounds.overlap,false,'speaker does not overlap microphone');
  await page.locator('#speak').click();
  assert.equal(await page.evaluate(()=>window.__qa.speech.at(-1)?.text),'QA befejezett válasz.');
  assert.equal(await page.locator('#speak').textContent(),'Leállítás');
  await page.locator('#speak').click();
  assert.equal(await page.locator('#speak').textContent(),'Felolvasás');
 }
 const candidate=page.locator('[data-lilli-memory-review]');
 await send('Lilli memória be');
 await send('A Léna válaszai legyenek rövidek.');
 await candidate.waitFor({state:'visible',timeout:8000});
 assert.equal(await page.evaluate(()=>window.__qa.writes.length),0,'never auto-write');
 assert.equal(await page.evaluate(expected=>window.__qa.reads.some(r=>r.table==='hh_profile_access'&&r.eq.profile_key===expected),p),true);
 await candidate.getByRole('button',{name:'Mentés előkészítése'}).click();
 assert.match(await page.locator('#draft').inputValue(),/^Közös SHO projektmemória: lilli-pref-length \|/);
 assert.equal(await page.evaluate(()=>window.__qa.writes.length),0,'preparation not a write');
 await page.locator('#ask').click();await page.waitForFunction(()=>!busy&&window.__qa.writes.length===1);
 await send('A Léna válaszai legyenek rövidek.');
 await page.waitForFunction(()=>window.__qa.reads.filter(r=>r.table==='sho_shared_knowledge_v1').length>=2);
 assert.equal(await candidate.count(),0,'duplicate suppressed');
 await send('A Léna válaszai legyenek részletesek.');
 await candidate.waitFor({state:'visible'});
 assert.match(await candidate.textContent(),/Korábbi beállítás/);
 await candidate.getByRole('button',{name:'Kihagyás'}).click();
 assert.equal(await page.evaluate(()=>window.__qa.writes.length),1,'dismiss never writes');
 await page.evaluate(()=>{window.__qa.granted=false});
 await send('A Léna válaszoljon angolul.');
 await page.waitForFunction(()=>window.__qa.reads.filter(r=>r.table==='hh_profile_access').length>=4);
 assert.equal(await candidate.count(),0,'denied grant not shown');
 await page.evaluate(()=>{window.__qa.granted=true});
 await send('A Léna válaszoljon magyarul.');
 await candidate.waitFor({state:'visible'});
 await candidate.getByRole('button',{name:'Mentés előkészítése'}).click();
 await page.evaluate(()=>{window.__qa.session={access_token:'QA_ONLY',user:{id:'qa-other-user'}};window.__qa.authChange('SIGNED_IN',window.__qa.session)});
 await page.waitForFunction(()=>document.getElementById('draft').value==='');
 assert.equal(await candidate.count(),0,'account switch clears proposed memory');
 assert.equal(await page.evaluate(()=>window.__qa.writes.length),1);
 assert.deepEqual(errors,[]);
 results.push({profile:p,review:true,duplicate:true,update:true,denied:true,accountSwitch:true,extraPaidCalls:0});
 await ctx.close();
 }
 console.log(JSON.stringify(results));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
