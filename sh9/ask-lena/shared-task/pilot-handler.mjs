// Fixed synthetic diagnostic; existing ULC account and ledger only.
export function makePilotHandler({authenticate,rpc,provider,runPilot,now=()=>Date.now(),newId,followup=false,signalFactory=()=>AbortSignal.timeout(35000)}){
 const fail=(status,code)=>({status,body:{ok:false,code}});
 const profile='zsolt',model='gpt-6-luna';
 function reserve(p,web){
  if(web!==false||p.model!==model||p.store!==false||p.service_tier!=='default'||p.tools!==undefined||
   !Number.isSafeInteger(p.max_output_tokens)||p.max_output_tokens<1||p.max_output_tokens>600)throw Error('unsafe');
  // Same conservative v50 ULC rates, short context only; UTF-8 upper bound.
  const size=JSON.stringify(p).length*3;
  if(size>24000)throw Error('unsafe');
  return Math.ceil(((size+2048)*100*1.25+p.max_output_tokens*500)*1.10);
 }
 function cost(out,p){
  const u=out?.usage;
  if(out?.model!==p.model||!Array.isArray(out.output)||
   ![u?.input_tokens,u?.output_tokens].every(n=>Number.isSafeInteger(n)&&n>=0)||
   u.input_tokens>272000||u.output_tokens>p.max_output_tokens||
   (out.service_tier&&!['default','standard'].includes(out.service_tier)))throw Error('usage');
  const webCalls=out.output.filter(x=>x.type==='web_search_call').length;
  return Math.ceil((u.input_tokens*100*1.25+u.output_tokens*500)*1.10+webCalls*10000000);
 }
 return async ({authorization,body,signal})=>{
  if(!body||Object.keys(body).sort().join(',')!=='action,profile'||body.action!==(followup?'run_hu':'run')||body.profile!=='z')return fail(400,'invalid_request');
  if(now()>=Date.parse('2027-01-03T00:00:00Z'))return fail(410,'pilot_expired');
  if(typeof authorization!=='string'||!authorization.startsWith('Bearer ')||signal?.aborted)return fail(401,'login');
  let owner;try{owner=await authenticate(authorization)}catch{return fail(401,'login')}
  if(typeof owner!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(owner))return fail(401,'login');
  const ledger=(p_op,p_amount=null,p_id=null)=>rpc('sho_lena_ulc_v1_guard',{p_uid:owner,p_profile:profile,p_op,p_id,p_amount});
  const account=(p_op)=>rpc('sho_lena2_server',{p_uid:owner,p_profile:profile,p_op,p_value:null});
  try{
   const status=await account('status');
   if(status?.ready!==true||status.denied===true)return fail(403,'not_ready');
   const before=await ledger('status');
   if(before?.ok!==true||!Number.isSafeInteger(before.spent))return fail(503,'ledger_unavailable');
   if(signal?.aborted)return fail(499,'cancelled');
   const claim=await rpc(followup?'sho_smart_reply_pilot_followup_v1':'sho_smart_reply_pilot_claim_v1',{p_uid:owner,p_run:newId()});
   if(claim?.ok!==true)return fail(409,'already_claimed_or_denied');
   const auth=await account('ask');
   if(auth?.ready!==true||auth.denied===true||typeof auth.credential!=='string'||!auth.credential.startsWith('sk-'))return fail(403,'not_ready');
   let total=0,calls=0,actualNano=0;
   const paid=async(p,web,workerSignal)=>{
    if(signal?.aborted||workerSignal?.aborted||calls>=(followup?1:2))throw Error('cancelled_or_limit');
    const amount=reserve(p,web);
    if(total+amount>50000000)throw Error('limit');
    total+=amount;calls++;
    const hold=await ledger('reserve',amount);
    if(hold?.ok!==true||typeof hold.id!=='string')throw Error('reserve');
    if(signal?.aborted||workerSignal?.aborted)throw Error('cancelled');
    const out=await provider(p,auth.credential,workerSignal);
    const actual=cost(out,p);
    const settled=await ledger('settle',actual,hold.id);
    if(settled?.ok!==true)throw Error('settlement');
    actualNano+=actual;
    if(actual>amount||actualNano>50000000||settled.overrun===true)throw Error('overrun');
    return out;
   };
   const result=await runPilot({paid,reservation:reserve,signal:signalFactory()});
   const after=await ledger('status');
   if(after?.ok!==true||!Number.isSafeInteger(after.spent))return fail(503,'ledger_unavailable_after');
   return {status:result.ok?200:502,body:{...result,calls,actualNano,ledgerBeforeNano:before.spent,ledgerAfterNano:after.spent,ledgerDeltaNano:after.spent-before.spent,accounting:'existing-sho_lena_ulc_v1_guard',syntheticOnly:true}};
  }catch{return fail(503,'pilot_stopped_no_retry')}
 };
}
