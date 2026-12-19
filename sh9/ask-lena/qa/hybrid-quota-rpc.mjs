// QA-only server RPC adapter. A trusted service-role client must be injected.
// Ambiguous results are never retried, as quota may already be consumed.
export function createSharedQuotaReservation(rpc,{enabled=false}={}){
 return async ({accountId,periodEnd,count,remaining}={})=>{
  if(enabled!==true||typeof rpc!=='function'||typeof accountId!=='string'||!accountId.trim()||
   typeof periodEnd!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)||
   !Number.isSafeInteger(count)||count<1||count>2147483647||
   !Number.isSafeInteger(remaining)||remaining<count||remaining>2147483647)return false;
  try{
   const r=await rpc('sho_hybrid_quota_reserve_v1',{p_account_id:accountId,p_period_end:periodEnd,p_count:count,p_observed_remaining:remaining});
   return r?.error==null&&r?.data===true;
  }catch{return false;}
 };
}
