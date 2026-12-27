import test from 'node:test';
import assert from 'node:assert/strict';
import {closedUtcWindow,fetchProviderCosts} from './provider-costs.mjs';

const now=()=>Date.UTC(2026,11,27,5);
const window=closedUtcWindow(now(),2);
const bucket=(start,value,currency='usd')=>({start_time:start,end_time:start+86400,results:[{amount:{value,currency}}]});
const page=(data,has_more=false,next_page=null)=>({object:'page',data,has_more,next_page});
const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
const run=request=>fetchProviderCosts({key:'fixture',organizationId:'fixture-org',window,request,now});

test('closed UTC interval excludes current day',()=>{
 assert.deepEqual(window,{startTime:Date.UTC(2026,11,25)/1000,endTime:Date.UTC(2026,11,27)/1000});
});
test('provider pagination and reported cost; prepaid balance is never invented',async()=>{
 let count=0;
 const r=await run(async(url,options)=>{
  assert.equal(url.origin,'https://api.openai.com');
  assert.equal(options.method,'GET');
  assert.equal(url.searchParams.get('bucket_width'),'1d');
  assert.equal(options.headers.Authorization,'Bearer fixture');
  return ++count===1?response(page([bucket(window.startTime,0.12)],true,'next')):response(page([bucket(window.startTime+86400,0.08)]));
 });
 assert.equal(count,2);assert.equal(r.costStatus,'PROVIDER_REPORTED');
 assert.ok(Math.abs(r.costUsd-0.2)<1e-12);assert.equal(r.creditStatus,'UNAVAILABLE');assert.equal(r.creditBalanceUsd,null);
});
test('missing configuration avoids outbound request',async()=>{
 const r=await fetchProviderCosts({window,now,request:()=>{throw Error('must not fetch')}});
 assert.equal(r.reason,'not_configured');assert.equal(r.costUsd,null);
});
test('authorization failure never yields zero cost',async()=>{
 const r=await run(async()=>response({},403));assert.equal(r.reason,'provider_auth');assert.equal(r.costUsd,null);
});
test('missing day cannot masquerade as zero',async()=>{
 const r=await run(async()=>response(page([bucket(window.startTime,0)])));assert.equal(r.reason,'incomplete_coverage');
});
test('explicit empty daily buckets can represent reported zero',async()=>{
 const r=await run(async()=>response(page([window.startTime,window.startTime+86400].map(start_time=>({start_time,end_time:start_time+86400,results:[]})))));
 assert.equal(r.costStatus,'PROVIDER_REPORTED');assert.equal(r.costUsd,0);
});
test('currency mismatch fails closed',async()=>{
 const r=await run(async()=>response(page([bucket(window.startTime,1,'eur')])));assert.equal(r.reason,'invalid_amount');
});
test('duplicate daily bucket fails closed',async()=>{
 const r=await run(async()=>response(page([bucket(window.startTime,1),bucket(window.startTime,1)])));assert.equal(r.reason,'invalid_bucket');
});
test('repeated pagination cursor fails closed',async()=>{
 const r=await run(async()=>response(page([],true,'loop')));assert.equal(r.reason,'invalid_pagination');
});
test('network failure is unavailable, not zero',async()=>{
 const r=await run(async()=>{throw Error('timeout')});assert.equal(r.reason,'provider_unreachable');assert.equal(r.costUsd,null);
});
