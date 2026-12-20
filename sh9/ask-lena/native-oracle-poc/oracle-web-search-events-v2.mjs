// Personal self-hosted SIWC web-search smoke test. No production SDK changes.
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
  function addCitation(a, bucket){
    if(a?.type!=='url_citation'||typeof a.url!=='string'||!a.url.startsWith('https://'))return;
    const k=JSON.stringify([a.url,a.start_index??null,a.end_index??null]);
    citations.add(k);bucket.add(k);
  }
  function inspectItem(item,bucket,citationBucket){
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
      if(type==='response.output_item.done')inspectItem(event.item,streamCalls,streamCitations);
      if(type==='response.content_part.done')for(const a of Array.isArray(event.part?.annotations)?event.part.annotations:[])addCitation(a,streamCitations);
      if(type==='response.completed')for(const item of Array.isArray(event.response?.output)?event.response.output:[])inspectItem(item,finalCalls,finalCitations);
    },
    summary(){return {webSearchCalls:new Set([...streamCalls,...finalCalls]).size,urlCitations:citations.size,streamCalls:streamCalls.size,finalCalls:finalCalls.size,streamCitations:streamCitations.size,finalCitations:finalCitations.size,eventCounts:Object.fromEntries([...kinds].sort())};}
  };
}
function patch(source){
  source=replaceOnce(source,'store: false,','tools: [{ type: "web_search" }],\n      tool_choice: "required",\n      store: false,','REQUEST');
  source=replaceOnce(source,'let completed = false;','let completed = false;\n    const webObserver = ('+observer.toString()+')();','OBSERVER');
  const guard=/if\s*\(\s*!isObject\(event\)\s*\)\s*continue\s*;/g;
  if([...source.matchAll(guard)].length!==1)throw Error('SDK_SHAPE_UNSUPPORTED:EVENT_GUARD');
  source=source.replace(guard,match=>match+'\n      webObserver.observe(event);');
  return replaceOnce(source,'return { text };','return { text, ...webObserver.summary() };','RESULT');
}
async function selfTest(){
  const fixture='export function f(events){const request={store: false, stream: true};let completed = false;let text="x";for(const event of events){if (!isObject(event)) continue;}return { text };} function isObject(x){return !!x&&typeof x==="object";}';
  const modified=patch(fixture);
  assert.ok(modified.includes('tool_choice: "required"'));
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
  console.log('WEB_EVENT_SELFTEST=PASS');
}
async function live(){
  phase='VM_SETUP';
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  const home=homedir(), local=join(home,'sign-in-with-chatgpt-devkit/packages/local');
  const dir=await mkdtemp(join(local,'.sho-web-test-'));
  try{
    phase='SDK_COPY';
    await cp(join(local,'dist'),dir,{recursive:true});
    const path=join(dir,'responses.js');
    phase='SDK_PATCH';
    await writeFile(path,patch(await readFile(path,'utf8')));
    console.log('SDK_PATCH=PASS');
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
    const model=models.find(x=>x.slug==='gpt-6.2'||x.slug==='gpt-6-2')??models[0];
    if(!model)throw Error('NO_MODEL');
    console.log('WEB_TEST_MODEL='+model.slug.replace(/[^a-zA-Z0-9._-]/g,'?')+' TOOL_CHOICE=required');
    phase='LIVE_REQUEST';
    const start=performance.now();let first=null;
    const result=await sdk.streamResponse({model:model.slug,input:'Use web search to find the official IANA Example Domains page. Answer in one short sentence and cite the official source.',signal:AbortSignal.timeout(120000),onDelta(delta){if(delta.length&&first===null)first=performance.now()-start;}});
    phase='EVIDENCE';
    console.log('WEB_EVENT_COUNTS='+JSON.stringify(result.eventCounts));
    console.log('WEB_EVIDENCE STREAM_CALLS='+result.streamCalls+' FINAL_CALLS='+result.finalCalls+' STREAM_CITATIONS='+result.streamCitations+' FINAL_CITATIONS='+result.finalCitations);
    if(!result.text?.trim()||first===null)throw Error('EMPTY_RESPONSE');
    if(!result.webSearchCalls||!result.urlCitations){console.log('WEB_SEARCH=HOLD WEB_CALLS='+result.webSearchCalls+' URL_CITATIONS='+result.urlCitations);process.exitCode=2;return;}
    console.log('WEB_SEARCH=PASS WEB_CALLS='+result.webSearchCalls+' URL_CITATIONS='+result.urlCitations+' TTFT_MS='+Math.round(first)+' TOTAL_MS='+Math.round(performance.now()-start));
  }finally{await rm(dir,{recursive:true,force:true});}
}
try{await selfTest();if(process.argv[2]==='--live')await live();else if(process.argv[2]&&process.argv[2]!=='--self-test')throw Error('INVALID_ARGUMENT');}catch(e){console.error('WEB_SEARCH=HOLD PHASE='+phase+' CODE='+(typeof e?.message==='string'&&/^SDK_SHAPE_UNSUPPORTED:(REQUEST|OBSERVER|EVENT_GUARD|RESULT)$/.test(e.message)?e.message:typeof e?.code==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(e.code)?e.code: 'CHECK_CONFIGURATION'));process.exitCode=1;}
