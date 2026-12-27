// Read-only provider reporting. Never derives a prepaid credit balance from costs.
const DAY=86400;
const unavailable=reason=>({costStatus:'UNAVAILABLE',creditStatus:'UNAVAILABLE',creditBalanceUsd:null,costUsd:null,reason});
export function closedUtcWindow(nowMs, days=7){
 if(!Number.isFinite(nowMs)||!Number.isInteger(days)||days<1||days>31)throw Error('invalid_window');
 const endTime=Math.floor(nowMs/1000/DAY)*DAY;
 return {startTime:endTime-days*DAY,endTime};
}
export async function fetchProviderCosts({key,organizationId,window,request=fetch,now=()=>Date.now(),includeCurrentDay=false,alignOpenDay=false}){
 const {startTime,endTime}=window||{};
 if(!key||!organizationId)return unavailable('not_configured');
 if(!Number.isSafeInteger(startTime)||!Number.isSafeInteger(endTime)||startTime%DAY||(!includeCurrentDay&&endTime%DAY)||endTime<=startTime||endTime-startTime>31*DAY||endTime>(includeCurrentDay?Math.floor(now()/1000):Math.floor(now()/1000/DAY)*DAY))return unavailable('invalid_window');
 const requestedEndTime=includeCurrentDay&&alignOpenDay?Math.ceil(endTime/DAY)*DAY:endTime;
 let cursor=null;const seen=new Set(),buckets=new Map();
 try{
  for(let page=0;page<32;page++){
   const url=new URL('https://api.openai.com/v1/organization/costs');
   url.search=new URLSearchParams({start_time:String(startTime),end_time:String(requestedEndTime),bucket_width:'1d',limit:'7'});
   if(cursor)url.searchParams.set('page',cursor);
   const res=await request(url,{method:'GET',headers:{Authorization:'Bearer '+key,'OpenAI-Organization':organizationId,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});
   if(!res.ok)return unavailable(res.status===401||res.status===403?'provider_auth':res.status===429?'provider_rate_limit':'provider_http');
   const data=await res.json();
   if(data?.object!=='page'||!Array.isArray(data.data)||typeof data.has_more!=='boolean')return unavailable('invalid_provider_response');
   for(const bucket of data.data){
    const t=bucket?.start_time;
    if(!Number.isSafeInteger(t)||t%DAY||t<startTime||t>=endTime||(bucket.end_time!==t+DAY&&!(includeCurrentDay&&t+DAY>endTime&&bucket.end_time===endTime))||!Array.isArray(bucket.results)||buckets.has(t))return unavailable('invalid_bucket');
    let subtotal=0;
    for(const result of bucket.results){
     const amount=result?.amount;
     if(typeof amount?.value!=='number'||!Number.isFinite(amount.value)||String(amount.currency).toLowerCase()!=='usd')return unavailable('invalid_amount');
     subtotal+=amount.value;
    }
    if(!Number.isFinite(subtotal))return unavailable('invalid_amount');
    buckets.set(t,subtotal);
   }
   if(!data.has_more){
    const expected=Math.ceil((endTime-startTime)/DAY);
    if(buckets.size!==expected){
     const coverage={expectedDays:expected,receivedDays:buckets.size,receivedUtcDays:[...buckets.keys()].sort().map(t=>new Date(t*1000).toISOString().slice(0,10)),requestedEndTime};
     // Some providers only return whole daily buckets when the exclusive end is midnight.
     // Retry a bounded, UTC-aligned open-day query; never turn a missing day into zero.
     if(includeCurrentDay&&!alignOpenDay&&endTime%DAY){
      const aligned=await fetchProviderCosts({key,organizationId,window,request,now,includeCurrentDay:true,alignOpenDay:true});
      if(aligned.costStatus==='PROVIDER_REPORTED')return aligned;
      return {...unavailable('incomplete_coverage'),coverage,alignedRetry:{reason:aligned.reason,coverage:aligned.coverage||null}};
     }
     return {...unavailable('incomplete_coverage'),coverage};
    }
    const costUsd=[...buckets.values()].reduce((sum,n)=>sum+n,0);
    if(!Number.isFinite(costUsd))return unavailable('invalid_amount');
    return {costStatus:'PROVIDER_REPORTED',creditStatus:'UNAVAILABLE',creditBalanceUsd:null,costUsd,scope:'organization',currency:'USD',startTime,endTime,checkedAt:new Date(now()).toISOString(),coverageDays:expected,requestedEndTime,openDayIncluded:includeCurrentDay&&endTime%DAY!==0,reportingMayLag:true};
   }
   if(typeof data.next_page!=='string'||!data.next_page||seen.has(data.next_page))return unavailable('invalid_pagination');
   cursor=data.next_page;seen.add(cursor);
  }
  return unavailable('page_limit');
 }catch{return unavailable('provider_unreachable');}
}
