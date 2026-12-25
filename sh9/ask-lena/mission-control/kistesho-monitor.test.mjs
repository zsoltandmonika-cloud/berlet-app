import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTwinStatus,twinIndicator,fetchTwinStatus} from './kistesho-monitor.mjs';
import {createStatusHandler} from '../../../supabase/functions/sho-kistesho-status-v1/handler.mjs';
const now='2026-12-25T12:00:00Z',origin='https://zsoltandmonika-cloud.github.io';
const sample={schema:'kistesho.status/1',checked_at:now,heartbeat:'2026-12-25T11:59:30Z',active:null,last_job:{action:'qa_inventory',state:'failed',created_at:'2026-12-25T11:49:30Z',finished_at:now},reports:[{at:now,commit:'a'.repeat(40),attempted:52,loaded:45,failed:7,overflow:0,jsErrors:0,screenshots:45,stable:true,liveCalls:0}]};
test('measured pass rate, idle heartbeat and stale heartbeat',()=>{
 const d=normalizeTwinStatus(sample);assert.equal(d.reports[0].score,86.5);assert.equal(twinIndicator(d),'online');
 assert.equal(twinIndicator(normalizeTwinStatus({...sample,heartbeat:'2026-12-25T11:00:00Z'})),'unconfirmed');
 assert.equal(twinIndicator(normalizeTwinStatus({...sample,active:{action:'qa_inventory',state:'running',created_at:now,started_at:now},heartbeat:'2026-12-25T11:00:00Z'})),'running');
 assert.throws(()=>normalizeTwinStatus({...sample,reports:[{...sample.reports[0],loaded:52}]}));
});
test('frontend no login no call, issuer fixed, no browser owner selector',async()=>{
 const access={token:'qa-only',expiresAt:Date.parse(now)+120000},config={supabaseUrl:'https://vhsrupphzcjkdrusonzh.supabase.co',publishableKey:'fixture'};
 let count=0;const fetcher=async(url,options)=>{count++;assert(url.endsWith('/functions/v1/sho-kistesho-status-v1'));assert.equal(options.body,'{}');return Response.json(sample)};
 assert.equal((await fetchTwinStatus({config,fetcher,now:Date.parse(now)})).state,'login');
 assert.equal(count,0);
 assert.equal((await fetchTwinStatus({access,config,fetcher,now:Date.parse(now)})).data.reports[0].score,86.5);
 assert.equal((await fetchTwinStatus({access,config:{...config,supabaseUrl:'https://invalid.test'},fetcher,now:Date.parse(now)})).state,'unavailable');
 assert.equal(count,1);
});
test('endpoint authenticates user then asks private RPC only for verified owner',async()=>{
 const owner='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',calls=[];
 const h=createStatusHandler({env:k=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'service-fixture',SUPABASE_ANON_KEY:'anon-fixture'})[k],fetcher:async(url,opts)=>{
  calls.push(url);if(url.endsWith('/auth/v1/user'))return Response.json({id:owner});
  assert.equal(url,'https://fixture.invalid/rest/v1/rpc/sho_kistesho_status_v1');
  assert.deepEqual(JSON.parse(opts.body),{p_owner:owner});return Response.json(sample)
 }});
 const req=(auth='Bearer fixture',o=origin)=>new Request('https://fixture.invalid',{method:'POST',headers:{origin:o,authorization:auth},body:JSON.stringify({owner:'attacker'})});
 assert.equal((await h(req(''))).status,401);assert.equal((await h(req('Bearer fixture','https://invalid.test'))).status,403);assert.equal(calls.length,0);
 const res=await h(req());assert.equal(res.status,200);assert.equal((await res.json()).reports[0].loaded,45);assert.equal(calls.length,2);
});
test('disabled owner denied, no raw result',async()=>{
 const h=createStatusHandler({env:()=> 'https://fixture.invalid',fetcher:async url=>url.endsWith('/auth/v1/user')?Response.json({id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}):Response.json(null)});
 const res=await h(new Request('https://fixture.invalid',{method:'POST',headers:{origin,authorization:'Bearer fixture'}}));
 assert.equal(res.status,403);
});
