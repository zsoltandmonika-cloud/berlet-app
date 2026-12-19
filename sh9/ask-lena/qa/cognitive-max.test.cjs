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
 vm.runInContext(section('function publicPreviewURL(','function selectPhoto(')+section('function normalizeMedia(','function makeReplyFigure(')+section('function streamFrames(','function showStreamPreview(')+section('function showStreamPreview(','function endStreamPreview(')+section('async function receiveAsk(','function formatSearchElapsed('),ctx);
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

function qaHarness(){
 const reports=[],resolvers=[];
 const ctx=vm.createContext({performance:{now:()=>2000},request:(_path,options)=>{reports.push(JSON.parse(options.body));return new Promise(resolve=>resolvers.push(resolve))}});
 vm.runInContext(section('function qaReportPayload(','function traceServer('),ctx);
 return {ctx,reports,resolvers};
}
test('QA sends immediate text timing and one ordered late-media snapshot',async()=>{
 const {ctx,reports,resolvers}=qaHarness(),run={id:'1234abcd',start:0,events:[{side:'client',phase:'render_done',ms:1000}]};
 const a=ctx.beginQAMedia(run),b=ctx.beginQAMedia(run);
 ctx.submitQAReport(run);await Promise.resolve();
 assert.equal(reports.length,1);assert.equal(reports[0].image_loaded,0);
 run.events.push({side:'client',phase:'image_loaded',ms:1100});a();a();
 run.events.push({side:'client',phase:'image_error',ms:1200});b();b();
 assert.equal(reports.length,1,'late report must not overtake initial');
 resolvers[0]({ok:true});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reports.length,2);
 assert.equal(reports[1].image_loaded,1);assert.equal(reports[1].image_failed,1);
 assert.equal(reports[1].image_first_ms,1100);assert.equal(reports[1].total_ms,1000);
 assert.equal(reports[1].traceId,'1234abcd');assert.equal(reports[1].outcome,'completed');
 assert.ok(!('question' in reports[1])&&!('answer' in reports[1])&&!('history' in reports[1]));
 resolvers[1]({ok:true});await run.qaDelivery;
 ctx.submitQAReport(run);assert.equal(reports.length,2);
});
test('QA retains immediate report if media never completes; cancelled runs do not supplement',async()=>{
 const {ctx,reports,resolvers}=qaHarness(),run={id:'1234abcd',start:0,events:[{side:'client',phase:'user_cancel',ms:1000}]};
 const settle=ctx.beginQAMedia(run);ctx.submitQAReport(run);await Promise.resolve();
 assert.equal(reports.length,1);assert.equal(reports[0].outcome,'interrupted');
 resolvers[0]({ok:true});await run.qaDelivery;
 run.events.push({side:'client',phase:'image_loaded',ms:1200});settle();await Promise.resolve();
 assert.equal(reports.length,1);
});
test('QA does not send redundant image snapshot when no new image events occurred',async()=>{
 const {ctx,reports,resolvers}=qaHarness(),run={id:'1234abcd',start:0,events:[{side:'client',phase:'render_done',ms:1000}]};
 const settle=ctx.beginQAMedia(run);ctx.submitQAReport(run);await Promise.resolve();
 resolvers[0]({ok:true});await run.qaDelivery;
 settle();await Promise.resolve();assert.equal(reports.length,1);
});
