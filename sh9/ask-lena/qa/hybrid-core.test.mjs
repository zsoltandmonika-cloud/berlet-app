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
 const fetcher=async raw=>{const u=new URL(raw);if(u.pathname==='/account.json'){accounts++;return {ok:true,json:async()=>({account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})}}started.push(u.searchParams.get('engine'));return new Promise(resolve=>resolveSearch.push(()=>resolve({ok:true,json:async()=>u.searchParams.get('engine')==='google'?{organic_results:[{link:text.url,title:text.title,snippet:text.snippet}]}:{images_results:[{thumbnail:image.image,link:image.source,title:image.label}]}})))};
 const providers=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async r=>{reserves++;assert.deepEqual(r,{count:2,remaining:2,accountId:'QA_ONLY',periodEnd:'2099-01-01'});return true}});
 const h=createHybridResearch({safeURL,privacyCheck});const pending=h.collect(context,{providers,publicTopic:'public product'});await pause();
 assert.equal(accounts,1);assert.equal(reserves,1);assert.deepEqual(started.sort(),['google','google_images']);resolveSearch.forEach(f=>f());
 assert.equal((await pending).evidence.images.length,1);
 await h.collect({...context,question:'second request'},{providers,publicTopic:'public product'});assert.equal(started.length,2,'a batch cannot reuse authorization');
 assert.equal(reserves,1);
 const denied=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async()=>false});
 await h.collect({...context,question:'other'},{providers:denied,publicTopic:'public product'});assert.equal(started.length,2);
 assert.deepEqual(createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL}),[]);
});
test('patch fails closed on unknown server baseline',()=>assert.throws(()=>applyHybridPatch('unrelated source'),/exact base/));

test('provider account check fails closed on paid plan, invalid period, or non-numeric quota',async()=>{
 const good={account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2};
 for(const changes of [{account_status:'Inactive'},{plan_monthly_price:1},{extra_credits:1},{plan_renewal_date:null},{plan_renewal_date:'2000-01-01'},{plan_searches_left:'2'},{total_searches_left:1},{account_id:''}]){
  let requests=0,reserved=0;
  const fetcher=async url=>{assert.match(url,/\/account\.json/);requests++;return {ok:true,json:async()=>({...good,...changes})}};
  const providers=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async()=>{reserved++;return true}});
  const r=createHybridResearch({safeURL,privacyCheck});assert.equal((await r.collect(context,{providers,publicTopic:'public product'})).state,'miss');
  assert.equal(requests,1);assert.equal(reserved,0);
 }
});
test('provider authorization cannot be reused for a different topic or after a failed reservation',async()=>{
 let searches=0,reservations=0;
 const fetcher=async url=>{const u=new URL(url);if(u.pathname==='/account.json')return {ok:true,json:async()=>({account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})};searches++;return {ok:true,json:async()=>({organic_results:[]})}};
 const [web,images]=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async()=>{reservations++;return true}});
 await web('public product');await images('different public product');await web('public product');
 assert.equal(searches,1);assert.equal(reservations,1);
 const denied=createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:async()=>false});
 await denied[0]('public product');await denied[1]('public product');assert.equal(searches,1);
});

 
import {createSharedQuotaReservation} from './hybrid-quota-rpc.mjs';
test('shared quota RPC adapter maps arguments and is disabled by default',async()=>{
 const calls=[];const rpc=async (...args)=>{calls.push(args);return {data:true,error:null}};
 const request={accountId:'QA_ONLY',periodEnd:'2099-01-01',count:2,remaining:4};
 assert.equal(await createSharedQuotaReservation(rpc)(request),false);
 const reserve=createSharedQuotaReservation(rpc,{enabled:true});
 assert.equal(await reserve(request),true);
 assert.deepEqual(calls,[['sho_hybrid_quota_reserve_v1',{p_account_id:'QA_ONLY',p_period_end:'2099-01-01',p_count:2,p_observed_remaining:4}]]);
 for(const changes of [{count:0},{count:1.5},{remaining:1},{remaining:2147483648},{accountId:''},{periodEnd:'invalid'}])assert.equal(await reserve({...request,...changes}),false);
 assert.equal(calls.length,1);
});
test('shared quota RPC adapter fails closed with no retry on ambiguous or failed result',async()=>{
 const request={accountId:'QA_ONLY',periodEnd:'2099-01-01',count:1,remaining:4};
 for(const response of [{data:false,error:null},{data:'true',error:null},{data:true,error:{message:'failure'}},null,undefined]){
  let calls=0;const reserve=createSharedQuotaReservation(async()=>{calls++;return response},{enabled:true});
  assert.equal(await reserve(request),false);assert.equal(calls,1);
 }
 let calls=0;const reserve=createSharedQuotaReservation(async()=>{calls++;throw Error('timeout')},{enabled:true});
 assert.equal(await reserve(request),false);assert.equal(calls,1);
});

