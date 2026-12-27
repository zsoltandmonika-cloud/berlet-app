import test from 'node:test';
import assert from 'node:assert/strict';
import {anchorStart,estimate,validAmount,toNano} from './ledger.mjs';
import {fetchProviderCosts} from './provider-costs.mjs';
const now=Date.UTC(2026,11,27,5);
const start=anchorStart(now);
const id='11111111-1111-4111-8111-111111111111';
const eventId='22222222-2222-4222-8222-222222222222';
const anchor={id,amount_nano:toNano(5),cost_nano:toNano(2),start_time:start,checked_at:new Date(now-60000).toISOString()};
const provider={costStatus:'PROVIDER_REPORTED',startTime:start,endTime:Math.floor(now/1000),checkedAt:new Date(now).toISOString(),costUsd:2.5};
test('anchor with subsequent provider expense gives estimated 4.50 USD',()=>{const r=estimate(anchor,[],provider,now);assert.equal(r.estimatedRemainingNano,4500000000);assert.equal(r.creditStatus,'ESTIMATED');assert.equal(r.creditBalanceUsd,null)});
test('manual topup adds exactly once',()=>{const r=estimate(anchor,[{id:eventId,anchor_id:id,kind:'topup',amount_nano:toNano(2)}],provider,now);assert.equal(r.estimatedRemainingNano,6500000000)});
test('duplicate adjustments fail closed',()=>{const e={id:eventId,anchor_id:id,kind:'topup',amount_nano:toNano(2)};assert.equal(estimate(anchor,[e,e],provider,now).creditStatus,'UNAVAILABLE')});
test('stale provider report is hidden',()=>assert.equal(estimate(anchor,[],{...provider,checkedAt:new Date(now-400000).toISOString()},now).creditStatus,'UNAVAILABLE'));
test('missing anchor never invents credit',()=>assert.equal(estimate(null,[],provider,now).reason,'anchor_required'));
test('negative topup invalid',()=>assert.equal(validAmount(-1,'topup'),false));
test('remaining credit floored at zero',()=>assert.equal(estimate(anchor,[],{...provider,costUsd:10},now).estimatedRemainingNano,0));
test('negative provider correction is represented',()=>assert.equal(estimate(anchor,[],{...provider,costUsd:1.75},now).estimatedRemainingNano,5250000000));
test('current day partial bucket accepted only by explicit opt-in',async()=>{
 const endTime=Math.floor(now/1000),window={startTime:start,endTime};
 const request=async()=>({ok:true,json:async()=>({object:'page',has_more:false,data:[{start_time:start,end_time:start+86400,results:[]},{start_time:start+86400,end_time:endTime,results:[{amount:{value:.25,currency:'usd'}}]}]})});
 const opts={key:'fixture',organizationId:'fixture-org',window,request,now:()=>now};
 assert.equal((await fetchProviderCosts({...opts,includeCurrentDay:true})).costUsd,.25);
 assert.equal((await fetchProviderCosts(opts)).reason,'invalid_window');
});

test('incomplete open day retries aligned UTC end without pretending missing data is zero',async()=>{
 const endTime=Math.floor(now/1000),window={startTime:start,endTime},ends=[];
 const request=async(url)=>{
  const end=Number(url.searchParams.get('end_time'));ends.push(end);
  const data=[{start_time:start,end_time:start+86400,results:[]}];
  if(end%86400===0)data.push({start_time:start+86400,end_time:start+172800,results:[{amount:{value:.75,currency:'usd'}}]});
  return {ok:true,json:async()=>({object:'page',has_more:false,data})};
 };
 const r=await fetchProviderCosts({key:'fixture',organizationId:'fixture-org',window,request,now:()=>now,includeCurrentDay:true});
 assert.deepEqual(ends,[endTime,start+172800]);assert.equal(r.costUsd,.75);assert.equal(r.endTime,endTime);assert.equal(r.requestedEndTime,start+172800);assert.equal(r.openDayIncluded,true);
});
test('both incomplete attempts retain unavailable and safe coverage diagnostics',async()=>{
 const endTime=Math.floor(now/1000),window={startTime:start,endTime};
 const request=async()=>({ok:true,json:async()=>({object:'page',has_more:false,data:[{start_time:start,end_time:start+86400,results:[]}]})});
 const r=await fetchProviderCosts({key:'fixture',organizationId:'fixture-org',window,request,now:()=>now,includeCurrentDay:true});
 assert.equal(r.costStatus,'UNAVAILABLE');assert.equal(r.costUsd,null);assert.equal(r.coverage.receivedDays,1);assert.equal(r.alignedRetry.coverage.receivedDays,1);
});
