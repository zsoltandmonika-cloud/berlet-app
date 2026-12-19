import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHybridResearch,enrichMaxPayload,nativeEvidence} from './hybrid-core.mjs';
import {createGoogleResearchProviders} from './hybrid-google.mjs';
import {applyHybridPatch} from './hybrid-edge-patch.mjs';
const safeURL=x=>{try{const u=new URL(x);return u.protocol==='https:'&&u.hostname==='example.com'&&!u.username&&!u.password?u.href:null}catch{return null}};
const privacyCheck=q=>/PRIVATE_FIXTURE/i.test(q);
const context={scope:'fixture:a',question:'public product',history:[],privateMode:false};
const text={url:'https://example.com/product',title:'Product',snippet:'Public result'};
const image={image:'https://example.com/photo.png',source:text.url,label:'Photo'};
const pause=()=>new Promise(r=>setImmediate(r));
test('two independent retrieval adapters start before either completes; cached evidence avoids retrieval',async()=>{
 let time=1000;const r=createHybridResearch({safeURL,privacyCheck,now:()=>time});
 const started=[],release=[];
 const providers=[()=>{started.push('text');return new Promise(res=>release.push(()=>res({text:[text,text]})))},()=>{started.push('image');return new Promise(res=>release.push(()=>res({images:[image]})))}];
 const pending=r.collect(context,{providers,publicTopic:'public product'});await pause();
 assert.deepEqual(started,['text','image']);release.forEach(f=>f());
 const first=await pending;assert.equal(first.state,'prefetched');assert.equal(first.evidence.text.length,1);assert.equal(first.evidence.images.length,1);
 time+=40;const hit=await r.collect(context,{providers,publicTopic:'public product'});assert.equal(hit.state,'hit');assert.equal(hit.ageMs,40);assert.equal(started.length,2);
 time+=1800000;assert.equal((await r.collect(context)).state,'miss');
});
test('cache is isolated by authenticated scope, exact question and conversation context',async()=>{
 const r=createHybridResearch({safeURL,privacyCheck});assert.equal(r.remember(context,{text:[text]}),true);
 assert.equal((await r.collect({...context,scope:'fixture:b'})).state,'miss');
 assert.equal((await r.collect({...context,question:'different product'})).state,'miss');
 assert.equal((await r.collect({...context,history:[['q','a']]})).state,'bypass');
 assert.equal((await r.collect({...context,privateMode:true})).state,'bypass');
 let called=0;const providers=[()=>{called++;return {text:[text]}}];
 assert.equal((await r.collect({...context,question:'PRIVATE_FIXTURE'},{providers,publicTopic:'public'})).state,'bypass');
 assert.equal((await r.collect({...context,question:'other'},{providers,publicTopic:'PRIVATE_FIXTURE'})).state,'miss');
 assert.equal(called,0);
});
test('no explicit public topic means no external call; failure keeps native MAX available',async()=>{
 const r=createHybridResearch({safeURL,privacyCheck});let called=0;
 const providers=[()=>{called++;throw Error('offline')},()=>{called++;return {text:[text,{url:'http://example.com/insecure'}]}}];
 assert.equal((await r.collect(context,{providers})).state,'miss');assert.equal(called,0);
 const got=await r.collect(context,{providers,publicTopic:'public product'});assert.equal(got.state,'prefetched');assert.equal(got.evidence.text.length,1);assert.equal(got.fulfilled,1);
 const other={...context,question:'unavailable'};
 assert.equal((await r.collect(other,{providers:[providers[0]],publicTopic:'public product'})).state,'miss');
 assert.equal((await r.collect(other)).state,'miss');
});
test('cancellation returns without waiting for a stalled adapter and does not populate cache',async()=>{
 const r=createHybridResearch({safeURL,privacyCheck}),ctrl=new AbortController();
 const pending=r.collect(context,{providers:[()=>new Promise(()=>{})],publicTopic:'public product',signal:ctrl.signal});await pause();ctrl.abort();
 await assert.rejects(pending,e=>e.name==='AbortError');assert.equal((await r.collect(context)).state,'miss');
});
test('seeded MAX payload retains model, reasoning, context, tools, output and native research',()=>{
 const payload={model:'gpt-6.2-sol',reasoning:{effort:'max'},max_output_tokens:128000,tools:[{type:'web_search',search_context_size:'high',return_token_budget:'unlimited'}],parallel_tool_calls:true,tool_choice:'auto',input:JSON.stringify({question:'public product',history:[]}),instructions:'MAX'};
 const next=enrichMaxPayload(payload,{text:[text],images:[image]},300);
 for(const key of ['model','reasoning','max_output_tokens','tools','parallel_tool_calls','tool_choice'])assert.deepEqual(next[key],payload[key]);
 const data=JSON.parse(next.input);assert.equal(data.prefetchedPublicEvidence.ageMs,300);assert.match(data.prefetchedPublicEvidence.status,/unverified/);
 assert.equal(enrichMaxPayload(payload,{text:[],images:[]}),payload);
});
test('native provider evidence is normalized without inventing calls or accepting unsafe URLs',()=>{
 const out={output:[{type:'web_search_call',results:[{type:'text_result',...text},{type:'text_result',url:'http://example.com/unsafe'},{type:'image_result',thumbnail_url:image.image,source_website_url:image.source,caption:'Photo'}]}]};
 assert.deepEqual(nativeEvidence(out,safeURL),{text:[text],images:[image]});
});
test('Google adapters require shared free-quota authorization and start independent searches concurrently',async()=>{
 const started=[],resolveSearch=[];let reserves=0,accounts=0;
 const fetcher=async raw=>{const u=new URL(raw);if(u.pathname==='/account.json'){accounts++;return {ok:true,json:async()=>({plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})}}started.push(u.searchParams.get('engine'));return new Promise(resolve=>resolveSearch.push(()=>resolve({ok:true,json:async()=>u.searchParams.get('engine')==='google'?{organic_results:[{link:text.url,title:text.title,snippet:text.snippet}]}:{images_results:[{thumbnail:image.image,link:image.source,title:image.label}]}})))};
 const providers=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async r=>{reserves++;assert.equal(r.count,2);return true}});
 const h=createHybridResearch({safeURL,privacyCheck});const pending=h.collect(context,{providers,publicTopic:'public product'});await pause();
 assert.equal(accounts,1);assert.equal(reserves,1);assert.deepEqual(started.sort(),['google','google_images']);resolveSearch.forEach(f=>f());
 assert.equal((await pending).evidence.images.length,1);
 const denied=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async()=>false});
 await h.collect({...context,question:'other'},{providers:denied,publicTopic:'public product'});assert.equal(started.length,2);
 assert.deepEqual(createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL}),[]);
});
test('patch fails closed on unknown server baseline',()=>assert.throws(()=>applyHybridPatch('unrelated source'),/exact base/));