test('integrated shared RPC reservation gates both parallel research providers',async()=>{
 const started=[],rpcCalls=[];let balance=2;
 const rpc=async(name,args)=>{
  rpcCalls.push({name,args});
  if(balance<args.p_count)return {data:false,error:null};
  balance-=args.p_count;return {data:true,error:null};
 };
 const reserve=createSharedQuotaReservation(rpc,{enabled:true});
 const fetcher=async raw=>{
  const u=new URL(raw);
  if(u.pathname==='/account.json')return {ok:true,json:async()=>({account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})};
  const engine=u.searchParams.get('engine');started.push(engine);
  return {ok:true,json:async()=>engine==='google'?{organic_results:[{link:text.url,title:text.title,snippet:text.snippet}]}:{images_results:[{thumbnail:image.image,link:image.source,title:image.label}]}};
 };
 const make=()=>createGoogleResearchProviders({fetcher,apiKey:'FIXTURE_ONLY',safeURL,reserveFreeSearches:reserve});
 const research=createHybridResearch({safeURL,privacyCheck});
 const result=await research.collect(context,{providers:make(),publicTopic:'public product'});
 assert.equal(result.evidence.text.length,1);assert.equal(result.evidence.images.length,1);
 assert.equal(rpcCalls.length,1);assert.equal(rpcCalls[0].args.p_count,2);
 assert.deepEqual(started.sort(),['google','google_images']);assert.equal(balance,0);
 const denied=await research.collect({...context,question:'another public topic'},{providers:make(),publicTopic:'another public topic'});
 assert.equal(denied.state,'miss');assert.equal(rpcCalls.length,2);assert.equal(started.length,2);
});

