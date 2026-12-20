// Personal self-hosted SIWC web-search smoke test. No production SDK changes.
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

function replaceOnce(source, from, to) {
  const i=source.indexOf(from);
  if(i<0||source.indexOf(from,i+from.length)>=0)throw Error('SDK_SHAPE_UNSUPPORTED');
  return source.slice(0,i)+to+source.slice(i+from.length);
}
function patch(source) {
  source=replaceOnce(source,'store: false,','tools: [{ type: "web_search" }],\n      tool_choice: "required",\n      store: false,');
  source=replaceOnce(source,'let completed = false;','let completed = false;\n    let webSearchCalls = 0, urlCitations = 0;');
  source=replaceOnce(source,'completed = true;',`completed = true;
        const output = Array.isArray(event.response?.output) ? event.response.output : [];
        webSearchCalls = output.filter(x => x.type === 'web_search_call' && x.status === 'completed').length;
        urlCitations = output.flatMap(x => x.type === 'message' && Array.isArray(x.content) ? x.content : [])
          .flatMap(x => Array.isArray(x.annotations) ? x.annotations : [])
          .filter(x => x.type === 'url_citation' && typeof x.url === 'string' && /^https:\\/\\//i.test(x.url)).length;`);
  return replaceOnce(source,'return { text };','return { text, webSearchCalls, urlCitations };');
}
async function selfTest(){
  const fixture='export function f(event){const request={store: false, stream: true};let completed = false;let text="x";completed = true;return { text };}';
  const modified=patch(fixture);
  assert.ok(modified.includes('tool_choice: "required"'));
  const {f}=await import('data:text/javascript;base64,'+Buffer.from(modified).toString('base64'));
  assert.deepEqual(f({response:{output:[{type:'web_search_call',status:'completed'},{type:'message',content:[{annotations:[{type:'url_citation',url:'https://www.iana.org/'}]}]}]}}),{text:'x',webSearchCalls:1,urlCitations:1});
  assert.deepEqual(f({response:{output:[{type:'web_search_call',status:'failed'},{type:'message',content:[{annotations:[{type:'url_citation',url:'javascript:bad'}]}]}]}}),{text:'x',webSearchCalls:0,urlCitations:0});
  assert.throws(()=>patch('unexpected SDK'),/SDK_SHAPE_UNSUPPORTED/);
  assert.throws(()=>patch(fixture+'; const duplicate={store: false,};'),/SDK_SHAPE_UNSUPPORTED/);
  console.log('WEB_PATCH_SELFTEST=PASS');
}
async function live(){
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  const home=homedir(), local=join(home,'sign-in-with-chatgpt-devkit/packages/local');
  const dir=await mkdtemp(join(local,'.sho-web-test-'));
  try{
    await cp(join(local,'dist'),dir,{recursive:true});
    const path=join(dir,'responses.js');
    await writeFile(path,patch(await readFile(path,'utf8')));
    const {createChatGPT}=await import(join(dir,'index.js'));
    const {createCredentialEncryption}=await import('./credential-encryption.mjs');
    const credentialEncryption=createCredentialEncryption();
    if(!await credentialEncryption.isAvailable())throw Error('ENCRYPTION_HOLD');
    const sdk=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption});
    const session=await sdk.getSession();
    if(session.status!=='connected'||!session.sharing)throw Error('AUTH_HOLD');
    const models=await sdk.listModels({signal:AbortSignal.timeout(60000)});
    const model=models.find(x=>x.slug==='gpt-6.2'||x.slug==='gpt-6-2')??models[0];
    if(!model)throw Error('NO_MODEL');
    console.log('WEB_TEST_MODEL='+model.slug.replace(/[^a-zA-Z0-9._-]/g,'?')+' TOOL_CHOICE=required');
    const start=performance.now();let first=null;
    const result=await sdk.streamResponse({model:model.slug,input:'Use web search to find the official IANA Example Domains page. Answer in one short sentence and cite the official source.',signal:AbortSignal.timeout(120000),onDelta(delta){if(delta.length&&first===null)first=performance.now()-start;}});
    if(!result.text?.trim()||first===null)throw Error('EMPTY_RESPONSE');
    if(!result.webSearchCalls||!result.urlCitations){console.log('WEB_SEARCH=HOLD WEB_CALLS='+result.webSearchCalls+' URL_CITATIONS='+result.urlCitations);process.exitCode=2;return;}
    console.log('WEB_SEARCH=PASS WEB_CALLS='+result.webSearchCalls+' URL_CITATIONS='+result.urlCitations+' TTFT_MS='+Math.round(first)+' TOTAL_MS='+Math.round(performance.now()-start));
  }finally{await rm(dir,{recursive:true,force:true});}
}
try{await selfTest();if(process.argv[2]==='--live')await live();else if(process.argv[2]&&process.argv[2]!=='--self-test')throw Error('INVALID_ARGUMENT');}catch(e){console.error('WEB_SEARCH=HOLD CODE='+(typeof e?.code==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(e.code)?e.code: 'CHECK_CONFIGURATION'));process.exitCode=1;}
