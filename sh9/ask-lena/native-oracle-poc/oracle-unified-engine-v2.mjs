// Personal self-hosted unified native engine PoC. No production SDK changes or remote endpoint.
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

let phase = 'SELFTEST';
function replaceOnce(source, from, to, label='UNKNOWN') {
  const i=source.indexOf(from);
  if(i<0||source.indexOf(from,i+from.length)>=0)throw Error('SDK_SHAPE_UNSUPPORTED:'+label);
  return source.slice(0,i)+to+source.slice(i+from.length);
}
// Track only metadata. No query text, source URL, response text or credentials in logs.
function observer(){
  const kinds=new Map(), streamCalls=new Set(), finalCalls=new Set(), citations=new Set(), streamCitations=new Set(), finalCitations=new Set();
  const images=new Set(),streamImages=new Set(),finalImages=new Set();
  const sourceRows=new Map(),mediaRows=new Map();
  let resultArrays=0,rawImageRows=0,rejectedImageRows=0;
  function safeURL(value){
    if(typeof value!=='string'||value.length>8192)return false;
    try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password;}catch{return false;}
  }
  function addCitation(a, bucket){
    if(a?.type!=='url_citation'||!safeURL(a.url))return;
    if(sourceRows.size<50&&!sourceRows.has(a.url))sourceRows.set(a.url,{url:a.url,title:typeof a.title==='string'?a.title.slice(0,300):''});
    const k=JSON.stringify([a.url,a.start_index??null,a.end_index??null]);
    citations.add(k);bucket.add(k);
  }
  function inspectItem(item,bucket,citationBucket,imageBucket){
    if(item?.type==='web_search_call'&&Array.isArray(item.results)){
    resultArrays++;
    for(const result of item.results){
      if(result?.type==='image_result'){rawImageRows++;if(!safeURL(result.image_url)||!safeURL(result.source_website_url))rejectedImageRows++;}
      if(result?.type==='image_result'&&safeURL(result.image_url)&&safeURL(result.source_website_url)){
        images.add(result.image_url);imageBucket.add(result.image_url);
        if(mediaRows.size<12&&!mediaRows.has(result.image_url))mediaRows.set(result.image_url,{image:result.image_url,source:result.source_website_url,caption:typeof result.caption==='string'?result.caption.slice(0,500):'',...(safeURL(result.thumbnail_url)?{thumbnail:result.thumbnail_url}:{})});
      }
    }
    }
    if(item?.type==='web_search_call'&&item.status==='completed'&&typeof item.id==='string')bucket.add(item.id);
    for(const c of Array.isArray(item?.content)?item.content:[])
      for(const a of Array.isArray(c?.annotations)?c.annotations:[])addCitation(a,citationBucket);
  }
  return {
    observe(event){
      const type=event?.type;
      if(typeof type!=='string')return;
      const safe=/^response\.[a-z_]+(?:\.[a-z_]+){0,4}$/.test(type)?type:'other';
      if(kinds.has(safe)||kinds.size<100)kinds.set(safe,(kinds.get(safe)??0)+1);
      if(type==='response.web_search_call.completed'&&typeof event.item_id==='string')streamCalls.add(event.item_id);
      if(type==='response.output_text.annotation.added')addCitation(event.annotation,streamCitations);
      if(type==='response.output_item.done')inspectItem(event.item,streamCalls,streamCitations,streamImages);
      if(type==='response.content_part.done')for(const a of Array.isArray(event.part?.annotations)?event.part.annotations:[])addCitation(a,streamCitations);
      if(type==='response.completed')for(const item of Array.isArray(event.response?.output)?event.response.output:[])inspectItem(item,finalCalls,finalCitations,finalImages);
    },
    summary(){return {webSearchCalls:new Set([...streamCalls,...finalCalls]).size,urlCitations:citations.size,streamCalls:streamCalls.size,finalCalls:finalCalls.size,streamCitations:streamCitations.size,finalCitations:finalCitations.size,imageResults:images.size,streamImages:streamImages.size,finalImages:finalImages.size,sources:[...sourceRows.values()],media:[...mediaRows.values()],resultArrays,rawImageRows,rejectedImageRows,eventCounts:Object.fromEntries([...kinds].sort())};}
  };
}
function patch(source,mode='visual'){
  if(!['text','web','visual','image'].includes(mode))throw Error('INVALID_MODE');
  if(mode==='visual')source=replaceOnce(source,'store: false,','tools: [{ type: "web_search", search_content_types: ["image", "text"], image_settings: { max_results: 3, caption: true } }],\n      include: ["web_search_call.results"],\n      tool_choice: "required",\n      store: false,','REQUEST');
  if(mode==='image')source=replaceOnce(source,'store: false,','tools: [{ type: "web_search", search_content_types: ["image"], image_settings: { max_results: 3, caption: true } }],\n      include: ["web_search_call.results"],\n      tool_choice: "required",\n      store: false,','REQUEST');
  if(mode==='web')source=replaceOnce(source,'store: false,','tools: [{ type: "web_search" }],\n      tool_choice: "required",\n      store: false,','REQUEST');
  source=replaceOnce(source,'let completed = false;','let completed = false;\n    const webObserver = ('+observer.toString()+')();','OBSERVER');
  const guard=/if\s*\(\s*!isObject\(event\)\s*\)\s*continue\s*;/g;
  if([...source.matchAll(guard)].length!==1)throw Error('SDK_SHAPE_UNSUPPORTED:EVENT_GUARD');
  source=source.replace(guard,match=>match+'\n      webObserver.observe(event);');
  return replaceOnce(source,'return { text };','return { text, ...webObserver.summary() };','RESULT');
}
function classify(mode,result,assembled,first){
  if(first===null||result.text!==assembled||!assembled.trim())return {status:'HOLD',answerReady:false,mediaReady:false};
  const mediaReady=result.media.length>0;
  if(mode==='text')return assembled.trim()==='SHO_UNIFIED_OK'&&!result.webSearchCalls&&!result.sources.length&&!mediaReady?{status:'PASS',answerReady:true,mediaReady:false}:{status:'HOLD',answerReady:false,mediaReady};
  if(mode==='image')return result.webSearchCalls>0&&mediaReady?{status:'PASS',answerReady:true,mediaReady:true}:{status:'HOLD',answerReady:false,mediaReady};
  if(!result.webSearchCalls||!result.sources.length)return {status:'HOLD',answerReady:false,mediaReady};
  return {status:mode==='visual'&&!mediaReady?'PARTIAL':'PASS',answerReady:true,mediaReady};
}
async function selfTest(){
  const fixture='export function f(events){const request={store: false, stream: true};let completed = false;let text="x";for(const event of events){if (!isObject(event)) continue;}return { text };} function isObject(x){return !!x&&typeof x==="object";}';
  const modified=patch(fixture);
  assert.ok(modified.includes('tool_choice: "required"'));
  assert.ok(modified.includes('search_content_types: ["image", "text"]'));
  assert.ok(modified.includes('include: ["web_search_call.results"]'));
  const {f}=await import('data:text/javascript;base64,'+Buffer.from(modified).toString('base64'));
  const annotation={type:'url_citation',url:'https://www.iana.org/',start_index:0,end_index:1};
  const streaming=[{type:'response.web_search_call.completed',item_id:'ws1'},{type:'response.output_text.annotation.added',annotation},{type:'response.completed',response:{output:[]}}];
  const s=f(streaming);assert.equal(s.webSearchCalls,1);assert.equal(s.urlCitations,1);assert.equal(s.streamCalls,1);assert.equal(s.finalCalls,0);
  const completed={type:'response.completed',response:{output:[{type:'web_search_call',status:'completed',id:'ws1'},{type:'message',content:[{annotations:[annotation]}]}]}};
  const both=f([...streaming.slice(0,2),completed]);assert.equal(both.webSearchCalls,1);assert.equal(both.urlCitations,1);assert.equal(both.finalCalls,1);assert.equal(both.finalCitations,1);
  const no=f([{type:'response.web_search_call.searching',item_id:'ws1'},{type:'response.completed',response:{output:[]}}]);assert.equal(no.webSearchCalls,0);assert.equal(no.urlCitations,0);
  const multiline=fixture.replace('if (!isObject(event)) continue;', 'if (!isObject(event))\n    continue;');
  const {f:compiled}=await import('data:text/javascript;base64,'+Buffer.from(patch(multiline)).toString('base64'));
  assert.equal(compiled(streaming).webSearchCalls,1);
  assert.throws(()=>patch(fixture.replace('if (!isObject(event)) continue;','if (!event) continue;')),/SDK_SHAPE_UNSUPPORTED:EVENT_GUARD/);
  assert.throws(()=>patch('unexpected SDK'),/SDK_SHAPE_UNSUPPORTED/);
  const pic={type:'image_result',image_url:'https://example.org/a.jpg',source_website_url:'https://example.org/page'};
  const item={type:'web_search_call',status:'completed',id:'ws1',results:[pic,{...pic},{...pic,image_url:'javascript:bad'},{...pic,source_website_url:'https://user:pass@example.org/'}]};
  const visuals=f([{type:'response.output_item.done',item},{type:'response.completed',response:{output:[item]}}]);
  assert.equal(visuals.imageResults,1);assert.equal(visuals.streamImages,1);assert.equal(visuals.finalImages,1);
  assert.equal(f([{type:'response.output_item.done',item:{...item,results:[]}}]).imageResults,0);
  assert.equal(visuals.media.length,1);assert.equal(visuals.media[0].source,'https://example.org/page');
  assert.equal(both.sources.length,1);assert.equal(both.sources[0].url,annotation.url);
  assert.ok(!patch(fixture,'text').includes('tool_choice: "required"'));
  assert.ok(patch(fixture,'web').includes('tools: [{ type: "web_search" }]'));
  assert.ok(!patch(fixture,'web').includes('search_content_types:'));
  assert.throws(()=>patch(fixture,'bad'),/INVALID_MODE/);
  assert.ok(patch(fixture,'image').includes('search_content_types: ["image"]'));
  assert.equal(visuals.rawImageRows,8);assert.equal(visuals.rejectedImageRows,4);
  const sample={text:'a',webSearchCalls:2,sources:[{}],media:[]};
  assert.deepEqual(classify('visual',sample,'a',1),{status:'PARTIAL',answerReady:true,mediaReady:false});
  assert.equal(classify('visual',{...sample,media:[{}]},'a',1).status,'PASS');
  assert.equal(classify('visual',{...sample,sources:[]},'a',1).status,'HOLD');
  assert.equal(classify('visual',sample,'wrong',1).status,'HOLD');
  assert.equal(classify('image',{...sample,sources:[],media:[{}]},'a',1).status,'PASS');
  console.log('UNIFIED_SELFTEST=PASS');
}
const prompts={
  text:'Reply with exactly SHO_UNIFIED_OK and no other text.',
  web:'Use web search to find the official IANA Example Domains page. Answer in one short sentence and cite the official source.',
  visual:'Search the web for photographs of the Matterhorn in Switzerland, including image results and supporting text sources. Give one short factual sentence and cite a source.',
  image:'Find photographs of the Matterhorn in Switzerland using image search. Return actual image results and a brief textual acknowledgement.'
};
async function live(mode){
  phase='VM_SETUP';
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  const home=homedir(), local=join(home,'sign-in-with-chatgpt-devkit/packages/local');
  const dir=await mkdtemp(join(local,'.sho-unified-test-'));
  try{
    phase='SDK_COPY';
    await cp(join(local,'dist'),dir,{recursive:true});
    const path=join(dir,'responses.js');
    phase='SDK_PATCH';
    await writeFile(path,patch(await readFile(path,'utf8'),mode));
    phase='SDK_IMPORT';
    const {createChatGPT}=await import(join(dir,'index.js'));
    const {createCredentialEncryption}=await import('./credential-encryption.mjs');
    phase='ENCRYPTION';
    const credentialEncryption=createCredentialEncryption();
    if(!await credentialEncryption.isAvailable())throw Error('ENCRYPTION_HOLD');
    const sdk=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption});
    phase='SESSION';
    const session=await sdk.getSession();
    if(session.status!=='connected'||!session.sharing)throw Error('AUTH_HOLD');
    phase='MODELS';
    const models=await sdk.listModels({signal:AbortSignal.timeout(60000)});
    const model=models.find(x=>x.slug==='gpt-6.3-astra')??models.find(x=>x.slug==='gpt-6.2'||x.slug==='gpt-6-2')??models[0];
    if(!model)throw Error('NO_MODEL');
    phase='LIVE_REQUEST';
    const start=performance.now();let first=null,assembled='';
    const result=await sdk.streamResponse({model:model.slug,input:prompts[mode],signal:AbortSignal.timeout(120000),onDelta(delta){if(delta.length&&first===null)first=performance.now()-start;assembled+=delta;}});
    phase='EVIDENCE';
    const total=Math.round(performance.now()-start);
    const qa=classify(mode,result,assembled,first);
    console.log('UNIFIED_MODE='+mode.toUpperCase()+' RESULT='+qa.status+' ANSWER_READY='+Number(qa.answerReady)+' MEDIA_READY='+Number(qa.mediaReady)+' WEB_CALLS='+result.webSearchCalls+' SOURCES='+result.sources.length+' IMAGES='+result.media.length+' TTFT_MS='+Math.round(first??0)+' TOTAL_MS='+total);
    if(mode==='visual'||mode==='image')console.log('IMAGE_DIAGNOSTIC RESULT_ARRAYS='+result.resultArrays+' RAW_IMAGE_ROWS='+result.rawImageRows+' REJECTED_IMAGE_ROWS='+result.rejectedImageRows);
    return qa.status;
  }finally{await rm(dir,{recursive:true,force:true});}
}
try{
  await selfTest();
  if(process.argv[2]==='--live'){
    const selected=process.argv[3]??'all';
    if(!['all','text','web','visual','image'].includes(selected)||process.argv.length>4)throw Error('INVALID_ARGUMENT');
    let overall='PASS';
    for(const mode of selected==='all'?['text','web','visual']:[selected]){
      const status=await live(mode);if(status==='HOLD'){overall='HOLD';break;}if(status==='PARTIAL')overall='PARTIAL';
    }
    console.log('UNIFIED_ENGINE='+overall+' SCOPE='+selected.toUpperCase()+' PWA=NOT_CONNECTED');
    if(overall==='HOLD')process.exitCode=2;else if(overall==='PARTIAL')process.exitCode=3;
  }else if(process.argv[2]&&process.argv[2]!=='--self-test')throw Error('INVALID_ARGUMENT');
}catch(e){console.error('UNIFIED_ENGINE=HOLD PHASE='+phase+' CODE='+(typeof e?.message==='string'&&/^SDK_SHAPE_UNSUPPORTED:(REQUEST|OBSERVER|EVENT_GUARD|RESULT)$/.test(e.message)?e.message:typeof e?.code==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(e.code)?e.code:'CHECK_CONFIGURATION'));process.exitCode=1;}
