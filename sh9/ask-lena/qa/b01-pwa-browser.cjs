// Real browser regression, production HTML, entirely synthetic auth/API.
// The browser route denies all unexpected network calls. No real credentials or paid AI.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const variants=['cognitive-max.html','hybrid-v15-test.html','index.html'];
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf2kAAAAASUVORK5CYII=','base64');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 const results=[];
 try{
 for(const variant of variants)for(const view of [{name:'desktop',width:1440,height:900,profile:'z'},{name:'mobile',width:412,height:892,profile:'m'}]){
  const pilot=variant==='hybrid-v15-test.html',ulc=variant==='index.html',html=fs.readFileSync(path.join(__dirname,'../'+variant),'utf8'),base='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/ask-lena/'+variant;
  const context=await browser.newContext({viewport:{width:view.width,height:view.height},isMobile:view.name==='mobile',hasTouch:view.name==='mobile',serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],consoleErrors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});
  await page.route('**/*',async route=>{
   const url=route.request().url();
   if(url===base||url===base+'?admin=1')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.includes('/central-vault/config.js'))return route.fulfill({contentType:'application/javascript',body:"window.HH_CENTRAL_VAULT={supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'QA_ONLY'};"});
   if(url.includes('/supabase.min.js'))return route.fulfill({contentType:'application/javascript',body:"window.supabase={createClient:()=>({from:()=>({select:()=>({abortSignal:async()=>({data:[{profile_key:'monika'},{profile_key:'zsolt'}]})})}),auth:{getSession:async()=>({data:{session:{access_token:'QA_ONLY',user:{id:'qa-only-user'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}})};"});
   if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/png',body:png});
   return route.abort();
  });
  await page.addInitScript(()=>{
   const realFetch=window.fetch;
   const fixture={url:'https://example.com/product',title:'QA korai találat',snippet:'QA forrás, nem élő állítás.'};
   const image={image:'https://example.com/photo.png',source:'https://example.com/product',label:'QA kép'};
   window.__qa={asks:0,cancelled:0,reports:[],negotiated:0,lateSent:0,imageCalls:0,commonsCalls:0,memoryCalls:[],historyCalls:[],historyRows:[{id:'00000000-0000-4000-8000-000000000001',question:'QA másik eszköz keresése',created_at:'2026-01-01T00:00:00Z'},{id:'00000000-0000-4000-8000-000000000002',question:'Mónika személyes adata',created_at:'2026-01-01T00:00:00Z'}]};
   window.fetch=async (url,options={})=>{
    if(String(url).startsWith('https://commons.wikimedia.org/w/api.php?')){
     window.__qa.commonsCalls++;
     const query=new URL(url).searchParams.get('gsrsearch');
     window.__qa.lastCommonsSubject=query;
     const pages=Array.from({length:10},(_,i)=>({title:'File:Edmonton landmark '+i+'.jpg',imageinfo:[{thumburl:'https://example.com/edmonton-'+i+'.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Edmonton_'+i+'.jpg',mime:'image/jpeg'}]}));
     pages.push(pages[0],{title:'File:Edmonton unsafe.jpg',imageinfo:[{thumburl:'https://127.0.0.1/unsafe.jpg',descriptionurl:'https://example.com/source',mime:'image/jpeg'}]});
     return Response.json({query:{pages}});
    }
    if(String(url).includes('/rest/v1/sho_lena_public_history_v1?')){
     const q=new URL(url).searchParams,expected=location.hash==='#m'?'monika':'zsolt';
     if(q.get('owner_user_id')!=='eq.qa-only-user'||q.get('profile_key')!=='eq.'+expected||options.headers?.Authorization!=='Bearer QA_ONLY'||options.method!=='GET'||options.cache!=='no-store')return Response.json({error:'fixture scope mismatch'},{status:403});
     (window.__qa.archiveReads||=[]).push(Object.fromEntries(q));
     let rows=window.__qa.historyRows.map(x=>({...x,owner_user_id:'qa-only-user',profile_key:expected}));
     if(q.has('id'))rows=rows.filter(x=>'eq.'+x.id===q.get('id'));
     rows=rows.slice(Number(q.get('offset')||0),Number(q.get('offset')||0)+Number(q.get('limit')));
     return Response.json(rows.map(x=>({...x,...(q.get('select').includes(',answer')?{answer:'QA stored answer <img src=x onerror=alert(1)>\nhttps://example.com/source'}:{})})));
    }
    if(!String(url).includes('/functions/v1/'))return realFetch(url,options);
    const data=JSON.parse(options.body||'{}');
    if(data.action==='init'&&location.pathname.endsWith('/index.html')&&matchMedia('(max-width:700px) and (orientation:portrait)').matches){
     await new Promise(resolve=>setTimeout(resolve,300));
     window.__qa.bootVisibility=['persistentSearchDock','lenaIntelligenceSelector','draft'].map(id=>getComputedStyle(document.getElementById(id)).visibility);
     window.__qa.bootReady=document.documentElement.hasAttribute('data-lena-dock-ready');
    }
    if(data.action==='init'||data.action==='status')return Response.json({ready:true,spent:0,pics:{}});
    if(data.action==='image'){window.__qa.imageCalls++;return Response.json({images:[image]});}
    if(data.action==='qa_report'){window.__qa.reports.push(data);return Response.json({ok:true});}
    if(data.action==='history_list'){window.__qa.historyCalls.push(data);return Response.json({ok:true,rows:window.__qa.historyRows});}
    if(data.action==='history_delete'){window.__qa.historyCalls.push(data);window.__qa.historyRows=window.__qa.historyRows.filter(x=>!data.all&&!data.ids?.includes(x.id));return Response.json({ok:true});}
    if(data.action==='ask'&&String(data.question).startsWith('Közös SHO projektmemória')){window.__qa.memoryCalls.push(data);return Response.json({answer:'QA közös projektmemória rögzítve.',engine:'Shared Project Memory',topic:'luxury',privateMode:true,validation:'not_needed'});}
    if(data.action!=='ask')return Response.json({error:'Unexpected fixture request'},{status:400});
    window.__qa.asks++;
    window.__qa.lastResourceProtocol=data.resourceProtocol||null;
    if(data.medicalMaster){
     window.__qa.medicalRequests=(window.__qa.medicalRequests||[]).concat([data]);
     const frames=[{type:'progress',phase:'start',dual:false},{type:'final',data:{ready:true,spent:0,pilotRemaining:100000000,answer:'## QA Medical Master válasz\n\nTesztforrás [D001].',topic:'medical',engine:'Hybrid ULC',medicalMaster:true,privateMode:true,media:[],mediaPending:false}},{type:'ulc_done',spent:0,pilotRemaining:100000000,media:[]}];
     return new Response(frames.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
    }
    const ulc=location.pathname.endsWith('/index.html'),progressive=data.mediaStream==='progressive-v1';if(progressive)window.__qa.negotiated++;
    const enc=new TextEncoder(),signal=options.signal;
    let timer,closed=false;
    const frame=e=>enc.encode('data: '+JSON.stringify(e)+'\n\n');
    const stream=new ReadableStream({start(c){
     function send(e){if(!closed)c.enqueue(frame(e));}
     function cancel(){if(closed)return;closed=true;clearTimeout(timer);window.__qa.cancelled++;try{c.error(new DOMException('Aborted','AbortError'));}catch{}}
     signal?.addEventListener('abort',cancel,{once:true});
     if(ulc){
      const privateMode=data.question.includes('QA személyes');
      send({type:'progress',phase:'start',dual:true});
      send({type:'trace',phase:'selected',mode:'balanced',model:'gpt-6.1-terra',effort:'low'});
      send({type:'intelligence',callId:'1',lane:'lena',stage:'lena_intro',model:'gpt-6-luna',effort:'low',state:'running',confirmed:true});
      send({type:'intelligence',callId:'2',lane:'lilli',stage:'research',model:'gpt-6-luna',effort:'medium',state:'running',confirmed:true});
      const many=Array.from({length:100},(_,i)=>({...image,image:i===0?image.image:'https://example.com/photo-'+i+'.png',label:'QA kép '+i}));
      send({type:'media',media:[...many,image,{...image,image:'https://127.0.0.1/unsafe.png'}]});
      window.__qa.liveStatus=state=>send({type:'intelligence',callId:'2',lane:'lilli',stage:'research',model:'gpt-6-luna',effort:'medium',state,confirmed:true});
      window.__qa.releaseIntro=()=>{if(closed)return;send({type:'intro',text:'Ez egy rövid, valódi bevezető.'})};
      window.__qa.releaseIntroMore=()=>{if(closed)return;send({type:'intro',text:'Ez egy rövid, valódi bevezető. Újabb hasznos háttérinformáció érkezett.'})};
      window.__qa.releasePreview=()=>{if(closed)return;send({type:'progress',phase:'lilli_done',status:'researched'});send({type:'progress',phase:'lena_start'});send({type:'preview',text:'## QA címsor\n\n**Fontos adat**\n\nSzövegkontraszt teszt.\n\n'+String.fromCharCode(96).repeat(3)+'kpi\n'+JSON.stringify({items:[{label:'A',value:'10'},{label:'B',value:'20'}]})+'\n'+String.fromCharCode(96).repeat(3)+'\n\nA forrásolt válasz további részletekkel bővül.'})};
      window.__qa.releaseFinal=()=>{if(closed)return;send({type:'final',data:{ready:true,spent:0,pilotRemaining:100000000,answer:'## QA végleges válasz\n\nSzövegkontraszt teszt.\n\n## Fontos adatok\n\n'+String.fromCharCode(96).repeat(3)+'kpi\n'+JSON.stringify({items:[{label:'A',value:'10'},{label:'B',value:'20'}]})+'\n'+String.fromCharCode(96).repeat(3)+'\n\n## Részletek\n\n**Fontos tény:** QA tartalom.\n\n- **Könyvelés:** Bizonylatok rögzítése.\n- **Havi zárás:** Határidők követése.\n- **Egyeztetés:** Eltérések feloldása.\n\n## Következő lépés\n\nElkészíthető egy szakmai ellenőrzőlista.\n\n## Források\n\n- [QA](https://example.com/source)',engine:'Hybrid ULC',topic:'luxury',media:[image],mediaPending:true,privateMode}})};
      window.__qa.releaseLate=()=>{if(closed)return;window.__qa.lateSent++;send({type:'media',media:[image,{...image,image:'https://example.com/late.png',label:'QA késői kép'}]});send({type:'ulc_done',lilliStatus:'researched',reviewStatus:'reviewed',spent:0,pilotRemaining:100000000,media:[image],relatedSources:[]});closed=true;clearTimeout(timer);c.close()};
      return;
     }
     send({type:'trace',id:'105e1df4',phase:'evidence_ready',ms:10,count:1});
     send({type:'evidence',rows:[fixture,fixture,{url:'javascript:alert(1)',title:'unsafe'}]});
     send({type:'media',media:[image]});
     timer=setTimeout(()=>{if(closed)return;send({type:'preview',text:'QA első szöveg'});send({type:'final',data:{ready:true,spent:0,answer:'## QA végleges válasz\n\nSikeres próba.',engine:'Cognitive MAX',model:'gpt-6.2-sol',topic:'luxury',validation:'not_needed',webCalls:1,sourceCount:1,media:[image],mediaPending:progressive}});if(progressive){window.__qa.releaseLate=()=>{if(closed)return;window.__qa.lateSent++;send({type:'media',media:[image,{...image,image:'https://example.com/late.png',label:'QA késői kép'},{...image,image:'https://127.0.0.1/unsafe.png'}]});closed=true;c.close();};}else{closed=true;c.close();}},1800);
    },cancel(){closed=true;clearTimeout(timer)}});
    return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});
   };
  });
  await page.goto(base+'#'+view.profile,{waitUntil:'domcontentloaded'});
  try{await page.locator('#draft').waitFor({state:'visible',timeout:8000});}catch(e){throw Error(view.name+' initialization: '+JSON.stringify({errors,state:await page.locator('#state').textContent(),recovery:await page.locator('#recovery').isVisible(),url:page.url()})+' '+e.message)}
  try{await page.locator('#draft').waitFor({state:'visible',timeout:5000});}catch(e){
   const state=await page.evaluate(()=>({body:document.body.className,recovery:document.getElementById('recovery')?.hidden,state:document.getElementById('state')?.textContent,config:!!window.HH_CENTRAL_VAULT,client:!!window.supabase,qa:window.__qa,ancestors:(()=>{const a=[];for(let n=document.getElementById('draft');n;n=n.parentElement)a.push({tag:n.tagName,id:n.id,hidden:n.hidden,display:getComputedStyle(n).display,visibility:getComputedStyle(n).visibility});return a})()}));
   console.error(JSON.stringify({view:view.name,state,errors,consoleErrors:consoleErrors.slice(0,20)},null,2));throw e;
  }
  if(ulc){
   if(view.name==='mobile'){
    assert.deepEqual(await page.evaluate(()=>window.__qa.bootVisibility),['hidden','hidden','hidden'],'temporary dock and both controls hidden during delayed initialization');
    assert.equal(await page.evaluate(()=>window.__qa.bootReady),false,'dock not released before initialization');
    assert.equal(await page.locator('html').getAttribute('data-lena-dock-ready'),'','dock released after initialization');
    assert.match(html,/<a id="missionControlPreview" hidden\b/,'Mission Control hidden before first paint');
    assert.match(html,/<small id="state" role="status" hidden><\/small>/,'connection status hidden before first paint');
    assert.equal(await page.locator('#state').isVisible(),false,'no phantom connection tile after successful initialization');
    assert.match(html,/<div class="row" id="lenaMediaGroup" hidden\b/,'video group hidden before first paint');
    assert.match(html,/<a id="go" hidden\b/,'ChatGPT shortcut hidden before first paint');
    await page.locator('#idleDrawerHandle').waitFor({state:'visible',timeout:5000});
    const sendButton=await page.locator('.voiceField #ask').boundingBox();assert.ok(sendButton&&Math.abs(sendButton.width-30.625)<1&&Math.abs(sendButton.height-30.625)<1,'send visual diameter reduced to approximately 31px');
    const grip=await page.locator('#idleDrawerHandle').boundingBox();const selector=await page.locator('#lenaIntelligenceSelector').boundingBox();
    assert.ok(grip&&selector&&grip.y+grip.height<=selector.y+1,'idle drawer grip sits above Intelligence tile');
    assert.equal(await page.locator('#missionControlPreview').isVisible(),false,'no phantom button while drawer closed');
    await page.locator('#idleDrawerHandle').click();
    await page.locator('#idleDrawer').waitFor({state:'visible'});
    const launcher=await page.locator('#idleDrawerContent').evaluate(n=>({children:[...n.children].map(c=>c.id),buttons:[...n.querySelectorAll('#lenaMediaGroup>button')].map(b=>({label:b.textContent.trim(),width:b.getBoundingClientRect().width,height:b.getBoundingClientRect().height})),blur:getComputedStyle(n.parentElement).backdropFilter,group:n.querySelector('#lenaMediaGroup').getBoundingClientRect().height,go:n.querySelector('#go').getBoundingClientRect().height,mission:n.querySelector('#missionControlPreview').getBoundingClientRect().height}));
    assert.deepEqual(launcher.children,['lenaMediaGroup','go','missionControlPreview','qaHistoryOpen'],'clean four-row launcher');
    assert.deepEqual(launcher.buttons.map(b=>b.label),['Intro','Teaser','Léna 2 Intro AIO']);
    assert.ok(launcher.buttons.every(b=>b.width>=90&&b.height>=36&&b.height<=40&&Math.abs(b.width-launcher.buttons[0].width)<2),'equal accessible video segments');
    assert.match(launcher.blur,/blur/);assert.equal(launcher.go,launcher.mission,'matching shortcut heights');assert.equal(launcher.group,launcher.go,'all three launcher rows have equal heights');assert.equal(launcher.group,40,'compact 40px tiles');
    const historyTile=await page.locator('#qaHistoryOpen').boundingBox();assert.ok(historyTile&&Math.abs(historyTile.height-launcher.go)<1,'History matches launcher height');
    const searchGlass=await page.locator('#draft').evaluate(n=>getComputedStyle(n).backgroundColor);
    assert.equal(searchGlass,'rgba(221, 177, 190, 0.18)','lighter translucent rose search field');
    await page.locator('#idleDrawerClose').click();await page.locator('#idleDrawer').waitFor({state:'hidden'});
    assert.equal(await page.locator('#missionControlPreview').isVisible(),false,'Mission Control disappears with drawer');
   }
   // History is a separate no-inference view; full answer fetched only when selected.
   if(view.name==='mobile')await page.locator('#idleDrawerHandle').click();
   await page.locator('#qaHistoryOpen').click();
   await page.locator('#qaHistoryDialog').waitFor({state:'visible'});
   await page.locator('#qaHistoryRows option').filter({hasText:'QA másik eszköz keresése'}).waitFor({state:'attached'});
   assert.equal(await page.locator('#qaHistoryRows').evaluate(n=>n.tagName),'SELECT','native dropdown');
   assert.equal(await page.locator('#qaHistoryFilter').isVisible(),false,'filter optional and collapsed initially');
   assert.equal(await page.locator('#qaHistoryRows option').filter({hasText:'Mónika személyes adata'}).count(),0,'private question excluded');
   assert.equal(await page.evaluate(()=>window.__qa.archiveReads[0].select.includes(',answer')),false,'list does not fetch answers');
   const savedOption=await page.locator('#qaHistoryRows option').filter({hasText:'QA másik eszköz keresése'}).getAttribute('value');
   await page.locator('#qaHistoryRows').selectOption(savedOption);
   await page.locator('#qaHistoryAnswer').filter({hasText:'QA stored answer'}).waitFor({state:'visible'});
   assert.equal(await page.locator('#qaHistoryAnswer img').count(),0,'stored markup rendered as text');
   assert.equal(await page.evaluate(()=>window.__qa.asks),0,'opening saved Q&A does not invoke AI');
   await page.locator('#qaHistoryBack').click();
   await page.locator('#qaHistoryFilterPanel summary').click();
   await page.locator('#qaHistoryFilter').fill('nonexistent');
   assert.equal(await page.locator('#qaHistoryRows option:not([disabled])').count(),0);
   await page.locator('#qaHistoryFilter').fill('másik');
   await page.locator('#qaHistoryRows').selectOption(savedOption);
   await page.locator('#qaHistoryDelete').waitFor({state:'visible'});
   page.once('dialog',d=>d.dismiss());
   await page.locator('#qaHistoryDelete').click();
   assert.ok(await page.evaluate(()=>window.__qa.historyRows.some(x=>x.question==='QA másik eszköz keresése')),'cancelled delete preserves history');
   await page.locator('#qaHistoryClose').click();
   assert.equal(await page.locator('#qaHistoryAnswer').textContent(),'','close clears stored answer');
   assert.equal(await page.locator('#qaHistoryDialog').isVisible(),false);
   // A second saved entry can be deleted only after confirmation and verified disappearance.
   await page.evaluate(()=>window.__qa.historyRows.unshift({id:'00000000-0000-4000-8000-000000000003',question:'QA delete example',created_at:'2026-01-02T00:00:00Z'}));
   if(view.name==='mobile')await page.locator('#idleDrawerHandle').click();
   await page.locator('#qaHistoryOpen').click();
   await page.locator('#qaHistoryRows option').filter({hasText:'QA delete example'}).waitFor({state:'attached'});
   const deleteOption=await page.locator('#qaHistoryRows option').filter({hasText:'QA delete example'}).getAttribute('value');
   await page.locator('#qaHistoryRows').selectOption(deleteOption);
   await page.locator('#qaHistoryDelete').waitFor({state:'visible'});
   page.once('dialog',d=>d.accept());
   await page.locator('#qaHistoryDelete').click();
   await page.locator('#qaHistoryStatus').filter({hasText:'mentett bejegyzés betöltve'}).waitFor({state:'visible'});
   assert.equal(await page.locator('#qaHistoryRows option').filter({hasText:'QA delete example'}).count(),0);
   assert.ok(await page.evaluate(()=>!window.__qa.historyRows.some(x=>x.question==='QA delete example')),'confirmed delete removes only chosen record');
   assert.ok(await page.evaluate(()=>window.__qa.historyRows.some(x=>x.question==='QA másik eszköz keresése')));
   await page.locator('#qaHistoryRows').selectOption(savedOption);
   await page.locator('#qaHistoryAnswer').filter({hasText:'QA stored answer'}).waitFor({state:'visible'});
   // Even a cosmetic profile change must immediately clear and close the archive.
   await page.evaluate(()=>{const selector=document.querySelector('header select');selector.dispatchEvent(new Event('change'))});
   assert.equal(await page.locator('#qaHistoryDialog').isVisible(),false);
   assert.equal(await page.locator('#qaHistoryAnswer').textContent(),'');
   assert.equal(await page.evaluate(()=>window.__qa.asks),0,'archive operations never invoke AI');
   if(view.name==='mobile')assert.equal(await page.locator('#qaHistoryOpen').isVisible(),false,'History not visible outside drawer');
   assert.equal(await page.locator('#settings').isVisible(),false,'key setup absent from normal launcher');
   assert.equal(await page.locator('#panel').isVisible(),false,'transfer editor hidden unless clipboard fails');
   await page.locator('#draft').fill('QA tesztkérdés');await page.locator('#ask').click({timeout:10000});
   const early=page.locator('#streamPreview > .ulc-hero img');
   await early.first().waitFor({state:'visible',timeout:5000});
   assert.equal(await early.count(),1,'one full-width Hero while streaming');
   if(ulc){assert.equal(await page.evaluate(()=>window.__qa.lastResourceProtocol),'adaptive-resource-v1','new client negotiates adaptive research');assert.ok(html.includes('},255000);'),'client deadline accommodates server expert window');}
   assert.equal(await page.locator('#liveIntelligence').isVisible(),true,'live monitor expanded');
   assert.equal(await page.locator('#draft').isVisible(),false,'draft hidden during search');
   assert.equal(await page.locator('#liveStopSlot #ask').isVisible(),true,'original stop control remains visible');
   assert.match(await page.locator('#liveChoice').textContent(),/Balanced.*gpt-6\.1-terra/);
   assert.match(await page.locator('#liveLena').textContent(),/gpt-6-luna.*Aktív.*LOW/);
   assert.match(await page.locator('#liveLilli').textContent(),/gpt-6-luna.*Aktív.*MEDIUM/);
   assert.equal(await page.locator('#liveLena .live-effort-track i.on').count(),2);
   assert.equal(await page.locator('#liveLilli .live-effort-track i.on').count(),3);
   assert.equal(await page.locator('#liveLilli .status-tip').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(167, 242, 200)','active status tip is green independent of medium effort');
   assert.equal(await page.locator('#liveLilli .live-effort-track i.on:not(.status-tip)').first().evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(228, 189, 118)','medium effort base remains amber');
   await page.evaluate(()=>window.__qa.liveStatus('partial'));
   await page.waitForFunction(()=>document.querySelector('#liveLilli .live-call')?.dataset.state==='partial');
   assert.equal(await page.locator('#liveLilli .status-tip').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(228, 189, 118)','partial status tip is amber');
   assert.equal(await page.locator('#liveLilli .live-effort-track i.on').count(),3,'status does not change effort');
   assert.equal(await page.locator('#liveLilli .live-state').textContent(),'Részleges','no misleading success checkmark');
   if(view.name==='mobile'){
    assert.equal(await page.locator('#lenaModeSlider').isVisible(),false,'redundant slider hidden only during mobile live search');
    const h=await page.locator('#lenaIntelligenceSelector').evaluate(n=>n.getBoundingClientRect().height);
    assert.ok(h<=140,'compact dual monitor height <= 140 CSS px: '+h);
    const stop=await page.locator('#liveStopSlot #ask').boundingBox();assert.ok(stop&&Math.abs(stop.width-30.625)<1&&Math.abs(stop.height-30.625)<1,'stop visual diameter reduced to approximately 31px');
    assert.equal(await page.locator('#liveStopSlot #ask').evaluate(n=>{const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return [[x-19,y],[x+19,y],[x,y-19],[x,y+19]].every(([px,py])=>document.elementFromPoint(px,py)?.closest('#ask')===n)}),true,'original stop touch area retained');
   }
   assert.equal(await page.locator('#answerProgress').isVisible(),true,'progress remains visible in answer view');
   assert.equal(await page.locator('#workPhase').textContent(),'Lilli rendezi a választ…','Lilli stage');
   const checkAnimation=async()=>{const a=await page.locator('#answerProgress .answer-progress-track > i').evaluate(n=>({display:getComputedStyle(n).display,animation:getComputedStyle(n).animationName}));assert.equal(a.display,'block');assert.equal(a.animation,'lenaActiveProgress','original green activity animation');};
   await checkAnimation();
   const checkHero=async selector=>{const geometry=await page.locator(selector).evaluate(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height,parent:n.parentElement.clientWidth}));assert.ok(geometry.width>=250&&geometry.height>=100,'readable Hero');assert.ok(geometry.width>=geometry.parent-32,'full-width Hero');};
   await checkHero('#streamPreview > .ulc-hero');
   const checkGallery=async selector=>{const layout=await page.locator(selector).evaluate(g=>({width:g.getBoundingClientRect().width,scrollWidth:g.scrollWidth,height:g.getBoundingClientRect().height,cols:getComputedStyle(g).gridTemplateColumns.split(' ').map(parseFloat),images:[...g.querySelectorAll(':scope > figure img')].map(n=>({width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height}))}));assert.equal(layout.cols.length,2,'two stable columns');assert.ok(layout.cols.every(w=>w>=100),'no collapsed columns');assert.ok(layout.scrollWidth<=layout.width+2,'no horizontal overflow');assert.ok(layout.height<700,'gallery must not cover answer');assert.ok(layout.images.every(n=>n.width>=100&&n.height>=60&&n.height<=161),'readable image geometry')};
   assert.equal(await page.evaluate(()=>document.querySelector('#streamPreview > .ulc-hero').compareDocumentPosition(document.querySelector('#streamPreview .stream-text'))&Node.DOCUMENT_POSITION_FOLLOWING),4,'Hero precedes text');
   await page.evaluate(()=>window.__qa.releaseIntro());
   await page.locator('#streamPreview .ulc-live-intro p').getByText('Ez egy rövid, valódi bevezető.',{exact:true}).waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>document.querySelector('#streamPreview > .ulc-hero').nextElementSibling?.classList.contains('ulc-live-intro')),true,'early text immediately beneath Hero');
   assert.equal(await page.locator('#streamPreview .reply-kpi').count(),0,'intro arrives before formatted facts');
   await page.evaluate(()=>window.__qa.releaseIntroMore());
   await page.locator('#streamPreview .ulc-live-intro p').getByText(/Újabb hasznos háttérinformáció/).waitFor({state:'visible'});
   await page.evaluate(()=>window.__qa.releasePreview());
   await page.locator('#streamPreview .stream-text h3').waitFor({state:'visible',timeout:5000});
   assert.equal(await page.locator('#streamPreview .ulc-live-intro').count(),0,'intro is replaced by the verified answer');
   await page.evaluate(()=>window.__qa.releaseIntroMore());
   assert.equal(await page.locator('#streamPreview .ulc-live-intro').count(),0,'late intro cannot overwrite main answer');
   assert.equal(await page.locator('#streamPreview .reply-kpi').count(),2,'streaming KPI cards');
   assert.equal(await page.locator('#workPhase').textContent(),'Lilli rendezi a választ…','same branded label throughout answer rendering');
   await checkAnimation();
   const color=await page.locator('#streamPreview .stream-text p').last().evaluate(n=>getComputedStyle(n).color);
   assert.equal(color,view.profile==='m'?'rgb(56, 38, 46)':'rgb(37, 45, 59)','readable text contrast');
   await page.evaluate(()=>window.__qa.releaseFinal());
   await page.locator('#replyBody').getByText('QA végleges válasz',{exact:true}).waitFor({state:'visible',timeout:5000});
   await page.locator('#answerProgress').waitFor({state:'hidden',timeout:5000});
   assert.equal(await page.locator('#liveIntelligence').isVisible(),false,'monitor collapsed after answer');
   assert.equal(await page.locator('.voiceField #ask').isVisible(),true,'stop button returned to search field');
   assert.equal(await page.locator('#draft').isVisible(),true,'draft restored');
   await checkGallery('#replyBody .ulc-media-grid');
   assert.equal(await page.locator('#replyBody .ulc-media-grid img').count(),2);
   await checkHero('#replyBody > .ulc-hero');
   assert.equal(await page.evaluate(()=>{const root=document.querySelector('#replyBody'),hero=root.querySelector(':scope > .ulc-hero'),facts=root.querySelector('.reply-kpis')?.closest('section'),grid=root.querySelector('.ulc-media-grid');return root.firstElementChild===hero&&hero.nextElementSibling===facts&&facts.nextElementSibling===grid}),true,'Hero then KPI then gallery');
   assert.match(await page.locator('#replyBody .ulc-more-media summary').textContent(),/97/);
   if(view.name==='mobile'){
    await page.waitForFunction(()=>document.body.classList.contains('lena-compact-answer-dock'));
    assert.equal(await page.locator('#lenaIntelligenceSelector').isVisible(),false,'compact dock after answer');
    assert.equal(await page.locator('#draft').isVisible(),true,'search input remains available');
    assert.equal(await page.locator('#answerDockToggle').isVisible(),false,'no grip in completed result');
    assert.equal(await page.locator('#idleDrawerHandle').isVisible(),false,'no launcher grip in completed result');
    assert.equal(await page.locator('#clear').isVisible(),false,'no new-conversation button in completed result');
    assert.equal(await page.locator('#portraits').evaluate(n=>getComputedStyle(n).visibility),'hidden','final background uses answer glass, not portrait crop');
   }
   assert.equal(await page.locator('#replyBody .reply-kpi').count(),2,'final fact cards survive section layout');
   assert.equal(await page.locator('#replyBody strong').getByText('Fontos tény:',{exact:true}).count(),1,'bold facts');
   assert.equal(await page.locator('#replyBody li.semantic-item svg.semantic-icon').count(),3,'three relevant semantic activity icons');
   assert.equal(await page.locator('#replyBody .reply-assist').count(),1,'concrete next step section');
   const paper=await page.locator('#replyBody section.reply-section:not(#replySourceSection)').first().evaluate(n=>getComputedStyle(n).backgroundColor);
   assert.equal(paper,view.profile==='m'?'rgba(255, 251, 252, 0.7)':'rgba(253, 254, 255, 0.7)','profile-specific translucent editorial surface');
   if(view.name==='mobile'){
    const glass=await page.locator('#persistentSearchDock').evaluate(n=>({blur:getComputedStyle(n).backdropFilter,background:getComputedStyle(n).backgroundImage}));
    assert.match(glass.blur,/blur/,'answer dock has glass material');
    const panelGlass=await page.locator('#latest').evaluate(n=>({blur:getComputedStyle(n).backdropFilter,background:getComputedStyle(n).backgroundImage}));
    assert.match(panelGlass.blur,/blur\(20px\)/,'full answer panel has frosted glass');
    assert.match(panelGlass.background,/rgba\(/,'full answer panel has translucent gradients');
    assert.match(glass.background,/linear-gradient.*rgba\(/,'answer dock uses translucent launcher gradient');
     assert.equal(glass.background,panelGlass.background,'answer shell and dock share the same glass material');
    const inputGlass=await page.locator('#draft').evaluate(n=>({background:getComputedStyle(n).backgroundColor,border:getComputedStyle(n).borderTopColor}));
     assert.equal(inputGlass.background,view.profile==='m'?'rgba(221, 177, 190, 0.18)':'rgba(190, 205, 225, 0.18)','answer input matches launcher glass');
     assert.equal(inputGlass.border,view.profile==='m'?'rgba(241, 210, 215, 0.66)':'rgba(228, 233, 242, 0.66)','answer input matches launcher glass edge');
     assert.equal(await page.locator('#replyBody').evaluate(n=>getComputedStyle(n).backgroundColor),view.profile==='m'?'rgb(249, 237, 241)':'rgb(239, 243, 249)','preserve light reading card');
   }
   await page.evaluate(()=>window.__qa.releaseLate());
   await page.waitForFunction(()=>document.querySelector('#replyBody .ulc-more-media summary')?.textContent.includes('98'));
   await page.locator('#replyBody .ulc-more-media summary').click();
   await page.locator('#replyBody img[src="https://example.com/late.png"]').waitFor({state:'visible',timeout:5000});
   await page.waitForFunction(()=>document.getElementById('lilliStamp').textContent.includes('Astra elemzés'));
   assert.equal(await page.locator('#replyBody :is(.ulc-media-grid,.ulc-hero) img').count(),101,'all images retained and accessible');
   assert.equal(await page.locator('#replyBody :is(.ulc-media-grid,.ulc-hero) a.reply-photo-open[target="_blank"] img').count(),101,'all result photos independently openable');
   assert.equal(await page.locator('#replyBody .ulc-hero a.reply-photo-open').getAttribute('href'),'https://example.com/photo.png','hero opens actual image');
   assert.equal(await page.locator('#replyBody a.reply-photo-open').first().getAttribute('rel'),'noopener noreferrer','safe new tab');
   await page.locator('#replyBody .ulc-more-media summary').click();
   assert.equal(await page.evaluate(()=>window.__qa.imageCalls),0,'no duplicate image requests');
   assert.equal(await page.evaluate(()=>window.__qa.commonsCalls),0,'no Commons calls');
   await page.locator('#draft').fill('Képteszt: Kazincbarcika');await page.locator('#ask').click();
   await page.locator('#replyBody').getByText(/IMAGE ONLY · HTTP/).waitFor({state:'visible',timeout:5000});
   assert.equal(await page.evaluate(()=>window.__qa.asks),1,'diagnostic must not call AI');
   assert.equal(await page.evaluate(()=>window.__qa.imageCalls),1);
   // Synthetic, explicitly consented Medical Master; never use real patient data.
   await page.evaluate(()=>{
    const make=profile=>({profile,documents:[{id:'doc-'+profile,profile,originalName:'QA-'+profile}],lenaExplanations:[{profile,documentId:'doc-'+profile,manual:{text:'QA-'+profile}}],medicalProfile:[],medications:[],appointments:[]});
    const raw={schema:'healthhub.medical-master/1',sourceManifestVersion:'2026-01-01T00:00:00Z',patients:{monika:make('monika'),zsolt:make('zsolt')},audit:{unmatchedExplanations:0,unmatchedAppointments:0,monika:{documents:1,lenaExplanations:1},zsolt:{documents:1,lenaExplanations:1}}};
    localStorage.setItem('hh-dropbox-token-v2',JSON.stringify({refresh_token:'QA_ONLY_NOT_REAL',account_id:'dbid:QA_ONLY_cEjkW3UM'}));
    window.HH_DROPBOX_VAULT={connected:()=>true,downloadJson:async path=>{if(path!=='/HealthHub/master/medical-master.json')throw Error('wrong source');return raw}};
    window.confirm=()=>false;
   });
   assert.equal(await page.evaluate(()=>medicalTarget('Mi történt Mónikával 2024. június 17-én?',null)),'monika');
   assert.equal(await page.evaluate(()=>medicalTarget('Milyen monitor ajánlott?',null)),null);
   // Regression: a public accounting/legal question must not read the user's activity records.
   const stepRouting=await page.evaluate(()=>{
    const professional=[
     'Accounting Milyen változásokat hoz az IFRS 18 az IAS 1-hez képest? Vizsgáld meg az EU-befogadást, a hatálybalépést és a magyar vállalatokra gyakorolt hatását.',
     'Milyen változásokat hoz a jogszabály hatályba lépése?',
     'Milyen lépések szükségesek az IFRS átálláshoz?',
     'Hány lépésből áll a könyvelési folyamat?',
     'Milyen lépést javasol a NAV?',
     'Milyen lépésekből áll a kiberbiztonsági audit?'
    ];
    const activity=['Hány lépést tettem ma?','Hány lépést tett ma Mónika?','Mennyi a lépésszámom?','Ma mennyit léptem?','Mennyit sétáltam ma?'];
    return {professional:professional.map(q=>familyPlan(q,null)),activity:activity.map(q=>familyPlan(q,null)?.kinds.includes('activity'))};
   });
   assert.ok(stepRouting.professional.every(x=>x===null),'professional queries bypass personal activity routing');
   assert.ok(stepRouting.activity.every(x=>x===true),'legitimate personal step queries still work');
   await page.locator('#draft').fill('Mónika kórtörténete');await page.locator('#ask').click();
   await page.waitForFunction(()=>!document.getElementById('draft').disabled);
   assert.equal(await page.evaluate(()=>window.__qa.asks),1,'refused medical consent makes no AI call');
   await page.evaluate(()=>window.confirm=()=>true);
   await page.locator('#ask').click();
   await page.locator('#replyBody').getByText('QA Medical Master válasz',{exact:true}).waitFor({state:'visible',timeout:8000});
   const medical=await page.evaluate(()=>window.__qa.medicalRequests[0]);
   assert.equal(medical.medicalMaster.profile,'monika');
   assert.equal(medical.medicalMaster.consent,true);
   assert.equal(medical.medicalMaster.patient.documents.length,1);
   assert.equal(JSON.stringify(medical.medicalMaster).includes('QA-zsolt'),false,'never send the other patient');
   assert.equal(await page.locator('#lilliStamp').textContent(),'Medical Master · privát forrás');
   assert.equal(await page.locator('#replyBody img').count(),0);
   assert.equal(await page.evaluate(()=>document.getElementById('brief').value),'','no clipboard transfer');
   assert.equal(await page.evaluate(()=>window.__qa.imageCalls),1,'no extra image search for medical data');
   // Universal Live Data Engine: all data is synthetic, profile grants enforced.
   const live=await page.evaluate(async()=>{
    const day=familyDay(Date.now()),now=new Date(Date.now()-10000).toISOString();
    const local=familyPlan('Hol van és hogy van Mónika?',null);
    const own=familyPlan('Hogy vagyok?',null);
    const onlyLocation=familyPlan('Hol van Mónika?',null);
    const originalRows=familyRows,originalWatch=familyWatch,originalFood=familyFood,originalLocation=familyLocation;
    const calls=[];
    try{
     familyRows=async(table,fields,p,date)=>{
      if(table==='profile_access')return [{profile_key:'monika'}];
      if(table==='daily_health_ai_reports'){calls.push(['report',p,date]);return [{generated_at:now,report:{overview:'QA napi összefoglaló.'}}]}
      throw Error('unexpected source');
     };
     familyWatch=async(p)=>{calls.push(['watch',p]);return {activity:[{date:day,steps:1234}],imports:[],measures:[{measuredAt:now,pulse:72,systolic:120,diastolic:80}],samsung:{samsungEnergyScores:[{date:day,energyScore:77}]},samsungAt:now,cloudAt:now}};
     familyFood=async(p,d,food)=>{calls.push(['nutrition',p,food.summaryOnly]);return 'Naplózott folyadék: QA.'};
     familyLocation=async(p)=>{calls.push(['location',p]);return 'QA megosztott helyjel.'};
     const answer=await familyAnswer(local);
     const denied=await familyAnswer({...local,people:['zsolt']});
     return {local,own,onlyLocation,answer,denied,calls};
    }finally{familyRows=originalRows;familyWatch=originalWatch;familyFood=originalFood;familyLocation=originalLocation}
   });
   assert.equal(live.local.overview,true);
   assert.deepEqual(live.local.people,['monika']);
   for(const kind of ['geo','sleep','activity','pulse','measure','nutrition','health'])assert.ok(live.local.kinds.includes(kind),kind);
   assert.equal(live.own.overview,true);
   assert.equal(live.onlyLocation.overview,false);
   assert.equal(live.answer.privateMode,true);
   for(const expected of ['QA megosztott helyjel','1234 lépést','77 a százból','72 /perc','QA napi összefoglaló','Naplózott folyadék','nem igazolják a pillanatnyi'])assert.ok(live.answer.answer.includes(expected),expected);
   assert.match(live.denied.answer,/nincs megosztott hozzáférés/);
   assert.equal(live.calls.length,4,'denied profile must not access any source');
   assert.ok(live.calls.every(c=>c[1]==='monika'));
   assert.equal(await page.evaluate(()=>window.__qa.asks),2,'live overview does not call AI');
   // Synthetic cross-device recall, private command routing and deletion. Never call paid AI.
   await page.evaluate(async()=>{await refreshSharedRecall(true);});
   const recall=await page.evaluate(()=>({rows:combinedRecall(activeRecallKey()),owner:!!recallOwner,calls:window.__qa.historyCalls.map(x=>x.profile)}));
   assert.ok(recall.owner);
   assert.ok(recall.rows.includes('QA másik eszköz keresése'),'cloud search is merged into existing recall');
   assert.ok(!recall.rows.includes('Mónika személyes adata'),'private history excluded');
   assert.ok(recall.calls.every(x=>x===view.profile));
   const deleted=await page.evaluate(()=>deleteSharedRecall(activeRecallKey(),'QA másik eszköz keresése'));
   assert.equal(deleted,true);
   assert.equal(await page.evaluate(()=>combinedRecall(activeRecallKey()).includes('QA másik eszköz keresése')),false);
   assert.equal(await page.evaluate(()=>window.__qa.historyCalls.at(-1).action),'history_delete');
   await page.locator('#draft').fill('Közös SHO projektmemória: qa-design | QA szintetikus döntés');
   await page.locator('#ask').click();
   await page.locator('#replyBody').getByText('QA közös projektmemória rögzítve.').waitFor({state:'visible',timeout:8000});
   assert.equal(await page.evaluate(()=>window.__qa.memoryCalls.length),1);
   assert.equal(await page.evaluate(()=>window.__qa.asks),2,'memory command makes no AI request');
   assert.equal(await page.evaluate(()=>document.getElementById('brief').value),'','private memory cannot enter clipboard transfer');
   assert.equal(await page.evaluate(()=>turns.at(-1).privateMode),true);

      await page.goto(base+'?admin=1#'+view.profile,{waitUntil:'domcontentloaded'});
   await page.locator('#settings').waitFor({state:'visible',timeout:8000});
   assert.equal(await page.locator('#token').isVisible(),true,'API key accessible in admin view');
   assert.equal(await page.locator('#draft').isVisible(),false,'admin view is settings-only');
   assert.equal(await page.locator('#keyAdminBack').isVisible(),true,'return to launcher');
   assert.equal(await page.locator('#voiceBridgeAdmin').count(),0,'voice settings are owned by central SHO Admin, not Ask Lena');
   assert.equal(await page.locator('#keyAdminLink').getAttribute('href'),'../../healthhub/index.html?sh9nav=admin&sh9cfg=asklena');

   // Actual renderer at narrow panel widths, including narrow desktop panels.
   const editorial=await page.evaluate(()=>{
    const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;width:310px;visibility:hidden';host.className='stream-text';
    const stream=document.createElement('div');stream.id='streamPreview';stream.append(host);document.body.append(stream);
    const md='| Téma | Követelmény | Vállalati hatás |\n| --- | --- | --- |\n| Összehasonlító adatok | A korábbi összehasonlító adatokat visszamenőlegesen újra kell állítani. | Az átállást az üzleti év előtt elő kell készíteni. |\n| Átmeneti egyeztetés | [Forrás 1](https://example.org/standard) | A korábbi és új összegek ellenőrizhető egyeztetése szükséges. |';
    renderRichReply(host,md,'','',[],true);
    const row=host.querySelector('tbody tr'),label=row.children[0],value=label.querySelector('.table-cell-value'),wrap=host.querySelector('.reply-table');
    const narrow={layout:wrap.dataset.layout,display:getComputedStyle(row).display,width:wrap.clientWidth,scrollWidth:wrap.scrollWidth,titleWidth:label.clientWidth,titleHeight:value.getBoundingClientRect().height,links:host.querySelectorAll('a[href="https://example.org/standard"]').length,heading:host.querySelector('tbody tr:nth-child(2) th .table-cell-value').textContent};
    host.style.width='860px';
    const wide={display:getComputedStyle(row).display};
    host.style.width='310px';renderRichReply(host,'| Év | Érték |\n| --- | --- |\n| 2026 | 12,5% |','', '',[],true);
    const compact={layout:host.querySelector('.reply-table').dataset.layout,display:getComputedStyle(host.querySelector('tbody tr')).display};
    stream.remove();return {narrow,wide,compact};
   });
   assert.equal(editorial.narrow.layout,'dense');
   assert.equal(editorial.narrow.display,'grid','long tables become editorial cards in a narrow content pane');
   assert.ok(editorial.narrow.scrollWidth<=editorial.narrow.width+2,'dense cards fit without horizontal overflow');
   assert.ok(editorial.narrow.titleWidth>=220,'row title gets full available width');
   assert.ok(editorial.narrow.titleHeight<65,'row title must not be split into several tiny lines');
   assert.equal(editorial.narrow.heading,'Átmeneti egyeztetés');
   assert.equal(editorial.narrow.links,1,'source links preserved without duplicates');
   assert.equal(editorial.wide.display,'table-row','wide article keeps native table layout');
   assert.equal(editorial.compact.layout,'compact');
   assert.equal(editorial.compact.display,'table-row','short numeric tables stay compact');

   const pastel=await page.evaluate(()=>{
    const stream=document.createElement('div');stream.id='streamPreview';stream.style.cssText='position:fixed;left:0;top:0;width:310px;visibility:hidden';
    const host=document.createElement('div');host.className='stream-text';stream.append(host);document.getElementById('latest').append(stream);
    const items=['EU-befogadás','Hatálybalépés','Átmenet','Összehasonlító időszak','Alkalmazási kör'].map((label,i)=>({label,value:String(2026+i),note:'Tesztérték'}));
    replyKpis(host,JSON.stringify({items}));
    const cards=[...host.querySelectorAll('.reply-kpi')];
    const data={colors:cards.map(c=>getComputedStyle(c).getPropertyValue('--metric-bg').trim()),backgrounds:cards.map(c=>getComputedStyle(c).backgroundImage),values:cards.map(c=>c.querySelector('.kpi-value').textContent),lastWidth:cards.at(-1).getBoundingClientRect().width,gridWidth:cards[0].parentElement.clientWidth};
    stream.remove();return data;
   });
   assert.equal(new Set(pastel.colors).size,5,'five visually distinct editorial fact tones');
   assert.ok(pastel.backgrounds.every(b=>b.includes('linear-gradient')),'pastel glass cards');
   assert.deepEqual(pastel.values,['2026','2027','2028','2029','2030'],'fact text unchanged by layout');
   assert.ok(pastel.lastWidth>=pastel.gridWidth-2,'fifth card uses remaining row width');
   // Smart Space v2: long professional headings and fact text get real readable width.
   const smartSpace=await page.evaluate(()=>{
    // The admin route may hide the real answer region. Use a measurable isolated
    // answer fixture outside that hidden ancestor; do not accept zero-size geometry.
    const real=document.getElementById('latest'),oldId=real.id;real.id='qa-original-latest';
    const latest=document.createElement('div');latest.id='latest';latest.style.cssText='position:fixed!important;inset:auto!important;left:0!important;top:0!important;width:310px!important;max-width:none!important;height:auto!important;display:block!important;visibility:hidden!important;padding:0!important;overflow:visible!important';
    const stream=document.createElement('div');stream.id='streamPreview';stream.style.cssText='display:block;width:100%;padding:0';
    const host=document.createElement('div');host.className='stream-text';host.style.cssText='width:100%;padding:0';stream.append(host);latest.append(stream);document.body.append(latest);
    try{
     const heading=document.createElement('h3');heading.className='section-title';const text=document.createElement('span');text.className='section-title-text';text.textContent='Átállási kockázatok és a vállalati alkalmazás következő lépései';heading.append(text);decorateSemantic(heading,text.textContent);host.append(heading);
     replyKpis(host,JSON.stringify({items:[{label:'Hatálybalépés',value:'2027. január 1.'},{label:'Átmeneti alkalmazás',value:'Visszamenőleges összehasonlító adatok'},{label:'Státusz',value:'Elfogadott'}]}));
     const grid=host.querySelector('.reply-kpis'),wide=grid.children[1],label=heading.querySelector('.section-title-text');
     return {label:label.textContent,hostWidth:host.clientWidth,headingWidth:label.getBoundingClientRect().width,headingHeight:label.getBoundingClientRect().height,wide:wide.dataset.wide,wideWidth:wide.getBoundingClientRect().width,gridWidth:grid.clientWidth,value:wide.querySelector('.kpi-value').textContent};
    }finally{latest.remove();real.id=oldId}
   });
   assert.ok(smartSpace.hostWidth>=280,'fixture must have a real nonzero reading width: '+JSON.stringify(smartSpace));
   assert.ok(smartSpace.headingWidth>=220,'semantic heading text uses the real available width: '+JSON.stringify(smartSpace));
   assert.ok(smartSpace.headingHeight>0&&smartSpace.headingHeight<100,'long heading remains readable: '+JSON.stringify(smartSpace));
   assert.equal(smartSpace.wide,'true');assert.ok(smartSpace.gridWidth>=280&&smartSpace.wideWidth>=smartSpace.gridWidth-2,'long fact spans full grid: '+JSON.stringify(smartSpace));
   assert.equal(smartSpace.value,'Visszamenőleges összehasonlító adatok');
   assert.deepEqual(errors,[],'uncaught ULC page errors');
   results.push({variant,view:view.name,glassLauncher:true,noLauncherFlash:true,adminSettings:true,visualFirst:true,richPreview:true,stableGallery:true,allImagesAvailable:true,finalKpis:true,fullWidthHero:true,liveIntro:true,continuousProgress:true,factsFirst:true,compactDock:view.name==='mobile',semanticIcons:true,quietLuxury:true,editorialGlass:true,concreteNextStep:true,lateMedia:true,lilli:true,imageOnly:true,paidCalls:0});await context.close();continue;
  }
  await page.locator('#draft').fill('QA tesztkérdés');
  await page.locator('#ask').click({timeout:10000});
  await page.locator('.turbo-evidence article').first().waitFor({state:'visible',timeout:1500});
  assert.equal(await page.locator('.turbo-evidence article').count(),1,'dedup/URL safety');
  assert.match(await page.locator('#maxTraceLog').textContent(),/first_evidence/);
  assert.equal(await page.locator('#replyBody').isVisible(),false,'final displayed too early');
  await page.locator('#replyBody').getByText('QA végleges válasz',{exact:true}).waitFor({state:'visible',timeout:10000});
  assert.match(await page.locator('#maxTraceLog').textContent(),/render_done/);
  await page.waitForFunction(()=>window.__qa.reports.length===1);
  const report=await page.evaluate(()=>window.__qa.reports[0]);
  assert.equal(report.outcome,'completed');assert.equal(report.traceId,'105e1df4');assert.ok(Number.isFinite(report.first_evidence_ms));assert.ok(report.first_evidence_ms<report.render_ms);assert.ok(!('question' in report)&&!('answer' in report)&&!('history' in report));
  if(pilot){
   assert.equal(await page.evaluate(()=>window.__qa.negotiated),1);
   assert.equal(await page.evaluate(()=>window.__qa.lateSent),0,'final text must render before optional media release');
   assert.equal(await page.locator('#draft').isEnabled(),true,'late media must not block a new search');
   await page.evaluate(()=>{window.__qa.originalHeading=Array.from(document.querySelectorAll('#replyBody h3')).find(x=>x.textContent==='QA végleges válasz');window.__qa.releaseLate()});
   await page.locator('#replyBody img[src="https://example.com/late.png"]').waitFor({state:'visible',timeout:5000});
   assert.equal(await page.locator('#replyBody img[src="https://example.com/photo.png"]').count(),1);
   assert.equal(await page.locator('#replyBody img[src*="127.0.0.1"]').count(),0);
   assert.equal(await page.evaluate(()=>window.__qa.originalHeading?.isConnected),true,'late media must not replace the completed answer');
   assert.equal(await page.evaluate(()=>window.__qa.imageCalls),0,'tail must not trigger extra image search');
  }else assert.equal(await page.evaluate(()=>window.__qa.negotiated),0);
  await page.locator('#draft').fill('QA megszakítás');
  await page.locator('#ask').click();
  await page.locator('.turbo-evidence article').first().waitFor({state:'visible',timeout:1500});
  await page.locator('#ask').click();
  await page.waitForFunction(()=>window.__qa.cancelled===1);
  assert.equal(await page.evaluate(()=>window.__qa.asks),2);
  await page.waitForFunction(()=>window.__qa.reports.length===2);
  assert.equal(await page.evaluate(()=>window.__qa.reports[1].outcome),'interrupted');
  assert.deepEqual(errors,[],'uncaught page errors');
  const extraImageRequests=await page.evaluate(()=>window.__qa.imageCalls);
  if(pilot)assert.equal(extraImageRequests,0,'no duplicate image requests in progressive fixture');
  let galleryCount=0,commonsCalls=0;
  if(pilot){
   // The actual renderer, no model marker and no native images.
   await page.evaluate(()=>renderRichReply(document.getElementById('replyBody'),'## Edmonton\n\nAlberta fővárosa.','Mit tudsz edmontonról ?','',[]));
   await page.locator('#replyBody .visual-first-gallery img').nth(9).waitFor({state:'visible',timeout:5000});
   galleryCount=await page.locator('#replyBody .visual-first-gallery img').count();
   assert.equal(galleryCount,10);
   assert.equal(await page.evaluate(()=>window.__qa.lastCommonsSubject),'Edmonton Alberta');
   assert.equal(await page.locator('#replyBody img[src*="127.0.0.1"]').count(),0);
   assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.visual-first-gallery')).gridTemplateColumns.split(' ').length),view.name==='mobile'?2:3);
   commonsCalls=await page.evaluate(()=>window.__qa.commonsCalls);
   assert.equal(commonsCalls,1);
   await page.evaluate(()=>renderRichReply(document.getElementById('replyBody'),'## Saját lakás\n\n[[photo-search:Edmonton apartment]]','Hol volt a saját edmontoni apartmanom?','',[]));
   await page.waitForTimeout(100);
   assert.equal(await page.locator('#replyBody img, #replyBody .visual-first-gallery, #replyBody .reply-photo-pending').count(),0);
   assert.equal(await page.evaluate(()=>window.__qa.commonsCalls),commonsCalls);
   assert.equal(await page.evaluate(()=>window.__qa.imageCalls),0);
   assert.equal(await page.evaluate(()=>visualCitySubject('Mit tudsz Zsolt edmontoni lakásáról?')),null);
   assert.equal(await page.evaluate(()=>visualCitySubject('Mit tudsz Torontóról?')),'Toronto Ontario');
  }
  results.push({variant,view:view.name,earlyEvidence:true,final:true,cancel:true,lateMedia:pilot,extraImageRequests,visualFirstGallery:galleryCount,commonsCalls,paidCalls:0});
  await context.close();
 }
 console.log(JSON.stringify({ok:true,results},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