import {createHybridServer} from './hybrid-server.mjs';
function serverFixture(overrides={}){
 const calls={account:0,search:[],rpc:0,approval:0};
 const payload={model:'gpt-6.2-sol',reasoning:{effort:'max'},tools:[{type:'web_search',search_context_size:'high'}],input:JSON.stringify({question:'public product'}),instructions:'MAX'};
 const server=createHybridServer({safeURL,privacyCheck,apiKey:'FIXTURE_ONLY',enabled:true,allConsumersMigrated:true,
  approvePublicTopic:async()=>{calls.approval++;return true},
  rpc:async()=>{calls.rpc++;return {data:true,error:null}},
  fetcher:async raw=>{
   const u=new URL(raw);
   if(u.pathname==='/account.json'){calls.account++;return {ok:true,json:async()=>({account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})}}
   calls.search.push(u.searchParams.get('q'));
   return {ok:true,json:async()=>u.searchParams.get('engine')==='google'?{organic_results:[{link:text.url,title:text.title,snippet:text.snippet}]}:{images_results:[{thumbnail:image.image,link:image.source,title:image.label}]}};
  },...overrides});
 return {server,calls,payload};
}
test('server composition remains inactive without both trusted activation flags',async()=>{
 for(const config of [{enabled:false},{allConsumersMigrated:false},{approvePublicTopic:undefined}]){
  const {server,calls,payload}=serverFixture(config);
  const got=await server.prepare(context,payload,{publicTopic:'public product'});
  assert.equal(got.result.state,'miss');assert.equal(got.payload,payload);
  assert.deepEqual(calls,{account:0,search:[],rpc:0,approval:0});
 }
});
test('server composition bypasses private requests and requires positive public-topic approval',async()=>{
 const {server,calls,payload}=serverFixture();
 for(const ctx of [{...context,privateMode:true},{...context,history:[['q','a']]},{...context,question:'PRIVATE_FIXTURE'}]){
  const got=await server.prepare(ctx,payload,{publicTopic:'public product'});
  assert.equal(got.result.state,'bypass');assert.equal(got.payload,payload);
 }
 assert.deepEqual(calls,{account:0,search:[],rpc:0,approval:0});
 for(const approvePublicTopic of [async()=>false,async()=>{throw Error('denied')}]){
  const f=serverFixture({approvePublicTopic});
  const got=await f.server.prepare(context,f.payload,{publicTopic:'public product'});
  assert.equal(got.result.state,'miss');assert.equal(f.calls.account,0);assert.equal(f.calls.rpc,0);
 }
});
test('server composition enriches MAX without changing native tools and reuses scoped evidence',async()=>{
 const {server,calls,payload}=serverFixture();
 const got=await server.prepare(context,payload,{publicTopic:'public product'});
 assert.equal(got.result.state,'prefetched');assert.equal(calls.rpc,1);assert.equal(calls.account,1);
 assert.deepEqual(calls.search,['public product','public product']);
 for(const key of ['model','reasoning','tools'])assert.deepEqual(got.payload[key],payload[key]);
 const data=JSON.parse(got.payload.input);assert.equal(data.prefetchedPublicEvidence.text.length,1);assert.equal(data.prefetchedPublicEvidence.images.length,1);
 const hit=await server.prepare(context,payload);assert.equal(hit.result.state,'hit');assert.equal(calls.rpc,1);
 const other=await server.prepare({...context,scope:'fixture:other'},payload);assert.equal(other.result.state,'miss');
});


