import {anchorStart,validAmount,validId,toNano,estimate} from './ledger.mjs';
import {fetchProviderCosts} from './provider-costs.mjs';

const env=k=>Deno.env.get(k)?.trim()||'';
const DAY=86400;
const fields='id,kind,anchor_id,amount_nano,start_time,cost_nano,checked_at,created_at';
const unavailable=reason=>({creditStatus:'UNAVAILABLE',creditBalanceUsd:null,estimatedRemainingNano:null,reason});
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const pending=new Map(),cache=new Map();
async function provider(startTime,org,key,force=false){
 const endTime=Math.floor(Date.now()/1000);
 if(endTime-startTime>31*DAY)return {costStatus:'UNAVAILABLE',reason:'anchor_expired'};
 const cacheKey=org+':'+startTime,old=cache.get(cacheKey);
 if(!force&&old&&Date.now()-old.at<300000)return old.result;
 if(!force&&pending.has(cacheKey))return pending.get(cacheKey);
 const task=fetchProviderCosts({key,organizationId:org,window:{startTime,endTime},includeCurrentDay:true});
 if(!force)pending.set(cacheKey,task);
 try{
  const result=await task;
  if(result.costStatus==='PROVIDER_REPORTED'){
   if(cache.size>=8)cache.clear();
   cache.set(cacheKey,{at:Date.now(),result});
  }else cache.delete(cacheKey);
  return result;
 }finally{if(!force)pending.delete(cacheKey);}
}
async function db(base,service,params,record){
 const url=new URL(base+'/rest/v1/sho_live_credit_events_v1');
 url.search=new URLSearchParams(params);
 const res=await fetch(url,{method:record?'POST':'GET',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json',Prefer:record?'return=minimal':'count=exact'},body:record?JSON.stringify(record):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error('ledger_db');
 if(record)return;
 const rows=await res.json();
 if(!Array.isArray(rows))throw Error('ledger_db');
 const total=res.headers.get('content-range')?.split('/').pop();
 if(params.limit!=='1'&&(!total||!/^\d+$/.test(total)||Number(total)!==rows.length))throw Error('ledger_incomplete');
 return rows;
}
export async function ledgerAction(body,userId,base){
 const action=body.action,org=env('OPENAI_ORGANIZATION_ID'),key=env('OPENAI_ADMIN_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY');
 if(!org||!key||!service)return unavailable('not_configured');
 const orgHash=await hash(org);
 const filter={org_hash:'eq.'+orgHash,select:fields};
 try{
  if(action==='ledger_probe'){
   const p=await provider(anchorStart(Date.now()),org,key,true);
   return {...p,creditStatus:'UNAVAILABLE',creditBalanceUsd:null};
  }
  if(action==='ledger_anchor'){
   if(!validId(body.id)||!validAmount(body.balanceNano,'anchor'))return unavailable('invalid_anchor_input');
   const prior=(await db(base,service,{...filter,id:'eq.'+body.id,limit:'1'}))[0];
   if(prior){
    if(prior.kind!=='anchor'||prior.amount_nano!==body.balanceNano)return unavailable('event_conflict');
   }else{
    const p=await provider(anchorStart(Date.now()),org,key,true);
    if(p.costStatus!=='PROVIDER_REPORTED')return unavailable(p.reason||'provider_unavailable');
    await db(base,service,{}, {id:body.id,org_hash:orgHash,kind:'anchor',amount_nano:body.balanceNano,start_time:p.startTime,cost_nano:toNano(p.costUsd),checked_at:p.checkedAt,actor:userId});
   }
  }
  let anchor=(await db(base,service,{...filter,kind:'eq.anchor',order:'created_at.desc,id.desc',limit:'1'}))[0];
  if(!anchor)return unavailable('anchor_required');
  if(action==='ledger_adjust'){
   if(!validId(body.id)||!validId(body.anchorId)||!['topup','adjustment'].includes(body.kind)||!validAmount(body.amountNano,body.kind))return unavailable('invalid_adjustment');
   if(body.anchorId!==anchor.id)return unavailable('anchor_changed');
   const prior=(await db(base,service,{...filter,id:'eq.'+body.id,limit:'1'}))[0];
   if(prior){
    if(prior.kind!==body.kind||prior.anchor_id!==anchor.id||prior.amount_nano!==body.amountNano)return unavailable('event_conflict');
   }else await db(base,service,{}, {id:body.id,org_hash:orgHash,kind:body.kind,anchor_id:anchor.id,amount_nano:body.amountNano,actor:userId});
  }
  const p=await provider(anchor.start_time,org,key);
  if(p.costStatus!=='PROVIDER_REPORTED')return unavailable(p.reason||'provider_unavailable');
  const events=await db(base,service,{...filter,anchor_id:'eq.'+anchor.id,order:'created_at.asc,id.asc',limit:'1000'});
  const newest=(await db(base,service,{...filter,kind:'eq.anchor',order:'created_at.desc,id.desc',limit:'1'}))[0];
  if(newest?.id!==anchor.id)return unavailable('anchor_changed');
  return estimate(anchor,events,p,Date.now());
 }catch{return unavailable('ledger_unavailable');}
}
