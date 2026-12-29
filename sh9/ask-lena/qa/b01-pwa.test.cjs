// Automated, zero-credit regression suite. No live credentials or provider requests.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../cognitive-max.html'),'utf8');
function section(start,end){
 const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,'missing production function: '+start);
 return html.slice(a,b);
}
function harness(){
 const nodes=new Map();
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.hidden=false;this.textContent='';this.scrollTop=0;this.scrollHeight=0;this.clientHeight=100;this.classList={add(){},remove(){}};}
  append(...items){this.children.push(...items);}
  remove(){this.removed=true;}
 }
 const $=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id)};
 $('latest').hidden=true;
 const events=[],search={controller:new AbortController(),traceRun:{},notice:null};
 const ctx=vm.createContext({URL,TextEncoder,TextDecoder,DOMException,Map,Set,Array,JSON,Number,String,Promise,clearTimeout,document:{createElement:t=>new Element(t)},$,activeSearch:search,msg(){},syncAnswerView(){},makeReplyFigure:d=>({type:'image',src:d.image}),renderRichReply:(host,value)=>{host.textContent=value;},traceClient:(run,phase,extra)=>events.push({phase,...extra}),traceServer:(run,e)=>events.push(e),renderWorkProgress(){},console});
 vm.runInContext(section('const normalizeTopic=','const detectTopic=')+section('function privatePhotoQuestion(','function photoPolicy(')+section('function publicPreviewURL(','function selectPhoto(')+section('function normalizeMedia(','function makeReplyFigure(')+section('function streamFrames(','function showStreamPreview(')+section('function showStreamPreview(','function endStreamPreview(')+section('async function receiveAsk(','function formatSearchElapsed('),ctx);
 return {ctx,search,events,nodes};
}
const frame=e=>'data: '+JSON.stringify(e)+'\n\n';
const good={url:'https://example.com/product',title:'Hiteles tesztforrás',snippet:'<script>not executable</script>'};
const image={image:'https://example.com/photo.png',source:'https://example.com/product',label:'Tesztkép'};
async function replay(h,frames,{abortAt=-1,split=0}={}){
 let chunks=frames.map(frame);if(split){const text=chunks.join('');chunks=[];for(let i=0;i<text.length;i+=split)chunks.push(text.slice(i,i+split))}
 let n=0,cancelled=false,released=false;
 const response={status:200,headers:{get:()=> 'text/event-stream'},body:{getReader:()=>({read:async()=>{if(n===abortAt)h.search.controller.abort();return n<chunks.length?{value:new TextEncoder().encode(chunks[n++]),done:false}:{done:true}},cancel:async()=>{cancelled=true},releaseLock:()=>{released=true}})}};
 try{return await h.ctx.receiveAsk(response,h.search,'Tesztkérdés')}finally{assert.ok(cancelled&&released,'stream not released')}
}
test('all inline production scripts parse',()=>{
 const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).filter(x=>x.trim());
 assert.ok(scripts.length);for(const script of scripts)new vm.Script(script);
});
test('MAX route is forced; no artificial 155s cutoff',()=>{
 assert.match(html,/const cognitiveMax=true;/);
 assert.match(html,/sho-lena-cognitive-v1/);
 assert.doesNotMatch(html,/155000|45000/);
});
test('SSE evidence is rendered before model preview and final, duplicate links are removed',async()=>{
 const h=harness();
 const answer=await replay(h,[{type:'evidence',rows:[good,good,{url:'http://example.com/bad',title:'HTTP'},{url:'https://127.0.0.1/a',title:'local'},{url:'https://example.com/?access_token=secret',title:'private'}]},{type:'media',media:[image,image]},{type:'preview',text:'Első szöveg'},{type:'final',data:{answer:'Végleges válasz'}}]);
 assert.equal(answer.answer,'Végleges válasz');
 assert.deepEqual(h.events.map(e=>e.phase),['response_headers','first_evidence','first_preview','final_received']);
 assert.equal(h.search.earlyEvidence.size,1);assert.equal(h.search.preview.evidenceRows.children.length,1);
 assert.equal(h.search.preview.evidenceRows.children[0].children[1].textContent,good.snippet);
 assert.equal(h.search.preview.gallery.children.length,1);assert.equal(h.search.preview.raw,'Első szöveg');assert.equal(h.search.preview.content.textContent,'Első szöveg');
});
test('fragmented stream reconstructs evidence and final',async()=>{
 const h=harness();
 const answer=await replay(h,[{type:'evidence',rows:[{...good,title:'ASCII',snippet:'fragment test'}]},{type:'final',data:{answer:'OK'}}],{split:7});
 assert.equal(answer.answer,'OK');assert.equal(h.search.preview.evidenceRows.children.length,1);
});
test('missing final fails visibly and releases stream',async()=>{
 const h=harness();await assert.rejects(replay(h,[{type:'evidence',rows:[good]}]),/megszakadt/);
});
test('stop aborts processing and releases stream',async()=>{
 const h=harness();await assert.rejects(replay(h,[{type:'evidence',rows:[good]},{type:'final',data:{answer:'must not render'}}],{abortAt:1}),e=>e.name==='AbortError');
});
test('media URLs reject private or unsafe locations',()=>{
 const h=harness();for(const url of ['javascript:alert(1)','http://example.com/a','https://10.0.0.1/a','https://user:pass@example.com/a','https://example.com/?api_key=abc'])assert.equal(h.ctx.publicPreviewURL(url),null);
 assert.ok(h.ctx.normalizeMedia(image));
});
test('dedicated image endpoint and dedup code remain present',()=>{
 assert.match(html,/request\('\/image'/);assert.match(html,/function startDedicatedPhoto\(/);assert.doesNotMatch(html,/Promise\.any\(\[google\(\),commons\(\)\]\)/);
 assert.match(html,/search\.preview\.rendered/);
 assert.match(html,/first_evidence/);
});


// Actual isolated V15 client, not the legacy production-page fixture.
const pilotHtml=fs.readFileSync(path.join(__dirname,'../hybrid-v15-test.html'),'utf8');
function pilotHarness(){
 const h=harness();
 const section=(start,end)=>{
  const a=pilotHtml.indexOf(start),b=pilotHtml.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'missing pilot function: '+start);return pilotHtml.slice(a,b);
 };
 h.ctx.window={addEventListener(){}};
 h.ctx.setTimeout=setTimeout;h.ctx.clearTimeout=clearTimeout;
 vm.runInContext(section('function publicPreviewURL(','function selectPhoto(')+section('function normalizeMedia(','function makeReplyFigure(')+section('function streamFrames(','function showStreamPreview(')+section('let lateMediaOwner=null;','function formatSearchElapsed('),h.ctx);
 return h;
}
function tailFixture(first){
 const bytes=s=>new TextEncoder().encode(s);let release,reads=0,cancelled=false,released=false;
 const pending=new Promise(resolve=>{release=resolve});
 const response={status:200,headers:{get:()=> 'text/event-stream'},body:{getReader:()=>({
  read:()=>{reads++;return reads===1?Promise.resolve({value:bytes(first),done:false}):reads===2?pending:Promise.resolve({done:true})},
  cancel:()=>{cancelled=true;release({done:true});return Promise.resolve()},
  releaseLock:()=>{released=true}
 })}};
 return {response,release:s=>release({value:bytes(s),done:false}),state:()=>({reads,cancelled,released})};
}
test('isolated progressive client scripts parse',()=>{
 for(const m of pilotHtml.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
 assert.match(pilotHtml,/mediaStream:'progressive-v1'/);
});
test('V15 final returns before tail and preserves same-chunk/delayed safe media',{timeout:2000},async()=>{
 const h=pilotHarness(),a={...image,image:'https://example.com/a.png'},b={...image,image:'https://example.com/b.png'};
 const fixture=tailFixture(frame({type:'final',data:{answer:'OK',mediaPending:true,media:[image]}})+frame({type:'media',media:[image,a]}));
 const result=await h.ctx.receiveAsk(fixture.response,h.search,'Public QA');
 assert.equal(result.answer,'OK');assert.equal(fixture.state().cancelled,false);
 fixture.release(frame({type:'media',media:[a,b,{...image,image:'https://127.0.0.1/unsafe'}]}));
 const rows=await h.search.lateMediaPromise;
 assert.deepEqual(Array.from(rows,r=>r.image),[a.image,b.image]);assert.equal(fixture.state().released,true);
});
test('V15 stale tail is cancelled and cannot return media',{timeout:2000},async()=>{
 const h=pilotHarness(),fixture=tailFixture(frame({type:'final',data:{answer:'OK',mediaPending:true}})+frame({type:'media',media:[image]}));
 await h.ctx.receiveAsk(fixture.response,h.search,'Public QA');h.ctx.cancelLateMedia();
 assert.equal((await h.search.lateMediaPromise).length,0);
 assert.equal(fixture.state().cancelled,true);assert.equal(fixture.state().released,true);
});
test('V15 legacy and private responses close immediately without a media tail',{timeout:2000},async()=>{
 for(const data of [{answer:'Legacy'},{answer:'Private',mediaPending:true,privateMode:true}]){
  const h=pilotHarness(),fixture=tailFixture(frame({type:'final',data}));
  const result=await h.ctx.receiveAsk(fixture.response,h.search,'QA');
  assert.equal(result.answer,data.answer);assert.equal(h.search.lateMediaPromise,undefined);
  assert.equal(fixture.state().cancelled,true);assert.equal(fixture.state().released,true);
 }
});


test('production Ask Lena uses ULC for ask and status, isolated image endpoint, and preserves other routes',()=>{
 const production=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=production.indexOf("const res=await fetch(server+'/functions/v1/'+");
 assert.ok(start>=0);
 const route=production.slice(start).match(/fetch\(server\+'\/functions\/v1\/'\+(.+?),\{signal:options.signal/);
 assert.ok(route,'actual production endpoint expression required');
 const endpoint=(action,cognitiveMax)=>vm.runInNewContext(route[1],{action,cognitiveMax});
 assert.equal(endpoint('ask',true),'sho-lena-ulc-v1');
 assert.equal(endpoint('ask',false),'sho-lena-ulc-v1');
 for(const mode of [true,false]){
  assert.equal(endpoint('image',mode),'sho-lena-cognitive-v1');
  assert.equal(endpoint('status',mode),'sho-lena-ulc-v1');
  for(const action of ['save','clear'])assert.equal(endpoint(action,mode),'sho-lena2');
  for(const action of ['movie','music','movie-long','movie-intro'])assert.equal(endpoint(action,mode),'sho-lena2-'+action);
 }
 assert.match(production,/const cognitiveMax=false;/);
 assert.match(production,/const lenaModes=\['auto','eco','balanced','pro','max'\]/);
 const submit=production.slice(production.indexOf('form.onsubmit='),production.indexOf('draft.onkeydown='));
 assert.ok(submit.indexOf("request('/image'")>=0&&submit.indexOf("request('/image'")<submit.indexOf("request('/ask'"));
 assert.match(submit,/IMAGE ONLY/);assert.match(submit,/finally\{busy=false;draft.disabled=false;syncSendButton\(\)\}\s*return;/);
 assert.match(production,/id="missionControlPreview"/);
 assert.match(production,/id="lenaDemoIntro"/);
 for(const m of production.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
});

test('Voice Bridge transport remains opt-in; validated audio-only signaling and hangup',async()=>{
 const v=await import('../voice-bridge/transport.mjs');
 const core='QA synthetic shared personality. '.repeat(5);
 const c=v.config('marin','minimal',core);
 assert.equal(c.model,'gpt-realtime-2.1-mini');
 assert.equal(c.reasoning.effort,'minimal');
 assert.deepEqual(c.output_modalities,['audio']);
 assert.deepEqual(c.tools,[]);
 assert.equal(c.audio.output.voice,'marin');
 assert.throws(()=>v.config('sol','minimal',core));
 assert.throws(()=>v.config('marin','unbounded',core));
 const sdp='v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n';
 assert.ok(v.acceptsOffer(sdp));
 assert.equal(v.acceptsOffer(sdp+'m=video 9 UDP/TLS/RTP/SAVPF 96\r\n'),false);
 assert.equal(v.callId('https://example.com/v1/realtime/calls/rtc_qa'),null);
 assert.equal(v.callId('/v1/realtime/calls/rtc_qa'),'rtc_qa');
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  return url.endsWith('/hangup')?new Response(null,{status:200}):new Response(sdp,{status:201,headers:{Location:'/v1/realtime/calls/rtc_qa'}});
 };
 assert.equal(calls.length,0);
 const result=await v.connectProvider({fetcher,credential:'QA_NOT_A_REAL_KEY',sdp,session:c,safetyId:'qa'});
 assert.equal(result.id,'rtc_qa');
 assert.equal(calls[0].url,'https://api.openai.com/v1/realtime/calls');
 assert.equal(JSON.parse(calls[0].options.body.get('session')).reasoning.effort,'minimal');
 assert.ok(await v.disconnectProvider({fetcher,credential:'QA_NOT_A_REAL_KEY',id:result.id}));
 assert.equal(calls[1].url,'https://api.openai.com/v1/realtime/calls/rtc_qa/hangup');
 await assert.rejects(v.disconnectProvider({fetcher,credential:'QA_NOT_A_REAL_KEY',id:'../bad'}));
 assert.equal(calls.length,2,'only synthetic signaling and hangup');
 const page=fs.readFileSync(path.join(__dirname,'../voice-bridge/index.html'),'utf8');
 assert.match(page,/id="classic"/);
 assert.match(page,/Nincs API-hívás/);
 assert.doesNotMatch(page,/getUserMedia|RTCPeerConnection|connectProvider\(/);
});

test('Voice Bridge settings are centralized and Classic uses local project configuration',()=>{
 const admin=fs.readFileSync(path.join(__dirname,'../../../healthhub/hh-ask-lena-project-admin-v756.js'),'utf8');
 const front=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const voice=fs.readFileSync(path.join(__dirname,'../voice-bridge/index.html'),'utf8');
 assert.match(admin,/voiceSettings\.id='hhLenaVoiceBridgeAdmin'/);
 assert.match(admin,/new URL\('\.\/voice-bridge\/index\.html\?v=native56-2',lenaAdminBase\)/);
 assert.match(admin,/box\.append\(h,info,label,inp,controls,status,note,keySettings,voiceSettings,voiceNote\)/);
 assert.doesNotMatch(front,/id="voiceBridgeAdmin"/);
 assert.match(front,/keyAdminLink'\)\.href='\.\.\/\.\.\/healthhub\/index\.html\?sh9nav=admin&sh9cfg=asklena'/);
 assert.match(voice,/hh-chatgpt-project-shortcut-v712/);
 assert.doesNotMatch(voice,/href="https:\/\/chatgpt\.com\/g\/g-p-/);
 const base=new URL('../sh9/ask-lena/?admin=1','https://example.com/berlet-app/healthhub/hh-ask-lena-project-admin-v756.js');
 assert.equal(new URL('./voice-bridge/',base).pathname,'/berlet-app/sh9/ask-lena/voice-bridge/');
 assert.equal(new URL('../../../healthhub/index.html?sh9nav=admin&sh9cfg=asklena',new URL('./voice-bridge/',base)).pathname,'/berlet-app/healthhub/index.html');
});

test('Central Admin has a dedicated red Ask Lena and Lilli category',()=>{
 const root=path.join(__dirname,'../../../healthhub');
 const u=fs.readFileSync(path.join(root,'hh-unified-admin-v745.js'),'utf8');
 const m=fs.readFileSync(path.join(root,'hh-admin-mobile-focus-v748.js'),'utf8');
 const a=fs.readFileSync(path.join(root,'hh-ask-lena-project-admin-v756.js'),'utf8');
 for(const code of [u,m,a])new vm.Script(code);
 assert.ok(u.includes("id:'lena',label:'✦ Ask Léna & Lilli'"));
 assert.ok(u.includes("if(el.id==='hhAskLenaProjectAdminV756')return 'lena';"));
 assert.ok(m.includes("id:'lena',title:'✦ Ask Léna & Lilli'"));
 assert.ok(m.includes('border:2px solid #f08091'));
 assert.ok(m.includes("openLena:()=>select('lena',false)"));
 assert.ok(a.includes("box.dataset.hhAdminGroup='lena'"));
 assert.ok(a.includes('hhLenaVoiceBridgeAdmin'));
 assert.ok(a.includes('openLena?.()'));
});

test('PWA Voice launcher follows the real SHO navigation route and cache-busted assets',()=>{
 const root=path.resolve(__dirname,'../../..');
 const front=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const pilot=fs.readFileSync(path.join(__dirname,'../pwa-voice-pilot-v1.js'),'utf8');
 const home=fs.readFileSync(path.join(root,'sh9/index.html'),'utf8');
 const wiring=fs.readFileSync(path.join(root,'sh9/sho-preview/sho-wiring-v2.js'),'utf8');
 const nav=fs.readFileSync(path.join(root,'sh9/shared/sh9-golden-bottom-nav-v924.js'),'utf8');
 assert.match(home,/sho-wiring-v2\.js\?v=(?:1197-pwa-voice-pilot|1198-connect-one-live)(?=[&"'])/);
 assert.ok(home.includes('sh9-golden-bottom-nav-v924.js?v=936-pwa-voice-pilot'));
 assert.ok(wiring.includes("/berlet-app/sh9/ask-lena/?v=15#'+profile"));
 assert.ok(nav.includes("ASK_FALLBACK='/berlet-app/sh9/ask-lena/?v=15'"));
 assert.ok(front.includes('<script defer src="./pwa-voice-pilot-v1.js?v=58.5"></script>'));
 const program=new vm.Script(pilot);
 function launch({search='?v=15',hash='#z',owner='m',ua='Android Chrome',exists=false}={}){
  const inserts=[],styles=[];
  const field={querySelector:id=>id==='#draft'?{}:null,classList:{add(c){field.cls=c}},insertBefore(a,ref){assert.equal(ref,mic);inserts.push(a)}};
  const mic={closest:sel=>sel==='.voiceField'?field:null};
  const d={readyState:'complete',getElementById(id){return id==='mic'?mic:id==='hhLenaLivePilot'&&exists?{}:null},createElement(tag){return {tag,setAttribute(k,v){this[k]=v}}},head:{appendChild(s){styles.push(s)}}};
  const w={location:{search,hash},navigator:{userAgent:ua},localStorage:{getItem:()=>owner}};
  program.runInNewContext({window:w,document:d,URLSearchParams});
  return {inserts,styles,field};
 }
 for(const opts of [{search:'?lenaVoicePilot=0'},{search:'?admin=1'},{search:'?sh9native=1'},{hash:'',owner:null},{ua:'Desktop Chrome'},{exists:true}])assert.equal(launch(opts).inserts.length,0);
 const a=launch();assert.equal(a.inserts.length,1);assert.equal(a.styles.length,1);
 assert.equal(launch({ua:'Android; wv Version/4.0'}).inserts.length,1);
 assert.equal(launch({hash:'',owner:'z'}).inserts.length,1);
 assert.equal(launch({hash:'#m',owner:'z'}).inserts.length,1);
 assert.equal(launch({hash:'',owner:'m'}).inserts.length,1);
 assert.equal(a.inserts[0].href,'intent://settings?voice=widget#Intent;scheme=healthhubconnect;package=hu.zsoltmonika.healthhubbridge;end');
 assert.ok(a.styles[0].textContent.includes('right:88px;top:50%;transform:translateY(-50%);width:42px;height:42px'));
 assert.equal(a.field.cls,'hh-lena-live-pilot');
 assert.ok(!/performClick|\.click\(|getUserMedia|RTCPeerConnection/.test(pilot));
});