function progressiveFixture({failImage=false}={}){
 let releaseWeb,releaseImage;
 const webGate=new Promise(r=>releaseWeb=r),imageGate=new Promise(r=>releaseImage=r);
 const started=[];
 const f=serverFixture({fetcher:async raw=>{
  const u=new URL(raw);
  if(u.pathname==='/account.json')return {ok:true,json:async()=>({account_status:'Active',account_id:'QA_ONLY',plan_renewal_date:'2099-01-01',plan_monthly_price:0,extra_credits:0,plan_searches_left:2,total_searches_left:2})};
  const engine=u.searchParams.get('engine');started.push(engine);
  await (engine==='google'?webGate:imageGate);
  if(engine==='google_images'&&failImage)throw Error('fixture image failure');
  return {ok:true,json:async()=>engine==='google'?{organic_results:[{link:text.url,title:text.title,snippet:text.snippet}]}:{images_results:[{thumbnail:image.image,link:image.source,title:image.label}]}};
 }});
 return {...f,releaseWeb,releaseImage,started};
}
test('progressive server releases text and preserves MAX while image lane remains pending',{timeout:2000},async()=>{
 const f=progressiveFixture();
 const lanes=await f.server.startProgressive(context,f.payload,{publicTopic:'public product'});
 let imageDone=false;lanes.mediaReady.then(()=>{imageDone=true});
 try{
  f.releaseWeb();
  const got=await lanes.textReady;
  assert.equal(imageDone,false);
  assert.deepEqual(f.started.sort(),['google','google_images']);
  assert.equal(got.result.evidence.text.length,1);
  assert.equal(got.result.evidence.images.length,0);
  for(const key of ['model','reasoning','tools'])assert.deepEqual(got.payload[key],f.payload[key]);
  assert.equal(f.calls.rpc,1);
 }finally{f.releaseWeb();f.releaseImage()}
 assert.equal((await lanes.mediaReady).length,1);
 assert.equal((await lanes.complete).evidence.images.length,1);
 const cached=await f.server.startProgressive(context,f.payload);
 assert.equal((await cached.textReady).result.state,'hit');
 assert.equal((await cached.mediaReady).length,1);
 assert.equal(f.calls.rpc,1);
});
test('progressive server releases media before slow text',{timeout:2000},async()=>{
 const f=progressiveFixture();
 const lanes=await f.server.startProgressive(context,f.payload,{publicTopic:'public product'});
 let textDone=false;lanes.textReady.then(()=>{textDone=true});
 try{
  f.releaseImage();
  assert.equal((await lanes.mediaReady).length,1);
  assert.equal(textDone,false);
 }finally{f.releaseWeb();f.releaseImage()}
 assert.equal((await lanes.textReady).result.evidence.text.length,1);
 await lanes.complete;
});
test('progressive image failure does not poison text or full cache',{timeout:2000},async()=>{
 const f=progressiveFixture({failImage:true});
 const lanes=await f.server.startProgressive(context,f.payload,{publicTopic:'public product'});
 f.releaseWeb();f.releaseImage();
 assert.equal((await lanes.textReady).result.evidence.text.length,1);
 assert.deepEqual(await lanes.mediaReady,[]);
 await lanes.complete;
 const cached=await f.server.startProgressive(context,f.payload);
 assert.equal((await cached.textReady).result.state,'miss');
});
test('progressive cancellation settles stalled image and prevents partial cache',{timeout:2000},async()=>{
 const f=progressiveFixture(),controller=new AbortController();
 const lanes=await f.server.startProgressive(context,f.payload,{publicTopic:'public product',signal:controller.signal});
 try{
  f.releaseWeb();
  assert.equal((await lanes.textReady).result.evidence.text.length,1);
  controller.abort();
  assert.deepEqual(await lanes.mediaReady,[]);
  await lanes.complete;
  const cached=await f.server.startProgressive(context,f.payload);
  assert.equal((await cached.textReady).result.state,'miss');
 }finally{f.releaseWeb();f.releaseImage()}
});
test('progressive mode retains privacy and disabled activation gates',async()=>{
 for(const config of [{enabled:false},{allConsumersMigrated:false},{approvePublicTopic:async()=>false}]){
  const f=serverFixture(config);
  const lanes=await f.server.startProgressive(context,f.payload,{publicTopic:'public product'});
  assert.equal((await lanes.textReady).result.state,'miss');
  assert.deepEqual(await lanes.mediaReady,[]);
  assert.equal(f.calls.account,0);assert.equal(f.calls.rpc,0);
 }
 const f=serverFixture();
 for(const ctx of [{...context,privateMode:true},{...context,history:[['q','a']]},{...context,question:'PRIVATE_FIXTURE'}]){
  const lanes=await f.server.startProgressive(ctx,f.payload,{publicTopic:'public product'});
  assert.equal((await lanes.textReady).result.state,'bypass');
  assert.deepEqual(await lanes.mediaReady,[]);
 }
 assert.equal(f.calls.approval,0);assert.equal(f.calls.account,0);assert.equal(f.calls.rpc,0);
});


