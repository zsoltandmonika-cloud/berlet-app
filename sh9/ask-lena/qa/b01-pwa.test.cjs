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
 const ctx=vm.createContext({URL,TextEncoder,TextDecoder,DOMException,Map,Set,Array,JSON,Number,String,Promise,clearTimeout,document:{createElement:t=>new Element(t)},$,activeSearch:search,msg(){},syncAnswerView(){},makeReplyFigure:d=>({type:'image',src:d.image}),traceClient:(run,phase,extra)=>events.push({phase,...extra}),traceServer:(run,e)=>events.push(e),renderWorkProgress(){},console});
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
 assert.equal(h.search.preview.gallery.children.length,1);assert.equal(h.search.preview.evidence.open,false);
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
test('parallel fallback and dedup code remain present',()=>{
 assert.match(html,/Promise\.any\(\[google\(\),commons\(\)\]\)/);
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


test('production Ask Lena routes only explicit MAX ask to V15 and preserves the normal engine',()=>{
 const production=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const start=production.indexOf("const res=await fetch(server+'/functions/v1/'+");
 assert.ok(start>=0);
 const route=production.slice(start).match(/fetch\(server\+'\/functions\/v1\/'\+(.+?),\{signal:options.signal/);
 assert.ok(route,'actual production endpoint expression required');
 const endpoint=(action,cognitiveMax)=>vm.runInNewContext(route[1],{action,cognitiveMax});
 assert.equal(endpoint('ask',true),'sho-lena-hybrid-v15-test');
 assert.equal(endpoint('ask',false),'sho-lena2');
 for(const mode of [true,false]){
  assert.equal(endpoint('image',mode),'sho-lena-cognitive-v1');
  for(const action of ['status','save','clear'])assert.equal(endpoint(action,mode),'sho-lena2');
  for(const action of ['movie','music','movie-long','movie-intro'])assert.equal(endpoint(action,mode),'sho-lena2-'+action);
 }
 assert.match(production,/const cognitiveMax=new URLSearchParams\(location.search\).get\('engine'\)==='max';/);
 assert.match(production,/id="missionControlPreview"/);
 assert.match(production,/id="lenaDemoIntro"/);
 for(const m of production.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
});


test('production MAX client displays safe evidence before model text and preserves final stream',async()=>{
 const production=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const h=harness();
 const section=(a,b)=>{const i=production.indexOf(a),j=production.indexOf(b,i);assert.ok(i>=0&&j>i);return production.slice(i,j)};
 vm.runInContext(section('function privatePhotoQuestion(','function photoPolicy(')+section('function showStreamPreview(','function endStreamPreview(')+section('async function receiveAsk(','function formatSearchElapsed('),h.ctx);
 let n=0,cancelled=false,released=false;
 const frames=[{type:'activity',phase:'web',count:1},{type:'evidence',rows:[good,good,{url:'https://127.0.0.1/a',title:'unsafe'}]},{type:'media',media:[image,image]},{type:'preview',text:'Szöveg'},{type:'final',data:{answer:'OK'}}];
 const r={headers:{get:()=> 'text/event-stream'},body:{getReader:()=>({read:async()=>{
  if(n===2){assert.equal(h.search.earlyEvidence.size,1);assert.equal(h.search.preview.evidenceRows.children.length,1);assert.equal(h.nodes.get('latest').hidden,false);assert.equal(h.search.preview.content.textContent,'')}
  if(n===3){assert.equal(h.search.preview.gallery.children.length,1)}
  return n<frames.length?{value:new TextEncoder().encode(frame(frames[n++])),done:false}:{done:true};
 },cancel:async()=>{cancelled=true},releaseLock:()=>{released=true}})}};
 const result=await h.ctx.receiveAsk(r,h.search,'Public QA');assert.equal(result.answer,'OK');assert.ok(cancelled&&released);
 assert.equal(h.search.preview.content.textContent,'Szöveg');
 const protectedH=harness();vm.runInContext(section('function privatePhotoQuestion(','function photoPolicy(')+section('function showStreamPreview(','function endStreamPreview(')+section('async function receiveAsk(','function formatSearchElapsed('),protectedH.ctx);
 let k=0;const frames2=[{type:'evidence',rows:[good]},{type:'media',media:[image]},{type:'final',data:{answer:'Private'}}];
 const response2={headers:{get:()=> 'text/event-stream'},body:{getReader:()=>({read:async()=>k<frames2.length?{value:new TextEncoder().encode(frame(frames2[k++])),done:false}:{done:true},cancel:async()=>{},releaseLock:()=>{}})}};
 assert.equal((await protectedH.ctx.receiveAsk(response2,protectedH.search,'A lakcímem')).answer,'Private');assert.equal(protectedH.search.preview,undefined);assert.equal(protectedH.search.earlyEvidence,undefined);
});
