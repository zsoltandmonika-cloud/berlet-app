// Shared ledger; the balance is always an estimate, never a provider credit reading.
const DAY=86400,MAX=1_000_000_000_000;
const integer=x=>Number.isSafeInteger(x);
export const validAmount=(n,kind)=>integer(n)&&Math.abs(n)<=MAX&&(kind==='anchor'?n>=0:kind==='topup'?n>0:n!==0);
export const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function anchorStart(nowMs){return Math.floor(nowMs/1000/DAY)*DAY-DAY;}
export function toNano(costUsd){const n=Math.round(costUsd*1e9);if(!integer(n))throw Error('invalid_cost');return n;}
export function estimate(anchor,events,provider,nowMs){
 const unavailable=reason=>({creditStatus:'UNAVAILABLE',creditBalanceUsd:null,estimatedRemainingNano:null,reason});
 if(!anchor)return unavailable('anchor_required');
 const checked=Date.parse(provider?.checkedAt||'');
 if(provider?.costStatus!=='PROVIDER_REPORTED'||provider.startTime!==anchor.start_time||!Number.isFinite(checked)||checked>nowMs+30000||nowMs-checked>360000)return unavailable('provider_unavailable');
 if(!validAmount(anchor.amount_nano,'anchor')||!integer(anchor.cost_nano)||!validId(anchor.id)||!Number.isFinite(Date.parse(anchor.checked_at)))return unavailable('invalid_anchor');
 if(provider.endTime<Math.floor(Date.parse(anchor.checked_at)/1000)-60)return unavailable('provider_window_before_anchor');
 let sum=0;const ids=new Set();
 for(const event of events){
  if(event.anchor_id!==anchor.id||!validId(event.id)||ids.has(event.id)||!['topup','adjustment'].includes(event.kind)||!validAmount(event.amount_nano,event.kind))return unavailable('invalid_events');
  ids.add(event.id);sum+=event.amount_nano;
  if(!integer(sum))return unavailable('invalid_events');
 }
 let cost;try{cost=toNano(provider.costUsd)}catch{return unavailable('invalid_cost')}
 const remaining=anchor.amount_nano+sum-(cost-anchor.cost_nano);
 if(!integer(remaining))return unavailable('invalid_balance');
 return {creditStatus:'ESTIMATED',creditBalanceUsd:null,estimatedRemainingNano:Math.max(0,remaining),estimatedRemainingUsd:Math.max(0,remaining)/1e9,anchorId:anchor.id,anchorAt:anchor.checked_at,checkedAt:provider.checkedAt,reportedCostUsd:provider.costUsd,reportedSinceAnchorUsd:(cost-anchor.cost_nano)/1e9,adjustmentsNano:sum,reportingMayLag:true,referenceNano:5000000000,scope:'organization'};
}
