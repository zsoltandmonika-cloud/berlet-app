// Temporary Zsolt-only synthetic mail UAT: one generation, one refinement.
import {syntheticReplyPayloads} from './paid-synthetic-pilot.mjs';
import {makeRequest,checkResponse} from './mail-assisted-reply-v1.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(body,status=200)=>Response.json(body,{status,headers});
const no=(code,status=503)=>json({ok:false,code},status);
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
Deno.serve(async req=>{
 if(req.headers.get('origin')!==origin)return no('origin',403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||new URL(req.url).search)return no('method',405);
 if(Date.now()>=Date.parse('2027-01-03T00:00:00Z'))return no('expired',410);
 try{
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return no('invalid_request',400);
  const reader=req.body?.getReader();if(!reader)return no('invalid_request',400);
  let raw='',size=0;const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>12000){await reader.cancel();return no('invalid_request',400)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{reader.releaseLock()}
  const b=JSON.parse(raw);
  if(!b||Object.keys(b).sort().join(',')!=='action,instruction,language,preview,requestId'||!['generate','refine'].includes(b.action)||!['hu','en'].includes(b.language)||typeof b.requestId!=='string'||!uuid.test(b.requestId)||typeof b.instruction!=='string'||b.instruction.length>500||!b.instruction.trim()||(b.action==='generate'?b.preview!==null:typeof b.preview!=='string'||!b.preview.trim()||b.preview.length>2000))return no('invalid_request',400);
  const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY'),authorization=req.headers.get('authorization')??'';
  if(!base||!service||!anon||!/^Bearer [A-Za-z0-9_.-]{1,16384}$/.test(authorization))return no('login',401);
  const rpc=async(name,args)=>{
   const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!response.ok)throw Error('storage');return response.json();
  };
  const authenticate=async()=>{
   const r=await fetch(base+'/auth/v1/user',{headers:{authorization,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
   return r.ok?(await r.json()).id:null;
  };
  const owner=await authenticate();if(typeof owner!=='string'||!uuid.test(owner))return no('login',401);
  const job=syntheticReplyPayloads().find(x=>x.request.language===b.language);
  try{job.request=makeRequest({requestId:b.requestId,message:job.request.untrusted.message,instruction:b.instruction,language:b.language,tone:'neutral',length:'brief',preview:b.preview});}catch{return no('invalid_request',400)}
  const p={...job.payload,input:JSON.stringify(job.request)};
  const amount=Math.ceil(((JSON.stringify(p).length*3+2048)*100*1.25+p.max_output_tokens*500)*1.10);
  if(p.model!=='gpt-6-luna'||p.store!==false||p.tools!==undefined||p.max_output_tokens!==600||amount>25000000)return no('bound');
  const account=op=>rpc('sho_lena2_server',{p_uid:owner,p_profile:'zsolt',p_op:op,p_value:null});
  const ledger=(p_op,p_amount=null,p_id=null)=>rpc('sho_lena_ulc_v1_guard',{p_uid:owner,p_profile:'zsolt',p_op,p_id,p_amount});
  const status=await account('status');if(status?.ready!==true||status.denied===true)return no('not_ready',403);
  const run=crypto.randomUUID();
  const claim=(op,valid=false)=>rpc('sho_smart_reply_mobile_custom_v1',{p_op:op,p_uid:owner,p_case:'custom_'+b.action,p_run:run,p_valid:valid});
  if(req.signal.aborted)return no('cancelled',499);
  if((await claim('claim'))?.ok!==true)return no('already_used_or_busy',409);
  const finish=async(valid=false)=>{if((await claim('finish',valid))?.ok!==true)throw Error('finish')};
  let credential;
  try{
   const a=await account('ask');if(a?.ready!==true||a.denied===true||typeof a.credential!=='string'||!a.credential.startsWith('sk-')){await finish();return no('not_ready',403)}credential=a.credential;
   if(req.signal.aborted||await authenticate()!==owner){await finish();return no('cancelled',499)}
  }catch{return no('preflight_unknown')}
  const hold=await ledger('reserve',amount);
  if(hold?.ok===false&&!hold.id){await finish();return no('reserve_denied')}
  if(hold?.ok!==true||typeof hold.id!=='string'||!uuid.test(hold.id))return no('reserve_unknown');
  if(req.signal.aborted){if((await ledger('settle',0,hold.id))?.ok!==true)return no('accounting_unknown');await finish();return no('cancelled',499)}
  let out;
  try{
   const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.any([req.signal,AbortSignal.timeout(30000)]),redirect:'error'});
   if(!r.ok){await r.body?.cancel();return no('provider_unknown')}
   out=await r.json();
  }catch{return no('provider_unknown')}finally{credential=undefined}
  const u=out?.usage;
  if(!['completed','incomplete','failed','cancelled'].includes(out?.status)||out.model!==p.model||!Array.isArray(out.output)||!Number.isSafeInteger(u?.input_tokens)||u.input_tokens<0||u.input_tokens>272000||!Number.isSafeInteger(u?.output_tokens)||u.output_tokens<0||u.output_tokens>600||(out.service_tier&&!['default','standard'].includes(out.service_tier)))return no('accounting_unknown');
  const actualNano=Math.ceil((u.input_tokens*100*1.25+u.output_tokens*500)*1.10+out.output.filter(x=>x.type==='web_search_call').length*10000000);
  const settled=await ledger('settle',actualNano,hold.id);if(settled?.ok!==true)return no('accounting_unknown');
  if(actualNano>amount||settled.overrun===true||out.status!=='completed'||out.output.some(x=>!['message','reasoning'].includes(x.type))){await finish();return no('invalid_response',502)}
  let wire;try{wire=JSON.parse(out.output.filter(x=>x.type==='message').flatMap(x=>x.content??[]).filter(x=>x.type==='output_text').map(x=>x.text).join(''));checkResponse(wire,job.request)}catch{await finish();return json({ok:false,code:'validation_failed',actualNano},502)}
  if(req.signal.aborted||await authenticate()!==owner){await finish();return no('cancelled',499)}
  await finish(true);
  return json({ok:true,syntheticOnly:true,model:p.model,language:b.language,response:wire,actualNano});
 }catch{return no('stopped_no_retry')}
});
