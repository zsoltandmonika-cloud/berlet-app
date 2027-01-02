// Separate new-mail worker. Same existing pool, no mailbox context and no send capability.
import {canonicalComposeRequest,checkComposeResponse,COMPOSE_VERSION as VERSION} from '../../connect-one/mail-smart-compose.mjs';
import {REVIEWED_STANDARD} from '../../connect-one/reviewed-standard-privacy.mjs';
import {requiredReplyPolicy,matchesReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
const schema={type:'object',additionalProperties:false,properties:{version:{type:'string',enum:[VERSION]},requestId:{type:'string'},draft:{type:'string'},missingFacts:{type:'array',items:{type:'string',enum:['date','amount','decision','details','verification']}}},required:['version','requestId','draft','missingFacts']};
const no=terminal=>Object.freeze({terminal});
// Fixed, content-free diagnostic events; never log requests, drafts, credentials or identity.
const diagnose=(code,terminal=true)=>{console.warn('SHO_COMPOSE_DIAG_V2:'+code);return no(terminal)};
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export function createSmartComposeWorker({identity,rpc,verifyContext,fetcher=globalThis.fetch}={}){
 const owner=identity?.ownerId,profile=identity?.profile;
 const policy=requiredReplyPolicy('existing_pool','server',REVIEWED_STANDARD);
 const ready=!!policy&&typeof owner==='string'&&uuid.test(owner)&&['zsolt','monika'].includes(profile)&&typeof rpc==='function'&&typeof verifyContext==='function'&&typeof fetcher==='function';
 return async function generateDraft(input,signal){
  if(!ready||!(signal instanceof AbortSignal)||signal.aborted)return diagnose('worker_not_ready');
  let request,payload,reserved;
  try{
   request=canonicalComposeRequest(input);
   payload={model:'gpt-6-luna',store:false,service_tier:'default',reasoning:{effort:'low'},max_output_tokens:1200,
    instructions:'Write an editable new professional email in the requested language and tone. Use only the explicit user instruction and optional preview. Do not invent dates, amounts, facts or commitments. Distinguish requests to the recipient from promises made by the owner. Return only the specified JSON, no headers, URLs, addresses, tools or signatures.',
    input:JSON.stringify(request),text:{format:{type:'json_schema',name:'smart_compose',strict:true,schema:structuredClone(schema)}}};
   const size=new TextEncoder().encode(JSON.stringify(payload)).length;
   if(size>64000)return no(true);
   reserved=Math.ceil(((size+2048)*100*1.25+payload.max_output_tokens*500)*1.10);
  }catch{return diagnose('request_or_payload_invalid')}
  // This trusted verifier is bound to the exact new-mail request and session
  // by the server integration. Its policy includes verified provider privacy.
  const allowed=async()=>{try{const v=await verifyContext();return v?.allowed===true&&Object.hasOwn(v,'allowed')&&matchesReplyPolicy(v.policy,policy)&&!signal.aborted}catch{return false}};
  const ledger=(p_op,p_amount=null,p_id=null)=>rpc('sho_lena_ulc_v1_guard',{p_uid:owner,p_profile:profile,p_op,p_id,p_amount});
  let credential,hold;
  try{
   if(!await allowed())return diagnose('initial_policy_denied');
   const a=await rpc('sho_lena2_server',{p_uid:owner,p_profile:profile,p_op:'ask',p_value:null});
   if(a?.ready!==true||a.denied===true||typeof a.credential!=='string'||!a.credential.startsWith('sk-'))return diagnose('credential_not_ready');
   credential=a.credential;
   if(!await allowed())return diagnose('pre_reserve_policy_denied');
   hold=await ledger('reserve',reserved);
   if(hold?.ok!==true||typeof hold.id!=='string'||!uuid.test(hold.id))return diagnose('reserve_denied');
  }catch{return diagnose('setup_rpc_failure')}
  if(!await allowed()){
   try{if((await ledger('settle',0,hold.id))?.ok!==true)return no(false)}catch{return no(false)}
   return diagnose('post_reserve_policy_denied');
  }
  let out;
  try{
   const r=await fetcher('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(payload),signal,redirect:'error'});
   if(!r.ok){await r.body?.cancel();return diagnose('provider_http_failure',false)}
   out=await r.json();
  }catch{return diagnose('provider_transport_failure',false)}
  finally{credential=undefined}
  // Unknown provider terminal or accounting state is fail-closed. No retries.
  const u=out?.usage;
  if(!['completed','incomplete','failed','cancelled'].includes(out?.status)||out.model!==payload.model||
    !Array.isArray(out.output)||!Number.isSafeInteger(u?.input_tokens)||u.input_tokens<0||u.input_tokens>272000||
    !Number.isSafeInteger(u?.output_tokens)||u.output_tokens<0||u.output_tokens>payload.max_output_tokens||
    (out.service_tier&&!['default','standard'].includes(out.service_tier)))return diagnose('provider_terminal_unverified',false);
  const actual=Math.ceil((u.input_tokens*100*1.25+u.output_tokens*500)*1.10+out.output.filter(x=>x.type==='web_search_call').length*10000000);
  try{
   const settled=await ledger('settle',actual,hold.id);
   if(settled?.ok!==true)return diagnose('settlement_unverified',false);
   if(actual>reserved||settled.overrun===true)return diagnose('reservation_overrun');
  }catch{return diagnose('settlement_failure',false)}
  if(out.status!=='completed')return diagnose('provider_not_completed');
  if(!await allowed())return diagnose('final_policy_denied');
  if(out.output.some(x=>!['message','reasoning'].includes(x.type)))return diagnose('unexpected_output_type');
  try{
   const raw=JSON.parse(out.output.filter(x=>x.type==='message').flatMap(x=>x.content??[]).filter(x=>x.type==='output_text').map(x=>x.text).join(''));
   checkComposeResponse(raw,request);
   return Object.freeze({terminal:true,response:raw});
  }catch(e){const code=['unsupported_commitment','unsupported_fact','unsafe_content','invalid_response','invalid_request'].includes(e?.message)?e.message:'output_parse_or_shape';return diagnose(code)}
 };
}