import {createMediaRelay,applyV15ProgressivePatch} from './hybrid-v15-progressive.mjs';
test('SSE relay delivers late media after text final without duplicates',{timeout:2000},async()=>{
 let release;const events=[],ctrl=new AbortController();
 const relay=createMediaRelay(new Promise(r=>release=r),{signal:ctrl.signal,normalize:r=>r?.image&&r?.source&&safeURL(r.image)&&safeURL(r.source)?r:null,emit:(rows,phase)=>events.push({phase,rows})});
 relay.add([image,image],'native_images');
 assert.equal(events.length,1);assert.equal(relay.snapshot().length,1);assert.equal(relay.pending(),true);
 events.push({phase:'final'});
 const late=relay.afterFinal({allowLate:true,abort:()=>ctrl.abort(),deadlineMs:1000});
 const next={...image,image:'https://example.com/late.png'};
 release([image,next,{image:'javascript:alert(1)',source:image.source}]);await late;
 assert.deepEqual(events.map(x=>x.phase),['native_images','final','hybrid_media_ready']);
 assert.deepEqual(relay.snapshot(),[image,next]);assert.equal(relay.pending(),false);assert.equal(ctrl.signal.aborted,false);
 relay.close();
});
test('SSE relay cancels stalled optional media after text final without waiting indefinitely',{timeout:2000},async()=>{
 let release;const events=[],ctrl=new AbortController();
 const relay=createMediaRelay(new Promise(r=>release=r),{signal:ctrl.signal,normalize:r=>r,emit:rows=>events.push(rows)});
 const final=relay.afterFinal({allowLate:true,abort:()=>ctrl.abort(),deadlineMs:10});
 await final;assert.equal(ctrl.signal.aborted,true);release([image]);await Promise.resolve();assert.deepEqual(events,[]);
});
test('legacy client does not wait for optional media and failures do not reject final',{timeout:2000},async()=>{
 let release;const relay=createMediaRelay(new Promise(r=>release=r),{normalize:r=>r,emit:()=>assert.fail('closed relay emitted')});
 await relay.afterFinal({allowLate:false});relay.close();release([image]);await Promise.resolve();
 const failed=createMediaRelay(Promise.reject(Error('fixture failure')),{normalize:r=>r,emit:()=>assert.fail('failed relay emitted')});
 await failed.afterFinal({allowLate:true,deadlineMs:100});assert.deepEqual(failed.snapshot(),[]);
 assert.throws(()=>applyV15ProgressivePatch('unrelated source'),/baseline required/);
});


test('warm progressive cache sends text-only seed and retains all media independently',async()=>{
 const {server,calls,payload}=serverFixture({enabled:false});
 const images=Array.from({length:10},(_,i)=>({...image,image:'https://example.com/photo-'+i+'.png',label:'Public photo '+i}));
 assert.equal(server.remember(context,{text:[text],images}),true);
 const legacy=await server.prepare(context,payload);
 const progressive=await server.startProgressive(context,payload);
 const hit=await progressive.textReady;
 assert.equal(hit.result.state,'hit');
 const seed=JSON.parse(hit.payload.input).prefetchedPublicEvidence;
 assert.deepEqual(seed.text,[text]);
 assert.deepEqual(seed.images,[]);
 assert.deepEqual(await progressive.mediaReady,images);
 assert.deepEqual((await progressive.complete).evidence.images,images);
 assert.ok(hit.payload.input.length<legacy.payload.input.length);
 for(const key of ['model','reasoning','tools','max_output_tokens','parallel_tool_calls','tool_choice'])assert.deepEqual(hit.payload[key],payload[key]);
 assert.deepEqual(calls,{account:0,search:[],rpc:0,approval:0});
});
test('image-only warm cache leaves native text request untouched and still releases media',async()=>{
 const {server,calls,payload}=serverFixture({enabled:false});
 assert.equal(server.remember(context,{images:[image]}),true);
 const lanes=await server.startProgressive(context,payload);
 assert.equal((await lanes.textReady).payload,payload);
 assert.deepEqual(await lanes.mediaReady,[image]);
 const denied=await server.startProgressive({...context,privateMode:true},payload);
 assert.equal((await denied.textReady).payload,payload);
 assert.deepEqual(await denied.mediaReady,[]);
 assert.deepEqual(calls,{account:0,search:[],rpc:0,approval:0});
});
